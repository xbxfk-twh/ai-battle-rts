'use strict';

// One local game, replay and rematch all use this page. No account or server.
const PineCommand=(()=>{
  const factions={
    starter:['新兵','近卫结阵，弓手跟进。留意第一轮四人突击。','guard'],
    ember:['赤矛','霆锋清野，烬翼从空中突袭你的矿区。','vanguard'],
    tide:['潮汐','星祈护阵，风鸢拦截，二本后派出云鲸。','sage'],
    bastion:['堡垒','重兵守住矿区，攒够兵力再压向前线。','giant'],
    kestrel:['红隼','骑兵探路，步弓集火。公开赛的挑战对手。','rider']
  };
  const maps={small:['林地','小'],medium:['双湖','中'],large:['河谷','大']};
  const icon=k=>'<svg aria-hidden="true"><use href="#s-'+k+'"/></svg>';
  const format=t=>[Math.floor(t/600),Math.floor(t/10)%60].map(n=>String(n).padStart(2,'0')).join(':');
  const download=log=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(log)],{type:'application/json'}));
    a.download=['pinefront',...log.players,log.size,log.seed].join('-')+'.json';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  // An imported strategy never runs as page JS. Only the compiled referee
  // worker is executable. Neither source nor file name is saved in a replay.
  async function connect(source){
    if(!window.PineWorkerSource){
      const asset=document.body.dataset.guest;
      if(!asset)throw Error('请在发行版打开本地 AI');
      await new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.onload=resolve;script.onerror=()=>reject(Error('无法载入对战裁判'));
        script.src=asset;document.head.append(script);
      });
    }
    const url=URL.createObjectURL(new Blob([window.PineWorkerSource],{type:'text/javascript'}));
    const worker=new Worker(url);
    URL.revokeObjectURL(url);
    let timer;
    const close=()=>{clearTimeout(timer);worker.terminate()};
    function request(text){
      return new Promise((resolve,reject)=>{
        function fail(){
          close();reject(Error('自选 AI 无法运行，请检查导出格式、返回指令和耗时'));
        }
        timer=setTimeout(fail,5000);
        worker.onerror=fail;
        worker.onmessage=e=>{
          clearTimeout(timer);
          if(e.data.error)fail();else resolve(e.data);
        };
        worker.postMessage(text);
      });
    }
    try{
      if(!(await request(source)).ready)throw Error('自选 AI 未就绪');
    }catch(e){close();throw e}
    return {close,decide:async line=>JSON.parse((await request(line)).out)};
  }
  function lobby(el,config,begin,exit,sceneView){
    const $=q=>el.querySelector(q);
    const opts=Object.entries(factions).map(([k,[name,,model]])=>
      '<button type="button" data-bot="'+k+'"><canvas width="96" height="96" data-model="'+model+'"></canvas>'+name+'</button>').join('');
    const choices=Object.entries(maps).map(([k,[name,tag]])=>
      '<button type="button" data-map="'+k+'"><canvas></canvas><strong>'+name+'</strong><span>'+tag+' · '+Pine.sizes[k].limit/600+' 分钟</span></button>').join('');
    el.innerHTML=`
      <div class="pf-lobby">
        <div class="pf-banner">
          <button class="pf-leave">←　返回赛场</button>
          <span>松谷前线</span>
        </div>
        <div class="pf-prelude">
          <div class="pf-statue">
            <canvas class="pf-valley"></canvas><canvas class="pf-cast" aria-label="对手战旗模型"></canvas>
            <div class="pf-caption"><span>红方　/　AI</span><b></b><p></p></div>
          </div>
          <form class="pf-setup">
            <h1>人机对战</h1>
            <p>你统领蓝军。摧毁敌方所有建筑，超时仍有建筑则平局。</p>
            <div class="pf-pick">
              <h2>选择对手</h2>
              <button class="pf-import" type="button">载入 .bot.js</button>
              <input name="program" type="file" accept=".bot.js,.js" hidden>
            </div>
            <div class="pf-import-note" role="status" hidden></div>
            <div class="pf-opponents">${opts}</div>
            <h2>战场</h2>
            <div class="pf-maps">${choices}</div>
            <div class="pf-settings">
              <label>种子 <input name="seed" type="number" min="0" max="4294967295" value="${config.seed}" required></label>
              <button class="pf-dice" type="button" title="随机种子" aria-label="随机种子">${icon('dice')}</button>
              <label>速度 <select name="speed">
                <option value="0.5">0.5×</option><option value="0.75">0.75×</option>
                <option value="1">1×</option><option value="1.5">1.5×</option><option value="2">2×</option>
              </select></label>
            </div>
            <div class="pf-aids">
              <label><input type="checkbox" name="opening">开局排队训练 3 名工人</label>
              <label><input type="checkbox" name="auto">空闲工人自动采矿</label>
            </div>
            <button class="pf-gold" type="submit">出　征 ${icon('play')}</button>
            <small>开局可暂停布置　·　终局可保存录像</small>
          </form>
        </div>
      </div>`;
    const form=$('form'),optsUI=form.elements;
    optsUI.speed.value=config.speed;
    optsUI.opening.checked=config.opening;optsUI.auto.checked=config.auto;
    const upload=$('.pf-import'),note=$('.pf-import-note');
    upload.hidden=!window.PineWorkerSource&&!document.body.dataset.guest;
    upload.onclick=()=>optsUI.program.click();
    optsUI.program.onchange=async()=>{
      const file=optsUI.program.files[0];
      if(!file)return;
      optsUI.program.value='';
      note.hidden=false;
      if(!file.name.endsWith('.bot.js')||!file.size||file.size>48*1024){
        note.textContent='请选择不超过 48 KiB 的 .bot.js 文件';return;
      }
      const submit=form.querySelector('[type=submit]');
      form.inert=true;submit.disabled=true;
      try{
        const source=await file.text();
        note.textContent='正在准备本地裁判…';
        const handle=await connect(source);
        handle.close();
        config.file=file.name;config.source=source;config.opponent='guest';
        exhibit();
      }catch(e){note.textContent=e.message}
      finally{form.inert=false;submit.disabled=false}
    };
    const {canvas:portrait,r,scene,pivot,fire}=sceneView;
    $('.pf-cast').replaceWith(portrait);
    portrait.className='pf-cast';
    if(r.cpu)$('.pf-banner span').textContent='松谷前线 · 兼容模式';
    portrait.style.aspectRatio='';
    r.shadowMap.enabled=false;
    const camera=new THREE.OrthographicCamera(-2,2,2,-2,.01,40);
    let model,kind,last=0,raf,yaw=.38;
    function exhibit(){
      for(const b of el.querySelectorAll('[data-bot]'))b.setAttribute('aria-pressed',b.dataset.bot===config.opponent);
      const guest=config.opponent==='guest';
      const [name,tip,k]=guest?['自选 AI','策略在本机运行，录像只保存指令。','bow']:factions[config.opponent];
      upload.setAttribute('aria-pressed',guest);
      note.hidden=!guest;
      if(guest)note.textContent='对手 · '+config.file;
      $('.pf-caption b').textContent=name;$('.pf-caption p').textContent=tip;
      PineStudio.disposeActor(model);
      model=PineStudio.make(kind=k,1);
      model.scale.setScalar(PineLens.pedestalScale(k));
      pivot.add(model);
      yaw=k==='rider'?-.57:.38;
    }
    function backdrop(){
      for(const b of el.querySelectorAll('[data-map]'))b.setAttribute('aria-pressed',b.dataset.map===config.size);
      drawValley($('.pf-valley'),true,Object.keys(maps).indexOf(config.size));
      [...el.querySelectorAll('.pf-maps canvas')].forEach((c,i)=>drawValley(c,false,i));
    }
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    function paint(now){
      raf=requestAnimationFrame(paint);
      if(now-last<42||r.getContext().isContextLost())return;
      last=now;
      const t=reduced?0:now/1000,canvas=r.domElement;
      const scale=Math.min(2,devicePixelRatio,(r.cpu?640:1200)/Math.max(1,canvas.clientWidth,canvas.clientHeight));
      const w=Math.max(1,Math.round(canvas.clientWidth*scale)),h=Math.max(1,Math.round(canvas.clientHeight*scale));
      if(w!==canvas.width||h!==canvas.height)r.setSize(w,h,false);
      const {middle,...view}=PineLens.miniature(kind,0,w/h,yaw,1.04);
      Object.assign(camera,view);camera.updateProjectionMatrix();
      camera.position.set(0,middle+2.31,10.75);camera.lookAt(0,middle,0);
      pivot.rotation.y=yaw;
      fire.position.y=Math.sin(t*.321)*.32;fire.rotation.y=Math.sin(t*.137)*.194;
      PineMotion.pose(model,kind,t);
      r.render(scene,camera);
    }
    const launch=form.querySelector('[type=submit]'),initial=launch.innerHTML;
    let recovery;
    function settings(){
      Object.assign(config,{seed:optsUI.seed.valueAsNumber,speed:+optsUI.speed.value,
        auto:optsUI.auto.checked,opening:optsUI.opening.checked});
    }
    function retry(){
      settings();sceneView.restart(close);
    }
    function lost(){
      portrait.style.opacity=0;
      launch.disabled=true;launch.textContent='正在恢复画面…';
      clearTimeout(recovery);
      recovery=setTimeout(()=>{
        // Let the driver recover a transient loss. Keep form choices and
        // the local file when switching to the software renderer.
        if(!form.inert&&form.checkValidity()){retry();return}
        launch.disabled=false;launch.textContent='重新加载画面';
      },350);
    }
    function restored(){
      clearTimeout(recovery);portrait.style.opacity='';
      launch.disabled=false;launch.innerHTML=initial;
      for(const c of el.querySelectorAll('[data-model]'))PineStudio.icon(c,c.dataset.model,1,1,r);
      backdrop();exhibit();
    }
    portrait.addEventListener('webglcontextlost',lost);
    portrait.addEventListener('webglcontextrestored',restored);
    portrait.onpointerdown=e=>portrait.setPointerCapture(e.pointerId);
    portrait.onpointermove=e=>{if(portrait.hasPointerCapture(e.pointerId))yaw+=e.movementX*.012};
    for(const c of el.querySelectorAll('[data-model]'))PineStudio.icon(c,c.dataset.model,1,1,r);
    $('.pf-opponents').onclick=e=>{
      const id=e.target.closest('[data-bot]')?.dataset.bot;
      if(id){config.opponent=id;exhibit()}
    };
    $('.pf-maps').onclick=e=>{
      const size=e.target.closest('[data-map]')?.dataset.map;
      if(size){config.size=size;backdrop()}
    };
    $('.pf-dice').onclick=()=>{optsUI.seed.value=Math.floor(Math.random()*1e6)};
    const observer=new ResizeObserver(backdrop);observer.observe($('.pf-statue'));
    exhibit();backdrop();raf=requestAnimationFrame(paint);
    const close=()=>{
      clearTimeout(recovery);cancelAnimationFrame(raf);observer.disconnect();
      PineStudio.disposeActor(model);
      portrait.removeEventListener('webglcontextlost',lost);
      portrait.removeEventListener('webglcontextrestored',restored);
      portrait.onpointerdown=portrait.onpointermove=null;
      r.renderLists.dispose();
    };
    $('.pf-leave').onclick=()=>{close();exit()};
    form.onsubmit=e=>{
      e.preventDefault();
      settings();
      if(r.getContext().isContextLost()){retry();return}
      launch.disabled=true;
      close();begin();
    };
  }
  function mount(audio,watch){
    const query=new URLSearchParams(location.search),root=document.createElement('div');
    const main=document.querySelector('main'),sound=main.querySelector('.pine-audio');
    const parent=sound.parentElement,position=sound.nextSibling;
    const config={seed:/^\d{1,10}$/.test(query.get('seed'))&&+query.get('seed')<=0xffffffff?+query.get('seed'):51,
      size:Object.hasOwn(maps,query.get('map'))?query.get('map'):'medium',
      opponent:Object.hasOwn(factions,query.get('bot'))?query.get('bot'):'starter',
      auto:true,opening:true,speed:.75};
    const dedicated=!!document.body.dataset.guest;
    main.hidden=true;document.body.append(root);root.id='pine-field';
    document.title='松谷前线 · 人机对战';
    // Rematches and opponent changes share one GPU device. No duplicate
    // canvases, shadow maps or event listeners accumulate between games.
    let canvas,r;
    const scene=new THREE.Scene(),pivot=new THREE.Group(),fire=PineGallery.fireflies();
    PineStudio.lights(scene);scene.add(pivot,fire);pivot.add(PineGallery.plinth());
    function exit(log){
      r?.dispose();
      if(!log&&dedicated){location.href='index.html';return}
      root.remove();main.hidden=false;
      document.body.removeAttribute('data-command');
      document.title='松谷前线 · 对战回放';
      if(location.protocol.startsWith('http'))history.replaceState(null,'',location.pathname);
      watch(log);
    }
    function reset(close){
      const next=document.createElement('canvas'),device=PineStudio.device(next,!!r);
      close?.();r?.dispose();
      r=device;canvas=next;
      PineStudio.resetPhotos();
      return canvas;
    }
    function setup(){
      if(!r||r.getContext().isContextLost())reset();
      const restart=close=>{reset(close);setup()};
      lobby(root,config,begin,exit,{canvas,r,scene,pivot,fire,restart});
    }
    function begin(){
      let stop;
      const leave=(fn)=>{
        stop();audio?.play(false);parent.insertBefore(sound,position);fn();
      };
      stop=play(root,config,sound,audio,canvas,{
        reset,leave:()=>leave(setup),again:()=>leave(begin),watch:log=>leave(()=>exit(log))
      });
    }
    setup();
  }
  const names={worker:'工人',guard:'近卫',bow:'弓手',giant:'重装兵',rider:'骑兵',vanguard:'霆锋',sage:'星祈',
    kite:'风鸢',drake:'烬翼',whale:'云鲸',port:'空港',hangar:'定位空港',
    base:'主城',barracks:'兵营',tower:'箭塔',camp:'矿站',farm:'农舍',upgrade:'升级主城',wolf:'野狼',bear:'棕熊',
    mine:'金矿',beacon:'烽火台',move:'移动',march:'进攻',hold:'待命',patrol:'巡逻',rally:'集结',attack:'攻击',
    build:'施工',place:'前往工地',assist:'协建',repair:'维修',recall:'回城',cleave:'裂地斩',storm:'雷陨',mend:'星雨',sanctuary:'星界'};
  const describe={
    base:'训练工人和英雄，升级后解锁云鲸和第二位英雄',worker:'右键金矿采集，右键地基协建，右键受损建筑维修',
    hangar:'切换到空港安排增援，保留空军原命令',
    port:'训练风鸢、烬翼与云鲸，可向矿区和建筑上空集结',
    kite:'侦察截击，视野 17，对空 +10，也可射击地面',
    drake:'只攻击地面，火焰溅射相邻敌兵，注意避开弓手',
    whale:'只轰击建筑，能在塔楼射程外开火，需二级主城',
    guard:'抵挡骑兵，适合保护弓手',bow:'远程集火，对空 +4，克制近卫',rider:'快速突袭，克制弓手和工人',giant:'高护甲与攻城伤害',
    vanguard:'近战英雄，鼓舞附近友军，攻击 +2',sage:'能对空的远程英雄，附近友军减伤 20%',upgrade:'解锁云鲸、第二位英雄与回城',
    farm:'人口上限 +8',camp:'在分矿附近交回金币',barracks:'训练近卫、弓手、骑兵与重装兵',tower:'自动射击，对空 +5，扩大视野',
    move:'直达目标，途中不主动攻击',march:'向目标进军，沿途主动接敌',hold:'原地待命，停止采矿或施工',rally:'为新兵指定集合地点',
    patrol:'在当前位置和目的地之间往返迎敌',recall:'引导 3 秒，携带附近至多 4 名地面友军返回二级主城',
    cleave:'对范围内地面敌人造成伤害',storm:'范围雷击，能打击空中目标',mend:'范围治疗',sanctuary:'为范围内友军施加护盾'
  };
  function play(root,config,sound,audio,canvas,nav){
    const $=q=>root.querySelector(q),each=(q,cb)=>root.querySelectorAll(q).forEach(cb);
    const custom=config.opponent==='guest';
    const enemy=custom?'自选 AI':factions[config.opponent][0],battle=new PinePilot.Battle(config);
    const {frames,orders,rules}=battle,{types}=rules;
    const abort=new AbortController(),signal=abort.signal;
    const on=(el,k,h)=>el.addEventListener(k,h,{signal});
    const button=(k,label,title=label)=>'<button data-do="'+k+'" title="'+title+'">'+label+'</button>';
    root.innerHTML=`
      <div class="pf-live">
        <div class="pf-top">
          ${button('menu','菜单','暂停与对局菜单 (Esc)')}
          <div class="pf-rival"><b>我方</b>　<small>VS</small>　<em>${enemy}</em></div>
          <div class="pf-funds">
            <span title="金币">${icon('coin')}<b id="pf-gold"></b></span>
            <span title="人口 / 上限">${icon('army')}<b id="pf-supply"></b></span>
            <span title="工人数量">${icon('worker')}<b id="pf-workers"></b></span>
          </div>
          <time>00:00</time>
          <select class="pf-rate" aria-label="游戏速度">
           <option value=".5">0.5×</option><option value=".75">0.75×</option>
           <option value="1">1×</option><option value="1.5">1.5×</option><option value="2">2×</option>
          </select>
          ${button('pause','暂停','战术暂停或继续 (空格)')}
          <div class="pf-sound controls"></div>
        </div>
        <div class="pf-stage">
          <div class="pf-surface"><canvas class="pf-world"></canvas><canvas class="pf-ink"></canvas></div>
          <div class="pf-champions"></div>
          <div class="pf-float">
            ${button('in','＋','放大')}${button('out','−','缩小')}
            ${button('left','↶','左转')}${button('right','↷','右转')}${button('reset','北','重置镜头朝向')}
            ${button('box','框选','拖动框选部队')}
          </div>
          <div class="pf-pause-strip" hidden>
            <button class="pf-paused" data-do="pause">战术暂停　▷　继续</button>
            <button class="pf-undo" data-do="undo" hidden></button>
          </div>
          <div class="pf-notice" hidden role="status"></div>
          <div class="pf-guide"></div>
        </div>
        <div class="pf-deck">
          <div class="pf-scout">
            <canvas class="pf-map" aria-label="小地图，点击移动镜头，右键下令"></canvas>
            <div class="pf-team">
              ${button('home','主城','回到主城 (H)')}${button('worker','工人','轮选工人 (F1)')}${button('army','全军','选择所有作战单位 (F2)')}${button('air','空军','选择空中单位，无空军时定位空港 (F3)')}${button('flak','防空','选择弓手、风鸢和星祈 (F4)')}
            </div>
          </div>
          <div class="pf-command">
            <div class="pf-readout">
              <canvas class="pf-portrait" width="160" height="160"></canvas>
              <div class="pf-description">
                <div class="pf-label"></div><div class="pf-vitals"></div><div class="pf-detail"></div>
                <div class="pf-line"></div>
              </div>
            </div>
            <div class="pf-groups">${[1,2,3,4,5].map(i=>button('g'+i,i,'编队 '+i+' · Ctrl + 数字保存，双击居中')).join('')}</div>
          </div>
          <div class="pf-actions"></div>
        </div>
        <div class="pf-shade" hidden><div class="pf-modal" role="dialog" aria-modal="true" aria-label="对战菜单"></div></div>
      </div>`;
    $('.pf-world').replaceWith(canvas);canvas.className='pf-world';
    $('.pf-sound').append(sound);
    const speed=$('.pf-rate');
    speed.value=String(config.speed).replace(/^0\./,'.');
    const home=frames[0].buildings.find(o=>!o.side);
    let shown=frames[0],selection=[home.id],aim=null,box=false,dirty=true;
    let time=0,frame=0,then=0,paused=false,ended=false,raf,menu=false,stopFall;
    let recovery,interrupted=false,noticeUntil=0,noticeTarget,lastChange=-1,arm=0,hot={},focusTick=-100,raidTick=-200;
    const groups=new Map();
    let lastTap={},hasTouch=matchMedia('(pointer:coarse)').matches,wasPaused=false;
    const roles=new Map(),isOwn=o=>o?.side===0;
    const actors=()=>[...shown.units,...shown.buildings].filter(isOwn);
    const current=id=>shown.units.find(u=>u.id===id)||shown.buildings.find(b=>b.id===id)||
      shown.creeps.find(u=>u.id===id)||shown.mines.find(m=>m.id===id)||shown.beacons.find(f=>f.id===id);
    const selected=()=>selection.map(current).filter(Boolean);
    const squad=()=>selected().filter(u=>isOwn(u)&&types[u.kind]?.step);
    const workers=()=>squad().filter(u=>u.kind==='worker');
    const buildings=()=>selected().filter(u=>isOwn(u)&&!u.left&&['base','barracks','port'].includes(u.kind));
    const caster=k=>squad().find(u=>u.kind===Pine.spells[k]?.hero);
    const kindOf=u=>u.kind||(u.id<0?'beacon':'mine');
    const field=PineField.mount(root,battle,{selected,select,click,validate,reset:nav.reset,
      blocked:()=>ended||menu,state:()=>shown,aim:()=>aim,box:()=>box,invalidate:()=>{dirty=true},
      lost:()=>{
        interrupted=true;pause(true);notice('画面中断，已暂停。等待恢复或点重载',true,null,Infinity);
        recovery=setTimeout(()=>{if(interrupted&&!signal.aborted)field.recover()},1800);
      },
      restored:()=>{
        clearTimeout(recovery);interrupted=false;refresh();notice('画面已恢复，可继续对局');
      }},signal);
    function notice(text,alert=false,p,duration=2400){
      const el=$('.pf-notice');
      el.textContent=text;el.hidden=false;
      el.classList.toggle('warn',alert);
      noticeTarget=p;el.classList.toggle('locate',!!p);
      noticeUntil=performance.now()+duration;
    }
    $('.pf-notice').onclick=()=>{if(noticeTarget)center(noticeTarget)};
    function center(p){
      const flyer=types[p?.kind]?.air&&current(p.id);
      if(flyer)field.locateAir(flyer);
      else if(p)field.center(p.x+.5,p.y+.5);
    }
    function clearAim(){
      aim=null;box=false;dirty=true;
      $('.pf-surface').classList.remove('aim');
      $('[data-do=box]').setAttribute('aria-pressed',false);
    }
    function select(list,add=false,go=false){
      clearAim();
      if(!list.length&&add)return;
      const keep=add&&list.every(u=>isOwn(u)&&types[u.kind]?.step);
      const ids=new Set(keep?squad().map(u=>u.id):[]);
      for(const u of list){
        if(keep&&ids.has(u.id))ids.delete(u.id);
        else ids.add(u.id);
      }
      selection=[...ids];
      if(go&&list.length)center(list[0]);
      refresh();
    }
    function validate(k,p){
      if(types[k]?.build){
        const leader=PinePilot.nearest(workers(),p);
        return leader?orders.buildable(shown,k,p,leader.id):'请先选工人';
      }
      if(Pine.spells[k]){
        const u=caster(k);
        return u?PinePilot.castable(shown,u,k,p):'请先选英雄';
      }
      return '';
    }
    function issue(batch,p,text){
      if(!batch.length){notice('没有可以执行此命令的单位',true);return}
      for(const cmd of batch)orders.order(cmd);
      if(p)field.ping(p);
      clearAim();refresh();
      if(text)notice(text);
    }
    function destination(p,op){
      if(!p)return;
      issue(PinePilot.formation(shown,squad(),p,op),p);
    }
    function focus(army,o){
      const ready=army.filter(u=>Pine.canHit(u,o));
      if(!ready.length){
        notice(types[o.kind]?.air?'无法对空，调弓手、风鸢或星祈迎击':'云鲸只能攻击建筑',true);
        return;
      }
      const skip=army.length-ready.length;
      issue(ready.map(u=>['attack',u.id,o.id]),o,skip?'集火 · '+skip+' 个单位无法攻击，保留原命令':'');
    }
    function target(o,p){
      if(!p&&!o){notice('已到地图边界，请在界内下令',true);return}
      const k=aim,army=squad(),crew=workers();
      if(k&&!p){notice('目标在地图外',true);return}
      if(k&&p){
        const reason=validate(k,p);
        if(reason){notice(reason,true);return}
        if(types[k]?.build){
          const reason=orders.build(shown,crew,k,p);
          if(reason){notice(reason,true);return}
          clearAim();field.ping(p);refresh();
          notice(names[k]+' · 已标记工地');return;
        }
        if(Pine.spells[k]){
          issue([['cast',caster(k).id,k,p.x,p.y]],p,names[k]+' · 准备施法');return;
        }
        if(k!=='rally'){
          if(k==='march'&&o&&!o.remembered&&(o.side===1||o.side===2))
            focus(army,o);
          else destination(p,k);
          return;
        }
      }
      if(buildings().length&&!army.length){
        const place=buildings().every(b=>b.kind==='port')?p:p&&Pine.nearby({...shown,side:0},p.x,p.y);
        if(place)issue(buildings().map(b=>['rally',b.id,place.x,place.y]),place,'集结点已标记');
        return;
      }
      if(!army.length){notice('先选工人或部队，再向目标下令');return}
      if(o&&crew.length){
        if(!o.kind&&o.id>0&&o.gold){
          issue(crew.map(u=>['mine',u.id,o.id]),o,'采集金币');return;
        }
        if(isOwn(o)&&types[o.kind].r!=null&&(o.left||o.hp<types[o.kind].hp)){
          const op=o.left?'assist':'repair';
          issue(crew.map(u=>[op,u.id,o.id]),o,names[op]+names[o.kind]);return;
        }
      }
      if(o&&(o.side===1||o.side===2)){
        if(o.remembered)issue(army.map(u=>['march',u.id,o.x,o.y]),o,'前往最后发现的位置');
        else focus(army,o);
      }else destination(p,'move');
    }
    function click(o,p,right,e,touch){
      if(ended||menu)return;
      hasTouch=touch;
      if(aim&&e.button===2&&e.target!==$('.pf-map')){clearAim();refresh();return}
      const repair=types[o?.kind]?.r!=null&&(o.left||o.hp<types[o.kind].hp);
      if(aim||right||touch&&(!o||!isOwn(o)||repair&&workers().length)&&squad().length){
        target(o,p);return;
      }
      if(!o){select([],e.shiftKey);return}
      const double=lastTap.id===o.id&&performance.now()-lastTap.time<365;
      lastTap={id:o.id,time:performance.now()};
      if(double&&isOwn(o))select(actors().filter(a=>a.kind===o.kind&&field.visible(a)));
      else select([o],e.shiftKey);
    }
    function paintPortrait(canvas,k,side=0,tier=1){
      const key=k+'/'+side+'/'+tier;
      if(canvas.dataset.shape===key)return;
      canvas.dataset.shape=key;
      PineStudio.icon(canvas,k,side,tier);
    }
    function trackCards(el,items,html){
      const signature=JSON.stringify(items);
      if(roles.get(el)===signature)return;
      roles.set(el,signature);
      el.innerHTML=html();
      for(const c of el.querySelectorAll('[data-face]'))paintPortrait(c,c.dataset.face);
    }
    const face=k=>'<canvas data-face="'+k+'" width="92" height="92"></canvas>';
    const remaining=n=>(n/Pine.HZ).toFixed(1)+' 秒';
    function readout(list){
      const u=list[0],many=list.length>1,portrait=$('.pf-portrait');
      const label=$('.pf-label'),vitals=$('.pf-vitals'),detail=$('.pf-detail'),line=$('.pf-line');
      portrait.hidden=!u;
      if(!u){
        label.textContent='蓝方指挥';vitals.textContent='选择主城、工人或部队';
        detail.textContent='摧毁敌方全部建筑';line.replaceChildren();roles.delete(line);return;
      }
      const k=kindOf(u),spec=types[k],order=orders.pending.get(u.id);
      const action=order?.[0]||u.order?.[0],name=action==='mine'?'采矿':names[action];
      const grade=u.level?' Lv.'+u.level:k==='base'?(u.tier===2?' Ⅱ':' Ⅰ'):'';
      paintPortrait(portrait,k,PineStudio.sideFor(k,u.side??u.owner),u.tier||1);
      label.textContent=many?'部队 × '+list.length:names[k]+grade+
        (u.remembered?' · 上次发现':u.side===1?' · 敌军':u.side===2?' · 野外':isOwn(u)&&name?'　'+name:'');
      if(many){
        vitals.textContent='总生命 '+list.reduce((a,o)=>a+o.hp,0)+' / '+list.reduce((a,o)=>a+(o.maxHp||types[o.kind].hp),0);
      }else if(spec){
        vitals.textContent='生命 '+u.hp+'/'+(u.maxHp||spec.hp)+(u.mana!=null?'　法力 '+u.mana+'/'+u.maxMana:
          spec.dmg?'　攻击 '+spec.dmg+'　射程 '+spec.range:'');
      }else vitals.textContent=k==='mine'?'余量 '+u.gold+' 金':['蓝方占领','红方占领'][u.owner]||'派兵驻守 4 秒占领';
      const q=orders.line(u.id);
      const reason=q.length&&PinePilot.training(shown,u,q[0]);
      detail.textContent=many?(hasTouch?'点头像单独选择':'点击头像单选　·　Ctrl + 数字编队'):
        u.left?'施工 '+Math.floor((1-u.left/spec.build)*100)+'%　'+(u.builders?u.builders+' 人在场':'等待工人'):
        u.training?'训练'+names[u.training.kind]+'　'+remaining(u.training.left):
        u.upgrade?'升级中　'+remaining(u.upgrade):reason?'队首'+names[q[0]]+' · '+reason:
        !isOwn(u)?(k==='mine'?(hasTouch?'先选工人再轻点金矿':'选择工人后右键金矿'):''):u.channelUntil?'回城引导中':
        u.level?describe[k]+'　经验 '+u.xp:k==='worker'&&hasTouch?'轻点金矿采集、地基协建、受损建筑维修':describe[k]||'';
      const items=many?list.map(o=>['unit',o.id,o.kind]):q.map((name,i)=>['drop',i,name]);
      trackCards(line,items,()=>items.map(([op,id,k])=>
        '<button data-do="'+op+'-'+id+'" title="'+(many?'选择':'移出队列 · ')+names[k]+'">'+face(k==='upgrade'?'base':k)+'</button>').join(''));
    }
    const effects={
      cleave:['#ffbc66','M5 23 24 4 21 13 9 26ZM6 14 17 25 14 26 4 16ZM2 22 9 29 6 31 1 25Z'],
      storm:['#9fdfff','M20 1 4 18 13 18 8 31 28 11 18 12 23 1Z'],
      mend:['#9ef0cb','M12 3H20V12H29V20H20V29H12V20H3V12H12Z'],
      sanctuary:['#98efff','M16 1 28 6 27 19 22 26 16 31 10 26 5 19 4 6ZM16 6 13 13 8 15 13 17 16 25 19 17 24 15 19 13Z'],
      recall:['#b0baff','M15 1 30 14 26 14 26 27 20 27 20 16 12 16 12 27 6 27 6 14 2 14Z'],
      march:['#f9bd87','M4 22 18 8 18 4 29 3 28 14 24 14 10 28ZM5 12 19 26 17 29 2 14Z'],
      move:['#92d4bf','M3 20 15 8 10 3 29 3 29 22 24 17 12 29Z'],
      patrol:['#9ccae0','M2 14 11 4 11 10H26V15H2ZM30 18 21 28 21 22H6V17H30Z'],
      hangar:['#99e3f1','M16 3 20 12 31 6 27 15 19 18 16 29 13 18 5 15 1 6 12 12 Z'],
      rally:['#ffcb77','M4 2H7V30H4ZM9 3H28L23 10 28 17H9Z'],
      hold:['#c2d0d2','M7 5H25V25H7Z']
    };
    function symbol(k){
      const [color,d]=effects[k];
      return '<svg aria-hidden="true" viewBox="0 0 32 32"><path stroke="none" fill="'+color+'" fill-rule="evenodd" d="'+d+'"/></svg>';
    }
    function actions(){
      const cards=[],units=squad(),crew=workers(),production=buildings();
      hot={};
      function add(id,key,cost='',faceKey=null,reason=''){
        const k=id.replace(/^make-/,'');
        cards.push({id,key,cost,k,faceKey,reason});
        hot[key.toLowerCase()]=id;
      }
      if(production.length){
        const b=production[0];
        const options=b.kind==='base'?['worker','vanguard','sage','upgrade']:
          b.kind==='port'?['kite','drake','whale']:['guard','bow','rider','giant'];
        options.forEach((k,i)=>{
          if(k==='upgrade'&&b.tier===2)return;
          const price=types[k]?.tier>shown.teams[0].tier?'需二级主城':PinePilot.cost(k)+' 金'+(types[k]?.pop?' · '+types[k].pop+' 人':'');
          add('make-'+k,(b.kind==='base'?'WQEU':'QWER')[i],price,k==='upgrade'?'base':k,PinePilot.training(shown,b,k));
        });
        add('rally','T');
      }else if(units.length){
        // A mixed group keeps its hero skills. Select a worker portrait to build.
        const hero=units.find(u=>u.level);
        if(crew.length&&!hero)for(const [i,k] of ['farm','barracks','camp','tower','port'].entries()){
          const a=types[k];add(k,'FBCDL'[i],a.cost+' 金 · '+a.build/10+'s',k);
        }
        if(hero){
          const a=types[hero.kind];
          for(const [i,k] of [a.skill,a.ultimate].entries()){
            const sp=Pine.spells[k],cd=hero[i?'ultCd':'skillCd'];
            add(k,'QE'[i],hero.level<sp.level?'Lv.'+sp.level:cd?Math.ceil(cd/10)+'s':sp.mana+' 法力',null,PinePilot.castable(shown,hero,k));
          }
          add('recall','R','35 法力',null,PinePilot.recall(shown,hero));
        }
        for(const [i,k] of ['move','march','hold','patrol'].entries())add(k,'VASP'[i]);
        if(units.every(u=>types[u.kind].air)&&shown.buildings.some(b=>isOwn(b)&&b.kind==='port'))
          add('hangar','L');
      }
      const el=$('.pf-actions');
      el.classList.toggle('pf-spells',cards.length===7);
      el.classList.toggle('pf-builder',cards.length===9);
      trackCards(el,cards.map(c=>c.id),()=>cards.length?cards.map(({id,k,key,cost,faceKey})=>{
        return '<button data-do="'+id+'" class="'+(cost?'pf-special':'')+'">'+
          (faceKey?face(faceKey):symbol(k))+'<span>'+names[k]+(cost?'<small>'+cost+'</small>':'')+'</span><kbd>'+key+'</kbd></button>';
      }).join(''):'<p>选择己方工人建造，在主城、兵营或空港训练部队。</p>');
      el.querySelectorAll('button').forEach((b,i)=>{
        const {id,k,cost,reason}=cards[i];
        b.classList.toggle('pf-wait',!!reason);
        b.setAttribute('aria-pressed',id===aim);
        if(cost)b.querySelector('small').textContent=cost.replaceAll(' ','');
        b.title=names[k]+(cost?' · '+cost:'')+'　'+describe[k]+(reason?'　'+reason:'');
        b.setAttribute('aria-label',b.title);
      });
    }
    function guide(){
      const live=shown.buildings.filter(isOwn),team=shown.teams[0];
      const has=k=>live.some(b=>b.kind===k)||shown.units.some(u=>isOwn(u)&&u.order[0]==='place'&&u.order[1]===k)||
        [...orders.pending.values()].some(cmd=>cmd[0]==='build'&&cmd[2]===k);
      const btn=$('.pf-guide');
      const u=selected()[0];
      const next=u&&orders.line(u.id)[0],needed=(types[next]?.pop||0)+team.pop;
      let hint='';
      if(aim)hint=names[aim]+'　·　'+describe[aim]+'　·　点选目标';
      else if(box)hint='拖出方框，选择部队';
      else if(!team.hp)hint='主城已毁，守住剩余建筑仍可翻盘';
      else if(!shown.units.some(isOwn)&&!current(home.id)?.training&&!orders.line(home.id).length)hint='点击主城，训练工人';
      else if(shown.tick<33&&u?.kind==='base')hint=(config.opening?'已安排 3 名工人':'点击工人开始训练')+
        (paused?'　·　可继续下令':hasTouch?'　·　点顶部暂停':'　·　空格暂停');
      else if(squad().some(u=>u.level))hint=hasTouch?'点技能后轻触目标施放，点击英雄头像回到身边':'Q / E 施法　·　A 进攻　·　右键集火';
      else if(types[next]?.pop&&needed>team.cap) {
        const farms=live.filter(b=>b.kind==='farm'&&b.left).length,extra=needed-team.cap-farms*types.farm.supply;
        hint=needed>rules.maxUnits?'人口上限 '+rules.maxUnits+'，可点队首头像改练其他兵种':
          extra<=0?'农舍完工后可补足人口':'还需 '+Math.ceil(extra/types.farm.supply)+' 座农舍'+(hasTouch?'，选工人后点农舍':'　·　F1 选工人，F 建造');
      }
      else if(u?.kind==='port')hint='风鸢对空 · 烬翼对地 · 云鲸攻城'+(hasTouch?'':'　·　T 集结');
      else if(u&&types[u.kind]?.air)hint=selection.length>1&&squad().every(a=>types[a.kind].air)?
        (hasTouch?'轻触空地下令，点「定位空港」继续训练':'A 进攻　·　V 移动　·　L 定位空港'):describe[u.kind];
      else if(!has('farm')&&team.cap===10)hint='选中工人，点击农舍再选空地，增加 8 人口';
      else if(!has('barracks')&&!has('port')&&team.gold>=32&&shown.tick<900)hint='选工人建兵营或空港，训练第一支部队';
      else if(team.cap<rules.maxUnits&&team.cap-team.pop<2)hint='人口紧张，可派工人建造农舍';
      else if(shown.tick>=900)hint='';
      else if(squad().length)hint=hasTouch?'轻触目标下令，拖动地图移动镜头':'右键下令　·　A 进攻　·　拖右键平移　·　滚轮缩放';
      else if(u&&['base','barracks','port'].includes(u.kind))hint='点击兵种排队，点击队列头像取消'+(hasTouch?'':'　·　T 指定集结点');
      btn.textContent=hint;btn.hidden=!hint;
    }
    function refresh(){
      dirty=true;
      selection=selection.filter(id=>current(id));
      if(!selection.length&&aim)clearAim();
      const team=shown.teams[0];
      $('#pf-gold').textContent=team.gold;
      $('#pf-supply').textContent=team.pop+'/'+team.cap;
      $('#pf-workers').textContent=shown.units.filter(u=>isOwn(u)&&u.kind==='worker').length;
      $('[data-do=flak]').classList.toggle('pf-threat',shown.tick-raidTick<44);
      $('time').textContent=format(time);
      $('time').title='限时 '+format(rules.limit);
      $('[data-do=pause]').textContent=interrupted?'重载':paused?'继续':'暂停';
      $('.pf-paused').textContent=interrupted?'重载画面':'战术暂停　▷　继续';
      $('.pf-pause-strip').hidden=!paused||menu||ended;
      $('.pf-undo').hidden=!orders.pending.size;
      $('.pf-undo').textContent='撤回 '+orders.pending.size+' 条命令';
      const heroes=shown.units.filter(u=>isOwn(u)&&u.level);
      trackCards($('.pf-champions'),heroes.map(u=>[u.id,u.level]),()=>heroes.map(u=>
        '<button data-do="hero-'+u.id+'" title="'+names[u.kind]+'">'+face(u.kind)+'<b>'+u.level+'</b><i></i><i></i></button>').join(''));
      for(const u of heroes){
        const [hp,mp]=root.querySelectorAll('[data-do="hero-'+u.id+'"] i');
        hp.style.setProperty('--pct',100*u.hp/u.maxHp+'%');mp.style.setProperty('--pct',100*u.mana/u.maxMana+'%');
      }
      each('.pf-groups button',(el,i)=>{
        const members=(groups.get(i+1)||[]).filter(current);
        el.textContent=i+1+(members.length?' · '+members.length:'');
        el.classList.toggle('set',!!members.length);
      });
      const set=selected();
      readout(set);actions();guide();
    }
    function pause(value){
      if(interrupted&&!value)return;
      paused=value;then=0;
      audio?.play(!value);
      refresh();
    }
    function dialog(html){
      $('.pf-modal').innerHTML=html;
      $('.pf-shade').hidden=false;
      $('.pf-modal button')?.focus({preventScroll:true});
    }
    function openMenu(){
      wasPaused=paused;menu=true;pause(true);
      dialog(`
        <h2>${maps[config.size][0]} · ${config.seed}</h2>
        <p>蓝方对阵${enemy}　·　${format(time)} / ${format(rules.limit)}</p>
        <p>左键选择或拖动框选，双击选择同类。右键金矿采集，右键地基协建，右键敌人集火。拖动右键或按方向键移动镜头。</p>
        <p>触屏轻点目标下令，单指拖图，双指缩放。点「框选」再拖动可多选。「进攻」后点小地图可跨图进军。</p>
        <p>空格暂停。Ctrl + 1–5 编队，数字召回。F2 全军，F3 空军，F4 对空部队。Q / E 施法，R 回城。</p>
        <label><input type="checkbox" id="pf-auto" ${orders.auto?'checked':''}> 空闲工人自动采矿</label>
        <div>${button('quit','退出对局')}${button('resume','返回战场')}</div>`);
      $('#pf-auto').onchange=e=>{config.auto=orders.auto=e.target.checked};
      $('[data-do=resume]').focus();
    }
    function resume(){
      menu=false;$('.pf-shade').hidden=true;pause(wasPaused);
    }
    function finish(){
      ended=true;paused=true;menu=true;program?.close();
      audio?.play(false,true);
      const {result:g}=battle.log,t=shown.teams[0];
      const title=g.winner===0?'胜利':g.winner===1?'战败':'平局';
      const cause=g.reason==='timeout'?'到达时限，双方仍有建筑':
        g.winner===0?'敌方建筑已全部摧毁':g.winner===1?'我方最后一座建筑陷落':'双方建筑同时陷落';
      dialog(`
        <small>${maps[config.size][0]} · ${config.seed}　/　${format(g.tick)}</small>
        <h2>${title}</h2>
        <p>我方　对　${enemy}　·　${cause}</p>
        <p>剩余建筑　${g.buildings.join('　∶　')}<br>采集 ${t.mined} 金　·　击杀 ${t.kills}</p>
        <div>${button('save','保存录像')}${button('watch','全局回放')}</div>
        <div>${button('lobby','更换对手')}${button('again','再战一局')}</div>`);
    }
    function group(n,save){
      if(save||!groups.get(n)?.some(current)){
        const ids=selected().filter(isOwn).map(u=>u.id);
        if(!ids.length)return;
        groups.set(n,ids);notice('编队 '+n+' 已保存 · '+ids.length+' 个单位');refresh();
      }else{
        const double=lastTap.g===n&&performance.now()-lastTap.time<420;
        select(groups.get(n).map(current).filter(Boolean),false,double);
        lastTap={g:n,time:performance.now()};
      }
    }
    function command(id,e={}){
      if(ended||failed){
        if(id==='save')download(battle.log);
        if(id==='watch')nav.watch(battle.log);
        if(id==='again')nav.again();
        if(id==='lobby')nav.leave();
        return;
      }
      if(menu){
        if(id==='resume')resume();
        if(id==='quit')dialog('<h2>放弃本局？</h2><p>尚未结束的对局不会保存。</p><div>'+
          button('back','继续对战')+button('lobby','放弃并返回')+'</div>');
        if(id==='back')resume();
        if(id==='lobby')nav.leave();
        return;
      }
      if(id==='menu'){openMenu();return}
      if(id==='pause'){
        if(interrupted)field.recover();else pause(!paused);
        return;
      }
      if(id==='undo'){orders.undo();clearAim();refresh();notice('已撤回待执行的命令，训练队列保留');return}
      if(id==='home'){
        const keep=shown.buildings.find(b=>isOwn(b)&&b.kind==='base')||shown.buildings.find(isOwn);
        if(keep)select([keep],false,true);return;
      }
      if(id==='air'||id==='hangar'){
        const wings=shown.units.filter(u=>isOwn(u)&&types[u.kind].air);
        if(id==='air'&&wings.length)select(wings,false,true);
        else{
          const docks=shown.buildings.filter(b=>isOwn(b)&&b.kind==='port');
          const dock=docks.find(b=>!b.left&&!b.training&&!orders.line(b.id).length)||docks.find(b=>!b.left)||docks[0];
          if(dock)select([dock],false,true);
          else notice('选工人建空港，训练风鸢与烬翼');
        }
        return;
      }
      if(id==='flak'){
        const defence=shown.units.filter(u=>isOwn(u)&&types[u.kind].antiAir);
        if(defence.length)select(defence);
        else notice('弓手、风鸢和星祈可以对空，箭塔也能防空');
        return;
      }
      if(id==='army'){
        const soldiers=shown.units.filter(u=>isOwn(u)&&u.kind!=='worker');
        if(soldiers.length)select(soldiers);
        else notice('兵营可以训练部队，主城可以招募英雄');
        return;
      }
      if(id==='worker'){
        const crew=shown.units.filter(u=>isOwn(u)&&u.kind==='worker').sort((a,b)=>
          (a.order[0]!=='hold')-(b.order[0]!=='hold'));
        if(crew.length)select([crew[arm++%crew.length]],false,true);
        else notice('先在主城训练工人');return;
      }
      if(id==='box'){
        const active=!box;
        clearAim();box=active;$('[data-do=box]').setAttribute('aria-pressed',box);
        if(active)notice('拖动框选单位');
        guide();return;
      }
      if(id==='in'||id==='out'){field.zoom(id==='in'?.79:1.27);return}
      if(['left','right','reset'].includes(id)){field.rotate(id==='right'?1:id==='left'?-1:0);return}
      if(/^g\d$/.test(id)){group(+id.slice(1),e.ctrlKey||e.metaKey||e.shiftKey);return}
      if(/^(hero|unit)-/.test(id)){
        const u=current(+id.split('-')[1]);if(u)select([u],e.shiftKey,id.startsWith('hero'));return;
      }
      if(id.startsWith('make-')){
        const k=id.slice(5),b=buildings().slice().sort((a,b)=>orders.line(a.id).length-orders.line(b.id).length)[0];
        if(!b)return;
        const reason=orders.enqueue(shown,b,k);
        if(reason)notice(reason,true);
        else {
          const wait=PinePilot.training(shown,b,k);
          notice(names[k]+' 已加入队列'+(wait?' · '+wait:''));
        }
        refresh();return;
      }
      if(id.startsWith('drop-')){
        const b=buildings()[0];if(b)orders.cancel(b.id,+id.split('-')[1]);refresh();return;
      }
      if(id==='hold'){issue(squad().map(u=>['hold',u.id]),null,'原地待命');return}
      if(id==='recall'){
        const hero=squad().find(u=>u.level);
        if(!hero)return;
        const reason=PinePilot.recall(shown,hero);
        if(reason)notice(reason,true);
        else issue([['recall',hero.id]],hero,'开始回城');
        return;
      }
      if(id===aim)clearAim();
      else{
        const skill=Pine.spells[id];
        const reason=skill?validate(id):'';
        if(reason){notice(reason,true);return}
        clearAim();aim=id;$('.pf-surface').classList.add('aim');
      }
      refresh();
    }
    on(root,'click',e=>{
      const btn=e.target.closest('[data-do]');if(btn)command(btn.dataset.do,e);
    });
    on(speed,'change',()=>{config.speed=+speed.value;speed.blur()});
    on(document,'keydown',e=>{
      if(e.defaultPrevented||e.repeat||ended||failed||e.altKey)return;
      const k=e.key.toLowerCase();
      if(k==='escape'){
        if(menu)resume();
        else if(aim||box){clearAim();refresh()}
        else openMenu();
        e.preventDefault();return;
      }
      if(menu||e.target.closest('input,select,[contenteditable],.sound-panel'))return;
      if(/^[1-5]$/.test(k)){e.preventDefault();group(+k,e.ctrlKey||e.metaKey||e.shiftKey);return}
      if(e.ctrlKey||e.metaKey)return;
      const id=({' ':'pause',f1:'worker',f2:'army',f3:'air',f4:'flak',h:'home','+':'in','=':'in','-':'out','[':'left',']':'right'})[k]||hot[k];
      if(id){e.preventDefault();command(id,e)}
    });
    on(document,'visibilitychange',()=>{
      if(document.hidden&&!ended&&!menu&&!paused)pause(true);
    });
    function alerts(prev,s){
      const raid=s.tick-raidTick>=160&&PinePilot.airRaid(prev,s);
      if(raid){
        raidTick=focusTick=s.tick;
        const ready=s.units.some(u=>isOwn(u)&&types[u.kind].antiAir);
        const tip=ready?(hasTouch?'点此定位，再选「防空」':'点击定位 · F4 防空'):'弓手可对空';
        notice(names[raid.kind]+' 来袭 · '+tip,true,raid,4300);
        field.ping(raid,true);
      }
      for(const b of s.buildings){
        if(!isOwn(b))continue;
        const old=prev.buildings.find(o=>o.id===b.id);
        if(!old)continue;
        if(old.left&&!b.left&&s.tick-raidTick>40)notice(names[b.kind]+' 已完工',false,b);
        if(old.hp>b.hp&&s.tick-focusTick>70){
          focusTick=s.tick;notice(names[b.kind]+' 正遭攻击　·　点击定位',true,b,4400);field.ping(b,true);
        }
      }
      for(const b of prev.buildings){
        if(isOwn(b)&&!s.buildings.some(o=>o.id===b.id))notice(names[b.kind]+' 被摧毁',true,b,4300);
      }
    }
    // Ask for the next decision while the prior second is being drawn.
    // If the worker is late, freeze the clock at the decision boundary.
    let program,reply,failed=false;
    function stopGuest(){
      if(signal.aborted)return;
      program?.close();failed=true;paused=true;menu=true;audio?.play(false);
      dialog('<h2>自选 AI 已停止</h2><p>程序未按时返回有效指令，本局不计胜负。检查文件格式和每次决策的用时。</p><div>'+
        button('again','重试')+button('lobby','重选对手')+'</div>');
    }
    async function think(){
      try{
        if(!program)program=await connect(config.source);
        if(signal.aborted){program.close();return}
        reply=await program.decide(battle.observation());
        if(!Array.isArray(reply)||reply.some(c=>!Array.isArray(c)||c.some(v=>typeof v!=='string'&&!Number.isFinite(v))))
          stopGuest();
      }catch{stopGuest()}
    }
    function tick(now){
      const dt=then?Math.min(.16,(now-then)/1000):0;
      then=now;
      if(!paused&&!ended&&dt>0){
        const dest=time+dt*Pine.HZ*config.speed;
        if(dest>frames.length-1&&!battle.log&&(!custom||reply)){
          const rejected=battle.advance(reply);
          if(custom&&!battle.log){reply=null;think()}
          if(rejected.length)notice('指令未生效，目标或资源已变化',true);
        }
        time=Math.min(dest,frames.length-1);
        const n=Math.floor(time);
        if(n!==frame||time<1&&lastChange<0){
          for(let i=frame+1;i<=n;i++)alerts(frames[i-1],frames[i]);
          frame=n;shown=frames[n];lastChange=n;refresh();
        }
      }
      if(noticeUntil&&now>noticeUntil){noticeUntil=0;$('.pf-notice').hidden=true}
      field.render(time,now,dt,dirty);
      dirty=false;
      audio?.frame(frames,time,field.view,!paused,config.speed);
      // Only keep recent projected frames. The accepted order log is enough
      // to reconstruct the full match and both viewpoints after the result.
      while(released<frame-35)frames[released++]=null;
      if(battle.log&&time===frames.length-1){
        if(battle.log.result.reason==='elimination'){
          ended=true;paused=true;
          stopFall=PineWatch.settle(time,t=>field.render(t,performance.now(),0,true),finish);
        }else finish();
        return;
      }
      raf=requestAnimationFrame(tick);
    }
    let released=1;
    if(custom)think();
    audio?.frame(frames,0,field.view,false);
    audio?.play(true);
    refresh();raf=requestAnimationFrame(tick);
    return ()=>{stopFall?.();abort.abort();clearTimeout(recovery);program?.close();cancelAnimationFrame(raf);field.dispose()};
  }
  return {mount};
})();
