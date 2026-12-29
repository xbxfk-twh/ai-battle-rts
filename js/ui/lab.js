'use strict';

// Small paired trials. Every candidate sees the same ore fields and both
// spawns. Keep the validation seeds separate from parameter selection.
const PineLab=(()=>{
  const Game=typeof module==='undefined'?Pine:require('../core/game.js');
  const AI=typeof module==='undefined'?Bots:require('../core/bots.js');
  const uint=n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff;
  function config({size,seed,players,params=[]}) {
    if(!Object.hasOwn(Game.sizes,size)||!uint(seed)||!Array.isArray(players)||players.length!==2||
        players.some(p=>!AI.names.includes(p)))throw Error('Invalid matchup');
    return {size,seed,players:[...players],params:players.map((p,i)=>AI.parameters(p,params[i]))};
  }
  const link=options=>'#duel='+encodeURIComponent(JSON.stringify(config(options)));
  function parse(hash) {
    if(!hash.startsWith('#duel=')||hash.length>2400)return;
    try{return config(JSON.parse(decodeURIComponent(hash.slice(6).split('&',1)[0])));}catch{return;}
  }
  async function trial(options,key,pump=()=>true) {
    const {seed,size,players,params}=config(options),base=params[0][key];
    if(!Object.hasOwn(params[0],key))throw Error('Unknown parameter');
    const candidates=[base,...AI.duellists[players[0]].space[key].filter(n=>n!==base)];
    const seeds=Array.from({length:5},(_,i)=>(seed+Math.imul(104729,i+1))>>>0);
    let done=0;
    const total=candidates.length*6+8;
    async function evaluate(value,maps) {
      const values=[{...params[0],[key]:value},params[1]];
      let wins=0,draws=0,losses=0;
      for(const map of maps)for(const seat of [0,1]){
        const names=seat?[players[1],players[0]]:players;
        const game=new Game.Match(map,names,size);
        while(!game.state.result){
          if(!await pump(done,total,game.state.tick))throw Error('Cancelled');
          for(let n=0;n<12&&!game.state.result;n++)game.advance(names.map((name,i)=>
            AI.decide(name,game.state,i,values[i^seat])));
        }
        const {winner}=game.state.result;
        if(winner===seat)wins++;else if(winner<0)draws++;else losses++;
        done++;
      }
      return {value,wins,draws,losses,score:wins+draws/2};
    }
    const rows=[];
    for(const n of candidates)rows.push(await evaluate(n,seeds.slice(0,3)));
    const best=rows.reduce((a,b)=>b.score>a.score?b:a);
    const before=await evaluate(base,seeds.slice(3));
    const after=best.value===base?before:await evaluate(best.value,seeds.slice(3));
    return {key,base,rows,best,before,after,seeds,games:done};
  }
  function mount({names,current,launch,pause,resume,save}) {
    const $=id=>document.getElementById(id);
    const box=document.createElement('dialog');
    box.id='workshop';
    box.setAttribute('aria-labelledby','lab-title');
    box.innerHTML=`
      <div class="lab-title"><h2 id="lab-title">AI 试炼</h2><span>本地对战 · 不计入排行榜</span>
        <button id="lab-close" aria-label="关闭">×</button></div>
      <div class="lab-body">
        <div class="lab-seed">
          <label>战场<select id="lab-map">
            <option value="small">林地 · 小</option><option value="medium">双湖 · 中</option>
            <option value="large">河谷 · 大</option></select></label>
          <label>种子<input id="lab-seed" inputmode="numeric" maxlength="10" required></label>
          <button id="lab-dice">随机</button><button id="lab-swap" title="交换策略及其参数">换边</button>
        </div>
        <div class="commanders">${[0,1].map(i=>`
          <section class="commander ${i?'red':'blue'}">
            <label>${i?'红方':'蓝方'}<select id="bot-${i}"></select></label>
            <p id="plan-${i}"></p>
            <div class="tuning" id="settings-${i}"></div>
            <div class="lab-exports"><button id="reset-${i}">重置</button>
              <button id="export-${i}" title="下载完整的 .bot.js 策略文件">导出 AI ↓</button></div>
          </section>`).join('')}</div>
        <details id="trial">
          <summary>试训蓝方 AI</summary>
          <div class="trial-input"><label>对比参数<select id="axis"></select></label>
            <button id="train">开始试训</button></div>
          <p>在本图 3 个新种子上逐项换边对战。按胜 1 分、平 0.5 分选出最高分，原方案并列最高时保留原值。再用另外 2 个种子复测。</p>
          <div id="trial-result" aria-live="polite"></div>
        </details>
        <div class="lab-error" role="status"></div>
        <div class="lab-foot"><span>导出后改名为 GitHub 用户名.bot.js，按<a href="https://github.com/xbxfk-twh/ai-battle-rts/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener noreferrer">参赛指南</a>提交。</span>
          <button id="lab-play">开始对战 ▶</button>
        </div>
      </div>`;
    document.body.append(box);
    const text={miners:'矿工目标',workers:'矿工目标',tech:'升本秒数',wave:'集结人数',bows:'弓手配额',
      raid:'袭矿骑兵',raiders:'侦察骑兵',retreat:'撤退血量',expandAt:'扩矿秒数',adapt:'地图适配',air:'空军编额'};
    const describe={
      ember:'烬翼跨越防线，骑兵跟进袭矿。',tide:'星祈护阵，风鸢拦截，云鲸攻城。',
      kestrel:'护矿、侦察，步弓协同集火。',bastion:'塔楼掩护矿线，集结重装部队攻城。',
      starter:'新手模板，集中训练近卫和弓手。',rush:'抢出首位英雄，快速正面压制。',
      forge:'保护分矿，推进重装攻城。',flank:'侧翼绕行，骑兵切断采矿。'
    };
    const display=(k,v)=>k==='adapt'?v?'开启':'关闭':v+(k==='retreat'?'%':['tech','expandAt'].includes(k)?' 秒':'');
    const status=box.querySelector('.lab-error');
    const result=$('trial-result');
    let draft,run,paused=false,dirty=false;
    const error=msg=>{status.textContent=msg;};
    function edit() {
      error('');result.replaceChildren();dirty=true;
    }
    function render(i) {
      const name=draft.players[i],ai=AI.duellists[name],params=draft.params[i];
      $('bot-'+i).value=name;
      $('plan-'+i).textContent=describe[name];
      $('reset-'+i).disabled=$('export-'+i).disabled=!ai;
      const panel=$('settings-'+i);
      panel.replaceChildren();
      if(!ai)panel.textContent='固定陪练策略';
      if(!i){$('trial').hidden=!ai;$('axis').replaceChildren();}
      for(const [key,choices] of Object.entries(ai?.space||{})){
        const label=document.createElement('label'),select=document.createElement('select');
        label.textContent=text[key];
        select.dataset.option=key;
        for(const v of choices.slice().sort((a,b)=>a-b))select.add(new Option(display(key,v),String(v)));
        select.value=String(params[key]);
        select.onchange=()=>{params[key]=Number(select.value);edit();};
        label.append(select);panel.append(label);
        if(!i)$('axis').add(new Option(text[key],key));
      }
      if(name==='ember') {
        const note=document.createElement('small');
        note.textContent='适配开启时，小图多 1 名矿工、晚 18 秒升本，大图多 1 名矿工。';
        panel.append(note);
      }
    }
    function draw() {
      $('lab-map').value=draft.size;
      $('lab-seed').value=draft.seed;
      render(0);render(1);
    }
    function read() {
      const seed=$('lab-seed').value.trim();
      if(!/^\d{1,10}$/.test(seed)||!uint(Number(seed))){
        error('种子需为 0 到 4294967295 之间的整数。');
        $('lab-seed').focus();return;
      }
      draft.seed=Number(seed);
      draft.size=$('lab-map').value;
      return config(draft);
    }
    for(const i of [0,1]){
      const choice=$('bot-'+i);
      for(const name of Object.keys(describe))choice.add(new Option(names.get(name),name));
      choice.onchange=()=>{
        draft.players[i]=choice.value;
        draft.params[i]=AI.parameters(choice.value);
        edit();render(i);
      };
      $('reset-'+i).onclick=()=>{draft.params[i]=AI.parameters(draft.players[i]);edit();render(i);};
      $('export-'+i).onclick=()=>{
        const name=draft.players[i];
        save(name+'-'+(i?'red':'blue')+'.bot.js',AI.entry(name,draft.params[i]),'text/javascript');
      };
    }
    $('lab-dice').onclick=()=>{edit();$('lab-seed').value=crypto.getRandomValues(new Uint32Array(1))[0];};
    $('lab-map').onchange=$('lab-seed').oninput=$('axis').onchange=edit;
    $('lab-swap').onclick=()=>{
      draft.players.reverse();draft.params.reverse();edit();render(0);render(1);
    };
    function lock(busy) {
      box.querySelectorAll('.lab-seed button,.lab-seed input,select,#lab-play').forEach(el=>el.disabled=busy);
      box.querySelectorAll('.lab-exports').forEach(el=>el.inert=busy);
      $('train').textContent=busy?'停止试训':'开始试训';
    }
    function stop() {run=null;lock(false);}
    function review(report) {
      const {rows,best,base,before,after,seeds,key,games}=report;
      const name=v=>display(key,v);
      const tally=v=>v.wins+'胜 '+v.draws+'平 '+v.losses+'负';
      const heading=document.createElement('p');
      heading.textContent=text[key]+' · '+games+' 局 · 复测仅供参考';
      const table=document.createElement('table');
      for(const row of rows) {
        const tr=table.insertRow();
        for(const value of [name(row.value)+(row.value===base?'（原）':''),tally(row),row.score+' 分'])
          tr.insertCell().textContent=value;
        if(row===best)tr.className='winner';
      }
      const summary=document.createElement('p');
      summary.textContent='复测　'+name(base)+' '+tally(before)+(best.value===base?'，保留当前方案。':
        '　→　'+name(best.value)+' '+tally(after));
      const meta=document.createElement('small');
      meta.textContent='试训 '+seeds.slice(0,3).join(' / ')+'　复测 '+seeds.slice(3).join(' / ');
      result.replaceChildren(heading,table,summary,meta);
      if(best.value!==base) {
        const apply=document.createElement('button');
        apply.textContent='采用 '+text[key]+' '+name(best.value);
        apply.onclick=()=>{
          draft.params[0][key]=best.value;render(0);$('axis').value=key;
          apply.disabled=true;apply.textContent='已采用';dirty=true;
        };
        result.append(apply);
      }
    }
    $('train').onclick=async()=>{
      if(run){stop();result.textContent='试训已停止，参数未改动。';return;}
      const match=read();
      if(!match)return;
      const token=run={};lock(true);
      let drawn=0;
      result.textContent='准备试训…';
      try{
        const tested=await trial(match,$('axis').value,async(done,total)=>{
          if(performance.now()-drawn>24){
            result.textContent='已完成 '+done+' 局，最多 '+total+' 局…';
            await new Promise(r=>requestAnimationFrame(r));
            drawn=performance.now();
          }
          return token===run;
        });
        if(token===run)review(tested);
      }catch(e){if(token===run)result.textContent='无法完成试训。';}
      finally{if(token===run)stop();}
    };
    box.onclose=()=>{stop();if(paused)resume();};
    $('lab-close').onclick=()=>box.close();
    $('lab-play').onclick=()=>{
      const match=read();if(!match)return;
      paused=false;dirty=false;
      box.close();
      launch(match);
    };
    const open=()=>{
      paused=pause();
      if(!dirty||!draft){
        const from=current();
        draft=config({...from,players:from.players.every(p=>AI.names.includes(p))?from.players:['ember','kestrel']});
        draw();result.replaceChildren();error('');
      }
      box.showModal();
    };
    $('lab').onclick=open;
    return {open,reset(){dirty=false;}};
  }
  return {config,link,parse,trial,mount};
})();
if(typeof module!=='undefined')module.exports=PineLab;
