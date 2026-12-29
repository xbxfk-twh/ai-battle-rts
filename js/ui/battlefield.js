'use strict';

// Mouse, touch, minimap and key panning all pass through the same world lens.
const PineField=(()=>{
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const within=uv=>uv.every(n=>n>=0&&n<=1);
  const corners=[[0,0],[1,0],[1,1],[0,1]];
  function uv(el,e) {
    const r=el.getBoundingClientRect();
    return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height];
  }
  function mount(root,battle,ui,signal) {
    const plane=root.querySelector('.pf-surface');
    let canvas=root.querySelector('.pf-world');
    const overlay=root.querySelector('.pf-ink'),g=overlay.getContext('2d');
    const radar=root.querySelector('.pf-map'),ctx=radar.getContext('2d');
    const {width:W,height:H,types}=battle.rules;
    const draw=renderer(canvas,battle.frames,battle.rules);
    plane.append(overlay);
    const home=battle.frames[0].buildings.find(b=>b.side===0);
    const view={x:0,y:0,w:22,h:11,orbit:0,pitch:.09,project:draw.project};
    const pointers=new Map(),keys=new Set();
    const on=(el,type,cb)=>el.addEventListener(type,cb,{signal,passive:false});
    let width,height,ratio,touch,drag,cursor,changed=true,flash,lastTime=-1,clock,ready=false;
    const unitPos=u=>PineSignals.position(u,clock||0);
    function pan(x,y) {
      view.x=clamp(x,Math.min(0,1-view.w*.35),W-view.w+Math.max(0,view.w*.35-1));
      view.y=clamp(y,Math.min(0,1-view.h*.35),H-view.h+Math.max(0,view.h*.35-1));
      draw.view(view);
      changed=true;
    }
    function center(x,y){
      pan(x-view.w/2,y-view.h/2);
    }
    function locateAir(u){
      pan(...draw.follow(u,clock||0,view.w,view.orbit,view.pitch,ratio));
    }
    function size(){
      const cx=view.x+view.w/2,cy=view.y+view.h/2;
      const prev=width;
      width=plane.clientWidth||1;height=plane.clientHeight||1;
      ratio=height/width;
      if(!ready)view.w=clamp(Math.min(width/50,17/ratio),13,28);
      else if(prev!==width)view.w=clamp(view.w*width/prev,10,Math.min(W,38/ratio));
      view.h=view.w*ratio;
      const dpr=Math.min(devicePixelRatio||1,2);
      overlay.width=Math.round(width*dpr);overlay.height=Math.round(height*dpr);
      g.setTransform(dpr,0,0,dpr,0,0);
      if(ready)center(cx,cy);
      else center(home.x+1.5,home.y-.6);
      ready=true;
    }
    function zoom(f,at=[.5,.5],anchor=draw.world(at)){
      view.w=clamp(view.w*f,Math.max(6,4/ratio),Math.max(12,Math.min(W,1.25*H/ratio)));
      view.h=view.w*ratio;
      pan(...draw.solve(anchor,at,view.w,view.orbit,view.pitch,ratio));
    }
    function rotate(dir) {
      view.orbit=dir?view.orbit+dir*Math.PI/6:0;
      pan(view.x,view.y);
    }
    function tile(pt){
      const [x,y]=draw.world(pt).map(Math.floor);
      return x>=0&&y>=0&&x<W&&y<H?{x,y}:null;
    }
    const pos=(x,y,h=0)=>{const [a,b]=draw.project(x,y,h);return [a*width,b*height]};
    function locate(u){
      const [x,y]=unitPos(u);
      return draw.anchor(u.id)||draw.project(x,y,u.kind==='rider'?.69:.39);
    }
    function marquee(a,b,e){
      const inside=u=>{
        const [x,y]=locate(u);
        return (x-a[0])*(x-b[0])<=0&&(y-a[1])*(y-b[1])<=0;
      };
      const all=ui.state().units.filter(u=>!u.side&&inside(u));
      const troops=all.filter(u=>u.kind!=='worker');
      ui.select(troops.length&&!e.altKey?troops:all,e.shiftKey);
    }
    function pointerDown(e){
      if(e.button>2||ui.blocked())return;
      e.preventDefault();
      plane.setPointerCapture(e.pointerId);
      const p=uv(plane,e);
      pointers.set(e.pointerId,p);
      touch=e.pointerType==='touch';
      if(pointers.size>1){drag=cursor=null;return}
      const panMode=touch?!ui.box():e.button!==0;
      drag={a:p,b:p,world:draw.world(p),pan:panMode,button:e.button,slid:false};
      cursor=p;
      ui.invalidate();
    }
    function pointerMove(e){
      const p=uv(plane,e);
      if(pointers.size>1&&pointers.has(e.pointerId)){
        const old=pointers.get(e.pointerId);
        const q=[...pointers.values()].find(v=>v!==old);
        const mid=v=>[(v[0]+q[0])/2,(v[1]+q[1])/2];
        const length=v=>Math.max(9,Math.hypot((v[0]-q[0])*width,(v[1]-q[1])*height));
        zoom(length(old)/length(p),mid(p),draw.world(mid(old)));
        pointers.set(e.pointerId,p);return;
      }
      if(pointers.has(e.pointerId))pointers.set(e.pointerId,p);
      if(drag){
        const d=drag;
        d.b=p;
        if(!d.slid&&Math.hypot((p[0]-d.a[0])*width,(p[1]-d.a[1])*height)>(touch?10:5))d.slid=true;
        if(d.pan&&d.slid)pan(...draw.solve(d.world,p,view.w,view.orbit,view.pitch,ratio));
      }
      cursor=p;
      ui.invalidate();
    }
    function pointerUp(e){
      pointers.delete(e.pointerId);
      const d=drag;
      drag=null;
      if(!d||e.type!=='pointerup'||ui.blocked())return;
      const p=uv(plane,e);
      if(d.slid){if(!d.pan)marquee(d.a,p,e)}
      else if(d.button!==1){
        const o=draw.pick(p,touch?.22:.04),q=tile(p);
        ui.click(o,q,d.button===2,e,touch);
      }
      if(touch)cursor=null;
      ui.invalidate();
    }
    function mapInput(e){
      if(ui.blocked()||e.type==='pointermove'&&!radar.hasPointerCapture(e.pointerId))return;
      e.preventDefault();
      const [u,v]=uv(radar,e).map(n=>clamp(n,0,.9999));
      const x=u*W,y=v*H;
      if(e.button===2||e.type==='pointerdown'&&ui.aim()){
        ui.click(null,{x:Math.floor(x),y:Math.floor(y)},true,e,e.pointerType==='touch');
      }else{
        if(e.type==='pointerdown')radar.setPointerCapture(e.pointerId);
        center(x,y);
      }
    }
    on(plane,'pointerdown',pointerDown);
    on(plane,'pointermove',pointerMove);
    on(plane,'pointerup',pointerUp);
    on(plane,'pointercancel',pointerUp);
    on(plane,'pointerleave',()=>{if(!drag){cursor=null;ui.invalidate()}});
    on(plane,'wheel',e=>{
      if(!ui.blocked()){e.preventDefault();zoom(Math.exp(clamp(e.deltaY,-180,180)*.0017),uv(plane,e))}
    });
    on(radar,'pointerdown',mapInput);on(radar,'pointermove',mapInput);
    on(root,'contextmenu',e=>e.preventDefault());
    on(window,'blur',()=>{keys.clear();pointers.clear();drag=cursor=null});
    on(window,'keyup',e=>keys.delete(e.key));
    on(window,'keydown',e=>{
      if(ui.blocked()||e.target.closest('input,select')||!e.key.startsWith('Arrow'))return;
      keys.add(e.key);e.preventDefault();
    });
    function monitor(){
      on(canvas,'webglcontextlost',e=>{if(e.target===canvas)ui.lost()});
      on(canvas,'webglcontextrestored',e=>{if(e.target===canvas){changed=true;ui.restored()}});
    }
    function recover(){
      const next=ui.reset();
      next.className=canvas.className;
      canvas.replaceWith(next);canvas=next;
      draw.rebind(next);plane.append(overlay);monitor();
      changed=true;ui.restored();
    }
    monitor();
    size();
    const observer=new ResizeObserver(size);observer.observe(plane);

    // Bake terrain once. Never source enemy markers from the referee's map.
    const terrain=document.createElement('canvas');
    terrain.width=W*4;terrain.height=H*4;
    const brush=terrain.getContext('2d');
    battle.frames[0].terrain.forEach((row,y)=>[...row].forEach((k,x)=>{
      brush.fillStyle=({'~':'#4787a0','#':'#96926c','*':'#345840',T:'#437545'})[k]||'#647c52';
      brush.fillRect(4*x,4*y,4,4);
    }));
    radar.width=W*6;radar.height=H*6;
    function map(s){
      ctx.setTransform(6,0,0,6,0,0);
      ctx.filter='none';
      ctx.drawImage(terrain,0,0,W,H);
      ctx.fillStyle='#08182bbd';ctx.fillRect(0,0,W,H);
      ctx.save();ctx.beginPath();
      for(const l of s.lights){ctx.moveTo(l.x+.5+l.r,l.y+.5);ctx.arc(l.x+.5,l.y+.5,l.r,0,Math.PI*2)}
      ctx.clip();ctx.drawImage(terrain,0,0,W,H);ctx.restore();
      const scale=Math.max(.85,W/90);
      function dot(u,c,r,round=false){
        const x=u.x+.5,y=u.y+.5;
        ctx.fillStyle=c;ctx.strokeStyle='#0d1a22';ctx.lineWidth=.38*scale;
        ctx.beginPath();
        if(types[u.kind]?.air){
          const d=scale*1.71;
          ctx.moveTo(x,y-d);ctx.lineTo(x+d,y+d*.74);ctx.lineTo(x,y+.3*d);ctx.lineTo(x-d,y+d*.74);ctx.closePath();
        }else if(round)ctx.arc(x,y,r*scale,0,Math.PI*2);
        else ctx.rect(x-r*scale,y-r*scale,r*2*scale,r*2*scale);
        ctx.stroke();ctx.fill();
      }
      for(const m of s.mines)if(m.gold)dot(m,m.remembered?'#b1975f':'#ffdc73',.82,true);
      for(const u of s.creeps)dot(u,'#e69646',.61,true);
      const side=(v)=>v===0?'#64d7ff':v===1?'#ff6659':'#fff7d5';
      for(const f of s.beacons)dot(f,side(f.owner),.98,true);
      for(const b of s.buildings)dot(b,b.remembered?'#ba786b':side(b.side),b.kind==='base'?1.71:1.03);
      for(const u of s.units)dot(u,side(u.side),u.level?1.36:u.kind==='worker'?.49:.79,true);
      ctx.beginPath();
      for(const p of corners)ctx.lineTo(...draw.world(p));
      ctx.closePath();ctx.strokeStyle='#fff8d7';ctx.lineWidth=scale*.58;ctx.stroke();
      if(flash){
        ctx.strokeStyle=flash.color;ctx.lineWidth=.8*scale;
        ctx.beginPath();ctx.arc(flash.x,flash.y,scale*3,0,Math.PI*2);ctx.stroke();
      }
    }
    function line(points,c,w=1.6,fill){
      g.lineWidth=w;g.strokeStyle=c;g.beginPath();
      for(const p of points)g.lineTo(...p);
      if(fill){g.closePath();g.fillStyle=fill;g.fill()}
      g.stroke();
    }
    function cell(p,r,c,fill){
      line(corners.map(([a,b])=>pos(p.x+.5+(a-.5)*(2*r+1),p.y+.5+(b-.5)*(2*r+1),.065)),c,1.7,fill);
    }
    function circle(x,y,r,c,fill){
      const pts=[];
      for(let j=0;j<=32;j++){
        const a=j*Math.PI/16;
        pts.push(pos(x+Math.sin(a)*r,y+Math.cos(a)*r,.108));
      }
      line(pts,'#08132199',3.5,fill);
      line(pts,c,1.85);
    }
    function ink(s,now){
      g.clearRect(0,0,width,height);
      const selection=ui.selected(),aim=ui.aim();
      const hovering=cursor&&within(cursor)&&!drag;
      const over=hovering?draw.pick(cursor,.044):null;
      const p=hovering?tile(cursor):null;
      const mark=(u,c)=>{
        const [x,y]=unitPos(u);
        if(types[u.kind]?.r!=null)circle(x,y,types[u.kind].r?1.92:.9,c);
        else circle(x,y,u.level?.99:types[u.kind]?.air?.808:.53,c);
      };
      if(over&&!aim&&!selection.includes(over))mark(over,over.side===1?'#ff9a75':'#f8dfa4');
      for(const u of selection){
        const [x,y]=unitPos(u),cmd=battle.orders.pending.get(u.id);
        const anchor=draw.anchor(u.id);
        if(anchor){
          const tip=[anchor[0]*width,anchor[1]*height];
          const foot=pos(x,y,.131);
          line([foot,tip],'#b7fae56b',1.1);
          const span=Math.min(26,width/view.w*.52);
          for(const s of [-1,1]){
            const ax=tip[0]+s*span;
            line([[ax+s*4,tip[1]-6],[ax,tip[1]],[ax+s*4,tip[1]+6]],'#c4ffde',2.1);
          }
        }
        const order=cmd?.slice(0,1).concat(cmd.slice(2))||u.order;
        let goal=u.rally;
        if(['place','build'].includes(order?.[0])&&order.length===4){
          goal={x:order[2],y:order[3]};
          cell(goal,types[order[1]].r,'#ffe4a6','#fad68333');
        }else if(['move','march','patrol','route'].includes(order?.[0]))goal={x:order[1],y:order[2]};
        if(!goal)continue;
        const c=order?.[0]==='march'?'#ffc28d':'#b3eed3';
        g.setLineDash([4,5]);
        line([anchor?[anchor[0]*width,anchor[1]*height]:pos(x,y,.3),pos(goal.x+.5,goal.y+.5,.15)],c,1.3);
        g.setLineDash([]);
        circle(goal.x+.5,goal.y+.5,.252,c);
      }
      if(aim){
        const spell=Pine.spells[aim],hero=selection.find(o=>spell&&o.kind===spell.hero);
        if(hero)cell(hero,spell.range,'#a1e2ff','#79d7ff10');
        if(p){
          const reason=ui.validate(aim,p);
          const tint=reason?'#ff816b':spell?'#9eecff':'#a6ffbe';
          if(types[aim]?.build)cell(p,types[aim].r,tint,tint+'51');
          else if(spell)cell(p,spell.radius,tint,tint+'31');
          else circle(p.x+.5,p.y+.5,.53,aim==='march'?'#ffd276':tint);
          if(reason){
            const [x,y]=pos(p.x+.5,p.y+.5,1.1);
            g.font='bold 13px system-ui';g.textAlign='center';
            const a=g.measureText(reason).width+16;
            const xx=clamp(x,a/2,width-a/2),yy=clamp(y,26,height);
            g.fillStyle='#10171edb';g.fillRect(xx-a/2,yy-24,a,24);
            g.fillStyle=tint;g.fillText(reason,xx,yy-7);
          }
        }
      }
      if(flash){
        const a=clamp((now-flash.at)/930,0,1);
        g.globalAlpha=1-a;
        circle(flash.x,flash.y,.42+1.1*a,flash.color);
        g.globalAlpha=1;
        if(a>=1)flash=null;
      }
      if(drag?.slid&&!drag.pan){
        const [x,y]=drag.a,[u,v]=drag.b;
        line([[x*width,y*height],[x*width,v*height],[u*width,v*height],[u*width,y*height]],'#aaffd2',1.45,'#65ffb328');
      }
    }
    function render(time,now,dt,dirty){
      const hor=keys.has('ArrowRight')-keys.has('ArrowLeft'),ver=keys.has('ArrowDown')-keys.has('ArrowUp');
      if((hor||ver)&&!ui.blocked()){
        const speed=dt*.729;
        const anchor=draw.world([.5+hor*speed,.5+ver*speed/ratio]);
        pan(...draw.solve(anchor,[.5,.5],view.w,view.orbit,view.pitch,ratio));
      }
      clock=time;
      if(draw.choose(ui.selected().map(u=>u.id))||changed||lastTime!==time){
        draw(time,view);lastTime=time;
        dirty=true;
      }
      if(!dirty&&!flash)return;
      map(ui.state());ink(ui.state(),now);
      changed=false;
    }
    function ping(p,warn=false){
      flash={at:performance.now(),x:p.x+.5,y:p.y+.5,color:warn?'#ff955e':'#ffec92'};
    }
    const dispose=()=>{observer.disconnect();draw.dispose()};
    return {render,dispose,recover,ping,view,zoom,rotate,center,locateAir,visible:u=>within(locate(u))};
  }
  return {mount};
})();
