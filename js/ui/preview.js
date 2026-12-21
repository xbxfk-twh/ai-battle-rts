'use strict';

// Replay once. All positions and camera cuts are functions of game time,
// including when the caller seeks backwards or skips frames.
function preview(canvas,log) {
  const frames=[], hits=[];
  const copy=o=>({...o});
  Pine.replay(log,(s,events)=>{
    const prev=frames.at(-1);
    if (prev && events.length) {
      const byId=new Map([...prev.units,...prev.buildings,...prev.creeps].map(u=>[u.id,u]));
      for (const [from,to] of events) {
        const a=byId.get(from), b=byId.get(to);
        if (a&&b) hits.push({tick:s.tick,x:(a.x+b.x)/2,y:(a.y+b.y)/2});
      }
    }
    frames.push({tick:s.tick,seed:s.seed,size:s.size,terrain:s.terrain,hits:events,
      teams:s.teams.map(copy),units:s.units.map(copy),creeps:(s.creeps||[]).map(copy),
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
      target??=s.buildings[0]||s.units[0]||prev||{x:0,y:0};
    }
    if (prev&&t!==start&&near(prev,target,1.5,1)) target=prev;
    keys.push({tick:t,x:target.x,y:target.y});
  }

  const terrain=frames[0].terrain;
  const W=canvas.width=terrain[0].length*16, H=canvas.height=terrain.length*16;
  const limit=Math.ceil(W/176);
  let render=renderer(canvas,frames), zoom=1, x=0, y=0, following=false;

  // Pan the native map surface. Even when the replay is paused a gesture
  // needs only a CSS update, and every camera fits the same 2:1 viewport.
  function project() {
    const max=1-1/zoom;
    x=Math.max(0,Math.min(max,x));
    y=Math.max(0,Math.min(max,y));
    canvas.style.transform=`translate(${-100*x*zoom}%,${-100*y*zoom}%) scale(${zoom})`;
  }
  const center={x:.5,y:.5};
  function move(factor,from=center,to=from) {
    const next=Math.max(1,Math.min(limit,zoom*factor));
    following=false;
    x+=from.x/zoom-to.x/next;
    y+=from.y/zoom-to.y/next;
    zoom=next;
    project();
  }
  function track(tick) {
    const f=(tick-keys[0].tick)/span;
    const a=keys[Math.floor(f)], b=keys[Math.ceil(f)], t=f%1;
    const k=near(a,b,11,8)?t*t*(3-2*t):Number(t>=.5);
    x=Math.round((a.x+(b.x-a.x)*k+.5)*16-W/(2*zoom))/W;
    y=Math.round((a.y+(b.y-a.y)*k+.15)*16-H/(2*zoom))/H;
    project();
  }
  function follow(tick) {
    following=true;
    zoom=W/352;
    track(tick);
  }
  function draw(tick) {
    if (!render) return;
    tick=Math.max(0,Math.min(end,tick));
    if (following) track(tick);
    render(tick);
    return frames[Math.floor(tick)].teams;
  }
  project();
  return {draw,start,end,highlights,limit,move,follow,
    get zoom(){return zoom;}, get following(){return following;},
    destroy(){render=null; frames.length=0; canvas.width=1;}};
}
