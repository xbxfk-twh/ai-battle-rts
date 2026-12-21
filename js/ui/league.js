'use strict';

const escape = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const maps = {small:'小图',medium:'中图',large:'大图'};
const clock = t => [Math.floor(t/600),Math.floor(t/10)%60].map(n=>String(n).padStart(2,'0')).join(':');
const tally = () => [0,0,0];

module.exports = function report({players,games,training,summary}) {
  const names=players.map(escape), groups=new Map();
  const record=s=>escape(s.wins)+' 胜 '+escape(s.draws)+' 平 '+escape(s.losses)+' 负';
  const comparison=training?`<aside><strong>验证集</strong>
    <span>原版　${record(training.baselineHoldout)}</span><span>调参版　${record(summary)}</span>
    <code>选定参数　${escape(JSON.stringify(training.best.params))}</code></aside>`:'';
  const modern=games.some(g=>g.buildings);
  const fields=modern?['buildings','pop','score','mined','kills','workersLost','orders','hp']:
    ['hp','score','mined','kills','workersLost','orders'];
  const labels={buildings:'剩余建筑',pop:'人口 / 上限',hp:'主城生命',score:'战力',mined:'采金',kills:'击杀',workersLost:'工人损失',orders:'指令'};
  const rows=games.map((g,i)=>{
    // Count by player across swaps. Detailed rows retain the actual seats.
    const {a,b,winner:w}=g, l=Math.min(a,b), r=Math.max(a,b);
    if (!Object.hasOwn(maps,g.size)) throw Error('Invalid map size');
    const key=l+'-'+r;
    if (!groups.has(key)) groups.set(key,{l,r,total:tally(),maps:{}});
    const group=groups.get(key), side=w===-1?2:Number([a,b][w]!==l);
    group.total[side]++;
    (group.maps[g.size]??=tally())[side]++;
    const file=String(g.html);
    if (!/^[^./\\:\x00-\x1f][^/\\:\x00-\x1f]*\.html$/i.test(file)) throw Error('Invalid replay filename');
    const team=j=>'<span class="'+(j?'red':'blue')+'">'+(w===j?'<b>胜</b>':'')+names[[a,b][j]]+'</span>';
    const reason=g.reason==='timeout'?'到时平局':g.reason==='elimination'?
      w<0?'同归于尽':'摧毁全部建筑':w<0?'平局':g.reason==='base'?'攻破主城':'战力胜';
    return `<a href="./${encodeURIComponent(file)}" data-pair="${key}" data-size="${escape(g.size)}">
      <div><small>${i+1} ·</small> ${maps[g.size]}<small>#${escape(g.seed)}</small></div>
      <div class="teams">${team(0)}${team(1)}</div>
      <div>${reason}<small>${clock(g.tick)}</small></div>
      ${fields.map(k=>'<div class="num">'+(g[k]||['—','—']).map((n,j)=>escape(n)+(k==='pop' && g.cap?'/'+escape(g.cap[j]):'')).join('<br>')+'</div>').join('')}
      <strong>回放 ▸</strong></a>`;
  });
  const cards=[...groups.values()].map(({l,r,total:[x,y,d],maps:stats})=>{
    const detail=Object.entries(maps).map(([id,name])=>{
      const [a,b,c]=stats[id]||tally(), n=a+b+c;
      return `<div><span>${name}</span> <b>${n?a+' ∶ '+b:'—'}</b> ${c?c+' 平':''}
        <i style="--a:${n?100*a/n:0}%;--b:${n?100*b/n:0}%"></i></div>`;
    });
    return `<article><div class="score"><strong>${names[l]}</strong><b>${x} ∶ ${y}</b><strong>${names[r]}</strong></div>
      <small>${x+y+d} 局 · ${d} 平</small><div class="maps">${detail.join('')}</div></article>`;
  });
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>松谷前线 · AI 对战战报</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;width:min(94%,1140px);padding:34px 0;min-height:100vh;color-scheme:dark;background:radial-gradient(ellipse at top,#19312d,#0a1416 95vh) #0a1416;color:#edf1e7;font:14px system-ui,sans-serif;font-variant-numeric:tabular-nums}
header,nav,.score{display:flex;align-items:center;gap:12px}
h1,h2{font-size:22px;margin:0}h2{font-size:17px;margin-right:auto}
header span,small,.head{color:#a3bcb2}header small{margin-left:auto;font-size:14px}
aside{display:flex;align-items:center;flex-wrap:wrap;gap:8px 20px;background:#132022;border-left:3px solid #ffd385;padding:12px;margin-top:22px}
aside strong{color:#ffd385}aside code{min-width:0;overflow-wrap:anywhere;color:#b0c7bc}
.groups{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,430px),1fr));gap:14px;margin:22px 0 32px}
article,section,select{background:#132022;border:1px solid #314440;border-radius:12px;overflow:hidden}
article{padding:22px 16px 16px;text-align:center;background:linear-gradient(105deg,#27382f,#152126 50%,#313127)}
.score strong{flex:1;overflow-wrap:anywhere;font-size:clamp(15px,1.45vw,21px);color:#89d8b5}
.score strong:last-child,a strong{color:#ffd385}
.score b{font:bold 36px Consolas,monospace}
.maps{display:grid;grid-template-columns:repeat(3,1fr);gap:5%;margin-top:20px;color:#b0c7bc;font-size:12px}
.maps b{color:#fff;margin:0 4px;font-size:14px}
i{display:block;margin-top:7px;height:5px;border-radius:4px;background:linear-gradient(to right,#82ccab var(--a),#425451 var(--a) calc(100% - var(--b)),#efc474 calc(100% - var(--b)))}
nav{margin-bottom:12px}select{padding:7px;border-radius:6px;max-width:40%;color:inherit}
a,.head{display:grid;align-items:center;grid-template-columns:95px minmax(0,1fr) 96px repeat(${fields.length},${modern?7:8}%) 64px;text-align:center;padding:10px;line-height:1.65}
.head{font-size:12px;background:#1c3130}
a{color:inherit;text-decoration:none;border-top:1px solid #2a3b3d}
a[hidden]{display:none}a:hover,a:focus-visible{background:#223b38}
a small:last-child,.teams span{display:block;overflow-wrap:anywhere}
.teams{text-align:left}.blue{color:#74c6ff}.red{color:#ff9084}
.teams span{display:flex;align-items:center;gap:6px}
.teams b{order:1;flex:none;font-size:11px;border:1px solid;border-radius:4px;padding:0 4px}
a strong{font-size:13px}
@media(max-width:880px){a,.head{grid-template-columns:80px minmax(0,1fr) 80px repeat(4,10%) 56px}.num:nth-child(n+8){display:none}}
@media(max-width:660px){body{width:96%;padding-top:18px;font-size:12px}
header,nav,.score{gap:6px}header small{font-size:11px}h1{font-size:17px}h2{font-size:14px}
article{padding:14px 7px}.score b{font-size:24px}.maps{gap:5px}.maps span{display:block}
a,.head{grid-template-columns:52px minmax(0,1fr) 76px 46px;padding:8px 3px}.head{font-size:11px}.num{display:none}select{max-width:38%}}
</style>
<header><svg width="36" height="32" viewBox="0 0 38 34" aria-hidden="true"><path fill="#759d76" d="M7 8 1 18h3L0 26h6v4h3v-4h6L9 17h3Zm24 0 6 10h-3l4 8h-6v4h-3v-4h-6l6-9h-3Z"/><path fill="#ffd17b" d="M19 0 11 13h4L8 23h4l-5 6h10v5h4v-5h10l-5-6h4l-7-10h4Z"/></svg>
<h1>松谷前线</h1><span>AI 战报</span><small>${players.length} 名选手 · ${games.length} 局</small></header>
${comparison}<div class="groups">${cards.join('')}</div>
<nav><h2>逐局回放</h2>
<select id="pair" aria-label="选择对阵"><option value="">全部对阵</option>${[...groups].map(([key,{l,r}])=>'<option value="'+key+'">'+names[l]+' vs '+names[r]+'</option>').join('')}</select>
<select id="size" aria-label="选择地图"><option value="">全部地图</option>${Object.entries(maps).map(([k,n])=>'<option value="'+k+'">'+n+'</option>').join('')}</select></nav>
<section><div class="head"><div>地图 / 种子</div><div class="teams">蓝方 / 红方</div><div>战果 / 时长</div>
${fields.map(k=>'<div class="num">'+labels[k]+'</div>').join('')}<div>观战</div></div>
${rows.join('')}<p hidden>　没有符合条件的对局</p></section>
<script>
const menus=[...document.querySelectorAll('select')];
function filter(){
  let count=0;
  for(const row of document.querySelectorAll('a')){
    row.hidden=menus.some(m=>m.value && row.dataset[m.id]!==m.value);
    if(!row.hidden) count++;
  }
  document.querySelector('p').hidden=!!count;
}
for(const m of menus)m.onchange=filter;
window.onpageshow=filter;
</script></html>`;
};
