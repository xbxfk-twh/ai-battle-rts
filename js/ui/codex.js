'use strict';

// Keep all game numbers in the replay's rule set. The atlas itself only owns
// the names, icons, descriptions and the spectator's current selection.
window.PineCodex=(()=>{
  const names={
    vanguard:['霆锋','Vanguard'],sage:['星祈','Sage'],worker:['工人','Worker'],
    guard:['近卫','Guard'],bow:['弓手','Archer'],rider:['骑兵','Rider'],giant:['重装兵','Heavy'],
    kite:['风鸢','Windkite'],drake:['烬翼','Emberwing'],whale:['云鲸','Cloudwhale'],port:['空港','Skyport'],
    wolf:['野狼','Wolf'],bear:['棕熊','Bear'],mine:['金矿','Mine'],beacon:['烽火台','Beacon'],
    base:['主城','Keep'],barracks:['兵营','Barracks'],farm:['农舍','Farm'],camp:['矿站','Depot'],tower:['箭塔','Tower'],
    cleave:['裂地斩','Cleave'],storm:['雷陨','Storm'],mend:['星雨','Mend'],sanctuary:['星界','Sanctuary']
  };
  const orders={
    hold:['警戒','Holding'],march:['进军','Advancing'],attack:['攻击','Attacking'],move:['移动','Moving'],
    route:['行军','On route'],patrol:['巡逻','Patrolling'],mine:['采矿','Mining'],place:['前往工地','Travelling'],
    build:['施工','Building'],repair:['维修','Repairing'],return:['归巢','Returning']
  };
  const effects={
    cleave:['近身斩击地面的敌军和野怪，不伤建筑。','Slash ground troops and wildlife. Buildings are unaffected.'],
    storm:['向指定区域落雷，伤害空中、地面的敌军和野怪，不伤建筑。','Lightning hits ground and air units, including wildlife. Buildings are unaffected.'],
    mend:['治疗范围内的友方单位，不能修复建筑。','Heal allied units in the area. Does not repair buildings.'],
    sanctuary:['为范围内的友方单位加盾，抵挡伤害直至护盾耗尽或到期。','Shield allies in the area until the shield breaks or expires.']
  };
  // Hand-pixelled two-tone emblems, shared by the field guide and spell rows.
  const marks={
    book:['#d4823b','#ffe5a1','M1 2h5v1h4V2h5v12h-5v1H6v-1H1z','M2 2h4v1h1v10H6v-1H2zM9 3h1V2h4v10h-4v1H9z'],
    cleave:['#f88738','#fff6b4','M1 12h2v-2h2V8h2V6h2V4h2V2h5v5h-2v2h-2v2H9v2H7v2H1z','M2 11h3V9h2V7h2V5h2V3h4v1h-2v2h-2v2H9v2H7v2H2zM1 3h1V1h1v2h2v1H3v2H2V4H1z'],
    storm:['#ff862c','#fff2a2','M8 0h7v2h-2v2h-2v2h4v2h-3v2h-2v2H8v2H6v2H4v-4h2V9H2V7h2V5h2V3h2z','M9 1h4v1h-2v2H9v3h3v1h-2v2H8v2H7V8H4V7h2V5h2V3h1z'],
    mend:['#35c6ac','#ddfff1','M6 1h4v4h5v6h-5v4H6v-4H1V5h5z','M7 2h2v5h5v2H9v4H7V9H2V7h5zM1 2h1V1h1v1h1v1H3v1H2V3H1z'],
    sanctuary:['#39b6dc','#c2fffb','M2 3h3V2h2V1h2v1h2v1h3v7h-2v2h-2v2H9v1H7v-1H6v-2H4v-2H2z','M3 4h3V3h4v1h3v5h-1V5H9V4H7v1H4v4H3zM7 6h2v2h2v1H9v3H7V9H5V8h2z'],
    aura:['#d48931','#ffe89c','M7 0h2v3H7zM7 13h2v3H7zM0 7h3v2H0zM13 7h3v2h-3zM2 2h2v2H2zM12 2h2v2h-2zM2 12h2v2H2zM12 12h2v2h-2z','M7 4h2v2h1v1h2v2h-2v1H9v2H7v-2H6V9H4V7h2V6h1z'],
    aim:['#68acc1','#dbf9ff','M3 2h10v2H3zM2 4h2v8H2zM12 4h2v8h-2zM3 12h10v2H3z','M7 0h2v5H7zM0 7h5v2H0zM11 7h5v2h-5zM7 11h2v5H7zM7 7h2v2H7z'],
    coin:['#e18c2f','#ffe8a0','M5 1h6v1h2v2h2v8h-2v2h-2v1H5v-1H3v-2H1V4h2V2h2z','M4 3h7v1H6v2H4v5H3V5h1zM7 5h2v6H7z'],
    wall:['#7795a3','#e7dcc4','M1 3h3v2h2V3h4v2h2V3h3v6h-1v6H2V9H1z','M2 4h1v2h4V4h2v2h4V4h1v4H2zM4 9h3v2H4zM9 12h3v2H9z']
  };
  const glyph=key=>{
    const [a,b,c,d]=marks[key];
    return `<svg aria-hidden="true" viewBox="0 0 16 16"><path fill="${a}" d="${c}"/><path fill="${b}" d="${d}"/></svg>`;
  };
  const canvas='<canvas width="96" height="96" aria-hidden="true"></canvas>';
  const value=(el,v)=>{if(el.textContent!==String(v))el.textContent=v;};
  const scale=n=>Math.round(n*100)/100;

  function mount(root,{rules,version,icon,select,returnToMap,gallery}) {
    const {types,hz,levels,spells,construction}=rules;
    const kinds=Object.keys(names).filter(k=>types[k]||k==='mine'||k==='beacon'&&rules.vision);
    let english=false, kind=types.vanguard?'vanguard':'worker', compare='', level=0;
    let frame, selectedId, preferred, actor, lastList, lastSheet, lastIcon;
    const $=q=>root.querySelector(q), t=(zh,en)=>english?en:zh, name=k=>t(...names[k]);
    const sec=n=>scale(n/hz)+'s';
    const entityKind=u=>u.id<0?'beacon':u.kind||'mine';
    const side=u=>u.id<0?u.owner===0?t('蓝方','Blue'):u.owner===1?t('红方','Red'):t('中立','Neutral'):u.side===0?t('蓝方','Blue'):u.side===1?t('红方','Red'):u.side===2?t('野外','Wild'):t('矿区','Mine');
    const source=()=>kind==='beacon'?frame.beacons:kind==='mine'?frame.mines:types[kind].bounty?frame.creeps:types[kind].r!=null?frame.buildings:frame.units;
    const picture=(node,k,team=0,tier=1)=>icon?.(node,k,team,tier);
    root.classList.add('pine-codex');
    function layout() {
      lastList=lastSheet=lastIcon=null;
      const label=t('战场图鉴','Field guide');
      root.setAttribute('aria-label',label);
      root.innerHTML=`<div class="pc-top">
        <strong>${glyph('book')}${label}</strong>
        <label><select class="pc-compare" aria-label="${t('属性对比','Compare')}">
          <option value="">${t('对比兵种','Compare unit')}</option>
          ${kinds.map(k=>`<option value="${k}">${t('对比 ','vs ')}${name(k)}</option>`).join('')}
        </select></label>
        ${returnToMap?`<button data-up>↑ ${t('战场','Map')}</button>`:''}
      </div>
      <div class="pc-index">${kinds.map(k=>`<button data-page="${k}" title="${name(k)}">${canvas}<span>${name(k)}</span></button>`).join('')}</div>
      <div class="pc-body">
        <div class="pc-card">
          <div class="pc-id">
            <button type="button" class="pc-portrait" data-sculpt title="${t('在展厅查看模型','Inspect 3D model')}">${canvas}<span>3D</span></button>
            <div><div class="pc-title"></div>
              <div class="pc-life"><i></i><b></b></div>
              <div class="pc-power"><i></i><b></b></div>
              <div class="pc-task"></div>
            </div>
          </div>
          <div class="pc-level"></div>
          <div class="pc-growth"></div>
          <div class="pc-track">
            <select aria-label="${t('查看场上个体','Inspect on field')}"></select>
            <button data-locate>${glyph('aim')}${t('定位','Locate')}</button>
          </div>
        </div>
        <div class="pc-mid"><div class="pc-heading"></div><div class="pc-stats"></div><div class="pc-now"></div></div>
        <div class="pc-details"></div>
      </div>`;
      for (const b of root.querySelectorAll('[data-page]')) picture(b.firstChild,b.dataset.page);
      $('.pc-compare').value=compare;
      $('[data-locate]').hidden=!select;
    }

    function stats(k,lv) {
      const a=types[k];
      if(k==='beacon') {
        const {beacon:b,recovery:r}=rules.vision;
        return {sight:b.sight,radius:b.radius,capture:sec(b.ticks),rest:b.rest,delay:sec(r.delay),heal:r.hp,regen:r.mana};
      }
      if (!a) return {harvest:sec(rules.harvest),load:rules.load,area:'1×1'};
      const v={};
      v.hp=a.hp+(lv-1)*(a.growth||0);
      if (rules.vision?.sight[k]) v.sight=rules.vision.sight[k];
      if (a.mana) v.mp=a.mana+(lv-1)*a.manaGrowth;
      if (a.dmg) {
        v.atk=a.dmg+(a.hero?(lv-1)*2:0);
        if(a.antiAir)v.flak=v.atk+(a.flak||0);
        v.range=a.range;
        v.cd=sec(a.cd);
        v.dps=scale(v.atk*hz/a.cd);
      }
      if (a.step) v.speed=scale(hz/a.step);
      if (a.step && version>=5) v.armor=a.armor||0;
      if (a.regen) v.regen=a.regen;
      if (a.cost!=null) v.cost=a.cost;
      if (a.train) v.train=sec(a.train);
      if (a.pop) v.pop=a.pop;
      if (a.build) v.build=sec(a.build);
      if (a.r!=null) v.area=(a.r*2+1)+'×'+(a.r*2+1);
      if (a.supply) v.supply='+'+a.supply;
      if (a.bounty) Object.assign(v,{bounty:a.bounty,alert:a.alert,leash:a.leash});
      if (k==='worker') Object.assign(v,{harvest:sec(rules.harvest),load:rules.load});
      return v;
    }
    const labels={
      flak:['对空','vs Air'],hp:['生命','HP'],mp:['法力','MP'],atk:['攻击','Attack'],range:['射程','Range'],cd:['间隔','Interval'],
      dps:['秒伤','DPS'],speed:['格/秒','Tiles/s'],armor:['远防','Armor'],regen:['回蓝/秒','MP/s'],
      cost:['金币','Gold'],train:['训练','Train'],pop:['人口','Pop'],build:['工期','Build'],area:['占地','Size'],
      supply:['供给','Supply'],bounty:['赏金','Bounty'],alert:['警戒','Alert'],leash:['追击','Leash'],
      sight:['视野','Sight'],capture:['占领','Capture'],radius:['占领范围','Radius'],rest:['补给范围','Supply'],
      heal:['回血/秒','HP/s'],delay:['脱战','Delay'],harvest:['采集','Gather'],load:['载金','Load']
    };
    function sheet(spec,lv) {
      root.dataset.unit=kind;
      for(const b of root.querySelectorAll('[data-page]')) b.setAttribute('aria-pressed',b.dataset.page===kind);
      for(const o of $('.pc-compare').options) o.disabled=o.value===kind;
      const levelsBar=$('.pc-level');
      levelsBar.hidden=!spec.hero;
      if(spec.hero) levelsBar.innerHTML=`<button data-level="0" aria-pressed="${!level}">${t('实战','Live')}</button>`+
        levels.map((_,i)=>`<button data-level="${i+1}" aria-label="${t('等级预览 ','Preview level ')}${i+1}" aria-pressed="${level===i+1}">${i+1}</button>`).join('');
      const title=name(kind)+(spec.hero?' Lv.'+lv:'');
      value($('.pc-title'),title);
      const growth=$('.pc-growth');
      growth.hidden=!spec.hero;
      if (spec.hero) {
        const role=kind==='vanguard'?t('近战突击','Melee'):t('远程支援','Support');
        const unlock=spells[spec.ultimate].level;
        growth.innerHTML=`<b>${role}</b> · ${t('每级','Per level')} +${spec.growth} HP${spec.mana?' +'+spec.manaGrowth+' MP':''} +2 ${t('攻击','ATK')}<br>`+
          t(`9 格内参与击杀获得经验，${unlock} 级解锁${name(spec.ultimate)}。阵亡重招保留等级。`,
            `Earn XP within 9 tiles of a kill. Unlock ${name(spec.ultimate)} at Lv.${unlock}. Recruits keep their level.`);
        const bonus=types.rider.bonus?.[kind];
        if (bonus) growth.innerHTML+=t(`骑兵对其额外造成 ${bonus} 点伤害。`,` Riders deal +${bonus} damage.`);
      }
      const a=stats(kind,lv), other=types[compare]?.hero?lv:1;
      const b=compare?stats(compare,other):{};
      $('.pc-heading').innerHTML=compare?`<b>${name(kind)}</b> vs <i>${name(compare)}${types[compare]?.hero?' Lv.'+other:''}</i>`:
        t('基础属性','Base stats');
      $('.pc-stats').innerHTML=Object.keys({...a,...b}).map(id=>
        `<div>${t(...labels[id])}<b>${a[id]??'–'}</b>${compare?`<i>${b[id]??'–'}</i>`:''}</div>`).join('');
      const row=(key,title,detail,id='')=>`<div class="pc-row">
        <div>${glyph(key)}</div><div><strong>${title}</strong>${id?`<b data-cool="${id}"></b>`:''}<div>${detail}</div></div></div>`;
      let html='';
      if (spec.hero) {
        for (const id of [spec.skill,spec.ultimate]) {
          const s=spells[id], power=s.power+Math.max(0,lv-s.level)*s.growth;
          const effect=id==='mend'?t('治疗','Heal'):id==='sanctuary'?t('护盾','Shield'):t('伤害','Damage');
          const info=`${t('射程','Range')} ${s.range} · ${t('半径','Radius')} ${s.radius} · ${t('冷却','CD')} ${sec(s.cd)}`+
            (s.mana?` · <em>${s.mana} ${t('法力','MP')}</em>`:'');
          const desc=t(...effects[id]);
          html+=row(id,name(id)+'　'+effect+' '+power+(s.duration?' / '+sec(s.duration):''),desc+'<br>'+info,id);
        }
        const sword=kind==='vanguard';
        html+=row('aura',sword?t('鼓舞光环','Inspiration'):t('守护光环','Protection'),
          spec.aura+t(' 格内',' tiles · ')+(sword?t('己方战斗单位普攻 +2','Allied combat units gain +2 attack'):t('己方单位减伤 20%','Allies take 20% less damage')));
        const r=rules.recall;
        if(r)html+=row('aura',t('集结回城','Recall'),
          t(`二本解锁，距主城 ≥${r.minRange} 格。引导 ${sec(r.channel)}，携带 ${r.radius} 格内最多 ${r.allies} 名地面战友。英雄或主城被击杀会打断。<br>全队冷却 ${sec(r.cd)} · <em>${r.mana} 法力</em>`,
            `Tier II, at least ${r.minRange} tiles from home. Channel for ${sec(r.channel)} with up to ${r.allies} ground allies within ${r.radius} tiles. Losing the hero or keep interrupts it.<br>Team CD ${sec(r.cd)} · <em>${r.mana} MP</em>`),'recall');
      } else html=traits(spec,row);
      $('.pc-details').innerHTML=html;
    }

    function traits(a,row) {
      const c=construction;
      const advantages=Object.entries(a.bonus||{}).map(([enemy,v])=>name(enemy)+' +'+v);
      const counters=Object.entries(types).filter(([,v])=>v.bonus?.[kind])
        .map(([k,v])=>name(k)+' +'+v.bonus[kind]);
      let html='';
      if(kind==='beacon') {
        const {beacon:b,recovery:r,ridgeSight,brushArmor,waterDelay}=rules.vision;
        return row('aim',t('争夺视野','Scout the frontier'),
          t(`地面战斗单位在 ${b.radius} 格内驻守 ${sec(b.ticks)} 即可占领。双方同时在场时暂停，撤离后进度衰减。所有权公开，不计入建筑胜负。`,
            `Keep ground troops within ${b.radius} tiles for ${sec(b.ticks)}. Contesting freezes progress, leaving reverses it. Ownership is public and does not count toward elimination.`))+
          row('mend',t('休整补给','Field supplies'),
            t(`脱战 ${sec(r.delay)} 后，己方安全烽火台或主城 ${b.rest} 格内的战斗单位每秒回复 ${r.hp} 生命，英雄额外回复 ${r.mana} 法力。`,
              `After ${sec(r.delay)} outside combat, troops within ${b.rest} tiles of a secure beacon or keep regain ${r.hp} HP per second. Heroes also regain ${r.mana} extra MP per second.`))+
          row('wall',t('地形与通行','Terrain'),
            t(`高地视野 +${ridgeSight}，林地远程普攻减伤 ${brushArmor}，浅水每步多用 ${sec(waterDelay)}。三种地形均可通行。`,
              `Ridges grant +${ridgeSight} sight, brush reduces ranged hits by ${brushArmor}, shallows cost ${sec(waterDelay)} per step. All are passable.`));
      }
      if (kind==='worker'||kind==='mine') {
        html+=row('coin',t('往返采矿','Gather gold'),
          t('邻格采集，送到完工主城或矿站后入账。','Mine from an adjacent tile. Deliver to a keep or depot.'));
        if(kind==='mine') html+=row('wall',t('矿区','Mine site'),t('耗尽后留下矿坑，仍占一格。','A depleted pit still occupies its tile.'));
        if(c&&kind==='worker') html+=row('wall',t('修理完工建筑','Repair buildings'),
          t('每','Every ')+sec(c.repairTime)+' · '+c.repairGold+t(' 金恢复至多 ',' gold restores up to ')+c.repairHp+' HP');
      }
      if (a.bounty) {
        html+=row('aim',t('守卫矿区','Mine sentry'),t('目标离开追击范围后，返回巢穴休息回血。','Returns home to heal when targets leave pursuit range.'));
        html+=row('coin',t('赏金归属','Bounty'),t('击杀当帧伤害较高的一方得金，等量平分。','Higher damage on the final tick earns the gold. Ties split it.'));
      }
      if (a.r!=null) {
        const task={
          base:types.vanguard?t('训练工人和英雄，自动射击，接收矿金。','Recruits workers and heroes, fires and receives gold.'):
            t('训练工人，自动射击，接收矿金。','Trains workers, fires and receives gold.'),
          camp:t('就近接收工人运回的金矿，缩短往返距离。','Shortens the trip from a mine to a drop-off point.'),
          farm:t('完工后增加人口上限，地图上限为 ','Adds capacity when complete. Map limit ')+rules.maxUnits,
          tower:t('自动攻击射程内的敌军和野怪。','Fires at hostile units and wildlife in range.'),
          port:t('风鸢侦察、烬翼喷火、云鲸拆塔。升级主城后解锁云鲸。','Train a Windkite or Emberwing. A tier II keep unlocks Cloudwhales.'),
          barracks:['guard','bow','rider','giant'].map(name).join(' · ')
        };
        html+=row('wall',kind==='barracks'||kind==='port'?t('训练部队','Recruitment'):t('建筑作用','Function'),task[kind]);
        if (kind==='base'&&rules.upgrade)
          html+=row('coin',t('升级主城','Tier II'),rules.upgrade.cost+t(' 金',' gold')+' · '+sec(rules.upgrade.time)+t(' · 解锁第二位英雄',' · Unlocks second hero')+(types.whale?t('与云鲸',' and Cloudwhale'):''));
        if (a.build&&c)
          html+=row('wall',t('协同建造','Build speed'),Array.from({length:c.maxBuilders},(_,i)=>
            (i+1)+(i===c.maxBuilders-1?'+':'')+t(' 人 ',i?' workers ':' worker ')+(1+i*c.assistRate)+'×').join(' · '));
        counters.push(name('giant')+' +'+(types.giant.siege||10));
      }
      if (a.air) {
        html+=row('aim',t('空中单位 · 空港训练','Flight · Skyport'),
          t('飞越建筑、矿脉、部队和水面。不受地形影响，不能占领或干扰烽火台。','Flies over troops, structures and mines. Ignores terrain. Cannot take or contest a beacon.'));
        if(kind==='kite')html+=row('aim',t('拦截','Intercept'),
          t('自动索敌时优先拦截空军，也能袭击地面。','Prioritizes air targets. Also attacks the ground.'));
        if(a.splash)html+=row('storm',t('溅射','Splash'),
          t('只对地。相邻 1 格内敌方地面部队承受半额攻击，再扣远防。','Ground only. Half power against adjacent enemy troops, before armor.'));
        if(a.structures)html+=row('wall',t('二级主城 · 攻城','Tier II · Siege'),
          t('仅能炮击建筑和地基。派风鸢护航，先清除弓手。','Only fires at structures and foundations. Escort it past enemy archers.'));
        for(const [k,v] of Object.entries(types))if(v.antiAir)counters.push(name(k)+(v.flak?' +'+v.flak:''));
      }
      if (a.flak) advantages.push(t('对空','Air')+' +'+a.flak);
      if (kind==='giant') advantages.push(t('建筑','Buildings')+' +'+(a.siege||10));
      if (advantages.length) html+=row('cleave',t('攻击加成','Attack bonus'),advantages.join(' · '));
      if (counters.length) html+=row('aim',t('受克制','Vulnerable to'),counters.join(' · '));
      if (a.armor) html+=row('wall',t('护甲','Armor'),t('每次受到远程普攻时减免 ','Reduces each ranged hit by ')+a.armor);
      return html;
    }

    function bar(q,label,n,max) {
      const node=$(q);
      node.hidden=max==null;
      if (node.hidden) return;
      node.firstChild.style.width=Math.min(100,n*100/max)+'%';
      value(node.lastChild,label+' '+n+' / '+max);
    }
    function task(u) {
      if (!u) return t('未在场 · 基础预览','Off field · Preview');
      if(u.remembered)return t('上次情报','Last sighting');
      if(kind==='beacon')return u.contested?t('争夺中','Contested'):u.progress==null?t('视野之外','Out of sight'):
        u.progress?t('正在占领','Capturing'):u.owner<0?t('中立','Neutral'):t('补给中','Resupply');
      if(u.channelUntil)return t('回城引导 ','Recall ')+sec(u.channelUntil-frame.tick);
      if(u.contact)return t('视野内 · 敌军','Visible contact');
      if (kind==='mine') return u.gold?t('可采集','Mineable'):t('已枯竭','Depleted');
      if (u.left) return t('施工 ','Building ')+Math.floor(100*(1-u.left/types[kind].build))+'%'+
        (u.builders!=null?' · '+u.builders+t(' 人',' workers'):'');
      if (u.upgrade) return t('升本 ','Upgrade ')+sec(u.upgrade);
      if (u.training) return name(u.training.kind)+' · '+sec(u.training.left);
      if (u.cd) return t('普攻冷却 ','Attack CD ')+sec(u.cd);
      if (u.order) return (orders[u.order[0]]?t(...orders[u.order[0]]):'')+(u.cargo?' · '+u.cargo+t(' 金',' gold'):'');
      return u.tier?t('主城等级 ','Tier ')+u.tier:t('已完工','Complete');
    }
    function refresh() {
      if (!frame) return;
      const spec=types[kind]||{};
      const list=source().filter(u=>entityKind(u)===kind);
      // Never silently substitute an opposing hero after the tracked one dies.
      actor=preferred==null?list[0]:list.find(u=>u.id===preferred);
      const lv=level||actor?.level||1, live=level?null:actor;
      const next=[kind,lv,compare,level].join();
      if (lastSheet!==next) {
        sheet(spec,lv);
        lastSheet=next;
      }
      const picker=$('.pc-track select');
      const key=kind+':'+Boolean(actor)+':'+list.map(u=>u.id+'/' +(u.owner??'')).join();
      if (lastList!==key) {
        const empty=actor?'':`<option value="" disabled selected>${t('未在场','Off field')}</option>`;
        picker.innerHTML=empty+list.map(u=>`<option value="${u.id}">${side(u)} #${Math.abs(u.id)}</option>`).join('');
        picker.disabled=!list.length;
        lastList=key;
      }
      const id=String(actor?.id??'');
      if (picker.value!==id) picker.value=id;
      $('[data-locate]').disabled=!actor;
      const artKey=[kind,actor?.side??actor?.owner,actor?.tier].join();
      if (artKey!==lastIcon) {
        picture($('.pc-portrait canvas'),kind,actor?.side??actor?.owner,actor?.tier);
        root.dataset.team=actor?.side??actor?.owner??'';
        lastIcon=artKey;
      }
      const health=live?.maxHp??spec.hp+(lv-1)*(spec.growth||0);
      const mana=live?.maxMana??(spec.mana?spec.mana+(lv-1)*spec.manaGrowth:null);
      if(kind==='beacon'){
        bar('.pc-life','',actor?.progress||0,rules.vision.beacon.ticks);
        value($('.pc-life b'),actor?side(actor)+' · '+Math.floor((actor.progress||0)*100/rules.vision.beacon.ticks)+'%':'–');
        if(!actor?.progress)value($('.pc-life b'),actor?side(actor):'–');
      } else if (kind==='mine') {
        bar('.pc-life','',1,1);
        value($('.pc-life b'),(actor?.gold||0)+t(' 金',' gold'));
      } else if(live?.remembered&&live.hp==null){
        bar('.pc-life','',0,health);
        value($('.pc-life b'),t('生命未知','HP unknown'));
      } else bar('.pc-life','HP',live?.hp??health,health);
      bar('.pc-power','MP',live?.mana??mana,mana);
      const status=live?.contact||live?.remembered||live?.channelUntil?task(live):live?.shield?t('护盾 ','Shield ')+live.shield+' · '+sec(live.shieldUntil-frame.tick):
        live?.level?'XP '+live.xp+' / '+(levels[lv]??t('满级','Max')):level?t('等级预览','Preview')+' · '+levels[lv-1]+' XP':task(live);
      value($('.pc-task'),status);
      const effectsNow=$('.pc-now');
      effectsNow.hidden=!spec.train||!types.vanguard;
      if (!effectsNow.hidden) {
        const buffs=[];
        if (live) {
          if (live.level) buffs.push(task(live));
          if(rules.vision) {
            const k=frame.terrain[live.y][live.x],v=rules.vision;
            if(!spec.air&&k==='#')buffs.push(t('高地 · 视野 +','Ridge · Sight +')+v.ridgeSight);
            if(!spec.air&&k==='T')buffs.push(t('林地 · 远防 +','Brush · Armor +')+v.brushArmor);
            if(!spec.air&&k==='~')buffs.push(t('浅水 · 每步 +','Shallows · Step +')+sec(v.waterDelay));
            if(frame.tick-live.restTick<=hz)buffs.push(t('补给中','Restoring'));
          }
          for (const h of frame.units) {
            if (!h.level||h.side!==live.side||Pine.dist(h,live)>types[h.kind].aura) continue;
            if (h.kind==='vanguard'&&kind!=='worker') buffs.push(t('鼓舞 +2 攻击','Inspiration +2 ATK'));
            if (h.kind==='sage') buffs.push(t('守护减伤 20%','Protection −20%'));
          }
        }
        value(effectsNow,buffs.join(' · '));
      }
      for (const b of root.querySelectorAll('[data-cool]')) {
        const id=b.dataset.cool, s=spells[id], cd=live?.[id===spec.skill?'skillCd':'ultCd'];
        if(id==='recall') {
          const team=frame.teams[live?.side],r=rules.recall;
          const home=frame.buildings.find(o=>o.side===live?.side&&o.kind==='base');
          const state=!live?t('预览','Preview'):live.channelUntil?sec(live.channelUntil-frame.tick):
            live.contact?t('未知','Unknown'):!home?t('主城已毁','Keep lost'):team.tier<2?t('二本解锁','Tier II'):
            team.recallAt>frame.tick?sec(team.recallAt-frame.tick):live.mana<r.mana?t('缺蓝','Low MP'):
            Pine.dist(live,home)<r.minRange?t('距主城过近','Near home'):'';
          b.dataset.ready=state?'wait':'yes';
          value(b,state||t('就绪','Ready'));
          continue;
        }
        const locked=lv<s.level, low=live&&s.mana>live.mana;
        const active=live&&frame.effects?.some(e=>e.id===live.id&&e.skill===id);
        b.dataset.ready=locked?'locked':active?'cast':!live||live.contact||cd||low?'wait':'yes';
        value(b,locked?t('解锁 Lv.','Unlock Lv.')+s.level:!live?t('预览','Preview'):active?t('施放中','Casting'):live.contact?t('未知','Unknown'):cd?sec(cd):low?t('缺蓝','Low MP'):t('就绪','Ready'));
      }
    }
    function choose(k,id) {
      if (!kinds.includes(k)) return;
      kind=k;
      preferred=id;
      if (compare===k) compare=$('.pc-compare').value='';
      level=0;
      refresh();
    }
    root.onclick=e=>{
      const b=e.target.closest('button');
      if (!b) return;
      const d=b.dataset;
      if (d.sculpt!=null) gallery?.({kind,english,rules,side:actor?.side??actor?.owner,tier:actor?.tier});
      if (d.page) choose(d.page);
      if (d.level!=null) { level=Number(d.level);refresh(); }
      if (d.locate!=null&&actor) { level=0;refresh();select?.(actor.id); }
      if (d.up!=null) returnToMap?.();
    };
    root.onchange=e=>{
      if (e.target.matches('.pc-compare')) compare=e.target.value;
      else { preferred=Number(e.target.value);level=0; }
      refresh();
    };
    layout();
    return {
      select:choose,
      update(s,unit,en=false,force=false) {
        const id=unit?.id??unit;
        if (!force && s===frame && id===selectedId && en===english) return;
        frame=s;
        if (english!==en) { english=en;layout(); }
        if (id!=null&&(force||id!==selectedId)) {
          const u=typeof unit==='object'?unit:[...s.units,...s.buildings,...(s.creeps||[]),...s.mines,...(s.beacons||[])].find(o=>o.id===id);
          if (u&&kinds.includes(entityKind(u))) {
            selectedId=id;
            choose(entityKind(u),id);
            return;
          }
        }
        selectedId=id;
        refresh();
      }
    };
  }
  return {mount,names};
})();
