'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const {once} = require('node:events');
const {Match, replay, sizes, types, levels, upgrade, dist, vacant, Sight, observe} = require('./js/core/game.js');
const {width:W, height:H, limit:LIMIT}=sizes.small;
const Bots = require('./js/core/bots.js');
const {play, render} = require('./arena.js');

const fresh=(seed=0,size='small')=>new Match(seed,['rush','forge'],size);
const advance=(game,n)=>{ for (let i=0;i<n&&!game.state.result;i++) game.advance([]); };

// Most scenarios train a real worker. Combat/path tests position a small squad
// directly so their starting conditions are independent of the built-in bots.
function trainWorker(g,side=0) {
  const pair=[[],[]];
  pair[side].push(['train',g.state.buildings[side].id,'worker']);
  g.advance(pair);
  advance(g,Math.ceil(types.worker.train/g.rules.hz)-1);
  const w=g.state.units.find(u=>u.side===side && u.kind==='worker');
  assert.ok(w);
  return w;
}
function unit(s,side,kind,x,y) {
  assert.ok(vacant(s,'farm',x,y),'occupied spawn '+x+','+y);
  const u={id:s.nextId++,side,kind,x,y,hp:types[kind].hp,order:['hold'],cd:0,work:0,cargo:0,
    fromX:x,fromY:y,walk:0,span:1};
  s.units.push(u);
  return u;
}

test('v9 starts with two bases and no troops; maps have independent physical bounds',()=>{
  for (const [size,w,h,limit] of [['small',72,36,4200],['medium',112,56,4200],['large',160,80,4800]]) {
    const {state:s,log,rules}=fresh(0,size);
    assert.deepEqual([log.version,rules.width,rules.height,rules.limit],[9,w,h,limit]);
    assert.deepEqual(s.units,[]);
    assert.deepEqual(s.buildings.map(b=>[b.kind,b.side,b.left]),[['base',0,0],['base',1,0]]);
    for (const t of s.teams) assert.deepEqual([t.gold,t.pop,t.cap,t.buildings],[rules.initialGold,0,10,1]);
  }
});

test('the recorded orders reproduce every tick, including construction and damage', () => {
  const g=new Match(51,['ember','tide'],'large'), W=g.rules.width;
  const frames=[JSON.stringify([g.state,[]])], casts=new Set();
  const completed=new Set(), trained=new Set();
  while (!g.state.result) {
    const pair=g.log.players.map((name,i)=>Bots.decide(name,g.state,i));
    g.advance(pair,(s,hits)=>{
      const occupied=new Set();
      for (const u of [...s.units,...s.creeps]) {
        assert.ok(u.hp>0 && u.hp<=(u.maxHp??types[u.kind].hp));
        const air=types[u.kind].air;
        assert.ok(s.terrain[u.y]?.[u.x]&&(air||!g.nav.blocked[g.nav.cell(u)]));
        if (u.level) assert.ok(Number.isInteger(u.mana)&&u.mana>=0&&u.mana<=u.maxMana);
        const p=u.x+u.y*W+(air?g.nav.air.length:0);
        assert.ok(!occupied.has(p));
        occupied.add(p);
        if(!air){
          assert.ok(!s.buildings.some(b=>dist(u,b)<=types[b.kind].r));
          assert.ok(!s.mines.some(m=>dist(u,m)===0));
        }
        if (u.side!==2) trained.add(u.kind);
      }
      for (const e of s.effects) {
        assert.ok(e.tick<=s.tick && s.tick-e.tick<12);
        casts.add(e.skill);
      }
      for (const b of s.buildings) if (!b.left) completed.add(b.kind);
      for (const [side,t] of s.teams.entries()) {
        const own=s.buildings.filter(b=>b.side===side);
        const supply=own.reduce((n,b)=>n+(b.left?0:types[b.kind].supply||0),0);
        const troops=s.units.filter(u=>u.side===side).concat(own.map(b=>b.training).filter(Boolean));
        assert.equal(t.pop,troops.reduce((n,u)=>n+types[u.kind].pop,0));
        assert.equal(t.cap,Math.min(g.rules.maxUnits,supply));
        assert.equal(t.buildings,own.length);
        assert.ok(t.gold>=0);
      }
      frames.push(JSON.stringify([s,hits]));
    });
  }
  assert.deepEqual(completed,new Set(['base','farm','camp','barracks','tower','port']));
  assert.deepEqual(trained,new Set(['worker','guard','bow','giant','rider','vanguard','sage','kite','drake','whale']));
  assert.deepEqual(casts,new Set(['cleave','mend','storm','sanctuary']));
  const log=JSON.parse(JSON.stringify(g.log));
  const end=replay(log,(s,hits)=>assert.equal(JSON.stringify([s,hits]),frames[s.tick]));
  assert.deepEqual(end,g.state);
  assert.equal(end.result.reason,'elimination');
  assert.equal(end.result.buildings[1-end.result.winner],0);
  assert.throws(()=>replay({...log,size:undefined}),/Invalid/);
  assert.throws(()=>replay({...log,size:'constructor'}),/Invalid/);
  assert.throws(()=>g.advance([]));
  log.result.tick++;
  assert.throws(()=>replay(log),/mismatch/);
  assert.throws(()=>replay({...log,version:1}),/Invalid/);
  assert.throws(()=>fresh(-1),/seed/);
});

test('v2 and v3 recordings preserve their original opening, economy, limits and score tiebreak',()=>{
  // Fixed legacy logs, independent of the current AI and the v4 map definitions.
  for (const [version,size,w,h,tick] of [[2,null,48,24,1800],[3,'small',48,24,1800],
    [3,'medium',80,40,2700],[3,'large',128,64,3600]]) {
    const log={version,seed:0,players:['a','b'],orders:[[0,[['mine',2,13],['train',1,'worker']],[]]],
      result:{winner:0,reason:'score',tick,hp:[320,320],score:[448,401]}};
    if (size) log.size=size;
    const last=replay(log,s=>{
      if (!s.tick) {
        assert.deepEqual([s.terrain[0].length,s.terrain.length,s.units.length],[w,h,10]);
        assert.equal(s.creeps,undefined);
        assert.equal(s.units.filter(u=>u.kind==='rider').length,2);
      }
    });
    assert.equal(last.teams[0].mined,185);
    assert.deepEqual(last.result,log.result);
  }
});

test('v4 replays keep the earlier worker cost, population and farm supply',()=>{
  const log={version:4,seed:5,size:'small',players:['a','b'],
    orders:[[0,[['train',1,'worker']],[]],[20,[['build',19,'farm',11,14]],[]]],
    result:{winner:-1,reason:'timeout',tick:2400,hp:[320,320],score:[356,334],
      buildings:[2,1],pop:[1,0],cap:[18,10]}};
  const last=replay(log);
  assert.equal(last.effects,undefined);
  assert.equal(last.teams[0].gold,44);
  assert.deepEqual(last.result,log.result);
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
    const points=new Set(s.mines.map(nav.cell));
    assert.equal(points.size,s.mines.length);
    assert.deepEqual(new Set(s.creeps.map(c=>c.kind)),new Set(['wolf','bear']));
    for (const c of s.creeps) {
      assert.equal(c.side,2);
      assert.ok(!points.has(nav.cell(c)));
      points.add(nav.cell(c));
      assert.equal(s.terrain[c.y][c.x],'.');
      assert.ok(s.creeps.some(d=>d.kind===c.kind && c.x+d.x===W-1 && c.y+d.y===H-1 && c.hand!==d.hand));
    }
    const tiles=s.terrain.join('');
    assert.equal(tiles,[...tiles].reverse().join(''));
    assert.equal(s.openField,true);
    assert.equal(nav.blocked.reduce((a,b)=>a+b),18+s.mines.length);
    const base=s.buildings[0], d=nav.field(base.x,base.y,2);
    for (const m of s.mines) assert.ok([1,-1,W,-W].some(j=>d[m.x+m.y*W+j]<30000));
    assert.ok(!d.some((n,i)=>n===30000&&!nav.blocked[i]));
    for (let i=0;i<W*H;i++) for (const j of nav.links[i]) {
      assert.ok(Math.abs(i%W-(i+j)%W)<=1,'no edge wrap');
      if (Math.abs(j)===1||Math.abs(j)===W) continue;
      const y=j>0?W:-W;
      assert.ok(!nav.blocked[i+y]&&!nav.blocked[i+j-y]);
    }
  }
});

test('parallel matches train, walk and build beyond the small map; score cannot break a timeout',()=>{
  const medium=new Match(0,['rush','forge']);
  assert.equal(medium.state.size,'medium');
  assert.throws(()=>fresh(0,'unknown'),/size/);
  const games=[fresh(0,'large'),medium,fresh()];
  const orders=games.map(g=>{
    const {width,height}=g.rules, b=g.state.buildings[1], u=trainWorker(g,1);
    const x=b.x-4, y=b.y+4;
    assert.ok(x>width*.6 && y>height*.5 && vacant(g.state,'tower',x,y));
    if (g.state.size!=='small') assert.ok(x>=W && y>=H);
    return [['move',u.id,width,y],['move',u.id,x,height],['build',u.id,'tower',x,y]];
  });
  for (let i=0;i<16;i++) games.forEach((g,j)=>g.advance(i?[]:[[],orders[j]]));
  games.forEach((g,j)=>{
    const [,,kind,x,y]=orders[j][2];
    const b=g.state.buildings.find(b=>b.kind===kind);
    assert.deepEqual(g.log.orders[1][2],[orders[j][2]]);
    assert.deepEqual([b.side,b.x,b.y,b.left],[1,x,y,0]);
    advance(g,g.rules.limit/10);
    const r=g.log.result;
    assert.notEqual(r.score[0],r.score[1]);
    assert.deepEqual([r.tick,r.reason,r.winner],[g.rules.limit,'timeout',-1]);
    assert.deepEqual(r.buildings,[1,2]);
    assert.deepEqual(replay(g.log),g.state);
  });
});

// Compare by side and physical position instead of allocator-assigned IDs.
function snapshot(g,swap) {
  const s=g.state,{width,height}=g.rules;
  const rows=[...s.buildings,...s.units,...s.creeps].map(o=>[
    swap&&o.side!==2?1-o.side:o.side,o.kind,swap?width-1-o.x:o.x,swap?height-1-o.y:o.y,
    o.hp,o.walk,o.cargo,o.left,o.training?.kind,o.training?.left,o.order?.[0],
    o.level,o.xp,o.skillCd,o.ultCd,o.shield,o.tier,o.upgrade,o.mana,o.manaClock,o.builders,o.pathIndex
  ]);
  return [swap?s.teams.slice().reverse():s.teams,rows.sort()];
}
test('mirrored strategies and exchanged seats stay symmetric through every decision',()=>{
  for (const name of Bots.names) {
    const {result:r}=Bots.demo(19,[name,name],'small');
    assert.equal(r.winner,-1);
    if (r.reason==='timeout') assert.equal(r.tick,LIMIT);
    else {
      assert.equal(r.reason,'elimination');
      assert.deepEqual(r.buildings,[0,0]);
    }
    for (const k of ['hp','score','buildings','pop','cap']) assert.equal(r[k][0],r[k][1]);
  }
  for (const size of Object.keys(sizes)) for (const seed of size==='small'?[0,16,42,0xffffffff,52,125]:size==='large'?[0,52,141]:[0,52,2176401]) {
    const pair=[52,125,141,2176401].includes(seed)?['ember','tide']:['rush','forge'];
    const a=new Match(seed,pair,size), b=new Match(seed,pair.slice().reverse(),size);
    while (!a.state.result && !b.state.result) {
      for (const g of [a,b]) g.advance(g.log.players.map((name,i)=>Bots.decide(name,g.state,i)));
      assert.deepEqual(snapshot(a,false),snapshot(b,true),size+' seed '+seed+' tick '+a.state.tick);
    }
    const x=a.state.result, y=b.state.result;
    assert.ok(x && y);
    assert.equal(x.tick,y.tick);
    assert.equal(x.reason,y.reason);
    for (const k of ['hp','score','buildings','pop','cap']) assert.deepEqual(x[k],y[k].slice().reverse());
    assert.equal(x.winner,y.winner<0?-1:1-y.winner);
  }
});

test('gold comes from a finite node only upon delivery; no passive income',()=>{
  const g=fresh(), w=trainWorker(g), {mines,teams}=g.state;
  const m=mines[0], gold=teams[0].gold;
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
  assert.equal(teams[1].gold,g.rules.initialGold);
  assert.equal(w.order[0],'hold');
});

test('raiders can intercept cargo before any gold reaches the treasury',()=>{
  const g=fresh(), s=g.state, m=s.mines[0];
  const w=unit(s,0,'worker',m.x+1,m.y-1), rider=unit(s,1,'rider',w.x+1,w.y);
  w.hp=1;
  rider.cd=g.rules.harvest+1;
  const stock=m.gold;
  g.advance([[['mine',w.id,m.id]],[['attack',rider.id,w.id]]]);
  advance(g,2);
  assert.equal(stock-m.gold,g.rules.load);
  assert.equal(s.teams[0].mined,0);
  assert.ok(!s.units.includes(w));
});

test('a stationary squad blocking the straight route can be bypassed',()=>{
  const g=fresh(),s=g.state;
  s.terrain=s.terrain.map((row,y)=>y>=6&&y<=10?row.slice(0,19)+'.'.repeat(10)+row.slice(29):row);
  s.creeps=[];
  g.nav.refresh();
  const scout=unit(s,0,'rider',21,8);
  for (const y of [7,8,9]) unit(s,0,'worker',22,y);
  g.advance([[['move',scout.id,27,8]]]);
  advance(g,5);
  assert.deepEqual([scout.x,scout.y],[27,8]);
});

test('foundations require an on-site worker; pausing, assisting, training and rallying work',()=>{
  const g=fresh(), s=g.state, w=trainWorker(g), y=w.y;
  const pos=[w.x+2,y], rally=[w.x,y+2];
  s.teams[0].gold=types.barracks.cost+types.guard.cost;
  g.advance([[['build',w.id,'barracks',...pos]]]);
  const b=s.buildings.at(-1);
  assert.equal(b.kind,'barracks');
  assert.ok(b.left>0);
  const left=b.left;
  g.advance([[['hold',w.id],['train',b.id,'guard']]]);
  assert.equal(b.left,left);
  assert.equal(b.training,null);
  g.advance([[['assist',w.id,b.id]]]);
  advance(g,Math.ceil(b.left/g.rules.hz));
  assert.equal(b.hp,types.barracks.hp);
  assert.equal(b.left,0);
  g.advance([[['train',b.id,'guard'],['rally',b.id,...rally]]]);
  assert.ok(b.training.left>0);
  advance(g,6);
  const soldier=s.units.find(u=>u.kind==='guard');
  assert.deepEqual([soldier.x,soldier.y],rally);
});

test('a worker must walk to an outpost, cancelling before arrival releases the cost',()=>{
  const g=fresh(), s=g.state,w=trainWorker(g), initial=s.teams[0].gold;
  g.advance([[['build',w.id,'tower',w.x+2,w.y+4]]]);
  assert.equal(w.order[0],'place');
  assert.equal(s.teams[0].gold,initial-types.tower.cost);
  assert.equal(s.buildings.length,2);
  g.advance([[['hold',w.id]]]);
  assert.equal(s.teams[0].gold,initial);
});

test('orders can redirect one unit in both axes without affecting the rest',()=>{
  const g=fresh(),s=g.state, {x,y}=s.buildings[0];
  const scout=unit(s,0,'rider',x+2,y), other=unit(s,0,'worker',x-2,y);
  g.advance([[['move',scout.id,x+4,y+4]]]);
  advance(g,3);
  assert.deepEqual([scout.x,scout.y],[x+4,y+4]);
  g.advance([[['move',scout.id,x-1,y-2]]]);
  advance(g,4);
  assert.deepEqual([scout.x,scout.y],[x-1,y-2]);
  assert.equal(other.order[0],'hold');
});

test('foreign, blocked, malformed and unaffordable orders cannot modify the world',()=>{
  const g=fresh(),s=g.state, mine=s.mines[0], {x,y}=s.buildings[0];
  const w=unit(s,0,'worker',x+2,y), enemy=unit(s,1,'worker',s.buildings[1].x+2,s.buildings[1].y);
  s.teams[0].gold=30;
  g.advance([[['move',enemy.id,x+4,y],['move',w.id,mine.x,mine.y],['build',w.id,'farm',mine.x,mine.y],
    ['build',w.id,'camp',x,y],['build',w.id,'barracks',x+4,y],
    ['train',1,'constructor'],['train',1,'guard'],['attack',w.id,w.id],['move',w.id,3,2.5]]]);
  assert.equal(g.log.orders.length,0);
  assert.equal(s.teams[0].gold,30);
});

test('disputed sites are refunded to both sides on the same tick',()=>{
  const g=fresh(),s=g.state, {x,y}=s.buildings[0];
  const a=unit(s,0,'worker',x-1,y+4), b=unit(s,1,'worker',x+1,y+4);
  g.advance([[['build',a.id,'tower',x,y+4]],[['build',b.id,'tower',x,y+4]]]);
  assert.deepEqual(g.log.orders[0].slice(1).map(row=>row.length),[1,1]);
  assert.deepEqual(s.teams.map(t=>t.gold),[g.rules.initialGold,g.rules.initialGold]);
  assert.equal(s.buildings.length,2);
});

test('simultaneous destruction of both last buildings is a draw',()=>{
  const g=fresh(),s=g.state;
  const pair=s.buildings.map((_,i)=>{
    const target=s.buildings[1-i];
    const u=unit(s,i,'guard',target.x+2,target.y);
    target.hp=1;
    return [['attack',u.id,target.id]];
  });
  g.advance(pair);
  assert.deepEqual([s.result.tick,s.result.reason,s.result.winner],[1,'elimination',-1]);
  assert.deepEqual(s.result.hp,[0,0]);
  assert.deepEqual(s.result.buildings,[0,0]);
});

test('farms grant supply only when complete; parallel queues reserve weighted population',()=>{
  const g=fresh(),s=g.state, base=s.buildings[0], t=s.teams[0], w=trainWorker(g);
  g.advance([[['build',w.id,'barracks',w.x+2,w.y]]]);
  advance(g,Math.ceil(types.barracks.build/g.rules.hz));
  const b=s.buildings.at(-1);
  assert.equal(b.left,0);
  // Three workers use six slots. Training a rider reserves the final four.
  for (const i of [-1,1]) unit(s,0,'worker',base.x-2,base.y+i);
  t.gold=200;
  const rider=['train',b.id,'rider'], worker=['train',base.id,'worker'];
  const farm=['build',w.id,'farm',w.x,w.y+1];
  g.advance([[rider,worker,farm]]);
  const f=s.buildings.at(-1);
  assert.deepEqual(g.log.orders.at(-1)[1],[rider,farm]);
  assert.equal(t.gold,200-types.rider.cost-types.farm.cost);
  assert.ok(b.training && f.kind==='farm' && f.left>0);
  assert.deepEqual([t.pop,t.cap,t.buildings],[10,10,3]);
  g.advance([[worker]]);
  assert.equal(base.training,null);
  assert.ok(f.left>0 && t.cap===10);
  advance(g,Math.ceil(types.rider.train/g.rules.hz)-2);
  assert.ok(!b.training && s.units.some(u=>u.kind==='rider'));
  assert.ok(f.left>0&&t.cap===10);
  advance(g,Math.ceil(f.left/g.rules.hz));
  assert.deepEqual([f.left,t.pop,t.cap],[0,10,18]);
  g.advance([[worker]]);
  assert.ok(base.training && t.pop===12);
  // Losing supply must not delete troops or silently admit another order.
  f.hp=1;
  const enemy=unit(s,1,'guard',f.x,f.y+1);
  g.advance([[],[['attack',enemy.id,f.id]]]);
  assert.deepEqual([t.pop,t.cap,t.buildings],[12,10,2]);
  const before=t.gold;
  g.advance([[worker]]);
  assert.equal(base.training,null);
  assert.equal(t.gold,before);
});

test('a placed foundation keeps a side alive after its base falls; an en-route builder does not',()=>{
  for (const placed of [false,true]) {
    const g=fresh(),s=g.state, base=s.buildings[0], {x,y}=base;
    const w=unit(s,0,'worker',x+2,y), attacker=unit(s,1,'guard',x-2,y);
    base.hp=1;
    g.advance([[['build',w.id,'farm',x+2,y+(placed?1:4)]],[['attack',attacker.id,base.id]]]);
    assert.equal(s.teams[0].hp,0);
    if (placed) {
      assert.equal(s.result,null);
      const f=s.buildings.find(b=>b.kind==='farm');
      assert.ok(f.left>0);
      assert.deepEqual([s.teams[0].buildings,s.teams[0].cap],[1,0]);
      const raider=unit(s,1,'guard',f.x,f.y+1);
      f.hp=1;
      g.advance([[['hold',w.id]],[['attack',raider.id,f.id]]]);
    } else assert.equal(w.order[0],'place');
    assert.equal(s.result.tick,placed?11:1);
    assert.deepEqual([s.result.reason,s.result.winner],['elimination',1]);
    assert.deepEqual(s.result.buildings,[0,1]);
    assert.ok(s.units.includes(w));
  }
});

test('wildlife guards mines, kills without awarding PvP credit, returns home and heals',()=>{
  const g=fresh(),s=g.state, wolf=s.creeps.find(c=>c.kind==='wolf');
  const {x,y}=wolf;
  assert.ok(s.mines.some(m=>dist(wolf,m)===1));
  assert.ok(!vacant(s,'farm',x,y));
  const w=unit(s,0,'worker',x,y-1);
  w.hp=1;
  g.advance([[['move',wolf.id,x-1,y]]]);
  assert.equal(g.log.orders.length,0);
  assert.ok(!s.units.includes(w));
  assert.deepEqual(s.teams.map(t=>t.kills),[0,0]);
  // Isolate this wolf and clear an escape lane beyond its leash.
  s.creeps=[wolf];
  s.mines=[];
  s.terrain=s.terrain.map((row,i)=>i===y?row.slice(0,x)+'.'.repeat(14)+row.slice(x+14):row);
  g.nav.refresh();
  const scout=unit(s,0,'rider',x+1,y);
  wolf.hp-=10;
  const orders=new Set();
  for (let i=0;i<25;i++) g.advance(i?[]:[[['move',scout.id,x+13,y]]],()=>{
    orders.add(wolf.order[0]);
    assert.ok(dist(wolf,wolf.home)<=types.wolf.leash);
  });
  assert.ok(orders.has('attack') && orders.has('return'));
  assert.deepEqual([wolf.x,wolf.y,wolf.hp,wolf.order[0]],[x,y,types.wolf.hp,'hold']);
});

test('wolf and bear bounties are paid once, including simultaneous equal damage',()=>{
  for (const kind of ['wolf','bear']) for (const sides of [[0],[1],[0,1]]) {
    const g=fresh(),s=g.state, creature=s.creeps.find(c=>c.kind===kind);
    const pair=[[],[]];
    creature.hp=1;
    for (const side of sides) {
      const u=unit(s,side,'guard',creature.x,creature.y+(side?1:-1));
      pair[side].push(['attack',u.id,creature.id]);
    }
    g.advance(pair);
    advance(g,2);
    assert.ok(!s.creeps.includes(creature));
    for (const [side,t] of s.teams.entries()) {
      const share=sides.includes(side)?types[kind].bounty/sides.length:0;
      assert.deepEqual([t.bounty,t.gold,t.mined,t.kills],[share,g.rules.initialGold+share,0,0]);
    }
  }
});

// Keep these small fights away from base fire, terrain, and neutral aggro.
// The regular Match and order parser run every tick of each encounter.
function clearing() {
  const g=fresh(),s=g.state;
  s.creeps=[];
  s.mines=[];
  s.terrain=s.terrain.map((row,y)=>y>=10&&y<=25?row.slice(0,20)+'.'.repeat(34)+row.slice(54):row);
  g.nav.refresh();
  return g;
}
function hero(s,side,kind,x,y,level=1) {
  const u=unit(s,side,kind,x,y), xp=levels[level-1], maxHp=u.hp+types[kind].growth*(level-1);
  s.teams[side].heroes[kind]={level,xp};
  const maxMana=types[kind].mana+(level-1)*types[kind].manaGrowth;
  return Object.assign(u,{level,xp,hp:maxHp,maxHp,levelTick:-100,skillCd:0,ultCd:0,mana:maxMana,maxMana,manaClock:0});
}

test('v6 orders still use the original time limit, economy and perfect information',()=>{
  const log={version:6,seed:51,size:'small',players:['a','b'],
    orders:[[0,[['train',1,'worker']],[]],[20,[['mine',21,3]],[]]],
    result:{winner:-1,reason:'timeout',tick:2400,hp:[320,320],score:[398,334],
      buildings:[1,1],pop:[2,0],cap:[10,10]}};
  const s=replay(log);
  assert.equal(s.beacons,undefined);
  assert.equal(observe(s,0),s);
});

test('a commander sees contact, not enemy orders, fresh economic data or the referee state',()=>{
  const g=fresh(),s=g.state,b=s.buildings[1],m=s.mines[1],amount=m.gold;
  const worker=trainWorker(g,1);
  const view=()=>observe(s,0);
  assert.equal(view().units.length,0);
  assert.deepEqual(view().teams[1],{fallen:false});
  assert.equal(view().recon,undefined);
  assert.equal(view().nextId,undefined);
  assert.equal(view().buildings.find(o=>o.id===b.id).remembered,true);
  b.hp-=30;m.gold-=80;
  const guard=unit(s,0,'guard',21,16);
  g.advance([[['attack',guard.id,worker.id],['attack',guard.id,b.id]]]);
  assert.deepEqual(guard.order,['hold']);
  assert.equal(view().mines.find(o=>o.id===m.id).gold,amount);
  assert.equal(view().buildings.find(o=>o.id===b.id).hp,320);
  guard.x=b.x-3;guard.y=b.y;
  Sight.update(s);
  const seen=view(),record=s.recon;
  const enemy=seen.units.find(o=>o.id===worker.id);
  assert.ok(enemy);
  assert.equal(enemy.order,undefined);
  assert.equal(seen.buildings.find(o=>o.id===b.id).training,undefined);
  assert.equal(seen.mines.find(o=>o.id===m.id).gold,amount-80);
  guard.x=25;guard.y=16;
  b.hp-=16;m.gold-=5;
  Sight.update(s);
  assert.equal(view().units.length,1);
  assert.equal(view().buildings.find(o=>o.id===b.id).hp,290);
  assert.equal(view().mines.find(o=>o.id===m.id).gold,amount-80);
  assert.equal(record[0].forts[0].hp,290);
  const farm={...b,id:s.nextId++,kind:'farm',x:b.x+4,y:b.y+4,hp:50};
  s.buildings.push(farm);
  Sight.update(s);
  assert.ok(!view().buildings.some(o=>o.id===farm.id));
  s.buildings.splice(1,1);s.teams[1].hp=0;
  Sight.update(s);
  const last=view().buildings.find(o=>o.id===farm.id);
  assert.deepEqual([last.x,last.y,last.hp,last.remembered],[farm.x,farm.y,undefined,true]);
  assert.equal(view().teams[1].fallen,true);
});

test('lost contacts become a march to the last sighting, hidden targets do not draw aggro',()=>{
  const g=clearing(),s=g.state;
  const a=unit(s,0,'guard',30,16),b=unit(s,1,'rider',39,16);
  a.walk=a.span=11;
  g.advance([[['attack',a.id,b.id]],[['move',b.id,48,16]]]);
  assert.ok(b.x>39);
  assert.deepEqual(a.order,['march',39,16]);
  assert.ok(!observe(s,0).units.some(u=>u.id===b.id));
  const v=clearing(),w=unit(v.state,0,'worker',30,16);
  unit(v.state,1,'rider',35,21);
  v.advance([[['march',w.id,24,16]]]);
  assert.ok(w.x<30);
});

test('outposts are mirrored, traversable, non-buildable and independent of victory',()=>{
  for(const [size,count] of [['small',2],['medium',4],['large',6]]) {
    const g=fresh(125,size),s=g.state;
    assert.equal(s.beacons.length,count);
    for(const [i,f] of s.beacons.entries()){
      const twin=s.beacons[i^1];
      assert.ok(f.id<0);
      assert.deepEqual([f.x+twin.x,f.y+twin.y],[g.rules.width-1,g.rules.height-1]);
      assert.ok(!g.nav.blocked[g.nav.cell(f)]);
      assert.ok(!vacant(s,'farm',f.x,f.y));
      assert.ok(!vacant(s,'camp',f.x-1,f.y));
      f.owner=1;
    }
    s.buildings[1].hp=0;
    g.advance([]);
    assert.equal(s.result.winner,0);
  }
});

test('only troops capture, contest freezes, abandonment decays and secure fires restore allies',()=>{
  const g=clearing(),s=g.state,f=s.beacons[0];
  const w=unit(s,0,'worker',f.x-1,f.y);
  w.hp-=6;
  advance(g,4);
  assert.deepEqual([f.progress,f.owner],[0,-1]);
  const a=hero(s,0,'sage',f.x-2,f.y);
  a.hp-=15;a.mana=0;
  advance(g,2);
  assert.deepEqual([f.taking,f.progress],[0,20]);
  a.x=21;
  advance(g,1);
  assert.equal(f.progress,10);
  a.x=f.x-2;
  const b=unit(s,1,'guard',f.x+3,f.y+3);
  a.cd=b.cd=100;
  advance(g,2);
  assert.equal(f.contested,true);
  assert.equal(f.progress,10);
  b.x=48;
  a.restAfter=s.tick+40;
  advance(g,3);
  assert.deepEqual([f.owner,f.progress,f.contested],[0,0,false]);
  assert.ok(observe(s,0).lights.some(l=>l.x===f.x&&l.r===18));
  assert.equal(a.hp,a.maxHp-15);
  const mp=a.mana;
  advance(g,1);
  assert.equal(a.hp,a.maxHp-12);
  assert.equal(a.mana,mp+types.sage.regen+2);
  assert.equal(w.hp,types.worker.hp-6);
});

test('a ridge increases sight, brush deflects projectiles and shallows cost one extra tick',()=>{
  const tile=(s,o,c)=>s.terrain[o.y]=s.terrain[o.y].slice(0,o.x)+c+s.terrain[o.y].slice(o.x+1);
  const g=clearing(),s=g.state;
  const a=unit(s,0,'bow',30,16),b=unit(s,1,'guard',35,16);
  const foot=unit(s,0,'guard',30,23);
  tile(s,a,'#');tile(s,b,'T');tile(s,{x:31,y:23},'~');
  assert.equal(Sight.range(s,a),13);
  g.advance([[['move',foot.id,31,23]]],frame=>{
    if(frame.tick!==1)return;
    assert.equal(foot.span,types.guard.step+1);
    assert.equal(b.hp,types.guard.hp-types.bow.dmg-types.bow.bonus.guard+types.guard.armor+2);
  });
});

test('return channel spends mana, locks movement and lands four escorts without carrying workers',()=>{
  const g=clearing(),s=g.state,b=s.buildings[0];
  const h=hero(s,0,'vanguard',33,15),w=unit(s,0,'worker',33,16);
  const escorts=[31,32,33,34,35].map(x=>unit(s,0,'guard',x,17));
  const cast=['recall',h.id];
  g.advance([[cast]]);
  assert.equal(h.channelUntil,undefined);
  b.tier=s.teams[0].tier=2;
  g.advance([[cast,['move',h.id,29,15]]]);
  assert.equal(h.channelUntil,40);
  assert.deepEqual(h.order,['hold']);
  assert.equal(h.mana,h.maxMana-g.rules.recall.mana+types.vanguard.regen);
  assert.equal(s.teams[0].recallAt,910);
  const before=s.portals[0];
  g.advance([[['move',h.id,29,15],['cast',h.id,'cleave',33,15]]]);
  assert.deepEqual([h.x,h.y,h.skillCd],[33,15,0]);
  advance(g,1);
  assert.equal(before.outcome,undefined);
  assert.equal(s.portals[0].outcome,'arrived');
  assert.ok(dist(h,b)<=5);
  assert.equal(escorts.filter(e=>dist(e,b)<=5).length,4);
  assert.equal(w.x,33);
  assert.equal(new Set(s.units.map(u=>u.x+u.y*W)).size,s.units.length);
  assert.equal(h.channelUntil,undefined);
  h.x=33;h.y=15;
  g.advance([[cast]]);
  assert.equal(s.portals.length,0);
});

test('slaying a channeling hero breaks the return even when an escort survives',()=>{
  const g=clearing(),s=g.state;
  const h=hero(s,0,'sage',33,15),guard=unit(s,0,'guard',34,15);
  s.buildings[0].tier=s.teams[0].tier=2;
  h.hp=1;
  const killer=unit(s,1,'bow',36,16);
  g.advance([[['recall',h.id]],[['attack',killer.id,h.id]]]);
  assert.equal(s.portals[0].outcome,'broken');
  assert.deepEqual(s.portals[0].landed,[]);
  assert.equal(guard.x,34);
});

test('recruitment and tier upgrades share the base queue and unlock one of each hero',()=>{
  const g=fresh(),s=g.state,t=s.teams[0],base=s.buildings[0],w=trainWorker(g);
  const sword=['train',base.id,'vanguard'], staff=['train',base.id,'sage'], tech=['upgrade',base.id];
  g.advance([[sword,tech]]);
  assert.equal(base.training,null);
  assert.equal(base.upgrade,0);
  t.gold=600;
  g.advance([[['build',w.id,'farm',w.x,w.y+1],sword,tech]]);
  assert.equal(base.upgrade,0);
  assert.deepEqual([t.tier,t.pop,base.training.left],[1,8,types.vanguard.train-10]);
  advance(g,5);
  assert.ok(s.units.some(u=>u.kind==='vanguard'));
  assert.equal(t.cap,10);
  advance(g,3);
  assert.equal(t.cap,18);
  const gold=t.gold;
  g.advance([[sword,staff]]);
  assert.equal(base.training,null);
  assert.equal(t.gold,gold);
  g.advance([[tech,staff]]);
  assert.deepEqual([base.tier,t.tier,base.upgrade,t.gold],[1,1,110,gold-upgrade.cost]);
  assert.equal(base.training,null);
  advance(g,10);
  assert.deepEqual([base.tier,t.tier,base.upgrade],[1,1,10]);
  g.advance([[staff]]);
  assert.equal(base.training,null);
  assert.deepEqual([base.tier,t.tier,base.upgrade],[2,2,0]);
  g.advance([[tech,sword,staff]]);
  assert.deepEqual(g.log.orders.at(-1)[1],[staff]);
  advance(g,5);
  assert.deepEqual(s.units.map(u=>u.kind).sort(),['sage','vanguard','worker']);
  assert.deepEqual([t.gold,t.pop],[gold-upgrade.cost-types.sage.cost,14]);
});

test('nearby kills level a hero; death and recruitment preserve XP but reset HP and cooldowns',()=>{
  const g=fresh(),s=g.state,t=s.teams[0],train=['train',s.buildings[0].id,'vanguard'];
  t.gold=400;
  g.advance([[train]]);
  advance(g,5);
  const h=s.units[0], {x,y}=h, original=t.heroes;
  assert.deepEqual([h.level,h.xp,h.hp,h.maxHp],[1,0,142,142]);
  const victims=[hero(s,1,'sage',x+1,y),...[[0,2],[0,1],[1,1],[1,-1]].map(([dx,dy])=>
    unit(s,1,'worker',x+dx,y+dy))];
  for (const u of victims) { u.hp=1; u.cd=100; }
  g.advance([[['cast',h.id,'cleave',x,y]]]);
  assert.equal(t.kills,5);
  assert.deepEqual([h.level,h.xp,h.levelTick,h.maxHp],[3,64,61,186]);
  assert.deepEqual([h.mana,h.maxMana],[89,110]);
  assert.deepEqual(original.vanguard,{level:1,xp:0});
  assert.deepEqual(t.heroes.vanguard,{level:3,xp:64});
  h.hp=1;
  const attacker=unit(s,1,'guard',x+1,y);
  g.advance([[],[['attack',attacker.id,h.id]]]);
  assert.ok(!s.units.includes(h));
  g.advance([[train]]);
  advance(g,4);
  // Check the spawn frame, before the nearby guard can strike again.
  let next;
  g.advance([],s=>{
    if (!next) {
      const current=s.units.find(u=>u.kind==='vanguard');
      if (current) next={...current};
    }
  });
  assert.notEqual(next.id,h.id);
  assert.deepEqual([next.level,next.xp,next.hp,next.maxHp,next.skillCd,next.ultCd],[3,64,186,186,0,0]);
});

test('auras use the five-tile boundary and only benefit the correct side',()=>{
  for (const [offense,defense,loss] of [[6,6,8],[5,6,10],[6,5,6],[5,5,8]]) {
    const g=clearing(),s=g.state;
    hero(s,0,'vanguard',30-offense,16);
    const attacker=unit(s,0,'guard',30,16), target=unit(s,1,'guard',31,16);
    const mage=hero(s,1,'sage',31+defense,16);
    mage.cd=target.cd=99;
    g.advance([[['attack',attacker.id,target.id]]]);
    assert.equal(types.guard.hp-target.hp,loss);
    assert.equal(attacker.hp,types.guard.hp);
  }
});

test('cleave respects level, range, side, radius and cooldown; a cast can accompany movement',()=>{
  const g=clearing(),s=g.state,h=hero(s,0,'vanguard',30,16);
  const ally=unit(s,0,'guard',32,18),victim=unit(s,1,'guard',34,16),outside=unit(s,1,'guard',35,16);
  const cast=['cast',h.id,'cleave',32,16], walk=['move',h.id,29,16];
  g.advance([[['cast',h.id,'storm',31,16],['cast',h.id,'mend',31,16],
    ['cast',h.id,'cleave',33,16],cast,cast,walk],[cast]]);
  assert.deepEqual(g.log.orders[0],[0,[cast,walk],[]]);
  assert.deepEqual([victim.hp,outside.hp,ally.hp],[42,56,56]);
  assert.deepEqual([h.x,h.skillCd,h.ultCd],[29,50,0]);
  const effects=s.effects;
  assert.deepEqual(effects,[{skill:'cleave',id:h.id,side:0,x:32,y:16,fromX:30,fromY:16,tick:1}]);
  const again=['cast',h.id,'cleave',31,16];
  for (let i=0;i<5;i++) g.advance([[again]],s=>assert.equal(s.effects.length,s.tick<=12?1:0));
  assert.equal(h.skillCd,0);
  assert.equal(g.log.orders.length,1);
  assert.equal(effects.length,1);
  g.advance([[again]]);
  assert.equal(s.effects[0].tick,61);
});

test('mend heals only allies in the circle and never exceeds maximum health',()=>{
  const g=clearing(),s=g.state,h=hero(s,0,'sage',30,16);
  const ally=unit(s,0,'guard',38,16),outside=unit(s,0,'guard',39,16),enemy=unit(s,1,'guard',35,16);
  h.cd=100;
  for(const u of [ally,outside,enemy]) u.hp=10;
  const hurt=unit(s,0,'worker',34,18);
  hurt.hp--;
  const heal=['cast',h.id,'mend',35,16];
  g.advance([[['cast',h.id,'sanctuary',35,16],heal]]);
  assert.deepEqual([ally.hp,outside.hp,enemy.hp,hurt.hp],[26,10,10,types.worker.hp]);
  assert.deepEqual([h.skillCd,h.ultCd],[55,0]);
  g.advance([[heal]]);
  assert.equal(ally.hp,26);
  assert.equal(g.log.orders.length,1);
});

test('storm and sanctuary resolve together in both seats; shields absorb damage and expire',()=>{
  for (const side of [0,1]) {
    const g=clearing(),s=g.state;
    const sword=hero(s,side,'vanguard',30,16,3), sage=hero(s,1-side,'sage',41,16,3);
    const inside=unit(s,1-side,'guard',39,16), edge=unit(s,1-side,'guard',40,16);
    const outside=unit(s,1-side,'guard',40,21);
    const storm=['cast',sword.id,'storm',36,16],shield=['cast',sage.id,'sanctuary',36,16];
    const pair=[[],[]];
    pair[side]=[storm,['cast',sword.id,'cleave',31,16]];
    pair[1-side]=[shield];
    g.advance(pair);
    assert.equal(s.effects.length,2);
    assert.deepEqual([sword.ultCd,sage.ultCd,sword.skillCd],[170,170,0]);
    // 27 damage reduced by the sage aura to 22, leaving 4 of 26 shield.
    assert.deepEqual([inside.hp,inside.shield,edge.shield,outside.shield||0],[56,4,26,0]);
    pair[side]=[storm];
    g.advance(pair);
    assert.equal(g.log.orders.length,1);
    advance(g,5);
    assert.equal(edge.shield,26);
    advance(g,1);
    assert.equal(edge.shield,0);
    advance(g,10);
    assert.equal(sage.ultCd,0);
    g.advance(pair);
    assert.equal(s.effects.length,2);
    assert.equal(s.effects[0].tick,181);
  }
});

test('mana is paid once for an accepted cast, regenerates while moving and cannot exceed the cap',()=>{
  for(const kind of ['vanguard','sage']) {
    const g=clearing(), h=hero(g.state,0,kind,30,16,3);
    const spec=g.rules.types[kind], cost=g.rules.spells[spec.ultimate].mana;
    const cast=['cast',h.id,spec.ultimate,30,16];
    h.mana=cost-1;
    g.advance([[cast]]);
    assert.equal(g.log.orders.length,0);
    assert.deepEqual([h.ultCd,h.mana],[0,cost-1+spec.regen]);
    g.advance([[['cast',h.id,spec.ultimate,0,0],cast,cast,['move',h.id,32,17]]]);
    assert.equal(g.log.orders[0][1].length,2);
    assert.equal(h.mana,2*spec.regen-1);
    g.advance([[cast]]);
    assert.equal(h.mana,3*spec.regen-1);
    advance(g,55);
    assert.equal(h.mana,h.maxMana);
  }
});

test('every terrain can be crossed or built on; route follows ordered waypoints including corners',()=>{
  const g=clearing(),s=g.state,w=g.rules.width;
  s.terrain[0]='~'.repeat(5)+'T'.repeat(5)+'#'.repeat(w-10);
  g.nav.refresh();
  for (const x of [0,6,11]) assert.ok(vacant(s,'tower',x,0));
  const u=unit(s,0,'rider',0,2),visited=[];
  const route=['route',u.id,0,0,12,0,12,6,5,6];
  g.advance([[['route',u.id,4],['route',u.id,w,0],
    ['route',u.id,...Array(26).fill(1)],route]],()=>visited.push([u.x,u.y]));
  assert.deepEqual(g.log.orders[0][1],[route]);
  for(let t=0;t<9;t++) g.advance([],()=>visited.push([u.x,u.y]));
  assert.ok(visited.every(([x])=>x<=12));
  for(const [x,y] of [[0,0],[12,0],[12,6],[5,6]]) {
    const index=visited.findIndex(([a,b])=>a===x&&b===y);
    assert.ok(index>=0);
    visited.splice(0,index+1);
  }
  assert.deepEqual([u.x,u.y,u.order],[5,6,['hold']]);
});

test('patrol returns to its origin, attacks intruders and resumes until redirected',()=>{
  const g=clearing(),s=g.state,u=unit(s,0,'rider',26,12),path=['patrol',u.id,33,12,33,15];
  const contacts=new Set();
  for(let i=0;i<7;i++) g.advance(i?[]:[[path]],()=>contacts.add(u.x+','+u.y));
  assert.ok(contacts.has('33,12')&&contacts.has('33,15')&&contacts.has('26,12'));
  const v=unit(s,1,'worker',u.x,u.y-1);
  v.hp=1;
  advance(g,1);
  assert.ok(!s.units.includes(v));
  const pos=[u.x,u.y];
  advance(g,1);
  assert.notDeepEqual([u.x,u.y],pos);
  g.advance([[['hold',u.id]]]);
  assert.equal(u.pathIndex,undefined);
  assert.deepEqual(u.order,['hold']);
});

test('a foundation needs on-site labour, more workers help up to twice normal speed',()=>{
  for(const count of [1,2,3,4]) {
    const g=clearing(),s=g.state;
    const crew=[[29,16],[30,15],[31,16],[30,17]].slice(0,count).map(([x,y])=>unit(s,0,'worker',x,y));
    g.advance([[['build',crew[0].id,'farm',30,16]]]);
    const b=s.buildings.at(-1);
    assert.deepEqual([b.builders,b.left],[1,types.farm.build-9]);
    const before=b.left;
    g.advance([crew.slice(1).map(w=>['assist',w.id,b.id])]);
    assert.deepEqual([b.builders,b.left],[count,before-Math.min(20,5+5*count)]);
    g.advance([crew.map(w=>['hold',w.id])]);
    const left=b.left;
    advance(g,2);
    assert.deepEqual([b.builders,b.left,s.teams[0].cap],[0,left,10]);
    g.advance([crew.map(w=>['assist',w.id,b.id])]);
    const rate=1+.5*(Math.min(count,3)-1);
    advance(g,Math.ceil(left/(10*rate))-1);
    assert.deepEqual([b.hp,b.left,b.builders,s.teams[0].cap],[types.farm.hp,0,0,18]);
  }
});

test('repair spends gold only on completed work and rejects enemy buildings',()=>{
  const g=clearing(),s=g.state,[base,other]=s.buildings;
  const w=unit(s,0,'worker',base.x+2,base.y);
  base.hp-=12;other.hp-=12;
  const t=s.teams[0];t.gold=1;
  const command=['repair',w.id,base.id];
  g.advance([[['repair',w.id,other.id],command]]);
  assert.deepEqual(g.log.orders[0][1],[command]);
  assert.deepEqual([base.hp,t.gold],[316,0]);
  advance(g,2);
  assert.equal(base.hp,316);
  t.gold=2;
  advance(g,3);
  assert.deepEqual([base.hp,t.gold,w.order],[320,1,['hold']]);
});

test('v5 retains solid borders, older build times and heroes without mana',()=>{
  const g=new Match(52,['a','b'],'medium',5),s=g.state;
  assert.equal(g.nav.blocked[0],1);
  assert.equal(g.rules.types.barracks.build,40);
  assert.equal(g.rules.spells.storm.mana,undefined);
  s.teams[0].gold=200;
  g.advance([[['train',s.buildings[0].id,'vanguard']]]);
  advance(g,5);
  const h=s.units[0];
  assert.equal(h.mana,undefined);
  g.advance([[['cast',h.id,'cleave',h.x,h.y]]]);
  assert.equal(s.effects[0].skill,'cleave');
});

test('replay sound follows the camera across tiles, including offscreen falloff',()=>{
  const {spatial}=require('./js/ui/audio');
  const camera={x:30.5,y:20.5,w:20,h:10};
  const center=spatial({x:40,y:25},camera);
  const left=spatial({x:30,y:25},camera);
  const right=spatial({x:50,y:25},camera);
  assert.deepEqual(center,{gain:1,pan:0});
  assert.ok(left.pan<0 && left.pan===-right.pan);
  assert.ok(left.gain===right.gain && right.gain<center.gain);
  assert.ok(spatial({x:51,y:25},camera).gain>0);
  assert.equal(spatial({x:65,y:25},camera).gain,0);
  assert.equal(spatial({x:40,y:10},camera).gain,0);
  assert.ok(spatial({x:40,y:25},{x:.5,y:5.5,w:80,h:40}).gain<center.gain);
});

test('replay sound uses actual hits, new casts, work and construction transitions',()=>{
  const {events}=require('./js/ui/audio');
  const worker={id:1,kind:'worker',cargo:0}, bow={id:2,kind:'bow'}, giant={id:3,kind:'giant'};
  const farm={id:4,kind:'farm',left:5}, tower={id:5,kind:'tower'};
  const hero={id:6,kind:'sage',level:1}, rider={id:7,kind:'rider',x:9};
  const prev={units:[worker,bow,giant,hero,rider],buildings:[farm,tower],creeps:[]};
  const frame={tick:52,units:[{...worker,cargo:5},bow,{...hero,level:2},{...rider,x:8}],
    hits:[[2,3],[3,2]],buildings:[{...farm,left:4}],creeps:[],
    effects:[{skill:'storm',tick:51},{skill:'mend',tick:52}]};
  const heard=[];
  events(prev,frame,(name,point)=>heard.push([name,point.id]));
  assert.deepEqual(heard,[['mend',undefined],['bow',2],['heavy',2],['mine',1],['level',6],
    ['hoof',7],['hammer',4],['collapse',5]]);
  const next={...frame,tick:53,hits:[],buildings:[{...farm,left:0}],units:[worker,...frame.units.slice(1)]};
  const second=[];
  events(frame,next,name=>second.push(name));
  assert.deepEqual(second,['gold','ready']);
});

test('standalone export inlines the viewer and quotes untrusted names', () => {
  const log=Bots.demo(0);
  log.players[0]='</script><script>alert(1)</script>';
  const html=render(log);
  assert.ok(html.includes('id="recording"'));
  assert.match(html,/function createPineScore\(/);
  assert.match(html,/function createPineFoley\(/);
  assert.match(html,/PineAudio\.mount\(/);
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
  assert.equal(result.reason,'timeout');
  assert.deepEqual(result.buildings,[1,1]);
  fs.writeFileSync(file,"console.log('bad output');");
  await assert.rejects(play(0,[file,'rush'],3000),/test bot/);
  fs.writeFileSync(file,"process.stdin.resume();");
  await assert.rejects(play(0,['forge',file],100),/timeout/);
});

test('replay director, fog, spatial cues and battle report agree on the featured match',()=>{
  const {record,direct,perspective}=require('./js/ui/director');
  const {events}=require('./js/ui/audio');
  const {analyze}=require('./js/ui/review');
  const log=Bots.demo(53,['ember','tide'],'medium');
  const {frames,result}=record(log),d=direct(frames);
  assert.equal(frames.length,result.tick+1);
  assert.ok(d.feature.battle>0&&d.feature.tick<d.end-200);
  assert.ok(d.start<d.feature.tick&&d.highlights.length>1);
  for(let i=1;i<d.highlights.length;i++)assert.ok(d.highlights[i].tick-d.highlights[i-1].tick>150);
  const shot=d.camera(d.start);
  assert.deepEqual(d.camera(d.end+1),d.camera(d.end));
  assert.deepEqual(d.camera(d.start),shot);
  assert.equal(perspective(frames,-1),frames);
  const earlier=frames[120],saw=Array(2).fill(false);
  for(const side of [0,1]){
    const view=perspective(frames,side);
    assert.deepEqual(view[120].teams[1-side],{fallen:false});
    assert.ok(earlier.units.some(u=>u.side!==side)&&view[120].units.every(u=>u.side===side));
    for(const s of view){
      for(const u of s.units)if(u.side!==side){
        assert.ok(Sight.sees(s.lights,u)&&u.contact);
        assert.deepEqual(u.order,['unknown']);
        saw[side]=true;
      }
      for(const b of s.buildings)if(b.side!==side)assert.ok(!b.training&&!b.rally);
      if(s.tick)events(view[s.tick-1],s,()=>{});
    }
  }
  assert.deepEqual(saw,[true,true]);
  const {stats,rows,milestones}=analyze(frames,types);
  assert.equal(rows.length,frames.length);
  assert.deepEqual(rows.at(-1).buildings,result.buildings);
  assert.ok(milestones.length>5);
  const heard={};
  for(let i=1;i<frames.length;i++){
    assert.deepEqual(rows[i].kills,frames[i].teams.map(t=>t.kills));
    events(frames[i-1],frames[i],cue=>heard[cue]=(heard[cue]||0)+1);
  }
  assert.equal(heard.beacon,stats[0].keepers+stats[1].keepers);
  assert.equal(heard.arrival,stats[0].recalls+stats[1].recalls);
  assert.ok(heard.recall>=heard.arrival);
  assert.deepEqual(stats.map(q=>q.recalls),[1,2]);
  assert.deepEqual(result.hp,[0,0]);
  assert.deepEqual(result.buildings,[0,1]);
  const last=frames.at(-2).buildings.find(o=>o.side===0);
  for(const side of [-1,0,1]){
    const shot=side<0?d:direct(perspective(frames,side));
    assert.ok(shot.finish.start<d.end);
    for(const time of [shot.finish.start,d.end-.3,d.end,d.end+4]){
      const {x,y}=shot.camera(time);
      assert.deepEqual([x,y],[last.x,last.y]);
    }
  }
  assert.deepEqual(stats.map(q=>q.kills),rows.at(-1).kills);
});

test('AI Lab accepts bounded parameters and can cancel a trial before the first decision',async()=>{
  const lab=require('./js/ui/lab');
  const match={seed:0xffffffff,size:'medium',players:['ember','tide'],params:[{tech:88,miners:999,unknown:88}]};
  const parsed=lab.parse(lab.link(match));
  const {bookmark,timestamp}=require('./js/ui/director');
  const stamp=bookmark(lab.link(match),1786.67,1);
  assert.deepEqual(lab.parse(stamp),parsed);
  assert.deepEqual(timestamp(stamp),{tick:1786,side:1});
  assert.deepEqual(timestamp(bookmark('',0,0)),{tick:0,side:0});
  assert.deepEqual(timestamp('#t=220'),{tick:2200,side:-1});
  assert.equal(timestamp('#t=-1'),undefined);
  assert.equal(timestamp('#lab'),undefined);
  assert.deepEqual(parsed,lab.config(match));
  assert.equal(parsed.params[0].tech,88);
  assert.equal(parsed.params[0].miners,Bots.parameters('ember').miners);
  assert.ok(!Object.hasOwn(parsed.params[0],'unknown'));
  for(const invalid of [{size:'__proto__'},{players:['custom','tide']},{seed:-1},{seed:2**32},{seed:0.5},{params:null}])
    assert.equal(lab.parse('#duel='+encodeURIComponent(JSON.stringify({...match,...invalid}))),undefined);
  assert.equal(lab.parse('#duel=%xx'),undefined);
  assert.throws(()=>Bots.entry('rush'),/Unknown template/);
  await assert.rejects(lab.trial(match,'other'),/Unknown parameter/);
  await assert.rejects(lab.trial(match,'tech',()=>false),/Cancelled/);
});
