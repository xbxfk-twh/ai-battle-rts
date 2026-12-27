'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const game=require('../js/core/game'),watch=require('../js/ui/director');
const {Battle,Orders,training,formation,castable,recall}=require('../js/core/command');
const frame=b=>b.frames.at(-1);
const own=o=>o.side===0;
function run(b,n){while(n--&&!b.log)b.advance()}
function until(b,ok,n=30){
  while(n--&&!b.log&&!ok(frame(b)))b.advance();
  assert.ok(ok(frame(b)),'condition before turn '+frame(b).tick);
}

test('human and bot use the same start, production slots, order cadence and fog',()=>{
  for(const size of Object.keys(game.sizes)){
    const b=new Battle({size}),s=frame(b),q=b.orders;
    assert.equal(s.units.length,0);
    assert.deepEqual(s.teams[1],{fallen:false});
    assert.ok(s.buildings.find(o=>o.side===1).remembered);
    assert.ok(s.creeps.every(o=>game.Sight.sees(s.lights,o)&&o.contact));
    assert.equal(s.teams[0].gold,72);
    assert.equal(s.teams[0].cap,10);
    const id=s.buildings.find(own).id;
    assert.deepEqual(q.line(id),['worker','worker','worker']);
    run(b,1);
    assert.equal(s.teams[0].gold,72); // immutable tick zero
    assert.equal(frame(b).teams[0].gold,56);
    assert.equal(frame(b).buildings.find(own).training.left,10);
    assert.equal(q.line(id).length,2);
    run(b,5);
    assert.equal(frame(b).units.filter(own).length,3);
    assert.deepEqual(q.line(id),[]);
    assert.equal(frame(b).teams[0].pop,6);
    run(b,13);
    assert.ok(frame(b).teams[0].mined>0);
    assert.equal(b.log,null);
    assert.ok(b.frames.every((f,i)=>f.tick===i&&f.perspective===0));
  }
});

test('manual economy, cancelling pending recruits and explicit hold never trigger the assistant',()=>{
  const b=new Battle({opening:false,auto:false}),q=b.orders;
  run(b,4);
  assert.equal(frame(b).units.filter(own).length,0);
  const s=frame(b),home=s.buildings.find(own);
  for(const k of ['worker','vanguard'])assert.equal(q.enqueue(s,home,k),'');
  q.cancel(home.id,1);
  run(b,3);
  const w=frame(b).units.find(own);
  assert.deepEqual(w.order,['hold']);
  q.auto=true;
  run(b,1);
  assert.equal(frame(b).units.find(own).order[0],'mine');
  q.order(['hold',w.id]);
  run(b,2);
  assert.equal(frame(b).units.find(own).order[0],'hold');
  assert.equal(frame(b).teams[0].gold,56);
  assert.throws(()=>new Battle({opponent:'unknown'}),/Unknown opponent/);
});

test('queued construction reserves real gold once and helpers wait for the actual foundation',()=>{
  const b=new Battle({size:'small'}),q=b.orders;
  run(b,7);
  const before=frame(b),crew=before.units.filter(own);
  const home=before.buildings.find(own);
  const p={x:home.x+3,y:home.y+3};
  assert.equal(q.build(before,crew,'barracks',p),'还差 8 金');
  assert.equal(q.build(before,crew,'farm',home),'地形边界或占地重叠');
  assert.equal(q.build(before,crew,'farm',p),'');
  assert.equal(q.helpers.size,2);
  assert.ok(q.buildable(before,'camp',p,0));
  assert.ok(q.buildable(before,'farm',{x:p.x+2,y:p.y},0));
  assert.equal(before.teams[0].gold,24);
  run(b,1);
  assert.equal(frame(b).teams[0].gold-frame(b).teams[0].mined,8);
  const farm=s=>s.buildings.find(o=>own(o)&&o.kind==='farm');
  until(b,s=>!!farm(s));
  assert.ok(farm(frame(b)).left>0);
  assert.equal(frame(b).teams[0].cap,10);
  until(b,s=>!farm(s)?.left);
  assert.ok(b.frames.some(s=>farm(s)?.builders>=2));
  assert.equal(frame(b).teams[0].cap,18);
  assert.equal(q.helpers.size,0);
});

test('formations stay in bounds, avoid structures, and put melee ahead of archers',()=>{
  const s=frame(new Battle()),home=s.buildings.find(own);
  const army=['bow','guard','rider','giant'].map((kind,i)=>({kind,id:i+300,x:home.x,y:home.y}));
  for(const p of [home,{x:0,y:0},{x:home.x+12,y:home.y}]){
    const moves=formation(s,army,p,'march');
    assert.equal(moves.length,4);
    assert.equal(new Set(moves.map(m=>m.slice(2).join())).size,4);
    for(const [op,,x,y] of moves){
      assert.equal(op,'march');
      assert.ok(s.terrain[y]?.[x]&&game.dist(home,{x,y})>1);
    }
    if(p.x>home.x)assert.ok(moves[0][2]>=moves.find(m=>m[1]===300)[2]);
  }
});

test('spells and movement share a window, recall replaces both, and hero unlocks use the team tier',()=>{
  const b=new Battle(),s=frame(b),q=new Orders(),base=s.buildings.find(own);
  const u={id:137,kind:'vanguard',level:1,side:0,x:base.x+14,y:base.y,mana:60};
  s.teams[0].gold=300;s.teams[0].heroes={vanguard:{level:1}};
  assert.match(training(s,base,'sage'),/二级/);
  assert.ok(recall(s,u));
  base.tier=s.teams[0].tier=2;
  assert.equal(training(s,base,'sage'),'');
  assert.equal(recall(s,u),'');
  s.units.push(u);
  assert.match(training(s,base,'vanguard'),/出战/);
  assert.ok(castable(s,u,'storm',u));
  assert.ok(castable(s,u,'cleave',base));
  assert.equal(castable(s,u,'cleave',u),'');
  const cast=['cast',u.id,'cleave',u.x,u.y],move=['march',u.id,28,21];
  q.order(cast);q.order(move);
  assert.deepEqual(q.plan(s),[cast,move]);
  q.order(cast);q.order(move);q.order(['recall',u.id]);
  assert.deepEqual(q.plan(s),[['recall',u.id]]);
});

test('a complete human game replays exactly and its stream matches the blue recording',()=>{
  const b=new Battle({opponent:'ember',size:'small',seed:53});
  run(b,14);
  const s=frame(b),base=s.buildings.find(own);
  assert.equal(b.orders.build(s,s.units.filter(own),'farm',{x:base.x+4,y:base.y+1}),'');
  run(b,310);
  const log=b.log;
  assert.deepEqual(log.players,['player','ember']);
  assert.ok(log.orders.every(([n])=>n%game.HZ===0));
  const {result,frames}=watch.record(JSON.parse(JSON.stringify(log)));
  assert.deepEqual(result,log.result);
  assert.equal(log.result.winner,1);
  assert.equal(log.result.buildings[0],0);
  const blue=watch.perspective(frames,0);
  assert.equal(blue.length,b.frames.length);
  for(let i=0;i<blue.length;i+=47)assert.deepEqual(b.frames[i],blue[i]);
  assert.deepEqual(frame(b),blue.at(-1));
});


test('the slower construction rules leave earlier order logs and on-site HP progress intact',()=>{
  for(const [version,expected] of [[7,[60,80,110,95]],[8,[80,110,150,130]]]){
    const m=new game.Match(51,['a','b'],'small',version),s=m.state;
    assert.deepEqual(['farm','camp','barracks','tower'].map(k=>m.rules.types[k].build),expected);
    m.advance([[['train',s.buildings[0].id,'worker']]]);
    m.advance([]);
    const u=s.units[0],x=u.x+1,y=u.y;
    assert.ok(game.vacant(s,'farm',x,y));
    m.advance([[['build',u.id,'farm',x,y]]]);
    assert.equal(s.buildings.at(-1).left,expected[0]-9);
    while(!s.result)m.advance([]);
    let complete;
    game.replay(m.log,s=>{
      if(!complete&&s.buildings[2]?.left===0)complete=s.tick;
    });
    assert.equal(complete,21+expected[0]);
  }
});

test('undo clears the uncommitted order window but leaves recruitment and older activity alone',()=>{
  const b=new Battle(),q=b.orders;
  run(b,7);
  const s=frame(b),home=s.buildings.find(own),crew=s.units.filter(own);
  q.enqueue(s,home,'sage');
  assert.ok(q.enqueue(s,home,'vanguard'));
  assert.equal(q.build(s,crew,'farm',{x:home.x+4,y:home.y+1}),'');
  assert.ok(q.helpers.size&&q.pending.size);
  q.undo();
  assert.equal(q.helpers.size+q.pending.size,0);
  assert.deepEqual(q.line(home.id),['sage']);
  b.advance();
  assert.equal(frame(b).teams[0].gold-frame(b).teams[0].mined,24);
});

test('the guest seat gets exactly its own observation and the first packet includes rules',()=>{
  const a=new Battle({opponent:'guest',size:'small',seed:51,opening:false});
  const b=new game.Match(51,['player','guest'],'small');
  for(let i=0;i<5;i++){
    const line=a.observation();
    assert.equal(line,JSON.stringify({side:1,rules:i?undefined:b.rules,...game.observe(b.state,1)}));
    const orders=i?[]:[['train',2,'worker']];
    b.advance([[],orders]);a.advance(orders);
  }
  const before=a.observation();
  for(const invalid of [null,{},[['march',{}]],[[NaN]],['hold']]){
    assert.throws(()=>a.advance(invalid),/Expected/);
    assert.equal(a.observation(),before);
  }
});
