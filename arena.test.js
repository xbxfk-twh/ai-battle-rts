'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const {once} = require('node:events');
const {Match, replay, sizes, types, dist, vacant} = require('./js/core/game.js');
const {width:W, height:H, limit:LIMIT}=sizes.small;
const Bots = require('./js/core/bots.js');
const {play, render} = require('./arena.js');

const fresh=(seed=0,size='small')=>new Match(seed,['rush','forge'],size);
const advance=(game,n)=>{ for (let i=0;i<n&&!game.state.result;i++) game.advance([]); };

test('the recorded orders reproduce every tick, including construction and damage', () => {
  const g=fresh(), frames=[JSON.stringify([g.state,[]])];
  const completed=new Set(), trained=new Set();
  while (!g.state.result) {
    const pair=g.log.players.map((name,i)=>Bots.decide(name,g.state,i));
    g.advance(pair,(s,hits)=>{
      const occupied=new Set();
      for (const u of s.units) {
        assert.ok(u.hp>0 && u.hp<=types[u.kind].hp);
        assert.equal(s.terrain[u.y][u.x],'.');
        const p=u.x+u.y*W;
        assert.ok(!occupied.has(p));
        occupied.add(p);
        assert.ok(!s.buildings.some(b=>dist(u,b)<=types[b.kind].r));
        assert.ok(!s.mines.some(m=>dist(u,m)===0));
        trained.add(u.kind);
      }
      for (const b of s.buildings) if (!b.left) completed.add(b.kind);
      assert.ok(s.teams.every(t=>t.gold>=0));
      frames.push(JSON.stringify([s,hits]));
    });
  }
  assert.equal(completed.size,4);
  assert.equal(trained.size,5);
  const log=JSON.parse(JSON.stringify(g.log));
  const end=replay(log,(s,hits)=>assert.equal(JSON.stringify([s,hits]),frames[s.tick]));
  assert.deepEqual(end,g.state);
  assert.equal(end.result.reason,'base');
  const {size,...legacy}=log;
  assert.equal(size,'small');
  assert.deepEqual(replay({...legacy,version:2}),end);
  assert.throws(()=>replay(legacy),/Invalid/);
  assert.throws(()=>replay({...log,size:'constructor'}),/Invalid/);
  assert.throws(()=>g.advance([]));
  log.result.tick++;
  assert.throws(()=>replay(log),/mismatch/);
  assert.throws(()=>replay({...log,version:1}),/Invalid/);
  assert.throws(()=>fresh(-1),/seed/);
});

for (const [size,{width:W,height:H}] of Object.entries(sizes))
test(size+' map symmetry, reachable mines and no diagonal traversal through blockers',()=>{
  for (const seed of [0,1404,0xffffffff,...Array.from({length:48},(_,i)=>i+1)]) {
    const {state:s,nav}=fresh(seed,size);
    assert.equal(s.terrain.length,H);
    assert.ok(s.terrain.every(row=>row.length===W));
    assert.equal(s.mines.length,{small:10,medium:16,large:24}[size]);
    for (let i=0;i<s.mines.length;i+=2) {
      const a=s.mines[i], b=s.mines[i+1];
      assert.deepEqual([a.x+b.x,a.y+b.y,a.gold],[W-1,H-1,b.gold]);
    }
    const tiles=s.terrain.join('');
    assert.equal(tiles,[...tiles].reverse().join(''));
    const base=s.buildings[0], d=nav.field(base.x,base.y,2);
    for (const m of s.mines) assert.ok([1,-1,W,-W].some(j=>d[m.x+m.y*W+j]<30000));
    assert.ok(!d.some((n,i)=>n===30000&&!nav.blocked[i]));
    for (let i=0;i<W*H;i++) for (const j of nav.links[i]) {
      if (Math.abs(j)===1||Math.abs(j)===W) continue;
      const y=j>0?W:-W;
      assert.ok(!nav.blocked[i+y]&&!nav.blocked[i+j-y]);
    }
  }
});

test('parallel matches use independent bounds, paths and building sites beyond the small map',()=>{
  const medium=new Match(0,['rush','forge']);
  assert.equal(medium.state.size,'medium');
  assert.throws(()=>fresh(0,'unknown'),/size/);
  const games=[fresh(0,'large'),medium,fresh()];
  const orders=games.map(g=>{
    const {width,height}=g.rules, s=g.state;
    let x=width-4;
    const y=height-4;
    while (x>0 && !vacant(s,'tower',x,y)) x--;
    assert.ok(x>width*.6);
    const u=s.units[3];
    return [['move',u.id,width,y],['move',u.id,x,height],['build',u.id,'tower',x,y]];
  });
  for (let i=0;i<95;i++) games.forEach((g,j)=>g.advance(i?[]:[orders[j]]));
  games.forEach((g,j)=>{
    const [,,kind,x,y]=orders[j][2];
    const b=g.state.buildings.find(b=>b.kind===kind);
    assert.deepEqual(g.log.orders[0][1],[orders[j][2]]);
    assert.deepEqual([b.side,b.x,b.y,b.left],[0,x,y,0]);
    advance(g,g.rules.limit/10);
    assert.equal(g.log.result.tick,g.rules.limit);
    assert.deepEqual(replay(g.log),g.state);
  });
});

test('same strategy mirrors exactly, exchanging bots exchanges outcomes',()=>{
  for (const name of Bots.names) {
    const {result}=Bots.demo(19,[name,name],'small');
    assert.equal(result.tick,LIMIT);
    assert.equal(result.winner,-1);
  }
  for (const size of Object.keys(sizes)) for (const seed of size==='small'?[0,16,42,0xffffffff]:[0]) {
    const a=Bots.demo(seed,['rush','forge'],size).result, b=Bots.demo(seed,['forge','rush'],size).result;
    assert.equal(a.tick,b.tick);
    assert.deepEqual(a.hp,b.hp.reverse());
    assert.deepEqual(a.score,b.score.reverse());
    assert.equal(a.winner,b.winner<0?-1:1-b.winner);
  }
});

test('gold comes from a finite node only upon delivery; no passive income',()=>{
  const g=fresh(), {mines,teams,units}=g.state;
  const w=units[0],m=mines[0], gold=teams[0].gold;
  m.gold=3;
  let carried=false,paid=false;
  for (let i=0;i<10;i++) g.advance(i?[]:[[['mine',w.id,m.id]]],()=>{
    if (w.cargo) {
      carried=true;
      assert.equal(m.gold,0);
      assert.equal(teams[0].gold,gold);
    }
    if (teams[0].gold>gold) paid=true;
  });
  assert.ok(carried&&paid);
  assert.equal(teams[0].gold,gold+3);
  assert.equal(teams[1].gold,gold);
  assert.equal(w.order[0],'hold');
});

test('raiders can intercept cargo before any gold reaches the treasury',()=>{
  const g=fresh(), s=g.state, w=s.units[0], rider=s.units.at(-1), m=s.mines[0];
  Object.assign(w,{x:m.x+1,y:m.y+1,hp:1});
  Object.assign(rider,{x:w.x+1,y:w.y,cd:14});
  s.units=[w,rider];
  const stock=m.gold;
  g.advance([[['mine',w.id,m.id]],[['attack',rider.id,w.id]]]);
  advance(g,2);
  assert.equal(stock-m.gold,5);
  assert.equal(s.teams[0].mined,0);
  assert.ok(!s.units.includes(w));
});

test('a stationary squad blocking the straight route can be bypassed',()=>{
  const g=fresh(),s=g.state,scout=s.units[4];
  s.terrain=s.terrain.map((row,y)=>y>=6&&y<=10?row.slice(0,19)+'.'.repeat(10)+row.slice(29):row);
  g.nav.refresh();
  Object.assign(scout,{x:21,y:8});
  s.units=[scout,...[7,8,9].map((y,i)=>Object.assign(s.units[i],{x:22,y}))];
  g.advance([[['move',scout.id,27,8]]]);
  advance(g,5);
  assert.deepEqual([scout.x,scout.y],[27,8]);
});

test('foundations require an on-site worker; pausing, assisting, training and rallying work',()=>{
  const g=fresh(), s=g.state, w=s.units[3], y=w.y;
  const pos=[9,y];
  g.advance([[['build',w.id,'barracks',...pos]]]);
  const b=s.buildings.at(-1);
  assert.equal(b.kind,'barracks');
  assert.ok(b.left>0);
  const left=b.left;
  g.advance([[['hold',w.id],['train',b.id,'guard']]]);
  assert.equal(b.left,left);
  assert.equal(b.training,null);
  g.advance([[['assist',w.id,b.id]]]);
  advance(g,4);
  assert.equal(b.hp,types.barracks.hp);
  assert.equal(b.left,0);
  g.advance([[['train',b.id,'guard'],['rally',b.id,7,y+2]]]);
  assert.ok(b.training.left>0);
  advance(g,6);
  const soldier=s.units.find(u=>u.kind==='guard');
  assert.deepEqual([soldier.x,soldier.y],[7,y+2]);
});

test('a worker must walk to an outpost, cancelling before arrival releases the cost',()=>{
  const g=fresh(), s=g.state,w=s.units[0], initial=s.teams[0].gold;
  g.advance([[['build',w.id,'tower',8,w.y+4]]]);
  assert.equal(w.order[0],'place');
  assert.equal(s.teams[0].gold,initial-types.tower.cost);
  assert.equal(s.buildings.length,2);
  g.advance([[['hold',w.id]]]);
  assert.equal(s.teams[0].gold,initial);
});

test('orders can redirect one unit in both axes without affecting the rest',()=>{
  const g=fresh(),s=g.state, scout=s.units[4], other=s.units[2];
  const y=scout.y;
  g.advance([[['move',scout.id,9,y+4]]]);
  advance(g,3);
  assert.deepEqual([scout.x,scout.y],[9,y+4]);
  g.advance([[['move',scout.id,6,y-2]]]);
  advance(g,4);
  assert.deepEqual([scout.x,scout.y],[6,y-2]);
  assert.equal(other.order[0],'hold');
});

test('foreign, blocked, malformed and unaffordable orders cannot modify the world',()=>{
  const g=fresh(),s=g.state, w=s.units[0], mine=s.mines[0];
  s.teams[0].gold=30;
  g.advance([[['move',s.units.at(-1).id,5,3],['move',w.id,0,0],['build',w.id,'tower',mine.x,mine.y],
    ['build',w.id,'camp',5,s.buildings[0].y],['build',w.id,'barracks',9,8],
    ['train',1,'constructor'],['train',1,'guard'],['attack',w.id,w.id],['move',w.id,3,2.5]]]);
  assert.equal(g.log.orders.length,0);
  assert.equal(s.teams[0].gold,30);
});

test('disputed sites are refunded; lethal attacks resolve simultaneously',()=>{
  const g=fresh(),s=g.state;
  const a=s.units[0], b=s.units[5], y=s.buildings[0].y+3;
  s.units=[a,b];
  Object.assign(a,{x:6,y});
  Object.assign(b,{x:8,y});
  g.advance([[['build',a.id,'tower',7,y]],[['build',b.id,'tower',7,y]]]);
  assert.deepEqual(s.teams.map(t=>t.gold),[68,68]);
  assert.equal(s.buildings.length,2);
  for (const [i,u] of [a,b].entries()) {
    const target=s.buildings[1-i];
    Object.assign(u,{x:target.x+2,y:target.y,kind:'guard'});
    target.hp=1;
  }
  g.advance([[['attack',a.id,s.buildings[1].id]],[['attack',b.id,s.buildings[0].id]]]);
  assert.equal(s.result.tick,11);
  assert.equal(s.result.winner,-1);
  assert.deepEqual(s.result.hp,[0,0]);
});

test('standalone export inlines the viewer and quotes untrusted names', () => {
  const log=Bots.demo(0);
  log.players[0]='</script><script>alert(1)</script>';
  const html=render(log);
  assert.ok(html.includes('id="recording"'));
  assert.doesNotMatch(html,/<script src=|<link rel="stylesheet"|<script>alert/);
});

test('an external bot and a caller using stdin can finish the same game', {timeout:15000}, async t => {
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'pinefront-'));
  const file=path.join(folder,'test bot.cjs');
  t.after(()=>{ fs.unlinkSync(file); fs.rmdirSync(folder); });
  fs.writeFileSync(file, "require('node:readline').createInterface({input:process.stdin}).on('line',()=>console.log('[]'));");
  const child=spawn(process.execPath,[path.join(__dirname,'arena.js'),'--size','large','--p1','-','--p2',file],{windowsHide:true});
  t.after(()=>child.kill());
  const done=once(child,'close');
  let count=0, result;
  for await (const line of createInterface({input:child.stdout})) {
    const msg=JSON.parse(line);
    if (msg.winner!==undefined) { result=msg; break; }
    assert.equal(msg.side,0);
    assert.equal(msg.tick,count++*10);
    assert.equal(msg.size,'large');
    if (msg.tick===0) for (const [k,v] of Object.entries(sizes.large)) assert.equal(msg.rules[k],v);
    child.stdin.write('[]\n');
  }
  assert.equal((await done)[0],0);
  assert.equal(count,sizes.large.limit/10);
  assert.equal(result.size,'large');
  assert.equal(result.winner,-1);
  fs.writeFileSync(file,"console.log('bad output');");
  await assert.rejects(play(0,[file,'rush'],3000),/test bot/);
  fs.writeFileSync(file,"process.stdin.resume();");
  await assert.rejects(play(0,['forge',file],100),/timeout/);
});
