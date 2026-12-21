'use strict';

const Bots=(()=>{
  const {Match,types,dist,mirror,vacant,sizes,HZ,rulesFor}=typeof module==='undefined'?Pine:require('./game.js');
  const duellists=typeof module==='undefined'?{ember:Ember,tide:Tide}:
    {ember:require('../../bots/ember.bot.js'),tide:require('../../bots/tide.bot.js')};
  const names=['rush','forge','flank',...Object.keys(duellists)];

  function decide(name,s,side) {
    if (Object.hasOwn(duellists,name)) {
      const ai=duellists[name];
      const params=Object.fromEntries(Object.entries(ai.space).map(([k,v])=>[k,v[0]]));
      return ai.decide({...s,side,rules:rulesFor(s.size)},params,{types,dist,vacant});
    }
    const {width:W,height:H,maxUnits,maxBuildings,limit}=sizes[s.size];
    const small=s.size==='small', large=s.size==='large';
    const orders=[], targets=s.buildings.filter(b=>b.side!==side);
    const home=s.buildings.find(b=>b.side===side);
    const foe=targets.find(b=>b.kind==='base')||targets.find(b=>b.kind==='barracks')||targets[0];
    const dir=side?-1:1, rush=name==='rush', forge=name==='forge';
    const point=(x,y)=>mirror(x,y,side,W,H);
    const relative=p=>point(p.x,p.y);
    const sector=(x,y)=>point(Math.round(x*W),Math.round(y*H));
    const friendly=o=>o.side===side;
    const units=s.units.filter(friendly), enemy=s.units.filter(u=>!friendly(u));
    const army=units.filter(u=>u.kind!=='worker'), workers=units.filter(u=>u.kind==='worker');
    const buildings=s.buildings.filter(friendly), halls=buildings.filter(b=>b.kind==='barracks');
    const depots=buildings.filter(b=>!b.left&&['base','camp'].includes(b.kind));
    const near=(items,p)=>items.slice().sort((a,b)=>dist(a,p)-dist(b,p));
    const mines=s.mines.filter(m=>m.gold);
    if (!small) mines.sort((a,b)=>dir*(a.x-b.x || a.y-b.y));
    const soldiers=enemy.filter(e=>e.kind!=='worker');
    const raids=soldiers.filter(e=>buildings.some(b=>dist(b,e)<=(small?6:8)));
    const danger=near(raids,home)[0], time=s.tick/HZ;
    if (foe.kind!=='base') {
      for(const u of army) {
        const target=near(targets,u)[0];
        orders.push(['march',u.id,target.x,target.y]);
      }
    }
    let gold=s.teams[side].gold;

    // Allocate builders first, so a miner never receives two jobs in one batch.
    const free=workers.filter(u=>!['place','build'].includes(u.order[0]));
    const pending=workers.filter(u=>u.order[0]==='place')
      .map(({order:[,kind,x,y]})=>({kind,x,y}));
    function takeWorker(p) {
      free.sort((a,b)=>dist(a,p)-dist(b,p)+(a.cargo-b.cargo)*2);
      return free.shift();
    }
    function build(kind,p) {
      const {cost,r}=types[kind];
      if (cost>gold || !free.length || buildings.length+pending.length>=maxBuildings ||
          pending.length>=(small?1:2) || pending.some(b=>b.kind===kind)) return false;
      for (let d=0;d<=5;d++) for(let i=-d;i<=d;i++) for(let j=-d;j<=d;j++) {
        const x=p.x+i*dir, y=p.y+j*dir;
        if (Math.max(Math.abs(i),Math.abs(j))!==d || !vacant(s,kind,x,y)) continue;
        if (s.buildings.some(b=>dist(b,{x,y})<=r+types[b.kind].r+1) ||
            pending.some(b=>dist(b,{x,y})<=r+types[b.kind].r+1) ||
            s.mines.some(m=>dist(m,{x,y})<=r+(kind==='camp'?2:1))) continue;
        orders.push(['build',takeWorker({x,y}).id,kind,x,y]);
        gold-=cost;
        return true;
      }
      return false;
    }
    let population=s.teams[side].pop;
    function train(b,kind) {
      if (!b.left&&!b.training&&gold>=types[kind].cost&&population+types[kind].pop<=s.teams[side].cap) {
        orders.push(['train',b.id,kind]);
        gold-=types[kind].cost;
        population+=types[kind].pop;
      }
    }
    for (const b of buildings) if (b.left && free.length &&
        !workers.some(u=>u.order[0]==='build'&&u.order[1]===b.id))
      orders.push(['assist',takeWorker(b).id,b.id]);

    const {x:bx,y:by}=relative(home);
    const camps=buildings.filter(b=>b.kind==='camp');
    const away=near(mines.filter(m=>dist(m,home)>6&&relative(m).x<=W/2 &&
      !camps.some(c=>dist(m,c)<7)),home);
    const local=mines.filter(m=>dist(m,home)<=6).reduce((n,m)=>n+m.gold,0);
    // Rush spends its opening on one hero and a single barracks. Overbuilding
    // camps at the old population prices starved the first wave.
    const blade=army.find(u=>u.kind==='vanguard');
    const reserve=rush&&home.kind==='base'&&!blade&&home.training?.kind!=='vanguard';
    const needHousing=population>=s.teams[side].cap-5 && s.teams[side].cap<maxUnits &&
      !buildings.some(b=>b.kind==='farm'&&b.left) && !pending.some(b=>b.kind==='farm');
    if (needHousing) build('farm',point(bx+1,by+5));
    else if (rush) {
      if (!halls.length && workers.length>=4) build('barracks',point(bx+5,by+2));
      else if (!reserve && local<130 && camps.length<2 && away.length)
        build('camp',{x:away[0].x-3*dir,y:away[0].y});
    }
    else if (!small) {
      // Send miners out in stages. Place the second hall close to the middle,
      // and use a second approach from the far bank for later reinforcements.
      const towers=buildings.filter(b=>b.kind==='tower');
      const exposed=p=>!towers.some(t=>dist(t,p)<7);
      const safeMines=away.filter(m=>m.gold>45&&!soldiers.some(e=>dist(m,e)<7))
        .sort((a,b)=>+s.creeps.some(c=>dist(c,a)<5)-(+s.creeps.some(c=>dist(c,b)<5)));
      const goal=sector(.43,.5);
      const outpost=camps.length===1?near(safeMines,goal)[0]:safeMines[0];
      const expand=outpost && camps.length<(large?6:4) &&
        (time>(forge?10:19)+camps.length*23 || local<75&&!camps.some(c=>mines.some(m=>dist(m,c)<7)));
      const front=sector(.33,.43), wing=sector(.34,.76);
      const protect=near(depots,danger||front).find(b=>exposed(b) &&
        (b===home || mines.some(m=>dist(m,b)<7)));
      const tower=p=>build('tower',{x:p.x+3*dir,y:p.y-dir});
      if (!halls.length) build('barracks',point(bx+5,by+2));
      else if (danger && protect && dist(danger,protect)<=10 && towers.length<6) tower(protect);
      else if (expand) build('camp',outpost);
      else if (halls.length<2 && time>23) build('barracks',front);
      else if (time>=W/6 && exposed(home)) tower(home);
      else if (halls.length<3 && time>52) build('barracks',wing);
      else if (time>38 && protect && towers.length<5) tower(protect);
    } else {
      const expand=away.length && (camps.length===0 || (camps.length===1&&local<80)) &&
        (forge&&time>17 || time>29 || local<160);
      if (!halls.length) build('barracks',point(bx+5,by+2));
      else if (danger && buildings.filter(b=>b.kind==='tower').length<3 &&
          !buildings.some(b=>b.kind==='tower'&&dist(b,danger)<=7)) {
        const shelter=near(depots,danger)[0]||home;
        build('tower',{x:shelter.x+3*dir,y:shelter.y-dir});
      }
      else if (expand) build('camp',{x:away[0].x-4*dir,y:away[0].y});
      else if ((time>24||forge&&time>15) && !buildings.some(b=>b.kind==='tower'))
        build('tower',point(11,by-2));
      else if (halls.length<2 && time>26) build('barracks',point(13,by+6));
      else if (camps.length&&time>48&&!buildings.some(b=>b.kind==='tower'&&dist(b,camps[0])<6))
        build('tower',{x:camps[0].x+3*dir,y:camps[0].y+dir});
    }

    // Rank mines by round-trip distance, local congestion and hostile units.
    const assigned=new Map(), risk=new Map(), trip=new Map();
    for (const m of mines) {
      trip.set(m,Math.min(W,...depots.map(d=>dist(m,d))));
      risk.set(m,soldiers.some(e=>dist(e,m)<5)||s.creeps.some(c=>dist(c,m)<5)?18:0);
    }
    for (const u of free) {
      const old=mines.find(m=>u.order[0]==='mine'&&u.order[1]===m.id);
      if (dist(u,home)>5 && raids.some(v=>dist(u,v)<=2) && u.hp<types.worker.hp) {
        const refuge=small?home:near(depots,u)[0]||home;
        orders.push(['move',u.id,refuge.x+2*dir,refuge.y]);
        continue;
      }
      if ((u.cargo && u.order[0]==='mine') || (!small && old && !risk.get(old) && u.work)) {
        if (old) assigned.set(old.id,(assigned.get(old.id)||0)+1);
        continue;
      }
      let pick, best=Infinity;
      for (const m of mines) {
        const score=trip.get(m)*3+dist(u,m)*.35+(assigned.get(m.id)||0)*(small?3:5)+
          (m===old?-5:0)+risk.get(m);
        if (score<best) { best=score; pick=m; }
      }
      if (pick) {
        assigned.set(pick.id,(assigned.get(pick.id)||0)+1);
        if (old!==pick) orders.push(['mine',u.id,pick.id]);
      }
    }
    const workforce=rush||small?5:large?7:6;
    if (reserve&&workers.length>=4) train(home,'vanguard');
    else if (home.kind==='base'&&mines.length&&workers.length<workforce && (rush||halls.length||workers.length<3)) train(home,'worker');
    if (!reserve) for (const b of halls) {
      const mix=forge?['giant','bow','guard','bow']:rush?['guard','bow','guard','rider']:['rider','bow','guard','bow','rider'];
      const kind=mix[(b.produced+halls.indexOf(b))%mix.length];
      train(b,danger&&gold<types[kind].cost?'guard':kind);
    }

    if (blade) {
      const target=near(enemy.concat(s.creeps),blade)[0];
      if (target&&dist(blade,target)<=6) {
        if (blade.level>=3&&!blade.ultCd) orders.push(['cast',blade.id,'storm',target.x,target.y]);
        else if (!blade.skillCd&&dist(blade,target)<=2) orders.push(['cast',blade.id,'cleave',target.x,target.y]);
      }
    }
    if (foe.kind!=='base') return orders;
    const expedition=away.find(m=>s.creeps.some(c=>dist(c,m)<6));
    if (forge && !danger && army.length>=5 && time<85 && expedition) {
      const camp=near(s.creeps,expedition)[0];
      for(const u of near(army,camp).slice(0,4))
        orders.push(['attack',u.id,camp.id]);
    }
    if (!small) {
      // Route each wing through its own rally area and crossing. A blocked
      // waypoint is shifted in the same direction relative to each spawn.
      function waypoint(x,y) {
        const p=sector(x,y);
        for (let d=0;d<=8;d++) for(let i=-d;i<=d;i++) for(let j=-d;j<=d;j++) {
          if (Math.max(Math.abs(i),Math.abs(j))!==d) continue;
          const q={x:p.x+i*dir,y:p.y+j*dir};
          if (s.terrain[q.y]?.[q.x]==='.' && !s.mines.some(m=>!dist(q,m)) &&
              !s.buildings.some(b=>dist(q,b)<=types[b.kind].r)) return q;
        }
        return foe;
      }
      const miners=enemy.filter(u=>u.kind==='worker');
      const flank=waypoint(.78,s.seed%2 ? .82 : .18);
      const guards=danger?near(army,danger).filter(u=>dist(u,danger)<W*.25).slice(0,raids.length+2):[];
      const stages=[waypoint(.38,.39),waypoint(.39,.71)];
      const gates=[waypoint(.61,.42),waypoint(.61,.73)];
      const wing=u=>+(relative(u).y>=H*.56);
      const ready=stages.map((p,i)=>army.filter(u=>wing(u)===i&&dist(p,u)<=5).length);
      const wave=rush?3:forge?5:4;
      const commit=s.tick>limit*.65 || !mines.length;
      for (const u of army) {
        const p=relative(u), i=wing(u);
        const [op,x,y]=u.order;
        const heading=q=>op==='march' && x===q.x && y===q.y;
        // Finish an interception even if another unit briefly gets closer.
        if (op==='attack' && enemy.some(e=>e.id===x && (dist(u,e)<=7 || raids.includes(e)))) continue;
        if (dist(u,foe)<=7 && (u.kind==='giant'||rush||foe.hp<120)) {
          orders.push(['attack',u.id,foe.id]);
        } else if (guards.includes(u)) {
          orders.push(['attack',u.id,near(raids,u)[0].id]);
        } else if (u.kind==='rider' && miners.length) {
          const target=near(miners,u)[0];
          if (dist(u,target)<=8 || p.x>=W*.69 || commit) orders.push(['attack',u.id,target.id]);
          else orders.push(['move',u.id,flank.x,flank.y]);
        } else if (heading(foe) || p.x>=W*.57 || commit) {
          orders.push(['march',u.id,foe.x,foe.y]);
        } else if (gates.some(heading)) {
          continue;
        } else if (p.x>W*.43 || ready[i]>=wave && dist(stages[i],u)<=7) {
          orders.push(['march',u.id,gates[i].x,gates[i].y]);
        } else if (dist(stages[i],u)>3) {
          orders.push(['march',u.id,stages[i].x,stages[i].y]);
        } else if (op!=='hold') orders.push(['hold',u.id]);
      }
      return orders;
    }

    const ready=army.filter(u=>relative(u).x<18);
    const raid=army.filter(u=>u.kind==='rider'&&(!forge||army.length<3));
    const miners=enemy.filter(u=>u.kind==='worker');
    const staging=point(12,by+1);
    const wave=ready.length>=(rush?3:forge?5:4) || time>110;
    const guards=near(army,danger||home).slice(0,danger?raids.length+2:0);
    for (const u of army) {
      const p=relative(u);
      if (u.order[0]==='attack' && enemy.some(e=>e.id===u.order[1]&&dist(u,e)<=4)) continue;
      const siege=rush && (u.kind!=='rider'||enemy.some(e=>e.kind!=='worker'&&dist(e,foe)<=5));
      if (dist(u,foe)<=7 && (u.kind==='giant'||siege||foe.hp<120)) {
        orders.push(['attack',u.id,foe.id]);
      } else if (guards.includes(u)) {
        orders.push(['attack',u.id,near(raids,u)[0].id]);
      } else if (raid.includes(u) && miners.length) {
        // Approach around the flank and dive into the worker line.
        const top=(s.seed%2===0);
        const flank=point(W-12,top?2:H-3);
        while (flank.x!==foe.x && s.terrain[flank.y][flank.x]!=='.') flank.x+=dir;
        if (p.x<W*.72 && time<100) orders.push(['move',u.id,flank.x,flank.y]);
        else orders.push(['attack',u.id,near(miners,u)[0].id]);
      } else if (p.x>=18 || wave || (u.order[0]==='march'&&u.order[1]===foe.x)) {
        orders.push(['march',u.id,foe.x,foe.y]);
      } else if (dist(u,staging)>3) orders.push(['march',u.id,staging.x,staging.y]);
    }
    return orders;
  }

  function demo(seed,players=['rush','forge'],size='medium') {
    const game=new Match(seed,players,size);
    while (!game.state.result) game.advance(players.map((name,i)=>decide(name,game.state,i)));
    return game.log;
  }
  return {names,decide,demo};
})();
if (typeof module!=='undefined') module.exports=Bots;
