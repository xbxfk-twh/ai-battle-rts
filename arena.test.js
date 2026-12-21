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

test('v4 starts with two bases and no troops; maps have independent physical bounds',()=>{
  for (const [size,w,h,limit] of [['small',72,36,2400],['medium',112,56,3600],['large',160,80,4800]]) {
    const {state:s,log,rules}=fresh(0,size);
    assert.deepEqual([log.version,rules.width,rules.height,rules.limit],[4,w,h,limit]);
    assert.deepEqual(s.units,[]);
    assert.deepEqual(s.buildings.map(b=>[b.kind,b.side,b.left]),[['base',0,0],['base',1,0]]);
    for (const t of s.teams) assert.deepEqual([t.gold,t.pop,t.cap,t.buildings],[rules.initialGold,0,10,1]);
  }
});

test('the recorded orders reproduce every tick, including construction and damage', () => {
  const g=fresh(), frames=[JSON.stringify([g.state,[]])];
  const completed=new Set(), trained=new Set();
  while (!g.state.result) {
    const pair=g.log.players.map((name,i)=>Bots.decide(name,g.state,i));
    g.advance(pair,(s,hits)=>{
      const occupied=new Set();
      for (const u of [...s.units,...s.creeps]) {
        assert.ok(u.hp>0 && u.hp<=types[u.kind].hp);
        assert.equal(s.terrain[u.y][u.x],'.');
        const p=u.x+u.y*W;
        assert.ok(!occupied.has(p));
        occupied.add(p);
        assert.ok(!s.buildings.some(b=>dist(u,b)<=types[b.kind].r));
        assert.ok(!s.mines.some(m=>dist(u,m)===0));
        if (u.side!==2) trained.add(u.kind);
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
  assert.deepEqual(completed,new Set(['base','farm','camp','barracks','tower']));
  assert.deepEqual(trained,new Set(['worker','guard','bow','giant','rider']));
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
  for (let i=0;i<12;i++) games.forEach((g,j)=>g.advance(i?[]:[[],orders[j]]));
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
    o.hp,o.walk,o.cargo,o.left,o.training?.kind,o.training?.left,o.order?.[0]
  ]);
  return [swap?s.teams.slice().reverse():s.teams,rows.sort()];
}
test('mirrored strategies and exchanged seats stay symmetric through every decision',()=>{
  for (const name of Bots.names) {
    const {result:r}=Bots.demo(19,[name,name],'small');
    assert.deepEqual([r.tick,r.reason,r.winner],[LIMIT,'timeout',-1]);
    for (const k of ['hp','score','buildings','pop','cap']) assert.equal(r[k][0],r[k][1]);
  }
  for (const size of Object.keys(sizes)) for (const seed of size==='small'?[0,16,42,0xffffffff]:[0]) {
    const a=fresh(seed,size), b=new Match(seed,['forge','rush'],size);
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
  g.advance([[['move',enemy.id,x+4,y],['move',w.id,0,0],['build',w.id,'farm',mine.x,mine.y],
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
  advance(g,4);
  const b=s.buildings.at(-1);
  assert.equal(b.left,0);
  // One worker, three giants and a guard use eight of the base's ten slots.
  for (const i of [-1,0,1,2]) unit(s,0,i===2?'guard':'giant',base.x-2,base.y+i);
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
  assert.deepEqual([f.left,t.pop,t.cap],[0,10,18]);
  g.advance([[worker]]);
  assert.ok(base.training && t.pop===11);
  // Losing supply must not delete troops or silently admit another order.
  f.hp=1;
  const enemy=unit(s,1,'guard',f.x,f.y+1);
  g.advance([[],[['attack',enemy.id,f.id]]]);
  assert.deepEqual([t.pop,t.cap,t.buildings],[11,10,2]);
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
  assert.equal(result.reason,'timeout');
  assert.deepEqual(result.buildings,[1,1]);
  fs.writeFileSync(file,"console.log('bad output');");
  await assert.rejects(play(0,[file,'rush'],3000),/test bot/);
  fs.writeFileSync(file,"process.stdin.resume();");
  await assert.rejects(play(0,['forge',file],100),/timeout/);
});
