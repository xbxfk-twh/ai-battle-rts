'use strict';

const {readFileSync}=require('node:fs');
const {join}=require('node:path');

// Packed into the page so that the tournament needs no framework or API.
function start(data) {
  const $=selector=>document.querySelector(selector);
  const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;');
  const maps=['small','medium','large'];
  const players=new Map(data.players.map(p=>[p.id,p]));
  const labels=new Map([
    ['rush',['疾风','Rush']],['forge',['铁砧','Forge']],['flank',['游隼','Flank']],
    ['kestrel',['红隼','Kestrel']],['bastion',['堡垒','Bastion']],['starter',['新兵','Starter']]
  ]);
  const pageSize=8;
  let english=false, size=maps.find(m=>data.boards[m]?.length)||'small';
  let type='', player='', seed='', page=0, matches=[];
  const t=(zh,en)=>english?en:zh;
  const name=id=>{
    const p=players.get(id);
    return esc((!p || p.house && english) && labels.get(id)?.[+english] || p?.name || id);
  };
  const clock=n=>[Math.floor(n/600),Math.floor(n/10)%60].map(i=>String(i).padStart(2,'0')).join(':');
  function icon(id) {
    const symbol=id==='kestrel'?'hawk':id==='bastion'?'castle':'flag';
    return '<svg class="avatar" aria-hidden="true"><use href="#'+symbol+'"/></svg>';
  }
  function ranking() {
    const rows=data.boards[size]||[];
    $('#standings').innerHTML=rows.map(r=>{
      const p=players.get(r.id);
      const duel=r.duel?
        `<button class="duel-score" data-id="${esc(r.id)}" title="${t('查看红隼挑战赛','Show Kestrel challenges')}" data-cleared="${!!r.cleared}">${r.cleared?'✓ ':''}${esc(r.duel.points)}</button>`:'—';
      return `<tr><td><b${r.rank===1?' data-top':''}>${esc(r.rank)}</b></td><td>
        <button class="bot" data-id="${esc(r.id)}" title="${t('查看该选手的比赛','Show matches')}">
          ${icon(r.id)}<span>${name(r.id)}${p?.house?'<em>'+t('官方示例','House')+'</em>':''}
          <small>${esc(p?.author??'')}</small></span></button></td>
        <td>${esc(r.wins)}</td><td>${esc(r.draws)}</td><td>${esc(r.losses)}</td><td>${esc(r.points)}</td><td>${duel}</td></tr>`;
    }).join('');
    $('#empty').hidden=rows.length>0;
    const duels=matches.filter(g=>g.challenge);
    const draws=duels.filter(g=>g.winner===-1).length;
    const wins=duels.filter(g=>g.winner!==-1 && [g.blue,g.red][g.winner]==='kestrel').length;
    $('#challenge-summary').textContent=duels.length?
      t(`红隼 ${wins} 胜 · ${draws} 平 · ${duels.length-wins-draws} 负`,
        `Kestrel · ${wins} W · ${draws} D · ${duels.length-wins-draws} L`):
      t('这张地图暂未收到挑战','No challenges on this map yet');
    $('#challenge').disabled=!duels.length;
    $('#challenge-count').textContent=duels.length;
    $('#map-caption').textContent=t(['林地','双湖','河谷'][maps.indexOf(size)],['Woodlands','Twin Lakes','River Valley'][maps.indexOf(size)]);
  }

  function historyRows() {
    const filtered=matches.filter(g=>(!type||Boolean(g.challenge)===(type==='challenge')) &&
      (!player || player===g.blue || player===g.red) && (!seed || String(g.seed)===seed));
    const count=Math.ceil(filtered.length/pageSize);
    page=Math.min(Math.max(0,count-1),Math.max(0,page));
    $('#replay-count').textContent=filtered.length;
    $('#no-games').hidden=filtered.length>0;
    $('#list').innerHTML=filtered.slice(page*pageSize,(page+1)*pageSize).map(g=>{
      const team=(id,side)=>'<span class="'+(side?'red':'blue')+'">'+name(id)+(g.winner===side?'<b>'+t('胜','W')+'</b>':'')+'</span>';
      const reason=g.winner===-1?t('平局','Draw'):g.reason==='base'?t('主城被摧毁','Base destroyed'):t('战力决胜','Points');
      return `<a class="match" href="${esc(g.href)}">
        <span class="${g.challenge?'duel':''}">${g.challenge?t('挑战赛','Duel'):t('排位赛','Ranked')}</span>
        <small>#${esc(g.seed)}</small>${team(g.blue,0)}<i>${g.winner===-1?t('平','='):'VS'}</i>${team(g.red,1)}
        <span class="reason">${reason}</span><time>${clock(g.tick)}</time><strong>▶ ${t('回放','Replay')}</strong></a>`;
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
    page=0;
    historyRows();
    if (jump) $('#replays').scrollIntoView();
  }

  function render() {
    document.documentElement.lang=t('zh-CN','en');
    document.title=t('松谷前线 · AI 公开赛','Pinefront · AI Open');
    for (const el of document.querySelectorAll('[data-en]')) {
      el.dataset.zh??=el.textContent;
      el.textContent=t(el.dataset.zh,el.dataset.en);
    }
    $('#seeds').textContent=data.seeds.join(' / ');
    $('#player').innerHTML='<option value="">'+t('全部选手','All players')+'</option>'+
      data.players.map(p=>'<option value="'+esc(p.id)+'">'+name(p.id)+'</option>').join('');
    $('#seed').innerHTML='<option value="">'+t('全部种子','All seeds')+'</option>'+
      data.seeds.map(n=>'<option value="'+esc(n)+'">#'+esc(n)+'</option>').join('');
    for (const b of document.querySelectorAll('[data-map]')) b.setAttribute('aria-pressed',b.dataset.map===size);
    matches=data.games.filter(g=>g.size===size);
    ranking();
    showMatches();
  }

  $('#language').onclick=()=>{ english=!english; render(); };
  $('#maps').onclick=e=>{
    const key=e.target.closest('[data-map]')?.dataset.map;
    if (key && key!==size) { size=key; render(); }
  };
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
  $('#filters').onchange=()=>{
    type=$('#type').value; player=$('#player').value; seed=$('#seed').value;
    showMatches();
  };
  function turn(n) {
    page+=n;
    historyRows();
    $('#replays').scrollIntoView();
  }
  $('#prev').onclick=()=>turn(-1);
  $('#next').onclick=()=>turn(1);
  render();
}

// Tiles and crests use the same pixel grid as the spectator client.
const art=`<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<symbol id="pines" viewBox="0 0 38 34"><path fill="#81b19a" d="M7 8 1 18h3L0 26h6v4h3v-4h6L9 17h3Zm24 0 6 10h-3l4 8h-6v4h-3v-4h-6l6-9h-3Z"/><path fill="#ffd17b" d="M19 0 11 13h4L8 23h4l-5 6h10v5h4v-5h10l-5-6h4l-7-10h4Z"/></symbol>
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
<symbol id="swords" viewBox="0 0 24 24" fill="currentColor">
<path id="blade" d="M1 1h4l12 12 2-2 2 2-3 3 5 5-2 2-5-5-3 3-2-2 2-2L1 5Z"/><use href="#blade" transform="translate(24) scale(-1 1)"/></symbol>
</svg>`;

function horizon() {
  const forest=(y,h,color)=>Array.from({length:80},(_,i)=>{
    const x=i*6, base=y+Math.round(6*Math.sin(i*.3)), peak=base-h-i*7%16;
    return `M${x} ${peak}l-3 7h2l-4 7h3l-5 8h6v4h2v-4h6l-5-8h3l-4-7h2Z`;
  }).join('');
  const stars=Array.from({length:40},(_,i)=>`M${i*137%480} ${4+i*43%52}h1v1h-1Z`).join('');
  return `<svg class="vista" aria-hidden="true" viewBox="0 0 480 124" preserveAspectRatio="none" shape-rendering="crispEdges">
    <path fill="#739484" d="${stars}"/>
    <path fill="#2c5151" d="M0 73 38 41 73 71 105 63 144 88 178 73 214 45 233 62 255 37 346 85 402 66 464 28 480 41V124H0Z"/>
    <path fill="#426560" d="m196 59 18-14 11 10-10-4-2 4-4-2zm37 3 22-25 16 10-13-4-4 6-4-1zm207-19 24-15 16 13-17-7-3 5-3-2Z"/>
    <path fill="#173838" d="M0 52 66 93 116 75 180 100 261 66 323 81 406 85 480 52V124H0Z"/>
    <path fill="#102d2b" d="${forest(101,8)}"/>
    <path fill="#0b1e20" d="${forest(114,12)}"/>
    <path fill="#0b1e20" d="M0 111h480v13H0Z"/></svg>`;
}

module.exports=function renderBoard({repo,season,seeds,players,games,boards}) {
  const url=String(repo).replace(/\/$/,'');
  if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(url)) throw Error('Expected a GitHub project URL');
  if (games.some(g=>! /^(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.html(?:#.*)?$/i.test(g.href)))
    throw Error('Expected a local replay link');
  const css=readFileSync(join(__dirname,'board.css'),'utf8');
  const payload=JSON.stringify({players,games,boards,seeds}).replaceAll('<','\\u003c');
  const enter=url+'/blob/main/CONTRIBUTING.md';
  const no=String(Number(season)).padStart(2,'0');
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>松谷前线 · AI 公开赛</title>
<meta name="description" content="Pinefront AI Open · 提交一个 .bot.js，向红隼发起挑战。查看分图排名和每局完整回放。">
<style>${css}</style></head>
<body>${art}
<header><nav class="wrap">
  <a class="brand" href="#top"><svg><use href="#pines"/></svg><b data-en="Pinefront">松谷前线</b><span>AI OPEN</span></a>
  <a href="#league" data-en="Standings">排行榜</a>
  <a href="#replays" data-en="Replays">比赛回放</a>
  <a id="guide-link" href="${enter}" data-en="How to enter ↗">参赛指南 ↗</a>
  <button id="language" data-en="中文">English</button>
</nav></header>
<main id="top"><div class="hero">${horizon()}<div class="wrap banner">
<div class="pitch">
  <div class="eyebrow"><svg><use href="#swords"/></svg><span data-en="SEASON ${no} · RTS BOT TOURNAMENT">第 ${no} 赛季　·　RTS AI 公开赛</span></div>
  <h1><span data-en="Can your bot beat ">写个 AI，</span><strong data-en="Kestrel?">挑战红隼</strong></h1>
  <p data-en="Submit one .bot.js file. Your bot mines gold, builds its base and commands an army on three maps.">用一个 .bot.js 文件指挥工人采矿、建造基地、调兵攻城，在三张地图上争夺排名。</p>
  <div class="actions"><a class="primary" id="enter" href="${enter}" data-en="Enter the Open ↗">参加比赛 ↗</a>
  <a href="${url}/archive/refs/heads/main.zip"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 1v12m-5-5 5 5 5-5M2 13v5h16v-5"/></svg><span data-en="Download ZIP">下载源码</span></a></div>
</div>
<a class="battle" href="#replays"><svg aria-hidden="true"><use href="#hawk"/></svg>
<img width="672" height="378" src="assets/battle.gif" alt="Pinefront" onerror="this.hidden=true">
<span data-en="▶　Browse replays">▶　查看回放</span></a>
</div></div>

<section id="league" class="wrap">
  <div class="heading"><h2 data-en="Map standings">地图排行榜</h2>
    <small><span data-en="Seeds">对战种子</span>　<b id="seeds"></b></small>
  </div>
  <div id="maps" role="group" aria-label="地图 · Maps">
    <button data-map="small"><svg><use href="#pines"/></svg><b data-en="Small">小图</b><small>48 × 24</small></button>
    <button data-map="medium"><svg viewBox="0 0 38 34"><path fill="#59bea9" d="M2 10h13v3h7v-3h14v3h-6v3H9v-3H2Zm0 8h13v3h7v-3h14v3h-6v3H9v-3H2Zm0 8h13v3h7v-3h14v3h-6v3H9v-3H2Z"/><path fill="#ffce7b" d="M13 8V4h3V1h7v3h3v4Z"/></svg><b data-en="Medium">中图</b><small>80 × 40</small></button>
    <button data-map="large"><svg viewBox="0 0 38 34"><path fill="#638c9f" d="M0 30 16 4 32 30Z"/><path fill="#88b2be" d="M10 30 25 8 38 30Z"/><path fill="#ecdfb9" d="M9 15 16 4 22 14 17 12 15 16 13 13Zm10 2 6-9 5 9-5-3Z"/></svg><b data-en="Large">大图</b><small>128 × 64</small></button>
  </div>
  <div class="deck">
    <div class="panel ranking">
      <table><thead><tr><th data-en="#">名次</th><th data-en="Bot / Author">选手 / 作者</th>
      <th data-en="W">胜</th><th data-en="D">平</th><th data-en="L">负</th><th data-en="Pts">积分</th><th data-en="Duel">挑战分</th></tr></thead><tbody id="standings"></tbody></table>
      <p id="empty" data-en="No ranked results on this map yet.">这张地图还没有排位成绩。</p>
      <p data-en="Face Rush, Forge and Flank twice per seed, swapping sides. A win earns 1 point and a draw earns ½.">与疾风、铁砧、游隼对战，每个种子交换红蓝方各打一局。胜得 1 分，平得 0.5 分。</p>
    </div>
    <aside class="panel">
      <svg aria-hidden="true"><use href="#hawk"/></svg>
      <h3 data-en="Challenge Kestrel">红隼挑战赛</h3>
      <strong id="challenge-summary"></strong>
      <p data-en="Score over 3 points in 6 duels with Kestrel to earn a ✓ on this map. Duels do not affect your rank.">在本图与红隼交手 6 局，超过 3 分即攻擂成功 ✓。挑战分不计入排名。</p>
      <button id="challenge"><span data-en="Challenge replays">挑战赛回放</span> <b id="challenge-count"></b>　↓</button>
    </aside>
  </div>
</section>

<section id="replays" class="wrap">
  <div class="heading"><h2><span id="map-caption"></span> · <span data-en="Replays">比赛回放</span> <small id="replay-count"></small></h2>
    <div id="filters">
      <select id="type" aria-label="赛种 · Event"><option value="" data-en="All events">全部赛种</option><option value="ranked" data-en="Ranked">排位赛</option><option value="challenge" data-en="Duels">挑战赛</option></select>
      <select id="player" aria-label="选手 · Bot"></select>
      <select id="seed" aria-label="种子 · Seed"></select>
    </div>
  </div>
  <div class="panel log">
    <div class="match headings"><span data-en="Event">赛种</span><span data-en="Seed">种子</span>
      <span data-en="Blue">蓝方</span><i></i><span data-en="Red">红方</span><span class="reason" data-en="Result">结局</span>
      <span data-en="Time">时长</span><span data-en="Watch">观战</span>
    </div>
    <div id="list"></div><p id="no-games" data-en="No replays for these filters.">当前条件下没有比赛。</p>
    <div id="pager"><button id="prev" data-en="← Previous">← 上一页</button><small id="page"></small><button id="next" data-en="Next →">下一页 →</button></div>
  </div>
</section></main>
<footer class="wrap"><span>PINEFRONT　/　AI OPEN　·　S${no}</span><a href="${url}">GitHub ↗</a></footer>
<script>(${start.toString()})(${payload})</script></body></html>`;
};
