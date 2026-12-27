'use strict';
// Bundled for one dedicated Worker per game. The entrant is data handed to
// QuickJS, never part of this script or a module in the browser.
import {newQuickJSWASMModuleFromVariant,newVariant,DefaultIntrinsics} from 'quickjs-emscripten-core';
import release from '@jitl/quickjs-wasmfile-release-sync';
import wasm from '@jitl/quickjs-wasmfile-release-sync/wasm';
import {runGuest} from './guest.js';

async function start(source){
  const vm=await newQuickJSWASMModuleFromVariant(newVariant(release,{
    // The worker URL is a blob, so it has no relative .wasm URL.
    wasmLocation:'inline.wasm',wasmBinary:wasm.buffer
  }));
  async function* inputs(){
    self.postMessage({ready:true});
    while(true)yield await new Promise(resolve=>{self.onmessage=e=>resolve(e.data)});
  }
  await runGuest(vm,DefaultIntrinsics,PINE_BOOTSTRAP,source,inputs,out=>self.postMessage({out}));
}
self.onmessage=e=>{
  self.onmessage=null;
  start(e.data).catch(()=>{self.postMessage({error:true});self.close()});
};
