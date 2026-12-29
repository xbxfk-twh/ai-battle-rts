'use strict';

// A commander is one seat at the usual referee. Keep UI plans outside the log.
// Both planners can act only on observations, once per game second.
const PinePilot=(()=>{
  const browser=typeof module==='undefined';
  const game=browser?Pine:require('./game');
  const bots=browser?Bots:require('./bots');
  const watch=browser?PineWatch:require('../ui/director');
  const {types,dist,HZ}=game;
  const ours=u=>u.side===0;
  const cost=k=>k==='upgrade'?game.upgrade.cost:types[k].cost;
  const canTrain=(b,k)=>!b.left&&(k==='upgrade'?b.kind==='base':game.producer(k)===b.kind);
  // Eligibility controls the queue. Temporary shortages never erase a queued order.
  function blocked(s,b,k) {
    if(!b||!ours(b)||!canTrain(b,k))return '需要已完工的生产建筑';
    const team=s.teams[0],spec=types[k];
    if(k==='upgrade'&&(b.tier===2||b.upgrade))return '已经升级';
    if(spec?.tier>team.tier)return '二级主城解锁云鲸';
    if(spec?.hero){
      if(s.units.some(u=>ours(u)&&u.kind===k))return '该英雄已出战';
      if(!team.heroes[k]&&Object.keys(team.heroes).length>=team.tier)return '二级主城解锁第二位英雄';
    }
    if(spec?.hero&&b.training?.kind===k)return '该英雄正在训练';
    return '';
  }
  function training(s,b,k) {
    return blocked(s,b,k)||waiting(s,b,k);
  }
  function waiting(s,b,k) {
    if(b.training||b.upgrade)return '生产中';
    const team=s.teams[0],gold=cost(k)-team.gold,pop=(types[k]?.pop||0)+team.pop-team.cap;
    const missing=[];
    if(gold>0)missing.push(gold+' 金');
    if(pop>0&&types[k]?.pop)missing.push(pop+' 人口');
    return missing.length?'缺 '+missing.join('、'):'';
  }
  const nearest=(list,p)=>list.reduce((a,b)=>a&&dist(a,p)<=dist(b,p)?a:b,null);
  // Only visible contacts enter the warning system. A persistent contact
  // should not keep replacing build confirmations or player feedback.
  function airRaid(prev,s) {
    const inbound=(f,u)=>u?.side===1&&types[u.kind]?.air&&f.buildings.some(b=>
      ours(b)&&dist(b,u)<=10&&(b.kind==='base'||b.kind==='camp'||b.kind==='port'||b.kind==='barracks'));
    return s.units.find(u=>inbound(s,u)&&!inbound(prev,prev.units.find(v=>v.id===u.id)));
  }
  // Fan out near the destination. Put the front line on the far side of
  // the formation. Obstacles come only from the player's revealed map.
  function formation(s,units,p,op){
    if(!units.length)return [];
    const flyers=units.filter(u=>types[u.kind].air);
    if(flyers.length&&flyers.length!==units.length)
      return formation(s,units.filter(u=>!types[u.kind].air),p,op).concat(formation(s,flyers,p,op));
    // Keep large wings readable and leave room for an escort to turn.
    // Even in a corner there are 16 landing cells for at most 13 aircraft.
    const free=[],gap=flyers.length?2:1;
    for(let r=0;r<=6&&free.length<units.length;r+=gap) {
      for(let y=p.y-r;y<=p.y+r;y+=gap)for(let x=p.x-r;x<=p.x+r;x+=gap) {
        if(dist({x,y},p)!==r||!s.terrain[y]?.[x])continue;
        if(flyers.length||!s.mines.some(m=>m.x===x&&m.y===y)&&!s.buildings.some(b=>dist(b,{x,y})<=types[b.kind].r))free.push({x,y});
      }
    }
    const d=q=>(p.x-q.x)**2+(p.y-q.y)**2;
    const dx=p.x-units.reduce((v,u)=>v+u.x,0)/units.length;
    const dy=p.y-units.reduce((v,u)=>v+u.y,0)/units.length;
    const cells=free.sort((a,b)=>d(a)-d(b)).slice(0,units.length);
    cells.sort((a,b)=>(b.x-a.x)*dx+(b.y-a.y)*dy);
    return units.slice().sort((a,b)=>types[a.kind].range-types[b.kind].range)
      .slice(0,cells.length).map((u,i)=>[op,u.id,cells[i].x,cells[i].y]);
  }
  function castable(s,u,k,p) {
    const spell=game.spells[k];
    if(!spell||!ours(u)||spell.hero!==u.kind||u.level<spell.level)return '英雄等级不足';
    if(u.channelUntil)return '正在回城';
    const cd=u[spell.level===1?'skillCd':'ultCd'];
    if(cd)return '冷却 '+(cd/HZ).toFixed(1)+' 秒';
    if(u.mana<spell.mana)return '法力不足';
    if(p&&dist(u,p)>spell.range)return '超出施法距离';
    return '';
  }
  function recall(s,u) {
    const r=game.rules.recall,b=s.buildings.find(b=>ours(b)&&b.kind==='base'&&b.tier===2);
    if(!b)return '需要二级主城';
    if(u.channelUntil)return '正在回城';
    if(s.teams[0].recallAt>s.tick)return '回城冷却 '+Math.ceil((s.teams[0].recallAt-s.tick)/HZ)+' 秒';
    if(u.mana<r.mana)return '法力不足';
    if(dist(u,b)<r.minRange)return '距离主城太近';
    return '';
  }
  class Orders {
    constructor(auto=true) {
      this.auto=auto;
      this.queue=new Map();
      this.pending=new Map();
      this.helpers=new Map();
      this.manual=new Set();
    }
    line(id){return this.queue.get(id)||[]}
    undo(){
      for(const [id,p] of this.helpers)if(this.pending.has(p.leader))this.helpers.delete(id);
      this.pending.clear();
    }
    enqueue(s,b,k){
      const reason=blocked(s,b,k);
      if(reason)return reason;
      const q=this.line(b.id);
      if(types[k]?.hero&&!s.teams[0].heroes[k]){
        const heroes=new Set(Object.keys(s.teams[0].heroes));
        for(const name of [...q,b.training?.kind])if(types[name]?.hero)heroes.add(name);
        if(!heroes.has(k)&&heroes.size>=s.teams[0].tier)return '二级主城解锁第二位英雄';
      }
      if((types[k]?.hero||k==='upgrade')&&q.includes(k))return '已在队列中';
      if(q.length>=8)return '队列已满';
      this.queue.set(b.id,[...q,k]);
      return '';
    }
    cancel(id,i) {
      const line=this.line(id);
      line.splice(i,1);
      if(!line.length)this.queue.delete(id);
    }
    order(cmd) {
      const [op,id]=cmd;
      // A hero may move and cast in the same order window.
      if(op==='recall')this.pending.delete(id);
      if(this.pending.get('s'+id)?.[0]==='recall')this.pending.delete('s'+id);
      if(op==='cast'||op==='recall')this.pending.set('s'+id,cmd);
      else{
        this.helpers.delete(id);
        this.pending.set(id,cmd);
      }
    }
    buildable(s,kind,p,leader){
      const spec=types[kind],r=spec.r;
      if(!game.vacant(s,kind,p.x,p.y))return '地形边界或占地重叠';
      let gold=s.teams[0].gold,sites=s.buildings.filter(ours).length;
      for(const u of s.units.filter(ours)){
        const cmd=this.pending.get(u.id);
        if(u.order[0]==='place'&&!cmd)sites++;
        if(u.id===leader||cmd?.[0]!=='build')continue;
        gold-=cost(cmd[2]);sites++;
        if(dist(p,{x:cmd[3],y:cmd[4]})<=r+types[cmd[2]].r)return '与计划中的建筑重叠';
      }
      if(sites>=game.sizes[s.size].maxBuildings)return '建筑数量已达上限';
      if(gold<spec.cost)return '还差 '+(spec.cost-gold)+' 金';
      return '';
    }
    build(s,workers,k,p){
      const leader=nearest(workers,p);
      if(!leader)return '请先选工人';
      const reason=this.buildable(s,k,p,leader.id);
      if(reason)return reason;
      this.order(['build',leader.id,k,p.x,p.y]);
      // Request help only after the foundation exists. The referee charges
      // full price once and applies its own cap and diminishing returns.
      for(const u of workers.filter(u=>u!==leader).slice(0,game.rules.construction.maxBuilders-1)){
        this.pending.delete(u.id);
        this.helpers.set(u.id,{...p,leader:leader.id,kind:k});
      }
      return '';
    }
    plan(s){
      const actors=new Map([...s.units,...s.buildings].filter(ours).map(o=>[o.id,o]));
      const out=[];
      for(const cmd of this.pending.values()){
        const [op,id]=cmd;
        if(!actors.has(id))continue;
        if(op==='hold')this.manual.add(id);
        else this.manual.delete(id);
        out.push(cmd);
      }
      for(const [id,p] of this.helpers){
        const leader=actors.get(p.leader);
        const b=s.buildings.find(o=>ours(o)&&o.kind===p.kind&&o.x===p.x&&o.y===p.y);
        const planned=this.pending.get(p.leader);
        if(actors.has(id)&&b?.left)out.push(['assist',id,b.id]);
        else if(actors.has(id)&&(planned?.[0]==='build'||leader?.order[0]==='place'))continue;
        this.helpers.delete(id);
      }
      this.pending.clear();
      for(const [id,q] of this.queue){
        const b=actors.get(id);
        if(!b){this.queue.delete(id);continue}
        const k=q[0];
        if(blocked(s,b,k))this.cancel(id,0);
        else if(!waiting(s,b,k))out.push(k==='upgrade'?['upgrade',id]:['train',id,k]);
      }
      for(const id of this.manual)if(!actors.has(id))this.manual.delete(id);
      if(this.auto){
        const mines=s.mines.filter(m=>m.gold>0);
        for(const u of s.units){
          if(!ours(u)||u.kind!=='worker'||u.order[0]!=='hold'||this.manual.has(u.id)||
             this.helpers.has(u.id)||out.some(c=>c[1]===u.id))continue;
          const mine=nearest(mines,u);
          if(mine)out.push(['mine',u.id,mine.id]);
        }
      }
      return out;
    }
    resolve(submitted,accepted){
      for(const [op,id] of accepted)if(op==='train'||op==='upgrade')this.cancel(id,0);
      return submitted.filter(([op,id])=>['build','cast','attack','recall','repair','assist'].includes(op)&&
        !accepted.some(a=>a[0]===op&&a[1]===id));
    }
  }

  class Battle {
    #match;
    constructor({seed=51,size='medium',opponent='starter',auto=true,opening=true,params={}}={}){
      if(opponent!=='guest'&&!bots.names.includes(opponent))throw Error('Unknown opponent');
      this.opponent=opponent;
      this.params=bots.parameters(opponent,params);
      this.#match=new game.Match(seed,['player',opponent],size);
      this.rules=this.#match.rules;
      this.frames=[];
      this.orders=new Orders(auto);
      this.#append(this.#match.state,[]);
      const s=this.frames[0],home=s.buildings.find(ours);
      if(opening)for(let i=0;i<3;i++)this.orders.enqueue(s,home,'worker');
    }
    #append(s,hits){
      const visible=watch.project(watch.frame(s,hits),0,this.frames.at(-1));
      this.frames.push(visible);
    }
    get log(){return this.#match.state.result?this.#match.log:null}
    observation(){
      const m=this.#match;
      return JSON.stringify({side:1,rules:m.state.tick?undefined:m.rules,...game.observe(m.state,1)});
    }
    advance(reply){
      const m=this.#match;
      const red=this.opponent==='guest'?reply:bots.decide(this.opponent,m.state,1,this.params);
      if(!Array.isArray(red)||red.some(c=>!Array.isArray(c)||c.some(v=>typeof v!=='string'&&!Number.isFinite(v))))
        throw Error('Expected a list of orders');
      const blue=this.orders.plan(this.frames.at(-1));
      const tick=m.state.tick;
      m.advance([blue,red],(s,hits)=>this.#append(s,hits));
      const row=m.log.orders.at(-1);
      return this.orders.resolve(blue,row?.[0]===tick?row[1]:[]);
    }
  }
  return {Orders,Battle,formation,training,cost,castable,recall,nearest,airRaid};
})();
if(typeof module!=='undefined')module.exports=PinePilot;
