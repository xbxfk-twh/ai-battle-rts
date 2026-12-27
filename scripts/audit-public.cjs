'use strict';
// Audit the actual index, including only intended public roots and file types.
const {execFileSync}=require('node:child_process');
const git=(...args)=>execFileSync('git',args,{cwd:__dirname+'/..',maxBuffer:16*1024*1024});
const files=git('ls-files','--stage','-z').toString().split('\0').filter(Boolean);
if (!files.length) throw Error('Nothing staged or tracked');
const roots=new Set(['.gitignore','.gitattributes','README.md','LICENSE','TRAIN.md','CONTRIBUTING.md',
  'THIRD_PARTY_NOTICES.md','index.html','example.py','AI大战.cmd','agent.js','arena.js','arena.test.js',
  'league.js','league.test.js','assets/battle.gif','assets/duel.png','assets/pine.woff','assets/font-licenses.txt',
  'scripts/audit-public.cjs','entries/.gitkeep',
  'competition/package.json','competition/package-lock.json','.github/pull_request_template.md']);
for (const row of files) {
  const [meta,name]=row.split('\t');
  if (!meta.startsWith('100') || !(roots.has(name) ||
    /^(?:bots|entries)\/[a-z0-9-]+\.bot\.js$/.test(name) ||
    /^(?:js\/(?:ui|core)|competition)\/[a-z0-9.-]+\.(?:js|css)$/.test(name) ||
    /^\.github\/workflows\/[a-z-]+\.yml$/.test(name))) throw Error('Review file: '+name);
  const data=git('show',':'+name);
  if (data.length>1024*1024) throw Error('Oversized: '+name);
  if (name==='assets/duel.png') {
    if(data.toString('hex',0,8)!=='89504e470d0a1a0a'||data.readUInt32BE(16)!==1200||data.readUInt32BE(20)!==630)
      throw Error('Expected a 1200 × 630 PNG preview');
    continue;
  }
  if (name.endsWith('.gif')||name==='assets/pine.woff') continue;
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:github_pat_|gh[pousr]_)[A-Za-z0-9_]{25,}|AKIA[A-Z\d]{16}|sk-[A-Za-z0-9_-]{24,}|[a-z]:[\\/]Users[\\/]/i.test(data.toString('utf8')))
    throw Error('Review potential private data in '+name);
}
console.log('Public source audit OK:',files.length,'files');
