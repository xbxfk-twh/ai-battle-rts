'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {entry,entrants,fixtures,standings,features,publish,selectFeatures,addArchive,loadLog,judge}=require('./season');
const {render}=require('../arena');
const {collect}=require('./submission');
const puzzle=require('../js/ui/challenge');
const bots=require('../js/core/bots');
const watch=require('../js/ui/director');

test('PR check accepts only the author’s one file at the recorded revision',async()=>{
  const pr={user:{login:'RiverFox'},number:9,changed_files:1,head:{sha:'abc'}};
  const diff={filename:'entries/riverfox.bot.js',status:'added',sha:'file-id'};
  const bytes=Buffer.from('module.exports=()=>[];');
  const revision={type:'file',encoding:'base64',size:bytes.length,content:bytes.toString('base64'),sha:'file-id'};
  const mock=(changes,item)=>route=>{
    if (route.includes('/pulls/9/files')) return changes;
    assert.equal(route,'/repos/test/game/contents/entries/riverfox.bot.js?ref=abc');
    return item;
  };
  assert.deepEqual(await collect(pr,'test/game',mock([diff],revision)),{file:'riverfox.bot.js',bytes});
  await assert.rejects(collect(pr,'test/game',mock([diff,diff])),/only entries/);
  await assert.rejects(collect(pr,'test/game',mock([{...diff,filename:'entries/other.bot.js'}])),/only entries/);
  await assert.rejects(collect(pr,'test/game',mock([diff],{...revision,sha:'later'})),/revision/);
});

test('entrant files must be regular, small and uniquely named',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pine-season-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const target=path.join(dir,'blue-fox.bot.js');
  fs.writeFileSync(target,'module.exports=()=>[]');
  assert.equal(entry(target).id,'blue-fox');
  for (const name of ['kestrel','rush','ember','tide','-dash','mixedCase','blue--fox','abc.js','a'.repeat(40)])
    assert.throws(()=>entry(path.join(dir,name+'.bot.js')),/reserved/);
  fs.writeFileSync(target,Buffer.alloc(49153));
  assert.throws(()=>entry(target),/49152/);
});

test('three equal schedules, mirrored seats, champion does not play itself',()=>{
  const bots=['kestrel','one','two'].map(id=>({id,file:id+'.bot.js'}));
  const schedule=fixtures(bots);
  assert.equal(schedule.length,198);
  assert.equal(new Set(schedule.map(g=>g.href)).size,198);
  for (let i=0;i<schedule.length;i+=2) {
    const {seed,size,blue,red,specs}=schedule[i], g=schedule[i+1];
    assert.notEqual(blue,red);
    assert.deepEqual([seed,size,blue,red,specs],[g.seed,g.size,g.red,g.blue,g.specs.slice().reverse()]);
  }
  const games=schedule.map(g=>({...g,winner:-1}));
  const tied=standings(bots,games);
  for (const rows of Object.values(tied)) {
    assert.ok(rows.every(r=>r.points===9&&r.draws===18&&r.rank===1&&!r.cleared));
    assert.equal(rows.find(r=>r.id==='kestrel').duel,null);
  }
  games.find(g=>g.challenge&&g.blue==='one'&&g.size==='small').winner=0;
  games.find(g=>!g.challenge&&g.red==='two'&&g.size==='large').winner=1;
  const {small,medium,large}=standings(bots,games);
  assert.equal(small.find(r=>r.id==='one').cleared,true);
  assert.deepEqual(small.map(r=>r.rank),[1,1,1]);
  assert.ok(medium.every(r=>r.points===9&&!r.cleared));
  assert.deepEqual(large.map(r=>r.rank),[1,2,2]);
  assert.equal(large[0].id,'two');
  assert.equal(large[0].points,9.5);
});

test('the two hero bots play six unranked games per map in opposite seats',()=>{
  const players=entrants().filter(p=>p.house);
  const all=fixtures(players).map(g=>({...g,winner:g.exhibition?0:-1}));
  assert.equal(new Set(all.map(g=>g.href)).size,360);
  const shows=all.filter(g=>g.exhibition);
  assert.equal(shows.length,18);
  for(const g of shows) {
    assert.deepEqual([g.blue,g.red].sort(),['ember','tide']);
    assert.ok(shows.some(o=>o.size===g.size&&o.seed===g.seed&&o.red===g.blue));
  }
  assert.deepEqual(standings(players,all),standings(players,all.filter(g=>!g.exhibition)));
  for(const href of selectFeatures(all))assert.ok(shows.some(g=>g.href===href));
});

test('contest hero AI agrees with offline play and cannot be merged under a different seat or seed',async t=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pine-map-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const game=fixtures(entrants()).find(g=>g.exhibition&&g.size==='small'&&g.seed===53);
  const {log}=await judge(game);
  const offline=require('../js/core/bots.js').demo(game.seed,[game.blue,game.red],game.size);
  assert.deepEqual(log,offline);
  fs.mkdirSync(path.join(tmp,game.size));
  fs.writeFileSync(path.join(tmp,game.size,path.basename(game.href,'.html')+'.json'),JSON.stringify(log));
  assert.deepEqual(loadLog(tmp,game),log);
  assert.throws(()=>loadLog(tmp,{...game,seed:0}),/Wrong fixture/);
  assert.throws(()=>loadLog(tmp,{...game,red:game.blue,blue:game.red}),/Wrong fixture/);
});

test('published replays reference shared scripts and escape embedded data',()=>{
  const log={size:'large',players:['</script><script>bad()</script>','abc']};
  const html=render(log,true);
  assert.ok(html.includes('href="../index.html#large"'));
  assert.match(html,/<option value="1" selected>1×/);
  assert.match(html,/<option value="0.75">0.75×/);
  assert.doesNotMatch(render(log),/pine\.woff|返回赛场/);
  assert.match(html,/src="\.\.\/js\/core\/game.js"/);
  assert.match(html,/src="\.\.\/bots\/ember.bot.js"/);
  assert.match(html,/src="\.\.\/bots\/tide.bot.js"/);
  assert.match(html,/href="\.\.\/js\/ui\/viewer.css"/);
  assert.match(html,/href="\.\.\/js\/ui\/audio\.css"/);
  assert.match(html,/src="\.\.\/js\/ui\/audio\.js"/);
  assert.doesNotMatch(html,/<script>bad/);
});

test('each battlefield has a local featured replay and all required viewer files',t=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'pine-board-'));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  const players=entrants().filter(p=>p.house);
  const games=fixtures(players).filter(g=>features.has(g.href));
  assert.deepEqual(games.map(g=>g.size).sort(),['large','medium','small']);
  const clips={};
  for(const {href,size} of games)
    clips[size]={href,log:{players:['</script><script>bad()</script>','b']}};
  publish(folder,{repo:'https://github.com/test/rts',season:5,players,games,boards:{},seeds:[51,52,53]},clips);
  const html=fs.readFileSync(path.join(folder,'index.html'),'utf8');
  assert.doesNotMatch(html,/<script>bad|battle\.gif/);
  assert.match(html,/<canvas id="screen"/);
  assert.doesNotMatch(html,/id="archive"/);
  assert.doesNotMatch(html,/<a id="puzzle-link"/);
  assert.equal(fs.existsSync(path.join(folder,'challenge.html')),false);
  assert.match(html,/src="js\/ui\/preview\.js"/);
  assert.match(html,/src="js\/ui\/audio\.js"/);
  assert.ok(fs.statSync(path.join(folder,'js/ui/audio.css')).isFile());
  for(const [,src] of html.matchAll(/<script src="([^"]+)"/g))
    assert.ok(fs.statSync(path.join(folder,src)).isFile());
  for(const asset of ['pine.woff','font-licenses.txt'])
    assert.ok(fs.statSync(path.join(folder,'assets',asset)).isFile());
});

test('one-setting puzzles replay genuine losses and accept only advertised choices',()=>{
  const simulate=({seed,players,size,params})=>bots.demo(seed,players,size,params);
  const winning={medium:'wave-2',large:'wave-7',small:'workers-5'};
  for(const m of puzzle.missions){
    const original=simulate(puzzle.setup(m));
    assert.equal(original.result.winner,1);
    const options=puzzle.options(m);
    assert.equal(options.length,6);
    for(const option of options){
      const {choice,m:scenario}=puzzle.parse('#'+m.size+'-'+option.id);
      assert.equal(scenario,m);
      assert.deepEqual(choice,option);
      assert.deepEqual(puzzle.setup(m,choice).params,[{[choice.key]:choice.value},{}]);
      assert.notEqual(choice.old,choice.value);
    }
    const answer=puzzle.parse('#'+m.size+'-'+winning[m.size]);
    const attempt=simulate(puzzle.setup(m,answer.choice));
    assert.equal(attempt.result.winner,0);
    if(m.size==='medium'){
      const before=watch.record(original).frames, after=watch.record(attempt).frames;
      assert.deepEqual(puzzle.summary(before).buildings,[0,4]);
      assert.ok(before.at(-1).buildings.every(b=>b.kind==='camp'));
      assert.ok(puzzle.summary(after).lastFarm);
      assert.equal(puzzle.summary(before).march-puzzle.summary(after).march,140);
    }
  }
  for(const hash of ['#large-__proto__-2','#medium-wave-999','#small-bows-2&wave-2','#other-wave-2'])
    assert.equal(puzzle.parse(hash).choice,undefined);
  assert.throws(()=>puzzle.setup(puzzle.missions[0],{id:'gold-999'}),/Invalid tactic/);
});

test('season 5 publishes a complete puzzle only alongside its three challenge replays',t=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'pine-puzzle-'));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  const players=entrants().filter(p=>p.house);
  const games=fixtures(players).filter(g=>puzzle.missions.some(m=>m.href===g.href));
  assert.equal(games.length,3);
  for(const g of games)g.winner=1;
  const data={repo:'https://github.com/test/rts',season:5,players,games,boards:{},seeds:[51,52,53]};
  const page=require('./challenge');
  assert.equal(page.render({...data,season:4}),'');
  assert.equal(page.render({...data,games:games.slice(1)}),'');
  assert.equal(page.render({...data,games:games.map(g=>({...g,winner:0}))}),'');
  publish(folder,data,{});
  const home=fs.readFileSync(path.join(folder,'index.html'),'utf8');
  assert.match(home,/<a id="puzzle-link" href="challenge.html"/);
  const html=fs.readFileSync(path.join(folder,'challenge.html'),'utf8');
  assert.match(html,/test\/rts\/issues\/1/);
  for(const name of ['assets/duel.png','assets/pine.woff','js/ui/audio.css','js/ui/challenge.js'])
    assert.ok(fs.statSync(path.join(folder,name)).isFile());
  for(const [,src] of html.matchAll(/<script src="([^"]+)"/g))
    assert.ok(fs.statSync(path.join(folder,src)).isFile());
  for(const text of [home,html])assert.match(text,/property="og:image" content="https:[^"]+\/assets\/duel.png"/);
});

test('a single entrant can preview a real game on each map without house fixtures',()=>{
  const schedule=fixtures([{id:'guest',file:'guest.bot.js'}]);
  const clips=selectFeatures(schedule);
  assert.equal(clips.size,3);
  for (const size of ['small','medium','large']) {
    assert.ok(schedule.some(g=>g.size===size && g.challenge && clips.has(g.href)));
  }
});

test('first-season links keep pointing to the old rules after a season change',t=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pine-archive-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const folder=path.join(tmp,'new'), old=path.join(tmp,'old'), href='games/small-51-a-b.html';
  fs.mkdirSync(path.join(old,'games'),{recursive:true});
  fs.writeFileSync(path.join(old,'scores.json'),JSON.stringify({season:1,games:[{href}]}));
  fs.writeFileSync(path.join(old,href),'original');
  addArchive(folder,old);
  assert.equal(fs.readFileSync(path.join(folder,'season-1',href),'utf8'),'original');
  assert.ok(fs.readFileSync(path.join(folder,href),'utf8').includes('../season-1/'+href));
  const prev=path.join(tmp,'prev'), second='matches/small-51-a-b.html';
  fs.mkdirSync(path.join(prev,'matches'),{recursive:true});
  fs.writeFileSync(path.join(prev,'scores.json'),JSON.stringify({season:2,games:[{href:second}]}));
  fs.writeFileSync(path.join(prev,second),'original v4');
  addArchive(folder,prev,2);
  assert.equal(fs.readFileSync(path.join(folder,'season-2',second),'utf8'),'original v4');
  assert.ok(fs.readFileSync(path.join(folder,second),'utf8').includes('../season-2/'+second));
  const v5=path.join(tmp,'s3'), third='matches3/small-51-ember-tide.html';
  fs.mkdirSync(path.join(v5,'matches3'),{recursive:true});
  fs.writeFileSync(path.join(v5,'scores.json'),JSON.stringify({season:3,archive:true,games:[{href:third}]}));
  fs.writeFileSync(path.join(v5,'index.html'),'<a href="season-2/index.html">S2</a>');
  fs.writeFileSync(path.join(v5,third),'original v5');
  addArchive(folder,v5,3);
  assert.equal(fs.readFileSync(path.join(folder,'season-3',third),'utf8'),'original v5');
  assert.match(fs.readFileSync(path.join(folder,'season-3/index.html'),'utf8'),/href="\.\.\/season-2\//);
  assert.ok(fs.readFileSync(path.join(folder,third),'utf8').includes('../season-3/'+third));
  const v6=path.join(tmp,'s4'), fourth='matches4/medium-52-ember-tide.html';
  fs.mkdirSync(path.join(v6,'matches4'),{recursive:true});
  fs.writeFileSync(path.join(v6,'scores.json'),JSON.stringify({season:4,archive:true,games:[{href:fourth}]}));
  fs.writeFileSync(path.join(v6,'index.html'),'<a href="season-3/index.html">S3</a>');
  fs.writeFileSync(path.join(v6,fourth),'original v6');
  addArchive(folder,v6,4);
  assert.equal(fs.readFileSync(path.join(folder,'season-4',fourth),'utf8'),'original v6');
  assert.ok(fs.readFileSync(path.join(folder,fourth),'utf8').includes('../season-4/'+fourth));
  assert.ok(fixtures(entrants()).every(g=>g.href.startsWith('matches5/')));
});

test('the AI Lab export reproduces every order when evaluated by the competition referee',async t=>{
  const bots=require('../js/core/bots');
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pine-lab-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const seed=51,size='small',players=['ember','kestrel'],params=[{tech:88,adapt:0},{}];
  const specs=players.map((name,i)=>{
    const file=path.join(tmp,'guest-'+i+'.bot.js');
    fs.writeFileSync(file,bots.entry(name,params[i]));
    return entry(file).file;
  });
  const {log}=await judge({specs,blue:players[0],red:players[1],size,seed});
  assert.deepEqual(log,bots.demo(seed,players,size,params));
});
