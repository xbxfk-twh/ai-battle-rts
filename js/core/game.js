'use strict';

const Pine = (() => {
  const Random = typeof module === 'undefined' ? RNG : require('./rng.js');
  const Sight = typeof module === 'undefined' ? PineSight : require('./sight.js');
  const HZ=10, HP=320, DEFAULT_SIZE='medium';
  const classicSizes={
    small:  {width:48, height:24, limit:1800, maxUnits:32, maxBuildings:12},
    medium: {width:80, height:40, limit:2700, maxUnits:40, maxBuildings:16},
    large:  {width:128,height:64, limit:3600, maxUnits:48, maxBuildings:20}
  };
  const classicTypes = {
    base:     {hp:HP, r:1, dmg:4, cd:13, range:4, cost:0},
    camp:     {hp:95, r:1, cost:20, build:28},
    barracks: {hp:150,r:1, cost:32, build:40},
    tower:    {hp:100,r:0, cost:28, build:38, dmg:7, cd:10, range:6},
    worker:   {hp:18, cost:12, train:26, step:4, dmg:2, cd:13, range:1},
    guard:    {hp:34, cost:12, train:24, step:4, dmg:6, cd:9,  range:1,bonus:{giant:6}},
    bow:      {hp:16, cost:16, train:30, step:4, dmg:5, cd:12, range:5},
    giant:    {hp:58, cost:29, train:46, step:6, dmg:12,cd:14, range:1},
    rider:    {hp:36, cost:20, train:32, step:2, dmg:5, cd:9,  range:1,bonus:{bow:5,worker:3}}
  };
  // V2/V3 order logs replay against their original maps, economy and combat.
  const sizes={
    small:  {width:72, height:36, limit:4200, maxUnits:36, maxBuildings:18},
    medium: {width:112,height:56, limit:4200, maxUnits:44, maxBuildings:22},
    large:  {width:160,height:80, limit:4800, maxUnits:52, maxBuildings:26}
  };
  const v4Types={
    base:     {...classicTypes.base,supply:10},
    camp:     classicTypes.camp,
    barracks: classicTypes.barracks,
    tower:    {...classicTypes.tower,cost:34,dmg:6,cd:12},
    farm:     {hp:72,r:0,cost:16,build:24,supply:8},
    worker:   {...classicTypes.worker,pop:1,train:20},
    guard:    {...classicTypes.guard,pop:1,bonus:{rider:5,giant:3}},
    bow:      {...classicTypes.bow,pop:1,dmg:4,bonus:{guard:1}},
    rider:    {...classicTypes.rider,pop:2,bonus:{bow:5}},
    giant:    {...classicTypes.giant,pop:2,step:5,train:40},
    wolf:     {hp:34,step:4,dmg:4,range:1,cd:11,alert:4,leash:7,bounty:10},
    bear:     {hp:76,step:6,dmg:8,range:1,cd:15,alert:5,leash:8,bounty:22}
  };
  const levels=[0,24,62,112,180];
  const upgrade={cost:128,time:120};
  const legacySpells={
    cleave:    {hero:'vanguard',level:1,cd:60,range:2,radius:2,power:14,growth:3},
    storm:     {hero:'vanguard',level:3,cd:180,range:6,radius:3,power:27,growth:4},
    mend:      {hero:'sage',level:1,cd:65,range:5,radius:3,power:16,growth:3},
    sanctuary: {hero:'sage',level:3,cd:180,range:5,radius:4,power:26,growth:5,duration:70}
  };
  const v5Types={
    ...v4Types,
    worker:{...v4Types.worker,cost:16,pop:2},
    guard: {...v4Types.guard,cost:28,pop:3,hp:56,dmg:8,cd:10,bonus:{rider:9},armor:2},
    bow:   {...v4Types.bow,cost:34,pop:3,hp:25,dmg:8,cd:14,range:6,bonus:{guard:3}},
    rider: {...v4Types.rider,cost:46,pop:4,hp:55,dmg:9,bonus:{bow:10,worker:4,sage:5}},
    giant: {...v4Types.giant,cost:64,pop:6,hp:115,dmg:15,cd:15,armor:3,siege:22},
    vanguard:{hero:true,hp:142,cost:108,pop:6,train:55,step:3,dmg:12,cd:10,range:1,
      aura:5,skill:'cleave',ultimate:'storm',growth:22},
    sage:{hero:true,hp:105,cost:108,pop:6,train:55,step:4,dmg:9,cd:13,range:5,
      aura:5,skill:'mend',ultimate:'sanctuary',growth:17}
  };
  const spells={
    cleave:{...legacySpells.cleave,mana:24}, storm:{...legacySpells.storm,mana:55},
    mend:{...legacySpells.mend,mana:30}, sanctuary:{...legacySpells.sanctuary,mana:65}
  };
  const v7Types={
    ...v5Types,
    farm:{...v5Types.farm,build:60}, camp:{...v5Types.camp,build:80},
    barracks:{...v5Types.barracks,build:110}, tower:{...v5Types.tower,build:95},
    vanguard:{...v5Types.vanguard,mana:90,manaGrowth:10,regen:3},
    sage:{...v5Types.sage,mana:110,manaGrowth:12,regen:4}
  };
  const v8Types={
    ...v7Types,
    farm:{...v7Types.farm,build:80}, camp:{...v7Types.camp,build:110},
    barracks:{...v7Types.barracks,build:150}, tower:{...v7Types.tower,build:130}
  };
  // Air and ground occupy separate layers but share sight, economy and timing.
  // A port is independent of the barracks. A whale needs a tier-two keep.
  const types={
    ...v8Types,
    base:{...v8Types.base,antiAir:true},
    tower:{...v8Types.tower,antiAir:true,flak:5},
    bow:{...v8Types.bow,antiAir:true,flak:4},
    sage:{...v8Types.sage,antiAir:true},
    port:{hp:132,r:1,cost:48,build:140},
    kite:{air:true,antiAir:true,flak:10,hp:42,cost:52,pop:4,train:44,step:2,dmg:5,cd:10,range:4},
    drake:{air:true,splash:1,hp:78,cost:84,pop:6,train:62,step:3,dmg:14,cd:21,range:4},
    whale:{air:true,tier:2,structures:true,hp:132,cost:104,pop:7,train:84,step:4,dmg:39,cd:20,range:7}
  };
  function producer(kind) {
    const spec=types[kind];
    if (!spec?.train) return;
    return spec.air?'port':kind==='worker'||spec.hero?'base':'barracks';
  }
  function canHit(u,v) {
    const w=types[u.kind], target=types[v.kind];
    if (!w?.dmg || !target) return false;
    if (target.air) return !!w.antiAir;
    if (w.structures) return target.r!=null;
    return !(w.r!=null && target.r!=null);
  }
  const construction={maxBuilders:3,assistRate:.5,repairHp:8,repairGold:1,repairTime:HZ};
  const recall={mana:35,cd:90*HZ,channel:3*HZ,radius:4,allies:4,minRange:12};
  function rulesFor(size=DEFAULT_SIZE,version=9) {
    if (typeof size!=='string'||!Object.hasOwn(sizes,size)) throw Error('Invalid size: use small, medium or large');
    if (version===true||version===2||version===3)
      return {types:classicTypes,size,...classicSizes[size],hz:HZ,harvest:14,load:5};
    const economy={size,...sizes[size],hz:HZ,harvest:22,load:5,initialGold:72};
    if (version<9&&size==='small') economy.limit=version<7?2400:3000;
    if (version<9&&size==='medium') economy.limit=3600;
    if (version===4) return {...economy,types:v4Types};
    if (version===5) return {...economy,types:v5Types,levels,spells:legacySpells,upgrade};
    const open={...economy,types:version<8?v7Types:version===8?v8Types:types,levels,spells,upgrade,openField:true,construction,maxWaypoints:12};
    return version===6?open:{...open,vision:Sight.rules,recall};
  }
  const rules=rulesFor();
  const inside=(s,x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&
    x>=0&&x<s.terrain[0].length&&y>=0&&y<s.terrain.length;
  const dist=(a,b)=>Math.max(Math.abs(a.x-b.x), Math.abs(a.y-b.y));
  const radius=o=>types[o.kind]?.r||0;
  const mirror=(x,y,side,W=rules.width,H=rules.height)=>side?{x:W-1-x,y:H-1-y}:{x,y};
  const same=(a,b)=>a.length===b.length && a.every((v,i)=>v===b[i]);
  const idle=()=>['hold'];

  function recruit(s,side,kind,x,y,order=idle()) {
    const spec=(s.openField?types:s.effects?v5Types:v4Types)[kind];
    const u={id:s.nextId++,side,kind,x,y,hp:spec.hp,order,cd:0,work:0,cargo:0,
      fromX:x,fromY:y,walk:0,span:1};
    if (spec.hero) {
      const team=s.teams[side], record=team.heroes[kind]||{level:1,xp:0};
      team.heroes={...team.heroes,[kind]:record};
      const maxHp=spec.hp+(record.level-1)*spec.growth;
      Object.assign(u,record,{maxHp,hp:maxHp,skillCd:0,ultCd:0,levelTick:-100});
      if (s.openField) {
        const maxMana=spec.mana+(record.level-1)*spec.manaGrowth;
        Object.assign(u,{mana:maxMana,maxMana,manaClock:0});
      }
    }
    s.units.push(u);
  }

  function structure(s,side,kind,x,y,table=types) {
    const spec=(s.openField?table:v5Types)[kind];
    const b={id:s.nextId++,kind,side,x,y,hp:kind==='base'?HP:Math.ceil(spec.hp/4),
      left:spec.build||0,cd:0,training:null,rally:null,produced:0};
    if (s.effects && kind==='base') Object.assign(b,{tier:1,upgrade:0});
    if (s.openField) b.builders=0;
    s.buildings.push(b);
    return b;
  }

  // A half turn exchanges the two spawns, including the resources and obstacles.
  function start(seed,attempt,rules) {
    const {size,width:W,height:H}=rules, classic=rules.types===classicTypes;
    if (!Number.isInteger(seed)||seed<0||seed>0xffffffff) throw Error('Invalid seed');
    const rng=new Random(seed), sides=[0,1], small=size==='small', large=size==='large';
    const bx=classic?(small?5:large?11:8):Math.round(W*.105);
    const by=classic&&small?rng.range(6,10):rng.range(Math.round(H*.28),Math.round(H*.4));
    const teams=sides.map(()=>({hp:HP,gold:classic?68:rules.initialGold,kills:0,mined:0}));
    const s={seed,size,tick:0,nextId:1,teams,terrain:[],mines:[],buildings:[],units:[],result:null};
    if (!classic) s.creeps=[];
    if (rules.openField) s.openField=true;
    if (rules.spells) {
      s.effects=[];
      for(const t of teams) Object.assign(t,{tier:1,heroes:{}});
    }
    for (const side of sides) {
      const home=mirror(bx,by,side,W,H);
      structure(s,side,'base',home.x,home.y);
      if (!classic) continue;
      for (const [dx,dy] of [[-2,-1],[-2,0],[-2,1],[2,1],[2,-1]]) {
        const {x,y}=mirror(bx+dx,by+dy,side,W,H);
        const kind=dx===2&&dy===-1?'rider':'worker';
        recruit(s,side,kind,x,y);
      }
    }
    // Preserve the original terrain and random draw order for version 2 replays.
    const nodes=classic?[[bx-3,by-4,185],[bx-2,by+5,165]]:[[bx-3,by-4,small?625:large?875:750]];
    if (rules.openField) {
      // Sample ore fields independently of the decorative terrain. Keep one
      // expansion safe and place the rest in mirrored, well-spaced pairs.
      for (let n=0;n<attempt;n++) rng.next();
      const count=small?5:large?12:8;
      for(let i=1;i<count;i++) {
        let chosen,best=-1;
        for(let j=0;j<36;j++) {
          const x=rng.range(3,Math.floor(W*(i===1 ? .29 : .5))-3),y=rng.range(3,H-4);
          const home=dist({x,y},{x:bx,y:by});
          if (home<9 || (i===1 && home>Math.ceil(H*.5))) continue;
          const spacing=Math.min(home,...nodes.map(([a,b])=>dist({x,y},{x:a,y:b})));
          const score=Math.min(spacing,Math.round(H*.27))+rng.next()/4294967296;
          if (spacing>=6&&score>best) { chosen=[x,y]; best=score; }
        }
        if (!chosen) return null;
        const rich=i%3===0 || (i>2&&chosen[0]>=W*.39);
        nodes.push([...chosen,i===1?420:rich?760:530]);
      }
    } else if (!classic) {
      // First expansion on the safe wing. Richer seams are guarded in pairs
      // across the rotation axis. Keep a clear approach on either bank.
      const fields=small?
        [[.19,.71],[.30,.18],[.39,.78],[.44,.41]]:
        [[.18,.68],[.26,.16],[.33,.78],[.36,.46],[.42,.15],[.45,.65],[.46,.88]];
      if (large) fields.push([.08,.84],[.27,.53],[.33,.28],[.44,.39]);
      for(const [i,[x,y]] of fields.entries())
        nodes.push([Math.round(W*x)+rng.range(-1,1),Math.round(H*y)+rng.range(-1,1),
          x>=.39?760:i===0?420:530]);
    } else if (small) {
      nodes.push([rng.range(10,14),rng.range(17,20),365],
        [rng.range(15,19),rng.range(3,6),355],[rng.range(20,22),rng.range(10,11),480]);
    } else {
      const outposts=large?
        [[20,9],[22,33],[10,49],[34,53],[36,20],[46,8],[49,40],[57,53],[58,26],[37,34]]:
        [[16,6],[17,24],[8,33],[28,32],[30,10],[36,21]];
      for (const [x,y] of outposts)
        nodes.push([x+rng.range(-2,2),y+rng.range(-2,2),x>W*.38?585:405]);
    }
    for (const [x,y,gold] of nodes) for (const side of sides)
      s.mines.push({id:s.nextId++,...mirror(x,y,side,W,H),gold});
    if (!classic) {
      for (const [index,m] of s.mines.entries()) {
        if(index<4) continue;
        const hand=index%2, sign=hand?-1:1;
        const kind=m.gold>=700?'bear':'wolf';
        for (const offset of (kind==='wolf'&&index>=6?[-1,1]:[0])) {
          const x=m.x-sign,y=m.y+offset*sign;
          const id=s.nextId++;
          s.creeps.push({id,kind,x,y,home:{x,y},hand,side:2,hp:types[kind].hp,
            order:idle(),cd:0,fromX:x,fromY:y,walk:0,span:1});
        }
      }
      population(s,rules);
    }
    const map=Array.from({length:H},()=>Array(W).fill('.'));
    function put(x,y,c) {
      if (x<0||y<0||x>=W||y>=H) return;
      if (x>0&&y>0&&x<W-1&&y<H-1 &&
          (s.mines.some(m=>dist(m,{x,y})<3) || s.buildings.some(b=>dist(b,{x,y})<6))) return;
      map[y][x]=map[H-1-y][W-1-x]=c;
    }
    if (!rules.openField) {
      for (let x=0;x<W;x++) put(x,0,'T');
      for (let y=0;y<H;y++) put(0,y,'T');
    }
    for (let n=0;n<attempt;n++) rng.next();
    function patch(cx,cy,r,c) {
      for (let y=-r;y<=r;y++) for (let x=-r;x<=r;x++)
        if (x*x+y*y*1.55<=r*r+rng.range(-1,1)) put(cx+x,cy+y,c);
    }
    if (rules.openField) {
      // Every terrain cell, including the map perimeter, is walkable. Shallows,
      // brush and scree are landmarks, never walls or prescribed crossings.
      for(let i=0;i<(large?12:small?4:7);i++) {
        const x=rng.int(W/2), y=rng.int(H), r=rng.range(2,large?6:small?3:5);
        patch(x,y,r,'~');
        patch(x+r,y+rng.range(-2,2),Math.max(2,r-1),'~');
      }
      for (let i=0;i<(large?95:small?22:52);i++) {
        const x=rng.int(W/2),y=rng.int(H);
        if (map[y][x]!=='~') patch(x,y,rng.range(1,small?2:3),i%4?'T':'#');
      }
    } else if (!classic) {
      if (large) {
        const phase=rng.int(16);
        for(let y=1;y<H/2-4;y++) {
          if ((y>=11&&y<=18)||(y>=26&&y<=29)) continue;
          const x=Math.round(W/2+6*Math.sin((y+phase)/7));
          for(let dx=-rng.range(1,3);dx<=2;dx++) put(x+dx,y,'~');
        }
        for(const [x,y] of [[25,39],[42,62],[49,27],[61,12],[56,50]])
          patch(x+rng.range(-3,3),y+rng.range(-2,2),rng.range(4,7),'~');
      } else if (!small) {
        const x=rng.range(29,34),y=rng.range(17,22);
        patch(x,y,7,'~');
        patch(x+6,y+4,6,'~');
        patch(52,rng.range(6,9),4,'~');
        patch(53,22,3,'#');
      } else {
        patch(18,rng.range(16,18),4,'~');
        patch(30,rng.range(6,9),3,'~');
      }
      if (attempt<6) for(let i=0;i<(large?89:small?29:54);i++) {
        const x=rng.range(1,W/2-1),y=rng.range(1,H-2);
        if (map[y][x]!=='~') patch(x,y,rng.range(1,small?2:3),i%4?'T':'#');
      }
    } else if (small) {
      for (let i=0;i<(attempt<4?14:0);i++) {
        const water=i<2, cx=water?15+i*7:rng.range(1,23);
        const cy=water?(i===0?rng.range(9,12):rng.range(3,6)):rng.range(1,22);
        patch(cx,cy,water?3:rng.range(1,2),water?'~':i%3?'T':'#');
      }
    } else {
      if (large) {
        // A broken river leaves open crossings and a wide central floodplain.
        const phase=rng.int(10);
        for (let y=1;y<29;y++) {
          if (y>=9&&y<=15) continue;
          const x=Math.round(W/2+5*Math.sin((y+phase)/5));
          for (let dx=-rng.range(1,3);dx<=2;dx++) put(x+dx,y,'~');
        }
        for (const [x,y] of [[25,45],[29,15],[53,32],[45,54],[11,37]])
          patch(x+rng.range(-3,3),y+rng.range(-2,2),rng.range(3,5),'~');
      } else {
        // Two curving lakes and a rocky island leave several broad routes.
        const x=rng.range(20,25),y=rng.range(14,18);
        patch(x,y,5,'~');
        patch(x+4,y+3,4,'~');
        patch(37,rng.range(5,9),4,'~');
        patch(38,15,2,'#');
      }
      if (attempt<4) for (let i=0;i<(large?57:25);i++) {
        const x=rng.range(1,W/2-1), y=rng.range(1,H-2);
        if (map[y][x]==='~') continue;
        patch(x,y,rng.range(1,large?3:2),i%4?'T':'#');
      }
    }
    s.terrain=map.map(row=>row.join(''));
    return s;
  }

  // A reverse flood per destination is shared by every unit heading there.
  // Only foundations, resource nodes and terrain block the persistent map.
  class Navigation {
    constructor(s,rules) {
      this.s=s;
      this.rules=rules;
      const {width:W,height:H}=rules;
      this.W=W;
      this.H=H;
      this.cell=o=>o.x+o.y*W;
      this.offsets=[1,-W,W,-1,W+1,1-W,W-1,-W-1];
      this.blocked=new Uint8Array(W*H);
      this.previous=new Uint8Array(W*H);
      this.occupied=new Int32Array(W*H);
      if (rules.types.port) this.air=new Int32Array(W*H);
      this.detour=this.frontier();
      this.fields=new Map();
      this.spare=[];
      this.jammed=new Map();
      this.refresh();
    }
    invalidate() {
      // A new foundation invalidates distances, not the queue storage.
      // The pool is private to a match and bounded by the destination cap.
      for(const f of this.fields.values())this.spare.push(f);
      this.fields.clear();
    }
    refresh() {
      const {blocked,s,W,H,cell}=this;
      this.invalidate();
      if (s.openField) blocked.fill(0);
      else for (let y=0;y<H;y++) for (let x=0;x<W;x++) blocked[x+y*W]=+(s.terrain[y][x]!=='.');
      for (const m of s.mines) blocked[cell(m)]=1;
      for (const b of s.buildings) {
        const r=radius(b);
        for (let dy=-r;dy<=r;dy++) for (let dx=-r;dx<=r;dx++) blocked[cell(b)+dy*W+dx]=1;
      }
      // Most of the map is free. Share the eight offsets and only rebuild
      // lists next to a changed tile (including diagonal corner blockers).
      const first=!this.links;
      if (first) this.links=new Array(W*H).fill(this.offsets);
      for (let i=0;i<blocked.length;i++) {
        if (first) {
          if (!blocked[i]&&i>=W&&i<blocked.length-W&&i%W!==0&&i%W!==W-1) continue;
        } else if (this.previous[i]===blocked[i]) continue;
        const x=i%W;
        for (let row=i-W;row<=i+W;row+=W) {
          if (row<0||row>=blocked.length) continue;
          for (let n=row-(x>0);n<=row+(x<W-1);n++) this.links[n]=this.adjacent(n);
        }
      }
      this.previous.set(blocked);
    }
    adjacent(i) {
      const {W,blocked,offsets}=this;
      if (blocked[i]) return [];
      const x=i%W,adj=[];
      for (const j of offsets) {
        if (blocked[i+j]!==0 || Math.abs((i+j)%W-x)>1) continue;
        if (Math.abs(j)!==1 && Math.abs(j)!==W) {
          const dy=j>0?W:-W;
          if (blocked[i+dy] || blocked[i+j-dy]) continue;
        }
        adj.push(j);
      }
      return adj.length===8?offsets:adj;
    }
    frontier() {
      const length=this.W*this.H;
      return {d:new Int16Array(length),q:new Int16Array(length),head:0,n:0};
    }
    field(x,y,r,until=-1,avoid=null) {
      const {W,H}=this;
      const key=x+W*(y+H*r);
      let f=!avoid && this.fields.get(key);
      if (!f) {
        if (avoid) f=this.detour;
        else {
          if (this.fields.size>=96) this.invalidate();
          f=this.spare.pop()||this.frontier();
          this.fields.set(key,f);
        }
        f.d.fill(30000);
        f.head=f.n=0;
        for (let b=Math.max(0,y-r);b<=Math.min(H-1,y+r);b++)
          for (let a=Math.max(0,x-r);a<=Math.min(W-1,x+r);a++) {
            const i=a+W*b;
            if (!this.blocked[i]&&!avoid?.[i]) { f.q[f.n++]=i; f.d[i]=0; }
          }
      }
      // Once the origin is reached, all its closer neighbours already have
      // distances. A more distant unit can resume the same flood later.
      const {q,d}=f;
      let {head,n}=f;
      while(head<n&&(until<0||d[until]===30000)){
        const i=q[head++], offsets=this.links[i],value=d[i]+1;
        for(let j=0;j<offsets.length;j++){
          const k=i+offsets[j];
          if(d[k]!==30000||avoid&&avoid[k])continue;
          d[k]=value;
          q[n++]=k;
        }
      }
      f.head=head;f.n=n;
      return d;
    }
  }

  function world(seed,rules) {
    for (let attempt=0;attempt<16;attempt++) {
      const state=start(seed,attempt,rules);
      if (!state) continue;
      const nav=new Navigation(state,rules);
      const {W,cell}=nav;
      const base=state.buildings[0], d=nav.field(base.x,base.y,2);
      if (state.units.some(u=>d[cell(u)]===30000) ||
          state.creeps?.some(u=>d[cell(u)]===30000) ||
          state.mines.some(m=>[1,-1,W,-W].every(j=>d[cell(m)+j]===30000))) continue;
      if (state.openField) {
        if (d.some((n,i)=>n===30000&&!nav.blocked[i])) continue;
        if (rules.vision) {
          Sight.init(state);
          state.portals=[];
          for (const team of state.teams) team.recallAt=0;
        }
        return {state,nav};
      }
      // Close isolated grass pockets so every visible clearing is usable.
      state.terrain=state.terrain.map((row,y)=>Array.from(row,(c,x)=>{
        const i=y*W+x;
        return !nav.blocked[i]&&d[i]===30000?'T':c;
      }).join(''));
      nav.refresh();
      return {state,nav};
    }
    throw Error('No connected terrain');
  }

  function vacant(s,kind,x,y) {
    const r=types[kind].r, p={x,y};
    if (!inside(s,x-r,y-r)||!inside(s,x+r,y+r)) return false;
    if (s.beacons?.some(f=>dist(f,p)<=r)) return false;
    if (!s.openField) for (let j=y-r;j<=y+r;j++) for (let i=x-r;i<=x+r;i++)
      if (s.terrain[j][i]!=='.') return false;
    return !s.creeps?.some(c=>dist(c,p)<=r) && !s.mines.some(m=>dist(m,p)<=r) && !s.units.some(u=>!types[u.kind].air&&dist(u,p)<=r)
      && !s.buildings.some(b=>dist(b,p)<=r+radius(b));
  }

  // Pick a passable rally point, resolving ties consistently on either side.
  function nearby(s,x,y) {
    const dir=s.side?-1:1;
    for (let r=0;r<=6;r++) for (let dx=-r;dx<=r;dx++) for (let dy=-r;dy<=r;dy++) {
      if (Math.max(Math.abs(dx),Math.abs(dy))!==r) continue;
      const q={x:x+dir*dx,y:y+dir*dy};
      const tile=s.terrain[q.y]?.[q.x];
      if ((tile==='.' || s.openField&&tile) && !s.mines.some(m=>!dist(m,q)) &&
          !s.buildings.some(b=>dist(b,q)<=types[b.kind].r)) return q;
    }
    return null;
  }

  function population(s,rules) {
    const {types}=rules;
    for(const t of s.teams) {
      t.pop=t.cap=t.buildings=0;
      t.bounty??=0;
    }
    for(const b of s.buildings) {
      const t=s.teams[b.side];
      t.buildings++;
      if (!b.left) t.cap=Math.min(rules.maxUnits,t.cap+(types[b.kind].supply||0));
      if (b.training) t.pop+=types[b.training.kind].pop;
    }
    for (const u of s.units) s.teams[u.side].pop+=types[u.kind].pop;
  }

  function issue(s,nav,side,orders) {
    const {W,cell}=nav;
    const {maxUnits,maxBuildings,types}=nav.rules;
    const team=s.teams[side], accepted=[], changed=new Set(), casters=new Set();
    if (!Array.isArray(orders)||!orders.length) return accepted;
    // Validate commands against the information available to the commander.
    // Never let an invalid destination or a guessed ID probe the fog.
    const known=s.beacons?Sight.view(s,side):s;
    const blocked=(x,y)=>s.beacons?
      known.mines.some(m=>m.x===x&&m.y===y)||known.buildings.some(b=>dist(b,{x,y})<=radius(b)):
      nav.blocked[x+y*W];
    const mine=s.units.filter(u=>u.side===side), own=s.buildings.filter(b=>b.side===side);
    let count=team.pop??(mine.length+own.filter(b=>b.training).length);
    let sites=own.length+mine.filter(u=>u.order[0]==='place').length;
    for (const cmd of orders.slice(0,64)) {
      if (!Array.isArray(cmd)) continue;
      const [op,id,a,x,y]=cmd;
      if (op==='upgrade' && s.effects) {
        const b=own.find(b=>b.id===id && b.kind==='base');
        if (!b || b.training || b.upgrade || b.tier!==1 || team.gold<upgrade.cost) continue;
        team.gold-=upgrade.cost;
        b.upgrade=upgrade.time;
        accepted.push([op,id]);
        continue;
      }
      if (op==='train' || op==='rally') {
        const b=own.find(b=>b.id===id);
        if (!b || b.left || !['base','barracks','port'].includes(b.kind)) continue;
        if (op==='rally') {
          if (!inside(s,a,x)||b.kind!=='port'&&blocked(a,x)) continue;
          b.rally={x:a,y:x};
          accepted.push([op,id,a,x]);
        } else {
          const spec=typeof a==='string'&&types[a];
          if (!spec?.train || b.kind!==producer(a) || spec.tier>team.tier || b.training || b.upgrade ||
              count+(spec.pop||1)>(team.cap??maxUnits) || team.gold<spec.cost) continue;
          if (spec.hero && (mine.some(u=>u.kind===a) ||
              (!team.heroes[a] && Object.keys(team.heroes).length>=team.tier))) continue;
          b.training={kind:a,left:spec.train};
          team.gold-=spec.cost;
          count+=spec.pop||1;
          accepted.push([op,id,a]);
        }
        continue;
      }
      const u=mine.find(u=>u.id===id);
      if (u?.channelUntil) continue;
      if (op==='recall'&&s.portals&&u?.level&&!casters.has(id)&&!changed.has(id)) {
        const base=own.find(b=>b.kind==='base'&&b.tier===2);
        if (!base||team.recallAt>s.tick||u.mana<recall.mana||dist(u,base)<recall.minRange) continue;
        team.recallAt=s.tick+recall.cd;
        u.mana-=recall.mana;
        u.channelUntil=s.tick+recall.channel;
        u.order=idle();
        delete u.pathIndex;delete u.pathStep;delete u.origin;
        // Preserve both ends of the channel for observers and deterministic seeks.
        s.portals=s.portals.concat({id,side,tick:s.tick+1,end:u.channelUntil,
          x:u.x,y:u.y,toX:base.x,toY:base.y});
        accepted.push([op,id]);
        continue;
      }
      // A cast is independent of a movement order. A hero can cast once
      // per decision. Both teams resolve their spells together next tick.
      if (u && op==='cast' && s.effects && !casters.has(id)) {
        const skill=typeof a==='string'&&Object.hasOwn(spells,a)&&spells[a];
        if (!skill || skill.hero!==u.kind || u.level<skill.level || !inside(s,x,y) ||
            dist(u,{x,y})>skill.range) continue;
        const cd=skill.level===1?'skillCd':'ultCd';
        if (u[cd] || (s.openField && u.mana<skill.mana)) continue;
        if (s.openField) u.mana-=skill.mana;
        u[cd]=skill.cd;
        s.effects=s.effects.concat({skill:a,id,side,x,y,fromX:u.x,fromY:u.y,tick:s.tick+1});
        casters.add(id);
        accepted.push([op,id,a,x,y]);
        continue;
      }
      if (!u || changed.has(id)) continue;
      const air=types[u.kind].air;
      let order;
      if (op==='hold') order=idle();
      if (s.openField && (op==='route'||op==='patrol') && cmd.length>=4 &&
          cmd.length%2===0 && cmd.length<=2+2*nav.rules.maxWaypoints) {
        let valid=true;
        for(let i=2;i<cmd.length;i+=2)
          if (!inside(s,cmd[i],cmd[i+1])||!air&&blocked(cmd[i],cmd[i+1])) valid=false;
        if (valid) order=[op,...cmd.slice(2)];
      }
      if ((op==='move'||op==='march') && inside(s,a,x) && (air||!blocked(a,x)||
          (op==='march'&&known.buildings.some(b=>b.x===a&&b.y===x)))) order=[op,a,x];
      if (op==='attack') {
        const target=known.creeps?.find(c=>c.id===a)||known.units.find(o=>o.id===a)||
          known.buildings.find(o=>o.id===a&&!o.remembered);
        if (target&&target.side!==side&&canHit(u,target)) order=[op,a];
      }
      if (u.kind==='worker') {
        if (s.openField && op==='repair' &&
            own.some(b=>b.id===a&&!b.left&&b.hp<types[b.kind].hp)) order=['repair',a];
        if (op==='mine' && known.mines.some(m=>m.id===a&&(m.gold||u.cargo))) order=[op,a];
        if (op==='assist' && own.some(b=>b.id===a&&b.left)) order=['build',a];
        if (op==='build' && typeof a==='string' && types[a]?.build && inside(s,x,y) &&
            sites<maxBuildings && team.gold>=types[a].cost && vacant(known,a,x,y) &&
            (s.beacons||nav.field(x,y,types[a].r+1,cell(u))[cell(u)]<30000)) order=['place',a,x,y];
      }
      if (!order || same(u.order,order)) continue;
      if (u.order[0]==='place') { team.gold+=types[u.order[1]].cost; sites--; }
      if (order[0]==='place') { team.gold-=types[a].cost; sites++; }
      changed.add(id);
      if (s.openField) {
        if (op==='route'||op==='patrol') {
          u.pathIndex=0; u.pathStep=1; u.origin={x:u.x,y:u.y};
        } else if (u.pathIndex!==undefined) {
          delete u.pathIndex; delete u.pathStep; delete u.origin;
        }
      }
      u.order=order;
      u.work=0;
      accepted.push([op,id,...order.slice(1)]);
    }
    return accepted;
  }

  // One team cooldown. A slain caster or a demolished keep breaks the spell.
  // Resolve after deaths, construction and production so landing spots respect
  // all occupancy. The caster gets first choice, then the closest four allies.
  function portals(s,nav) {
    if (!s.portals.length) return;
    // Both armies land against the same occupancy snapshot. In a base race
    // one hero can be standing on the other team's first landing tile.
    const active=[],arrivals=[];
    for (const e of s.portals) {
      if (e.outcome) {
        if (s.tick-e.end<10) active.push(e);
        continue;
      }
      const hero=s.units.find(u=>u.id===e.id);
      const keep=s.buildings.find(b=>b.kind==='base'&&b.side===e.side);
      if (hero&&keep&&s.tick<e.end) { active.push(e); continue; }
      if (hero) delete hero.channelUntil;
      const landed=[];
      if (hero&&keep) {
        const dir=e.side?-1:1;
        const party=s.units.filter(u=>u.side===e.side&&u.kind!=='worker'&&!types[u.kind].air&&dist(u,hero)<=recall.radius)
          .sort((a,b)=>dist(a,hero)-dist(b,hero)).slice(0,1+recall.allies);
        for (let r=2;r<=5 && landed.length<party.length;r++) {
          for(let dx=r;dx>=-r&&landed.length<party.length;dx--) for(let i=0;i<=2*r;i++) {
            const dy=(i%2?1:-1)*Math.ceil(i/2);
            if (Math.max(Math.abs(dx),Math.abs(dy))!==r) continue;
            const x=keep.x+dx*dir,y=keep.y+dy*dir;
            if (!inside(s,x,y)||nav.blocked[x+nav.W*y]||
                s.units.some(u=>u.x===x&&u.y===y&&!types[u.kind].air)||s.creeps.some(u=>u.x===x&&u.y===y)) continue;
            const u=party[landed.length];
            landed.push(u.id);
            arrivals.push({u,x,y});
            if (landed.length===party.length) break;
          }
        }
      }
      active.push({...e,end:s.tick,outcome:landed.length?'arrived':'broken',landed});
    }
    for(const {u,x,y} of arrivals) {
      u.x=u.fromX=x; u.y=u.fromY=y; u.walk=0; u.order=idle();
      delete u.pathIndex; delete u.pathStep; delete u.origin;
      nav.jammed.delete(u.id);
    }
    s.portals=active;
  }

  function step(s,nav,hits) {
    const {W,cell,occupied}=nav;
    const {rules}=nav,{types}=rules;
    const wild=s.creeps||[];
    const all=[...s.units,...s.buildings,...wild];
    const claims=new Map(), wildDamage=new Map();
    // IDs are positive, monotonic match-local integers. Index this tick's
    // actors directly so expired targets cannot leak into the next tick.
    const entities=new Array(s.nextId),damage=[],moves=new Map(),sites=[];
    const sight=[],heroes=[];
    for(const o of all) {
      entities[o.id]=o;
      if(s.effects&&types[o.kind].hero)heroes.push(o);
    }
    const inspired=(u,kind)=>heroes.some(h=>h.kind===kind&&h.side===u.side&&dist(h,u)<=types[kind].aura);
    function hit(u,v,power) {
      if (s.beacons) {
        const until=s.tick+1+rules.vision.recovery.delay;
        if (u.order&&u.side<2) u.restAfter=until;
        if (v.order&&v.side<2) v.restAfter=until;
      }
      if (v.side!==2 && !v.left && v.order && inspired(v,'sage'))
        power=Math.max(1,Math.round(power*.8));
      damage[v.id]=(damage[v.id]||0)+power;
      if (u.side===2) wildDamage.set(v.id,(wildDamage.get(v.id)||0)+power);
      if (v.side===2) {
        if (!claims.has(v.id)) claims.set(v.id,[0,0]);
        claims.get(v.id)[u.side]+=power;
      }
    }
    if (s.effects) {
      for (const u of s.units) {
        if (u.mana<u.maxMana) {
          // Accumulate tenths as integers so regen is frame-rate independent.
          u.manaClock+=types[u.kind].regen;
          if (u.manaClock>=HZ) {
            u.mana++; u.manaClock=u.mana===u.maxMana?0:u.manaClock-HZ;
          }
        }
        if (u.skillCd) u.skillCd--;
        if (u.ultCd) u.ultCd--;
        if (u.shield && u.shieldUntil<=s.tick) u.shield=0;
      }
      if (s.effects.length) s.effects=s.effects.filter(e=>s.tick+1-e.tick<12);
      for (const e of s.effects) {
        if (e.tick!==s.tick+1) continue;
        const u=entities[e.id], spec=spells[e.skill];
        const power=spec.power+spec.growth*(u.level-spec.level);
        for (const v of all) {
          if (v.left!==undefined || dist(v,e)>spec.radius) continue;
          if (u.kind==='vanguard') {
            if (v.side!==u.side&&(e.skill==='storm'||!types[v.kind].air)) hit(u,v,power);
          } else if (v.side===u.side) {
            if (e.skill==='mend') v.hp=Math.min(v.maxHp||types[v.kind].hp,v.hp+power);
            else {
              v.shield=Math.max(v.shield||0,power);
              v.shieldUntil=s.tick+spec.duration;
            }
          }
        }
      }
    }
    const upper=nav.air;
    occupied.fill(0);
    upper?.fill(0);
    for (const u of s.units) (types[u.kind].air?upper:occupied)[cell(u)]=u.id;
    for (const u of wild) occupied[cell(u)]=u.id;
    function propose(u,dest) {
      const other=moves.get(dest);
      if (other===undefined) moves.set(dest,u);
      else if (other && other.side!==u.side) moves.set(dest,null);
    }
    // Aircraft fly directly over obstacles. A contested sky tile stops both
    // sides. A blocked squad can slide sideways but never wrap a map edge.
    function fly(u,target,r) {
      const distance=dist(u,target);
      if (distance<=r) return;
      let best=Infinity,dest;
      const dir=u.side?-1:1, origin=cell(u);
      for (const j of nav.offsets) {
        const i=origin+j;
        if (upper[i]!==0) continue;
        const x=i%W,y=Math.floor(i/W);
        if (Math.abs(x-u.x)>1) continue;
        const dx=target.x-x,dy=target.y-y;
        const left=Math.max(Math.abs(dx),Math.abs(dy));
        if (left>distance || (left===distance && distance===1)) continue;
        const turn=(x-u.x!==u.x-u.fromX||y-u.y!==u.y-u.fromY)?1:0;
        const score=left*100000+(dx*dx+dy*dy)*4+turn+j*dir*.001;
        if (score<best) { best=score; dest=i; }
      }
      if (dest!==undefined) propose(u,dest+upper.length);
    }
    function go(u,target,r) {
      if (u.walk) return;
      if (types[u.kind].air) return fly(u,target,r);
      const p=cell(u);
      let d=nav.field(target.x,target.y,r,p);
      if (!d[p]||d[p]===30000) return;
      // Keep using traffic-aware routing for several steps to clear a queue.
      if (nav.jammed.get(u.id)>s.tick) {
        occupied[p]=0;
        const detour=nav.field(target.x,target.y,r,p,occupied);
        occupied[p]=u.id;
        if (detour[p]!==30000) d=detour;
      }
      let best=Infinity, dest;
      for (const j of nav.links[p]) {
        const i=p+j;
        if (d[i]>=d[p] || occupied[i]) continue;
        const dx=target.x-i%W, dy=target.y-Math.floor(i/W);
        // Prefer a straight approach. Reverse tie breaks with the spawn orientation.
        const cost=d[i]*4000+dx*dx+dy*dy+(j*((u.hand??u.side)?-1:1))*.001;
        if (cost<best) { best=cost; dest=i; }
      }
      if (dest===undefined) {
        nav.jammed.set(u.id,s.tick+24);
        return;
      }
      propose(u,dest);
    }

    function fight(u,op,target) {
      const spec=types[u.kind];
      const auto=op!=='attack'||!target;
      let distance=Infinity;
      if (auto) {
        let best=Infinity;
        for (const v of all) {
          if (v.side===u.side || spec.air&&v.side===2) continue;
          const d=dist(u,v)-radius(v);
          if (d>(op==='march'?Math.max(5,spec.range):spec.range) || !canHit(u,v)) continue;
          if (s.beacons&&!Sight.sees(sight[u.side]??=Sight.eyes(s,u.side),v)) continue;
          const score=d+(types[v.kind].air&&spec.flak?-4:v.side===2?3:v.kind==='worker'?1:v.left!==undefined?2:0);
          if (score<best || (s.beacons&&score===best&&v.side===2&&target.side===2&&
              (cell(v)-cell(target))*(u.side?-1:1)<0)) { best=score; target=v; distance=d; }
        }
      } else distance=dist(u,target)-radius(target);
      if (!target) return false;
      if (distance>spec.range) {
        go(u,target,spec.range+radius(target));
      } else if (!u.cd) {
        const bonus=types[target.kind].air?(spec.flak||0):
          u.kind==='giant'&&target.left!==undefined?(spec.siege||10):spec.bonus?.[target.kind]||0;
        const aura=u.order && u.kind!=='worker' && inspired(u,'vanguard')?2:0;
        const growth=u.level?(u.level-1)*2:0;
        const raw=spec.dmg+bonus+growth+aura;
        function strike(v,power) {
          const victim=types[v.kind];
          const brush=s.beacons&&!victim.air&&v.left===undefined&&s.terrain[v.y][v.x]==='T';
          const armor=spec.range>1?(victim.armor||0)+(brush?rules.vision.brushArmor:0):0;
          hit(u,v,Math.max(1,power-armor));
        }
        strike(target,raw);
        // The fire burst singes adjacent enemy ground troops, never allies,
        // airborne units, wildlife or an additional structure.
        if (spec.splash) for (const v of s.units) {
          if (v!==target && v.side!==u.side && !types[v.kind].air && dist(v,target)<=spec.splash)
            strike(v,Math.floor(raw/2));
        }
        u.cd=spec.cd;
        if (hits) hits.push([u.id,target.id]);
      }
      return true;
    }

    function harvest(u,id) {
      if (u.cargo) {
        let drop, best=30000;
        for (const b of s.buildings) if (b.side===u.side&&!b.left&&(b.kind==='base'||b.kind==='camp')) {
          const d=nav.field(b.x,b.y,2,cell(u))[cell(u)];
          if (d<best) { best=d; drop=b; }
        }
        if (!drop) return;
        if (best>0) return go(u,drop,2);
        s.teams[u.side].gold+=u.cargo;
        s.teams[u.side].mined+=u.cargo;
        u.cargo=0;
      }
      const m=s.mines.find(m=>m.id===id);
      if (!m?.gold) {
        if (s.beacons&&m&&dist(u,m)>1) return go(u,m,1);
        u.order=idle(); return;
      }
      if (dist(u,m)>1) return go(u,m,1);
      if (++u.work>=rules.harvest) {
        u.cargo=Math.min(m.gold,rules.load);
        m.gold-=u.cargo;
        u.work=0;
      }
    }

    for (const b of s.buildings) {
      if (s.openField) b.builders=0;
      if (b.left) continue;
      if (b.cd) b.cd--;
      if (types[b.kind].dmg) fight(b,'hold');
    }
    for (const u of s.units) {
      if (u.cd) u.cd--;
      if (u.walk && --u.walk) continue;
      if (u.channelUntil) continue;
      const [op,a,x,y]=u.order, t=entities[a];
      if (op==='mine') { harvest(u,a); continue; }
      if (op==='place') {
        const r=types[a].r;
        if (dist(u,{x,y})>r+1 && ++u.work<400) go(u,{x,y},r+1);
        else sites.push({u,x,y,kind:a});
        continue;
      }
      if (op==='repair') {
        const team=s.teams[u.side], c=rules.construction;
        if (!t||t.hp>=types[t.kind].hp) {u.order=idle();u.work=0;continue;}
        if (dist(u,t)>radius(t)+1) {go(u,t,radius(t)+1);continue;}
        if (team.gold>=c.repairGold && ++u.work>=c.repairTime) {
          team.gold-=c.repairGold;
          t.hp=Math.min(types[t.kind].hp,t.hp+c.repairHp);
          u.work=0;
          if (t.hp===types[t.kind].hp) u.order=idle();
        }
        continue;
      }
      if (op==='build') {
        if (!t?.left) { u.order=idle(); continue; }
        if (dist(u,t)>radius(t)+1) { go(u,t,radius(t)+1); continue; }
        if (s.openField) { t.builders++; continue; }
        const spec=types[t.kind];
        const progress=n=>Math.ceil(spec.hp*(1-.75*n/spec.build));
        t.hp+=progress(t.left-1)-progress(t.left);
        if (!--t.left) u.order=idle();
        continue;
      }
      if (op==='attack'&&!t) { u.order=idle(); continue; }
      if (op==='route'||op==='patrol') {
        if (op==='patrol'&&fight(u,'march')) continue;
        const i=1+2*u.pathIndex;
        const goal=i<0?u.origin:{x:u.order[i],y:u.order[i+1]};
        // A new foundation can cover a waypoint after the order was accepted.
        if (dist(u,goal)===0||!types[u.kind].air&&nav.blocked[cell(goal)]) {
          const last=i===u.order.length-2;
          if (last&&op==='route') {
            u.order=idle(); delete u.origin; delete u.pathIndex; delete u.pathStep;
            continue;
          }
          if (last) u.pathStep=-1;
          if (i<0) u.pathStep=1;
          u.pathIndex+=u.pathStep;
        } else go(u,goal,0);
        continue;
      }
      if (op!=='move' && fight(u,op,op==='attack'?t:null)) continue;
      if (op==='move'||op==='march') {
        const r=!types[u.kind].air&&nav.blocked[a+x*W]?2:0;
        if (dist(u,{x:a,y:x})<=r) u.order=idle();
        else go(u,{x:a,y:x},r);
      }
    }

    // Accumulate all on-site labour before updating a foundation. Sending an
    // entire workforce should never produce an instant tower.
    if (s.openField) for (const b of s.buildings) if (b.left&&b.builders) {
      const spec=types[b.kind], c=rules.construction;
      const rate=1+(Math.min(c.maxBuilders,b.builders)-1)*c.assistRate;
      const left=Math.max(0,b.left-rate);
      const health=n=>Math.ceil(spec.hp*(1-.75*n/spec.build));
      b.hp+=health(left)-health(b.left);
      b.left=left;
      if (!left) {
        b.builders=0;
        for (const u of s.units) if (u.order[0]==='build' && u.order[1]===b.id) u.order=idle();
      }
    }

    // Wildlife is tethered to its mine. Break pursuit outside the camp,
    // return home and heal. Rotated tie breaks give neither player priority.
    for (const c of wild) {
      if (c.cd) c.cd--;
      if (c.walk && --c.walk) continue;
      const spec=types[c.kind], home=c.home;
      let target=entities[c.order[1]];
      if (target && dist(target,home)>spec.leash) target=null;
      if (!target && c.order[0]!=='return' && dist(c,home)<spec.leash) {
        if (c.order[0]==='hold' && s.tick%3 && s.tick%HZ && !damage[c.id]) continue;
        let best=Infinity;
        for (const o of all) {
          if (o.side===2 || dist(o,home)>spec.leash || types[o.kind].air) continue;
          const d=dist(c,o)-radius(o);
          if (d>spec.alert && !damage[c.id]) continue;
          const score=(d+(o.left!==undefined?2:0))*W*nav.H+cell(o)*(c.hand?-1:1);
          if (score<best) {best=score;target=o;}
        }
      }
      if(target) {
        c.order=['attack',target.id];
        fight(c,'attack',target);
      } else if (dist(c,home)>0 && !(dist(c,home)===1 && (nav.blocked[cell(home)]||occupied[cell(home)]))) {
        c.order=['return'];
        go(c,home,nav.blocked[cell(home)]?1:0);
      } else {
        c.order=idle();
        if (!damage[c.id] && s.tick%HZ===0) c.hp=Math.min(spec.hp,c.hp+2);
      }
    }

    for (const o of all) {
      let loss=damage[o.id]||0;
      if (o.shield && loss) {
        const absorbed=Math.min(loss,o.shield);
        o.shield-=absorbed;
        loss-=absorbed;
      }
      o.hp-=loss;
      if (o.kind==='base') s.teams[o.side].hp=Math.max(0,o.hp);
      if (o.hp<=0 && o.left===undefined) {
        nav.jammed.delete(o.id);
        if (o.side===2) {
          // Pay once for a kill, splitting a tied final volley.
          const [a,b]=claims.get(o.id), bounty=types[o.kind].bounty;
          for(const [i,t] of s.teams.entries()) {
            const gold=a===b?bounty/2:i===(a>b?0:1)?bounty:0;
            t.gold+=gold;
            t.bounty+=gold;
          }
          continue;
        }
        if (!s.creeps || (damage[o.id]||0)>(wildDamage.get(o.id)||0))
          s.teams[1-o.side].kills++;
        if (o.order[0]==='place') s.teams[o.side].gold+=types[o.order[1]].cost;
      }
    }
    // Credit only nearby surviving heroes after simultaneous lethal damage.
    // Wildlife rewards use the same last-volley split as its gold bounty.
    for (const h of heroes) if (h.hp>0) {
      let earned=0;
      for (const v of all) {
        if (v.hp>0 || v.side===h.side || dist(h,v)>9 || v.left) continue;
        if(v.side===2) {
          const pair=claims.get(v.id), share=pair[h.side]-pair[1-h.side];
          if (share>=0) earned+=(v.kind==='bear'?36:18)/(share?1:2);
        } else if (damage[v.id]>(wildDamage.get(v.id)||0)) {
          earned+=v.kind==='worker'?6:v.kind==='base'?44:types[v.kind].hero?40:
            v.left!==undefined?12:types[v.kind].pop*5;
        }
      }
      if (!earned || h.level>=levels.length) continue;
      h.xp=Math.min(levels.at(-1),h.xp+earned);
      while (h.level<levels.length && h.xp>=levels[h.level]) {
        h.level++;
        h.levelTick=s.tick+1;
        h.maxHp+=types[h.kind].growth;
        h.hp+=types[h.kind].growth;
        if (s.openField) {
          h.maxMana+=types[h.kind].manaGrowth;
          h.mana+=types[h.kind].manaGrowth;
        }
      }
      const t=s.teams[h.side];
      t.heroes={...t.heroes,[h.kind]:{level:h.level,xp:h.xp}};
    }
    s.units=s.units.filter(u=>u.hp>0);
    if (s.creeps) s.creeps=wild.filter(u=>u.hp>0);
    const old=s.buildings.length;
    s.buildings=s.buildings.filter(b=>b.hp>0);
    const pursued=s.beacons?s.units.filter(u=>u.order[0]==='attack').map(u=>{
      const target=entities[u.order[1]];
      return [u,target,target?.x,target?.y];
    }):[];
    for (const [dest,u] of moves) if (u&&u.hp>0) {
      u.fromX=u.x; u.fromY=u.y;
      const air=types[u.kind].air;
      const i=air?dest-upper.length:dest;
      u.x=i%W; u.y=Math.floor(i/W);
      const diag=u.x!==u.fromX&&u.y!==u.fromY;
      const delay=s.beacons&&!air&&s.terrain[u.y][u.x]==='~'?rules.vision.waterDelay:0;
      u.span=u.walk=Math.round(types[u.kind].step*(diag?1.4:1))+delay;
    }
    // All sites disputed on the same tick are refunded, regardless of seat.
    for (const p of sites) {
      const {kind,x,y,u}=p, spec=types[kind];
      const conflict=sites.some(q=>q!==p&&q.u.hp>0&&dist(p,q)<=spec.r+radius(q));
      if (u.hp<=0) continue;
      if (conflict || dist(u,p)!==spec.r+1 || !vacant(s,kind,x,y)) {
        s.teams[u.side].gold+=spec.cost;
        u.order=idle();
      } else {
        const b=structure(s,u.side,kind,x,y,types);
        u.order=['build',b.id];
      }
      u.work=0;
    }
    if (s.buildings.length!==old||sites.length) nav.refresh();
    for (const b of s.buildings) if (b.upgrade && --b.upgrade===0)
      b.tier=s.teams[b.side].tier=2;
    for (const b of s.buildings) if (b.training&&--b.training.left<=0) {
      const dir=b.side?-1:1;
      let pos, best=Infinity;
      for (let dx=2;dx>=-2;dx--) for (let dy=-2;dy<=2;dy++) {
        if (Math.max(Math.abs(dx),Math.abs(dy))!==2) continue;
        const p={x:b.x+dx*dir,y:b.y+dy*dir};
        const air=!!types[b.training.kind].air;
        if (!inside(s,p.x,p.y) ||
            !air&&(nav.blocked[cell(p)] || s.creeps?.some(c=>cell(c)===cell(p))) ||
            s.units.some(u=>cell(u)===cell(p) && !!types[u.kind].air===air)) continue;
        const score=b.rally?dist(p,b.rally):Math.abs(dy)-dx;
        if (score<best) { best=score; pos=p; }
      }
      if (!pos) { b.training.left=1; continue; }
      const order=b.rally?['march',b.rally.x,b.rally.y]:idle();
      recruit(s,b.side,b.training.kind,pos.x,pos.y,order);
      b.produced++;
      b.training=null;
    }
    s.tick++;
    if (s.beacons) {
      portals(s,nav);
      Sight.supply(s,HZ,types);
      const lights=Sight.update(s);
      for (const [u,target,x,y] of pursued) {
        if (u.order[0]!=='attack') continue;
        if (!target||target.hp<=0) u.order=idle();
        else if (!Sight.sees(lights[u.side],target)) u.order=['march',x,y];
      }
    }
    const hp=s.teams.map(a=>a.hp);
    if (s.creeps) population(s,rules);
    const alive=s.creeps?s.teams.map(t=>t.buildings):hp;
    const eliminated=!alive[0]||!alive[1];
    if (eliminated||s.tick===rules.limit) {
      const score=s.teams.map((a,i)=>a.hp+Math.floor(a.gold/5)+[...s.units,...s.buildings].reduce((sum,o)=>{
        const spec=types[o.kind];
        return sum+(o.side===i?Math.floor(spec.cost*o.hp/(o.maxHp||spec.hp)):0);
      },0));
      if (s.creeps) {
        // Score is a diagnostic for training. Only the last structure can
        // decide a win; a walking builder has not placed a foundation yet.
        const winner=Boolean(alive[0])===Boolean(alive[1])?-1:alive[0]?0:1;
        s.result={winner,reason:eliminated?'elimination':'timeout',tick:s.tick,hp,score,
          buildings:alive,pop:s.teams.map(t=>t.pop),cap:s.teams.map(t=>t.cap)};
      } else {
        const d=eliminated?hp[0]-hp[1]:score[0]-score[1];
        s.result={winner:d>0?0:d<0?1:-1,reason:eliminated?'base':'score',tick:s.tick,hp,score};
      }
    }
  }

  class Match {
    constructor(seed,players,size=DEFAULT_SIZE,version=9) {
      this.rules=rulesFor(size,version);
      const {state,nav}=world(seed,this.rules);
      this.state=state;
      this.nav=nav;
      this.log={version,seed,size,players,orders:[]};
    }
    advance(pair,frame) {
      const s=this.state;
      if (s.result) throw Error('Match already ended');
      if (s.creeps) population(s,this.rules);
      const left=issue(s,this.nav,0,pair[0]), right=issue(s,this.nav,1,pair[1]);
      if (left.length || right.length) this.log.orders.push([s.tick,left,right]);
      for (let i=0;i<HZ&&!s.result;i++) {
        const hits=frame&&[];
        step(s,this.nav,hits);
        if (frame) frame(s,hits);
      }
      if (s.result) this.log.result=s.result;
    }
  }

  function replay(log,frame) {
    const size=log?.version===2?'small':log?.size;
    if (![2,3,4,5,6,7,8,9].includes(log?.version) || typeof size!=='string' || !Object.hasOwn(sizes,size) ||
        !Array.isArray(log.players) || log.players.length!==2 ||
        !log.players.every(p=>typeof p==='string' && p.length<=64) ||
        !Array.isArray(log.orders) || log.orders.length>rulesFor(size,log.version).limit/HZ) throw Error('Invalid replay');
    const game=new Match(log.seed,log.players,size,log.version);
    if (frame) frame(game.state,[]);
    let i=0;
    while (!game.state.result) {
      const row=log.orders[i];
      const pair=row?.[0]===game.state.tick?[row[1],row[2]]:[];
      if (pair.length) i++;
      game.advance(pair,frame);
    }
    if (JSON.stringify(game.log.orders)!==JSON.stringify(log.orders) ||
        Object.keys(game.log.result).some(k=>JSON.stringify(game.log.result[k])!==JSON.stringify(log.result?.[k]))) {
      throw Error('Replay mismatch');
    }
    return game.state;
  }
  return {Match,replay,types,sizes,rules,rulesFor,producer,canHit,dist,vacant,mirror,HZ,HP,levels,spells,upgrade,Sight,nearby,observe:Sight.view,
    W:rules.width,H:rules.height,LIMIT:rules.limit};
})();
if (typeof module!=='undefined') module.exports=Pine;
