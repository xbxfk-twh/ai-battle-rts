'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Readable}=require('node:stream');
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const {Match,observe}=require('../js/core/game.js');
const {nearby}=require('../agent.js');
const {run}=require('./runner.js');

function lines(size='small') {
  const game=new Match(17,['a','b'],size);
  const first=JSON.stringify({side:1,rules:game.rules,...observe(game.state,1)});
  game.advance([[],[]]);
  return first+'\n'+JSON.stringify({side:1,...observe(game.state,1)})+'\n';
}
async function evaluate(source,input=lines()) {
  const replies=[];
  await run(source,Readable.from([input]),line=>replies.push(JSON.parse(line)));
  return replies;
}

test('CLI accepts all example entries and replies once per line on stdin',()=>{
  for (const [name,size] of [['starter','small'],['kestrel','medium'],['bastion','large'],['ember','medium'],['tide','large']]) {
    const bot=path.resolve(__dirname,'../bots',name+'.bot.js');
    const child=spawnSync(process.execPath,[path.resolve(__dirname,'runner.js'),bot],
      {input:lines(size),encoding:'utf8',timeout:5000,windowsHide:true});
    assert.equal(child.status,0,child.error?.message||child.stderr);
    const rows=child.stdout.trim().split('\n').map(line=>JSON.parse(line));
    assert.equal(rows.length,2);
    assert.ok(rows.every(Array.isArray));
    assert.ok(rows[0].length>0);
  }
});

test('defaults, helpers, rules and private memory survive multiple turns',async()=>{
  const fixture=lines('medium');
  const state=JSON.parse(fixture.split('\n')[0]), q=nearby(state,8,5);
  const rows=await evaluate(`
    let n=0;
    module.exports={space:{a:[3,4],b:[1,2]},defaults:{b:2},
      async decide(s,p,{nearby,dist,types,vacant}) {
        const point=nearby(s,8,5);
        return [[++n,s.side,s.rules.width,p.a,p.b,point.x,point.y,types.base.hp,
          dist(point,point),Number(vacant(s,'camp',-1,-1))]];
      }
    };`,fixture);
  assert.deepEqual(rows,[1,2].map(n=>[[n,1,112,3,2,q.x,q.y,320,0,0]]));
});

test('no host facilities, module imports, timers or host logging',async()=>{
  const rows=await evaluate(`
    module.exports=async()=>{
      console.log("untrusted output");
      try { await import("node:fs"); return [["loaded"]]; } catch {}
      return [[typeof process,typeof require,typeof fetch,typeof WebSocket,typeof Buffer,
        typeof setTimeout,typeof Date,typeof WebAssembly]];
    };`);
  assert.deepEqual(rows[0],[Array(8).fill('undefined')]);
  await assert.rejects(evaluate('require("node:fs")'),/Guest/);
});

test('identical seeds get identical random sequences in fresh guests',async()=>{
  const bot='module.exports=()=>[[Math.random()]]';
  const rows=await evaluate(bot);
  assert.notDeepEqual(rows[0],rows[1]);
  assert.deepEqual(await evaluate(bot),rows);
});

test('rejects oversized sources, responses, and non-array decisions',async()=>{
  await assert.rejects(evaluate(' '.repeat(48*1024+1)),/48 KiB/);
  await assert.rejects(evaluate('module.exports=()=>[["金".repeat(22000)]]'),/64 KiB/);
  await assert.rejects(evaluate('module.exports=()=>({})'),/Guest/);
});

test('initialization and each decision are bounded, including asynchronous jobs',async()=>{
  for (const source of [
    'for (;;) {}',
    'module.exports=()=>{while(true){}}',
    'module.exports=async()=>{for (;;) await 0}',
    'module.exports=()=>new Promise(()=>{})',
    'module.exports=()=>[new Uint8Array(32*1024*1024)]'
  ]) await assert.rejects(evaluate(source),/Guest/);
  assert.deepEqual(await evaluate('module.exports=()=>[]'),[[],[]]);
});

test('QuickJS guest sees production classes and aerial targets through the standard helpers',async()=>{
  const rows=await evaluate(`
    module.exports=(s,p,{types,canHit,producer,tactics})=>{
      const kite={kind:'kite',id:10,x:9,y:12,side:1};
      const whale={kind:'whale',id:11,x:10,y:12,hp:81,side:0};
      const field=tactics({...s,units:[kite,whale]});
      return [[producer('kite'),producer('bow'),producer('sage'),types.whale.tier,
        canHit(kite,whale),canHit(whale,kite),canHit({kind:'guard'},kite)],field.sortie(kite)];
    };`);
  assert.deepEqual(rows,[0,1].map(()=>[['port','barracks','base',2,true,false,false],['attack',10,11]]));
});
