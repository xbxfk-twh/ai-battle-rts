'use strict';

// Replay once. All positions and camera cuts are functions of game time,
// including when the caller seeks backwards or skips frames.
function preview(canvas,log) {
  const frames=[], hits=[];
  const copy=o=>({...o});
  Pine.replay(log,(s,events)=>{
    const prev=frames.at(-1);
    if (events.length) {
      const byId=new Map([...prev.units,...prev.buildings].map(u=>[u.id,u]));
      for (const [from,to] of events) {
        const a=byId.get(from), b=byId.get(to);
        if (a&&b) hits.push({tick:s.tick,x:(a.x+b.x)/2,y:(a.y+b.y)/2});
      }
    }
    frames.push({tick:s.tick,seed:s.seed,terrain:s.terrain,hits:events,hp:s.teams.map(team=>team.hp),
      units:s.units.map(copy),
      mines:s.mines.map((m,i)=>prev?.mines[i].gold===m.gold?prev.mines[i]:copy(m)),
      buildings:s.buildings.map(b=>({...b,training:b.training&&copy(b.training)}))});
  });
  const end=frames.length-1;
  const near=(a,b,w,h)=>Math.abs(a.x-b.x)<=w&&Math.abs(a.y-b.y)<=h;

  // Centre on a cluster of real attacks. Prefer a two-sided fight already
  // in view during the lead-in, with a variety of troops and landmarks.
  let left=0;
  const shots=hits.map(hit=>{
    const {tick}=hit;
    while (hits[left].tick<tick-20) left++;
    let x=0,y=0,n=0,opening=0;
    for (let j=left;j<hits.length&&hits[j].tick<=tick+20;j++) {
      const h=hits[j];
      if (!near(h,hit,6,4)) continue;
      x+=h.x; y+=h.y; n++;
      if (h.tick<tick-14) opening++;
    }
    const shot={tick,x:x/n,y:y/n}, kinds=new Set(), army=[0,0];
    const s=frames[Math.max(0,tick-20)], visible=o=>near(o,shot,9,4.5);
    for (const u of s.units) if (visible(u)&&u.kind!=='worker') {
      kinds.add(u.kind);
      army[u.side]++;
    }
    const score=Math.min(n,25)+Math.min(opening,5)*2+kinds.size*5+
      Math.min(...army,8)*3+6*s.mines.some(m=>m.gold&&visible(m))+4*s.buildings.some(visible);
    return {...shot,score};
  });
  const ranked=[...shots].sort((a,b)=>b.score-a.score), highlights=[];
  for (const h of ranked) {
    if (highlights.length===8||h.score<ranked[0].score*.7) break;
    if (highlights.every(s=>Math.abs(s.tick-h.tick)>120)) {
      const {tick,x,y}=h;
      highlights.push({tick,x,y});
    }
  }
  const start=Math.max(0,(highlights[0]?.tick||0)-20);
  highlights.sort((a,b)=>a.tick-b.tick);

  // One keyframe every two seconds. Follow a marching formation between
  // clashes. Cut between distant fronts instead of flying over empty ground.
  const keys=[], span=20;
  let next=0;
  for (let t=start%span-span;t<end+span;t+=span) {
    const s=frames[Math.max(0,Math.min(t,end))], prev=keys.at(-1);
    while (next<shots.length&&shots[next].tick<t-20) next++;
    let target, best=-1;
    for (let j=next;j<shots.length&&shots[j].tick<=t+20;j++) {
      const h=shots[j], score=h.score+(prev&&near(prev,h,7,4)?8:0);
      if (score>best) { best=score; target=h; }
    }
    if (t===start&&ranked.length) target=ranked[0];
    if (!target) {
      const moving=s.units.filter(u=>u.kind!=='worker'&&u.walk);
      for (const u of moving) {
        let count=prev&&near(prev,u,10,8)?2:0;
        for (const v of moving) if (near(v,u,6,3)) count++;
        if (count>best) { best=count; target=u; }
      }
      target??=s.buildings[0]||s.units[0]||prev;
    }
    if (prev&&t!==start&&near(prev,target,1.5,1)) target=prev;
    keys.push({tick:t,x:target.x,y:target.y});
  }

  const W=canvas.width=352,H=canvas.height=198, ctx=canvas.getContext('2d');
  const terrain=frames[0].terrain;
  const offset=(p,size,tiles)=>Math.round(Math.min(tiles*16-size,Math.max(0,p*16+8-size/2)));
  let render=renderer(canvas,frames);
  function draw(tick) {
    if (!render) return;
    tick=Math.max(0,Math.min(end,tick));
    const f=(tick-keys[0].tick)/span;
    const a=keys[Math.floor(f)], b=keys[Math.ceil(f)], t=f%1;
    const k=near(a,b,11,8)?t*t*(3-2*t):Number(t>=.5);
    const x=offset(a.x+(b.x-a.x)*k,W,terrain[0].length);
    const y=offset(a.y+(b.y-a.y)*k-.35,H,terrain.length);
    ctx.save();
    ctx.translate(-x,-y);
    render(tick);
    ctx.restore();
    return frames[Math.floor(tick)].hp;
  }
  return {draw,start,end,highlights,destroy(){render=null;frames.length=0;}};
}
