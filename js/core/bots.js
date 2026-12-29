'use strict';

const Bots=(()=>{
  const fieldcraft=typeof module==='undefined'?tactics:require('./tactics.js');
  const {Match,types,dist,mirror,vacant,sizes,HZ,rulesFor,observe,nearby,producer,canHit}=typeof module==='undefined'?Pine:require('./game.js');
  const duellists=typeof module==='undefined'?{ember:Ember,tide:Tide,kestrel:Kestrel,bastion:Bastion,starter:Starter}:
    {ember:require('../../bots/ember.bot.js'),tide:require('../../bots/tide.bot.js'),
      kestrel:require('../../bots/kestrel.bot.js'),bastion:require('../../bots/bastion.bot.js'),
      starter:require('../../bots/starter.bot.js')};
  const names=['rush','forge','flank',...Object.keys(duellists)];

  function parameters(name,overrides) {
    if(!Object.hasOwn(duellists,name))return {};
    const ai=duellists[name];
    return Object.fromEntries(Object.entries(ai.space).map(([key,options])=>
      [key,options.includes(overrides?.[key])?overrides[key]:ai.defaults?.[key]??options[0]]));
  }
  // Only reviewed templates can be exported. No submitted JS is loaded
  // into the viewer or the referee process.
  function entry(name,overrides) {
    if(!Object.hasOwn(duellists,name))throw Error('Unknown template');
    const {space,decide}=duellists[name];
    return ["'use strict';",'// Pinefront Open · '+name,'module.exports={',
      '  space:'+JSON.stringify(space)+',','  defaults:'+JSON.stringify(parameters(name,overrides))+',',
      '  '+decide.toString(),'};',''].join('\n');
  }
  function decide(name,s,side,overrides) {
    s=observe(s,side);
    if (Object.hasOwn(duellists,name)) {
      const ai=duellists[name];
      return ai.decide({...s,side,rules:rulesFor(s.size)},parameters(name,overrides),{types,dist,vacant,nearby,tactics:fieldcraft,producer,canHit});
    }
    const {width:W,height:H,maxUnits,maxBuildings,limit}=sizes[s.size], {spells}=rulesFor(s.size);
    const small=s.size==='small', large=s.size==='large';
    const field=fieldcraft({...s,side,rules:rulesFor(s.size)});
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
    const blade=army.find(u=>u.kind==='vanguard'), healer=army.find(u=>u.kind==='sage');
    const hero=forge?'sage':'vanguard';
    const reserve=home.kind==='base'&&!(forge?healer:blade)&&home.training?.kind!==hero;
    const needHousing=population>=s.teams[side].cap-5 && s.teams[side].cap<maxUnits &&
      !buildings.some(b=>b.kind==='farm'&&b.left) && !pending.some(b=>b.kind==='farm');
    if (needHousing) build('farm',point(bx+1,by+5));
    else if (rush) {
      if (!halls.length && workers.length>=4) build('barracks',point(bx+5,by+2));
      else if (!reserve && local<130 && camps.length<2 && away.length)
        build('camp',{x:away[0].x-3*dir,y:away[0].y});
    }
    else {
      // Forge advances from protected deposits. Flank keeps the army mobile.
      const towers=buildings.filter(b=>b.kind==='tower');
      const exposed=b=>!towers.some(t=>dist(b,t)<7);
      const safe=away.filter(m=>m.gold>45&&!soldiers.some(e=>dist(m,e)<7)&&!s.lairs.some(c=>dist(c,m)<5));
      const mine=safe[0]||away[0];
      const expansion=mine&&camps.length<(large?4:2)&&(time>54+camps.length*29||local<105);
      const protect=near(depots,danger||foe).find(b=>exposed(b)&&(b===home||mines.some(m=>dist(m,b)<7)));
      if (!halls.length && workers.length>=4) build('barracks',point(bx+5,by+2));
      else if (protect&&(danger||forge&&time>46+towers.length*32)&&towers.length<4)
        build('tower',{x:protect.x+3*dir,y:protect.y-dir});
      else if (expansion&&(!reserve||local<65)) build('camp',{x:mine.x-3*dir,y:mine.y});
      else if (!reserve&&halls.length<2&&time>78&&army.length>=4)
        build('barracks',sector(.32,forge ? .44 : .73));
    }

    // Rank mines by round-trip distance, local congestion and hostile units.
    const assigned=new Map(), risk=new Map(), trip=new Map();
    for (const m of mines) {
      trip.set(m,Math.min(W,...depots.map(d=>dist(m,d))));
      risk.set(m,soldiers.some(e=>dist(e,m)<5)||s.lairs.some(c=>dist(c,m)<5)?18:0);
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
        const score=trip.get(m)*3+dist(u,m)*.35+(assigned.get(m.id)||0)*(small?3:4)+
          (m===old?-5:0)+risk.get(m);
        if (score<best) { best=score; pick=m; }
      }
      if (pick) {
        assigned.set(pick.id,(assigned.get(pick.id)||0)+1);
        if (old!==pick) orders.push(['mine',u.id,pick.id]);
      }
    }
    const workforce=rush||small?5:large?7:6;
    if (reserve&&workers.length>=(rush?4:5)) train(home,hero);
    else if (home.kind==='base'&&mines.length&&workers.length<workforce && (rush||halls.length||workers.length<4)) train(home,'worker');
    if (!reserve) for (const b of halls) {
      const mix=forge?['guard','bow','giant','bow','giant']:rush?['guard','bow','guard','rider']:['rider','bow','guard','bow','rider'];
      const kind=mix[(b.produced+halls.indexOf(b))%mix.length];
      const intercept=raids.filter(v=>types[v.kind].air).length>army.filter(u=>u.kind==='bow').length;
      train(b,intercept?'bow':danger&&gold<types[kind].cost?'guard':kind);
    }

    if (blade) {
      const target=near(enemy.concat(s.creeps),blade)[0];
      if (target&&dist(blade,target)<=6) {
        if (blade.level>=3&&!blade.ultCd&&blade.mana>=spells.storm.mana) orders.push(['cast',blade.id,'storm',target.x,target.y]);
        else if (!types[target.kind].air&&!blade.skillCd&&blade.mana>=spells.cleave.mana&&dist(blade,target)<=2) orders.push(['cast',blade.id,'cleave',target.x,target.y]);
      }
    }
    if (healer) {
      const weak=army.filter(u=>dist(healer,u)<=5).sort((a,b)=>field.hp(a)-field.hp(b))[0];
      if(healer.level>=3&&!healer.ultCd&&healer.mana>=spells.sanctuary.mana&&soldiers.some(e=>dist(healer,e)<=7))
        orders.push(['cast',healer.id,'sanctuary',healer.x,healer.y]);
      else if(!healer.skillCd&&healer.mana>=spells.mend.mana&&weak&&field.hp(weak)<.8)
        orders.push(['cast',healer.id,'mend',weak.x,weak.y]);
    }
    if (foe.kind!=='base') return orders;
    // Derive the front and the staging point from the live economy. No
    // crossings, lanes or seed-selected flanks are built into the maps.
    const miners=enemy.filter(u=>u.kind==='worker');
    const staging=near(depots,foe)[0]||home;
    const guards=danger?near(army,danger).filter(u=>dist(u,danger)<W*.3&&raids.some(v=>canHit(u,v))).slice(0,raids.length+2):[];
    const rally=near(mines.filter(m=>dist(m,staging)<=7),staging)[0]||staging;
    const wave=army.length>=(rush?3:forge?5:4)||s.tick>limit*.4||!mines.length;
    const hunt=forge&&!danger&&time<82&&army.length>=2?near(s.creeps.concat(s.lairs),staging)[0]:null;
    const forward=near(field.hostile,home)[0],scout=army.find(u=>u.kind===(forge?'guard':'rider'));
    const mine=near(s.mines.filter(m=>dist(m,foe)<=7),foe)[0];
    const risks=soldiers.concat(s.creeps,targets.filter(b=>b.kind==='tower'&&!b.left));
    for (const u of army) {
      const advancing=u.order[0]==='march'&&u.order[1]===foe.x&&u.order[2]===foe.y;
      const retreat=!rush&&!danger&&time<145&&dist(u,foe)>=8&&field.withdraw(u,.25);
      const shot=!rush&&field.skirmish(u);
      if (retreat) orders.push(retreat);
      else if (shot&&!(u.kind==='giant'&&dist(u,foe)<=6))orders.push(shot);
      else if (dist(u,foe)<=7&&(u.kind==='giant'||rush||foe.hp<120)) {
        orders.push(['attack',u.id,foe.id]);
      } else if (guards.includes(u)) {
        orders.push(['attack',u.id,near(raids.filter(v=>canHit(u,v)),u)[0].id]);
      } else if (u.kind==='rider'&&miners.length) {
        // Pick the least defended miner and approach from its exposed side.
        const risk=p=>risks.reduce((n,e)=>n+Math.max(0,8-dist(p,e)),0);
        const pick=miners.slice().sort((a,b)=>dist(u,a)+3*risk(a)-dist(u,b)-3*risk(b))[0];
        if (dist(pick,u)<=10||s.tick>limit*.6) orders.push(['attack',u.id,pick.id]);
        else if (u.order[0]!=='route') {
          const flanks=[];
          for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]]) {
            const q={x:pick.x+dir*dx*7,y:pick.y+dir*dy*7};
            if (vacant(s,'farm',q.x,q.y)) flanks.push(q);
          }
          const cost=q=>4*risk(q)+dist(u,q);
          const p=flanks.sort((a,b)=>cost(a)-cost(b))[0];
          orders.push(p?['route',u.id,p.x,p.y]:['attack',u.id,pick.id]);
        }
      } else if (!rush&&u===scout&&forward&&!field.flags.length&&time<95&&!wave) {
        orders.push(field.occupy(u,forward));
      } else if (!rush&&u.kind==='rider'&&mine) {
        const bank={x:mine.x-6*dir,y:Math.min(H-1,Math.max(0,mine.y+9*dir))};
        const point=dist(u,home)<W*.57?bank:mine;
        orders.push(['march',u.id,point.x,point.y]);
      } else if (hunt&&dist(hunt,staging)<W*.38 && army.indexOf(u)<4) {
        orders.push(field.approach(u,hunt));
      } else if (wave||advancing||dist(u,foe)<dist(u,home)) {
        orders.push(['march',u.id,foe.x,foe.y]);
      } else if (dist(u,rally)>4) {
        const q={x:rally.x+2*dir,y:rally.y};
        if (vacant(s,'farm',q.x,q.y)) orders.push(['march',u.id,q.x,q.y]);
      } else if (u.order[0]!=='hold') orders.push(['hold',u.id]);
    }
    return orders;
  }

  function demo(seed,players=['rush','forge'],size='medium',params=[]) {
    const game=new Match(seed,players,size);
    while (!game.state.result) game.advance(players.map((name,i)=>decide(name,game.state,i,params[i])));
    return game.log;
  }
  return {names,duellists,parameters,entry,decide,demo};
})();
if (typeof module!=='undefined') module.exports=Bots;
