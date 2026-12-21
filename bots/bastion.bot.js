'use strict';

// Bastion defends the haul routes, then advances with escorts and siege hammers.
module.exports = {
  space: {workers:[9,7,11], wave:[6,4,9], bows:[3,1,2]},
  decide(s,p,{dist,vacant,types,nearby}) {
    const side=s.side, dir=side?-1:1, orders=[];
    const own=s.buildings.filter(b=>b.side===side), enemy=s.units.filter(u=>u.side!==side);
    const home=own[0],foes=s.buildings.filter(b=>b.side!==side);
    const foe=foes.find(b=>b.kind==='base')||foes.find(b=>b.kind==='tower')||foes[0];
    const workers=s.units.filter(u=>u.side===side&&u.kind==='worker');
    const army=s.units.filter(u=>u.side===side&&u.kind!=='worker');
    const near=(arr,t)=>arr.slice().sort((a,b)=>dist(a,t)-dist(b,t));
    const mines=near(s.mines.filter(m=>m.gold),home);
    const depots=own.filter(b=>!b.left&&(b.kind==='base'||b.kind==='camp'));
    const threats=enemy.filter(e=>e.kind!=='worker'&&depots.some(b=>dist(e,b)<=8));
    const plans=workers.filter(w=>w.order[0]==='place').map(w=>({kind:w.order[1],x:w.order[2],y:w.order[3]}));
    const sites=own.concat(plans), camps=sites.filter(b=>b.kind==='camp');
    const tents=sites.filter(b=>b.kind==='barracks');
    const free=workers.filter(w=>!w.cargo&&!['build','place'].includes(w.order[0]));
    let {gold,pop,cap}=s.teams[side];
    function train(b,kind) {
      if(b.training||b.left||gold<types[kind].cost||pop+types[kind].pop>cap)return;
      pop+=types[kind].pop;
      orders.push(['train',b.id,kind]);
      gold-=types[kind].cost;
    }
    function build(kind,target) {
      if(!free.length||gold<types[kind].cost||sites.length>=s.rules.maxBuildings)return;
      for(let r=kind==='camp'?2:0;r<=4;r++) for(let dx=-r;dx<=r;dx++) for(let dy=-r;dy<=r;dy++) {
        if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;
        const x=target.x+dir*dx,y=target.y+dir*dy;
        if(!vacant(s,kind,x,y)||plans.some(b=>dist(b,{x,y})<=types[b.kind].r+types[kind].r))continue;
        const w=near(free,{x,y})[0];
        orders.push(['build',w.id,kind,x,y]);
        free.splice(free.indexOf(w),1);
        gold-=types[kind].cost;
        return;
      }
    }
    for(const b of own) if(b.left&&free.length&&!workers.some(w=>w.order[0]==='build'&&w.order[1]===b.id)) {
      const w=near(free,b)[0];
      orders.push(['assist',w.id,b.id]);
      free.splice(free.indexOf(w),1);
    }

    // Mine two satellite deposits at a time, covering each with a watchtower.
    const expansion=mines.find(m=>dist(m,home)>5&&!camps.some(c=>dist(m,c)<=4)&&
      !enemy.some(e=>dist(e,m)<4)&&!s.creeps.some(c=>dist(c,m)<5));
    const active=camps.filter(c=>mines.some(m=>dist(m,c)<=4));
    const front={x:home.x+dir*5,y:home.y};
    const exposed=active.find(c=>!c.left&&!sites.some(b=>b.kind==='tower'&&dist(c,b)<=5));
    if(home.kind==='base'&&mines.length&&workers.length<p.workers)train(home,'worker');
    const housing=sites.filter(b=>b.kind==='farm');
    if(cap-pop<3&&cap<s.rules.maxUnits&&!housing.some(b=>b.left!==0))
      build('farm',{x:home.x+dir*3,y:home.y+dir*5});
    else if(!tents.length)build('barracks',front);
    else if(!sites.some(b=>b.kind==='tower'))build('tower',{x:home.x+3*dir,y:home.y+dir*2});
    else if(exposed)build('tower',{x:exposed.x+dir*3,y:exposed.y});
    else if(expansion&&active.length<2)build('camp',expansion);
    else if(tents.length<3&&workers.length>=6)build('barracks',{x:front.x+4*dir,y:front.y+dir*4});

    // Prefer short, protected haul routes. Never interrupt a loaded worker.
    const assigned=new Map();
    for(const w of workers) if(w.order[0]==='mine') {
      const id=w.order[1];
      assigned.set(id,(assigned.get(id)||0)+1);
    }
    for(const w of free) if(w.order[0]!=='mine'&&mines.length) {
      const score=m=>dist(m,w)+2*Math.min(s.rules.width,...depots.map(b=>dist(b,m)))+4*(assigned.get(m.id)||0)+
        (enemy.some(e=>dist(e,m)<5)||s.creeps.some(c=>dist(c,m)<5)?24:0);
      const m=mines.slice().sort((a,b)=>score(a)-score(b))[0];
      orders.push(['mine',w.id,m.id]);
      assigned.set(m.id,(assigned.get(m.id)||0)+1);
    }

    // Split into escorts at home and a committed column once the wave leaves.
    const cycle=['guard',...Array(p.bows).fill('bow'),'guard','giant'];
    for(const b of own.filter(b=>b.kind==='barracks'))train(b,cycle[b.produced%cycle.length]);
    const staging=nearby(s,home.x+dir*8,home.y+dir*2);
    const wave=army.length>=p.wave||s.tick>s.rules.limit*.6||home.kind!=='base'||foe.kind!=='base';
    const wild=near(s.creeps,home)[0];
    for(const u of army) {
      const d=dist(u,foe);
      if(foe.kind!=='base') {
        const target=near(foes,u)[0];
        orders.push(['march',u.id,target.x,target.y]);
      }
      else if(d<=6&&(u.kind==='giant'||d<=types[u.kind].range+1))orders.push(['attack',u.id,foe.id]);
      else if(threats.length&&dist(u,home)<s.rules.width*.4)orders.push(['attack',u.id,near(threats,u)[0].id]);
      else if(wild&&dist(wild,home)<s.rules.width*.38&&army.length>=4&&army.indexOf(u)<4&&s.tick<950)
        orders.push(['attack',u.id,wild.id]);
      else if(wave||dist(u,home)>12||u.order[0]==='march'&&u.order[1]===foe.x)orders.push(['march',u.id,foe.x,foe.y]);
      else if(staging&&dist(u,staging)>3)orders.push(['march',u.id,staging.x,staging.y]);
    }
    return orders;
  }
};
