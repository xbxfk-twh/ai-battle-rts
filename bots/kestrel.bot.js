'use strict';

// 红隼以步弓为主。近卫护矿，骑兵探路，霆锋清野，弓手集火。
const Kestrel={
  space: {workers:[6,5,7], raiders:[1,2,0], expandAt:[49,41,64]},
  decide(s,p,{dist,vacant,types,nearby,tactics,canHit}) {
    const field=tactics(s);
    const {side,rules}=s, dir=side?-1:1, sec=s.tick/rules.hz, orders=[];
    const own=o=>o.side===side;
    const at=(a,x,y)=>({x:a.x+dir*x, y:a.y+dir*y});
    const closest=(list,score)=>list.reduce((a,b)=>!a||score(b)<score(a)?b:a,null);
    const buildings=s.buildings.filter(own), foes=s.buildings.filter(b=>!own(b));
    const base=buildings[0], target=foes.find(b=>b.kind==='base')||foes.find(b=>b.kind==='barracks')||foes[0];
    const halls=buildings.filter(b=>b.kind==='barracks'), camps=buildings.filter(b=>b.kind==='camp');
    const towers=buildings.filter(b=>b.kind==='tower');
    const units=s.units.filter(own), enemy=s.units.filter(u=>!own(u));
    const workers=units.filter(u=>u.kind==='worker'), army=units.filter(u=>u.kind!=='worker');
    const miners=enemy.filter(u=>u.kind==='worker'), threats=enemy.filter(u=>u.kind!=='worker');
    const mines=s.mines.filter(m=>m.gold>0), depots=buildings.filter(b=>!b.left&&['base','camp'].includes(b.kind));
    const haul=m=>Math.min(rules.width,...depots.map(d=>dist(m,d)));
    const {cap,pop}=s.teams[side];
    let gold=s.teams[side].gold, slots=cap-pop;
    const free=workers.filter(u=>!['place','build'].includes(u.order[0]));
    function builder(site) {
      const worker=closest(free,u=>dist(u,site)+u.cargo);
      free.splice(free.indexOf(worker),1);
      return worker.id;
    }
    function build(kind,site) {
      if (!free.length || gold<types[kind].cost || buildings.length>=rules.maxBuildings ||
          workers.some(u=>u.order[0]==='place')) return;
      for (let r=0;r<=5;r++) for(let i=-r;i<=r;i++) for(let j=-r;j<=r;j++) {
        const q=at(site,i,j);
        if (dist(q,site)!==r || !vacant(s,kind,q.x,q.y)) continue;
        if (kind!=='tower' && (buildings.some(b=>dist(q,b)<4) || s.mines.some(m=>dist(m,q)<3))) continue;
        orders.push(['build',builder(q),kind,q.x,q.y]);
        gold-=types[kind].cost;
        return;
      }
    }
    for (const b of buildings) if (b.left && free.length &&
        !workers.some(u=>u.order[0]==='build' && u.order[1]===b.id)) orders.push(['assist',builder(b),b.id]);

    // 在矿坑外三格落矿站，工人交货后可以就地继续采集。
    const blade=army.find(u=>u.kind==='vanguard');
    const want=base.kind==='base'&&!blade&&base.training?.kind!=='vanguard'&&workers.length>=4;
    const site=closest(mines.filter(m=>haul(m)>5 && dist(base,m)<rules.width*.5 && m.gold>40 &&
      !s.lairs.some(c=>dist(m,c)<=3)&&
      !camps.some(c=>dist(m,c)<6) && threats.every(v=>dist(m,v)>5)&&s.creeps.every(v=>dist(m,v)>5)),m=>dist(m,base));
    if (slots<=6 && cap<rules.maxUnits && !buildings.some(b=>b.kind==='farm'&&b.left))
      build('farm',at(base,1,5));
    else if (!halls.length&&workers.length>=3) build('barracks',at(base,5,1));
    else if (!want&&site&&sec>p.expandAt+18*camps.length&&camps.length<4) build('camp',at(site,-3,0));
    else if (!want&&sec>63 && towers.length<1) build('tower',at(base,6,2));
    else if (!want&&sec>89 && halls.length<2 && gold>66) build('barracks',at(base,5,-3));

    const rank=new Map(mines.map(m=>[m,haul(m)*4+(threats.some(v=>dist(v,m)<4)||s.creeps.some(v=>dist(v,m)<6)?22:0)]));
    for (const u of free) {
      const m=closest(mines,m=>rank.get(m)+dist(u,m)*.4-(u.order[0]==='mine'&&u.order[1]===m.id?5:0));
      if (!m) break;
      rank.set(m,rank.get(m)+4);
      if (u.order[0]!=='mine' || (!u.work&&!u.cargo&&u.order[1]!==m.id)) orders.push(['mine',u.id,m.id]);
    }
    function train(b,kind) {
      if (b.left || b.training || slots<types[kind].pop || gold<types[kind].cost) return;
      orders.push(['train',b.id,kind]);
      gold-=types[kind].cost;
      slots-=types[kind].pop;
    }
    if (want)train(base,'vanguard');
    else if (base.kind==='base'&&mines.length && workers.length<p.workers) train(base,'worker');
    if (!want) for (const b of halls) {
      const order=['guard','bow','rider','bow','giant','guard','bow'];
      const wings=threats.filter(v=>types[v.kind].air).length;
      const screen=army.filter(u=>u.kind==='bow').length;
      train(b,wings>screen?'bow':order[(b.produced+halls.indexOf(b))%order.length]);
    }

    // 骑兵优先追击受伤或携金的落单工人，避开塔下目标。
    const cover=foes.filter(b=>b.kind==='tower'&&!b.left);
    const risk=m=>cover.some(t=>dist(t,m)<=6)?12:0;
    const raiders=army.filter(u=>u.kind==='rider').slice(0,p.raiders);
    // 避免零散冲进塔区。先集中兵力，遭遇消耗后到时总攻。
    const waiting=army.length<4 && sec<92 && base.kind==='base';
    const rally=waiting && nearby(s,base.x+dir*6,base.y+dir*2);
    const invaders=threats.filter(v=>depots.some(d=>dist(v,d)<=6));
    const hunt=blade&&blade.level<3&&sec<96&&closest(s.creeps.concat(s.lairs),v=>dist(v,blade));
    const post=closest(field.hostile,f=>dist(f,base));
    if (blade) {
      const enemies=enemy.concat(s.creeps).filter(u=>dist(u,blade)<=6);
      const aim=closest(enemies,u=>dist(u,blade)-enemies.filter(v=>dist(u,v)<=2).length*3);
      const ready=blade.level>=3&&!blade.ultCd&&blade.mana>=rules.spells.storm.mana;
      if(aim&&ready)orders.push(['cast',blade.id,'storm',aim.x,aim.y]);
      else if(aim&&!types[aim.kind].air&&dist(aim,blade)<=2&&!blade.skillCd&&blade.mana>=rules.spells.cleave.mana)
        orders.push(['cast',blade.id,'cleave',aim.x,aim.y]);
    }
    for (const u of army) {
      const intruder=closest(invaders.filter(v=>canHit(u,v)),v=>dist(u,v));
      const victim=raiders.includes(u) && closest(miners,m=>
        dist(u,m)+risk(m)+m.hp*.35-m.cargo-(u.order[0]==='attack'&&u.order[1]===m.id?6:0));
      const fight=field.skirmish(u);
      if (target.kind!=='base') {
        const last=closest(foes,b=>dist(u,b));
        orders.push(['march',u.id,last.x,last.y]);
      }
      else if (victim) orders.push(['attack',u.id,victim.id]);
      else if (fight) orders.push(fight);
      else if (intruder && dist(u,intruder)<=10) orders.push(['attack',u.id,intruder.id]);
      else if (hunt && dist(hunt,base)<rules.width*.43 && u.kind!=='rider')
        orders.push(field.approach(u,hunt));
      else if (post && raiders.includes(u)&&sec<120&&!field.flags.length)
        orders.push(field.occupy(u,post));
      else if (waiting) {
        if (rally && dist(u,rally)>3) orders.push(['march',u.id,rally.x,rally.y]);
        else orders.push(['hold',u.id]);
      }
      else if (!target.remembered&&dist(u,target)<=7) orders.push(['attack',u.id,target.id]);
      else orders.push(['march',u.id,target.x,target.y]);
    }
    // 已在执行的任务无需每秒重发。
    return orders.filter(([op,id,...args])=>{
      const prev=units.find(u=>u.id===id)?.order;
      return !prev || prev[0]!==op || args.some((v,i)=>v!==prev[i+1]);
    });
  }
};
if(typeof module!=='undefined')module.exports=Kestrel;
