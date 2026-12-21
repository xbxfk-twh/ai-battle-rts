'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {play}=require('./arena.js');
const {main,options,schedule,stats}=require('./league.js');
const {Match,replay,dist,types}=require('./js/core/game.js');
const {nearby}=require('./agent.js');
const renderTable=require('./js/ui/league.js');

function temp(t) {
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'pinefront league-'));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  return folder;
}

test('both bots get usable rally points even when aimed at a blocked area',()=>{
  for (const size of ['small','medium','large']) {
    const {state:s}=new Match(0,['a','b'],size);
    const [a,b]=s.buildings.map(o=>nearby({...s,side:o.side},o.x,o.y));
    assert.equal(a.x+b.x,s.terrain[0].length-1);
    assert.equal(a.y+b.y,s.terrain.length-1);
    for (const q of [a,b]) {
      assert.equal(s.terrain[q.y][q.x],'.');
      assert.ok(s.buildings.every(o=>dist(o,q)>types[o.kind].r));
      assert.ok(s.mines.every(o=>dist(o,q)>0));
    }
  }
});

test('paired schedule and points count by entrant, independent of seat',()=>{
  const slots=schedule(3,['medium','large'],[1,2]);
  assert.equal(slots.length,16);
  for (let j=0;j<slots.length;j+=2) {
    const {a,b,...map}=slots[j];
    assert.deepEqual(slots[j+1],{a:b,b:a,...map});
  }
  const rows=[1,1,-1].map((winner,i)=>({...slots[i],winner,score:[80,60]}));
  assert.deepEqual(stats(rows),{wins:1,draws:1,losses:1,points:1.5,margin:20});
  assert.throws(()=>options(['train','x.bot.js','--seeds','1,02','--holdout','2']),/disjoint/);
  assert.throws(()=>options(['test','x','--seeds','1,']),/integer seeds/);
  assert.throws(()=>options(['duel','rush','-']),/Stdin/);
});

test('function adapter retains rules, uses an independent process, and supports timeouts',async t=>{
  const dir=temp(t), file=path.join(dir,'test case.bot.js');
  fs.writeFileSync(file,"module.exports=(s,p,{dist,types,vacant})=>{if (!s.rules || !types.bow || !dist || !vacant || s.rules.width!==72)throw Error();return []}");
  const log=await play(7,[file,file],5000,'small');
  assert.equal(log.result.winner,-1);
  assert.deepEqual(log.orders,[]);
  fs.writeFileSync(file,'module.exports=()=>new Promise(()=>{});');
  await assert.rejects(play(9,[file,'forge'],300,'small'),/timeout|disconnected/);
});

test('training tests the exported winner on disjoint maps, saves valid HTML and never replaces source',async t=>{
  const dir=temp(t),file=path.join(dir,'candidate.bot.js'),out=path.join(dir,'out');
  // Both survive, so the training margin (not the tournament outcome) breaks the tie.
  const source="module.exports={space:{mine:[false,true]},decide(s,p){if(!p.mine||s.tick>20)return [];const u=s.units.find(u=>u.side===s.side);return !s.tick?[['train',s.buildings[s.side].id,'worker']]:u?[['mine',u.id,s.mines[s.side].id]]:[]}}";
  fs.writeFileSync(file,source);
  const args=['train',file,file,'--seeds','1','--holdout','31','--trials','2','--out',out];
  await main(args);
  const read=name=>fs.readFileSync(path.join(out,name),'utf8');
  const {games,summary,training}=JSON.parse(read('report.json'));
  assert.equal(training.history.length,2);
  assert.equal(training.baselineHoldout.draws,2);
  assert.equal(summary.draws,2);
  assert.ok(summary.margin>0);
  assert.deepEqual(training.best.params,{mine:true});
  assert.equal(games.length,2);
  assert.ok(games.every(g=>g.seed===31));
  assert.equal(fs.readFileSync(file,'utf8'),source);
  assert.ok(read('index.html').includes('game-002.html'));
  for (const g of games) {
    const log=JSON.parse(read(g.html.replace('.html','.json')));
    assert.equal(replay(log).result.winner,g.winner);
    assert.ok(read(g.html).includes('id="recording"'));
    const side=g.a===0?0:1;
    assert.ok(g.mined[side]>0);
    assert.equal(g.orders[side],2);
    assert.equal(g.ignored[side],0);
  }
  await assert.rejects(main(args),/EEXIST/);
  const html=renderTable({players:['<script>bad()</script>','bot'],games});
  assert.doesNotMatch(html,/<script>bad/);
  assert.throws(()=>renderTable({players:['a','b'],games:[{...games[0],html:'../untrusted.html'}]}));
});
