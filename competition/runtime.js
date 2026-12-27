'use strict';
// index.html is the offline client and the source of truth for the site build.
// Avoid maintaining separate, drifting lists of geometry and shader files.
const fs=require('node:fs'),path=require('node:path');
const template=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const replay=[...template.matchAll(/(?:href|src)="((?:assets|bots|js)\/[a-z0-9/.\-]+\.(?:css|js))"/g)].map(m=>m[1]);
const stage=replay.filter(p=>p==='assets/three.js'||p.startsWith('js/3d/'));
const scripts=files=>files.map(src=>'<script src="'+src+'"></script>').join('\n');
module.exports={replay,stage,scripts};
