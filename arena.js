#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {parseArgs} = require('node:util');
const Pine = require('./js/core/game.js');
const Bots = require('./js/core/bots.js');

function launch(spec, params, contest) {
  const file = path.resolve(spec);
  if (contest) {
    if (!file.endsWith('.bot.js') || !fs.lstatSync(file).isFile()) throw Error('Expected a regular .bot.js file');
    const env=process.platform==='win32'?{SystemRoot:process.env.SystemRoot}:{};
    return spawn(process.execPath,['--max-old-space-size=96',path.join(__dirname,'competition','runner.js'),file],
      {env,windowsHide:true,stdio:['pipe','pipe','inherit']});
  }
  if (!fs.statSync(file).isFile()) throw Error('Bot file required');
  if (file.toLowerCase().endsWith('.bot.js')) {
    return spawn(process.execPath,[path.join(__dirname,'agent.js'),file,JSON.stringify(params??{})],
      {windowsHide:true, stdio:['pipe','pipe','inherit']});
  }
  const ext = path.extname(file).toLowerCase();
  const runner = ['.js','.cjs','.mjs'].includes(ext) ? process.execPath : ext === '.py' ? 'python' : null;
  return spawn(runner || file, runner ? [file] : [], {windowsHide:true, stdio:['pipe','pipe','inherit']});
}

function player(spec, side, timeout, params, contest) {
  if (Bots.names.includes(spec)) return {name: spec, decide: s => Bots.decide(spec,s,side,params)};
  const child = spec === '-' ? null : launch(spec,params,contest);
  const name = child ? path.basename(spec).slice(0,64) : 'stdio';
  const input = child?.stdout ?? process.stdin, output = child?.stdin ?? process.stdout;
  let pending, failure, buffer = '';
  function fail(err) {
    failure ??= Error(name + ': ' + err.message);
    pending?.reject(failure);
  }
  function receive(chunk) {
    buffer += chunk;
    if (buffer.length > 65536 || !pending) return fail(Error('unexpected output or line > 64 KiB'));
    if (!buffer.includes('\n')) return;
    try {
      const commands = JSON.parse(buffer);
      if (!Array.isArray(commands)) throw Error('expected a JSON array');
      if (contest && commands.some(c=>!Array.isArray(c) ||
        c.some(v=>typeof v!=='string'&&!Number.isFinite(v)))) throw Error('expected arrays of strings and numbers');
      buffer = '';
      pending.resolve(commands);
      pending = null;
    } catch (err) { fail(err); }
  }
  function ended() { fail(Error('bot disconnected')); }
  child?.on('error', fail);
  output.on('error', fail);
  input.setEncoding('utf8').on('data',receive).on('end',ended).on('error',fail);
  return {
    name, close() {
      if (child) child.kill('SIGKILL');
      else {
        input.pause().off('data',receive).off('end',ended).off('error',fail);
        output.off('error',fail);
      }
    },
    async decide(s) {
      if (failure) throw failure;
      const timer = setTimeout(() => fail(Error('response timeout')), timeout);
      try {
        return await new Promise((resolve,reject) => {
          pending = {resolve,reject};
          const rules = s.tick ? undefined : Pine.rulesFor(s.size);
          output.write(JSON.stringify({side, rules, ...Pine.observe(s,side)}) + '\n');
        });
      } finally { clearTimeout(timer); }
    }
  };
}

async function play(seed, specs, timeout=5000, size=Pine.rules.size, options={}) {
  const players = [];
  Pine.rulesFor(size);
  if (specs.every(spec => spec === '-')) throw Error('Only one side can use stdin');
  try {
    for (const spec of specs) players.push(player(spec,players.length,timeout,options.params?.[players.length],options.contest));
    const game = new Pine.Match(seed,players.map(p => p.name),size);
    while (!game.state.result) {
      const pair = await Promise.all(players.map(p => p.decide(game.state)));
      game.advance(pair);
      options.afterTurn?.(game.state,pair);
    }
    return game.log;
  } finally {
    for (const p of players) p.close?.();
  }
}

// Use exactly the scripts and stylesheet of the offline viewer.
function render(log,shared=false) {
  const read = file => fs.readFileSync(path.join(__dirname,file),'utf8');
  const template=read('index.html');
  const page=shared?template.replaceAll('="js/','="../js/').replaceAll('="bots/','="../bots/')
    .replace('</head>','<style>@font-face{font-family:Pine;src:url(../assets/pine.woff)}</style></head>')
    .replace('<div class="brand">','<a class="brand" title="返回赛场" href="../index.html#'+
      (['small','medium','large'].includes(log.size)?log.size:'small')+'">')
    .replace(/<span>PINEFRONT<\/span>\s*<\/div>/,'<span>返回赛场</span></a>'):template
    .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_,file) => '<style>'+read(file)+'</style>')
    .replace(/<script src="([^"]+)"><\/script>/g, (_,file) => '<script>'+read(file)+'</script>');
  return page.replace('<!--recording-->', () => '<script type="application/json" id="recording">'+
      JSON.stringify(log).replaceAll('<','\\u003c')+'</script>');
}

async function main() {
  const string = {type:'string'};
  const {values:v} = parseArgs({options:{seed:string, size:string, p1:string, p2:string, out:string,
    replay:string, html:string, timeout:string, help:{type:'boolean',short:'h'}}});
  if (v.help) return console.log([
    'node arena.js [--size medium] [--seed 42] [--p1 rush] [--p2 forge] [--out match.json] [--html match.html]',
    'Map sizes: small (72x36), medium (112x56, default), large (160x80)',
    'node arena.js --replay match.json [--html match.html]',
    'Bots: ember, tide, kestrel, bastion, starter, rush, forge, flank, - (stdin/stdout), trusted .bot.js (decide), .js, .py or executable path.',
    'Use --timeout 5000 (ms) or node league.js --help for training and paired matches.'
  ].join('\n'));
  const timeout = Number(v.timeout ?? 5000);
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 2147483647) throw Error('Invalid timeout');
  let log;
  if (v.replay) {
    if (v.size!==undefined) throw Error('Replay size is fixed by the recording. Omit --size.');
    log = JSON.parse(fs.readFileSync(v.replay,'utf8'));
    Pine.replay(log);
  } else {
    log = await play(Number(v.seed ?? 42), [v.p1 ?? 'rush', v.p2 ?? 'forge'], timeout, v.size);
  }
  if (v.out) fs.writeFileSync(v.out, JSON.stringify(log)+'\n');
  if (v.html) fs.writeFileSync(v.html, render(log));
  console.log(JSON.stringify({seed:log.seed, size:log.size??'small', players:log.players, ...log.result}));
}

if (require.main === module) main().catch(err => { console.error(err.message); process.exitCode = 1; });
module.exports = {play, render};
