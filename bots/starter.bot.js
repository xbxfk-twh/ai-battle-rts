'use strict';

// Copy this file, then edit decide() and the choices in space. No imports needed.
module.exports={
  space:{workers:[5,7,9],wave:[4,2,7],bows:[1,2,3]},
  decide(s,p,{dist,vacant,types}) {
    const own=o=>o.side===s.side;
    const home=s.buildings.find(b=>own(b)&&b.kind==='base');
    const foe=s.buildings.find(b=>!own(b)&&b.kind==='base');
    const hall=s.buildings.find(b=>own(b)&&b.kind==='barracks');
    const units=s.units.filter(own), army=units.filter(u=>u.kind!=='worker');
    const workers=units.filter(u=>u.kind==='worker');
    const free=workers.filter(u=>!['place','build'].includes(u.order[0]));
    const orders=[];
    let gold=s.teams[s.side].gold;
    if (!hall && free.length===workers.length && free.length && gold>=types.barracks.cost) {
      const dir=s.side?-1:1, x=home.x+dir*4;
      for (const offset of [0,2,-2,4,-4]) {
        const y=home.y+dir*offset;
        if (!vacant(s,'barracks',x,y)) continue;
        orders.push(['build',free.pop().id,'barracks',x,y]);
        break;
      }
    }
    if (hall?.left && free.length===workers.length && free.length)
      orders.push(['assist',free.pop().id,hall.id]);
    const mine=s.mines.filter(m=>m.gold).sort((a,b)=>dist(a,home)-dist(b,home))[0];
    for (const w of free) if (mine && w.order[0]!=='mine') orders.push(['mine',w.id,mine.id]);
    if (hall && mine && !home.training && workers.length<p.workers && gold>=types.worker.cost) {
      orders.push(['train',home.id,'worker']);
      gold-=types.worker.cost;
    }
    if (hall && !hall.left && !hall.training) {
      const kind=hall.produced%(p.bows+1)?'bow':'guard';
      if (gold>=types[kind].cost) orders.push(['train',hall.id,kind]);
    }
    const ready=army.filter(u=>u.order[0]==='hold');
    if (ready.length>=p.wave || s.tick>s.rules.limit*.75)
      for (const u of ready) orders.push(['march',u.id,foe.x,foe.y]);
    return orders;
  }
};
