'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {entry,fixtures,standings}=require('./season');
const {render}=require('../arena');
const {collect}=require('./submission');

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
  for (const name of ['kestrel','rush','-dash','mixedCase','blue--fox','abc.js','a'.repeat(40)])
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

test('published replays reference shared scripts and escape embedded data',()=>{
  const html=render({players:['</script><script>bad()</script>','abc']},true);
  assert.match(html,/src="\.\.\/js\/core\/game.js"/);
  assert.match(html,/href="\.\.\/js\/ui\/viewer.css"/);
  assert.doesNotMatch(html,/<script>bad/);
});
