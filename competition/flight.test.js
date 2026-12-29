'use strict';
// Flight has its own occupancy and targeting. Exercise it through the same
// command windows used by humans, exported agents and the headless league.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {Match,types,replay,canHit,producer,observe,vacant,dist,Sight}=require('../js/core/game');
const {Orders,training,formation}=require('../js/core/command');
const tactics=require('../js/core/tactics');
const game=(seed=51)=>new Match(seed,['blue','red'],'small');
function put(g,kind,x,y,side=0){
  const s=g.state,id=s.nextId++,spec=types[kind];
  const o={id,kind,x,y,side,hp:spec.hp,cd:0};
  if(spec.r!=null){
    Object.assign(o,{left:0,training:null,rally:null,builders:0,produced:0});
    s.buildings.push(o);
    g.nav.refresh();
  }else{
    Object.assign(o,{fromX:x,fromY:y,order:['hold'],work:0,walk:0,span:1,cargo:0});
    s.units.push(o);
  }
  return o;
}
function bare(){
  const g=game();
  g.state.mines.length=g.state.creeps.length=0;
  g.state.terrain=g.state.terrain.map(row=>'.'.repeat(row.length));
  g.nav.refresh();
  return g;
}
function run(g,n){for(let i=0;i<n;i++)g.advance([])}
function turn(g,...orders){g.advance([orders,[]])}

test('a worker can found a port, launch a kite, scout, and replay the entire match with no special opening funds',()=>{
  const g=game(),s=g.state,b=s.buildings[0];
  turn(g,['train',b.id,'worker']);
  run(g,1);
  const w=s.units[0],x=b.x+4,y=b.y;
  assert.ok(vacant(s,'port',x,y));
  turn(g,['build',w.id,'port',x,y]);
  const port=s.buildings.find(o=>o.kind==='port');
  assert.equal(s.teams[0].gold,72-types.worker.cost-types.port.cost);
  assert.ok(port.left>0);
  while(port.left)run(g,1);
  const mine=s.mines[0];
  turn(g,['mine',w.id,mine.id]);
  while(s.teams[0].gold<types.kite.cost&&s.tick<1700)run(g,1);
  assert.equal(training(observe(s,0),port,'kite'),'');
  turn(g,['rally',port.id,b.x,b.y],['train',port.id,'kite']);
  assert.equal(s.teams[0].pop,types.worker.pop+types.kite.pop);
  run(g,6);
  const bird=s.units.find(u=>u.kind==='kite');
  assert.ok(bird);
  turn(g,['move',bird.id,b.x,b.y]);
  run(g,3);
  assert.deepEqual([bird.x,bird.y],[b.x,b.y]);
  assert.ok(observe(s,0).lights.some(a=>a.r===g.rules.vision.sight.kite));
  while(!s.result)g.advance([]);
  assert.equal(g.log.version,9);
  assert.deepEqual(replay(structuredClone(g.log)),s);
});

test('production, queue and referee enforce the same tier and structure requirements',()=>{
  const g=bare(),s=g.state,b=s.buildings[0],team=s.teams[0];
  const a=put(g,'port',17,24),hall=put(g,'barracks',21,24);
  team.gold=1000;
  const q=new Orders(false);
  assert.equal(q.enqueue(s,a,'whale'),'二级主城解锁云鲸');
  assert.equal(producer('drake'),'port');
  assert.equal(producer('giant'),'barracks');
  for(const bad of ['guard','sage','worker','upgrade','constructor','not-a-unit']){
    assert.ok(q.enqueue(s,a,bad));
  }
  turn(g,['train',a.id,'whale'],['train',a.id,'bow'],['train',hall.id,'kite'],['train',b.id,'drake']);
  assert.equal(g.log.orders.length,0);
  turn(g,['upgrade',b.id]);
  run(g,11);
  assert.equal(team.tier,2);
  assert.equal(q.enqueue(s,a,'whale'),'');
  const pair=q.plan(s);
  assert.deepEqual(pair,[['train',a.id,'whale']]);
  turn(g,...pair);
  assert.equal(team.pop,types.whale.pop);
  run(g,8);
  assert.equal(s.units[0].kind,'whale');
  assert.equal(team.gold,1000-types.whale.cost-g.rules.upgrade.cost);
});

test('temporary shortages show both deficits and queued orders survive until both clear',()=>{
  const g=bare(),s=g.state,team=s.teams[0],port=put(g,'port',17,24);
  Object.assign(team,{tier:2,pop:16,cap:18,gold:51});
  const queue=new Orders(false);
  assert.equal(queue.enqueue(s,port,'whale'),'');
  assert.equal(training(s,port,'whale'),'缺 53 金、5 人口');
  assert.deepEqual(queue.plan(s),[]);
  team.cap+=8;
  assert.equal(training(s,port,'whale'),'缺 53 金');
  assert.deepEqual(queue.plan(s),[]);
  team.gold=104;team.cap-=8;
  assert.equal(training(s,port,'whale'),'缺 5 人口');
  assert.deepEqual(queue.plan(s),[]);
  team.cap+=8;
  assert.deepEqual(queue.plan(s),[['train',port.id,'whale']]);
  const b=s.buildings[0];
  b.training={kind:'vanguard',left:30};
  assert.match(queue.enqueue(s,b,'vanguard'),/正在训练/);
  b.training=null;
  team.pop=20;
  assert.doesNotMatch(training(s,b,'upgrade'),/人口/);
});

test('air crosses a full structure wall, mines, and water without blocking ground troops or construction',()=>{
  const g=bare(),s=g.state;
  for(let y=1;y<36;y+=3)put(g,'port',26,y);
  s.mines.push({id:s.nextId++,x:25,y:16,gold:80});
  s.terrain[16]='~'.repeat(g.rules.width);
  g.nav.refresh();
  const u=put(g,'kite',20,16),walker=put(g,'guard',20,16);
  turn(g,['route',u.id,25,16,26,16,30,16],['move',walker.id,30,16]);
  run(g,4);
  assert.equal(u.x,30);
  assert.equal(u.span,types.kite.step);
  assert.equal(walker.x,20);
  assert.ok(vacant(s,'farm',30,16));
  const builder=put(g,'worker',29,16);
  turn(g,['build',builder.id,'farm',30,16]);
  assert.ok(s.buildings.some(b=>b.kind==='farm'&&b.x===30&&b.y===16));
  assert.equal(u.hp,types.kite.hp);
});

test('same-sky collisions are simultaneous and movement never wraps map edges',()=>{
  const g=bare(),s=g.state;
  const a=put(g,'kite',22,7),b=put(g,'kite',24,7,1);
  g.advance([[['move',a.id,23,7]],[['move',b.id,23,7]]]);
  assert.deepEqual([a.x,b.x],[22,24]);
  const edge=put(g,'drake',0,2);
  turn(g,['move',edge.id,-1,2]);
  assert.deepEqual(edge.order,['hold']);
  turn(g,['move',edge.id,0,16]);
  run(g,5);
  assert.deepEqual([edge.x,edge.y],[0,16]);
  const troops=[a,edge,put(g,'guard',3,4)];
  const plan=formation(observe(s,0),troops,{x:7,y:4},'march');
  assert.equal(plan.length,3);
  assert.equal(new Set(plan.filter(c=>c[1]!==troops[2].id).map(c=>c.slice(2).join())).size,2);
});

test('a full wing can spread out at any corner without overlapping or leaving the map',()=>{
  const s=game().state;
  const wing=Array.from({length:13},(_,i)=>({id:i+10,kind:'kite',x:i,y:11}));
  for(const x of [0,71])for(const y of [0,35]){
    const moves=formation(s,wing,{x,y},'march');
    assert.equal(moves.length,wing.length);
    const pts=moves.map(([op,id,x,y])=>({x,y}));
    assert.ok(pts.every(p=>s.terrain[p.y]?.[p.x]));
    assert.ok(pts.some(p=>p.x===x&&p.y===y));
    for(const [i,p] of pts.entries())assert.ok(pts.slice(i+1).every(q=>dist(p,q)>=2));
  }
});

test('arrows and bolts reach the air, brush gives flyers no armour, and swords cannot force a hit',()=>{
  const g=bare(),s=g.state;
  s.terrain[13]='T'.repeat(g.rules.width);
  const sword=put(g,'guard',23,12),bow=put(g,'bow',23,11),v=put(g,'drake',23,13,1);
  v.cd=90;
  assert.equal(canHit(sword,v),false);
  assert.equal(canHit(bow,v),true);
  assert.equal(canHit({kind:'sage'},v),true);
  assert.equal(canHit({kind:'tower'},v),true);
  assert.equal(canHit({kind:'kite'},v),true);
  assert.equal(canHit({kind:'drake'},v),false);
  assert.equal(canHit({kind:'whale'},sword),false);
  assert.equal(canHit({kind:'whale'},s.buildings[1]),true);
  const field=tactics({...observe(s,0),side:0,rules:g.rules});
  assert.equal(field.skirmish(sword),undefined);
  assert.deepEqual(field.skirmish(bow),['attack',bow.id,v.id]);
  turn(g,['attack',sword.id,v.id],['attack',bow.id,v.id]);
  assert.deepEqual(g.log.orders[0][1],[['attack',bow.id,v.id]]);
  assert.equal(v.hp,types.drake.hp-types.bow.dmg-types.bow.flak);
});

test('a drake burns nearby ground enemies but neither stacks splash nor harms escorts',()=>{
  const g=bare();
  const d=put(g,'drake',25,12),victim=put(g,'worker',28,12,1);
  const near=put(g,'worker',29,13,1),far=put(g,'worker',30,12,1);
  const wing=put(g,'kite',28,12,1),ally=put(g,'worker',27,12);
  for(const u of [near,far,wing,ally,victim])u.cd=40;
  turn(g,['attack',d.id,victim.id]);
  const hp=types.worker.hp;
  assert.deepEqual([victim.hp,near.hp,far.hp,wing.hp,ally.hp],
    [hp-types.drake.dmg,hp-Math.floor(types.drake.dmg/2),hp,types.kite.hp,hp]);
});

test('flight scouts never raise or contest a watchfire or gain hill sight; ground control remains decisive',()=>{
  const g=bare(),s=g.state,f=s.beacons[0];
  const bird=put(g,'kite',f.x,f.y);
  s.terrain[f.y]='#'.repeat(g.rules.width);
  assert.equal(Sight.range(s,bird),g.rules.vision.sight.kite);
  run(g,5);
  assert.equal(f.owner,-1);
  const guard=put(g,'guard',f.x,f.y,1);
  bird.cd=90;
  run(g,5);
  assert.equal(f.owner,1);
  assert.equal(f.contested,false);
  assert.equal(guard.hp,types.guard.hp);
});

test('navigation keeps diagonals closed next to new walls and restores them on demolition',()=>{
  const g=bare(),a=g.nav,b=put(g,'port',23,15);
  function reference(){
    for(let i=0;i<a.blocked.length;i++){
      const from={x:i%a.W,y:Math.floor(i/a.W)};
      const valid=[];
      if(!a.blocked[i]) for(const j of [1,-a.W,a.W,-1,a.W+1,1-a.W,a.W-1,-a.W-1]){
        const to={x:(i+j)%a.W,y:Math.floor((i+j)/a.W)};
        if(dist(from,to)>1 || a.blocked[i+j]!==0) continue;
        if(a.blocked[from.y*a.W+to.x]||a.blocked[to.y*a.W+from.x])continue;
        valid.push(j);
      }
      assert.deepEqual(a.links[i],valid);
    }
  }
  reference();
  g.state.buildings.splice(g.state.buildings.indexOf(b),1);a.refresh();
  reference();
  for(const [x,y] of [[0,0],[71,35],[0,21],[62,0]])put(g,'tower',x,y);
  reference();
});


test('flight foley follows the rotated lens and does not emit ground footsteps',()=>{
  const {events,spatial}=require('../js/ui/audio');
  const units=['kite','drake','whale'].map((kind,id)=>({x:4,y:2,kind,id}));
  const tower={x:7,y:2,id:8,kind:'tower'};
  const prev={units,buildings:[tower],creeps:[]};
  const frame={...prev,units:units.map(u=>({...u,x:5})),hits:units.map(u=>[u.id,8])};
  const keys=[];
  events(prev,frame,(name,p)=>keys.push([name,p.kind]));
  assert.deepEqual(keys,[['dart','kite'],['flare','tower'],['siege','tower'],
    ['feather','kite'],['feather','drake'],['engine','whale']]);
  const cam={x:0,y:0,w:11,h:5};
  const flat=spatial(tower,cam);
  const turned=spatial(tower,{...cam,project:(x,y)=>[1-x/cam.w,1-y/cam.h]});
  assert.ok(flat.pan>0&&turned.pan<0);
  assert.equal(turned.gain,flat.gain);
});

test('each flight sound has three bounded, repeatable variants with no click at either end',()=>{
  const fs=require('node:fs'),vm=require('node:vm');
  const scope={};
  vm.runInNewContext(fs.readFileSync(require.resolve('../js/ui/foley'),'utf8'),scope);
  const sample=scope.createPineFoley({createBuffer:(ch,n,rate)=>{
    assert.equal(ch,1);
    assert.equal(rate,24000);
    const data=new Float32Array(n);
    return {getChannelData:()=>data};
  }});
  for(const cue of ['dart','flare','siege','launch','feather','engine']){
    const clips=new Set();
    for(let v=0;v<3;v++){
      const track=sample(cue,v),data=track.getChannelData(0);
      assert.equal(track,sample(cue,v+3));
      assert.ok(!data[0]&&!data.at(-1));
      const peak=data.reduce((p,x)=>Math.max(p,Math.abs(x)),0);
      assert.ok(peak>.63&&peak<.76);
      clips.add(data.slice(64,80).join(','));
    }
    assert.equal(clips.size,3);
  }
});

test('air raid warnings come only from a new visible contact inside the perimeter',()=>{
  const {airRaid}=require('../js/core/command');
  const g=bare(),s=g.state,b=s.buildings[0];
  const scout=put(g,'drake',b.x+16,b.y,1);
  const quiet=observe(s,0);
  assert.equal(quiet.units.length,0);
  scout.x-=5;
  const near=observe(s,0);
  assert.equal(near.units.length,1);
  assert.equal(airRaid(quiet,near),undefined);
  scout.x-=1;
  const next=observe(s,0);
  assert.equal(airRaid(near,next).id,scout.id);
  scout.x-=1;
  assert.equal(airRaid(next,observe(s,0)),undefined);
  scout.side=0;
  assert.equal(airRaid(quiet,observe(s,0)),undefined);
});

test('a carrier outranges a lone tower, but one dedicated interceptor can shoot it down',()=>{
  const g=bare(),s=g.state;
  const whale=put(g,'whale',21,15),tower=put(g,'tower',28,15,1);
  turn(g,['attack',whale.id,tower.id]);
  assert.equal(tower.hp,types.tower.hp-types.whale.dmg);
  assert.equal(whale.hp,types.whale.hp);
  const kite=put(g,'kite',24,15,1);
  const field=tactics({...observe(s,1),side:1,rules:g.rules});
  const attack=['attack',kite.id,whale.id];
  assert.deepEqual(field.sortie(kite,s.buildings[0]),attack);
  g.advance([[],[attack]]);
  run(g,10);
  assert.ok(!s.units.includes(whale));
  assert.equal(kite.hp,types.kite.hp);
});


test('new clocks do not change older recordings or allow ports in older rule sets',()=>{
  const {rulesFor}=require('../js/core/game');
  const limits=v=>['small','medium','large'].map(s=>rulesFor(s,v).limit);
  assert.deepEqual(limits(6),[2400,3600,4800]);
  for(const v of [7,8]) {
    assert.deepEqual(limits(v),[3000,3600,4800]);
    assert.equal(rulesFor('medium',v).types.port,undefined);
  }
  assert.deepEqual(limits(9),[4200,4200,4800]);
});

test('wing orders remain valid after the last known enemy site vanishes',()=>{
  const g=bare(),s=g.state;
  const field=tactics({...s,buildings:[],side:0,rules:g.rules});
  for(const kind of ['whale','kite','drake']){
    const u={kind,id:201,x:8,y:14,hp:types[kind].hp};
    assert.deepEqual(field.sortie(u),['hold',201]);
    assert.deepEqual(field.sortie(u,{x:16,y:11}),['march',201,16,11]);
  }
  const kite={kind:'kite',id:203,x:4,y:6},ship={kind:'whale',id:223,x:6,y:9};
  assert.deepEqual(field.sortie(kite,null,ship),['hold',203]);
  assert.deepEqual(field.sortie(kite,null,{...ship,x:17}),['march',203,17,9]);
});

test('a last stand cannot pull the camera into fog before a structure is revealed',()=>{
  const {frame,direct,perspective}=require('../js/ui/director');
  const g=bare(),s=g.state,enemy=s.buildings[1],kite=put(g,'kite',3,4);
  const frames=[frame(s,[])];
  for(let tick=1;tick<=110;tick++){
    s.tick=tick;
    if(tick===100){kite.x=enemy.x-3;kite.y=enemy.y}
    if(tick===110){s.buildings.splice(1,1);s.teams[1].buildings=0}
    frames.push(frame(s,tick===110?[[kite.id,enemy.id]]:[],frames.at(-1)));
  }
  const limited=perspective(frames,0);
  const seen=direct(limited);
  assert.equal(direct(frames).finish.start,70);
  assert.equal(seen.finish.start,100);
  assert.equal(seen.camera(110).x,enemy.x);
  limited.at(-2).buildings.find(b=>b.id===enemy.id).remembered=true;
  assert.equal(direct(limited).finish,undefined);
});

test('the director bookmarks visible flight hits, never a hidden source or a retreat into fog',()=>{
  const {frame,direct,perspective,lead,bookmark,timestamp}=require('../js/ui/director');
  const g=bare(),s=g.state;
  const kite=put(g,'kite',21,17),drake=put(g,'drake',24,17,1);
  const far=put(g,'tower',59,17,1);
  const frames=[frame(s,[])];
  for(let tick=1;tick<=200;tick++){
    s.tick=tick;
    if(tick===100)drake.x=61;
    frames.push(frame(s,tick===12||tick===13||tick===100?[[kite.id,drake.id]]:tick===191?[[far.id,kite.id]]:[],frames.at(-1)));
  }
  const visible=perspective(frames,0);
  assert.deepEqual(visible[191].hits,[]);
  assert.deepEqual(direct(frames).flights.map(f=>f.tick),[12,100,191]);
  const {flights}=direct(visible),hero=lead(flights);
  assert.deepEqual(flights.map(f=>f.tick),[12,100]);
  assert.ok(flights[1].priority===flights[0].priority);
  assert.equal(lead([]),null);
  assert.equal(hero.sender,kite.id);
  assert.equal(hero.id,drake.id);
  const link=bookmark('',3,0,hero);
  assert.equal(link,'#t=0.3&view=blue&air=12');
  assert.deepEqual(timestamp(link),{tick:3,side:0,air:12});
  assert.deepEqual(timestamp(bookmark('',33,1,hero)),{tick:33,side:1});
  for(const forged of ['192','0x11','2.0','-1','bad','99999999999999'])
    assert.deepEqual(timestamp('#t=0.3&air='+forged),{tick:3,side:-1});
});
