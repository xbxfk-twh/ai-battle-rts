'use strict';

// Bake deterministic scenery once. Legacy maps retain their solid obstacles.
function makeField({seed, terrain, openField, beacons}) {
  const field=document.createElement('canvas');
  const W=field.width=terrain[0].length*16, H=field.height=terrain.length*16;
  const valley=terrain.length>=64, meadow=terrain.length===40||terrain.length===56;
  const terrainCtx=field.getContext('2d',{willReadFrequently:true});
  let paint,ctx=terrainCtx;
  const rng=new RNG(seed);
  const rnd=(a,b)=>rng.range(a,b), pick=list=>list[rng.int(list.length)];
  const water=[], pools=[], trees=[], stones=[];
  function box(x,y,w,h,c) {
    if(c!==paint) ctx.fillStyle=paint=c;
    ctx.fillRect(x,y,w,h);
  }
  function oval(x,y,w,h,c) {
    for(let i=-h;i<=h;i++) {
      const a=Math.round(w*Math.sqrt(1-i*i/((h+.3)**2)));
      box(x-a,y+i,2*a+1,1,c);
    }
  }
  function rock(x,y,r) {
    oval(x+1,y,r+1,r>>1,'#29463877');
    oval(x,y-2,r,Math.ceil(r*.68),'#39464b');
    oval(x,y-3,r-1,Math.ceil(r*.62),'#6c7372');
    oval(x-1,y-4,r-2,Math.floor(r*.49),'#a6a99c');
    box(x-r+2,y-5,r-1,2,'#d3d0ac');
    box(x-2,y-5-(r>>2),r-1,1,'#ede4bd');
  }
  const needles=[
    ['#113735','#155846','#1a7953','#38a64d','#85c751'],
    ['#193e34','#185b3d','#37824a','#62ad41','#aed253'],
    ['#163637','#184c41','#1d6950','#349054','#62bf62']
  ];
  function pine(x,y,r,c) {
    oval(x+2,y,r+2,r>>1,'#193f2c70');
    box(x-2,y-8,5,9,'#482f27');
    box(x-1,y-4,2,4,'#915432');
    for(let j=0;j<3;j++) {
      const w=r-j*2, b=y-4-Math.round(j*r*.7);
      for(let a=0;a<Math.ceil(w*1.55);a++) {
        const h=Math.round(w-a*.62);
        box(x-h-1,b-a,h*2+3,1,c[0]);
        if(a<2) continue;
        box(x-h,b-a,h*2+1,1,c[1]);
        box(x-h,b-a,Math.round(h*1.35)+1,1,c[2]);
        if(a>3 || j===2) box(x-h,b-a,h+1,1,c[3]);
        if(j===2 && h<4) box(x-h,b-a,h+1,1,c[4]);
        if(a%4===2) box(x-h,b-a,h,2,c[2]);
      }
      for(let i=0;i<5;i++) box(x+rnd(1-w,w-1),b,2,2,c[0]);
    }
  }

  // Match the silhouette and palette of the arena to its climate. All
  // texture is seeded; decoration has no influence on the pathfinder.
  const winter=!!beacons&&valley, autumn=!!beacons&&meadow;
  const bark=winter?'#58453c':'#613f30';
  const leaves=[
    ['#693833','#994028','#c86125','#ed9131','#ffcc59'],
    ['#602d34','#8e3424','#b94520','#e16728','#ffac51'],
    ['#60412d','#9e5826','#bb7824','#eca737','#ffe079']
  ];
  const frost=[
    ['#173743','#264c5c','#316174','#73a6b3','#e0f9f4'],
    ['#153844','#1b4859','#296071','#679baa','#d1edf5']
  ];
  function maple(x,y,r,c) {
    oval(x+3,y+1,r+3,r>>1,'#48342161');
    box(x-2,y-12,4,13,'#452f29');
    box(x-1,y-10,2,10,bark);
    box(x-1,y-8,1,7,'#b47941');
    box(x+2,y-7,2,3,bark);
    box(x-4,y-8,2,3,bark);
    const h=y-r-5;
    for(const [dx,dy,a] of [[-3,1,1],[3,2,1],[1,-3,0],[-3,-2,0]]) {
      const w=rnd(r-3,r-1),l=x+dx,t=h+dy;
      oval(l,t,w+1,w,c[0]);
      oval(l,t-1,w,w-1,c[1]);
      oval(l-1,t-2,w-1,w-2,c[2]);
      oval(l-2,t-3,w-2,w-3,c[3-a]);
      for(let j=0;j<6;j++) {
        const u=l+rnd(-w+1,w-2),v=t+rnd(-w+1,w-1);
        box(u,v,rnd(1,3),1,c[v<t-1?4-a:2-a]);
      }
    }
    for(let j=0;j<9;j++) box(x+rnd(-10,10),y+rnd(-2,4),2,1,pick(c.slice(2)));
  }
  function fir(x,y,r) {
    pine(x,y,r,pick(frost));
    for(let j=0;j<3;j++) {
      const w=r-j*2,Y=y-5-Math.round(j*r*.7);
      for(let i=0;i<w-1;i++) {
        const a=Y-i-2;
        box(x-w+i,a,3,2,'#b3d5df');
        box(x-w+i,a,2,1,'#e4f4ef');
        if(i%2)box(x+w-i-2,a+1,3,1,'#9cc3d0');
      }
      box(x-1,Y-w-3,3,3,'#ecfcfa');
    }
  }
  function hillside(x,y) {
    const r=rnd(3,7),h=rnd(3,5);
    oval(x+2,y+1,r+2,2,winter?'#48719066':'#4e483866');
    oval(x,y-1,r,h,winter?'#415770':'#5b5351');
    oval(x-1,y-2,r-1,h-1,winter?'#718d9d':'#92857a');
    box(x-r+1,y-h,2*r-2,2,winter?'#d9edf3':'#c9b99a');
    box(x-r+2,y-h-1,r-1,1,winter?'#fffdf7':'#efe1bc');
    box(x+1,y-3,1,3,winter?'#51697a':'#6c5a55');
    for(let j=0;j<4;j++){
      const a=x+rnd(-8,8),b=y+rnd(-2,4);
      box(a,b,3,2,winter?'#7091a4':'#827766');
      box(a,b,2,1,winter?'#ebf5f3':'#dbcca3');
    }
  }
  function frontier() {
    const at=(i,j,k)=>terrain[j]?.[i]===k;
    const shallow=[], bank=[], rockbed=[],groves=[];
    for(let j=0;j<terrain.length;j++)for(let i=0;i<terrain[j].length;i++){
      const k=terrain[j][i];
      if(k==='.')continue;
      const x=i*16+8,y=j*16+8;
      if(k==='~')shallow.push({x,y,i,j});
      if(k==='#')rockbed.push({x,y,i,j});
      if(k==='T')groves.push({x,y,i,j});
    }
    // Neighbouring marsh cells form one pool. Ragged banks and shallows
    // keep the edge legible without implying that the water is a wall.
    function patch(a,r,color,kind) {
      const {x,y,i,j}=a;
      oval(x,y,r,r-1,color);
      if(at(i+1,j,kind)) box(x,y-r+1,16,2*r-1,color);
      if(at(i,j+1,kind)) box(x-r+1,y,r*2-1,16,color);
      if(at(i+1,j,kind)&&at(i,j+1,kind)&&at(i+1,j+1,kind))box(x,y,16,16,color);
    }
    const colors=winter?['#83afb99c','#d4edec','#8fc9d4','#5fa5bb','#407c97']:
      autumn?['#7d773e6b','#f1cf87','#77c3bb','#51aaac','#428a98']:
      ['#43764878','#c3ce74','#82d4b4','#52bcae','#318f98'];
    for(const [z,r] of [13,11,10,9,8].entries())for(const a of shallow)patch(a,r,colors[z],'~');
    // Displace the baked shoreline only, never the logical map. A soft
    // contour on the bank keeps connected lakes from exposing the cell grid.
    const shore=ctx.getImageData(0,0,W,H);
    const pixels=new Uint32Array(shore.data.buffer),original=pixels.slice();
    for(const {x,y} of shallow) {
      for(let b=Math.max(0,y-15);b<Math.min(H,y+16);b++)for(let a=Math.max(0,x-15);a<Math.min(W,x+16);a++){
        const dx=Math.round(2.6*Math.sin(b*.17+a*.05)+1.3*Math.sin(b*.52+a*.33)+.7*Math.sin((b+a)*1.11));
        const dy=Math.round(2.2*Math.cos(a*.19-b*.04)+1.2*Math.cos(a*.43+b*.29)+.6*Math.sin((a-b)*1.16));
        if(a>=5&&a<W-5&&b>=5&&b<H-5)pixels[b*W+a]=original[(b+dy)*W+a+dx];
      }
    }
    ctx.putImageData(shore,0,0);
    for(const a of shallow) {
      const {x,y,i,j}=a;
      const open=[[-1,0],[1,0],[0,-1],[0,1]].filter(([dx,dy])=>!at(i+dx,j+dy,'~'));
      if(!open.length)oval(x,y,11,8,winter?'#23597930':'#2075902e');
      for(let n=0;n<6;n++) box(x+rnd(-7,6),y+rnd(-7,7),rnd(2,8),1,pick(['#acf2f354','#bdf7e038','#174f6620']));
      if(rng.pct(38))water.push([x+rnd(-6,4),y+rnd(-6,6),rnd(3,6)]);
      for(const [dx,dy] of open) {
        const u=x+dx*10+dy*rnd(-6,6),v=y+dy*10+dx*rnd(-6,6);
        bank.push([u,v]);
        box(u,v,4,1,winter?'#f2faff':'#d3ebc2');
      }
    }
    for(const [x,y] of bank) {
      if(rng.pct(28)) {
        if(winter) {
          oval(x,y,4,2,'#5d95aa');oval(x,y-1,4,1,'#e8f3ed');
        } else for(let j=-2;j<3;j++) {
          const h=rnd(2,6),b=x+j*2;
          box(b,y-h,1,h,autumn?'#756b35':'#3a7341');
          box(b,y-h,1,2,autumn?'#ffc763':'#afd954');
        }
      }
    }
    for(const a of rockbed)patch(a,11,winter?'#6a889e41':autumn?'#98755b45':'#a7976640','#');
    for(const {x,y,i,j} of rockbed) {
      if(!at(i,j+1,'#')) {
        const Y=y+6;
        for(let d=-7;d<8;d+=3){
          const h=rnd(2,5);
          box(x+d,Y-h,3,h,winter?'#5879928c':'#6e614286');
          box(x+d,Y-h,3,1,winter?'#e1f5f6':'#e7d797');
        }
      }
      if(rng.pct(57))hillside(x+rnd(-4,3),y+rnd(-3,3));
    }
    for(const a of groves) {
      const c=winter?'#56889547':autumn?'#99613349':'#21694055';
      oval(a.x,a.y,14,11,c);
    }
    for(const {x,y,i,j} of groves) {
      const X=x+rnd(-4,4),Y=y+rnd(2,7);
      const c=winter?['#497282','#6394a4','#bcdce2']:autumn?
        ['#81512e','#b76c2d','#efac3d']:['#31653d','#478744','#9fbe40'];
      for(let n=0;n<3;n++){
        const a=X+rnd(-8,8),b=Y+rnd(-8,2);
        oval(a,b,4,2,c[0]+'a2');oval(a,b-2,3,2,c[1]);
        box(a-2,b-4,3,2,c[2]);box(a+2,b-2,2,1,c[2]);
      }
      if(!rng.pct(46)&&[i+j,i-j].some(v=>v%3))continue;
      const r=rnd(6,9);
      if(winter)fir(X,Y,r);
      else if(autumn&&rng.pct(82))maple(X,Y,r,pick(leaves));
      else pine(X,Y,r,pick(needles));
    }
    // Local trampled paths at starting camps and stone fragments at
    // outposts. These are landmarks, never prescribed troop routes.
    for(const f of beacons){
      const x=16*f.x+8,y=16*f.y+8;
      oval(x,y,22,16,winter?'#72889983':'#74522e66');
      oval(x,y,19,14,winter?'#9fadb7':'#c3a264');
      for(let i=0;i<22;i++) {
        const a=i*Math.PI/11,X=x+Math.round(20*Math.cos(a)),Y=y+Math.round(14*Math.sin(a));
        box(X-2,Y-1,5,4,'#5b5250');box(X-2,Y-2,5,3,winter?'#ced7d9':'#d2bc8a');
        box(X-2,Y-2,4,1,winter?'#faf8f0':'#efe0ae');
      }
    }
    return {field,water};
  }
  box(0,0,W,H,winter?'#b4ced5':autumn?'#c6ae69':beacons?'#80aa54':valley?'#65a260':meadow?'#a5c95b':'#8bb84d');
  const shades=winter?['#d9edf456','#f4fffc54','#7aafbf3a','#76a1ba39']:
    autumn?['#ad9a4948','#efcd794a','#95734840','#9a993d3d']:
    beacons?['#99b55452','#b4cb583d','#3879533b','#5478372e']:valley?['#83bc6650','#aed77b44','#3988693d','#428f4e3d']:
    ['#9ec44950','#cddd6444','#578f493d','#4b993e3d'];
  for(let i=0;i<W*H/4400;i++) {
    oval(rnd(0,W),rnd(0,H),rnd(22,68),rnd(8,22),pick(shades));
  }
  // A transparent margin wraps stray leaves and blades across the texture
  // boundary. Broad grass patches above still vary over the entire map.
  const grass=document.createElement('canvas'), patch=512, pad=58;
  grass.width=grass.height=patch+2*pad;
  ctx=grass.getContext('2d',{willReadFrequently:true});
  ctx.translate(pad,pad);
  paint=null;
  for(let i=0;i<patch*patch/650;i++) {
    const x=rnd(0,patch), y=rnd(0,patch);
    const c=pick(shades);
    for(let j=0;j<5;j++) oval(x+rnd(-23,23),y+rnd(-8,8),rnd(4,31),rnd(2,13),c);
  }
  for(let i=0;i<patch*patch/40;i++) {
    const x=rnd(0,patch), y=rnd(0,patch);
    const c=pick(winter?['#719bab5d','#cbdfe4','#7198ad47','#fcffffa0','#b3ccd3']:
      autumn?['#86673c6e','#dbb364','#8c78375f','#f4d68887','#bf9355']:['#56873977','#bad962','#729e4588','#e0df6b88','#98be4a']);
    box(x,y,rnd(1,4),1,c);
    if(i%5===0) {
      box(x-1,y-2,1,2,c);
      box(x+2,y-1,1,1,c);
    }
    if(i%67===0) {
      const petal=pick(winter?['#d3e5ee','#ecf5f5']:autumn?['#efbb46','#d5883a','#ffe8a0']:['#fff8ca','#ffba45','#ffe26d','#efdcff']);
      for(let j=0;j<5;j++) {
        const a=x+rnd(-7,7), b=y+rnd(-4,4);
        box(a,b,1,2,winter?'#7fa4b3':autumn?'#988036':'#578e37');
        box(a,b-1,2,1,petal);
      }
    }
  }
  ctx=terrainCtx;
  paint=null;
  for(let y=-patch;y<H+pad;y+=patch) for(let x=-patch;x<W+pad;x+=patch)
    ctx.drawImage(grass,x-pad,y-pad);
  if(beacons)return frontier();
  // On the open maps the terrain codes are scenery. Leave grass between
  // features, even across a large patch of wetlands or woodland.
  if(openField) {
    for(let j=0;j<terrain.length;j++) for(let i=0;i<terrain[j].length;i++) {
      const k=terrain[j][i];
      if(k==='.') continue;
      const x=i*16+rnd(2,14), y=j*16+rnd(3,13);
      const shade=k==='~'?'#62ad9b52':k==='T'?'#3e80492e':'#d7b56c30';
      oval(x,y,rnd(12,25),rnd(7,15),shade);
      if(k==='~'&&rng.pct(40)) pools.push([x,y]);
      if(k==='#'&&rng.pct(46)) stones.push([x,y]);
      if(k==='T'&&rng.pct(57)) trees.push([x,y,rng.pct(38)?rnd(6,8):0]);
    }
    for(const [x,y] of pools) {
      const r=rnd(7,17), h=rnd(3,7);
      // Break shallow water into thin, uneven pools with grass showing through.
      for(let b=-h;b<=h;b++) {
        const a=Math.round(r*Math.sqrt(1-b*b/((h+.2)**2)));
        const dx=Math.round(2.6*Math.sin(y+b*.8));
        const l=x-a+dx+rnd(-2,2), w=2*a+rnd(-2,2);
        box(l-1,y+b,w+2,1,'#95c89980');
        box(l,y+b,w,1,valley?'#53b5b7ae':'#63c9b7be');
        if(w>8&&Math.abs(b)<h-1) box(l+2,y+b,w-rnd(4,7),1,'#349db672');
      }
      box(x-r+2,y-1,rnd(2,5),1,'#c2ebd8');
      box(x+1,y+h-1,rnd(2,4),1,'#b9ebc3');
      water.push([x-3,y-1,rnd(3,6)]);
      if(rng.pct(40)) {
        box(x+3,y-1,4,2,'#507e70');
        box(x+3,y-2,3,2,'#c0c2a0');
      }
      if(rng.pct(36)) for(let j=0;j<4;j++) {
        const a=x+rnd(-5,2), b=y+h;
        box(a,b-rnd(1,3),1,4,'#618a39');
        box(a+1,b-1,1,2,'#bbcf53');
      }
    }
    for(const [x,y] of stones) {
      const r=rnd(2,4);
      oval(x+1,y,r+2,2,'#5e6a3c66');
      oval(x,y-1,r,2,'#777864');
      box(x-r+1,y-3,r*2-1,2,'#c9c3a1');
      box(x-r+1,y-3,r,1,'#e6dcb1');
      for(let j=0;j<3;j++) {
        const a=x+rnd(-9,8), b=y+rnd(-3,4);
        box(a,b,3,2,'#959076');
        box(a,b,2,1,'#e0d5a9');
      }
    }
    trees.sort((a,b)=>a[1]-b[1]);
    for(const [x,y,r] of trees) {
      if(r) { pine(x,y+4,r,pick(needles)); continue; }
      for(let i=0;i<3;i++) {
        const a=x+rnd(-5,5), b=y+rnd(-3,3);
        oval(a,b,4,2,'#4676409c');
        oval(a,b-2,3,2,'#488c46');
        box(a-2,b-4,3,2,'#8ec24a');
        if(rng.pct(26)) box(a+1,b-2,2,1,'#ffd973');
      }
    }
    return {field,water};
  }
  for(let j=0;j<terrain.length;j++) for(let i=0;i<terrain[j].length;i++) {
    const k=terrain[j][i], x=i*16+8, y=j*16+8;
    if(k==='~') pools.push([x,y,terrain[j][i+1]==='~',terrain[j+1]?.[i]==='~',terrain[j+1]?.[i+1]==='~']);
    if(k==='#') stones.push([x,y]);
    if(k==='T') {
      oval(x,y,15,10,'#608d3b88');
      trees.push([x+rnd(-2,2),y+6,rnd(8,11)]);
      if(terrain[j][i+1]==='T') trees.push([x+8,y-1,rnd(6,10)]);
      if(j===terrain.length-1) trees.push([x+3,y+16,rnd(9,13)]);
    }
  }
  // Connect neighbouring water tiles before drawing each successive contour.
  for(const [r,c] of [[14,'#709940'],[13,'#c9a958'],[11,'#f2d788'],[10,'#a5f2d6'],
                       [9,'#51dbc7'],[7,valley?'#33b2d5':'#28b7c6'],[4,valley?'#288acc':'#239fc4']]) {
    for(const [x,y,right,down,diag] of pools) {
      oval(x,y,r,r,c);
      if(right) box(x,y-r,16,r*2+1,c);
      if(down) box(x-r,y,r*2+1,16,c);
      if(right && down && diag) box(x,y,16,16,c);
    }
  }
  // Break up the ruler-straight shoreline without changing any cell centres.
  const banks=ctx.getImageData(0,0,W,H);
  const pixels=new Uint32Array(banks.data.buffer), source=pixels.slice();
  for(const [x,y] of pools) {
    for(let b=y-17;b<=y+17;b++) for(let a=x-17;a<=x+17;a++) {
      const dx=Math.round(1.6*Math.sin(b*.29)+.7*Math.sin((a+b)*.83));
      const dy=Math.round(1.7*Math.sin(a*.26)+.8*Math.cos((a-b)*.91));
      if(a>2&&a<W-3&&b>2&&b<H-3) pixels[b*W+a]=source[(b+dy)*W+a+dx];
    }
  }
  ctx.putImageData(banks,0,0);
  const canopy=document.createElement('canvas');
  canopy.width=W;
  canopy.height=H;
  paint=null;
  ctx=canopy.getContext('2d',{willReadFrequently:true});
  for(const [x,y,right,down] of pools) {
    for(let j=0;j<(terrain.length>=56?1:2);j++) water.push([x+rnd(-5,2),y+rnd(-5,5),rnd(2,6)]);
    if(!right && rng.pct(43)) rock(x+11,y,4);
    if(rng.pct(15)) for(let j=0;j<5;j++) box(x+rnd(-5,3),y+rnd(-6,6),5,1,'#43c9cf');
    if(!down && rng.pct(56)) for(let j=0;j<6;j++) {
      const a=x+rnd(-5,5), b=y+rnd(3,8);
      box(a,b,1,y+11-b,j%2?'#95b638':'#4d8944');
      if(j%3===0) box(a,b-2,2,4,'#915536');
    }
    if(rng.pct(14)) {
      oval(x,y,4,2,'#268960');
      oval(x-1,y-1,3,1,'#9eda64');
      box(x,y-2,2,2,'#fff8db');
    }
  }
  for(const [x,y] of stones) {
    oval(x,y,11,8,'#708b44');
    const d=rnd(-3,3);
    rock(x+d,y,rnd(7,9));
    rock(x-5,y+rnd(3,7),rnd(4,6));
    rock(x+6,y+rnd(3,6),rnd(3,5));
    if(rng.pct(60)) box(x+d-2,y-9,6,2,'#77ad38');
  }
  trees.sort((a,b)=>a[1]-b[1]);
  const forest=ctx, stamps=new Map();
  for(const [x,y,r] of trees) {
    const key=3*r+rng.int(3);
    if(!stamps.has(key)) {
      const stamp=document.createElement('canvas');
      stamp.width=34; stamp.height=54;
      ctx=stamp.getContext('2d',{willReadFrequently:true});
      paint=null;
      pine(16,46,r,needles[key%3]);
      stamps.set(key,stamp);
    }
    forest.drawImage(stamps.get(key),x-16,y-46);
  }
  return {field,water,canopy};
}
