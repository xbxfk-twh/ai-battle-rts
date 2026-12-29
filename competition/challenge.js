'use strict';

const fs=require('node:fs'), path=require('node:path');
const {missions}=require('../js/ui/challenge.js');
const site='https://xbxfk-twh.github.io/ai-battle-rts/';

function social(puzzle) {
  const title=puzzle?'只改一个参数，能让 AI 翻盘吗？ · 松谷前线':'松谷前线 · AI 大战 RTS | Pinefront AI Open';
  const description=puzzle?'主城都倒了，红隼还剩三座矿站。只改一个参数，帮新兵在三张地图上逆转。':
    '指挥风鸢拦截烬翼，或用云鲸轰开防线。亲自对战五位 AI，也可以带自己写的程序上场。';
  return `<meta property="og:type" content="website">
<meta property="og:site_name" content="Pinefront · 松谷前线">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${site}${puzzle?'challenge.html':''}">
<meta property="og:image" content="${site}assets/duel.png">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="风鸢与烬翼在松谷上空交锋 · Aerial combat in Pinefront RTS">
<meta name="twitter:card" content="summary_large_image">`;
}

// Private practice schedules do not necessarily include the three house games.
function available({games,season}) {
  return season===7&&missions.every(m=>games.some(g=>g.challenge&&g.href===m.href&&g.winner===1));
}

function render({games,repo,season},farm=false) {
  if(!available({games,season}))return '';
  const css=name=>fs.readFileSync(path.join(__dirname,'../js/ui',name+'.css'),'utf8');
  if(!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(repo))throw Error('Invalid repository');
  const {scripts,replay}=require('./runtime');
  const client=replay.filter(file=>file.endsWith('.js')&&!/\/(?:gallery|codex|review|viewer)\.js$/.test(file));
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>一招翻盘 · 松谷前线 | Pinefront RTS Puzzles</title>
<meta name="description" content="只改一个参数，能让 AI 打赢红隼吗？三场真实赛局，免费在线试玩。Change one bot setting to reverse a loss. No installation or account needed.">
${social(true)}
<style>${css('board')}\n${css('challenge')}</style>
<link rel="stylesheet" href="js/ui/audio.css"></head>
<body>
<canvas id="sky" aria-hidden="true"></canvas>
<main>
<header>
  <a class="brand" href="index.html"><h1 data-en="Pinefront">松谷前线</h1>
    <div data-en="TACTICS · SEASON 07">AI 大战 RTS · 第 07 赛季</div></a>
  <nav><a id="duel" href="play.html" data-en="Play vs AI">人机对战</a><a href="index.html" data-en="Standings">回到赛场</a><button id="language" data-en="中文">EN</button></nav>
</header>
<div class="desk">
  <div class="left">
    <section class="theater">
      <div class="fixture"><div class="blue"><span id="blue"></span></div>
        <i>VS</i><div class="red"><span data-en="Kestrel">红隼</span></div></div>
      <div id="focus"><canvas id="screen" aria-label="战局回放 · Battle replay"></canvas>
        <b id="caption"></b></div>
      <div class="controls">
        <button id="toggle" disabled><i></i></button><div class="pine-audio"></div>
        <time id="now">00:00</time>
        <input type="range" id="scrub" min="0" step="1" value="0" aria-label="回放时间 · Replay time" disabled>
        <time id="duration"></time><a id="full" data-en="Full replay ↗">完整回放 ↗</a>
      </div>
    </section>
    <section id="backbrief" aria-live="polite">
      <div><h2 id="verdict"></h2><b id="tally"></b></div><p id="insight"></p>
    </section>
  </div>
  <section class="right">
    <div id="maps" role="group" aria-label="选择战局 · Scenarios">${missions.map(m=>
      `<button data-map="${m.size}"><canvas aria-hidden="true"></canvas><b data-en="${m.en}">${m.zh}</b><small>#${m.seed}</small></button>`).join('')}</div>
    <div class="tactics">
      <h2 data-en="One change to win">一招翻盘</h2>
      <p data-en="Change one setting for Blue. Can your AI beat Kestrel?">你带蓝方。只改一项战术，能打赢红隼吗？</p>
      <div id="settings" role="group" aria-label="蓝方战术 · Blue tactics"></div>
      <p id="plan"></p>
      <button id="fight" disabled data-en="Run match">开始对战</button>
      <div id="actions">
        <button id="reset" data-en="Original">看原局</button>
        <button id="share" data-en="Copy link">复制挑战链接</button>
        <button id="export" disabled data-en="Export AI ↓">导出 AI ↓</button>
      </div>
      <p id="feedback" role="status"></p>
    </div>
  </section>
</div>
<footer>${farm?'<a href="farm.html" data-en="The last farm ↗">最后一间农舍 ↗</a>':''}<a href="${repo}/issues/1" data-en="Discuss tactics ↗">晒战报 ↗</a>
<a id="enter" href="${repo}/blob/main/CONTRIBUTING.md" data-en="Enter the Open ↗">正式参赛 ↗</a>
<a href="${repo}">GitHub ↗</a>
<span data-en="Local practice · Unranked">本地试战 · 不计入榜单</span></footer>
<noscript>启用 JavaScript 后即可对战。Enable JavaScript to play.</noscript>
</main>
${scripts([...client,'js/ui/preview.js','js/ui/challenge.js'])}
</body></html>`;
}
module.exports={render,social,available};
