'use strict';

// Bake deterministic scenery once. Legacy maps retain their solid obstacles.
function makeField({seed, terrain, openField}) {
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

  box(0,0,W,H,valley?'#65a260':meadow?'#a5c95b':'#8bb84d');
  const shades=valley?['#83bc6650','#aed77b44','#3988693d','#428f4e3d']:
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
    const c=pick(['#56873977','#bad962','#729e4588','#e0df6b88','#98be4a']);
    box(x,y,rnd(1,4),1,c);
    if(i%5===0) {
      box(x-1,y-2,1,2,c);
      box(x+2,y-1,1,1,c);
    }
    if(i%67===0) {
      const petal=pick(['#fff8ca','#ffba45','#ffe26d','#efdcff']);
      for(let j=0;j<5;j++) {
        const a=x+rnd(-7,7), b=y+rnd(-4,4);
        box(a,b,1,2,'#578e37');
        box(a,b-1,2,1,petal);
      }
    }
  }
  ctx=terrainCtx;
  paint=null;
  for(let y=-patch;y<H+pad;y+=patch) for(let x=-patch;x<W+pad;x+=patch)
    ctx.drawImage(grass,x-pad,y-pad);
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
