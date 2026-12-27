'use strict';

// One shared VM policy for the competition process and the optional browser
// worker. The host supplies serialized observations and receives JSON only.
const MAX_BOT=48*1024, MAX_REPLY=64*1024, TURN_MS=100;

const bytes=text=>new TextEncoder().encode(text).byteLength;
// Never inspect a thrown guest object: it may have arbitrary JS getters.
function checked(result) {
  if (result.error) {
    result.error.dispose();
    throw Error('Guest failed or exceeded its resource budget');
  }
  return result.value;
}

async function runGuest(QuickJS,DefaultIntrinsics,bootstrap,source,input,send) {
  if (bytes(source)>MAX_BOT) throw Error('Bot exceeds 48 KiB');
  using rt=QuickJS.newRuntime();
  rt.removeModuleLoader();
  rt.setMemoryLimit(16*1024*1024);
  rt.setMaxStackSize(512*1024);
  using vm=rt.newContext({intrinsics:{...DefaultIntrinsics,Date:false}});
  let deadline,checks;
  function begin() { deadline=performance.now()+TURN_MS; checks=0; }
  const interrupted=()=>++checks>1024 || performance.now()>deadline;
  function drain() {
    while (rt.hasPendingJob()) {
      if (interrupted()) throw Error('Guest exceeded its resource budget');
      checked(rt.executePendingJobs(32));
    }
    if (interrupted()) throw Error('Guest exceeded its resource budget');
  }

  // Compile only the fixed referee helpers before starting the entrant's
  // clock. Parsing and executing the entrant, including all jobs, is timed.
  using init=checked(vm.evalCode(bootstrap,'competition.js',{type:'global'}));
  begin();
  rt.setInterruptHandler(interrupted);
  using code=vm.newString(source);
  using decide=checked(vm.callFunction(init,vm.undefined,code));
  drain();
  // Attach readline only after Wasm initialization so the first turn cannot be lost.
  const lines=input();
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
    if (bytes(out)>=MAX_REPLY||/[\r\n]/.test(out)||!Array.isArray(JSON.parse(out)))
      throw Error('Expected one JSON order array within 64 KiB');
    send(out);
  }
}

module.exports={runGuest,MAX_BOT,MAX_REPLY};
