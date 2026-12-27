'use strict';

// Embed the same orbit camera as the full replay. Scheduling the repaint also
// keeps a paused camera responsive without running a second animation loop.
function preview(canvas,log) {
  const {frames}=PineWatch.record(log);
  const {start,end,highlights,casts,camera}=PineWatch.direct(frames);
  const width=frames[0].terrain[0].length,height=frames[0].terrain.length;
  const rules=Pine.rulesFor(log.version===2?'small':log.size,log.version);
  const limit=width/6,center={x:.5,y:.5};
  let render=renderer(canvas,frames,rules),zoom=1,x=0,y=0,following=false,target=null;
  let current=start,refresh,orbit=0,pitch=0,turn;
  const view=()=>({x,y,w:width/zoom,h:height/zoom,orbit,pitch});
  function set(left,top) {
    x=Math.max(0,Math.min(width-width/zoom,left));
    y=Math.max(0,Math.min(height-height/zoom,top));
    render.view(view());
  }
  const queue=()=>{if(!refresh)refresh=requestAnimationFrame(()=>draw(current))};
  const observer=new ResizeObserver(queue);
  observer.observe(canvas);
  function move(factor,from=center,to=from) {
    const next=Math.max(1,Math.min(limit,zoom*factor));
    const point=render.world([from.x,from.y]);
    following=false;target=null;zoom=next;
    if(zoom===1)orbit=pitch=0;
    set(...render.solve(point,[to.x,to.y],width/zoom,orbit,pitch));
    queue();
  }
  function pick(tick,clientX,clientY) {
    const r=canvas.getBoundingClientRect();
    return render.pick([(clientX-r.left)/r.width,(clientY-r.top)/r.height],Math.min(1.1,6*width/r.width/zoom));
  }
  function centerOn(cx,cy) {
    set(cx-width/(2*zoom),cy-height/(2*zoom));
  }
  function track(tick) {
    if (target) {
      const e=target;
      if (e.skill && tick>=e.tick-4 && tick<e.tick+13)
        return centerOn(e.x*.6+e.fromX*.4+.5,e.y*.6+e.fromY*.4+.5);
      const frame=frames[Math.floor(tick)],match=u=>u.id===e.id;
      const u=frame.units.find(match)||frame.creeps.find(match)||frame.buildings.find(match)||frame.mines.find(match)||frame.beacons?.find(match);
      if (u) return centerOn(...PineSignals.position(u,tick));
      target=null;
    }
    const shot=camera(tick);
    zoom=width/(shot.span*.617);
    centerOn(shot.x+.5,shot.y+.5);
  }
  function follow(tick,actor=null) {
    current=tick;following=true;target=actor;
    zoom=width/(actor?.skill?16:12.5);
    track(tick);queue();
  }
  function draw(tick) {
    cancelAnimationFrame(refresh);refresh=0;
    if (!render) return;
    current=Math.max(0,Math.min(end,tick));
    if (following) track(current);
    return render(current,view());
  }
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    if(e.button!==2||zoom===1)return;
    turn={x:e.clientX,y:e.clientY,orbit,pitch};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(!turn)return;
    orbit=turn.orbit-(e.clientX-turn.x)*.009;
    pitch=Math.max(-.241,Math.min(.721,turn.pitch+(e.clientY-turn.y)*.005));
    queue();
  };
  canvas.onlostpointercapture=()=>{turn=null};
  return {draw,start,end,highlights,casts,limit,move,follow,pick,frames,rules,
    get camera(){return view()},icon(...args){render?.icon(...args)},
    get zoom(){return zoom},get following(){return following},get target(){return target},
    destroy(){
      observer.disconnect();cancelAnimationFrame(refresh);
      canvas.onpointerdown=canvas.onpointermove=canvas.oncontextmenu=canvas.onlostpointercapture=null;
      render?.dispose();render=null;frames.length=0;
    }};
}
