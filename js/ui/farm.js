'use strict';

// Re-run one official position. Keep both controllers intact after the
// intervention, including their normal fog, budgets and decision windows.
const PineFarm=(()=>{
  const browser=typeof module==='undefined',game=browser?Pine:require('../core/game'),
    bots=browser?Bots:require('../core/bots');
  const at=3210,worker=127,hero=109,home='matches7/medium-53-ember-tide.html';
  const plan=['build',worker,'farm',6,40];
  const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function accepts(log){
    return log?.version===9&&log.seed===53&&log.size==='medium'&&eq(log.players,['ember','tide'])&&
      log.orders?.some(([t,b])=>t===at&&b.some(c=>eq(c,plan)));
  }
  function play(log,shift) {
    if(!accepts(log)||![0,1,2].includes(shift))throw Error('Unknown scenario or position');
    const m=new game.Match(log.seed,log.players.slice(),log.size,log.version),s=m.state;
    let n=0;
    while(s.tick<at){
      const q=log.orders[n];
      m.advance(q?.[0]===s.tick?log.orders[n++].slice(1):[]);
    }
    if(!eq(m.log.orders,log.orders.slice(0,n)))throw Error('Opening mismatch');
    const patch=plan.slice();patch[4]+=shift;
    while(!s.result){
      const t=s.tick,pair=log.players.map((name,i)=>bots.decide(name,s,i));
      if(t===at){
        const j=pair[0].findIndex(c=>eq(c,plan));
        if(j<0)throw Error('Builder not ready');
        pair[0][j]=patch;
      }
      m.advance(pair);
      if(t===at&&!m.log.orders[n]?.[1].some(c=>eq(c,patch)))throw Error('Command rejected');
    }
    if(shift)m.log.players[0]+='-farm-'+patch[4];
    else if(!eq(log.orders,m.log.orders)||!eq(log.result,m.log.result))throw Error('Original changed');
    return m.log;
  }
  return {at,worker,hero,home,accepts,play};
})();
if(typeof module!=='undefined')module.exports=PineFarm;
else farmChallenge();


function farmChallenge(){
  setPineIcon();
  const $=id=>document.getElementById(id),q=new URLSearchParams(location.search);
  const en=q.get('lang')==='en',t=(zh,other)=>en?other:zh;
  const {at,worker,hero}=PineFarm,base=JSON.parse($('game').textContent);
  const canvas=$('screen'),pins=$('pins'),pen=pins.getContext('2d'),seek=$('scrub');
  const buttons=[...$('sites').children],audio=PineAudio.mount(document.querySelector('.pine-audio'),seek);
  const offset=at-30,clock=n=>[Math.floor(n/600),Math.floor(n/10)%60].map(x=>String(x).padStart(2,'0')).join(':')+'.'+Math.floor(n)%10;
  let draw,shift=/^#4[012]$/.test(location.hash)?Number(location.hash.at(-1)):0;
  let plan=true,log,frames,tick=at,last,raf,running=false,busy=false,speed=1,duel,closing,death,fall;
  const cached=new Map(),heading=$('headline');
  const caption=(text,side=-1)=>{
    if(heading.textContent!==text)heading.textContent=text;
    if(+heading.dataset.side!==side)heading.dataset.side=side;
    heading.hidden=!text;
  };
  if(en){
    document.documentElement.lang='en';document.title='The last farm · Pinefront';
    for(const el of document.querySelectorAll('[data-en]'))el.textContent=el.dataset.en;
    for(const id of ['lobby','more'])if($(id))$(id).href+='?lang=en';
  }
  audio.language(en);
  const say=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text};
  function toggle(active,final=false){
    cancelAnimationFrame(raf);
    running=active;last=0;
    audio.play(active,final);
    $('toggle').classList.toggle('paused',!active);
    $('toggle').setAttribute('aria-label',active?t('暂停','Pause'):t('播放','Play'));
    if(running)raf=requestAnimationFrame(play);
  }
  function lineup(n){
    if(!cached.has(n)){
      const record=PineFarm.play(base,n),list=[];
      // Hold only the endgame with three seconds of pose history. The saved
      // log always starts at tick zero and stays replayable on its own.
      Pine.replay(record,(s,hits)=>{
        if(s.tick<offset)return;
        const f=PineWatch.frame(s,hits,list.at(-1));
        f.tick-=offset;
        f.effects=s.effects.map(o=>({...o,tick:o.tick-offset}));
        f.portals=s.portals.map(o=>({...o,tick:o.tick-offset,end:o.end-offset}));
        list.push(f);
      });
      cached.set(n,{record,list});
    }
    const {record,list}=cached.get(n);
    log=record;frames=list;
    if(!draw)draw=renderer(canvas,frames,Pine.rulesFor(log.size,log.version));
    else draw.source(frames);
    death=frames.findIndex(f=>!f.units.some(u=>u.id===worker));
    if(death>=0)death+=offset;
    duel=draw.encounter({start:3254-offset,tick:3298-offset,sender:hero,id:worker});
    const red=log.result.winner===1,end=log.result.tick;
    closing=draw.encounter({start:(red?3300:3351)-offset,tick:end-offset,
      id:red?147:145,senders:red?[117,142]:[103,119,121]});
    seek.max=end;
  }
  const rect=(x,z,w,ratio,orbit=-.199,pitch=.12)=>({x:x-w/2,y:z-w*ratio/2,w,h:w*ratio,orbit,pitch});
  const fit=(take,ratio)=>rect(take.x,take.z,take.span*Math.max(1,.5/ratio),ratio,take.orbit,take.pitch);
  function frame(time){
    const s=frames[Math.floor(time)-offset],u=s.units.find(o=>o.id===worker),v=s.units.find(o=>o.id===hero);
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const ratio=h/w,d=Math.min(2,devicePixelRatio||1);
    if(pins.width!==Math.round(w*d)||pins.height!==Math.round(h*d)){
      pins.width=Math.round(w*d);pins.height=Math.round(h*d);
    }
    pen.setTransform(d,0,0,d,0,0);pen.clearRect(0,0,w,h);
    const local=time-offset,meet=!plan&&time>=3254&&time<(death<0?3307:death+10);
    const finish=!plan&&time>=(death<0?3351:death+10);
    let view;
    if(plan)view=rect(19.6,42.7,38.8,ratio,-.199,.46);
    else if(meet)view=fit(duel,ratio);
    else if(finish)view=fit(closing,ratio);
    else {
      const [x,z]=PineSignals.position(u,local);
      view=rect(x-1.51,z-.6,Math.max(11.6,w<560?12:14),ratio,-.28,.045);
    }
    draw.choose(!finish&&u?[worker]:[]);
    draw(local,view);
    const point=(x,z,height=.08)=>{const p=draw.project(x,z,height);return [w*p[0],h*p[1]]};
    function tag(label,p,color,up=18){
      pen.font='bold '+(w<520?11:14)+'px "Segoe UI","Microsoft YaHei",sans-serif';
      const length=pen.measureText(label).width+14;
      const x=Math.max(3,Math.min(w-length-3,p[0]-length/2)),y=Math.max(3,Math.min(h-25,p[1]-up-22));
      pen.fillStyle='#101a24eb';pen.fillRect(x,y,length,22);
      pen.fillStyle=color;pen.fillRect(x,y,3,22);pen.fillText(label,x+8,y+15);
    }
    function outline(points,fill,stroke,line=1.6){
      pen.beginPath();points.forEach(([x,y],i)=>i?pen.lineTo(x,y):pen.moveTo(x,y));
      pen.closePath();pen.fillStyle=fill;pen.fill();pen.strokeStyle=stroke;pen.lineWidth=line;pen.stroke();
    }
    const [tx,ty]=[6.5,40.5+shift];
    if(plan||(!finish&&!meet&&time>3300)){
      const p=point(tx,ty),a=point(...PineSignals.position(u,local));
      if(plan){
        pen.setLineDash([5,4]);pen.beginPath();pen.moveTo(...a);pen.lineTo(...p);
        pen.strokeStyle='#4f330fc9';pen.lineWidth=4;pen.stroke();
        pen.strokeStyle='#ffe6a0';pen.lineWidth=2;pen.stroke();pen.setLineDash([]);
        tag(t('工人','Worker'),a,'#8cdbff',22);
      }
      if(!s.buildings.some(b=>b.id===148)){
        outline([[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>point(tx+x*.52,ty+y*.52)),'#ffe2716b','#ffe089');
        tag(t('农舍','Farm')+' (6, '+(40+shift)+')',p,'#ffdc83',w<480?11:23);
      }
    }

    if(meet&&v){
      const r=Pine.types.sage.range+.5,[x,y]=PineSignals.position(v,local);
      outline([[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>point(x+a*r,y+b*r)),'#990e181f','#fa9c85e6');
      tag(t('星祈 · 射程 5','Sage · Range 5'),point(x,y,1.4),'#ff998c',w<550?23:33);
      if(u)tag(t('工人','Worker'),point(...PineSignals.position(u,local),.86),'#8ddfff',12);
    }
    if(plan)caption(t('虚线指向工地，工人从右侧出发','Worker on the right. Pick a farm site.'));
    else if(meet&&u)caption(t('距星祈 '+Pine.dist(u,v)+' 格','Sage distance · '+Pine.dist(u,v)),Pine.dist(u,v)<=5?1:0);
    else if(meet)caption(t('星祈击倒了工人','The Sage caught the worker'),1);
    else if(finish&&death<0)caption(t('红方只剩这间农舍','Red has one farm left'),1);
    else if(finish)caption(t('蓝方最后的矿站','Blue’s last mining camp'),0);
    else if(time>=3343)caption(t('地基落成，蓝方又多了一栋建筑','Foundation placed. Blue stays alive.'),0);
    else if(time>3300)caption(t('工人闯过去了','The worker got through'),0);
    else caption(t('蓝方工人正在赶往工地','Blue’s worker is on the way'),0);
    say('left',String(s.teams[0].buildings));say('right',String(s.teams[1].buildings));
    say('now',clock(time));
    seek.value=Math.floor(time);
    seek.style.setProperty('--progress',100*(time-at)/(log.result.tick-at)+'%');
    audio.frame(frames,local,{...view,project:draw.project},running,speed);
    return view;
  }
  function verdict(){
    const win=log.result.winner===0;
    caption(win?t('蓝方翻盘','Blue wins'):t('红方获胜','Red wins'),win?0:1);
    const msg=win?t('地基比矿站倒塌早了 0.6 秒。红方农舍被拆时，蓝方只剩这座工地。','The foundation went down 0.6 s before the camp fell. Blue won with just that building site.'):
      shift===1?t('比原局多走了 0.6 秒，工人还是进了射程。再往南试一格？','The worker lasted 0.6 s longer but still entered range. Try one tile farther south.'):
        t('星祈在第 328.5 秒截住工人。试试把工地往南挪，避开她的射程。','The Sage intercepted the worker at 328.5 s. Can you keep him outside her range?');
    say('note',msg);say('go',t('重看这局','Replay'));
  }
  function stopFall(){fall?.();fall=null}
  function play(now){
    if(!running)return;
    tick=Math.min(log.result.tick,tick+(last?Math.min(150,now-last):0)*Pine.HZ*speed/1000);
    last=now;
    const view=frame(tick);
    if(tick===log.result.tick){
      toggle(false,true);
      if(view)fall=PineWatch.settle(tick-offset,t=>draw(t,view),verdict);
      else verdict();
    }else raf=requestAnimationFrame(play);
  }
  const mode=()=>shift?t('改址复算 · ','Re-simulation · '):t('原局 · ','Original · ');
  function start(){
    if(busy)return;
    stopFall();
    if(plan||tick===log.result.tick)tick=at;
    if(canvas.getBoundingClientRect().top<-2||canvas.getBoundingClientRect().bottom>innerHeight)
      $('focus').scrollIntoView({block:'center'});
    plan=false;frame(tick);toggle(true);
    say('go',t('暂停','Pause'));
    say('note',mode()+t('只改变农舍位置，后续命令由两个 AI 自行决定。','Only the farm site can change. Both bots decide every subsequent move.'));
  }
  function pause(){
    if(busy)return;
    if(!running){start();return}
    toggle(false);say('go',t('继续','Resume'));
  }
  function select(n){
    if(busy)return;
    busy=true;stopFall();toggle(false);tick=at;plan=true;shift=n;
    for(const b of buttons)b.setAttribute('aria-pressed',+b.dataset.id===n);
    say('note',t('正在复算…','Simulating…'));say('tip','');
    $('go').disabled=$('toggle').disabled=$('save').disabled=seek.disabled=true;
    const url=new URL(location.href);url.hash=String(40+n);
    if(location.protocol.startsWith('http'))history.replaceState(null,'',url);
    requestAnimationFrame(()=>{
      try{
        lineup(n);
        frame(tick);
        say('go',shift?t('派工人出发','Send the worker'):t('看原局','Play original'));
        say('note',t('红方星祈的射程是 5 格，工人挨不住她一击。','The red Sage has a range of five tiles. One hit will kill the worker.'));
        for(const b of buttons)b.disabled=false;
        $('go').disabled=$('toggle').disabled=$('save').disabled=seek.disabled=$('rate').disabled=busy=false;
      }catch(e){
        caption(t('加载失败，请刷新或尝试兼容模式','Reload or try compatibility mode'));
        const link=document.createElement('a');url.searchParams.set('render','cpu');
        link.textContent=t('打开兼容模式 ↗','Compatibility mode ↗');link.href=url;
        $('note').replaceChildren(link);console.error(e);
      }
    });
  }
  for(const b of buttons)b.onclick=()=>select(+b.dataset.id);
  $('go').onclick=$('toggle').onclick=pause;
  $('rate').onclick=()=>{speed=speed===1?.5:speed===.5?2:1;say('rate',speed+'×')};
  seek.oninput=()=>{
    if(busy)return;
    stopFall();toggle(false);plan=false;tick=+seek.value;frame(tick);
    if(tick===log.result.tick){draw(tick-offset+7);verdict()}
    else {say('go',t('继续','Resume'));say('note',mode()+t('拖动时间轴看清工人的路线。','Scrub to see the route.'))}
  };
  $('language').onclick=()=>{
    const url=new URL(location.href);url.searchParams.set('lang',t('en','zh'));
    url.hash=String(40+shift);location.href=url;
  };
  $('copy').onclick=async()=>{
    const url=new URL(location.protocol.startsWith('http')?location.href:'https://xbxfk-twh.github.io/ai-battle-rts/farm.html');
    if(en)url.searchParams.set('lang','en');
    url.hash=String(40+shift);
    try{await navigator.clipboard.writeText(url.href);say('tip',t('选址链接已复制','Site link copied'))}
    catch{say('tip',url.href)}
  };
  $('save').onclick=()=>{
    if(!log||busy)return;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(log)],{type:'application/json'}));
    a.download='pinefront-53-'+(shift?'farm-'+(40+shift):'original')+'.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)pause()});
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.repeat||busy)return;
    if(e.key===' '&&!e.target.closest('a,button,input')){e.preventDefault();pause()}
    else if(/^[123]$/.test(e.key))select(+e.key-1);
  });
  function resize(){
    drawValley($('sky'));
    if(!draw||busy||running)return;
    stopFall();frame(tick);
    if(tick===log.result.tick){draw(tick-offset+7);verdict()}
  }
  new ResizeObserver(resize).observe($('focus'));
  resize();select(shift);
}
