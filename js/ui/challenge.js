'use strict';

// A puzzle changes one option on a house bot. The regular match referee and
// replay engine determine the outcome, including for shared attempts.
const PinePuzzle=(()=>{
  const bots=typeof module==='undefined'?Bots:require('../core/bots');
  const missions=[
    {size:'medium',seed:52,bot:'starter',zh:'双湖',en:'Lakes',biome:1},
    {size:'large',seed:52,bot:'starter',zh:'河谷',en:'Valley',biome:2},
    {size:'small',seed:51,bot:'starter',zh:'林地',en:'Woods',biome:0}
  ].map(m=>({...m,href:'matches7/'+[m.size,m.seed,m.bot,'kestrel'].join('-')+'.html'}));
  function options(m) {
    const base=bots.parameters(m.bot);
    return Object.entries(bots.duellists[m.bot].space).flatMap(([key,choices])=>
      choices.filter(v=>v!==base[key]).map(v=>({key,value:v,old:base[key],id:key+'-'+v})));
  }
  function parse(hash) {
    const [,size,key]=/^#(small|medium|large)(?:-([a-z]+-\d+))?$/.exec(hash)||[];
    const m=missions.find(o=>o.size===size)||missions[0];
    return {m,choice:options(m).find(o=>o.id===key)};
  }
  function setup(m,choice) {
    const option=choice&&options(m).find(o=>o.id===choice.id);
    if(choice&&!option)throw Error('Invalid tactic');
    return {size:m.size,seed:m.seed,players:[m.bot,'kestrel'],params:[option?{[option.key]:option.value}:{},{}]};
  }
  function summary(frames) {
    const last=frames.at(-1);
    const departure=frames.find(s=>s.units.some(u=>u.side===0&&u.kind!=='worker'&&u.order[0]==='march'));
    return {buildings:last.teams.map(t=>t.buildings),march:departure?.tick,
      lastFarm:last.buildings.length===1&&last.buildings[0].side===0&&last.buildings[0].kind==='farm'};
  }
  return {missions,options,parse,setup,summary};
})();
if(typeof module!=='undefined')module.exports=PinePuzzle;
else startPuzzle();

function startPuzzle(){
  setPineIcon();
  const {missions,options,parse,setup,summary}=PinePuzzle;
  const $=q=>document.getElementById(q),seek=$('scrub');
  const audio=PineAudio.mount(document.querySelector('.pine-audio'),seek);
  const clock=n=>[Math.floor(n/600),Math.floor(n/10)%60].map(i=>String(i).padStart(2,'0')).join(':');
  const animate=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const web=location.protocol==='http:'||location.protocol==='https:';
  const initial=parse(location.hash),base=new Map(),solved=new Set();
  let english=new URLSearchParams(location.search).get('lang')==='en';
  let mission=initial.m, selected, applied, match, clip, stats, winner, tick, raf, previous, running=false, busy=false;
  const t=(zh,en)=>english?en:zh;
  const team=()=>mission.bot==='starter'?t('新兵','Starter'):t('堡垒','Bastion');
  const label=key=>({workers:t('矿工目标','Miners'),wave:t('集结人数','Attack group'),bows:t('弓手配额','Archers')})[key];
  const advice=key=>({
    workers:t('多派矿工能增加收入，也会占用前期人口。','More miners bring in gold but take up early supply.'),
    wave:t('小队能更早出发，大队能集中火力。','Small groups march sooner. A larger force hits harder.'),
    bows:t('提高弓手配额能增加远程火力，前排也会更薄。','More archers add range but leave fewer troops in front.')
  })[key];
  const hash=()=> '#'+mission.size+(applied?'-'+applied.id:'');
  function address(){
    const url=new URL(location.href);
    url.search=t('','?lang=en');
    url.hash=hash();
    return url.href;
  }
  function paint(continuous=false){
    clip.draw(tick);
    audio.frame(clip.frames,tick,clip.camera,continuous);
    seek.value=Math.floor(tick);
    seek.style.setProperty('--progress',100*tick/clip.end+'%');
    const now=clock(tick);
    if($('now').textContent!==now)$('now').textContent=now;
  }
  function frame(time){
    if(!previous||time-previous>=1000/30){
      if(previous)tick=Math.min(clip.end,tick+Math.min(200,time-previous)*Pine.HZ/1000);
      previous=time;
      paint(true);
      if(tick===clip.end){play(false,true);return;}
    }
    raf=requestAnimationFrame(frame);
  }
  function play(on,ending=false){
    cancelAnimationFrame(raf);
    previous=0; running=on;
    const active=on&&!document.hidden&&!!clip;
    audio.play(active,ending);
    $('toggle').classList.toggle('paused',!running);
    $('toggle').setAttribute('aria-label',running?t('暂停','Pause'):t('播放','Play'));
    if(active)raf=requestAnimationFrame(frame);
  }
  $('focus').onclick=$('toggle').onclick=()=>{
    if(busy||!clip)return;
    if(tick===clip.end)tick=0;
    play(!running);
  };
  seek.oninput=()=>{if(!busy){tick=Number(seek.value);previous=0;paint();}};
  document.addEventListener('visibilitychange',()=>play(running));
  const change=o=>label(o.key)+'  '+o.old+' → '+o.value;
  function pick(option){
    selected=option;
    for(const b of $('settings').querySelectorAll('button'))
      b.setAttribute('aria-pressed',b.dataset.choice===option?.id);
    const repeat=option&&option.id===applied?.id;
    $('fight').disabled=!option||busy;
    $('fight').textContent=busy?t('正在对战…','Playing…'):repeat?t('重播这局','Replay match'):t('开始对战','Run match');
    $('plan').textContent=option?advice(option.key):t('点一个数字替换原值。拆掉对手全部建筑获胜。','Pick a new value. Destroy every enemy building to win.');
    $('export').disabled=!repeat||busy;
    $('share').disabled=!!option&&!repeat;
    $('reset').disabled=!applied&&!selected;
    $('feedback').textContent='';
  }
  function controls(){
    $('settings').replaceChildren();
    const choices=options(mission);
    for(const key of ['workers','wave','bows']){
      const row=document.createElement('div'),title=document.createElement('span');
      title.textContent=label(key);
      row.append(title);
      const values=choices.filter(o=>o.key===key);
      const old=document.createElement('b');
      old.textContent=t('原值 ','Was ')+values[0].old;
      row.append(old);
      for(const o of values){
        const button=document.createElement('button');
        button.dataset.choice=o.id;
        button.textContent=o.value;
        button.setAttribute('aria-label',change(o));
        button.onclick=()=>pick(o);
        row.append(button);
      }
      $('settings').append(row);
    }
    pick(selected);
  }
  function report(){
    const before=base.get(mission), won=winner===0;
    const verdict=won?t('翻盘成功','Victory'):winner<0?t('平局','Draw'):t('红隼获胜','Kestrel wins');
    $('caption').textContent=applied?change(applied):t('原局回放','Original match');
    $('verdict').textContent=clock(clip.end)+'　'+verdict;
    $('backbrief').classList.toggle('won',won);
    $('tally').textContent=t('剩余建筑','Buildings left')+'　'+stats.buildings.join(' : ');
    const note=$('insight');
    if(!applied)note.textContent=mission.size==='medium'?
      t('两边的主城都被攻破了。红隼还剩三座矿站，新兵的最后一座建筑却先倒了。',
        'Both keeps fell. Kestrel still had three mining camps when Starter lost its last building.'):
      t('蓝方的建筑全被拆毁了。换个打法，看看能不能保住最后一座。',
        'Blue lost every building. Try a different tactic to save the last one.');
    else{
      const move=before.march!=null&&stats.march!=null&&before.march!==stats.march?
        t('首次出兵 ','First march ')+clock(before.march)+' → '+clock(stats.march)+t('。','. '):'';
      note.textContent=move+(stats.lastFarm?
        t('两座主城都没了，蓝方靠最后一间农舍赢下这局。','Both keeps fell. One blue farm survived to win the game.'):
        won?t('换张地图再试。对手没变，但行军距离变了。','Try another map. Same opponent, different distances.'):
        t('试试另一个数字。地图、对手和其他设置都保持不变。','Try a different number. The map, opponent and other settings stay fixed.'));
    }
    const link=applied?PineLab.link(match):'';
    $('full').href=mission.href+PineWatch.bookmark(link,clip.start,-1);
    $('share').textContent=applied?t('复制战报链接','Copy result'):t('复制挑战链接','Copy puzzle');
    for(const b of document.querySelectorAll('[data-map]')){
      b.classList.toggle('solved',solved.has(b.dataset.map));
      b.setAttribute('aria-pressed',b.dataset.map===mission.size);
    }
  }
  function translate(){
    document.documentElement.lang=t('zh-CN','en');
    for(const el of document.querySelectorAll('[data-en]')){
      el.dataset.zh??=el.textContent;
      el.textContent=t(el.dataset.zh,el.dataset.en);
    }
    $('blue').textContent=team();
    $('enter').hash=english?'english':'';
    for(const a of document.querySelectorAll('header a'))
      a.href='index.html'+t('','?lang=en')+'#'+mission.size;
    audio.language(english);
    controls();if(clip)report();
    $('duel').href='play.html?map='+mission.size+'&seed='+mission.seed+'&bot=kestrel';
    if(web&&clip)history.replaceState(null,'',address());
  }
  function reveal(){
    const screen=$('focus');
    if(screen.getBoundingClientRect().top<0)
      screen.closest('.theater').scrollIntoView({block:'start',behavior:animate?'smooth':'instant'});
  }
  function run(m,option){
    if(busy)return;
    busy=true;
    play(false);
    $('fight').textContent=t('正在对战…','Playing…');
    $('feedback').textContent='';
    document.querySelector('main').inert=true;
    document.querySelector('main').setAttribute('aria-busy','true');
    requestAnimationFrame(()=>setTimeout(()=>{
      try{
        const config=setup(m,option);
        const simulate=q=>Bots.demo(q.seed,q.players,q.size,q.params);
        // The original game uses exactly the same rules as a new attempt.
        const log=simulate(config);
        clip?.destroy();
        clip=preview($('screen'),log);
        match=config;mission=m;selected=applied=option;
        winner=log.result.winner;
        stats=summary(clip.frames);
        if(!option)base.set(m,stats);
        else if(!base.has(m))base.set(m,summary(PineWatch.record(simulate(setup(m))).frames));
        if(winner===0)solved.add(m.size);
        tick=clip.start;
        clip.follow(tick);
        seek.max=clip.end;
        $('duration').textContent=clock(clip.end);
        seek.disabled=$('toggle').disabled=false;
        busy=false;
        translate();paint();play(animate);
        reveal();
      }catch(err){
        console.error(err);
        $('feedback').textContent=t('开局失败，请重新加载页面。','Could not start this match. Reload the page to try again.');
      }finally{
        busy=false;
        document.querySelector('main').inert=false;
        document.querySelector('main').removeAttribute('aria-busy');
      }
    },0));
  }
  $('language').onclick=()=>{english=!english;translate();play(running);};
  $('fight').onclick=()=>{
    if(selected&&selected.id===applied?.id){tick=clip.start;paint();play(true);reveal();}
    else if(selected)run(mission,selected);
  };
  $('reset').onclick=()=>run(mission);
  $('share').hidden=!web;
  $('share').onclick=async()=>{
    const url=address();
    try{
      await navigator.clipboard.writeText(url);
      $('feedback').textContent=t('已复制链接','Link copied');
    }catch{window.prompt(t('复制链接','Copy link'),url);}
  };
  $('export').onclick=()=>{
    if(!applied||selected?.id!==applied.id)return;
    const source=Bots.entry(mission.bot,match.params[0]);
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
    a.download=mission.bot+'-'+applied.id+'.bot.js';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    $('feedback').textContent=t('参赛前请按指南改名。','Rename the file before entering.');
  };
  for(const [i,b] of document.querySelectorAll('[data-map]').entries()){
    const m=missions[i];
    drawValley(b.querySelector('canvas'),false,m.biome);
    b.onclick=()=>run(m);
  }
  const sky=()=>drawValley($('sky'));
  sky();addEventListener('resize',sky);
  addEventListener('hashchange',()=>{
    const {m,choice}=parse(location.hash);
    run(m,choice);
  });
  translate();
  run(initial.m,initial.choice);
}
