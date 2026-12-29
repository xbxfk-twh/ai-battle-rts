'use strict';

// Both the tournament and the offline player use the same replay clock.
// Nothing in the director can send a command back to the simulation.
const PineWatch=(()=>{
  const game=typeof module==='undefined'?Pine:require('../core/game.js');
  const hz=game.HZ;
  const copy=u=>({...u});
  function frame(s,hits,prev) {
    return {tick:s.tick,seed:s.seed,size:s.size,terrain:s.terrain,openField:s.openField,hits,
        effects:s.effects,portals:s.portals,recon:s.recon,beacons:s.beacons?.map((f,i)=>{
          const p=prev?.beacons[i];
          return p&&p.owner===f.owner&&p.taking===f.taking&&p.progress===f.progress&&p.contested===f.contested?p:copy(f);
        }),teams:s.teams.map(copy),units:s.units.map(copy),creeps:(s.creeps||[]).map(copy),
        mines:s.mines.map((m,i)=>prev?.mines[i].gold===m.gold?prev.mines[i]:copy(m)),
        buildings:s.buildings.map(b=>({...b,training:b.training&&copy(b.training)}))};
  }
  function record(log) {
    const frames=[];
    const {result}=game.replay(log,(s,hits)=>frames.push(frame(s,hits,frames.at(-1))));
    return {frames,result};
  }
  function find(s,id) {
    return s.units.find(u=>u.id===id)||s.creeps.find(u=>u.id===id)||s.buildings.find(u=>u.id===id);
  }
  // Project the recording through the referee's own observation function.
  // Seeing an enemy disappear at the boundary must never look like a kill.
  function perspective(all,side) {
    if(side<0||!all[0].beacons)return all;
    const frames=[];
    for(const source of all)frames.push(project(source,side,frames.at(-1)));
    return frames;
  }
  function project(source,side,prev) {
      const contact=o=>({...o,contact:true,order:['unknown']});
      const s=game.observe(source,side);
      s.perspective=side;
      s.units=s.units.map(o=>o.side===side?o:contact(o));
      s.portals=s.portals.filter(e=>e.side===side||e.outcome!=='arrived'||game.Sight.sees(s.lights,{x:e.toX,y:e.toY}));
      s.creeps=s.creeps.map(contact);
      s.buildings=s.buildings.map(o=>o.side===side?o:{...o,contact:true});
      s.hits=source.hits.filter(([a,b])=>prev&&[a,b].every(id=>{
        const o=find(prev,id);
        return o&&!o.remembered;
      }));
      s.beacons.sort((a,b)=>b.id-a.id);
      if(prev) for(const o of [...prev.units,...prev.creeps]) {
        if(o.contact&&!find(s,o.id)&&find(source,o.id)) (s.lost??=[]).push(o.id);
      }
      return s;
  }
  const near=(a,b,w,h)=>Math.abs(a.x-b.x)<=w&&Math.abs(a.y-b.y)<=h;
  // A busy siege can drown out a lone strike across the map. Hold the
  // deciding structure for the final seconds, starting only once visible.
  function lastStand(frames){
    const end=frames.length-1,prev=frames[end-1],last=frames[end];
    if(!prev)return;
    const fallen=prev.buildings.find(b=>!b.remembered&&
      !last.buildings.some(o=>o.id===b.id)&&(
        last.teams[b.side].buildings===0||
        last.perspective!=null&&last.perspective!==b.side&&game.Sight.sees(last.lights,b)&&
        last.hits.some(h=>h[1]===b.id)));
    if(!fallen)return;
    let start=end-1;
    while(start>0&&start>end-4*hz&&frames[start-1].buildings.some(b=>b.id===fallen.id&&!b.remembered))start--;
    const senders=new Set();
    for(let i=Math.max(start+1,end-22);i<=end;i++)
      for(const [from,to] of frames[i].hits)if(to===fallen.id)senders.add(from);
    return {start,x:fallen.x,y:fallen.y,span:22,tick:end,id:fallen.id,senders:[...senders]};
  }
  function direct(frames) {
    const end=frames.length-1,events=[],casts=[],shots=[],passes=[];
    const width=frames[0].terrain[0].length;
    for(let tick=1;tick<=end;tick++) {
      const s=frames[tick],prev=frames[tick-1];
      for(const [from,to] of s.hits) {
        const a=find(prev,from),b=find(prev,to);
        if(!a||!b||a.remembered||b.remembered)continue;
        const skirmish=a.side!==2&&b.side!==2;
        const wing=game.types[a.kind].air,flak=game.types[b.kind].air;
        if(skirmish&&(wing||flak)){
          const kill=!find(s,b.id)&&!s.lost?.includes(b.id);
          const priority=(wing&&flak?8:wing?4:2)+(kill?3:0)+(a.kind==='whale'?1:0);
          passes.push({tick,air:true,sender:a.id,id:b.id,x:b.x,y:b.y,fromX:a.x,fromY:a.y,priority});
        }
        const weight=!skirmish ? .42:wing&&flak?3.5:b.kind==='base'?1.8:b.order&&b.kind!=='worker'?2:1;
        events.push({tick,x:(a.x+b.x)/2,y:(a.y+b.y)/2,weight});
      }
      for(const e of s.effects||[])if(e.tick===tick) {
        casts.push(e);
        events.push({tick,x:(e.x+e.fromX)/2,y:(e.y+e.fromY)/2,weight:9});
      }
      for(const p of s.portals||[]) {
        if(p.tick===tick)events.push({tick,x:p.x,y:p.y,weight:17});
        if(p.end===tick&&p.outcome==='arrived'&&(!s.lights||game.Sight.sees(s.lights,{x:p.toX,y:p.toY})))
          events.push({tick,x:p.toX,y:p.toY,weight:24});
      }
      for(const [i,f] of (s.beacons||[]).entries())if(f.owner!==prev.beacons[i].owner&&f.progress!=null)
        events.push({tick,x:f.x,y:f.y,weight:9});
    }

    // Merge neighbouring impacts into a shot. Reward actual clashes between
    // armies above cleanup fire, repeated mining raids or a lone bear.
    let left=0;
    for(const event of events) {
      const {tick}=event;
      while(events[left].tick<tick-22)left++;
      let x=0,y=0,total=0,n=0;
      for(let j=left;j<events.length&&events[j].tick<=tick+22;j++) {
        const e=events[j];
        if(!near(e,event,9,5))continue;
        x+=e.x*e.weight;y+=e.y*e.weight;total+=e.weight;n++;
      }
      const point={x:x/total,y:y/total},army=[0,0],heroes=new Set(),kinds=new Set();
      const before=frames[Math.max(0,tick-18)], group=[];
      for(const u of before.units) if(u.kind!=='worker'&&near(u,point,12,6)) {
        army[u.side]++;kinds.add(u.kind);group.push(u);
        if(u.level)heroes.add(u.side);
      }
      const battle=Math.min(...army);
      const score=Math.min(42,total)+5*Math.min(6,battle)+3*kinds.size+heroes.size*7+
        (battle?14:0)+(before.buildings.some(b=>!b.remembered&&near(b,point,9,4))?2:0);
      const span=Math.min(36,Math.max(24,21+group.length*.9));
      shots.push({...point,tick,score,battle,n,span});
    }
    const ranked=shots.slice().sort((a,b)=>b.score-a.score), highlights=[];
    const floor=(ranked[0]?.score||0)*.51;
    for(const h of ranked) {
      if(highlights.length>=9||h.score<floor)break;
      if(end-h.tick<60&&ranked.some(e=>e.score>=floor&&end-e.tick>=60))continue;
      if(highlights.every(s=>Math.abs(s.tick-h.tick)>15*hz))highlights.push(h);
    }
    // Prefer a readable clash in the close camera, with different silhouettes
    // and at least one visible front line, over distant ranged exchanges.
    const candidates=highlights.filter(h=>h.battle&&end-h.tick>20*hz);
    function opening(h){
      const group=frames[h.tick].units.filter(u=>u.kind!=='worker'&&near(h,u,h.span*.246,h.span*.151));
      const kinds=new Set(group.map(u=>u.kind));
      const contact=group.some(u=>['rider','guard','giant','vanguard'].includes(u.kind));
      const casting=casts.some(c=>Math.abs(c.tick-h.tick)<16&&near(c,h,8,5));
      return h.score+6*kinds.size+3*group.filter(u=>u.level).length+(contact?10:0)+(casting?12:0);
    }
    const feature=candidates.sort((a,b)=>opening(b)-opening(a))[0]||highlights[0];
    const start=Math.max(0,(feature?.tick||0)-25);
    highlights.sort((a,b)=>a.tick-b.tick);

    // Sticky camera. Reframe within the same fight, hold a shot long enough
    // to follow it, and cut directly between distant battles. Use game time
    // for interpolation so a seek renders exactly the same composition.
    const keys=[],stride=2*hz;
    let next=0,cut=-100;
    for(let tick=0;tick<=end+stride;tick+=stride) {
      const s=frames[Math.min(end,tick)], prev=keys.at(-1);
      let best=-1,focus;
      while(next<shots.length&&shots[next].tick<tick-22)next++;
      for(let j=next;j<shots.length&&shots[j].tick<=tick+32;j++) {
        const q=shots[j];
        const close=prev&&near(prev,q,13,7);
        const value=q.score-Math.abs(tick-q.tick)*.24+(close?22:0);
        if(value>best){focus=q;best=value;}
      }
      if(feature&&Math.abs(tick-feature.tick+10)<=25)focus=feature;
      if(!focus) {
        // Track the strongest moving column. Until the first march, show
        // the mine, the builder and the foundation together.
        const soldiers=s.units.filter(o=>o.kind!=='worker'&&(s.perspective==null||s.perspective===o.side));
        for(const u of soldiers) {
          const group=soldiers.filter(o=>o.side===u.side&&near(o,u,9,5));
          const value=group.length+(u.walk?2:0)+(u.level?2:0)+(prev&&near(prev,u,10,6)?3:0);
          if(value<=best)continue;
          best=value;
          focus={x:group.reduce((v,o)=>v+o.x,0)/group.length,y:group.reduce((v,o)=>v+o.y,0)/group.length,span:32};
        }
        if(!focus) {
          const side=s.perspective??(tick>=160&&tick<310?1:0);
          const b=s.buildings.find(o=>o.side===side)||s.units[0]||prev||{x:width/2,y:width/4};
          focus={x:b.x+(side?-1:1)*2,y:b.y,span:29};
        }
      }
      const local=prev&&near(prev,focus,15,8);
      if(prev&&!local&&tick-cut<70)focus=prev;
      if(prev&&focus!==prev&&!local)cut=tick;
      if(local&&near(prev,focus,1.6,1))focus=prev;
      keys.push({tick,x:focus.x,y:focus.y,span:focus.span||30});
    }
    const finish=lastStand(frames);
    function camera(tick) {
      if(finish&&tick>=finish.start)return {x:finish.x,y:finish.y,span:finish.span};
      const v=Math.max(0,Math.min(end,tick))/stride,a=keys[Math.floor(v)],b=keys[Math.ceil(v)],f=v%1;
      const k=near(a,b,15,8)?f*f*(3-2*f):Number(f>=.5);
      return {x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,span:a.span+(b.span-a.span)*k};
    }
    // Keep one decisive moment from each flyby. The input can be a fogged
    // perspective, so no bookmark may consult a hidden incident.
    const flights=[];
    for(const p of passes.sort((a,b)=>b.priority-a.priority||a.tick-b.tick)){
      if(flights.length>=16)break;
      if(flights.every(v=>Math.abs(v.tick-p.tick)>=8*hz))flights.push(p);
    }
    flights.sort((a,b)=>a.tick-b.tick);
    return {start,end,feature,highlights,casts,flights,camera,finish};
  }
  // Let the last impact and falling debris finish on the renderer's clock.
  // Neither the referee nor the replay cursor advances past the final tick.
  function settle(end,paint,done){
    const start=performance.now();
    let id;
    function step(now){
      const elapsed=Math.max(0,(now-start)*hz/1000);
      paint(end+Math.min(7,elapsed));
      if(elapsed<7)id=requestAnimationFrame(step);
      else done?.();
    }
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)step(start+1000);
    else id=requestAnimationFrame(step);
    return ()=>cancelAnimationFrame(id);
  }
  function lead(flights){
    return flights.reduce((best,f)=>best&&best.priority>=f.priority?best:f,null);
  }
  // Identify a shot by its tick in the visible log. Never trust coordinates
  // or IDs from a link, and never copy custom replay data into a URL.
  function bookmark(hash,tick,side,shot){
    const focus=shot?.air&&tick>=shot.tick-9&&tick<=shot.tick+12;
    return (hash?hash+'&':'#')+'t='+Math.max(0,Math.floor(tick))/hz+
      (side===0?'&view=blue':side===1?'&view=red':'')+(focus?'&air='+shot.tick:'');
  }
  function timestamp(hash){
    if(hash.length>2400)return;
    const q=new URLSearchParams(hash.slice(1)),seconds=q.get('t');
    if(!/^\d{1,3}(?:\.\d)?$/.test(seconds))return;
    const tick=Math.round(Number(seconds)*hz),air=q.get('air');
    const stamp={tick,side:['blue','red'].indexOf(q.get('view'))};
    if(/^\d{1,4}$/.test(air)&&tick>=air-9&&tick<=Number(air)+12)stamp.air=Number(air);
    return stamp;
  }
  return {record,perspective,frame,project,direct,lead,bookmark,timestamp,settle};
})();
if(typeof module!=='undefined')module.exports=PineWatch;
