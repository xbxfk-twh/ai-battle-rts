'use strict';

// Copy this file, then edit decide() and the choices in space. No imports needed.
const Starter={
  space:{workers:[5,7,9],wave:[4,2,7],bows:[1,2,3]},
  decide(s,p,{dist,vacant,types}) {
    const own=o=>o.side===s.side;
    const home=s.buildings.find(own);
    const foe=s.buildings.find(b=>!own(b));
    const hall=s.buildings.find(b=>own(b)&&b.kind==='barracks');
    const units=s.units.filter(own), army=units.filter(u=>u.kind!=='worker');
    const workers=units.filter(u=>u.kind==='worker');
    const free=workers.filter(u=>!['place','build'].includes(u.order[0]));
    const orders=[];
    let {gold,pop,cap}=s.teams[s.side];
    if (home.kind==='base' && !home.training && workers.length<p.workers && gold>=types.worker.cost && pop+types.worker.pop<=cap) {
      orders.push(['train',home.id,'worker']);
      gold-=types.worker.cost;
      pop+=types.worker.pop;
    }
    if (!hall && free.length===workers.length && free.length && gold>=types.barracks.cost) {
      const dir=s.side?-1:1, x=home.x+dir*4;
      for (const offset of [0,2,-2,4,-4]) {
        const y=home.y+dir*offset;
        if (!vacant(s,'barracks',x,y)) continue;
        orders.push(['build',free.pop().id,'barracks',x,y]);
        gold-=types.barracks.cost;
        break;
      }
    }
    if (hall?.left && free.length===workers.length && free.length)
      orders.push(['assist',free.pop().id,hall.id]);
    if (cap-pop<=4 && cap<s.rules.maxUnits && free.length===workers.length && free.length && gold>=types.farm.cost) {
      for(const i of [0,1,-1,2,-2,3,-3]) {
        const x=home.x+(s.side?-i:i),y=home.y+(s.side?-4:4);
        if(!vacant(s,'farm',x,y))continue;
        orders.push(['build',free.pop().id,'farm',x,y]);
        gold-=types.farm.cost;
        break;
      }
    }
    const mine=s.mines.filter(m=>m.gold).sort((a,b)=>dist(a,home)-dist(b,home))[0];
    for (const w of free) if (mine && w.order[0]!=='mine') orders.push(['mine',w.id,mine.id]);
    if (hall && !hall.left && !hall.training) {
      const kind=hall.produced%(p.bows+1)?'bow':'guard';
      if (gold>=types[kind].cost && pop+types[kind].pop<=cap) orders.push(['train',hall.id,kind]);
    }
    const ready=army.filter(u=>u.order[0]==='hold');
    if (ready.length>=p.wave || foe.kind!=='base' || s.tick>s.rules.limit*.6)
      for (const u of (foe.kind==='base'?ready:army)) orders.push(['march',u.id,foe.x,foe.y]);
    return orders;
  }
};
if(typeof module!=='undefined')module.exports=Starter;
