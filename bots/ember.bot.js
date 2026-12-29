'use strict';

// Ember: fly a fire-breather straight across the map to disrupt ore traffic
// after the first barracks. Riders and a sword hero pressure the front.
const Ember={
  space:{miners:[7,4,5,6],tech:[70,55,88,115],raid:[2,0,1,3],air:[1,0,2],retreat:[26,12,38,48],adapt:[1,0]},
  decide(s,p,{types,dist,vacant,tactics,canHit}) {
    // Short rush distances call for another frontline unit before banking
    // for tier two. Long hauls and compact melee maps need an extra miner.
    if(p.adapt&&s.size!=='medium')p={...p,miners:p.miners+1,tech:p.tech+(s.size==='small'?18:0)};
    const field=tactics(s);
    const {side,rules}=s,dir=side?-1:1,t=s.tick/rules.hz,orders=[];
    const ours=o=>o.side===side, foe=o=>!ours(o);
    const structures=s.buildings.filter(ours),targets=s.buildings.filter(foe);
    const home=structures[0], base=home.kind==='base'?home:null;
    const units=s.units.filter(ours),enemies=s.units.filter(foe);
    const workers=units.filter(u=>u.kind==='worker'),army=units.filter(u=>u.kind!=='worker');
    const nearest=(list,a,score=x=>dist(a,x))=>list.reduce((b,x)=>!b||score(x)<score(b)?x:b,null);
    const at=(a,x,y)=>({x:a.x+x*dir,y:a.y+y*dir});
    const posts=structures.filter(b=>!b.left&&['base','camp'].includes(b.kind));
    const mines=s.mines.filter(m=>m.gold>0);
    const free=workers.filter(w=>!['place','build'].includes(w.order[0]));
    const halls=structures.filter(b=>b.kind==='barracks');
    const port=structures.find(b=>b.kind==='port');
    const wing=army.filter(u=>types[u.kind].air);
    const flier=wing.find(u=>u.kind==='drake');
    const incoming=enemies.filter(v=>types[v.kind].air);
    const intercept=incoming.length&&!wing.some(u=>u.kind==='kite');
    const recruit=p.air&&(intercept||wing.length<p.air)?(intercept?'kite':'drake'):null;
    const camp=structures.filter(b=>b.kind==='camp');
    const team=s.teams[side], max=rules.maxUnits;
    let gold=team.gold,space=team.cap-team.pop;
    const planned=k=>structures.some(b=>b.kind===k&&b.left)||workers.some(w=>w.order[0]==='place'&&w.order[1]===k);
    const need=k=>!units.some(u=>u.kind===k)&&base?.training?.kind!==k;
    function train(b,kind) {
      const a=types[kind];
      if(!b||b.training||b.upgrade||b.left||gold<a.cost||space<a.pop)return;
      orders.push(['train',b.id,kind]);gold-=a.cost;space-=a.pop;
    }
    function build(kind,goal) {
      const spec=types[kind];
      if(planned(kind)||!free.length||structures.length>=rules.maxBuildings||gold<spec.cost)return;
      for(let r=0;r<=5;r++)for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++) {
        if(Math.max(Math.abs(i),Math.abs(j))!==r)continue;
        const q=at(goal,i,j);
        if(!vacant(s,kind,q.x,q.y)||structures.some(b=>dist(b,q)<=spec.r+types[b.kind].r+1)||
            s.mines.some(m=>dist(m,q)<spec.r+2))continue;
        const w=nearest(free,q,v=>dist(q,v)+v.cargo);
        free.splice(free.indexOf(w),1);
        orders.push(['build',w.id,kind,q.x,q.y]);gold-=spec.cost;
        return;
      }
    }
    for(const b of structures) if(b.left&&free.length&&!workers.some(w=>w.order[0]==='build'&&w.order[1]===b.id))
      orders.push(['assist',free.pop().id,b.id]);
    const second=team.tier===2;
    const wantHero=need('vanguard')?'vanguard':second&&need('sage')?'sage':null;
    const tech=base&&team.tier===1&&!base.upgrade&&t>=p.tech&&army.length>=2;
    if(workers.length<4)train(base,'worker');
    if(space<=(wantHero||recruit?6:4)&&team.cap<max) build('farm',at(home,1,5));
    if(base&&workers.length>=4&&wantHero)train(base,wantHero);
    else if(tech&&!base.training&&gold>=rules.upgrade.cost) {
      orders.push(['upgrade',base.id]); gold-=rules.upgrade.cost;
    } else if(workers.length>=4&&workers.length<p.miners&&mines.length)train(base,'worker');
    const safe=m=>!s.lairs.some(c=>dist(c,m)<=3)&&!s.creeps.some(c=>dist(c,m)<=5)&&!enemies.some(e=>dist(m,e)<5);
    const ore=nearest(mines.filter(m=>dist(m,home)>6&&dist(m,home)<rules.width*.52&&safe(m)&&
      !camp.some(c=>dist(c,m)<=6)),home);
    if(!port&&recruit&&halls.length&&team.heroes.vanguard)build('port',at(home,2,-5));
    else if(!halls.length&&workers.length>=4)build('barracks',at(home,5,0));
    else if(ore&&t>50&&camp.length<(rules.width>90?4:2)&&!tech&&(!wantHero||!base))build('camp',at(ore,-3,0));
    else if(!posts.length&&mines.length)build('camp',at(nearest(mines,home),3,0));
    const save=base&&((wantHero&&!base.training&&space>=6)||tech);
    if(!save&&recruit)train(port,recruit);
    const reserve=port&&recruit&&!port.training&&space>=types[recruit].pop&&army.length<4;
    if(!save&&!reserve)for(const b of halls) {
      const seq=['rider','guard','bow','rider','giant','guard','bow','guard'];
      const k=incoming.length&&!army.some(u=>u.kind==='bow')?'bow':seq[b.produced%seq.length];
      train(b,space<types[k].pop&&space>=3?'bow':k);
    }
    const effort=new Map(mines.map(m=>[m,Math.min(rules.width,...posts.map(b=>dist(m,b)))*3+(safe(m)?0:20)]));
    for(const w of free) {
      const m=nearest(mines,w,v=>effort.get(v)+dist(w,v)*.35-(w.order[0]==='mine'&&w.order[1]===v.id?6:0));
      if(!m)break;
      effort.set(m,effort.get(m)+3);
      if(w.order[0]!=='mine'||(!w.work&&!w.cargo&&w.order[1]!==m.id))orders.push(['mine',w.id,m.id]);
    }

    const sword=army.find(u=>u.kind==='vanguard');
    const enemyBase=targets.find(b=>b.kind==='base');
    const incursion=enemies.filter(v=>v.kind!=='worker'&&dist(v,home)<11);
    const hunt=nearest(s.creeps.concat(s.lairs).filter(v=>dist(v,home)<rules.width*.48),sword||home);
    const main=enemyBase||nearest(targets,sword||home);
    const prey=enemies.filter(e=>e.kind==='worker');
    const raid=army.filter(u=>u.kind==='rider').slice(0,p.raid);
    // First rider scouts the unprotected wing. If no worker has been
    // spotted yet, infer the likely mining route from the known ore fields.
    const scout=raid[0]||sword;
    const relay=nearest(field.hostile.filter(f=>dist(f,home)<rules.width*.56),home,
      f=>dist(f,home)+dist(f,main)*.33);
    const probe=nearest(mines,main);
    const pressure=army.filter(v=>!raid.includes(v)&&v!==sword&&dist(v,home)<12);
    const rally=field.flags.length?nearest(field.flags,main):home;
    const hostiles=enemies.concat(s.creeps);
    const recall=field.recallGuard(4);
    for(const u of army) {
      if(u.channelUntil) continue;
      if(u===recall) {orders.push(['recall',u.id]);continue;}
      if(types[u.kind].air) {
        const evacuate=enemyBase&&t<rules.limit/10-35&&field.withdraw(u,p.retreat/100);
        const exposed=nearest(prey,u,v=>dist(v,u)+(v.cargo?-3:0)+
          targets.filter(b=>b.kind==='tower'&&dist(v,b)<5).length*10);
        const remote=probe&&dist(probe,main)<=9?probe:main;
        const objective=exposed||(!field.seen(remote)&&t<150?remote:main);
        orders.push(evacuate||field.sortie(u,objective,u.kind==='kite'?flier:null));
        continue;
      }
      const close=hostiles.filter(e=>dist(u,e)<=6);
      if(u.kind==='vanguard') {
        const best=radius=>nearest(close.filter(v=>dist(u,v)<=radius),u,v=>
          dist(u,v)-3*close.filter(e=>dist(e,v)<=2).length-(types[v.kind].hero?4:0));
        const contact=close.find(v=>!types[v.kind].air&&dist(u,v)<=2),target=best(6);
        const cluster=target&&close.filter(e=>dist(e,target)<=3).length;
        if(target&&u.level>=3&&!u.ultCd&&u.mana>=rules.spells.storm.mana&&
           (cluster>=2||types[target.kind].hero||target.hp>45))
          orders.push(['cast',u.id,'storm',target.x,target.y]);
        else if(contact&&!u.skillCd&&u.mana>=rules.spells.cleave.mana)
          orders.push(['cast',u.id,'cleave',contact.x,contact.y]);
      }
      if(u.kind==='sage') {
        const hurt=nearest(army.filter(v=>dist(v,u)<=5),u,v=>v.hp/(v.maxHp||types[v.kind].hp));
        if(close.length&&u.level>=3&&!u.ultCd&&u.mana>=rules.spells.sanctuary.mana)
          orders.push(['cast',u.id,'sanctuary',hurt.x,hurt.y]);
        else if(!u.skillCd&&u.mana>=rules.spells.mend.mana&&hurt.hp<(hurt.maxHp||types[hurt.kind].hp)-10)
          orders.push(['cast',u.id,'mend',hurt.x,hurt.y]);
      }
      const hunter=hunt&&sword&&sword.level<3&&t<91&&dist(sword,hunt)<rules.width*.39;
      const miner=nearest(prey,u,v=>dist(v,u)+(v.hp*.2)-(v.cargo||0));
      const aid=dist(u,home)<rules.width*.4&&nearest(incursion.filter(v=>canHit(u,v)),u);
      const regroup=enemyBase&&!aid&&t<rules.limit/10-38&&field.withdraw(u,p.retreat/100);
      if(regroup) {orders.push(regroup); continue;}
      const skirmish=field.skirmish(u);
      if(skirmish&&u.kind!=='giant'&&!(raid.includes(u)&&miner&&dist(u,miner)<5)) {
        orders.push(skirmish);continue;
      }
      let goal=main;
      if(!enemyBase)goal=nearest(targets,u);
      else if(aid)goal=aid;
      else if(u===scout&&relay&&t<118&&dist(u,main)>14&&
          (!field.flags.length||dist(relay,u)<=6)&&(!hunter||raid.length)) {
        orders.push(field.occupy(u,relay));continue;
      }
      else if(raid.includes(u)&&miner&&t<rules.limit/17) {
        if(dist(u,miner)>11) {
          if(u.order[0]==='route'&&dist({x:u.order[3],y:u.order[4]},miner)<12)continue;
          // Choose a two-point detour past the least protected flank.
          const threats=hostiles.filter(v=>v.kind!=='worker').concat(targets.filter(b=>b.kind==='tower'));
          const risk=q=>threats.reduce((sum,v)=>sum+Math.max(0,8-dist(v,q)),0);
          const dx=Math.trunc((miner.x-u.x)*.55),dy=Math.trunc((miner.y-u.y)*.55);
          const paths=[0,7,-7,13,-13].map(d=>[
            {x:u.x+dx,y:u.y+dy+d*dir},at(miner,-6,Math.sign(d)*6)
          ]).filter(pair=>pair.every(q=>vacant(s,'farm',q.x,q.y)));
          const score=([a,b])=>dist(u,a)+dist(a,b)+3*risk(a)+3*risk(b);
          const path=paths.sort((a,b)=>score(a)-score(b))[0];
          if(path) {
            orders.push(['route',u.id,path[0].x,path[0].y,path[1].x,path[1].y]);
            continue;
          }
        }
        orders.push(['attack',u.id,miner.id]);continue;
      } else if(raid.includes(u)&&probe&&t<rules.limit/17) {
        const approach=at(probe,-2,1);
        if(dist(u,approach)>3&&field.open(approach)){
          orders.push(['move',u.id,approach.x,approach.y]);continue;
        }
      } else if(hunter)goal=hunt;
      else if(u.kind==='sage'&&sword&&dist(u,sword)>4)goal=sword;
      else if(!main.remembered&&(u.kind==='giant'||(dist(u,main)<=3&&!close.length))) {
        orders.push(['attack',u.id,main.id]);continue;
      } else if(pressure.includes(u)&&pressure.length<2&&sword&&dist(sword,home)>20&&
          rally!==home&&t<125) {
        goal=rally;
      }
      if(goal.side===2||aid&&goal.side===1-side) orders.push(['attack',u.id,goal.id]);
      else orders.push(['march',u.id,goal.x,goal.y]);
    }
    return orders;
  }
};
if(typeof module!=='undefined')module.exports=Ember;
