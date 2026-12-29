'use strict';

// Bastion fortifies ore routes, then invests any surplus in a siege carrier.
const Bastion={
  space: {workers:[7,5,6,8], wave:[5,4,7], bows:[3,1,2]},
  decide(s,p,{dist,vacant,types,nearby,tactics,canHit}) {
    const field=tactics(s), time=s.tick/s.rules.hz;
    const side=s.side, dir=side?-1:1, orders=[];
    const own=s.buildings.filter(b=>b.side===side), enemy=s.units.filter(u=>u.side!==side);
    const home=own[0],foes=s.buildings.filter(b=>b.side!==side);
    const foe=foes.find(b=>b.kind==='base')||foes.find(b=>b.kind==='tower')||foes[0];
    const workers=s.units.filter(u=>u.side===side&&u.kind==='worker');
    const army=s.units.filter(u=>u.side===side&&u.kind!=='worker');
    const near=(arr,t)=>arr.slice().sort((a,b)=>dist(a,t)-dist(b,t));
    const mines=near(s.mines.filter(m=>m.gold),home);
    const depots=own.filter(b=>!b.left&&(b.kind==='base'||b.kind==='camp'));
    const threats=enemy.filter(e=>e.kind!=='worker'&&depots.some(b=>dist(e,b)<=11));
    const plans=workers.filter(w=>w.order[0]==='place').map(w=>({kind:w.order[1],x:w.order[2],y:w.order[3]}));
    const sites=own.concat(plans), camps=sites.filter(b=>b.kind==='camp');
    const tents=sites.filter(b=>b.kind==='barracks');
    const free=workers.filter(w=>!w.cargo&&!['build','place'].includes(w.order[0]));
    const air=threats.filter(v=>types[v.kind].air);
    const bows=army.filter(u=>u.kind==='bow');
    let {gold,pop,cap}=s.teams[side];
    function train(b,kind) {
      if(b.training||b.left||b.upgrade||gold<types[kind].cost||pop+types[kind].pop>cap)return;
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

    // Secure the first convoy before diverting miners to an exposed deposit.
    const expansion=mines.find(m=>dist(m,home)>5&&!camps.some(c=>dist(m,c)<=4)&&
      !enemy.some(e=>dist(e,m)<4)&&!s.lairs.some(c=>dist(c,m)<5));
    const active=camps.filter(c=>mines.some(m=>dist(m,c)<=4));
    const port=own.find(b=>b.kind==='port');
    const carrier=army.find(u=>u.kind==='whale');
    const tier=s.teams[side].tier;
    const rich=time>=110&&army.length>=3&&gold>=s.rules.upgrade.cost;
    if(tier===1&&home.kind==='base'&&!home.training&&!home.upgrade&&rich) {
      orders.push(['upgrade',home.id]);gold-=s.rules.upgrade.cost;
    }
    const front={x:home.x+dir*5,y:home.y};
    const exposed=active.find(c=>!c.left&&!sites.some(b=>b.kind==='tower'&&dist(c,b)<=5));
    const healer=army.find(u=>u.kind==='sage'),blade=army.find(u=>u.kind==='vanguard');
    const role=!healer?'sage':tier===2&&!blade?'vanguard':null;
    const bank=role&&home.kind==='base'&&workers.length>=5&&home.training?.kind!==role;
    if(bank)train(home,role);
    else if(home.kind==='base'&&mines.length&&workers.length<p.workers)train(home,'worker');
    const housing=sites.filter(b=>b.kind==='farm');
    if(cap-pop<=(tier===2?types.whale.pop:5)&&cap<s.rules.maxUnits&&!housing.some(b=>b.left!==0))
      build('farm',{x:home.x+dir*3,y:home.y+dir*5});
    else if(!tents.length&&workers.length>=4)build('barracks',front);
    else if(tier===2&&!sites.some(b=>b.kind==='port'))build('port',{x:home.x-3*dir,y:home.y-3*dir});
    else if(!bank&&time>48+active.length*21&&expansion&&active.length<3)build('camp',expansion);
    else if(time>73&&!sites.some(b=>b.kind==='tower'&&dist(b,home)<=6))
      build('tower',{x:home.x+3*dir,y:home.y+dir*2});
    else if(!bank&&time>95&&exposed&&army.length>=4&&sites.filter(b=>b.kind==='tower').length<3)build('tower',{x:exposed.x+dir*3,y:exposed.y});
    else if(time>90&&tents.length<2&&army.length>=5)build('barracks',{x:front.x+4*dir,y:front.y+dir*4});

    const breach=own.find(b=>!b.left&&types[b.kind].hp-b.hp>=8&&dist(b,home)<10);
    const repairs=breach?.kind==='base'&&breach.hp<210?2:1;
    for(let i=0;breach&&i<repairs&&free.length>=3&&gold>0;i++) {
      const w=near(free,breach)[0];
      free.splice(free.indexOf(w),1);
      orders.push(['repair',w.id,breach.id]);
      gold--;
    }

    // Prefer short, protected haul routes. Never interrupt a loaded worker.
    const load=new Map(mines.map(m=>[m,Math.min(s.rules.width,...depots.map(b=>dist(b,m)))*4+
      (enemy.some(e=>dist(e,m)<5)||s.lairs.some(c=>dist(c,m)<5)||s.creeps.some(c=>dist(c,m)<6)?32:0)]));
    for(const w of free) {
      if(!mines.length)break;
      const current=w.order[0]==='mine'&&mines.find(m=>m.id===w.order[1]);
      const score=m=>load.get(m)+.35*dist(m,w)-(m===current?6:0);
      const m=current&&w.work?current:mines.reduce((a,b)=>score(a)<=score(b)?a:b);
      if(m!==current)orders.push(['mine',w.id,m.id]);
      load.set(m,load.get(m)+3);
    }

    // Split into escorts at home and a committed column once the wave leaves.
    const cycle=['guard','bow','giant',...Array(p.bows-1).fill('bow'),'guard'];
    const launch=port&&!port.left&&!port.training&&!carrier&&tier===2;
    if(!bank&&launch)train(port,'whale');
    const reserve=launch&&!threats.length&&army.length>=3&&cap-pop>=types.whale.pop;
    if(!bank&&!reserve)for(const b of own.filter(b=>b.kind==='barracks')){
      const k=air.length>bows.length?'bow':cycle[b.produced%cycle.length];
      const noRam=!army.some(u=>u.kind==='giant')&&!carrier;
      train(b,noRam&&bows.length&&army.length>=3&&gold>=types.giant.cost?'giant':k);
    }
    const staging=nearby(s,home.x+dir*5,home.y+dir*2);
    const wave=army.length>=p.wave||time>109||home.kind!=='base'||foe.kind!=='base';
    const wild=near(s.creeps.concat(s.lairs),home)[0];
    const relay=near(field.hostile,home)[0];
    const scout=army.find(u=>u.kind==='guard');
    const fallback=home.kind==='base'&&threats.some(v=>dist(home,v)<9);
    const recall=field.recallGuard(2);
    const leader=blade||near(army.filter(u=>u.kind==='giant'||u.kind==='guard'),foe)[0];
    for(const u of army) {
      if(u.channelUntil)continue;
      if(u===recall){orders.push(['recall',u.id]);continue;}
      const d=dist(u,foe);
      if(u===blade){
        const close=enemy.concat(s.creeps).filter(v=>dist(v,u)<=6);
        const target=near(close,u)[0],mana=s.rules.spells;
        if(target&&u.level>=3&&!u.ultCd&&u.mana>=mana.storm.mana)
          orders.push(['cast',u.id,'storm',target.x,target.y]);
        else if(target&&canHit(u,target)&&dist(u,target)<=2&&!u.skillCd&&u.mana>=mana.cleave.mana)
          orders.push(['cast',u.id,'cleave',target.x,target.y]);
      }
      if(u===carrier) {
        orders.push(field.sortie(u,foe.kind==='base'?foe:near(foes,u)[0]));continue;
      }
      if(u===healer) {
        const wounded=army.filter(v=>dist(u,v)<=5&&field.hp(v)<.82)
          .sort((a,b)=>field.hp(a)-field.hp(b))[0];
        if(u.level>=3&&!u.ultCd&&u.mana>=s.rules.spells.sanctuary.mana&&enemy.some(e=>dist(e,u)<8))
          orders.push(['cast',u.id,'sanctuary',u.x,u.y]);
        else if(wounded&&!u.skillCd&&u.mana>=s.rules.spells.mend.mana)
          orders.push(['cast',u.id,'mend',wounded.x,wounded.y]);
      }
      const invader=near(threats.filter(v=>canHit(u,v)),u)[0];
      const cover=!threats.length&&d>7&&time<130&&field.withdraw(u,.27);
      const shot=field.skirmish(u);
      if(foe.kind!=='base') {
        const fronts=near(foes,u);
        const target=fronts.length>1&&army.length>=5&&dist(u,fronts[0])>7?
          fronts[army.indexOf(u)%2]:fronts[0];
        orders.push(field.approach(u,target));
      }
      else if(cover)orders.push(cover);
      else if(d<=6&&(u.kind==='giant'||foe.hp<70))orders.push(field.approach(u,foe));
      else if(shot)orders.push(shot);
      else if(invader&&d>9&&(dist(u,invader)<=18||fallback&&dist(home,u)<s.rules.width*.42))orders.push(['attack',u.id,invader.id]);
      else if(!wave&&u===scout&&!threats.length&&relay&&!field.flags.length&&army.length>=3)orders.push(field.occupy(u,relay));
      else if(!wave&&!threats.length&&wild&&dist(wild,home)<s.rules.width*.28&&time<92)
        orders.push(field.approach(u,wild));
      else if(wave||d<dist(u,home))orders.push(field.screen(u,leader,foe)||field.approach(u,foe));
      else if(staging&&dist(u,staging)>3)orders.push(['march',u.id,staging.x,staging.y]);
    }
    return orders;
  }
};
if(typeof module!=='undefined')module.exports=Bastion;
