'use strict';
const fs=require('node:fs'),path=require('node:path');
const farm=require('../js/ui/farm');
function render(clip,repo,more=true) {
  if(clip?.href!==farm.home||!farm.accepts(clip.log))return '';
  if(!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(repo))throw Error('Invalid repository');
  const css=name=>fs.readFileSync(path.join(__dirname,'../js/ui',name+'.css'),'utf8');
  const {replay,scripts}=require('./runtime');
  const client=replay.filter(f=>f.endsWith('.js')&&(!f.startsWith('js/ui/')||/\/(director|foley|score|audio|valley)\.js$/.test(f))&&f!=='js/core/command.js');
  const label=['原址','南移一格','南移两格'],en=['Original','1 tile south','2 tiles south'];
  return `<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>最后一间农舍 · 松谷前线</title>
<meta name="description" content="双方主城已毁。你能用一间农舍帮蓝方翻盘吗？换个位置，让两个 AI 接着打。">
<meta property="og:title" content="最后一间农舍 · 只改一次选址，救下蓝军">
<meta property="og:image" content="https://xbxfk-twh.github.io/ai-battle-rts/assets/duel.png">
<meta property="og:description" content="从双湖 53 号的第 321 秒接手。你选址，AI 打完最后十几秒。">
<style>${css('board')}\n${css('farm')}</style>
<link rel="stylesheet" href="js/ui/audio.css"></head>
<body>
<canvas id="sky" aria-hidden="true"></canvas>
<main>
<header>
<a class="brand" href="index.html"><h1 data-en="Pinefront">松谷前线</h1>
  <div data-en="TWIN LAKES · #53">双湖残局 · #53</div></a>
<nav><a id="lobby" href="index.html" data-en="Rankings">赛场</a><a id="versus" href="play.html?map=medium&amp;seed=53&amp;bot=tide" data-en="Play vs AI">人机对战</a><button id="language" data-en="中文">EN</button></nav>
</header>
<div class="finale">
  <section class="theater">
    <div class="fixture"><div class="blue"><b data-en="Ember">赤矛</b><strong id="left"></strong></div>
      <small data-en="Buildings">剩余建筑</small><div class="red"><strong id="right"></strong><b data-en="Tide">潮汐</b></div></div>
    <div id="focus"><canvas id="screen" aria-label="现场 · Battlefield"></canvas>
      <canvas id="pins" aria-hidden="true"></canvas>
      <div id="headline" role="status" data-en="Loading match…">正在还原双湖战场…</div>
    </div>
    <div class="controls">
      <button id="toggle" class="paused" disabled aria-label="播放 · Play"><i></i></button>
      <div class="pine-audio"></div>
      <time id="now">05:21.0</time>
      <input type="range" id="scrub" disabled min="3210" max="3345" value="3210" step="1" aria-label="回放进度 · Timeline">
      <button id="rate" disabled aria-label="速度 · Speed">1×</button>
    </div>
  </section>
  <section class="brief">
    <h2 data-en="The last farm">最后一间农舍</h2>
    <p data-en="Both keeps are down. Change one Blue build order at 05:21. Even a foundation keeps you in the game.">两边主城都倒了。你能改一次蓝方的建造指令。哪怕只剩地基，蓝方也能继续打。</p>
    <div id="sites" role="group" aria-label="农舍选址 · Location">
      ${label.map((s,i)=>`<button data-id="${i}" aria-pressed="false" disabled><b data-en="${en[i]}">${s}</b><small>(6, ${40+i})</small></button>`).join('')}
    </div>
    <button id="go" disabled data-en="Send the worker">派工人出发</button>
    <div id="note" role="status" data-en="Pick a site. Both bots will play on from the same match.">选个位置，两个 AI 会从同一局接着打。</div>
    <div class="links">
      <button id="copy" data-en="Share">复制链接</button>
      <button id="save" disabled data-en="Save replay">保存录像</button>
      <a href="${farm.home}#t=321" data-en="Full match ↗">完整比赛 ↗</a>
    </div>
    <div id="tip" role="status"></div>
  </section>
</div>
<footer>${more?'<a href="challenge.html" id="more" data-en="More puzzles ↗">更多残局 ↗</a>':''}
<a href="${repo}/issues/1" data-en="Discuss ↗">晒战报 ↗</a>
<a href="${repo}/blob/main/CONTRIBUTING.md" data-en="Enter a bot ↗">写 AI 参赛 ↗</a>
<span data-en="Practice · Unranked">本机复算 · 不计入榜单</span></footer>
<noscript>请启用 JavaScript。</noscript></main>
<script type="application/json" id="game">${JSON.stringify(clip.log).replaceAll('<','\\u003c')}</script>
${scripts([...client,'js/ui/farm.js'])}
</body></html>`;
}
module.exports={render};
