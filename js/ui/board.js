'use strict';

const {readFileSync}=require('node:fs');
const {join}=require('node:path');

// Packed into the page so that the tournament needs no framework or API.
function start(data) {
  window.setPineIcon?.();
  const $=selector=>document.querySelector(selector);
  const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;');
  const maps=['small','medium','large'];
  const players=new Map(data.players.map(p=>[p.id,p]));
  const labels=new Map([
    ['rush',['疾风','Rush']],['forge',['铁砧','Forge']],['flank',['游隼','Flank']],
    ['kestrel',['红隼','Kestrel']],['bastion',['堡垒','Bastion']],['starter',['新兵','Starter']],
    ['ember',['赤矛','Ember']],['tide',['潮汐','Tide']]
  ]);
  const exhibitions=data.games.filter(g=>g.exhibition);
  let english=new URLSearchParams(location.search).get('lang')==='en';
  let size=maps.includes(location.hash.slice(1))?location.hash.slice(1):location.hash==='#flyby'?'large':'medium';
  let type='', player='', seed='', exhibitionMap='', page=0, matches=[];
  const t=(zh,en)=>english?en:zh;
  const name=id=>{
    const p=players.get(id);
    return esc((!p || p.house && english) && labels.get(id)?.[+english] || p?.name || id);
  };
  const clock=n=>[Math.floor(n/600),Math.floor(n/10)%60].map(i=>String(i).padStart(2,'0')).join(':');
  function icon(id) {
    const symbol=id==='kestrel'?'hawk':id==='bastion'?'castle':id==='ember'?'spear':id==='tide'?'wave':'flag';
    return '<svg class="avatar" aria-hidden="true"><use href="#'+symbol+'"/></svg>';
  }
  let clip=null,book,tick=0,running=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  let previous=0,raf=0,loading=0,visible=true,heroTick=-1;
  const stage=$('#screen'),field=$('#focus'),seek=$('#scrub');
  const audio=typeof PineAudio==='undefined'?null:PineAudio.mount($('.pine-audio'),seek);
  audio?.language(english);
  const sides=[...document.querySelectorAll('.fixture>div')].map((el,i)=>({
    bar:el.querySelector('meter'),pop:el.querySelector('.population'),count:el.querySelector('.build-count'),
    roster:$('#heroes').children[i*2],cast:$('#focus .'+el.className)
  }));
  const mapName=(key=size,short=false)=>t(['林地','双湖','河谷'][maps.indexOf(key)],
    (short?['Woods','Lakes','Valley']:['Woodlands','Twin Lakes','River Valley'])[maps.indexOf(key)]);
  const eventType=g=>g.exhibition?'exhibition':g.challenge?'challenge':'ranked';
  const eventLabel=g=>g.exhibition?t('表演赛','Showcase'):g.challenge?t('挑战赛','Duel'):t('排位赛','Ranked');
  function ranking() {
    const rows=data.boards[size]||[];
    $('#standings').innerHTML=rows.map(r=>{
      const duel=r.duel?
        `<button class="duel-score" data-id="${esc(r.id)}" title="${t('查看与红隼的交手','Show Kestrel duels')}" data-cleared="${!!r.cleared}">${r.cleared?'✓ ':''}${esc(r.duel.points)}</button>`:'—';
      return `<tr><td><b${r.rank===1?' data-top':''}>${esc(r.rank)}</b></td>
        <td><button class="bot" data-id="${esc(r.id)}" title="${t('查看比赛','Show matches')} · ${name(r.id)}">
        ${icon(r.id)}<span>${name(r.id)}</span></button></td>
        <td>${esc(r.wins)}</td><td>${esc(r.draws)}</td><td>${esc(r.losses)}</td><td>${esc(r.points)}</td><td>${duel}</td></tr>`;
    }).join('');
    const duels=matches.filter(g=>g.challenge);
    const draws=duels.filter(g=>g.winner===-1).length;
    const wins=duels.filter(g=>g.winner!==-1 && [g.blue,g.red][g.winner]==='kestrel').length;
    const losses=duels.length-wins-draws;
    $('#challenge-summary').textContent=t(`${wins} 胜　${draws} 平　${losses} 负`,`${wins} W　${draws} D　${losses} L`);
    $('#challenge').disabled=!duels.length;
    $('#ladder').scrollTop=0;
  }

  const spells={cleave:['裂地斩','Cleave'],storm:['雷陨','Storm'],mend:['星雨','Mend'],sanctuary:['星界','Sanctuary']};
  function showHeroes(frame) {
    const heroes=frame.units.filter(u=>u.level);
    sides.forEach(({roster,cast},side)=>{
      const team=frame.teams[side];
      roster.firstElementChild.textContent=team.hp?(team.tier===2?'II':'I'):'–';
      roster.querySelector('small').hidden=heroes.some(u=>u.side===side);
      for (const b of roster.querySelectorAll('button')) {
        const hero=heroes.find(u=>u.kind===b.dataset.kind && u.side===side);
        b.hidden=!hero;
        if (!hero) continue;
        b.dataset.id=hero.id;
        b.setAttribute('aria-pressed',clip.target?.id===hero.id);
        b.querySelector('b').textContent=hero.level;
        b.style.setProperty('--life',hero.hp/hero.maxHp*100+'%');
        b.classList.toggle('powered',hero.maxMana!=null);
        if (hero.maxMana) b.style.setProperty('--mana',hero.mana/hero.maxMana*100+'%');
        b.title=t('跟随英雄','Follow hero')+' · '+hero.hp+'/'+hero.maxHp+' HP · '+hero.xp+' XP'+
          (hero.maxMana?' · '+hero.mana+'/'+hero.maxMana+' MP':'');
      }
      const active=frame.effects.filter(e=>e.side===side);
      cast.hidden=!active.length;
      if (active.length) cast.textContent=active.map(e=>t(...spells[e.skill])).join(' + ');
    });
  }
  function paint(force=false,continuous=false) {
    if(clip.pass&&(tick<clip.pass.tick-9||tick>clip.pass.tick+18)){
      clip.follow(tick);camera();
    }
    const frame=clip.draw(tick,continuous);
    if(clip.following&&!clip.target){
      const zoom=Number(clip.zoom.toFixed(1))+'×';
      if($('#zoom').textContent!==zoom)$('#zoom').textContent=zoom;
    }
    audio?.frame(clip.frames,tick,clip.camera,continuous);
    book?.update(frame,clip.target?.id,english,force);
    if (!$('#heroes').hidden && frame.tick!==heroTick) {
      showHeroes(frame);
      heroTick=frame.tick;
    }
    sides.forEach(({bar,pop,count},side)=>{
      const team=frame.teams[side];
      if (!bar.hidden) {
        bar.value=team.hp;
        bar.title=bar.value+' / '+bar.max;
      } else {
        const supply=team.pop+'/'+team.cap;
        if (pop.textContent!==supply) pop.textContent=supply;
        if (count.textContent!==String(team.buildings)) count.textContent=team.buildings;
      }
    });
    seek.value=Math.floor(tick);
    seek.style.setProperty('--progress',100*tick/clip.end+'%');
    const now=clock(tick);
    if($('#now').textContent!==now) {
      $('#now').textContent=now;
      seek.setAttribute('aria-valuetext',now);
    }
    $('#finished').hidden=tick<clip.end;
  }
  function result(game) {
    if (game.reason==='timeout') return t('超时平局','Time limit draw');
    if (game.reason==='elimination') return game.winner===-1?t('同时全灭','Mutual defeat'):t('摧毁全部建筑','Elimination');
    if (game.winner===-1) return t('平局','Draw');
    return game.reason==='base'?t('主城被摧毁','Base destroyed'):t('战力决胜','Points');
  }
  function nextFrame(time) {
    if (previous && time-previous<1000/30) { raf=requestAnimationFrame(nextFrame); return; }
    if (previous) tick=Math.min(clip.end,tick+Math.min(time-previous,200)*Pine.HZ/1000);
    previous=time;
    paint(false,true);
    if (tick===clip.end) { running=false; audio?.play(false,true); updatePlayback(); }
    else raf=requestAnimationFrame(nextFrame);
  }
  function updatePlayback() {
    cancelAnimationFrame(raf);
    const label=running?t('暂停','Pause'):t('播放','Play');
    const button=$('#toggle');
    button.title=label;
    button.setAttribute('aria-label',label);
    button.classList.toggle('paused',!running);
    previous=0;
    const active=!!clip && running && visible && !document.hidden;
    audio?.play(active);
    if (active) raf=requestAnimationFrame(nextFrame);
  }
  function showGame() {
    const {href,log}=data.clips[size];
    const game=matches.find(g=>g.href===href);
    $('#blue').innerHTML=name(game.blue);
    $('#red').innerHTML=name(game.red);
    $('#event').textContent=eventLabel(game)+'  #'+game.seed;
    $('#heroes').hidden=log.version<5;
    heroTick=-1;
    $('#full').href=href;
    $('#lab-link').href=href+'#lab';
    $('#duration').textContent=clock(game.tick);
    const winner=game.winner===-1?t('平局','Draw'):name(log.players[game.winner])+t(' 获胜',' wins');
    const reason=result(game);
    $('#finished').innerHTML=game.reason==='timeout'||winner===reason?reason:winner+' · '+reason;
    for (const {bar,pop,count} of sides) {
      bar.hidden=log.version>=4;
      pop.parentElement.hidden=!bar.hidden;
      pop.title=t('人口（含训练中） / 上限','Population including trainees / capacity');
      count.title=t('建筑（含地基）','Buildings including foundations');
    }
  }
  function gallery(config={}){
    if(!clip)return;
    const was=running;
    running=false;updatePlayback();
    PineGallery.open({rules:clip.rules,english,...config,onClose(){running=was;updatePlayback()}});
  }
  $('#models').onclick=()=>gallery();
  function loadGame() {
    $('#models').disabled=true;
    pointers.clear();
    field.classList.remove('dragging');
    clip?.destroy();
    clip=null;
    book=null;
    $('#codex').inert=true;
    camera();
    updatePlayback();
    clearTimeout(loading);
    $('#now').textContent='--:--';
    seek.style.setProperty('--progress','0%');
    seek.value=0;
    seek.disabled=$('#toggle').disabled=$('#highlight').disabled=$('#skill').disabled=$('#air').disabled=true;
    for (const {roster,cast} of sides) {
      cast.hidden=true;
      roster.firstElementChild.textContent='';
      roster.querySelector('small').hidden=false;
      for (const b of roster.querySelectorAll('button')) b.hidden=true;
    }
    $('#finished').hidden=true;
    $('#loading').textContent=t('正在绘制战场…','Drawing the battlefield…');
    $('#loading').hidden=false;
    // Let the new map and its heading paint before simulating a full game.
    loading=setTimeout(()=>{
      try {
        const {log}=data.clips[size];
        clip=preview(stage,log);
        $('#models').disabled=false;
        book=window.PineCodex.mount($('#codex'),{
          version:log.version,rules:clip.rules,icon:clip.icon,gallery,
          select(id){focus(id);returnToMap();},returnToMap
        });
        $('#codex').inert=false;
        tick=clip.start;
        if(/^#models(\/\w+)?$/.test(location.hash)&&!document.querySelector('dialog.sculpture[open]'))gallery({kind:location.hash.split('/')[1]});
        clip.follow(tick);
        seek.max=clip.end;
        seek.disabled=$('#toggle').disabled=false;
        $('#highlight').disabled=!clip.highlights.length;
        $('#skill').disabled=!clip.casts.length;
        $('#air').hidden=$('#air').disabled=!clip.flights.length;
        if(location.hash==='#flyby'&&clip.flights.length)airshot(PineWatch.lead(clip.flights));
        camera();
        paint();
        $('#loading').hidden=true;
        updatePlayback();
      } catch(err) {
        $('#loading').textContent=t('请打开完整回放','Open the full replay');
        console.error(err);
      }
    },40);
  }
  $('#toggle').onclick=()=>{
    if (!clip) return;
    if (tick===clip.end) tick=0;
    running=!running;
    updatePlayback();
  };
  seek.oninput=()=>{
    tick=Number(seek.value);
    previous=0;
    paint();
  };
  $('#highlight').onclick=()=>{
    const points=clip.highlights;
    tick=Math.max(0,(points.find(h=>h.tick>tick+24)||points[0]).tick-20);
    clip.follow(tick);
    camera();
    paint();
    updatePlayback();
  };
  $('#skill').onclick=()=>{
    const {casts,target}=clip;
    const current=target?.skill && tick>=target.tick-4 && tick<target.tick+13;
    const next=(current?casts[casts.indexOf(target)+1]:casts.find(e=>e.tick>=tick)) || casts[0];
    tick=Math.max(0,Math.min(clip.end,next.tick+(running?-4:2)));
    clip.follow(tick,next);
    camera();
    paint(true);
    updatePlayback();
  };
  function airshot(shot) {
    tick=Math.max(0,shot.tick-(running?9:1));
    clip.flyby(shot);
  }
  $('#air').onclick=()=>{
    const {flights,pass}=clip;
    const next=pass&&tick>=pass.tick-10&&tick<=pass.tick+15
      ?flights[flights.indexOf(pass)+1]:flights.find(f=>f.tick>tick);
    airshot(next||flights[0]);
    camera();paint(true);updatePlayback();
  };
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.key.toLowerCase()!=='z'||
       e.target.closest('dialog,.sound-panel,select,textarea,input:not([type=range]),[contenteditable]')||
       $('#air').disabled||!visible)return;
    e.preventDefault();$('#air').click();
  });
  $('#heroes').onclick=e=>{
    const b=e.target.closest('[data-kind]');
    if (!clip || !b) return;
    focus(Number(b.dataset.id));
  };
  function focus(id) {
    if (!clip) return;
    clip.follow(tick,{id});
    camera();
    paint(true);
  }
  const returnToMap=()=>$('.theater').scrollIntoView({block:'center'});
  $('#guide').onclick=()=>$('#codex').scrollIntoView({block:'start'});

  const pointers=new Map();
  let anchor,dragged=false;
  function camera() {
    const zoom=clip?.zoom??1;
    const href=data.clips[size].href;
    $('#full').href=clip?.pass?href+PineWatch.bookmark('',clip.pass.tick-9,-1,clip.pass):href;
    $('#fit').setAttribute('aria-pressed',zoom===1);
    $('#follow').setAttribute('aria-pressed',!!clip?.following);
    for (const b of $('#heroes').querySelectorAll('[data-kind]'))
      b.setAttribute('aria-pressed',clip?.target?.id===Number(b.dataset.id));
    $('#follow').disabled=$('#fit').disabled=!clip;
    $('#minus').disabled=zoom<=1;
    $('#plus').disabled=!clip||zoom>=clip.limit;
    $('#zoom').textContent=Number(zoom.toFixed(1))+'×';
    field.classList.toggle('zoomed',zoom>1);
  }
  function move(factor,from,to) {
    if (!clip) return;
    const before=clip.zoom, auto=clip.following;
    clip.move(factor,from,to);
    if (before!==clip.zoom || auto) camera();
  }
  $('#fit').onclick=()=>move(0);
  $('#follow').onclick=()=>{clip.follow(tick);camera();};
  $('#minus').onclick=()=>move(1/1.5);
  $('#plus').onclick=()=>move(1.5);
  function point(clientX,clientY) {
    const r=field.getBoundingClientRect();
    return {x:(clientX-r.left)/r.width,y:(clientY-r.top)/r.height};
  }
  field.addEventListener('wheel',e=>{
    if (!clip || !e.deltaY || (!e.ctrlKey && clip.zoom===1 && e.deltaY>0)) return;
    e.preventDefault();
    const dy=e.deltaY*(e.deltaMode?18:1);
    move(Math.exp(Math.max(-.5,Math.min(.5,-dy*(e.ctrlKey ? .012 : .003)))),point(e.clientX,e.clientY));
  },{passive:false});
  // The viewer handles its own taps. Keep the browser from interpreting
  // the end of a pinch as a tap or a fling into the controls below it.
  field.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
  function gesture() {
    const [a,b=a]=pointers.values();
    const x=(a.clientX+b.clientX)/2,y=(a.clientY+b.clientY)/2;
    return {x,y,d:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))};
  }
  field.onpointerdown=e=>{
    if (!clip || e.button!==0 || pointers.size===2) return;
    field.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,e);
    dragged=pointers.size>1;
    anchor=gesture();
  };
  field.onpointermove=e=>{
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId,e);
    const g=gesture();
    if (!dragged && Math.hypot(g.x-anchor.x,g.y-anchor.y)<4) return;
    dragged=true;
    field.classList.add('dragging');
    move(g.d/anchor.d,point(anchor.x,anchor.y),point(g.x,g.y));
    anchor=g;
  };
  field.onpointerup=field.onpointercancel=field.onlostpointercapture=e=>{
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size) anchor=gesture();
    else {
      field.classList.remove('dragging');
      if (!dragged && e.type==='pointerup') {
        const picked=clip?.pick(tick,e.clientX,e.clientY);
        if (picked&&clip.target?.id!==picked.id) focus(picked.id);
        else $('#toggle').click();
      }
    }
  };
  document.addEventListener('visibilitychange',updatePlayback);
  const onscreen=new Set([stage]);
  const visibility=new IntersectionObserver(entries=>{
    for (const e of entries) if (e.isIntersecting) onscreen.add(e.target); else onscreen.delete(e.target);
    if (visible!==!!onscreen.size) { visible=!!onscreen.size;updatePlayback(); }
  });
  visibility.observe(stage);
  visibility.observe($('#codex'));
  function historyRows() {
    const exhibition=type==='exhibition';
    const pool=exhibition?exhibitions.filter(g=>!exhibitionMap||g.size===exhibitionMap):matches;
    const filtered=pool.filter(g=>(!type||eventType(g)===type) &&
      (!player || player===g.blue || player===g.red) && (!seed || String(g.seed)===seed));
    const pageSize=exhibition?Math.max(1,filtered.length):10;
    const count=Math.ceil(filtered.length/pageSize);
    page=Math.min(Math.max(0,count-1),Math.max(0,page));
    $('#map-caption').textContent=exhibition?t('赤矛 vs 潮汐','Ember vs Tide'):mapName();
    $('.headings span').textContent=exhibition?t('地图','Map'):t('赛种','Event');
    $('#replay-count').textContent=filtered.length;
    $('#no-games').hidden=filtered.length>0;
    $('#list').innerHTML=filtered.slice(page*pageSize,(page+1)*pageSize).map(g=>{
      const team=(id,side)=>'<span class="'+(side?'red':'blue')+'">'+name(id)+(g.winner===side?'<b>'+t('胜','W')+'</b>':'')+'</span>';
      const reason=result(g);
      return `<a class="match" href="${esc(g.href)}">
        <span class="${g.exhibition?'showcase':g.challenge?'duel':''}">${exhibition?mapName(g.size,true):eventLabel(g)}</span>
        <small>#${esc(g.seed)}</small>${team(g.blue,0)}<i class="vs">${g.winner===-1?t('平','='):'VS'}</i>${team(g.red,1)}
        <span class="reason">${reason}</span><time>${clock(g.tick)}</time><strong><i class="play"></i> ${t('回放','Replay')}</strong></a>`;
    }).join('');
    $('#pager').hidden=count<=1;
    $('#page').textContent=(page+1)+' / '+count;
    $('#prev').disabled=page===0;
    $('#next').disabled=page+1>=count;
  }

  function showMatches(jump=false) {
    $('#type').value=type;
    $('#player').value=player;
    $('#seed').value=seed;
    $('#player').hidden=type==='exhibition';
    $('#match-map').hidden=type!=='exhibition';
    $('#match-map').value=exhibitionMap;
    page=0;
    historyRows();
    if (jump) $('#replays').scrollIntoView();
  }

  function render() {
    document.documentElement.lang=t('zh-CN','en');
    $('#command-link').href='play.html?map='+size;
    $('#face-kestrel').href='play.html?map='+size+'&bot=kestrel';
    if($('#puzzle-link'))$('#puzzle-link').href='challenge.html'+t('','?lang=en')+'#'+size;
    if($('#farm-link'))$('#farm-link').href='farm.html'+t('','?lang=en');
    $('#enter').hash=t('','english');
    document.title=mapName()+t(' · 松谷前线 AI 公开赛',' · Pinefront AI Open');
    for (const el of document.querySelectorAll('[data-en]')) {
      el.dataset.zh??=el.textContent;
      el.textContent=t(el.dataset.zh,el.dataset.en);
    }
    updatePlayback();
    $('#player').innerHTML='<option value="">'+t('全部选手','All players')+'</option>'+
      [...players.keys(),'rush','forge','flank'].map(id=>'<option value="'+esc(id)+'">'+name(id)+'</option>').join('');
    $('#seed').innerHTML='<option value="">'+t('全部种子','All seeds')+'</option>'+
      data.seeds.map(n=>'<option value="'+esc(n)+'">#'+esc(n)+'</option>').join('');
    for (const b of document.querySelectorAll('[data-map]')) b.setAttribute('aria-pressed',b.dataset.map===size);
    // Interleave opponents so six mirrored games never bury the next pairing.
    const groups=new Map();
    for (const game of data.games.filter(g=>g.size===size)) {
      const key=[game.blue,game.red].sort().join('/');
      if(!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(game);
    }
    const priority=g=>g.exhibition?2:g.challenge?1:0;
    const pairs=[...groups.values()].sort((a,b)=>priority(b[0])-priority(a[0]));
    matches=Array.from({length:Math.max(0,...pairs.map(g=>g.length))},
      (_,n)=>pairs.map(g=>g[n]).filter(Boolean)).flat();
    showGame();
    ranking();
    showMatches();
  }

  $('#language').onclick=()=>{ english=!english; audio?.language(english); render(); if (clip) {camera();paint();} };
  $('#maps').onclick=e=>{
    const key=e.target.closest('[data-map]')?.dataset.map;
    if (key && key!==size) {
      size=key;
      if (type==='exhibition') exhibitionMap=size;
      location.replace('#'+size);
      render();
      loadGame();
    }
  };
  $('#rules').onclick=()=>$('#scoring').showModal();
  $('#standings').onclick=e=>{
    const btn=e.target.closest('button');
    if (btn) {
      player=btn.dataset.id;
      type=btn.classList.contains('duel-score')?'challenge':'';
      seed='';
      showMatches(true);
    }
  };
  $('#challenge').onclick=()=>{ type='challenge'; player=seed=''; showMatches(true); };
  $('#exhibition')?.addEventListener('click',()=>{
    type='exhibition'; player=seed=exhibitionMap=''; showMatches(true);
  });
  $('#filters').onchange=e=>{
    type=$('#type').value; player=$('#player').value; seed=$('#seed').value;
    if (type==='exhibition') {
      player='';
      exhibitionMap=e.target.id==='type'?size:$('#match-map').value;
    }
    showMatches();
  };
  function turn(n) {
    page+=n;
    historyRows();
    $('#replays').scrollIntoView();
  }
  $('#prev').onclick=()=>turn(-1);
  $('#next').onclick=()=>turn(1);
  for (const {bar} of sides) bar.max=Pine.HP;
  drawValley($('#sky'));
  let resizing;
  addEventListener('resize',()=>{
    cancelAnimationFrame(resizing);
    resizing=requestAnimationFrame(()=>{drawValley($('#sky'));camera();});
  });
  document.querySelectorAll('#maps canvas').forEach((c,i)=>drawValley(c,false,i));
  render();
  loadGame();
}

// Compact icons for the league table.
const art=`<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<symbol id="hawk" viewBox="0 0 32 32">
<path fill="#efb45d" d="M4 3h5V2h5V1h4v1h5v1h5v16h-2v4h-3v3h-3v2h-2v2h-4v-2h-2v-2H9v-3H6v-4H4Z"/>
<path fill="#682a32" d="M6 5h7V4h6v1h7v13h-2v4h-3v2h-3v2h-4v-2h-3v-2H8v-4H6Z"/>
<path fill="#b23837" d="M7 6h9v18h-2v-2h-3v-2H9v-3H7Z"/>
<path fill="#f6713d" d="M8 7h5v2h6v2h3v3h-6v4h-2v2h-4v-2h2v-4h-2v-3H8Z"/>
<path fill="#ffdda2" d="M9 8h3v2h6v1h3v1h-7v-1h-3v-1H9Zm5 9h3v-2h4v2h-2v3h-2v2h-4v-2h2Z"/>
<path fill="#281c28" d="M14 12h8v3h-3v2h-2v-2h-2Z"/><path fill="#fff5cf" d="M17 12h3v1h-3Z"/>
<path fill="#ffbe4d" d="M20 14h4v1h1v3h-1v-1h-4Z"/></symbol>
<symbol id="castle" viewBox="0 0 32 32"><path fill="#60a7ca" d="M3 4h26v14h-2v4h-3v3h-4v3h-2v2h-4v-2h-2v-3H8v-3H5v-4H3Z"/><path fill="#284265" d="M5 6h22v11h-2v4h-3v2h-4v3h-4v-3h-4v-2H7v-4H5Z"/><path fill="#f8e8bb" d="M8 9h4v4h2V9h4v4h2V9h4v7h-2v5h-4v-4h-4v4h-4v-5H8Z"/></symbol>
<symbol id="flag" viewBox="0 0 32 32"><path fill="#efce8b" d="M7 3h3v25H7Z"/><path fill="#60baa1" d="M10 5h16v3h-3v4h3v5H10Z"/><path fill="#d7ffd2" d="M15 9h5v4h-5Z"/></symbol>
<symbol id="spear" viewBox="0 0 32 32">
<path fill="#ff9b4e" d="M2 9h4V6h5V4h10v2h5v3h4v9h-2v4h-3v3h-3v2h-3v2h-6v-2h-3v-2H7v-3H4v-4H2Z"/>
<path fill="#872430" d="M4 11h4V8h5V6h6v2h5v3h4v6h-2v4h-3v3h-4v2h-6v-2H9v-3H6v-4H4Z"/>
<path fill="#f34c33" d="M6 12h3v2h3v3h8v-3h3v-2h3v5h-2v3h-3v2H11v-2H8v-3H6Z"/>
<path fill="#ffe592" d="M15 1h2v3h2v5h2v6h-3v2h5v2h-5v8h-4v-8H9v-2h5v-2h-3V9h2V4h2Z"/>
<path fill="#fffbed" d="M15 5h1v8h-3v-3h2Z"/><path fill="#d5672c" d="M16 10h2v4h-2v1h-1v-2h1Zm0 10h2v6h-2Z"/></symbol>
<symbol id="wave" viewBox="0 0 32 32">
<path fill="#63dad0" d="M3 4h7V2h12v2h7v14h-2v4h-3v3h-3v2h-3v2h-4v-2h-3v-2H8v-3H5v-4H3Z"/>
<path fill="#1a476b" d="M5 6h7V4h8v2h7v11h-2v4h-3v2h-3v2h-6v-2h-3v-2H7v-4H5Z"/>
<path fill="#2698b4" d="M5 17h5v-2h3v-4h2V9h6v4h-2v4h2v2h5v2h-4v2h-3v2h-6v-2h-3v-2H7v-2H5Z"/>
<path fill="#9dfff4" d="M4 16h5v-2h3v-3h2V9h2V7h7v2h2v4h-3v-2h-4v2h-2v3h-3v2H4Zm12 3h3v1h5v2h-7v-1h-1Z"/>
<path fill="#f3fff2" d="M15 9h3V7h5v2h2v2h-3v-1h-7ZM6 10h2v2H6Z"/></symbol>
<symbol id="bolt" viewBox="0 0 16 16"><path fill="currentColor" d="M7 1h6l-4 5h5L4 16l3-7H2Z"/></symbol>
<symbol id="swords" viewBox="0 0 24 24" fill="currentColor">
<path id="blade" d="M1 1h4l12 12 2-2 2 2-3 3 5 5-2 2-5-5-3 3-2-2 2-2L1 5Z"/><use href="#blade" transform="translate(24) scale(-1 1)"/></symbol>
<symbol id="cup" viewBox="0 0 20 20">
<path fill="#cc842e" d="M1 3h18v5h-1v2h-3v2H5v-2H2V8H1Zm2 2v3h3V5Zm11 0v3h3V5ZM8 11h4v4h3v2H5v-2h3Z" fill-rule="evenodd"/>
<path fill="#ffd46c" d="M5 1h10v9h-2v2h-2v4H9v-4H7v-2H5Z M5 15h10v2H5Z"/>
<path fill="#fff6c1" d="M5 1h10v2H5ZM7 4h2v4H7Z"/><path fill="#88502d" d="M4 17h12v2H4z"/></symbol>
<symbol id="book" viewBox="0 0 20 20" fill="currentColor">
<path fill-rule="evenodd" d="M1 3h7v1h4V3h7v13h-7v1H8v-1H1Zm2 2v9h5v1h1V6H8V5Zm14 0h-5v1h-1v9h1v-1h5Z"/></symbol>
<symbol id="flagpole" viewBox="0 0 20 20"><path fill="#edcc87" d="M3 1h2v18H3Z"/><path fill="currentColor" d="M5 3h8v1h5l-2 4 2 4h-5v-1H5Z"/><path fill="#fff7" d="M5 3h7v1H5Z"/></symbol>
<symbol id="people" viewBox="0 0 16 16" fill="currentColor"><path d="M3 2h5v6H3zM1 10h2V9h5v1h2v5H1zM10 4h4v5h-4zM11 10h3v1h2v4h-4v-4h-1z"/></symbol>
<symbol id="fort" viewBox="0 0 16 16" fill="currentColor"><path d="M1 2h3v3h2V2h4v3h2V2h3v6h-1v7h-4v-5H6v5H2V8H1z"/></symbol>
</svg>`;

module.exports=function renderBoard({repo,season,seeds,players,games,boards},clips,puzzle=false,farm=false) {
  const url=String(repo).replace(/\/$/,'');
  if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(url)) throw Error('Expected a GitHub project URL');
  if (games.some(g=>! /^(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.html(?:#.*)?$/i.test(g.href)))
    throw Error('Expected a local replay link');
  const css=readFileSync(join(__dirname,'board.css'),'utf8');
  const {scripts,stage}=require('../../competition/runtime');
  const payload=JSON.stringify({players,games,boards,seeds,clips}).replaceAll('<','\\u003c');
  const enter=url+'/blob/main/CONTRIBUTING.md';
  const no=String(Number(season)).padStart(2,'0');
  const exhibitionCount=games.filter(g=>g.exhibition).length;
  const roster=`<div><strong title="主城等级 · Base tier"></strong><small data-en="No hero">暂无英雄</small>
    <button data-kind="vanguard" hidden><span data-en="Vanguard">霆锋</span><em>Lv.</em><b></b><i></i></button>
    <button data-kind="sage" hidden><span data-en="Sage">星祈</span><em>Lv.</em><b></b><i></i></button></div>`;
  const stats=`<span class="stats" hidden><svg aria-label="人口 · Population"><use href="#people"/></svg><span class="population"></span>
    <svg aria-label="建筑 · Buildings"><use href="#fort"/></svg><span class="build-count"></span></span>`;
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>松谷前线 · AI 大战 RTS | Pinefront AI Open</title>
<meta name="description" content="观看两支 AI 采矿、扩张、交战。用浏览器调战术，或写一个 JavaScript 选手挑战红隼。Pinefront is an open-source RTS bot competition with replays and leaderboards.">
${puzzle?require('../../competition/challenge').social(false):''}
<style>${css}</style><link rel="stylesheet" href="js/ui/codex.css"><link rel="stylesheet" href="js/ui/gallery.css"><link rel="stylesheet" href="js/ui/audio.css"></head>
<body>${art}
<canvas id="sky" aria-hidden="true"></canvas>
<main id="top">
<header>
  <div class="brand"><h1 data-en="Pinefront">松谷前线</h1>
    <div data-en="AI OPEN · SEASON ${no}">AI 公开赛 · 第 ${no} 赛季</div>
  </div>
  <a id="command-link" href="play.html" data-en="Play vs AI">人机对战</a>
  ${puzzle?'<a id="puzzle-link" href="challenge.html" data-en="Play a puzzle  ▶">一招翻盘　▶</a>':''}
  <nav>
    <a id="enter" href="${enter}"><svg><use href="#book"/></svg><span data-en="Enter">参赛指南</span></a>
    <button id="language" data-en="中文">EN</button></nav>
</header>
<div class="desk">
  <section class="theater">
    <div class="fixture">
      <div class="blue">${stats}<meter aria-label="蓝方主城 · Blue base"></meter><svg><use href="#flagpole"/></svg><b id="blue"></b></div>
      <svg class="cross"><use href="#swords"/></svg>
      <div class="red"><b id="red"></b><svg><use href="#flagpole"/></svg><meter aria-label="红方主城 · Red base"></meter>${stats}</div>
    </div>
    <div id="heroes" hidden>
      ${roster}
      <div class="cuts">
        <button id="skill" title="下一次施法 · Next spell" disabled><svg><use href="#bolt"/></svg><span data-en="Spells">施法</span></button>
        <button id="air" title="下一次空战 · Next air battle (Z)" aria-keyshortcuts="Z" disabled><svg viewBox="0 0 24 18" aria-hidden="true"><path fill="currentColor" d="m12 1 3 6 9-4-4 6-6 2-2 6-2-6-6-2-4-6 9 4z"/></svg><span data-en="Air">空战</span></button>
      </div>
      ${roster}
    </div>
    <div id="focus">
      <canvas id="screen" aria-label="对局预览 · Match preview"></canvas>
      <span class="blue" hidden></span><span class="red" hidden></span>
      <b id="finished" hidden></b>
      <div id="loading" data-en="Drawing the battlefield…">正在绘制战场…</div>
    </div>
    <div id="camera">
      <span id="event"></span><button id="models" aria-haspopup="dialog" aria-keyshortcuts="G" title="3D 展厅 · Gallery (G)" data-en="3D gallery" disabled>3D 展厅</button><button id="guide" aria-controls="codex" data-en="Guide ↓">图鉴 ↓</button><a id="lab-link" data-en="AI Lab" title="搭配策略、试训与导出 AI · Spar and export a bot">AI 试炼</a>
      <button id="fit" data-en="Full map" aria-pressed="true">全图</button>
      <button id="follow" data-en="Follow" aria-pressed="false">战术导播</button>
      <button id="minus" aria-label="缩小 · Zoom out">−</button><output id="zoom">1×</output>
      <button id="plus" aria-label="放大 · Zoom in">+</button>
    </div>
    <div class="controls">
      <button id="toggle" disabled><i></i></button>
      <div class="pine-audio"></div>
      <time id="now"></time>
      <input id="scrub" type="range" min="0" step="1" value="0" aria-label="进度 · Time">
      <time id="duration"></time>
      <button id="highlight" title="下一处交战 · Next clash" aria-label="下一处交战 · Next clash"><i class="play"></i><i class="play"></i></button>
      <a id="full"><span data-en="Full replay">完整回放</span><svg viewBox="0 0 16 16"><path fill="currentColor" d="M1 1h5v2H3v3H1zm9 0h5v5h-2V3h-3zM1 10h2v3h3v2H1zm12 0h2v5h-5v-2h3z"/></svg></a>
    </div>
  </section>
  ${exhibitionCount?`<button id="exhibition">
    <svg><use href="#spear"/></svg><span><b data-en="Ember">赤矛</b><small data-en="Fire raids">烬翼突袭</small></span>
    <i>VS</i>
    <svg><use href="#wave"/></svg><span><b data-en="Tide">潮汐</b><small data-en="Siege fleet">云鲸护航</small></span>
    <strong><span data-en="All ${exhibitionCount} games">全部 ${exhibitionCount} 局</span> ↓</strong>
  </button>`:''}
  <aside>
    <div id="maps" role="group" aria-label="地图 · Maps">
      <button data-map="small" title="72 × 36"><canvas aria-hidden="true"></canvas><b data-en="Woods">林地</b><small data-en="S">小</small></button>
      <button data-map="medium" title="112 × 56"><canvas aria-hidden="true"></canvas><b data-en="Lakes">双湖</b><small data-en="M">中</small></button>
      <button data-map="large" title="160 × 80"><canvas aria-hidden="true"></canvas><b data-en="Valley">河谷</b><small data-en="L">大</small></button>
    </div>
    <div class="ranking">
      <div class="heading">
        <h2><svg><use href="#cup"/></svg><span data-en="Standings">战绩榜</span></h2>
        <button id="rules" data-en="Scoring ?">计分规则 ？</button>
      </div>
      <div id="ladder"><table>
        <thead><tr><th data-en="#">排名</th><th data-en="Player">选手</th><th data-en="W">胜</th><th data-en="D">平</th>
        <th data-en="L">负</th><th data-en="Pts">积分</th><th data-en="Duel">挑战分</th></tr></thead>
        <tbody id="standings"></tbody>
      </table></div>
    </div>
    <div class="challenge">
      <svg class="crest"><use href="#hawk"/></svg>
      <div><h3><a id="face-kestrel" href="play.html?bot=kestrel" data-en="Play Kestrel  ▶">亲战红隼　▶</a></h3><div id="challenge-summary"></div></div>
      <button id="challenge"><span data-en="Duels">挑战回放</span> ↓</button>
    </div>
  </aside>
  <section id="codex" tabindex="-1"></section>
</div>
<section id="replays">
  <div class="heading">
    <h2><span id="map-caption"></span><span data-en="Replays">对局记录</span><small id="replay-count"></small></h2>
    <div id="filters">
      <select id="type" aria-label="赛种 · Event"><option value="" data-en="All events">全部赛种</option>${exhibitionCount?'<option value="exhibition" data-en="Showcase">表演赛</option>':''}<option value="ranked" data-en="Ranked">排位赛</option><option value="challenge" data-en="Duels">挑战赛</option></select>
      <select id="match-map" aria-label="地图 · Map" hidden><option value="" data-en="All maps">全部地图</option><option value="small" data-en="Woodlands">林地</option><option value="medium" data-en="Twin Lakes">双湖</option><option value="large" data-en="River Valley">河谷</option></select>
      <select id="player" aria-label="选手 · Bot"></select>
      <select id="seed" aria-label="种子 · Seed"></select>
    </div>
  </div>

  <div class="log">
    <div class="match headings"><span data-en="Event">赛种</span><span data-en="Seed">种子</span>
      <span data-en="Blue">蓝方</span><i></i><span data-en="Red">红方</span><span class="reason" data-en="Result">结局</span>
      <span data-en="Time">时长</span><span data-en="Watch">观战</span>
    </div>
    <div id="list"></div><p id="no-games" data-en="No replays for these filters.">当前条件下没有比赛。</p>
    <div id="pager"><button id="prev" data-en="← Previous">← 上一页</button><small id="page"></small><button id="next" data-en="Next →">下一页 →</button></div>
  </div>

</section>
<footer>${farm?'<a id="farm-link" href="farm.html" data-en="The last farm ↗">残局 · 最后一间农舍 ↗</a>':''}<a href="${url}">GitHub ↗</a><a href="${url}/archive/refs/heads/main.zip" data-en="Download ZIP">下载源码</a>
  <span>PINEFRONT · S${no}</span></footer>
</main>
<dialog id="scoring">
  <form method="dialog"><button aria-label="关闭 · Close">×</button></form>
  <h2 data-en="Scoring">计分规则</h2>
  <p data-en="Destroy every enemy building, including construction sites. A time limit or simultaneous elimination ends in a draw.">摧毁敌方全部建筑（含地基）获胜。时限到或双方同时失去全部建筑，判为平局。</p>
  <h3 data-en="Ranked · 18 games per map">排位赛 · 每图 18 局</h3>
  <p data-en="Face Rush, Forge and Flank twice per seed, swapping sides. A win earns 1 point and a draw earns ½. Tied players share a rank.">与疾风、铁砧、游隼对战，三个种子各交换红蓝方打一轮。胜得 1 分，平得 0.5 分，同分并列。</p>
  <h3 data-en="Challenge Kestrel · 6 games per map">挑战红隼 · 每图 6 局</h3>
  <p data-en="Score more than 3 points against Kestrel to earn a ✓. Challenge points are separate from ranked scores.">与红隼交手 6 局，超过 3 分即攻擂成功，榜上标记 ✓。挑战分不计入排名。</p>
  ${exhibitionCount?'<h3 data-en="Showcase · Ember vs Tide">表演赛 · 赤矛 vs 潮汐</h3><p data-en="These head-to-head games do not count toward standings or duels.">两队直接交手，不计入排名或挑战分。</p>':''}
  <p data-en="Kestrel, Bastion, Starter, Ember and Tide are house bots. Submit a .bot.js to enter.">红隼、堡垒、新兵、赤矛和潮汐是官方选手。提交一个 .bot.js 文件就能参赛。</p>
  <a href="${enter}" data-en="How to enter ↗">查看参赛指南 ↗</a>
</dialog>
<script src="js/core/rng.js"></script><script src="js/core/sight.js"></script><script src="js/core/game.js"></script>
<script src="js/ui/director.js"></script>${scripts(stage)}
<script src="js/ui/gallery.js"></script>
<script src="js/ui/codex.js"></script>
<script src="js/ui/foley.js"></script><script src="js/ui/score.js"></script><script src="js/ui/audio.js"></script>
<script src="js/ui/valley.js"></script><script src="js/ui/preview.js"></script>
<script>(${start.toString()})(${payload})</script></body></html>`;
};
