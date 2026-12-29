'use strict';

// An optional kit for entrants. Everything below runs entirely inside the
// entrant's VM and has only the same observation as decide(). No referee state.
const canHit=typeof module==='undefined'?Pine.canHit:require('./game').canHit;
function tactics(s) {
  const {side,rules}=s, {types,width,height,hz}=rules, dir=side?-1:1;
  const dist=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
  const friend=u=>u.side===side;
  const enemy=s.units.filter(u=>!friend(u));
  const army=s.units.filter(u=>friend(u)&&u.kind!=='worker');
  const home=s.buildings.find(b=>friend(b)&&b.kind==='base');
  const nearest=(list,pos,score=u=>dist(pos,u))=>list.reduce((a,b)=>!a||score(b)<score(a)?b:a,null);
  const hp=o=>o.hp/(o.maxHp||types[o.kind].hp);
  const seen=o=>s.lights.some(l=>(l.x-o.x)**2+(l.y-o.y)**2<=l.r*l.r);
  const open=p=>s.terrain[p.y]?.[p.x]&&!s.mines.some(m=>!dist(m,p))&&
    !s.buildings.some(b=>dist(b,p)<=types[b.kind].r);
  const step=(u,x,y)=>({x:u.x+x*dir,y:u.y+y*dir});
  const flags=s.beacons.filter(f=>f.owner===side);
  const hostile=s.beacons.filter(f=>f.owner!==side);
  function recallGuard(threshold=2) {
    const team=s.teams[side], spell=rules.recall;
    if(!home||home.tier!==2||team.recallAt>s.tick)return null;
    const attackers=enemy.filter(v=>v.kind!=='worker'&&dist(v,home)<=10);
    const defenders=army.filter(v=>dist(v,home)<=10&&attackers.some(a=>canHit(v,a)));
    const threat=attackers.reduce((n,v)=>n+(v.level?2:v.kind==='giant'?3:1),0);
    if (!attackers.length||threat-defenders.length<(home.hp<200?1:threshold)) return null;
    const candidates=army.filter(u=>u.level&&attackers.some(a=>canHit(u,a)||army.some(v=>!types[v.kind].air&&dist(v,u)<=spell.radius&&canHit(v,a)))&&u.mana>=spell.mana&&dist(u,home)>=spell.minRange&&hp(u)>.2);
    return nearest(candidates,home,u=>-army.filter(a=>!types[a.kind].air&&dist(a,u)<=spell.radius).length*10-hp(u));
  }
  const approach=(u,a)=>!a?['hold',u.id]:a.id&&!a.remembered&&a.side!==undefined&&a.side!==side&&canHit(u,a)?
    ['attack',u.id,a.id]:['march',u.id,a.x,a.y];
  function occupy(u,flag) {
    if(dist(u,flag)<=rules.vision.beacon.radius) return ['hold',u.id];
    return ['march',u.id,flag.x,flag.y];
  }
  // Start retreating at low health. Continue until the unit has recovered
  // enough to survive another exchange. Do not flee through a hostile camp.
  function withdraw(u,threshold=.32) {
    const rest=nearest(flags.filter(f=>!f.contested&&!(f.progress>0)).concat(home?[home]:[]),u);
    if(!rest)return;
    const d=dist(u,rest);
    const moving=u.order[0]==='move'&&dist({x:u.order[1],y:u.order[2]},rest)<=4;
    const resting=d<=4&&(moving||u.order[0]==='hold'||s.tick-u.restTick<=hz);
    if (hp(u)>=(moving||resting ? .76 : threshold) || d>(u.level?width*.48:22)) return;
    if(d<=4) return enemy.some(v=>dist(v,u)<=4)?null:['hold',u.id];
    const q=step(rest,rest.kind==='base'?2:0,0);
    if(open(q)) return ['move',u.id,q.x,q.y];
  }
  function skirmish(u) {
    const spec=types[u.kind],ranged=spec.range>1;
    const targets=enemy.filter(v=>dist(v,u)<=spec.range&&canHit(u,v));
    if(!targets.length)return;
    const bonus=v=>types[v.kind].air?spec.flak||0:spec.bonus?.[v.kind]||0;
    const value=v=>v.hp-bonus(v)*4-(v.kind==='sage'?16:0)-(v.channelUntil?125:0)+
      (v.kind==='worker'?27:0)+dist(v,u)*2-(v.hp<=spec.dmg+bonus(v)?100:0);
    const target=nearest(targets,u,value);
    // Use the reload window, never sacrifice a ready shot to kite.
    if(ranged&&!spec.air&&u.cd>=6) {
      const melee=targets.filter(v=>types[v.kind].range===1&&v.kind!=='worker');
      if(melee.some(v=>dist(u,v)<=3)) {
        const threat=q=>Math.min(...melee.map(v=>dist(q,v)));
        let best=threat(u),goal;
        for(const [x,y] of [[-2,0],[-2,-2],[-2,2],[0,-2],[0,2],[2,2],[2,-2],[2,0]]) {
          const q=step(u,x,y);
          if(!open(q)||dist(q,target)>spec.range)continue;
          const grade=threat(q)+(s.terrain[q.y][q.x]==='T' ? .5 : 0);
          if(grade>best){goal=q;best=grade;}
        }
        if(goal) return ['move',u.id,goal.x,goal.y];
      }
    }
    return ['attack',u.id,target.id];
  }
  // Make one visible-information decision per flight. Escorts may leave a
  // column to intercept, but rejoin the slow ship instead of diving alone.
  function sortie(u,goal,escort) {
    const spec=types[u.kind];
    if(!spec.air)return;
    const sites=s.buildings.filter(b=>!friend(b)),range=spec.range;
    const strike=v=>['attack',u.id,v.id];
    if(spec.structures) {
      const forts=sites.filter(b=>!b.remembered&&dist(u,b)<=range+types[b.kind].r);
      const exposed=nearest(forts,u,b=>Math.ceil(b.hp/spec.dmg)-
        (b.kind==='tower'&&!b.left?5:b.kind==='base'?3:0));
      if(exposed)return strike(exposed);
      const objective=types[goal?.kind]?.r!=null&&!friend(goal)?goal:nearest(sites,u);
      return approach(u,objective||goal);
    }
    if(u.kind==='kite') {
      const thief=nearest(enemy.filter(v=>types[v.kind].air&&
        (dist(u,v)<=12||home&&dist(home,v)<=11||escort&&dist(v,escort)<=10)),
        u,v=>dist(v,u)+v.hp/52-(dist(v,u)<=range?8:0));
      if(thief)return strike(thief);
      const shot=skirmish(u);
      if(escort&&dist(u,escort)>4)return ['march',u.id,escort.x,escort.y];
      if(shot)return shot;
      if(escort&&(!goal||dist(escort,goal)>8)) return ['hold',u.id];
    }else{
      const ground=enemy.filter(v=>!types[v.kind].air);
      // Pick the most valuable burst. Aim at the centre of the group, then
      // slip out of archer range while the next fireball is charging.
      const victim=nearest(ground.filter(v=>dist(u,v)<=range+3),u,v=>
        Math.max(0,dist(u,v)-range)*2-
        ground.filter(w=>dist(v,w)<=spec.splash).length*2-
        (v.hp<=spec.dmg?5:0)-(v.kind==='bow'?4:v.kind==='worker'?3:0));
      if(victim){
        if(u.cd>12){
          const flak=nearest(enemy.concat(sites).filter(v=>types[v.kind].antiAir&&!v.left&&
            dist(u,v)<=(types[v.kind].range+(types[v.kind].r||0))),u);
          if(flak){
            const x=u.x+Math.sign(u.x-flak.x)*3, y=u.y+Math.sign(u.y-flak.y)*3;
            if(s.terrain[y]?.[x]&&(x!==u.x||y!==u.y))return ['move',u.id,x,y];
          }
        }
        return strike(victim);
      }
    }
    return approach(u,goal);
  }
  // A staggered column turns toward the actual objective. March orders still
  // let each unit break formation for contact and resume at its next decision.
  function screen(u,leader,goal,group=army) {
    if(!leader||u===leader||dist(leader,goal)<=7||dist(u,goal)<6)return;
    const rear=types[u.kind].range>1, row=group.filter(a=>!types[a.kind].air&&a!==leader&&(types[a.kind].range>1)===rear);
    const index=row.indexOf(u);
    if(index<0)return;
    const gap=rear?3:1, wing=(index%2===0?1:-1)*(1+Math.floor(index/2));
    const dx=goal.x-leader.x,dy=goal.y-leader.y, steps=Math.max(1,Math.abs(dx),Math.abs(dy));
    const x=leader.x+dir*Math.round(dir*(-gap*dx-wing*dy)/steps);
    const y=leader.y+dir*Math.round(dir*(-gap*dy+wing*dx)/steps);
    const pos={x,y};
    if(x<0||y<0||x>=width||y>=height||!open(pos))return;
    if(dist(u,pos)>2) return ['march',u.id,x,y];
    if (rear&&dist(u,goal)<=dist(leader,goal)) return ['hold',u.id];
  }
  return {hp,seen,open,approach,occupy,withdraw,skirmish,screen,sortie,recallGuard,flags,hostile};
}
if (typeof module!=='undefined') module.exports=tactics;
