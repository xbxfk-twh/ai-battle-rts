'use strict';

// A common sight model for the referee, both AI transports and replay cameras.
// It stores last *observed* facts, never references to live enemy objects.
const PineSight=(()=>{
  const airSight={kite:17,drake:11,whale:12};
  const rules={
    sight:{base:12,tower:13,barracks:8,camp:9,farm:5,worker:6,rider:14,guard:9,
      giant:8,bow:10,vanguard:11,sage:11,port:10,...airSight},
    siteSight:4,ridgeSight:3,brushArmor:2,waterDelay:1,
    beacon:{radius:3,ticks:40,sight:18,rest:5},
    recovery:{delay:50,hp:3,mana:2,base:5}
  };
  const near=(a,b,r)=>Math.abs(a.x-b.x)<=r&&Math.abs(a.y-b.y)<=r;
  function range(s,o) {
    if (o.left) return rules.siteSight;
    if (airSight[o.kind]) return airSight[o.kind];
    return rules.sight[o.kind]+(o.left===undefined && s.terrain[o.y][o.x]==='#'?rules.ridgeSight:0);
  }
  function eyes(s,side) {
    const lights=[];
    for (const u of s.units) if (u.side===side) lights.push({x:u.x,y:u.y,r:range(s,u)});
    for (const b of s.buildings) if (b.side===side) lights.push({x:b.x,y:b.y,r:range(s,b)});
    for (const f of s.beacons) if (f.owner===side) lights.push({x:f.x,y:f.y,r:rules.beacon.sight});
    return lights;
  }
  function sees(lights,o) {
    const x=o.x,y=o.y;
    for (let i=0;i<lights.length;i++) {
      const a=lights[i],dx=a.x-x,dy=a.y-y;
      if (dx*dx+dy*dy<=a.r*a.r) return true;
    }
    return false;
  }

  // Choose open ground near the frontier, keeping a clear ring around mines.
  // Every point has a rotated twin and never obstructs a unit or a projectile.
  function place(s) {
    const W=s.terrain[0].length,H=s.terrain.length;
    const count={small:1,medium:2,large:3}[s.size], flags=[];
    const clear=[...s.mines,...s.creeps,...s.buildings];
    for (let i=0;i<count;i++) {
      let best=-Infinity, point;
      const x0=Math.round(W*(i===0 ? .39 : i===1 ? .29 : .45));
      const y0=Math.round(H*(i===0 ? .32 : i===1 ? .74 : .87));
      for(let y=5;y<H-5;y++) for(let x=Math.floor(W*.22);x<W/2-3;x++) {
        const p={x,y};
        if (s.terrain[y][x]!=='.'||clear.some(m=>near(m,p,4))||flags.some(f=>near(f,p,12))) continue;
        const grade=-Math.abs(x-x0)-Math.abs(y-y0);
        if (grade>best) {best=grade;point=p;}
      }
      if (!point) throw Error('No space for a beacon');
      for (const p of [point,{x:W-1-point.x,y:H-1-point.y}])
        flags.push({...p,id:-(flags.length+1),owner:-1,taking:-1,progress:0,contested:false});
    }
    return flags;
  }
  function fort(b) {
    const {id,side,kind,x,y,hp,left,tier}=b;
    return {id,side,kind,x,y,hp,left,tier};
  }
  function init(s) {
    s.beacons=place(s);
    s.recon=[0,1].map(side=>({
      forts:s.buildings.filter(b=>b.side!==side).map(fort),
      stock:s.mines.map(m=>m.gold),
      lairs:s.creeps.map(({id,kind,home})=>({id,kind,...home}))
    }));
  }

  // Copy on change: a long replay shares unchanged records across ticks.
  // The home stronghold is marked on both maps. Losing it exposes remaining
  // building locations to prevent a lone hidden farm stalling the match.
  function remember(s,side,lights) {
    const old=s.recon[side], fallen=!s.teams[1-side].hp;
    let forts=old.forts,stock=old.stock,lairs=old.lairs;
    function change(index,value) {
      if (forts===old.forts) forts=forts.slice();
      if (index<0) forts.push(value);
      else if (value) forts[index]=value;
      else forts.splice(index,1);
    }
    for(let i=forts.length-1;i>=0;i--) {
      const b=forts[i];
      if (!s.buildings.some(o=>o.id===b.id) && (fallen || sees(lights,b))) change(i,null);
    }
    for (const b of s.buildings) {
      if (b.side===side) continue;
      const i=forts.findIndex(o=>o.id===b.id),p=forts[i];
      if(p&&p.hp===b.hp&&p.left===b.left&&p.tier===b.tier)continue;
      if(sees(lights,b))change(i,fort(b));
      else if (fallen&&!p) {
        const {id,kind,x,y,side:enemy}=b;
        change(-1,{id,kind,x,y,side:enemy});
      }
    }
    for(let i=0;i<s.mines.length;i++) {
      const m=s.mines[i];
      if (stock[i]===m.gold||!sees(lights,m)) continue;
      if (stock===old.stock) stock=stock.slice();
      stock[i]=m.gold;
    }
    for(let i=lairs.length-1;i>=0;i--) {
      const c=lairs[i];
      // Scouting an empty lair only establishes that its guard isn't home.
      if (sees(lights,c)&&!s.creeps.some(o=>o.id===c.id&&sees(lights,o))) {
        if (lairs===old.lairs) lairs=lairs.slice();
        lairs.splice(i,1);
      }
    }
    return forts===old.forts&&stock===old.stock&&lairs===old.lairs?old:{forts,stock,lairs};
  }
  function update(s) {
    const lights=[eyes(s,0),eyes(s,1)];
    const a=remember(s,0,lights[0]),b=remember(s,1,lights[1]);
    if (a!==s.recon[0]||b!==s.recon[1]) s.recon=[a,b];
    return lights;
  }

  function view(s,side) {
    if (!s.beacons) return s;
    const lights=eyes(s,side), known=s.recon[side];
    const visible=o=>sees(lights,o);
    // A stable world-ID order favours one seat whenever two lairs, ore
    // deposits or watchfires have equal value. Order them in local axes.
    const oriented=(a,b)=>(side?-1:1)*(a.x-b.x||a.y-b.y);
    // Do not expose the opponent's queued commands, cooldowns or spending.
    function visibleActor(u) {
      const {id,kind,side,x,y,hp,maxHp,level,mana,maxMana,shield,cargo,fromX,fromY,walk,span}=u;
      return {id,kind,side,x,y,hp,maxHp,level,mana,maxMana,shield,cargo,fromX,fromY,walk,span,channelUntil:u.channelUntil};
    }
    const buildings=s.buildings.filter(b=>b.side===side);
    for (const b of known.forts) if (!visible(b)) buildings.push({...b,remembered:true});
    for (const b of s.buildings) if (b.side!==side&&visible(b)) buildings.push(fort(b));
    // Preserve the published initial ordering of the two home bases.
    buildings.sort((a,b)=>a.id-b.id);
    const units=[];
    for (const u of s.units) {
      if(u.side===side) units.push(u);
      else if(visible(u)) units.push(visibleActor(u));
    }
    const effects=s.effects.filter(e=>e.side===side||visible({x:e.fromX,y:e.fromY}));
    const portals=s.portals.filter(e=>e.side===side||visible(e)).map(e=>{
      if (e.side===side) return e;
      const {id,side:team,tick,end,x,y,toX,toY,outcome}=e;
      return {id,side:team,tick,end,x,y,toX,toY,outcome};
    });
    return {seed:s.seed,size:s.size,tick:s.tick,openField:true,terrain:s.terrain,
      teams:s.teams.map((t,i)=>i===side?t:{fallen:!t.hp}),buildings,units,effects,portals,
      creeps:s.creeps.filter(visible).map(visibleActor).sort(oriented),lairs:known.lairs.slice().sort(oriented),
      mines:s.mines.map((m,i)=>visible(m)?m:{...m,gold:known.stock[i],remembered:true}).sort(oriented),
      beacons:s.beacons.map(f=>visible(f)?f:{id:f.id,x:f.x,y:f.y,owner:f.owner}).sort(oriented),lights};
  }
  function supply(s,hz,types) {
    const {beacon,recovery}=rules;
    for (const f of s.beacons) {
      let mask=0;
      for (const u of s.units) if (u.kind!=='worker'&&!types[u.kind].air&&near(u,f,beacon.radius)) mask|=1<<u.side;
      f.contested=mask===3;
      if (f.contested) continue;
      const side=mask===1?0:mask===2?1:-1;
      if (side<0 || f.owner===side) {
        if (f.progress>0 && --f.progress===0) f.taking=-1;
        continue;
      }
      if (f.taking!==side) { f.progress=0; f.taking=side; }
      if (++f.progress>=beacon.ticks) {
        f.owner=side; f.taking=-1; f.progress=0;
      }
    }
    if (s.tick%hz) return;
    for (const u of s.units) {
      if (u.kind==='worker'||u.restAfter>s.tick) continue;
      if (!s.beacons.some(f=>f.owner===u.side&&!f.contested&&!f.progress&&near(u,f,beacon.rest)) &&
          !s.buildings.some(b=>b.side===u.side&&b.kind==='base'&&near(u,b,recovery.base))) continue;
      const hp=u.hp, mana=u.mana;
      u.hp=Math.min(u.maxHp||types[u.kind].hp,hp+recovery.hp);
      if (mana!=null) u.mana=Math.min(u.maxMana,mana+recovery.mana);
      if (u.hp!==hp||u.mana!==mana) u.restTick=s.tick;
    }
  }
  return {rules,init,update,eyes,sees,range,view,supply};
})();
if (typeof module!=='undefined') module.exports=PineSight;
