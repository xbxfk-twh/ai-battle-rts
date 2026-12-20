'use strict';

(() => {
  window.setPineIcon?.();
  const $ = selector => document.querySelector(selector);
  const teams = [...document.querySelectorAll('.team')];
  const names = new Map([['rush','疾风'],['forge','铁砧'],['flank','游隼'],
    ['kestrel','红隼'],['bastion','堡垒'],['starter','新兵']]);
  const kinds = {worker:'工人',guard:'近卫',bow:'弓手',giant:'重装兵',rider:'骑兵',
    base:'主城',barracks:'兵营',tower:'箭塔',camp:'矿站'};
  const teamClass = ['blue','red'];
  const clock = t => [Math.floor(t/600), Math.floor(t/10)%60].map(n => String(n).padStart(2,'0')).join(':');
  const seek=$('#seek'), play=$('#play'), alert=$('[role=alert]');
  const canvas=$('canvas'), info=$('#inspect'), marker=$('#marker'), events=$('#events');
  const radar=$('#radar'), windowRect=$('#radar rect'), scales=[1,1.5,2,3,4,5,6,8];
  let log, frames, draw, time, end, playing, last, shown, hover, pinned, reports, shots;
  let W,H,z=1,ox=0,oy=0,drag;

  // Record transitions once. Seeking never reruns either AI or re-emits events.
  function report(s,prev,titles,list,recent,hits,impacts) {
    const old=new Map([...prev.units,...prev.buildings].map(u=>[u.id,u]));
    for (const [from,to] of hits) {
      const a=old.get(from), b=old.get(to);
      if (a && b) impacts.push({tick:s.tick,x:b.x,y:b.y,kind:a.kind});
    }
    function add(u,verb,cooldown=0) {
      const key=u.side+(verb==='接敌'?'':u.kind)+verb;
      if (recent.has(key) && s.tick-recent.get(key)<cooldown) return;
      recent.set(key,s.tick);
      list.push({tick:s.tick,side:u.side,id:u.id,x:u.x,y:u.y,text:titles[u.side]+' · '+kinds[u.kind]+verb});
    }
    for (const b of s.buildings) {
      const was=old.get(b.id);
      if (!was) add(b,'开工');
      else if (was.left && !b.left) add(b,'建成');
      else if (was.hp>b.hp) add(b,'遭到攻击',100);
      old.delete(b.id);
    }
    for (const u of s.units) {
      const was=old.get(u.id);
      if (u.kind==='worker') {
        if (was?.cargo && !u.cargo) add(u,'首次交付黄金',Infinity);
        if (was?.hp>u.hp) add(u,'遭袭',80);
      } else if (!was) add(u,'首次出营',Infinity);
      else if (was.hp>u.hp) add(u,'接敌',200);
      old.delete(u.id);
    }
    for (const u of old.values()) {
      if (u.kind==='worker') add(u,'阵亡',45);
      else if (!u.order) add(u,'被摧毁');
    }
    s.mines.forEach((m,i)=>{
      if (!m.gold && prev.mines[i].gold) list.push({tick:s.tick,id:m.id,x:m.x,y:m.y,text:'金矿 #'+m.id+' 已枯竭'});
    });
  }

  // Find concentrations of hits over four seconds, favouring mixed armies.
  function highlights(hits) {
    let left=0;
    for (const hit of hits) {
      while (hits[left].tick<hit.tick-20) left++;
      const kinds=new Set();
      let count=0;
      for (let j=left;j<hits.length && hits[j].tick<=hit.tick+20;j++) {
        const h=hits[j];
        if (Math.abs(h.x-hit.x)>5 || Math.abs(h.y-hit.y)>3) continue;
        count++;
        if (Pine.types[h.kind].step) kinds.add(h.kind);
      }
      hit.score=Math.min(22,count)+kinds.size*7;
    }
    hits.sort((a,b)=>b.score-a.score);
    const best=[];
    for (const h of hits) {
      if (h.score<hits[0].score*.8 || best.length>=8) break;
      if (best.every(s=>Math.abs(s.tick-h.tick)>120)) best.push(h);
    }
    return best.sort((a,b)=>a.tick-b.tick);
  }
  $('#clash').onclick=()=>{
    const shot=shots.find(h=>h.tick>time+20) || shots[0];
    pinned=hover=null;
    scale(W/16);
    pan(shot.x+.5-W/(2*z),shot.y+.5-H/(2*z));
    if (Number($('#speed').value)>1) $('#speed').value='1';
    show(shot.tick-20);
    setPlaying(true);
  };

  function journal(open) {
    events.hidden=!open;
    $('#journal').setAttribute('aria-expanded',open);
    if (!open) return;
    setPlaying(false);
    const current=reports.findLast(r=>r.tick<=time);
    events.replaceChildren(...reports.map(r=>{
      const button=document.createElement('button');
      button.className=teamClass[r.side] || '';
      button.innerHTML='<time></time><span></span>';
      button.firstChild.textContent=clock(r.tick);
      button.lastChild.textContent=r.text;
      if (r===current) button.setAttribute('aria-current','true');
      button.onclick=()=>{
        journal(false);
        pinned=r.id;
        hover=null;
        if (r.id) {
          scale(Math.max(z,Math.ceil(W/48)));
          pan(r.x+.5-W/(2*z),r.y+.5-H/(2*z));
        } else scale(1);
        show(r.tick);
        $('#news').textContent=button.firstChild.textContent+'　'+r.text;
      };
      return button;
    }));
    events.scrollTop=events.querySelector('[aria-current]').offsetTop-events.clientHeight/2;
  }

  function position(u) {
    const t=u.walk ? (u.walk-time%1)/u.span : 0;
    return [u.x+.5+(t?(u.fromX-u.x)*t:0),u.y+.5+(t?(u.fromY-u.y)*t:0)];
  }
  function point(e) {
    const rect=canvas.getBoundingClientRect();
    return [(e.clientX-rect.left)*W/rect.width,(e.clientY-rect.top)*H/rect.height];
  }
  // Offsets are in world tiles. Zooming keeps the tile under the cursor fixed.
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  function pan(x,y) {
    ox=clamp(x,0,W-W/z);
    oy=clamp(y,0,H-H/z);
    canvas.style.transform='translate('+(-100*ox*z/W)+'%,'+(-100*oy*z/H)+'%) scale('+z+')';
    windowRect.setAttribute('x',ox);
    windowRect.setAttribute('y',oy);
  }
  function overview(s) {
    if (z===1) return;
    const dots=['',''];
    for (const u of s.units) dots[u.side]+='M'+(u.x+.5)+' '+(u.y+.5)+'h.01';
    for (const b of s.buildings) dots[b.side]+='M'+b.x+' '+(b.y+.5)+'h1';
    radar.querySelectorAll('g path').forEach((p,i)=>p.setAttribute('d',dots[i]));
  }
  function scale(next,anchor) {
    const max=scales.filter(n=>n<=W/12).at(-1);
    const [x,y]=anchor || [ox+W/(2*z),oy+H/(2*z)];
    const old=z;
    z=clamp(next,1,max);
    pan(x-(x-ox)*old/z,y-(y-oy)*old/z);
    windowRect.setAttribute('width',W/z);
    windowRect.setAttribute('height',H/z);
    radar.style.display=z===1?'none':'block';
    canvas.classList.toggle('zoomed',z>1);
    $('#minus').disabled=$('#fit').disabled=z===1;
    $('#plus').disabled=z===max;
    $('#fit').title='当前倍率 '+z+'×，回到全图（0）';
    if (shown) overview(shown);
  }
  function zoom(dir,e) {
    if (e || !dir) pinned=null;
    hover=null;
    const i=clamp(scales.indexOf(z)+dir,0,scales.length-1);
    scale(dir?scales[i]:1,e && point(e));
    inspect(shown,true);
  }
  function aim(e) {
    const r=radar.getBoundingClientRect();
    pinned=hover=null;
    pan(((e.clientX-r.left)/r.width-.5/z)*W,((e.clientY-r.top)/r.height-.5/z)*H);
    inspect(shown);
  }
  radar.onpointerdown=e=>{ radar.setPointerCapture(e.pointerId); aim(e); };
  radar.onpointermove=e=>{ if (radar.hasPointerCapture(e.pointerId)) aim(e); };
  $('#minus').onclick=()=>zoom(-1);
  $('#plus').onclick=()=>zoom(1);
  $('#fit').onclick=()=>zoom(0);
  canvas.onwheel=e=>{ e.preventDefault(); if (e.deltaY) zoom(-Math.sign(e.deltaY),e); };
  function at(s,p) {
    return [...s.units,...s.mines,...s.buildings].find(u=>{
      const [x,y]=position(u), r=(Pine.types[u.kind]?.r || 0)+.58;
      return Math.abs(x-p[0])<=r && Math.abs(y-p[1])<=r;
    });
  }
  function describe(u,s) {
    const pct=(left,total)=>Math.floor(100*(1-left/total))+'%';
    if (!u.kind) return u.gold?'可派工人采集':'矿脉已枯竭';
    if (u.left) return '建造中 '+pct(u.left,Pine.types[u.kind].build);
    if (u.training) {
      const {kind,left}=u.training;
      return '训练'+kinds[kind]+' '+pct(left,Pine.types[kind].train);
    }
    if (!u.order) return {base:'主城守备',barracks:'等待训练',tower:'自动警戒',camp:'接收黄金'}[u.kind];
    const [op,a,b]=u.order;
    if (op==='mine') return u.cargo?'运送 '+u.cargo+' 金':u.work?'采矿 '+Math.floor(100*u.work/Pine.rules.harvest)+'%':'前往金矿 #'+a;
    if (op==='place') return '前往建造'+kinds[a];
    if (op==='move' || op==='march') return (op==='move'?'移动':'进军')+' · '+a+', '+b;
    if (op==='hold') return '原地待命';
    const target=s.buildings.find(b=>b.id===a) || s.units.find(v=>v.id===a);
    if (!target) return '任务结束';
    if (op==='build') return '建造'+kinds[target.kind]+' '+pct(target.left,Pine.types[target.kind].build);
    return '攻击'+kinds[target.kind]+' #'+a;
  }
  function inspect(s,center=false) {
    const u=pinned ? [...s.units,...s.mines,...s.buildings].find(u=>u.id===pinned) : hover && at(s,hover);
    info.hidden=marker.hidden=!u || time===end;
    if (info.hidden) return;
    const [x,y]=position(u), r=(Pine.types[u.kind]?.r || 0)+.6;
    if (pinned && z>1) {
      const a=center ? .5 : .4, b=1-a;
      const nx=clamp(ox,x-b*W/z,x-a*W/z), ny=clamp(oy,y-b*H/z,y-a*H/z);
      if (nx!==ox || ny!==oy) pan(nx,ny);
    }
    const sx=(x-ox)*z/W, sy=(y-oy)*z/H;
    Object.assign(marker.style,{left:sx*100+'%',top:sy*100+'%',width:2*r*z/W*100+'%'});
    info.className=teamClass[u.side] || '';
    const offset=Math.min(.11,(r+.4)*z/W);
    info.style.left=(sx+(sx<.5?offset:-offset))*100+'%';
    info.style.top=sy*100+'%';
    info.style.transform='translate('+(sx<.5?0:-100)+'%,'+(sy<.5?0:-100)+'%)';
    info.querySelector('strong').textContent=(u.kind?(u.side?'红方 · ':'蓝方 · ')+kinds[u.kind]:'金矿')+' #'+u.id;
    info.querySelector('b').textContent=u.kind?'生命 '+u.hp+' / '+Pine.types[u.kind].hp:'剩余 '+u.gold+' 金';
    info.querySelector('span').textContent=describe(u,s);
  }
  canvas.onpointerdown=e=>{
    if (!e.isPrimary || e.button!==0) return;
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,ox,oy,rect:canvas.getBoundingClientRect()};
  };
  canvas.onpointermove=e=>{
    if (!e.isPrimary) return;
    if (drag) {
      const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
      if (!drag.moved && Math.hypot(dx,dy)<4) return;
      drag.moved=true;
      hover=pinned=null;
      pan(drag.ox-dx*W/drag.rect.width,drag.oy-dy*H/drag.rect.height);
    } else if (e.pointerType!=='touch') hover=point(e);
    inspect(shown);
  };
  canvas.onpointerleave=()=>{ hover=null; inspect(shown); };
  canvas.onlostpointercapture=()=>{ drag=null; };
  canvas.onpointerup=e=>{
    if (!e.isPrimary || !drag || drag.moved) return;
    const id=at(shown,point(e))?.id;
    pinned=pinned===id?null:id;
    hover=null;
    inspect(shown,true);
  };
  $('#journal').onclick=()=>journal(events.hidden);

  function setPlaying(value) {
    playing=value;
    if (value) journal(false);
    last=performance.now();
    const action=playing?'暂停':time===end?'重播':'播放';
    play.setAttribute('aria-label',action);
    play.title=action+'（空格）';
    play.querySelector('use').setAttribute('href',playing?'#s-pause':'#s-play');
  }
  function show(t) {
    time=Math.max(0,Math.min(t,end));
    const s=frames[Math.floor(time)];
    draw(time);
    if (hover || pinned || !info.hidden) inspect(s);
    if (shown===s) return;
    shown=s;
    overview(s);
    seek.value=Math.floor(time);
    seek.style.setProperty('--played',time/end*100+'%');
    seek.setAttribute('aria-valuetext',clock(time));
    $('#time').textContent=clock(time);
    const event=reports[s.news];
    $('#news').textContent=clock(event.tick)+'　'+event.text;
    teams.forEach((team,i) => {
      const a=s.teams[i];
      team.querySelector('.health span').textContent=a.hp+' / '+Pine.HP;
      team.querySelector('.bar div').style.width=(100*a.hp/Pine.HP)+'%';
      const own=s.units.filter(u=>u.side===i), workers=own.filter(u=>u.kind==='worker').length;
      const data=[a.gold,workers,own.length-workers,s.buildings.filter(b=>b.side===i && !b.left).length];
      team.querySelectorAll('.stats b').forEach((el,j)=>el.textContent=data[j]);
    });
    $('#result').hidden=time<end;
    if (time===end || !playing) setPlaying(false);
  }
  function load(record) {
    const list=[], impacts=[];
    const feed=[{tick:0,text:'派工人采矿建造，摧毁对方主城获胜'}], recent=new Map();
    const title=record?.players?.map(p => names.get(p) || p);
    if (title?.[0]===title?.[1] && title?.length===2) {
      title[0]='蓝方 · '+title[0];
      title[1]='红方 · '+title[1];
    }
    const copy=u=>({...u});
    const result=Pine.replay(record,(s,hits) => {
      const prev=list.at(-1);
      if (prev) report(s,prev,title,feed,recent,hits,impacts);
      list.push({tick:s.tick,seed:s.seed,size:s.size,terrain:s.terrain,hits,news:feed.length-1,
        teams:s.teams.map(copy),units:s.units.map(copy),
        mines:s.mines.map((m,i)=>prev?.mines[i].gold===m.gold ? prev.mines[i] : copy(m)),
        buildings:s.buildings.map(b=>({...b,training:b.training && copy(b.training)}))});
    }).result;
    frames=list;
    shots=highlights(impacts);
    $('#clash').hidden=!shots.length;
    reports=feed;
    hover=pinned=shown=drag=null;
    log=record;
    const terrain=frames[0].terrain;
    W=terrain[0].length;
    H=terrain.length;
    canvas.width=W*16;
    canvas.height=H*16;
    draw=renderer(canvas,frames);
    radar.setAttribute('viewBox','0 0 '+W+' '+H);
    [/[T#]+/g,/~+/g].forEach((pattern,i)=>{
      let d='';
      terrain.forEach((row,y)=>{
        for (const m of row.matchAll(pattern)) d+='M'+m.index+' '+(y+.5)+'h'+m[0].length;
      });
      radar.children[i].setAttribute('d',d);
    });
    scale(1);
    for (const b of $('#sizes').children) if (b.dataset.size)
      b.setAttribute('aria-pressed',b.dataset.size===frames[0].size);
    seek.max=end=result.tick;
    $('#duration').textContent=clock(end);
    $('#seed').textContent='#'+log.seed;
    document.title=title.join(' vs ')+' · #'+log.seed+' · 松谷前线';
    teams.forEach((team,i) => {
      team.replaceChildren($('#stats').content.cloneNode(true));
      team.querySelector('strong').textContent=title[i];
      team.querySelector('strong').title=log.players[i];
      team.querySelector('.health').title='主城生命值';
    });
    const why=result.reason==='base'?'主城被摧毁':'时间到，双方战力 '+result.score.join(' / ');
    list.at(-1).news=feed.length;
    feed.push({tick:end,text:'对局结束　双方击败敌军数 '+list.at(-1).teams.map(t=>t.kills).join(' / ')});
    $('#result strong').textContent=result.winner<0?'平局':title[result.winner]+' 获胜';
    $('#result span').textContent=why+'　·　'+clock(end);
    alert.hidden=true;
    show(0);
    setPlaying(true);
  }

  function advance(now) {
    if (playing) {
      show(time+Math.min(250,Math.max(0,now-last))*Pine.HZ*Number($('#speed').value)/1000);
      last=now;
    }
    requestAnimationFrame(advance);
  }
  function toggle() {
    if (time===end) show(0);
    setPlaying(!playing);
  }
  play.onclick=toggle;
  $('#speed').onchange=e=>e.target.blur();
  $('#back').onclick=()=>show(time-50);
  seek.oninput=()=>show(Number(seek.value));
  $('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():$('#stage').requestFullscreen();
  function demo(seed,bots,size) {
    const main=$('main');
    if (main.inert) return;
    setPlaying(false);
    main.inert=true;
    main.setAttribute('aria-busy','true');
    // Allow one paint before the synchronous simulation of a large map.
    requestAnimationFrame(()=>setTimeout(()=>{
      try { load(Bots.demo(seed,bots,size)); }
      finally { main.inert=false; main.removeAttribute('aria-busy'); }
    },0));
  }
  $('#sizes').onclick=e=>{
    const choice=e.target.closest('button');
    if (!choice) return;
    const bots=log.players.every(p=>Bots.names.includes(p))?log.players:['rush','forge'];
    demo(log.seed,bots,choice.dataset.size);
  };
  $('#new').onclick=()=>{
    const seed=crypto.getRandomValues(new Uint32Array(1))[0]%100000;
    const a=seed%3, b=(a+1+((seed>>5)%2))%3;
    demo(seed,[Bots.names[a],Bots.names[b]],frames[0].size);
  };
  document.addEventListener('keydown',e=>{
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.tagName==='SELECT') return;
    if (e.code==='Space' && e.target.matches('button:focus-visible')) return;
    if (e.key==='Escape') { journal(false); pinned=hover=null; inspect(shown); return; }
    if (e.code==='Space') toggle();
    else if (e.key==='+' || e.key==='=') zoom(1);
    else if (e.key==='-') zoom(-1);
    else if (e.key==='0') zoom(0);
    else if (e.key==='ArrowLeft') show(time-50);
    else if (e.key==='ArrowRight') show(time+50);
    else if (e.key==='f' || e.key==='F') $('#full').click();
    else return;
    e.preventDefault();
  });
  $('#save').onclick=()=>{
    const a=document.createElement('a');
    a.download='pinefront-'+frames[0].size+'-'+log.seed+'.json';
    a.href=URL.createObjectURL(new Blob([JSON.stringify(log)],{type:'application/json'}));
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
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
  load(embedded?JSON.parse(embedded.textContent):Bots.demo(0,['rush','forge'],'medium'));
  requestAnimationFrame(advance);
})();
