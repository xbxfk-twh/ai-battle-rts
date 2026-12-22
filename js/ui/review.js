'use strict';

// Replay analysis is a read-only reduction over recorded state. The power
// graph counts the population of living soldiers, never workers or queues.
const PineReview=(()=>{
  function analyze(frames,types) {
    const rows=[],milestones=[],end=frames.length-1;
    const stats=[0,1].map(()=>({peak:0,keepers:0,casts:0,recalls:0}));
    const first=new Set();
    function note(side,tick,key,text) {
      if(first.has(side+key))return;
      first.add(side+key);milestones.push({side,tick,text});
    }
    for(let t=0;t<=end;t++){
      const s=frames[t],prev=frames[t-1];
      if(t>0) {
        for(const [i,f] of s.beacons.entries())if(f.owner>=0&&f.owner!==prev.beacons[i].owner){
          stats[f.owner].keepers++;
          note(f.owner,t,'flag','占领烽火台 '+(-f.id));
        }
        for(const e of s.effects)if(e.tick===t)stats[e.side].casts++;
        for(const p of s.portals)if(p.end===t&&p.outcome==='arrived'){
          stats[p.side].recalls++;
          note(p.side,t,'recall','回城救援');
        }
        for(const [i,team] of s.teams.entries()){
          if(team.tier===2)note(i,t,'tier','升至二本');
          if(!team.hp)note(i,t,'keep','主城陷落');
          if(team.kills)note(i,t,'kill','首次击杀');
          if(team.bounty)note(i,t,'wild','获得野怪赏金');
        }
      }
      const units=[0,0];
      for(const u of s.units)if(u.kind!=='worker')units[u.side]+=types[u.kind].pop;
      stats.forEach((q,i)=>{
        q.peak=Math.max(q.peak,units[i]);
        if(!units[i])return;
        const hero=s.units.find(u=>u.side===i&&u.level);
        if(hero)note(i,t,'hero',hero.kind==='sage'?'星祈出战':'霆锋出战');
      });
      rows.push({tick:t,army:units,gold:s.teams.map(a=>a.mined),
        kills:s.teams.map(a=>a.kills),buildings:s.teams.map(a=>a.buildings)});
    }
    for(const [i,o] of stats.entries()) {
      const {mined,kills,bounty}=frames[end].teams[i];
      Object.assign(o,{mined,kills,bounty});
    }
    return {stats,rows,milestones,end};
  }
  function show({frames,types,names,clock,jump,retry}) {
    const {stats,rows,milestones,end}=analyze(frames,types);
    const box=document.createElement('dialog');
    box.id='debrief';
    box.setAttribute('aria-label','全局复盘');
    box.innerHTML=`<div class="lab-title"><h2>全局复盘</h2><span></span><button aria-label="关闭">×</button></div>
      <div class="review-body">
        <div class="review-line"><b class="blue"></b><select aria-label="曲线指标">
          <option value="army">在场战斗人口</option><option value="gold">累计交付黄金</option>
          <option value="kills">累计击杀</option><option value="buildings">存留建筑</option>
        </select><b class="red"></b></div>
        <div class="history"><svg viewBox="0 0 600 138" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 37H600M0 69H600M0 101H600" stroke="#38515e" fill="none"/>
          <path class="blue"/><path class="red"/><path class="cursor"/>
        </svg><input type="range" min="0" max="${end}" value="${Math.floor(end/2)}" aria-label="复盘时间"></div>
        <div class="review-line history-legend"><b class="blue"></b><button id="review-jump"></button><b class="red"></b></div>
        <div class="summary-grid"></div>
        <h3>关键时刻</h3><div class="review-events"></div>
        <div class="retry"><button>同图调整 AI</button></div>
      </div>`;
    document.querySelector('#stage').append(box);
    const $=q=>box.querySelector(q);
    $('.lab-title span').textContent='#'+frames[0].seed+' · '+clock(end);
    $('.lab-title button').onclick=()=>box.close();
    box.onclose=()=>box.remove();
    const field=$('.review-line select'),slider=$('.history input');
    for(const [i,side] of ['blue','red'].entries())$('.review-line b.'+side).textContent=names[i];
    const read=()=>{
      const t=Number(slider.value),row=rows[t];
      $('.history .cursor').setAttribute('d','M'+600*t/end+' 0v138');
      for(const [i,side] of ['blue','red'].entries())$('.history-legend b.'+side).textContent=row[field.value][i];
      $('#review-jump').textContent=clock(t)+'　回看 ▶';
    };
    function draw(){
      const k=field.value,top=Math.max(1,...rows.map(o=>Math.max(...o[k])));
      for(const [i,side] of ['blue','red'].entries()){
        const y=o=>(132-126*o[k][i]/top).toFixed(2);
        let path='M0 '+y(rows[0]);
        for(let j=1;j<rows.length;j++){
          if(rows[j][k][i]!==rows[j-1][k][i])path+='H'+(600*rows[j].tick/end).toFixed(2)+'V'+y(rows[j]);
        }
        $('path.'+side).setAttribute('d',path+'H600');
      }
      read();
    }
    for(const [key,label] of Object.entries({peak:'最高战斗人口',kills:'击杀',mined:'交付黄金',
      bounty:'野怪赏金',casts:'英雄施法',keepers:'占领次数',recalls:'成功回城'})){
      const r=document.createElement('div');
      r.className='review-line';
      r.innerHTML='<b class="blue"></b><span></span><b class="red"></b>';
      r.children[0].textContent=stats[0][key];
      r.children[1].textContent=label;
      r.children[2].textContent=stats[1][key];
      $('.summary-grid').append(r);
    }
    function go(t) {box.close();jump(t);}
    for(const e of milestones) {
      const button=document.createElement('button');
      button.className=e.side?'red':'blue';
      button.textContent=clock(e.tick)+'　'+e.text;
      button.onclick=()=>go(Math.max(0,e.tick-25));
      $('.review-events').append(button);
    }
    field.onchange=draw;slider.oninput=read;
    $('#review-jump').onclick=()=>go(Math.min(end-1,Number(slider.value)));
    $('.retry button').onclick=()=>{box.close();retry();};
    draw();box.showModal();
  }
  return {analyze,show};
})();
if(typeof module!=='undefined')module.exports=PineReview;
