#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {parseArgs}=require('node:util');
const {sizes,HP}=require('./js/core/game.js');
const {play,render}=require('./arena.js');

function seeds(text) {
  const values=text.split(',');
  if (values.some(v=>!/^\d+$/.test(v)||Number(v)>0xffffffff)) throw Error('Use integer seeds from 0 to 4294967295');
  return [...new Set(values.map(Number))];
}

// Every pairing sees exactly the same seed in both orientations.
function schedule(n,maps,seeds) {
  const games=[];
  for (let i=1;i<n;i++) for (const size of maps) for (const seed of seeds)
    for (const [a,b] of [[0,i],[i,0]]) games.push({a,b,size,seed});
  return games;
}

async function match(specs,slot,timeout,params) {
  const {a,b,seed,size}=slot;
  const orders=[0,0], sent=[0,0], firstHall=[null,null], firstDamage=[null,null], peakArmy=[0,0];
  const workers=[new Set(),new Set()];
  let last;
  function afterTurn(s,pair) {
    last=s;
    const army=[0,0];
    for (const u of s.units) {
      if (u.kind==='worker') workers[u.side].add(u.id);
      else army[u.side]++;
    }
    for (const h of s.buildings) if (h.kind==='barracks' && !h.left) firstHall[h.side]??=s.tick;
    for (const i of [0,1]) {
      sent[i]+=pair[i].length;
      peakArmy[i]=Math.max(army[i],peakArmy[i]);
      if (s.teams[i].hp<HP) firstDamage[i]??=s.tick;
    }
  }
  const log=await play(seed,[specs[a],specs[b]],timeout,size,
    {params:a===0?[params,null]:[null,params],afterTurn});
  for (const [,blue,red] of log.orders) {
    orders[0]+=blue.length;
    orders[1]+=red.length;
  }
  for (const u of last.units) workers[u.side].delete(u.id);
  return {log,row:{...slot,...log.result,mined:last.teams.map(t=>t.mined),kills:last.teams.map(t=>t.kills),
    workersLost:workers.map(set=>set.size),peakArmy,firstHall,firstDamage,orders,ignored:sent.map((n,i)=>n-orders[i])}};
}

function stats(games) {
  let wins=0,draws=0,margin=0;
  for (const g of games) {
    const side=g.a===0?0:1;
    if (g.winner===side) wins++;
    if (g.winner<0) draws++;
    margin+=g.score[side]-g.score[1-side];
  }
  return {wins,draws,losses:games.length-wins-draws,points:wins+draws/2,margin};
}

// Two independently trained files are often both called best.bot.js.
function labels(specs) {
  const names=specs.map(s=>path.basename(s).slice(0,64));
  return names.map((name,i)=>names.indexOf(name)===names.lastIndexOf(name)?name:
    ('P'+(i+1)+' · '+name).slice(0,64));
}

async function evaluate(specs,slots,timeout,params,folder) {
  const games=[];
  for (const slot of slots) {
    const {log,row}=await match(specs,slot,timeout,params);
    if (folder) {
      const names=labels(specs);
      log.players=[names[row.a],names[row.b]];
      const stem='game-'+String(games.length+1).padStart(3,'0');
      row.html=stem+'.html';
      fs.writeFileSync(path.join(folder,stem+'.json'),JSON.stringify(log)+'\n');
      fs.writeFileSync(path.join(folder,row.html),render(log));
    }
    games.push(row);
  }
  return {games,summary:stats(games)};
}

// Coordinate search. Only training games can influence which parameters ship.
async function tune(specs,slots,timeout,trials) {
  const file=specs[0];
  if (!/\.bot\.js$/i.test(file)) throw Error('Training requires a single-file .bot.js with space');
  const meta=execFileSync(process.execPath,[path.join(__dirname,'agent.js'),file,'--describe'],
    {timeout,windowsHide:true,encoding:'utf8',maxBuffer:65536});
  const {space,defaults}=JSON.parse(meta);
  if (!Object.values(space).some(v=>new Set(v).size>1)) throw Error('Provide at least one tunable parameter in space');
  const history=[],seen=new Set();
  let best;
  async function attempt(params) {
    const key=JSON.stringify(params);
    if (seen.has(key)||history.length>=trials) return;
    seen.add(key);
    const {summary}=await evaluate(specs,slots,timeout,params);
    const entry={params,...summary};
    history.push(entry);
    console.error('Trial',history.length,key,summary.points+'/'+slots.length);
    if (!best || entry.points>best.points || (entry.points===best.points && entry.margin>best.margin)) best=entry;
  }
  await attempt(defaults);
  while (history.length<trials) {
    const start=history.length;
    for (const [key,choices] of Object.entries(space)) {
      for (const value of choices) await attempt({...best.params,[key]:value});
    }
    if (history.length===start) break;
  }
  return {history,best};
}

function options(argv) {
  const str={type:'string'};
  const {positionals:[mode,...args],values:v}=parseArgs({args:argv,allowPositionals:true,options:{
    size:str,seeds:str,holdout:str,trials:str,timeout:str,out:str,help:{type:'boolean',short:'h'}
  }});
  if (v.help||!mode) return;
  if (!['test','duel','train'].includes(mode)||args.length<1||mode==='duel'&&args.length!==2||args.includes('-'))
    throw Error('Use node league.js --help. Duel needs two players. Stdin is for arena.js only.');
  if (mode!=='train' && (v.holdout!==undefined||v.trials!==undefined)) throw Error('Use train for --holdout or --trials');
  const specs=args.length>1?args:[args[0],'rush','forge','flank'];
  const size=v.size??(mode==='duel'?'all':'small');
  const maps=size==='all'?Object.keys(sizes):[size];
  if (maps.some(m=>!Object.hasOwn(sizes,m))) throw Error('Unknown map size');
  const trainSeeds=seeds(v.seeds??(mode==='duel'?'42':'0,1'));
  const holdout=mode==='train'?seeds(v.holdout??'101,102'):[];
  if (holdout.some(k=>trainSeeds.includes(k))) throw Error('Training and holdout seeds must be disjoint');
  const trials=Number(v.trials??7),timeout=Number(v.timeout??5000);
  if (![trials,timeout].every(n=>Number.isInteger(n)&&n>0&&n<=2147483647)||mode==='train'&&trials<2)
    throw Error('Use positive integers and at least two trials');
  const parent=path.join(__dirname,'runs');
  const folder=path.resolve(v.out??path.join(parent,mode+'-'+Date.now()));
  return {specs,mode,maps,trainSeeds,holdout,trials,timeout,folder};
}

async function main(argv) {
  const config=options(argv);
  if (!config) return console.log([
    'node league.js duel bots/kestrel.bot.js bots/bastion.bot.js [--size all --seeds 42]',
    'node league.js test bots/starter.bot.js [rush forge flank] [--size small --seeds 0,1]',
    'node league.js train bots/starter.bot.js [rush forge flank] [--trials 7 --seeds 0,1 --holdout 101,102]',
    'Maps: small, medium, large, all. Every match is repeated with swapped sides.',
    'Optional: --timeout 5000 (ms per turn), --out NEW_DIRECTORY. Only run trusted local files.'
  ].join('\n'));
  const {specs,mode,maps,trainSeeds,holdout,trials,timeout,folder}=config;
  fs.mkdirSync(path.dirname(folder),{recursive:true});
  fs.mkdirSync(folder);
  console.error('Output:',folder);
  const slots=schedule(specs.length,maps,trainSeeds);
  let training,final=slots;
  if (mode==='train') {
    const source=fs.readFileSync(specs[0],'utf8');
    const {history,best}=await tune(specs,slots,timeout,trials);
    final=schedule(specs.length,maps,holdout);
    const baseline=await evaluate(specs,final,timeout);
    training={trainSeeds,holdout,history,best,baselineHoldout:baseline.summary};
    fs.writeFileSync(path.join(folder,'training.json'),JSON.stringify(training,null,2)+'\n');
    // Export the strategy itself, so the exact submission is tested and portable.
    specs[0]=path.join(folder,'best.bot.js');
    fs.writeFileSync(specs[0],source+'\n;module.exports.defaults='+JSON.stringify(best.params)+';\n');
  }
  const {games,summary}=await evaluate(specs,final,timeout,undefined,folder);
  const data={players:labels(specs),games,summary,training};
  fs.writeFileSync(path.join(folder,'report.json'),JSON.stringify(data,null,2)+'\n');
  fs.writeFileSync(path.join(folder,'index.html'),require('./js/ui/league.js')(data));
  console.log(JSON.stringify({folder,summary,baselineHoldout:training?.baselineHoldout,params:training?.best.params}));
}
if (require.main===module) main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={main,options,match,stats,schedule,tune};
