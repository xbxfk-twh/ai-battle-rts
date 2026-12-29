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
const house=['kestrel','bastion','starter','ember','tide'].map((id,i)=>({
  id,name:['红隼','堡垒','新兵','赤矛','潮汐'][i],author:'House',house:true,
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
  function pair(size,first,second,flags) {
    for (const seed of seeds) for (const [blue,red] of [[first,second],[second,first]]) {
      games.push({size,seed,blue:blue.id,red:red.id,...flags,
        specs:[blue.file,red.file],href:'matches7/'+[size,seed,blue.id,red.id].join('-')+'.html'});
    }
  }
  for (const player of players) for (const size of maps) {
    const opponents=player.id==='kestrel'?sparring:sparring.concat('kestrel');
    for (const opponent of opponents) {
      const other=opponent==='kestrel'?house[0]:{id:opponent,file:opponent};
      pair(size,player,other,{challenge:opponent==='kestrel'});
    }
  }
  const ember=players.find(p=>p.id==='ember'), tide=players.find(p=>p.id==='tide');
  if (ember&&tide) for (const size of maps) pair(size,ember,tide,{challenge:false,exhibition:true});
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
    const group=games.filter(g=>g.size===size&&!g.exhibition);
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

const logFile=g=>path.basename(g.href,'.html')+'.json';

// Map jobs verify the logs independently. Assemble in fixture order so that
// a parallel season is byte-for-byte comparable with a local season.
function loadLog(folder,g) {
  const log=JSON.parse(fs.readFileSync(path.join(folder,g.size,logFile(g)),'utf8'));
  if (log.version!==9||log.size!==g.size||log.seed!==g.seed||
      log.players[0]!==g.blue||log.players[1]!==g.red||!log.result)
    throw Error('Wrong fixture for '+g.href);
  return log;
}

// Curated opening shots. Retain just the three order logs while scoring.
const features=new Set(['matches7/small-52-ember-tide.html',
  'matches7/medium-53-ember-tide.html','matches7/large-52-ember-tide.html']);

function selectFeatures(schedule) {
  return new Set(maps.map(size=>{
    const pool=schedule.filter(g=>g.size===size);
    return (pool.find(g=>features.has(g.href))||pool.find(g=>g.challenge)||pool[0]).href;
  }));
}

function publish(folder,data,clips) {
  const board=require('../js/ui/board.js');
  const challenges=require('./challenge');
  const farm=data.season===7&&require('./farm').render(clips.medium,data.repo,challenges.available(data));
  const puzzle=challenges.render(data,!!farm);
  if(farm)fs.writeFileSync(path.join(folder,'farm.html'),farm);
  if(puzzle){
    for(const name of ['js/ui/challenge.js','assets/duel.png']){
      const dest=path.join(folder,name);
      fs.mkdirSync(path.dirname(dest),{recursive:true});
      fs.copyFileSync(path.join(root,name),dest);
    }
    fs.writeFileSync(path.join(folder,'challenge.html'),puzzle);
  }
  const extra=farm?['js/ui/farm.js']:[];
  for (const name of ['js/ui/preview.js',...extra,...require('./runtime').replay]) {
    const dest=path.join(folder,name);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.copyFileSync(path.join(root,name),dest);
  }
  const play=fs.readFileSync(path.join(root,'index.html'),'utf8')
    .replace('<body>', '<body data-command data-guest="assets/guest.js">').replace('AI 对战回放','人机对战');
  fs.writeFileSync(path.join(folder,'play.html'),play);
  fs.writeFileSync(path.join(folder,'assets/guest.js'),require('./browser').workerSource());
  fs.writeFileSync(path.join(folder,'scores.json'),JSON.stringify(data)+'\n');
  fs.writeFileSync(path.join(folder,'index.html'),board(data,clips,!!puzzle,!!farm));
}

async function main(args) {
  const str={type:'string'};
  const {values:v}=parseArgs({args,options:{entry:str,check:str,out:str,jobs:str,
    part:str,merge:str,help:{type:'boolean',short:'h'}}});
  if (v.help) return console.log([
    'node competition/season.js --check entries/login.bot.js   (one match)',
    'node competition/season.js --entry entries/login.bot.js   (practice season)',
    'node competition/season.js [--out NEW_FOLDER] [--jobs 2]',
    'CI: --part small --out parts/small (repeat per map), then --merge parts --out site'
  ].join('\n'));
  if (v.entry!==undefined && v.check!==undefined) throw Error('Choose either --entry or --check');
  if (v.part!==undefined && (!maps.includes(v.part)||v.merge!==undefined)) throw Error('Use one map or --merge');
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
  if (!v.part) fs.mkdirSync(path.join(folder,'matches7'));
  const all=fixtures(players),schedule=all.filter(g=>!v.part||g.size===v.part);
  const games=new Array(schedule.length),clips={},selected=selectFeatures(all);
  let next=0,done=0,failed=false;
  async function run() {
    while (!failed && next<schedule.length) {
      const i=next++, fixture=schedule[i];
      try {
        const log=v.merge?loadLog(v.merge,fixture):(await judge(fixture)).log;
        const {specs,...row}=fixture;
        if (v.part) fs.writeFileSync(path.join(folder,logFile(row)),JSON.stringify(log));
        else {
          games[i]={...row,...log.result};
          if (selected.has(row.href)) clips[row.size]={href:row.href,log};
          fs.writeFileSync(path.join(folder,row.href),render(log,true));
        }
        if (++done%6===0) console.log(done+'/'+schedule.length,row.href);
      } catch (err) {
        failed=true;
        throw Error(fixture.href+': '+err.message);
      }
    }
  }
  await Promise.all(Array.from({length:jobs},run));
  if (v.part) return;
  const boards=standings(players,games);
  publish(folder,{repo,season:7,seeds,players:players.map(({file,...p})=>p),boards,games},clips);
  console.log('Report:',path.join(folder,'index.html'));
  for (const size of maps) console.log(size,boards[size].map(r=>r.id+' '+r.points+'/18').join(', '));
}
if (require.main===module) main(process.argv.slice(2)).catch(err=>{console.error(err.message);process.exitCode=1;});
module.exports={entry,entrants,fixtures,standings,judge,features,publish,selectFeatures,loadLog};
