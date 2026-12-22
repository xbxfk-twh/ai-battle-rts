#!/usr/bin/env node
'use strict';
// One fresh Wasm runtime per match and seat. Keep the arena's process timeout
// as a backstop: interrupts are cooperative, not a hard wall-clock cutoff.
const fs=require('node:fs');
const {createInterface}=require('node:readline');
const {getQuickJS,DefaultIntrinsics}=require('quickjs-emscripten');
const {types,dist,vacant}=require('../js/core/game.js');
const {nearby}=require('../agent.js');
const tactics=require('../js/core/tactics.js');
const MAX_BOT=48*1024, MAX_REPLY=64*1024, TURN_MS=100;

// Evaluated entirely in QuickJS. Only trusted helper source is interpolated.
// Entrant text is passed separately as a string. No Node callbacks or handles
// are installed in the guest, including for console and module loading.
const bootstrap=`
(source => {
  "use strict";
  const types=${JSON.stringify(types)}, dist=${dist};
  const inside=(s,x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&
    x>=0&&x<s.terrain[0].length&&y>=0&&y<s.terrain.length;
  const radius=o=>types[o.kind]?.r||0;
  ${vacant}
  ${nearby}
  ${tactics}
  const api={types,dist,vacant,nearby,tactics};
  const {parse,stringify}=JSON, isArray=Array.isArray;
  let rules, seed=1;
  Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  globalThis.console={log(){},warn(){},error(){}};
  const module={exports:{}};
  Function("module","exports",source)(module,module.exports);
  const bot=module.exports, decide=typeof bot==="function"?bot:bot.decide;
  const params={}, space=bot.space??{};
  if (typeof decide!=="function"||typeof space!=="object"||isArray(space)) throw Error();
  for (const [key,values] of Object.entries(space)) {
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(key)||!isArray(values)||!values.length||
      values.some(v=>!Number.isFinite(v)&&typeof v!=="string"&&typeof v!=="boolean")) throw Error();
    params[key]=bot.defaults?.[key]??values[0];
    if (!values.includes(params[key])) throw Error();
  }
  return async line=>{
    const s=parse(line);
    if (!rules) { rules=s.rules; seed=s.seed>>>0; }
    s.rules=rules;
    const commands=await decide(s,params,api);
    if (!isArray(commands)) throw Error();
    const output=stringify(commands);
    if (output.length>=${MAX_REPLY}) throw Error();
    return output;
  };
})`;

// Never inspect a thrown guest object: it may have arbitrary JS getters.
function checked(result) {
  if (result.error) {
    result.error.dispose();
    throw Error('Guest failed or exceeded its resource budget');
  }
  return result.value;
}

async function run(source,input,send) {
  if (Buffer.byteLength(source)>MAX_BOT) throw Error('Bot exceeds 48 KiB');
  const QuickJS=await getQuickJS();
  using rt=QuickJS.newRuntime();
  rt.removeModuleLoader();
  rt.setMemoryLimit(16*1024*1024);
  rt.setMaxStackSize(512*1024);
  using vm=rt.newContext({intrinsics:{...DefaultIntrinsics,Date:false}});
  let deadline,checks;
  function begin() { deadline=performance.now()+TURN_MS; checks=0; }
  const interrupted=()=>++checks>1024 || performance.now()>deadline;
  rt.setInterruptHandler(interrupted);
  function drain() {
    while (rt.hasPendingJob()) {
      if (interrupted()) throw Error('Guest exceeded its resource budget');
      checked(rt.executePendingJobs(32));
    }
    if (interrupted()) throw Error('Guest exceeded its resource budget');
  }

  begin();
  using init=checked(vm.evalCode(bootstrap,'competition.js',{type:'global'}));
  using code=vm.newString(source);
  using decide=checked(vm.callFunction(init,vm.undefined,code));
  drain();
  // Attach readline only after Wasm initialization so the first turn cannot be lost.
  const lines=createInterface({input,crlfDelay:Infinity});
  for await (const line of lines) {
    begin();
    using state=vm.newString(line);
    using reply=checked(vm.callFunction(decide,vm.undefined,state));
    drain();
    const result=vm.getPromiseState(reply);
    if (result.type!=='fulfilled') {
      if (result.type==='rejected') result.error.dispose();
      throw Error('Guest decision failed, exceeded limits or did not settle');
    }
    using value=result.value;
    if (vm.typeof(value)!=='string') throw Error('Invalid reply');
    const out=vm.getString(value);
    if (Buffer.byteLength(out)>=MAX_REPLY||/[\r\n]/.test(out)||!Array.isArray(JSON.parse(out)))
      throw Error('Expected one JSON order array within 64 KiB');
    send(out+'\n');
  }
}

async function main(file) {
  if (!file?.endsWith('.bot.js')||!fs.lstatSync(file).isFile()) throw Error('Expected a .bot.js file');
  if (fs.statSync(file).size>MAX_BOT) throw Error('Bot exceeds 48 KiB');
  const source=fs.readFileSync(file,'utf8');
  await run(source,process.stdin,line=>process.stdout.write(line));
}
if (require.main===module) main(process.argv[2]).catch(error=>{
  console.error('Competition runner:',String(error.message).slice(0,180));
  process.exit(1);
});
module.exports={run};
