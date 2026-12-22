'use strict';

// Replay once. All positions and camera cuts are functions of game time,
// including when the caller seeks backwards or skips frames.
function preview(canvas,log) {
  const {frames}=PineWatch.record(log);
  const {start,end,highlights,casts,camera}=PineWatch.direct(frames);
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
    for (const u of [...frame.units,...frame.creeps,...frame.buildings,...frame.mines,...(frame.beacons||[])]) {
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
      const u=frame.units.find(match)||frame.creeps.find(match)||frame.buildings.find(match)||frame.mines.find(match)||frame.beacons?.find(match);
      if (u) {
        const p=position(u,tick);
        return centerOn(p.x,p.y);
      }
      target=null;
    }
    const shot=camera(tick);
    zoom=W/(shot.span*16);
    centerOn(shot.x,shot.y);
  }
  function follow(tick,actor=null) {
    following=true;
    target=actor;
    zoom=W/(actor?352:448);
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
