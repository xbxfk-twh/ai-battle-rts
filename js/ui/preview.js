'use strict';

// Replay once. All positions and camera cuts are functions of game time,
// including when the caller seeks backwards or skips frames.
function preview(canvas,log) {
  const frames=[], hits=[], casts=[];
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
    for (const e of s.effects||[]) if (e.tick===s.tick) casts.push(e);
    frames.push({tick:s.tick,seed:s.seed,size:s.size,terrain:s.terrain,hits:events,effects:s.effects,openField:s.openField,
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
    const shot={tick,x:x/n,y:y/n}, kinds=new Set(), army=[0,0], heroes=new Set();
    const s=frames[Math.max(0,tick-20)], visible=o=>near(o,shot,9,4.5);
    for (const u of s.units) if (visible(u)&&u.kind!=='worker') {
      kinds.add(u.kind);
      army[u.side]++;
      if (u.level) heroes.add(u.side);
    }
    const score=Math.min(n,25)+Math.min(opening,5)*2+kinds.size*5+
      Math.min(...army,8)*3+6*s.mines.some(m=>m.gold&&visible(m))+4*s.buildings.some(visible)+
      heroes.size*12+(frames[tick].effects?.some(visible)?12:0);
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
  // Leave time to watch a hero fight before the result covers the map.
  const feature=(casts.length && highlights.find(h=>end-h.tick>=30*Pine.HZ)) || highlights[0];
  const start=Math.max(0,(feature?.tick||0)-20);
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
    if (t===start&&feature) target=feature;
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
  let render=renderer(canvas,frames), zoom=1, x=0, y=0, following=false, target=null;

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
    target=null;
    x+=from.x/zoom-to.x/next;
    y+=from.y/zoom-to.y/next;
    zoom=next;
    project();
  }
  function centerOn(cx,cy) {
    x=Math.round((cx+.5)*16-W/(2*zoom))/W;
    y=Math.round((cy+.15)*16-H/(2*zoom))/H;
    project();
  }
  function position(u,tick) {
    if (!u.walk) return u;
    const f=Math.max(0,u.walk-tick%1)/u.span;
    return {x:u.x+(u.fromX-u.x)*f,y:u.y+(u.fromY-u.y)*f};
  }
  function pick(tick,clientX,clientY) {
    const r=canvas.getBoundingClientRect(), frame=frames[Math.floor(tick)];
    const x=(clientX-r.left)*W/r.width/16-.5, y=(clientY-r.top)*H/r.height/16-.5;
    let selected, best=Infinity;
    for (const u of [...frame.units,...frame.creeps,...frame.buildings,...frame.mines]) {
      const p=position(u,tick);
      const h=Pine.types[u.kind]?.r??0;
      const d=Math.max(Math.abs(p.x-x),Math.abs(p.y-y-(u.order ? .35 : 0)));
      if (d<best && d<h+Math.max(.7,Math.min(1.4,6*W/r.width/16))) { selected=u;best=d; }
    }
    return selected;
  }
  function track(tick) {
    if (target) {
      // Frame both the caster and the impact, then follow the moving hero.
      const e=target;
      if (e.skill && tick>=e.tick-4 && tick<e.tick+13)
        return centerOn(e.x*.6+e.fromX*.4,e.y*.6+e.fromY*.4);
      const frame=frames[Math.floor(tick)], match=u=>u.id===e.id;
      const u=frame.units.find(match)||frame.creeps.find(match)||frame.buildings.find(match)||frame.mines.find(match);
      if (u) {
        const p=position(u,tick);
        return centerOn(p.x,p.y);
      }
      target=null;
    }
    const f=(tick-keys[0].tick)/span;
    const a=keys[Math.floor(f)], b=keys[Math.ceil(f)], t=f%1;
    const k=near(a,b,11,8)?t*t*(3-2*t):Number(t>=.5);
    centerOn(a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k);
  }
  function follow(tick,actor=null) {
    following=true;
    target=actor;
    zoom=W/(actor?304:352);
    track(tick);
  }
  function draw(tick) {
    if (!render) return;
    tick=Math.max(0,Math.min(end,tick));
    if (following) track(tick);
    render(tick);
    return frames[Math.floor(tick)];
  }
  project();
  return {draw,start,end,highlights,casts,limit,move,follow,pick,frames,
    get camera(){return {x:x*W/16,y:y*H/16,w:W/16/zoom,h:H/16/zoom};},
    icon(...args){render?.icon(...args);},
    get zoom(){return zoom;}, get following(){return following;}, get target(){return target;},
    destroy(){render=null; frames.length=0; canvas.width=1;}};
}
