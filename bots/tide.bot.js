'use strict';

// Tide: shelter the mine, level a support hero, then march in formation.
const Tide={
  space:{miners:[6,5,7],tech:[55,48,70],wave:[5,4,6]},
  decide(s,p,{types,dist,vacant}) {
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
    const sage=army.find(u=>u.kind==='sage'), blade=army.find(u=>u.kind==='vanguard');
    const first=need('sage'), hero=first?'sage':team.tier===2&&need('vanguard')?'vanguard':null;
    const boom=base&&!base.upgrade&&team.tier===1&&t>=p.tech&&sage&&army.length>=2;
    const assault=enemies.filter(e=>e.kind!=='worker'&&dist(home,e)<14);
    const danger=assault.length>0;
    // Protect infrastructure without pulling the entire economy off ore.
    const damaged=structures.filter(b=>!b.left&&types[b.kind].hp-b.hp>=8&&dist(b,home)<12);
    const project=structures.find(b=>b.left>20&&(b.kind==='tower'||danger)&&b.builders===1);
    if(free.length>=3&&gold>=1&&(damaged.length||project)) {
      const job=damaged.find(b=>b.kind==='base')||project||damaged[0];
      const w=nearest(free,job,v=>dist(job,v)-(v.order[1]===job.id?5:0));
      free.splice(free.indexOf(w),1);
      orders.push([job.left?'assist':'repair',w.id,job.id]);
      if(!job.left)gold--;
    }
    if(workers.length<5)train(base,'worker');
    if(team.cap<max&&space<=(hero||boom?6:5))build('farm',at(home,-2,5));
    if(workers.length>=5&&base) {
      if(hero)train(base,hero);
      else if(boom&&!base.training&&gold>=rules.upgrade.cost) {
        orders.push(['upgrade',base.id]);gold-=rules.upgrade.cost;
      } else if(workers.length<p.miners&&mines.length)train(base,'worker');
    }
    const safe=m=>!s.creeps.some(c=>dist(c,m)<6)&&!enemies.some(e=>dist(m,e)<6);
    const local=mines.filter(m=>dist(home,m)<=6);
    const ore=nearest(mines.filter(m=>dist(home,m)>6&&safe(m)&&!camp.some(c=>dist(m,c)<6)),home);
    const bank=base&&(boom||hero&&!base.training&&space>=6);
    if(!halls.length&&team.heroes.sage)build('barracks',at(home,4,4));
    else if(!structures.some(b=>b.kind==='tower')&&t>45)build('tower',at(home,5,-2));
    else if(ore&&(!bank||!local.length)&&camp.length<3&&t>52)build('camp',at(ore,-3,0));
    if(!bank)for(const b of halls) {
      const seq=['guard','bow','giant','bow','guard','giant','bow'];
      const k=seq[b.produced%seq.length];
      train(b,space<types[k].pop&&space>=3?'guard':k);
    }
    const effort=new Map(mines.map(m=>[m,Math.min(rules.width,...posts.map(b=>dist(m,b)))*3+(safe(m)?0:23)]));
    for(const w of free) {
      if(assault.some(e=>dist(w,e)<3)&&dist(w,home)>4) {
        orders.push(['move',w.id,home.x-2*dir,home.y]);continue;
      }
      const m=nearest(mines,w,v=>effort.get(v)+dist(w,v)*.3-(w.order[1]===v.id?6:0));
      if(!m)break;
      effort.set(m,effort.get(m)+4);
      if(w.order[0]!=='mine'||(!w.work&&!w.cargo&&w.order[1]!==m.id))orders.push(['mine',w.id,m.id]);
    }

    const opponents=enemies.concat(s.creeps);
    const line=army.filter(u=>['guard','giant','vanguard'].includes(u.kind));
    const leader=blade||line[0]||sage||army[0];
    const fort=targets.find(b=>b.kind==='base');
    const hunt=nearest(s.creeps.filter(v=>dist(v,home)<rules.width*.41),home);
    const push=!fort||t>120||!mines.length||blade&&sage&&army.length>=p.wave||
      leader&&dist(leader,home)>rules.width*.45;
    const rally=at(home,8,1);
    for(const u of army) {
      const nearby=opponents.filter(e=>dist(u,e)<=6);
      if(u.kind==='sage') {
        const near=units.filter(v=>dist(v,u)<=5);
        const missing=v=>(v.maxHp||types[v.kind].hp)-v.hp;
        const centre=r=>nearest(near,u,v=>-near.reduce((n,w)=>n+(dist(v,w)<=r?
          (r===3?Math.min(missing(w),24):1):0),0));
        const top=centre(3);
        if(u.level>=3&&!u.ultCd&&u.mana>=rules.spells.sanctuary.mana&&
           nearby.some(e=>e.kind!=='worker'&&e.side!==2)) {
          const shield=centre(4);
          orders.push(['cast',u.id,'sanctuary',shield.x,shield.y]);
        } else if(!u.skillCd&&u.mana>=rules.spells.mend.mana&&near.some(v=>missing(v)>12))
          orders.push(['cast',u.id,'mend',top.x,top.y]);
      }
      if(u.kind==='vanguard') {
        const target=nearest(nearby,u);
        if(target&&u.level>=3&&!u.ultCd&&u.mana>=rules.spells.storm.mana)
          orders.push(['cast',u.id,'storm',target.x,target.y]);
        else if(target&&dist(u,target)<=2&&!u.skillCd&&u.mana>=rules.spells.cleave.mana)
          orders.push(['cast',u.id,'cleave',target.x,target.y]);
      }
      const defend=danger&&dist(home,u)<rules.width*.43;
      const wild=!push&&hunt&&sage&&(sage.level<3||dist(home,hunt)<17);
      let goal=defend?nearest(assault,u):wild?hunt:push?(fort||nearest(targets,u)):rally;
      const threat=nearest(nearby.filter(e=>e.kind!=='worker'),u,e=>dist(u,e)+(e.hp/40));
      if(threat&&dist(threat,u)<=types[u.kind].range)orders.push(['attack',u.id,threat.id]);
      else if(defend||wild)orders.push(['attack',u.id,goal.id]);
      else if(!push&&u.kind==='guard'&&camp.length) {
        if(u.order[0]==='patrol')continue;
        const outpost=nearest(camp,u), watch=at(outpost,2,0);
        if(vacant(s,'farm',watch.x,watch.y))orders.push(['patrol',u.id,watch.x,watch.y]);
        else orders.push(['march',u.id,rally.x,rally.y]);
      }
      else if(!push&&dist(rally,u)<4)orders.push(['hold',u.id]);
      else if(push&&u.kind==='giant')orders.push(['attack',u.id,goal.id]);
      else {
        if(push&&fort&&u!==leader&&dist(u,leader)>5&&dist(leader,fort)>7)goal=leader;
        orders.push(['march',u.id,goal.x,goal.y]);
      }
    }
    return orders;
  }
};
if(typeof module!=='undefined')module.exports=Tide;
