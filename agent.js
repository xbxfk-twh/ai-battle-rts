#!/usr/bin/env node
'use strict';
// One process per entrant per game. Never load a strategy in the referee.
const path=require('node:path');
const {createInterface}=require('node:readline');
const {types,dist,vacant,nearby,canHit,producer}=require('./js/core/game.js');
const tactics=require('./js/core/tactics.js');

async function run(file,arg) {
  const bot=require(path.resolve(file));
  const decide=typeof bot==='function'?bot:bot.decide;
  if (typeof decide!=='function') throw Error('Export a function or {decide, space} from '+file);
  const space=bot.space??{};
  if (typeof space!=='object'||Array.isArray(space)) throw Error('space must be an object');
  const defaults={};
  for (const [key,values] of Object.entries(space)) {
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(key)||!Array.isArray(values)||!values.length||
      values.some(v=>!Number.isFinite(v)&&typeof v!=='string'&&typeof v!=='boolean'))
      throw Error('Invalid parameter choices for '+key);
    defaults[key]=bot.defaults?.[key]??values[0];
    if (!values.includes(defaults[key])) throw Error('Default outside space: '+key);
  }
  if (arg==='--describe') return console.log(JSON.stringify({space,defaults}));
  const params={...defaults,...JSON.parse(arg||'{}')};
  const api={types,dist,vacant,nearby,tactics,canHit,producer};
  let rules;
  for await (const line of createInterface({input:process.stdin})) {
    const s=JSON.parse(line);
    rules??=s.rules;
    s.rules=rules;
    const commands=await decide(s,params,api);
    if (!Array.isArray(commands)) throw Error('decide() must return an array, tick '+s.tick);
    process.stdout.write(JSON.stringify(commands)+'\n');
  }
}
if (require.main===module) run(process.argv[2],process.argv[3]).catch(err=>{
  console.error(err.stack);
  process.exit(1);
});
module.exports={nearby};
