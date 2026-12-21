#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {parseArgs}=require('node:util');
const {availableParallelism}=require('node:os');
const {play,render}=require('../arena.js');
const {replay,sizes}=require('../js/core/game.js');
const root=path.join(__dirname,'..');
const repo='https://github.com/xbxfk-twh/ai-battle-rts';
const seeds=[51,52,53], maps=Object.keys(sizes), sparring=['rush','forge','flank'];
const house=['kestrel','bastion','starter'].map((id,i)=>({
  id,name:['红隼','堡垒','新兵'][i],author:'House',house:true,
  file:path.join(root,'bots',id+'.bot.js')
}));

function entry(file) {
  const id=path.basename(file,'.bot.js');
  if (!/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/.test(id) || id.includes('--') ||
      [...sparring,...house.map(p=>p.id)].includes(id) || !file.endsWith('.bot.js'))
    throw Error('Use entries/<lowercase-github-login>.bot.js and avoid reserved names');
  const stat=fs.lstatSync(file);
  if (!stat.isFile() || stat.size===0 || stat.size>48*1024) throw Error('Expected a regular file of 1–49152 bytes');
  return {id,name:id,author:id,house:false,file:path.resolve(file)};
}

function entrants() {
  const folder=path.join(root,'entries');
  if (!fs.lstatSync(folder).isDirectory()) throw Error('Invalid entries directory');
  return house.concat(fs.readdirSync(folder).filter(f=>f!=='.gitkeep').sort().map(f=>entry(path.join(folder,f))));
}

// The benchmark stays fixed as new players join. The champion never plays itself.
function fixtures(players) {
  const games=[];
  for (const player of players) for (const size of maps) {
    const opponents=player.id==='kestrel'?sparring:sparring.concat('kestrel');
    for (const opponent of opponents) for (const seed of seeds) for (const seat of [0,1]) {
      const other=opponent==='kestrel'?house[0]:{id:opponent,file:opponent};
      const [blue,red]=seat?[other,player]:[player,other];
      games.push({size,seed,blue:blue.id,red:red.id,challenge:opponent==='kestrel',
        specs:[blue.file,red.file],href:'matches/'+[size,seed,blue.id,red.id].join('-')+'.html'});
    }
  }
  return games;
}

function tally(games,id) {
  const rows=games.filter(g=>g.blue===id||g.red===id);
  const draws=rows.filter(g=>g.winner===-1).length;
  const wins=rows.filter(g=>g.winner===(g.blue===id?0:1)).length;
  return {wins,draws,losses:rows.length-wins-draws,points:wins+draws/2};
}

function standings(players,games) {
  const boards={};
  for (const size of maps) {
    const group=games.filter(g=>g.size===size);
    const rows=players.map(({id})=>{
      const record=tally(group.filter(g=>!g.challenge),id);
      const duel=id==='kestrel'?null:tally(group.filter(g=>g.challenge),id);
      return {id,...record,duel,cleared:duel?duel.points>3:false};
    }).sort((a,b)=>b.points-a.points || (a.id<b.id?-1:1));
    rows.forEach((row,i)=>{
      row.rank=i && rows[i-1].points===row.points?rows[i-1].rank:i+1;
    });
    boards[size]=rows;
  }
  return boards;
}

async function judge(fixture) {
  const {specs,...row}=fixture;
  const log=await play(row.seed,specs,5000,row.size,{contest:true});
  log.players=[row.blue,row.red];
  replay(log);
  return {log,row:{...row,...log.result}};
}

// Curated opening shots. Retain just the three order logs while scoring.
const features=new Set(['matches/small-52-bastion-kestrel.html',
  'matches/medium-53-kestrel-flank.html','matches/large-51-forge-kestrel.html']);

function selectFeatures(schedule) {
  return new Set(maps.map(size=>{
    const pool=schedule.filter(g=>g.size===size);
    return (pool.find(g=>features.has(g.href))||pool.find(g=>g.challenge)||pool[0]).href;
  }));
}

function publish(folder,data,clips) {
  const board=require('../js/ui/board.js');
  for (const name of ['assets/pine.woff','assets/font-licenses.txt','js/core/rng.js','js/core/game.js','js/core/bots.js',
    'js/ui/preview.js','js/ui/valley.js','js/ui/atlas.js',
    'js/ui/viewer.js','js/ui/viewer.css','js/ui/field.js','js/ui/draw.js']) {
    const dest=path.join(folder,name);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.copyFileSync(path.join(root,name),dest);
  }
  fs.writeFileSync(path.join(folder,'scores.json'),JSON.stringify(data)+'\n');
  fs.writeFileSync(path.join(folder,'index.html'),board(data,clips));
}

async function main(args) {
  const str={type:'string'};
  const {values:v}=parseArgs({args,options:{entry:str,check:str,out:str,jobs:str,archive:str,help:{type:'boolean',short:'h'}}});
  if (v.help) return console.log([
    'node competition/season.js --check entries/login.bot.js   (one match)',
    'node competition/season.js --entry entries/login.bot.js   (practice season)',
    'node competition/season.js [--out NEW_FOLDER] [--jobs 2] [--archive SEASON_ONE_FOLDER]  (all entries)'
  ].join('\n'));
  if (v.entry!==undefined && v.check!==undefined) throw Error('Choose either --entry or --check');
  const jobs=Number(v.jobs??Math.min(2,availableParallelism()));
  if (!Number.isInteger(jobs)||jobs<1||jobs>8) throw Error('Use 1–8 concurrent games');
  if (v.check!==undefined) {
    const player=entry(v.check);
    const {row}=await judge(fixtures([player])[0]);
    return console.log(JSON.stringify(row));
  }
  const players=v.entry===undefined?entrants():[entry(v.entry)];
  const folder=path.resolve(v.out??path.join(root,'runs','season-'+Date.now()));
  fs.mkdirSync(path.dirname(folder),{recursive:true});
  fs.mkdirSync(folder);
  fs.mkdirSync(path.join(folder,'matches'));
  const schedule=fixtures(players),games=new Array(schedule.length),clips={};
  const selected=selectFeatures(schedule);
  let next=0,done=0,failed=false;
  async function run() {
    while (!failed && next<schedule.length) {
      const i=next++, fixture=schedule[i];
      try {
        const {log,row}=await judge(fixture);
        games[i]=row;
        if (selected.has(row.href)) clips[row.size]={href:row.href,log};
        fs.writeFileSync(path.join(folder,row.href),render(log,true));
        if (++done%6===0) console.log(done+'/'+schedule.length,row.href);
      } catch (err) {
        failed=true;
        throw Error(fixture.href+': '+err.message);
      }
    }
  }
  await Promise.all(Array.from({length:jobs},run));
  const boards=standings(players,games);
  if (v.archive) addArchive(folder,path.resolve(v.archive));
  publish(folder,{repo,season:2,seeds,players:players.map(({file,...p})=>p),boards,games,archive:!!v.archive},clips);
  console.log('Report:',path.join(folder,'index.html'));
  for (const size of maps) console.log(size,boards[size].map(r=>r.id+' '+r.points+'/18').join(', '));
}
if (require.main===module) main(process.argv.slice(2)).catch(err=>{console.error(err.message);process.exitCode=1;});
// Keep season-one deep links stable. Its replays use the original renderer
// and rules shipped at the end of the first season.
function addArchive(folder,archive) {
  const first=JSON.parse(fs.readFileSync(path.join(archive,'scores.json'),'utf8'));
  if (first.season!==1||!first.games.every(g=>/^games\/[a-z0-9-]+\.html$/.test(g.href)))
    throw Error('Expected the season 1 site');
  fs.cpSync(archive,path.join(folder,'season-1'),{recursive:true});
  fs.mkdirSync(path.join(folder,'games'));
  for (const {href} of first.games) {
    const url='../season-1/'+href;
    fs.writeFileSync(path.join(folder,href),`<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${url}"><a href="${url}">第 1 赛季回放</a>`);
  }
}
module.exports={entry,entrants,fixtures,standings,judge,features,publish,selectFeatures,addArchive};
