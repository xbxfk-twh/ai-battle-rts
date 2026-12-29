'use strict';

(() => {
  window.setPineIcon?.();
  const $ = selector => document.querySelector(selector);
  const audio=typeof PineAudio==='undefined'?null:PineAudio.mount($('.pine-audio'),$('#seek'));
  if(document.body.hasAttribute('data-command')||new URLSearchParams(location.search).has('play'))
    PineCommand.mount(audio,start);
  else start();
  function start(custom){
  const teams = [...document.querySelectorAll('.team')];
  const names = new Map([['player','我方'],['guest','自选 AI'],['rush','疾风'],['forge','铁砧'],['flank','游隼'],
    ['kestrel','红隼'],['bastion','堡垒'],['starter','新兵'],['ember','赤矛'],['tide','潮汐']]);
  const kinds = {worker:'工人',guard:'近卫',bow:'弓手',giant:'重装兵',rider:'骑兵',
    kite:'风鸢',drake:'烬翼',whale:'云鲸',port:'空港',
    vanguard:'霆锋',sage:'星祈',base:'主城',barracks:'兵营',tower:'箭塔',camp:'矿站',farm:'农舍',wolf:'野狼',bear:'棕熊'};
  const spells={cleave:'裂地斩',storm:'雷陨',mend:'星雨',sanctuary:'星界'};
  const heroes={vanguard:{aura:'鼓舞 · 攻击 +2',basic:'cleave',ult:'storm'},
    sage:{aura:'守护 · 减伤 20%',basic:'mend',ult:'sanctuary'}};
  const teamClass = ['blue','red','neutral'];
  const clock = t => [Math.floor(t/600), Math.floor(t/10)%60].map(n => String(n).padStart(2,'0')).join(':');
  const seek=$('#seek'), play=$('#play'), alert=$('[role=alert]');
  const canvas=$('canvas'), info=$('#inspect'), marker=$('#marker'), events=$('#events');
  const radar=$('#radar'), windowRect=$('#radar polygon'), scales=[1,1.5,2,3,4,5,6,8,10,12,15,18,22,26];
  let log, rules, frames, draw, time, end, playing, last, shown, hover, pinned, reports, shots, casts, lastShot;
  let allFrames, directing=false, perspective=-1, director, titles;
  let orbit=0,pitch=0,turning,dirty=false,clean=false,flyby=null,stopFall;
  let W,H,z=1,ox=0,oy=0,drag,following,lastTap,codex;
  const findEntity=(s,id)=>id==null?null:
    s.units.find(u=>u.id===id) || s.buildings.find(u=>u.id===id) ||
    s.creeps.find(u=>u.id===id) || s.mines.find(u=>u.id===id) || s.beacons?.find(f=>f.id===id) || null;
  const returnToMap=()=>$('main').scrollIntoView({block:'start'});
  $('#guide').onclick=$('#side-guide').onclick=()=>{
    const guide=$('#codex');
    guide.focus({preventScroll:true});
    guide.scrollIntoView({block:'start'});
  };

  // Record transitions once. Seeking never reruns either AI or re-emits events.
  function report(s,prev,list,recent) {
    const old=new Map([...prev.units,...prev.creeps,...prev.buildings].map(u=>[u.id,u]));
    for(const [i,f] of (s.beacons||[]).entries()) {
      const was=prev.beacons[i];
      const text=f.owner!==was.owner?titles[f.owner]+'占领烽火台 '+(-f.id):
        f.contested&&!was.contested?'双方争夺烽火台 '+(-f.id):'';
      if(text)list.push({tick:s.tick,id:f.id,side:f.contested?2:f.owner,x:f.x,y:f.y,text});
    }
    for(const p of s.portals||[]) {
      if(s.tick!==p.tick&&s.tick!==p.end)continue;
      const arrived=p.outcome==='arrived';
      if(arrived&&s.lights&&!Pine.Sight.sees(s.lights,{x:p.toX,y:p.toY}))continue;
      const note=arrived?'回城落地'+(p.landed?' · '+p.landed.length+' 人':''):
        p.outcome==='broken'?'回城中断':'开始引导回城';
      list.push({tick:s.tick,side:p.side,id:p.id,x:arrived?p.toX:p.x,y:arrived?p.toY:p.y,
        text:titles[p.side]+' · '+note});
    }
    function add(u,verb,cooldown=0) {
      const key=u.side+(verb==='接敌'?'':u.kind)+verb;
      if (recent.has(key) && s.tick-recent.get(key)<cooldown) return;
      recent.set(key,s.tick);
      list.push({tick:s.tick,side:u.side,id:u.id,x:u.x,y:u.y,text:(titles[u.side]||'野外')+' · '+kinds[u.kind]+verb});
    }
    for (const b of s.buildings) {
      const was=old.get(b.id);
      if(b.remembered) {old.delete(b.id);continue;}
      if (b.contact&&(!was||was.remembered))add(b,'进入视野',90);
      else if (!was) add(b,'开工');
      else if (was.left && !b.left) add(b,'建成');
      else if (b.upgrade && !was.upgrade) add(b,'开始升级');
      else if (b.tier>was.tier) add(b,'升至 '+b.tier+' 级');
      else if (b.left && was.builders && !b.builders) add(b,'停工',40);
      else if (b.left && b.builders && was.builders===0 && was.left!==rules.types[b.kind].build) add(b,'复工',40);
      else if (was.hp>b.hp) add(b,'遭到攻击',100);
      old.delete(b.id);
    }
    for (const u of s.units) {
      const was=old.get(u.id);
      if(u.contact&&!was) add(u,'进入视野',100);
      else if (heroes[u.kind]) {
        if (!was) add(u,'出战 · '+u.level+' 级');
        else if (u.level>was.level) add(u,'升至 '+u.level+' 级');
      } else if (u.kind==='worker') {
        if (was?.cargo && !u.cargo) add(u,'首次交付黄金',Infinity);
        if (was?.hp>u.hp) add(u,'遭袭',80);
      } else if (!was) add(u,'首次出营',Infinity);
      else if (was.hp>u.hp) add(u,'接敌',200);
      old.delete(u.id);
    }
    for (const u of s.creeps || []) {
      if (old.get(u.id)?.hp>u.hp) add(u,'接敌',120);
      old.delete(u.id);
    }
    for (const u of old.values()) {
      if(s.lost?.includes(u.id)||u.remembered)continue;
      if (u.side===2) add(u,'被击败，赏金 '+rules.types[u.kind].bounty);
      else if (u.kind==='base' && s.teams[u.side].buildings)
        add(u,'被摧毁，剩余建筑 '+s.teams[u.side].buildings);
      else if (heroes[u.kind]) add(u,'阵亡');
      else if (u.kind==='worker') add(u,'阵亡',45);
      else if (!u.order) add(u,'被摧毁');
    }
    // Effects stay visible across several frames. Bookmark each cast once.
    for (const e of s.effects||[]) {
      const key=e.id+':'+e.skill;
      if (e.tick!==s.tick||recent.get(key)===e.tick) continue;
      recent.set(key,e.tick);
      const kind=e.skill==='cleave'||e.skill==='storm'?'vanguard':'sage';
      const cast={...e,tick:s.tick,kind,text:titles[e.side]+' · '+kinds[kind]+'释放「'+spells[e.skill]+'」'};
      list.push(cast);
    }
    s.mines.forEach((m,i)=>{
      if (!m.remembered && !m.gold && prev.mines[i].gold) list.push({tick:s.tick,id:m.id,x:m.x,y:m.y,text:'金矿 #'+m.id+' 已枯竭'});
    });
  }

  function watch(shot,at) {
    select(null);
    // Include the caster and the edge of the impact area in a 2:1 viewport.
    const r=Pine.spells?.[shot.skill]?.radius||0;
    const dx=(shot.fromX??shot.x)-shot.x, dy=(shot.fromY??shot.y)-shot.y;
    const width=Math.max(shot.span?shot.span*.574:14,Math.abs(dx)+2*r+4,1.56*Math.abs(dy)+3.17*r+4);
    const anchor=[shot.x+.5+dx/2,shot.y+.5+dy/2];
    if(shot.air){
      const view=draw.encounter(shot);
      orbit=view.orbit;pitch=view.pitch;
      flyby=lastShot=shot;
      scale(W/view.span,[view.x,view.z]);
    }else{
      if(lastShot?.air)orbit=pitch=0;
      scale(W/width,anchor);
    }
    if (Number($('#speed').value)>1) $('#speed').value='1';
    lastShot=shot;
    $('#cast').hidden=true;
    show(at??shot.tick-(shot.air?9:shot.skill?10:25));
    setPlaying(true);
  }
  function nextShot(list) {
    const i=list.indexOf(lastShot);
    if (i>=0 && time>=lastShot.tick-25 && time<lastShot.tick+12) watch(list[(i+1)%list.length]);
    else watch(list.find(h=>h.tick>time) || list[0]);
  }
  $('#clash').onclick=()=>nextShot(shots);
  $('#flight').onclick=()=>nextShot(director.flights);
  $('#spells').onclick=()=>nextShot(casts);

  function journal(open) {
    events.hidden=!open;
    $('#journal').setAttribute('aria-expanded',open);
    if (!open) return;
    setPlaying(false);
    const current=reports.findLast(r=>r.tick<=time);
    events.replaceChildren(...reports.map(r=>{
      const button=document.createElement('button');
      button.className=teamClass[r.side] || '';
      if (r.skill) button.classList.add('spell');
      button.innerHTML='<time></time><span></span>';
      button.firstChild.textContent=clock(r.tick);
      button.lastChild.textContent=r.text;
      if (r===current) button.setAttribute('aria-current','true');
      button.onclick=()=>{
        journal(false);
        if (r.skill) return watch(r);
        select(r.id);
        if (r.id) scale(Math.max(z,Math.ceil(W/20)),[r.x+.5,r.y+.5]);
        else scale(1);
        show(r.tick);
        $('#news').textContent=button.firstChild.textContent+'　'+r.text;
      };
      return button;
    }));
    events.scrollTop=events.querySelector('[aria-current]').offsetTop-events.clientHeight/2;
  }

  const position=u=>PineSignals.position(u,time);

  // All input paths use tile coordinates relative to the untransformed viewport.
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const viewport=$('.map'), follow=$('#follow'), overlay=$('#orders');
  const pointers=new Map();
  function fraction(x,y) {
    const r=viewport.getBoundingClientRect();
    return [(x-r.left)/r.width,(y-r.top)/r.height];
  }
  const world=uv=>draw.world(uv);
  const view=()=>({x:ox,y:oy,w:W/z,h:H/z,orbit,pitch,clean});
  const point=e=>world(fraction(e.clientX,e.clientY));
  function pan(x,y) {
    const margin=(following||lastShot?.air||directing&&time>=director?.finish?.start)&&z>1?Math.min(4,W/z*.36):0;
    ox=clamp(x,-margin,W-W/z+margin);
    oy=clamp(y,-margin,H-H/z+margin);
    draw.view(view());
    if(z>1)windowRect.setAttribute('points',[[0,0],[1,0],[1,1],[0,1]].map(p=>world(p).join(',')).join(' '));
    dirty=true;
  }
  new ResizeObserver(()=>{dirty=true}).observe(viewport);
  function rotate(dir) {
    flyby=null;
    if(z===1)scale(W/19);
    if(dir)orbit+=dir*Math.PI/6;
    else orbit=pitch=0;
    pan(ox,oy);
  }
  $('#orbit').onclick=e=>{
    const b=e.target.closest('[data-turn]');
    if(b)rotate(Number(b.dataset.turn));
  };
  canvas.oncontextmenu=e=>e.preventDefault();
  function overview(s) {
    if (z===1) return;
    const dots=['','','',''], marks=['',''];
    for (const u of s.units) {
      const p='M'+(u.x+.5)+' '+(u.y+.5);
      if (heroes[u.kind]) {
        const r=W*.022;
        marks[u.side]+=p+'m0 -'+r+'l'+r+' '+r+' -'+r+' '+r+' -'+r+' -'+r+'Z';
      } else if(rules.types[u.kind]?.air) {
        const r=W*.014;
        marks[u.side]+=p+'m0 -'+r+'l'+r+' '+r*1.7+' -'+r+' -'+r*.5+' -'+r+' '+r*.5+'Z';
      } else dots[u.side]+=p+'h.01';
    }
    radar.querySelectorAll('.heroes').forEach((p,i)=>p.setAttribute('d',marks[i]));
    for (const b of s.buildings) dots[b.side]+='M'+b.x+' '+(b.y+.5)+'h1';
    for (const u of s.creeps) dots[2]+='M'+(u.x+.5)+' '+(u.y+.5)+'h.01';
    for (const m of s.mines) if (m.gold) dots[3]+='M'+m.x+' '+(m.y+.5)+'h1';
    $('#radar-posts').setAttribute('d',(s.beacons||[]).map(f=>'M'+(f.x+.5)+' '+(f.y-1)+'l1.5 1.5 -1.5 1.5 -1.5 -1.5Z').join(''));
    radar.querySelectorAll('g path').forEach((p,i)=>p.setAttribute('d',dots[i]));
  }
  // Put a world point under a given cursor, pinch midpoint or screen centre.
  function scale(next,anchor=[ox+W/(2*z),oy+H/(2*z)],focus) {
    const max=W/6, wasFull=z===1;
    z=clamp(next,1,max);
    if(z===1)orbit=pitch=0;
    if(focus)pan(...draw.solve(anchor,focus,W/z,orbit,pitch));
    else pan(anchor[0]-W/(2*z),anchor[1]-H/(2*z));
    $('#orbit').hidden=z===1;
    radar.style.display=z===1?'none':'block';
    canvas.classList.toggle('zoomed',z>1);
    $('#minus').disabled=z===1;
    $('#plus').disabled=z===max;
    $('#fit').setAttribute('aria-pressed',z===1);
    $('#pan').setAttribute('aria-pressed',z>1 && !following && !directing);
    $('#magnification').textContent=Number(z.toFixed(1))+'×';
    if (wasFull && shown) overview(shown);
  }
  function select(id) {
    flyby=null;
    if(directing)setDirector(false);
    const changed=(id??null)!==(pinned??null);
    pinned=id;
    hover=null;
    if (following) markHero(null);
    following=false;
    follow.hidden=info.hidden=marker.hidden=true;
    overlay.style.display='none';
    $('#pan').setAttribute('aria-pressed',z>1);
    if (changed && shown) codex?.update(shown,findEntity(shown,id));
  }
  function zoom(dir) {
    lastTap=null;
    select(null);
    const next=dir>0 ? (scales.find(n=>n>z+.001)??W/6) : (scales.findLast(n=>n<z-.001)??1);
    scale(dir?next:1);
  }
  function aim(e) {
    const r=radar.getBoundingClientRect();
    select(null);
    pan(((e.clientX-r.left)/r.width-.5/z)*W,((e.clientY-r.top)/r.height-.5/z)*H);
  }
  radar.onpointerdown=e=>{
    if (!e.isPrimary || e.button!==0) return;
    radar.setPointerCapture(e.pointerId);
    aim(e);
  };
  radar.onpointermove=e=>{ if (radar.hasPointerCapture(e.pointerId)) aim(e); };
  $('#minus').onclick=()=>zoom(-1);
  $('#plus').onclick=()=>zoom(1);
  $('#fit').onclick=()=>zoom(0);
  $('#pan').onclick=()=>{
    select(null);
    if (z===1) scale(Math.max(2,W/21));
  };
  viewport.addEventListener('wheel',e=>{
    if (e.target.closest('#events') || !e.deltaY) return;
    // At full extent, scrolling down reaches the guide instead of trapping
    // the pointer in a map which cannot zoom out any further.
    if (!e.ctrlKey && z===1 && !stage.matches(':fullscreen,.expanded') &&
        (e.deltaY>0 || window.scrollY>0)) return;
    e.preventDefault();
    select(null);
    const delta=e.deltaY*(e.deltaMode===1?18:e.deltaMode===2?120:1);
    const focus=fraction(e.clientX,e.clientY);
    scale(z*Math.exp(-clamp(delta*(e.ctrlKey ? .012 : .004),-.55,.55)),world(focus),focus);
  },{passive:false});

  function at(s,uv,padding=0) {
    const pick=draw.pick(uv,padding);
    if(pick)return pick;
    const p=world(uv);
    // Prefer the closest footprint, then offer a small touch target around
    // tiny units when viewing an entire large map on a phone.
    let best=.58+padding, target;
    for (const u of [...s.units,...s.creeps,...s.mines,...s.buildings,...(s.beacons||[])]) {
      const [x,y]=position(u);
      const distance=Math.max(Math.abs(x-p[0]),Math.abs(y-p[1]))-(rules.types[u.kind]?.r||0);
      if (distance<best) { target=u; best=distance; }
    }
    return target;
  }
  const pct=(left,total)=>Math.floor(100*(1-left/total))+'%';
  function construction(b,s) {
    const progress=pct(b.left,rules.types[b.kind].build);
    if (b.builders==null) return '施工 '+progress;
    if (!b.builders) {
      const assigned=s.units.some(w=>w.order[0]==='build' && w.order[1]===b.id);
      return assigned?'等待施工 · '+progress:'停工 '+progress+' · 等待工人';
    }
    const {maxBuilders,assistRate}=rules.construction;
    const speed=1+(Math.min(maxBuilders,b.builders)-1)*assistRate;
    return b.builders+' 人施工 '+progress+' · '+Math.ceil(b.left/speed/Pine.HZ)+' 秒';
  }
  function skillStatus(u) {
    if(u.contact)return '敌军技能冷却不可见';
    const {basic,ult}=heroes[u.kind];
    const status=(name,cd)=>{
      const spec=rules.spells[name];
      if (u.level<spec.level) return spells[name]+' '+spec.level+'级解锁';
      const state=cd?(cd/Pine.HZ)+'s':u.mana<spec.mana?'缺蓝':'就绪';
      return spells[name]+(spec.mana?' '+spec.mana+'蓝':'')+' '+state;
    };
    return status(basic,u.skillCd)+' · '+status(ult,u.ultCd);
  }
  function describe(u,s) {
    if (u.id<0) return '驻军 4 秒占领 · 视野 18 格';
    if (u.remembered) return '上次情报 · 已离开视野';
    if (u.channelUntil) return '回城引导 · 剩余 '+((u.channelUntil-s.tick)/Pine.HZ).toFixed(1)+' 秒';
    if (u.contact&&u.side!==2) return u.level?heroes[u.kind].aura:'敌军 · 指令不可见';
    if (!u.kind) return u.gold?'可派工人采集':'矿脉已枯竭';
    if (u.side===2 && u.order[0]!=='attack')
      return u.order[0]==='return'?'返回矿区':'击败奖励 '+rules.types[u.kind].bounty+' 金';
    if (heroes[u.kind]) {
      const {aura}=heroes[u.kind], next=rules.levels[u.level];
      return aura+' · '+(next?'经验 '+u.xp+'/'+next:'满级');
    }
    if (u.upgrade) return '升级中 · 剩余 '+Math.ceil(u.upgrade/Pine.HZ)+' 秒';
    if (u.left) return construction(u,s);
    if (u.training) {
      const {kind,left}=u.training;
      return '训练'+kinds[kind]+' '+pct(left,rules.types[kind].train);
    }
    if (!u.order && s.openField) {
      const n=s.units.filter(w=>w.order[0]==='repair' && w.order[1]===u.id &&
        Pine.dist(w,u)<=rules.types[u.kind].r+1).length;
      if (n) return s.teams[u.side].gold<rules.construction.repairGold?'缺金 · 暂停修复':n+' 人修复中';
    }
    if (!u.order) return {base:'主城守备',barracks:'等待训练',port:'等待起飞',tower:'自动警戒',camp:'接收黄金',
      farm:'人口上限 +'+rules.types.farm?.supply}[u.kind];
    const [op,a,b]=u.order;
    if (op==='mine') return u.cargo?'运送 '+u.cargo+' 金':u.work?'采矿 '+Math.floor(100*u.work/rules.harvest)+'%':'前往金矿 #'+a;
    if (op==='place') return '前往建造'+kinds[a];
    if (op==='route' || op==='patrol') {
      const i=1+2*u.pathIndex;
      const dest=i<0?u.origin:{x:u.order[i],y:u.order[i+1]};
      return (op==='route'?'行进':'巡逻')+' · '+dest.x+', '+dest.y;
    }
    if (op==='move' || op==='march') return (op==='move'?'移动':'进军')+' · '+a+', '+b;
    if (op==='hold') return '原地待命';
    const target=findEntity(s,a);
    if (!target) return '任务结束';
    if (op==='repair') {
      if (Pine.dist(u,target)>rules.types[target.kind].r+1) return '前往修复'+kinds[target.kind];
      if (s.teams[u.side].gold<rules.construction.repairGold) return '缺金 · 暂停修复'+kinds[target.kind];
      return '修复'+kinds[target.kind]+' · '+target.hp+'/'+rules.types[target.kind].hp;
    }
    if (op==='build') {
      if (!target.left) return kinds[target.kind]+'已建成';
      if (Pine.dist(u,target)>rules.types[target.kind].r+1) return '前往'+kinds[target.kind]+'工地';
      return kinds[target.kind]+' · '+construction(target,s);
    }
    return '攻击'+kinds[target.kind]+' #'+a;
  }
  // Show only a selected unit's issued destinations, never a guessed future
  // path. Square ranges reflect the simulation's Chebyshev distance.
  function showOrders(s,u,x,y) {
    const [op,a,b,c]=u.order||[], spec=rules.types[u.kind], points=[];
    if (op==='move'||op==='march') points.push([a+.5,b+.5]);
    if (op==='place') points.push([b+.5,c+.5]);
    if (op==='route'||op==='patrol') {
      for(let i=u.pathIndex;i>=0&&1+2*i<u.order.length;i+=u.pathStep)
        points.push([u.order[1+2*i]+.5,u.order[2+2*i]+.5]);
      if (u.pathStep===-1) points.push([u.origin.x+.5,u.origin.y+.5]);
    }
    if (op==='attack'||op==='mine'||op==='repair'||op==='build') {
      const target=findEntity(s,a);
      if (target&&Pine.dist(u,target)>2) points.push(position(target));
    }
    if (u.rally) points.push([u.rally.x+.5,u.rally.y+.5]);
    const r=u.id<0?rules.vision.beacon.radius:u.left||u.remembered?0:spec?.range||0;
    overlay.style.display=r>1||points.length?'block':'none';
    const [reach,line,flags]=overlay.children;
    const project=([x,y])=>{
      const [a,b]=draw.project(x,y);return [a*W,b*H];
    };
    const x0=u.x-r,x1=u.x+r+1,y0=u.y-r,y1=u.y+r+1;
    const area=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(project);
    reach.setAttribute('d',r>1?'M'+area.join('L')+'Z':'');
    const projected=points.map(project);
    line.setAttribute('d',points.length?'M'+project([x,y])+'L'+projected.join('L'):'');
    const d=W*.0064;
    flags.setAttribute('d',projected.map(([a,b])=>'M'+a+' '+(b-d)+'l'+d+' '+d+' -'+d+' '+d+' -'+d+' -'+d+'Z').join(''));
  }
  function inspect(s,center=false) {
    const u=pinned ? findEntity(s,pinned) : hover && at(s,hover);
    info.hidden=marker.hidden=!u || time===end;
    if (info.hidden) {
      if (pinned) select(null);
      return;
    }
    follow.hidden=!(pinned && rules.types[u.kind]?.step);
    if (!follow.hidden) {
      if (follow.getAttribute('aria-pressed')!==String(following)) {
        follow.textContent=following?'停止跟随':'跟随单位';
        follow.setAttribute('aria-pressed',following);
      }
    }
    const [x,y]=position(u), r=(rules.types[u.kind]?.r || 0)+.6;
    const air=rules.types[u.kind]?.air;
    if(following&&center&&z>1)pan(...draw.follow(u,time,W/z,orbit,pitch));
    const [sx,sy]=air&&!center&&draw.anchor(u.id)||draw.project(x,y,air?2.34:0);
    if (sx<0 || sx>1 || sy<0 || sy>1) return select(null);
    if (pinned) showOrders(s,u,x,y);
    Object.assign(marker.style,{left:sx*100+'%',top:sy*100+'%',width:2*r*z/W*100+'%'});
    info.className=teamClass[u.side??u.owner] || '';
    if (pinned && !following && u.kind) info.classList.add('selected');
    const offset=Math.min(.11,(r+.4)*z/W);
    const tracking=following && heroes[u.kind];
    if (tracking) {
      info.classList.add('tracking');
      info.style.cssText='';
    } else {
      info.style.left=(sx+(sx<.5?offset:-offset))*100+'%';
      info.style.top=sy*100+'%';
      info.style.transform='translate('+(sx<.5?0:-100)+'%,'+(sy<.5?0:-100)+'%)';
    }
    if(u.id<0) {
      info.querySelector('strong').textContent='烽火台 '+(-u.id)+' · '+(titles[u.owner]||'中立');
      info.querySelector('b').textContent=postState(u);
      info.querySelector('span').textContent=describe(u,s);
      info.querySelector('small').textContent='脱战 5 秒后在附近恢复生命和法力';
      return;
    }
    info.querySelector('strong').textContent=(u.kind?['蓝方 · ','红方 · ','野外 · '][u.side]+kinds[u.kind]:'金矿')+
      (u.level?' '+u.level+' 级':u.tier?' '+u.tier+' 级':' #'+u.id);
    info.querySelector('b').textContent=u.kind&&u.hp==null?'位置已知':u.kind?'生命 '+u.hp+' / '+(u.maxHp??rules.types[u.kind].hp)+
      (u.shield?'　盾 '+u.shield:''):'剩余 '+u.gold+' 金';
    info.querySelector('span').textContent=describe(u,s)+(tracking && u.shield?' · 盾 '+u.shield:'');
    const ground=air?'飞行 · 不受地形加成或阻碍':u.order&&rules.vision&&({'#':'高地 · 视野 +3',T:'林地 · 远程减伤 2','~':'浅水 · 每步 +0.1 秒'})[s.terrain[u.y][u.x]];
    info.querySelector('small').textContent=tracking?skillStatus(u):ground||'';
  }
  follow.onclick=()=>{
    following=!following;
    markHero(following?pinned:null);
    if (following && z===1) scale(Math.max(2,W/14));
    $('#pan').setAttribute('aria-pressed',z>1 && !following && !directing);
    inspect(shown,true);
  };

  // Rebase the drag each time a second finger joins or leaves. A pinch never
  // turns into a tap when the last finger is released.
  function gesture() {
    const [a,b=a]=pointers.values();
    const focus=fraction((a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);
    return {focus,span:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))};
  }
  function beginDrag(moved) {
    const {focus,span}=gesture(), first=pointers.values().next().value;
    drag={x:first.clientX,y:first.clientY,anchor:world(focus),span,z,moved};
    if (moved) { lastTap=null; select(null); }
  }
  canvas.onpointerdown=e=>{
    if(e.button===2&&z>1){
      turning={id:e.pointerId,x:e.clientX,y:e.clientY,orbit,pitch};
      canvas.setPointerCapture(e.pointerId);hover=null;
      return;
    }
    if (turning||e.button!==0 || pointers.size>=2) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,e);
    beginDrag(pointers.size===2);
  };
  canvas.onpointermove=e=>{
    if(turning){
      flyby=null;
      orbit=turning.orbit-(e.clientX-turning.x)*.009;
      pitch=clamp(turning.pitch+(e.clientY-turning.y)*.005,-.241,.721);
      pan(ox,oy);return;
    }
    if (!pointers.has(e.pointerId)) {
      if (!drag && e.pointerType!=='touch') { hover=fraction(e.clientX,e.clientY); inspect(shown); }
      return;
    }
    pointers.set(e.pointerId,e);
    if (!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5) return;
    if (!drag.moved) { select(null); drag.moved=true; lastTap=null; }
    const {focus,span}=gesture();
    if (pointers.size===2) scale(drag.z*span/drag.span,drag.anchor,focus);
    else pan(...draw.solve(drag.anchor,focus,W/z,orbit,pitch));
  };
  canvas.onpointerleave=()=>{ hover=null; inspect(shown); };
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
    if(turning?.id===e.pointerId){turning=null;return}
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size) return beginDrag(true);
    if(!drag.moved&&clean&&e.type==='pointerup'){
      scenery(false);drag=null;return;
    }
    if (!drag.moved && e.type==='pointerup') {
      const p=point(e), pad=e.pointerType==='touch'?Math.min(2,7*W/z/viewport.clientWidth):0;
      const twice=lastTap && e.timeStamp-lastTap.time<350 &&
        Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<(pad?24:8);
      const u=(twice && findEntity(shown,lastTap.id)) || at(shown,fraction(e.clientX,e.clientY),pad);
      lastTap=twice?null:{x:e.clientX,y:e.clientY,id:u?.id,time:e.timeStamp};
      if (twice && u && rules.types[u.kind]?.step && time<end) track(u);
      else {
        if (twice) scale(!u && z>1?1:Math.max(z,W/11),u?position(u):p);
        select(!twice && pinned===u?.id?null:u?.id);
        inspect(shown);
      }
    }
    drag=null;
  };
  $('#journal').onclick=()=>{if(clean)scenery(false);journal(events.hidden)};

  function markHero(id) {
    for (const button of document.querySelectorAll('.hero'))
      button.setAttribute('aria-pressed',id!=null && button.dataset.id===String(id));
  }
  function track(u) {
    if (following && pinned===u.id) return select(null);
    select(u.id);
    following=true;
    markHero(pinned);
    scale(Math.max(z,W/11),position(u));
    inspect(shown,true);
  }
  function locate(id) {
    const u=findEntity(shown,id);
    if (!u) return select(null);
    returnToMap();
    select(u.id);
    scale(Math.max(z,W/16),position(u));
    inspect(shown,true);
  }
  function createRoster(team,side) {
    const roster=team.querySelector('.roster');
    roster.hidden=team.querySelector('.tier').hidden=false;
    for (const kind of Object.keys(heroes)) {
      const button=$('#hero').content.firstElementChild.cloneNode(true);
      button.dataset.kind=kind;
      button.querySelector('use').setAttribute('href','#s-'+kind);
      button.onclick=()=>{
        const u=shown.units.find(u=>u.side===side && u.kind===kind);
        if (u && time<end) track(u);
      };
      roster.append(button);
    }
  }
  function showRoster(team,side,s,own) {
    const hidden=perspective>=0&&side!==perspective;
    const t=s.teams[side], base=s.buildings.find(b=>b.side===side && b.kind==='base');
    const tier=team.querySelector('.tier');
    tier.textContent=hidden?(t.fallen?'主城已毁':base?.remembered?'视野之外':'当前可见') :!base?'主城已毁':base.upgrade?'升本 '+Math.ceil(base.upgrade/Pine.HZ)+'s':'主城 '+base.tier+' 级';
    for (const button of team.querySelectorAll('.hero')) {
      const {kind}=button.dataset, u=own.find(u=>u.kind===kind);
      const recruit=s.buildings.find(b=>b.side===side && b.training?.kind===kind);
      const level=u?.level??t.heroes?.[kind]?.level;
      const status=hidden?'未发现':recruit?'招募中':level?'已阵亡':'未招募';
      const label=kinds[kind]+(level?' '+level+'级':'');
      const hp=u?u.hp+'/'+u.maxHp:status;
      const mp=u?.maxMana?u.mana+'/'+u.maxMana:'';
      const ratio=u?u.hp/u.maxHp:0;
      button.classList.toggle('wounded',ratio>0 && ratio<=.5);
      button.classList.toggle('critical',ratio>0 && ratio<=.25);
      button.classList.toggle('leveled',!!u && u.level>1 && s.tick-u.levelTick<14);
      button.querySelector('.hero-mp').textContent=mp;
      button.querySelector('.mana i').style.width=(mp?100*u.mana/u.maxMana:0)+'%';
      button.disabled=!u || s.tick===end;
      button.setAttribute('aria-label',(side?'红方':'蓝方')+label+(u?' 生命 '+hp+(mp?' 法力 '+mp:''):status));
      button.dataset.id=u?.id??'';
      button.querySelector('.hero-title').textContent=label;
      button.querySelector('.hero-hp').textContent=hp;
      button.querySelector('.life i').style.width=100*ratio+'%';
      if (!u) {button.title=label+' · '+status; continue;}
      const xp=u.contact?'经验不可见':rules.levels[level]?'经验 '+u.xp+'/'+rules.levels[level]:'满级';
      button.title='点按跟随 '+label+'　生命 '+hp+(u.shield?'　护盾 '+u.shield:'')+(mp?'　法力 '+mp:'')+
        '\n'+heroes[kind].aura+'　'+xp+'\n'+skillStatus(u);
    }
  }

  function setPlaying(value,finish=false) {
    playing=value;
    audio?.play(value,finish);
    if (value) journal(false);
    last=performance.now();
    const action=playing?'暂停':time===end?'重播':'播放';
    play.setAttribute('aria-label',action);
    play.title=action+'（空格）';
    play.querySelector('use').setAttribute('href',playing?'#s-pause':'#s-play');
  }
  function show(t,continuous=false) {
    time=Math.max(0,Math.min(t,end));
    const s=frames[Math.floor(time)];
    if(clean&&time===end)scenery(false);
    // Cut back to live action after a flyby instead of lingering on empty terrain.
    // Panning, rotating or picking a unit hands the camera back to the viewer.
    if(flyby&&(time<flyby.tick-9||time>flyby.tick+18)){
      lastShot=null;
      orbit=pitch=0;
      setDirector(true);
    }else if (directing) direct();
    if(following&&pinned){
      const u=findEntity(s,pinned);
      if(u)pan(...draw.follow(u,time,W/z,orbit,pitch));
    }
    stopFall?.();stopFall=null;
    const closing=continuous&&time===end&&!!director.finish;
    draw(time+(time===end&&!closing?7:0),view());dirty=false;
    const result=$('#result'),hidden=time<end||closing;
    if(result.hidden!==hidden)result.hidden=hidden;
    if(closing)stopFall=PineWatch.settle(end,t=>draw(t,view()),()=>{$('#result').hidden=false});
    audio?.frame(frames,time,{...view(),project:draw.project},continuous,Number($('#speed').value));
    if (hover || pinned || !info.hidden) inspect(s);
    if (shown===s) return;
    shown=s;
    for (const [i,f] of (s.beacons||[]).entries()) {
      const b=$('#post-list').children[i];
      b.dataset.owner=f.owner;
      b.classList.toggle('contested',!!f.contested||f.progress>0);
      b.title='烽火台 '+(i+1)+' · '+(titles[f.owner]||'中立')+'　'+postState(f);
      b.setAttribute('aria-label',b.title);
    }
    overview(s);
    const pending=lastShot?.skill && time<lastShot.tick && time>=lastShot.tick-10;
    const cast=!pending && (s.effects?.find(e=>e.id===lastShot?.id && e.tick===lastShot.tick) ||
      s.effects?.findLast(e=>e.x+.5>=ox && e.x+.5<=ox+W/z && e.y+.5>=oy && e.y+.5<=oy+H/z));
    $('#cast').hidden=!cast || time===end;
    if (cast) {
      $('#cast').className=teamClass[cast.side];
      $('#cast').textContent=(cast.side?'红方':'蓝方')+' · '+spells[cast.skill];
    }
    seek.value=Math.floor(time);
    seek.style.setProperty('--played',time/end*100+'%');
    seek.setAttribute('aria-valuetext',clock(time));
    $('#time').textContent=clock(time);
    codex?.update(s,findEntity(s,pinned));
    const event=cast && casts.find(e=>e.id===cast.id && e.tick===cast.tick) || reports[s.news];
    $('#news').textContent=clock(event.tick)+'　'+event.text;
    teams.forEach((team,i) => {
      const a=s.teams[i];
      const hidden=perspective>=0&&i!==perspective;
      const modern=log.version>=4, cap=modern?a.cap:Pine.HP, used=modern?a.pop:a.hp;
      team.querySelector('.health span').textContent=hidden?'情报受限':modern?'人口 '+used+'/'+cap:used+' / '+cap;
      team.querySelector('.bar div').style.width=(cap?Math.min(100,100*used/cap):0)+'%';
      team.classList.toggle('full',modern && used>=cap);
      const own=s.units.filter(u=>u.side===i), workers=own.filter(u=>u.kind==='worker').length;
      if (log.version>=5) showRoster(team,i,s,own);
      const data=hidden?['–',workers,own.length-workers,s.buildings.filter(b=>b.side===i&&!b.remembered).length]:[a.gold,workers,own.length-workers,a.buildings??s.buildings.filter(b=>b.side===i && !b.left).length];
      team.querySelectorAll('.stats b').forEach((el,j)=>el.textContent=data[j]);
    });
    if (time===end || !playing) setPlaying(false,continuous && time===end);
  }
  function postState(f) {
    if(f.contested)return '双方交战 · 占领暂停';
    if(f.progress>0)return titles[f.taking]+'占领中 '+Math.floor(100*f.progress/rules.vision.beacon.ticks)+'%';
    if(f.progress==null)return '当前视野外';
    return f.owner<0?'等待驻军':'视野与补给生效';
  }
  function direct() {
    const q=director.camera(time);
    const take=time>=director.finish?.start&&draw.encounter(director.finish,{orbit,pitch});
    const x=take?take.x:q.x+.5,y=take?take.z:q.y+.5,span=take?take.span:q.span*.617;
    if(Math.abs(W/z-span)>.025)scale(W/span,[x,y]);
    else pan(x-W/(2*z),y-H/(2*z));
  }
  function setDirector(on) {
    if(on&&flyby)orbit=pitch=0;
    if(on)select(null);
    directing=on;
    $('#director').setAttribute('aria-pressed',on);
    $('#pan').setAttribute('aria-pressed',z>1&&!on&&!following);
    if(on)direct();
  }
  $('#director').onclick=()=>setDirector(!directing);
  function finish(){
    if(log.version<7||end<10*Pine.HZ)return;
    orbit=pitch=0;
    lastShot=flyby=null;
    setDirector(true);
    show(end-10*Pine.HZ);
    setPlaying(true);
  }
  $('#finish').onclick=finish;
  $('#review').onclick=()=>{
    if(time<end||log.version<7)return;
    PineReview.show({frames:allFrames,types:rules.types,names:titles,clock,
      jump(t){if(perspective>=0)lens(-1);setDirector(true);show(t);setPlaying(true);},
      async retry(){
        if(document.fullscreenElement)await document.exitFullscreen();
        stage.classList.remove('expanded');
        lab.open();
      }});
  };
  function lens(side) {
    perspective=side;
    pointers.clear();
    shown=drag=lastTap=lastShot=null;
    select(null);
    journal(false);
    $('#sight span').textContent=['全知','蓝方','红方'][side+1];
    $('#sight').dataset.side=side;
    frames=PineWatch.perspective(allFrames,side);
    director=PineWatch.direct(frames);
    shots=director.highlights;
    const recent=new Map();
    reports=[{tick:0,text:side>=0?titles[side]+'视野 · 对方人数仅含当前所见':
      log.version>=4?'摧毁全部建筑获胜，超时平局':'派工人采矿建造，摧毁对方主城获胜'}];
    for(const [i,s] of frames.entries()) {
      if(i)report(s,frames[i-1],reports,recent);
      s.news=reports.length-1;
    }
    frames.at(-1).news=reports.length;
    const final=allFrames.at(-1).teams;
    reports.push({tick:end,text:(log.version>=4?'剩余建筑 '+final.map(t=>t.buildings).join(' / '):'对局结束')+
      '　击杀 '+final.map(t=>t.kills).join(' / ')});
    casts=reports.filter(e=>e.skill);
    $('#spells').hidden=!casts.length;
    $('#clash').hidden=!shots.length;
    $('#flight').hidden=!director.flights.length;
    $('#chapters').replaceChildren(...shots.map(shot=>{
      const b=document.createElement('button');
      b.style.left=100*shot.tick/end+'%';
      b.title=clock(shot.tick)+' · '+(shot.battle?'主力交战':'战场特写');
      b.setAttribute('aria-label',b.title);
      b.onclick=()=>watch(shot);
      return b;
    }));
    if(draw)draw.source(frames);
    else draw=renderer(canvas,frames,rules);
    last=performance.now();
  }
  $('#sight').onclick=()=>{
    if(!allFrames[0].beacons)return;
    const auto=directing;
    lens(perspective===1?-1:perspective+1);
    if(auto)setDirector(true);
    show(time);
  };
  function load(record) {
    const nextRules=Pine.rulesFor(record.version===2?'small':record.size,record.version);
    const {frames:list,result}=PineWatch.record(record);
    const title=record.players.map(p=>names.get(p)||p);
    if(title[0]===title[1]) {
      title[0]='蓝方 · '+title[0];
      title[1]='红方 · '+title[1];
    }
    audio?.play(false);
    scenery(false);
    log=record;
    rules=nextRules;
    titles=title;
    allFrames=frames=list;
    end=result.tick;
    time=0;
    $('main').classList.toggle('season3',record.version>=5);
    $('#watch-tools').hidden=!frames[0].beacons;
    $('#post-list').replaceChildren(...(frames[0].beacons||[]).map((post,i)=>{
      const b=document.createElement('button');
      b.textContent=i+1;
      b.onclick=()=>{
        select(post.id);
        scale(W/26,[post.x+.5,post.y+.5]);
        inspect(shown);
      };
      return b;
    }));
    const terrain=frames[0].terrain;
    W=terrain[0].length;
    H=terrain.length;
    draw?.dispose();draw=null;
    overlay.setAttribute('viewBox',[0,0,W,H].join(' '));
    lens(-1);
    codex=window.PineCodex?.mount($('#codex'),{
      rules,version:record.version,select:locate,icon:draw.icon,returnToMap,gallery
    });
    $('#guide').hidden=$('#side-guide').hidden=!codex;
    $('main').classList.toggle('has-mana',log.version>=6);
    radar.setAttribute('viewBox','0 0 '+W+' '+H);
    radar.dataset.biome=rules.vision?record.size:'';
    [/[T#]+/g,/~+/g].forEach((pattern,i)=>{
      let d='';
      terrain.forEach((row,y)=>{
        for (const m of row.matchAll(pattern)) d+='M'+m.index+' '+(y+.5)+'h'+m[0].length;
      });
      radar.children[i].setAttribute('d',d);
    });
    scale(1);
    for (const b of $('#sizes').children) if (b.dataset.size)
      b.setAttribute('aria-pressed',log.version>=4 && b.dataset.size===frames[0].size);
    seek.max=end=result.tick;
    $('#duration').textContent=clock(end);
    $('#seed').textContent='#'+log.seed;
    $('#seed').title='录像 v'+log.version+' · '+W+'×'+H;
    document.title=title.join(' vs ')+' · #'+log.seed+' · 松谷前线';
    teams.forEach((team,i) => {
      team.replaceChildren($('#stats').content.cloneNode(true));
      team.querySelector('strong').textContent=title[i];
      team.querySelector('strong').title=log.players[i];
      team.querySelector('.health').title=log.version>=4?'已用人口（含训练中）/ 人口上限':'主城生命值';
      team.classList.toggle('modern',log.version>=4);
      if (log.version>=5) createRoster(team,i);
    });
    const why=result.reason==='elimination'?(result.winner<0?'双方建筑同时被摧毁':'摧毁敌方全部建筑'):
      result.reason==='timeout'?'时间到，双方均有建筑存留':
      result.reason==='base'?'主城被摧毁':'时间到，双方战力 '+result.score.join(' / ');
    $('#review').hidden=log.version<7;
    $('#finish').hidden=log.version<7||end<10*Pine.HZ;
    $('#result strong').textContent=result.winner<0?'平局':title[result.winner]+' 获胜';
    $('#result span').textContent=why+'　·　'+clock(end);
    alert.hidden=true;
    if(record.version>=7)setDirector(true);
    show(0);
    setPlaying(true);
  }

  function advance(now) {
    if (!playing&&dirty&&draw)show(time);
    if (playing) {
      show(time+Math.min(250,Math.max(0,now-last))*Pine.HZ*Number($('#speed').value)/1000,true);
      last=now;
    }
    requestAnimationFrame(advance);
  }
  function toggle() {
    if (time===end) { if(!directing)zoom(0); show(0); }
    setPlaying(!playing);
  }
  play.onclick=toggle;
  $('#speed').onchange=e=>e.target.blur();
  $('#back').onclick=()=>show(time-50);
  seek.oninput=()=>{ lastShot=null; show(Number(seek.value)); };
  const stage=$('#stage');
  function scenery(on){
    if(on&&time===end)return;
    clean=on;
    if(on)journal(false);
    stage.classList.toggle('scenery',clean);
    $('#clean').setAttribute('aria-pressed',clean);
    dirty=true;
  }
  $('#clean').onclick=()=>scenery(!clean);
  $('#full').onclick=async()=>{
    if (document.fullscreenElement) return document.exitFullscreen();
    // iPhone and embedded browsers can restrict fullscreen to video elements.
    if (document.fullscreenEnabled && !stage.classList.contains('expanded')) {
      try { await stage.requestFullscreen(); return; } catch {}
    }
    stage.classList.toggle('expanded');
  };
  let lastMatch,lab,copyTimer;
  function shareable(available) {
    const b=$('#copy-time');
    b.disabled=!available||!location.protocol.startsWith('http');
    b.title=b.disabled?'本地录像可用右上角的保存按钮导出':'复制此刻的回放链接，保留当前阵营视野';
    $('#copy-message').hidden=true;
  }
  $('#copy-time').onclick=async()=>{
    const url=new URL(location.href);
    url.hash=PineWatch.bookmark(lastMatch?PineLab.link(lastMatch):'',time,perspective,flyby);
    const label=clock(time);
    try{
      await navigator.clipboard.writeText(url.href);
      const note=$('#copy-message');
      note.textContent='已复制 '+label+' 回放链接';
      note.hidden=false;
      clearTimeout(copyTimer);
      copyTimer=setTimeout(()=>note.hidden=true,1800);
    }catch{
      window.prompt('复制 '+label+' 回放链接',url.href);
    }
  };
  function demo(seed,bots,size,params) {
    const main=$('main');
    if (main.inert) return;
    setPlaying(false);
    main.inert=true;
    main.setAttribute('aria-busy','true');
    // Allow one paint before the synchronous simulation of a large map.
    requestAnimationFrame(()=>setTimeout(()=>{
      try {
        const match=PineLab.config({seed,players:bots,size,params});
        load(Bots.demo(seed,bots,size,match.params));
        lastMatch=match;
        shareable(true);
        lab.reset();
        if(location.protocol.startsWith('http'))history.replaceState(null,'',PineLab.link(match));
        returnToMap();
      } catch {
        alert.textContent='对局生成失败，请重新选择参数。';
        alert.hidden=false;
      } finally { main.inert=false; main.removeAttribute('aria-busy'); }
    },0));
  }
  $('#duel').onclick=()=>{
    const target=document.querySelector('a.brand')?new URL('../play.html',location.href):new URL(location.href);
    target.hash='';target.search=new URLSearchParams({play:1,map:frames[0].size,seed:log.seed});
    if(Object.hasOwn(Bots.duellists,log.players[1]))target.searchParams.set('bot',log.players[1]);
    location.assign(target);
  };
  $('#sizes').onclick=e=>{
    const choice=e.target.closest('button[data-size]');
    if (!choice) return;
    const bots=log.players.every(p=>Bots.names.includes(p))?log.players:['ember','tide'];
    demo(log.seed,bots,choice.dataset.size,lastMatch?.params);
  };
  $('#new').onclick=()=>{
    const seed=crypto.getRandomValues(new Uint32Array(1))[0]%100000;
    const n=Bots.names.length, a=seed%n, b=(a+1+((seed>>5)%(n-1)))%n;
    demo(seed,[Bots.names[a],Bots.names[b]],frames[0].size);
  };
  document.addEventListener('keydown',e=>{
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey ||
        e.target.closest('#workshop,#debrief,#codex,.sound-panel,select,textarea,input:not([type=range])')) return;
    if (e.code==='Space' && e.target.matches('button:focus-visible')) return;
    if(e.key==='Escape'&&clean){scenery(false);return}
    if (e.key==='Escape') { journal(false); select(null); stage.classList.remove('expanded'); return; }
    if (e.code==='Space') toggle();
    else if (e.key==='+' || e.key==='=') zoom(1);
    else if (e.key==='-') zoom(-1);
    else if (e.key==='0') zoom(0);
    else if (e.key.toLowerCase()==='q') rotate(-1);
    else if (e.key.toLowerCase()==='e') rotate(1);
    else if (e.key.toLowerCase()==='c') setDirector(!directing);
    else if (e.key.toLowerCase()==='v' && rules.vision) $('#sight').click();
    else if (e.key.toLowerCase()==='x' && casts.length) nextShot(casts);
    else if (e.key.toLowerCase()==='z' && director.flights.length) nextShot(director.flights);
    else if (e.key.toLowerCase()==='i' && !e.repeat) scenery(!clean);
    else if (['w','a','s','d'].includes(e.key.toLowerCase())) {
      select(null);
      if (z===1) scale(2);
      const key=e.key.toLowerCase();
      pan(...draw.solve(world([.5+((key==='d')-(key==='a'))/8,.5+((key==='s')-(key==='w'))/8]),[.5,.5],W/z,orbit,pitch));
    }
    else if (e.key==='ArrowLeft') show(time-50);
    else if (e.key==='ArrowRight') show(time+50);
    else if (e.key==='f' || e.key==='F') $('#full').click();
    else return;
    e.preventDefault();
  });
  function gallery(config={}){
    const was=playing;
    setPlaying(false);
    PineGallery.open({rules,...config,onClose:()=>{
      if(was&&time<end)setPlaying(true);
    }});
  }
  $('#models').onclick=()=>{
    const u=findEntity(shown,pinned);
    gallery({kind:u?.id<0?'beacon':u?.kind,side:u?.side??u?.owner,tier:u?.tier});
  };
  function save(name,content,type) {
    const a=document.createElement('a');
    a.download=name;
    a.href=URL.createObjectURL(new Blob([content],{type}));
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  $('#save').onclick=()=>save('pinefront-'+frames[0].size+'-'+log.seed+'.json',JSON.stringify(log),'application/json');
  lab=PineLab.mount({names,save,
    current:()=>lastMatch||{seed:log.seed,size:frames[0].size,players:log.players},
    launch:q=>demo(q.seed,q.players,q.size,q.params),
    pause(){const was=playing;setPlaying(false);return was;},
    resume(){if(time<end)setPlaying(true);}
  });
  async function open(file) {
    if (!file) return;
    try {
      if (file.size>1024*1024) throw Error('Too large');
      const record=JSON.parse(await file.text());
      if (record?.version===1) {
        alert.textContent='这是第一版录像，请使用第一版回放器打开。';
        alert.hidden=false;
        return;
      }
      load(record);
      lastMatch=null;
      shareable(false);
      lab.reset();
      if(location.protocol.startsWith('http'))history.replaceState(null,'',location.pathname);
    } catch {
      alert.textContent='无法读取这份录像。请使用松谷前线导出的完整 JSON 文件。';
      alert.hidden=false;
    }
  }
  $('#open').onclick=()=>$('#file').click();
  $('#file').onchange=e=>{ open(e.target.files[0]); e.target.value=''; };
  document.ondragover=e=>e.preventDefault();
  document.ondrop=e=>{ e.preventDefault(); open(e.dataTransfer.files[0]); };
  const embedded=$('#recording');
  lastMatch=custom?null:PineLab.parse(location.hash);
  load(custom||(lastMatch?Bots.demo(lastMatch.seed,lastMatch.players,lastMatch.size,lastMatch.params):
    embedded?JSON.parse(embedded.textContent):Bots.demo(53,['ember','tide'],'medium')));
  shareable(!custom);
  const stamp=PineWatch.timestamp(location.hash);
  if(stamp&&stamp.tick<=end) {
    if(stamp.side>=0&&allFrames[0].beacons)lens(stamp.side);
    $('#speed').value='1';
    const flight=director.flights.find(f=>f.tick===stamp.air);
    if(flight)watch(flight,stamp.tick);
    else show(stamp.tick);
  }
  if(location.hash==='#flyby'&&director.flights.length)watch(PineWatch.lead(director.flights));
  if(location.hash==='#finish')finish();
  if(location.hash==='#lab')lab.open();
  if(/^#models(\/\w+)?$/.test(location.hash))gallery({kind:location.hash.split('/')[1]});
  if(location.hash==='#highlight'&&director.feature)show(Math.max(0,director.feature.tick-5*Pine.HZ));
  requestAnimationFrame(advance);
  }
})();
