'use strict';
// The league site loads this only when a commander imports a bot. A portable
// edition can embed the same worker without requiring network or a web server.
const fs=require('node:fs'),path=require('node:path');
const {buildSync}=require('esbuild');
const {bootstrap}=require('./runner');
let bundled;
function workerSource(){
  if(bundled)return bundled;
  const {outputFiles}=buildSync({
    entryPoints:[path.join(__dirname,'worker.js')],target:'es2022',
    format:'iife',platform:'browser',bundle:true,minify:true,write:false,
    loader:{'.wasm':'binary'},define:{'import.meta.url':'self.location.href',PINE_BOOTSTRAP:JSON.stringify(bootstrap)}
  });
  const variant=path.dirname(require.resolve('@jitl/quickjs-wasmfile-release-sync/package.json'));
  const license=fs.readFileSync(path.join(variant,'LICENSE'),'utf8').trim();
  const code=JSON.stringify(outputFiles[0].text).replaceAll('<','\\u003c');
  bundled='/*! '+license+' */\nwindow.PineWorkerSource='+code+';\n';
  return bundled;
}
function standalone(){
  const html=require('../arena').render(null);
  return html.replace('<body>',()=>'<body data-command>\n<script>'+workerSource()+'</script>');
}
if(require.main===module){
  const out=path.resolve(process.argv[2]||'dist/pinefront.html');
  if(!out.endsWith('.html'))throw Error('Expected an HTML output path');
  fs.mkdirSync(path.dirname(out),{recursive:true});
  fs.writeFileSync(out,standalone());
  console.log(out);
}
module.exports={workerSource,standalone};
