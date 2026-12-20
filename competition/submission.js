'use strict';
const fs=require('node:fs');
const {entry}=require('./season');

async function collect(pr,repository,api) {
  const id=pr.user.login.toLowerCase();
  if (!/^[a-z0-9-]{1,39}$/.test(id)||!Number.isInteger(pr.number)) throw Error('Invalid PR metadata');
  const file=id+'.bot.js';
  const base='/repos/'+repository;
  const changes=await api(base+'/pulls/'+pr.number+'/files?per_page=2');
  const c=changes[0];
  if (pr.changed_files!==1 || changes.length!==1 || !['added','modified'].includes(c.status) ||
      c.filename!=='entries/'+file) throw Error('Please change only entries/'+file);
  // A later push may have replaced the PR head, so bind both path and blob to this event.
  const item=await api(base+'/contents/entries/'+file+'?ref='+pr.head.sha);
  if (item.type!=='file' || item.sha!==c.sha || item.size>49152 || item.encoding!=='base64')
    throw Error('Expected the submitted file at this revision, up to 48 KiB');
  const bytes=Buffer.from(item.content,'base64');
  if (bytes.length!==item.size) throw Error('Invalid submission length');
  return {file,bytes};
}

async function main() {
  const {pull_request:pr,repository}=JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
  const {file,bytes}=await collect(pr,repository.full_name,async route=>{
    const response=await fetch('https://api.github.com'+route,{redirect:'error',headers:{
      Authorization:'Bearer '+process.env.GH_TOKEN,Accept:'application/vnd.github+json'
    }});
    if (!response.ok) throw Error('Unable to read submission: HTTP '+response.status);
    return response.json();
  });
  fs.mkdirSync('runs/incoming',{recursive:true});
  fs.writeFileSync('runs/incoming/'+file,bytes,{flag:'wx'});
  entry('runs/incoming/'+file);
}
if (require.main===module) main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={collect};
