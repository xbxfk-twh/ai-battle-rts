'use strict';

// 红隼二队。主城附近双营备兵，步弓先护矿，骑兵探路后伴随主力袭矿。
module.exports = {
  space: {workers:[9,7,11], raiders:[2,1,4], expandAt:[9,15,22]},
  decide(s,p,{dist,vacant,types,nearby}) {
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
    const site=closest(mines.filter(m=>haul(m)>5 && dist(base,m)<rules.width*.5 && m.gold>40 &&
      !camps.some(c=>dist(m,c)<6) && threats.every(v=>dist(m,v)>5)&&s.creeps.every(v=>dist(m,v)>5)),m=>dist(m,base));
    if (slots<=3 && cap<rules.maxUnits && !buildings.some(b=>b.kind==='farm'&&b.left))
      build('farm',at(base,1,5));
    else if (!halls.length) build('barracks',at(base,5,1));
    else if (sec>10 && halls.length<2) build('barracks',at(base,5,-3));
    else if (sec>31 && towers.length<1) build('tower',at(base,7,2));
    else if (sec>48 && halls.length<3) build('barracks',at(base,4,6));
    else if (site && sec>p.expandAt+18*camps.length) build('camp',at(site,-3,0));
    else if (sec>75 && towers.length<2) build('tower',at(base,7,-2));

    const rank=new Map(mines.map(m=>[m,haul(m)*4+(threats.some(v=>dist(v,m)<4)||s.creeps.some(v=>dist(v,m)<6)?22:0)]));
    for (const u of free) {
      const m=closest(mines,m=>rank.get(m)+dist(u,m)*.4-(u.order[1]===m.id?5:0));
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
    if (base.kind==='base'&&mines.length && workers.length<p.workers) train(base,'worker');
    for (const b of halls) {
      const order=['bow','guard','bow','rider','bow','guard','giant'];
      train(b,order[(b.produced+halls.indexOf(b))%order.length]);
    }

    // 骑兵优先追击受伤或携金的落单工人，避开塔下目标。
    const cover=foes.filter(b=>b.kind==='tower'&&!b.left);
    const risk=m=>cover.some(t=>dist(t,m)<=6)?12:0;
    const raiders=army.filter(u=>u.kind==='rider').slice(0,p.raiders);
    // 避免零散冲进塔区。先集中兵力，遭遇消耗后到时总攻。
    const waiting=army.length<Math.min(19,Math.floor(rules.width/6)) && sec<95 && base.kind==='base';
    const rally=waiting && nearby(s,base.x+dir*6,base.y+dir*2);
    const invaders=threats.filter(v=>depots.some(d=>dist(v,d)<=6));
    const hunt=waiting&&army.length>=4&&closest(s.creeps,v=>dist(v,base));
    for (const u of army) {
      const intruder=closest(invaders,v=>dist(u,v));
      const victim=raiders.includes(u) && closest(miners,m=>
        dist(u,m)+risk(m)+m.hp*.35-m.cargo-(u.order[1]===m.id?6:0));
      if (target.kind!=='base') {
        const last=closest(foes,b=>dist(u,b));
        orders.push(['march',u.id,last.x,last.y]);
      }
      else if (victim && (!waiting||sec<12)) orders.push(['attack',u.id,victim.id]);
      else if (intruder && dist(u,intruder)<=10) orders.push(['attack',u.id,intruder.id]);
      else if (hunt && dist(hunt,base)<rules.width*.34 && army.indexOf(u)<5)
        orders.push(['attack',u.id,hunt.id]);
      else if (waiting) {
        if (rally && dist(u,rally)>3) orders.push(['march',u.id,rally.x,rally.y]);
        else orders.push(['hold',u.id]);
      }
      else if (dist(u,target)<=7) orders.push(['attack',u.id,target.id]);
      else orders.push(['march',u.id,target.x,target.y]);
    }
    // 已在执行的任务无需每秒重发。
    return orders.filter(([op,id,...args])=>{
      const prev=units.find(u=>u.id===id)?.order;
      return !prev || prev[0]!==op || args.some((v,i)=>v!==prev[i+1]);
    });
  }
};
