'use strict';

// The same 16px pine marks the tournament and self-contained replay tabs.
function setPineIcon() {
  const link=document.createElement('link');
  link.rel='icon';
  link.href='data:image/svg+xml,'+encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">'+
    '<path fill="#142231" d="M0 0h16v16H0z"/>'+
    '<path fill="#ffd078" d="M7 1h2v2h1v2h2v1h-2v1h2v2h1v1h-2v1h2v1h1v1H9v2H7v-2H2v-1h1v-1h2v-1H3V9h1V7h2V6H4V5h2V3h1z"/>'+
    '<path fill="#fff1bf" d="M7 2h1v3H6V4h1zM6 7h2v1H6zM5 11h3v1H5z"/></svg>');
  document.head.append(link);
}

function renderer(canvas, frames, scenery) {
  const screen=canvas.getContext('2d');
  let ctx=screen;
  const {field,water,canopy}=scenery||makeField(frames[0]);
  const ink='#252336', gold='#ffca3d', light='#fff5bc';
  const colors=[
    ['#142762','#154dcb','#2e89ff','#79d9ff'],
    ['#6c1e37','#b5203e','#f74635','#ff9364'],
    ['#563732','#965f3d','#cb945e','#f4c486']
  ];
  const ground='#b99b50', wood='#75452b';
  const px=n=>n*16+8;
  function box(x,y,w,h,c) {
    ctx.fillStyle=c;
    ctx.fillRect(Math.round(x),Math.round(y),w,h);
  }
  function shade(x,y,r) {
    box(x-r,y-1,r*2,3,'#342b295c');
    box(x-r+2,y+2,r*2-4,1,'#342b293d');
  }
  function bar(x,y,w,f,c) {
    box(x-w/2-1,y-1,w+2,4,ink);
    box(x-w/2,y,Math.ceil(w*Math.max(0,Math.min(f,1))),2,c);
  }
  function health(x,y,w,hp,c) {
    box(x-w/2-1,y-1,w+2,3,'#1d1a29bb');
    box(x-w/2,y,Math.ceil(w*hp),1,c);
  }
  function ore(x,y) {
    box(x-3,y-2,7,5,'#8f4e22');
    box(x-2,y-3,5,5,'#fa9715');
    box(x-2,y-3,5,3,gold);
    box(x-2,y-3,3,1,light);
  }
  function mine(m,t) {
    const x=px(m.x), y=px(m.y);
    box(x-10,y-4,21,10,ground);
    box(x-7,y-8,15,16,ground);
    shade(x,y+5,11);
    for(const i of [2,-6,6,-1]) {
      const b=y+(i===2?-5:2);
      box(x+i-4,b-4,9,8,'#494047');
      box(x+i-3,b-5,7,7,'#85807b');
      box(x+i-3,b-5,6,3,'#bab1a1');
    }
    if(!m.gold) return;
    ore(x-1,y-8);
    ore(x+4,y-4);
    ore(x-5,y-2);
    ore(x+1,y+1);
    if((t+m.id*3)%19<3) {
      box(x-4,y-10,1,7,'white');
      box(x-7,y-7,7,1,'white');
    }
  }

  const W=frames[0].terrain[0].length, area=W*frames[0].terrain.length;
  // Older maps use the original training and construction times.
  const size=frames[0].size||Object.keys(Pine.sizes).find(k=>Pine.sizes[k].width===W);
  const open=frames[0].openField===true;
  const version=frames[0].beacons?7:open?6:frames[0].effects!==undefined?5:size&&Pine.sizes[size].width===W?4:3;
  const types=Pine.rulesFor(size,version).types;
  const trails=[], visits=new Map(), last=new Map(), upgrades=new Map();
  // Store distance at each frame boundary, so stopping, turning and seeking
  // keep the same foot plant. Gaits advance in pixels, not wall-clock time.
  const gait=frames.map(frame=>{
    if(open) for(const b of frame.buildings)
      if(b.tier===2&&!upgrades.has(b.id)) upgrades.set(b.id,frame.tick);
    const phases=new Float32Array((frame.units.length+(frame.creeps?.length||0))*2);
    for(let i=0;i<phases.length/2;i++) {
      const u=i<frame.units.length?frame.units[i]:frame.creeps[i-frame.units.length];
      const key=u.y*W+u.x;
      const leg=last.get(u.id) || {distance:Math.abs(u.id%32)*5+1,
        face:u.side===2?(u.x<W/2?1:-1):u.side?-1:1,key};
      if(!open&&leg.key!==key) {
        const prev=leg.key;
        const edge=Math.min(prev,key)*area+Math.max(prev,key), count=(visits.get(edge)||0)+1;
        visits.set(edge,count);
        if(count===3 || count===8 || count===21) trails.push([frame.tick,px(prev%W),px(prev/W|0),px(u.x),px(u.y)]);
        leg.key=key;
      }
      if(u.walk && u.x!==u.fromX) leg.face=Math.sign(u.x-u.fromX);
      phases[i*2]=leg.distance*leg.face;
      phases[i*2+1]=u.walk?16*Math.hypot(u.x-u.fromX,u.y-u.fromY)/u.span:0;
      leg.distance+=phases[i*2+1];
      last.set(u.id,leg);
    }
    return phases;
  });

  // Append wear once per traffic threshold. Only rewind rebuilds the cache.
  const paths=open?field:field.cloneNode(), trail=open?null:paths.getContext('2d');
  let drawn=-1;
  function groundAt(n) {
    if(open) { ctx.drawImage(field,0,0); return; }
    if(drawn<0 || trails[drawn-1]?.[0]>n) {
      trail.drawImage(field,0,0);
      drawn=0;
    }
    trail.strokeStyle='#daa95755';
    trail.lineWidth=10;
    while(trails[drawn]?.[0]<=n) {
      const [,x,y,a,b]=trails[drawn++];
      trail.beginPath();
      trail.moveTo(x,y);
      trail.lineTo(a,b);
      trail.stroke();
      for(let i=0;i<10;i++) {
        trail.fillStyle=i%3?'#ffd98366':'#b7894566';
        trail.fillRect(x+Math.round((a-x)*i/10)+(i*y%11)-5,y+Math.round((b-y)*i/10)+(i*x%13)-6,3,1);
      }
    }
    ctx.drawImage(paths,0,0);
    ctx.drawImage(canopy,0,0);
  }

  function flag(x,y,c,t) {
    box(x-1,y-15,3,16,ink);
    box(x,y-14,1,14,'#c99858');
    box(x-1,y-16,3,3,gold);
    for(let i=1;i<=14;i++) {
      const a=y-13+Math.round(Math.sin(t*.42-i*.4)), h=Math.min(8,2*(15-i));
      box(x+i,a,1,h+2,c[0]);
      box(x+i,a+1,1,h,c[2]);
      box(x+i,a+1,1,2,c[3]);
      if(i>3 && i<9) box(x+i,a+3+Math.abs(6-i),1,5-Math.abs(6-i)*2,light);
    }
  }
  function roof(x,y,r,c,w=0) {
    for(let j=0;j<=r;j++) {
      box(x-j-1,y+j,w+2*j+3,2,ink);
      box(x-j,y+j,w+2*j+1,1,c[1]);
      box(x-j,y+j,j+1,1,c[2]);
      box(x-j,y+j,2,1,c[3]);
      if(j%4===0) box(x-j+1,y+j,w+2*j,1,c[0]);
      if(j%4===1) for(let d=3;d<w+2*j-3;d+=5) box(x-j+d,y+j,3,1,c[2]);
    }
    box(x-r,y+r,w+2*r+1,3,ink);
    box(x-r+1,y+r,w+2*r-1,1,gold);
    box(x-1,y-1,w+3,2,c[0]);
    box(x,y-1,w+1,1,c[3]);
  }
  function stone(x,y,w,h) {
    box(x-1,y-1,w+2,h+3,ink);
    box(x,y,w,h,'#797583');
    box(x,y,w-3,h,'#b7b4ac');
    box(x,y,2,h,'#eae4c9');
    for(let j=1;j<h-2;j+=4) {
      for(let i=j%8===1?1:4;i<w-5;i+=7) box(x+i,y+j,5,2,'#d6d2bc');
    }
    box(x,y+h-3,w,3,'#676073');
    box(x,y+h-3,w,1,'#9e9a99');
  }
  function gate(x,y) {
    box(x-7,y-11,14,12,ink);
    box(x-5,y-14,10,3,ink);
    box(x-6,y-13,12,13,'#713b27');
    for(let i=-5;i<6;i+=3) {
      box(x+i,y-11,2,12,wood);
      box(x+i,y-11,1,10,'#ad6733');
    }
    box(x,y-12,1,13,ink);
    box(x-2,y-14,4,2,'#e7d5a6');
    for(let i=-5;i<6;i+=3) box(x+i,y-13,2,4,ink);
    box(x-5,y-9,10,1,'#dfa64f');
    box(x-5,y-4,10,1,'#dfa64f');
  }
  function castle(x,y,c) {
    stone(x-11,y-39,22,32);
    roof(x,y-52,13,c);
    for(const i of [-9,8]) {
      box(x+i-2,y-38,4,18,'#807984');
      box(x+i-1,y-38,2,17,'#fff1c5');
    }
    for(const i of [-6,4]) box(x+i,y-35,3,8,ink);
    box(x-2,y-34,4,10,c[1]);
    box(x-1,y-32,2,3,light);
    stone(x-20,y-18,40,18);
    for(let a=-12;a<12;a+=7) stone(x+a,y-22,4,5);
    for(const i of [-18,18]) {
      stone(x+i-6,y-29,12,29);
      roof(x+i,y-39,8,c);
      box(x+i-2,y-23,4,8,ink);
      box(x+i-1,y-22,1,5,'#ffe991');
      box(x+i-5,y-13,10,7,c[1]);
      box(x+i-5,y-13,7,5,c[2]);
      box(x+i-5,y-13,10,1,gold);
      box(x+i-1,y-11,2,3,light);
    }
    gate(x,y);
    for(const i of [-9,8]) {
      box(x+i,y-11,2,6,ink);
      box(x+i-1,y-12,4,4,'#cd5522');
      box(x+i,y-13,2,4,'#ffe884');
    }
  }
  function citadel(x,y,c) {
    // Raised keep, brass battlements and a pair of flanking pennants.
    stone(x-12,y-47,24,28);
    roof(x,y-60,13,c);
    for(const d of [-1,1]) {
      const X=x+7*d;
      box(X-2,y-43,5,13,ink);
      box(X-1,y-42,2,8,gold);
      box(X-1,y-42,1,6,light);
      stone(x+18*d-7,y-36,14,36);
      roof(x+18*d,y-46,10,c);
      box(x+18*d-5,y-32,10,18,c[0]);
      box(x+18*d-4,y-31,8,15,c[2]);
      box(x+18*d-5,y-32,10,2,gold);
      for(let i=-3;i<=3;i++) box(x+18*d+i,y-26+Math.abs(i),1,2,light);
      box(x+18*d-7,y-13,14,3,wood);
      box(x+18*d-7,y-13,14,1,gold);
    }
    box(x-4,y-46,8,23,c[0]);
    box(x-3,y-45,6,21,c[2]);
    for(let i=-4;i<=4;i++) box(x+i,y-38+Math.abs(i),1,10-2*Math.abs(i),gold);
    box(x-1,y-36,3,5,light);
    box(x-5,y-36,11,12,ink);
    box(x-4,y-35,9,10,c[1]);
    for(const i of [-3,1]) {
      box(x+i,y-34,3,8,gold);
      box(x+i+1,y-33,1,6,light);
    }
    stone(x-12,y-21,24,21);
    for(const i of [-12,-6,0,6]) stone(x+i,y-25,4,5);
    for(const i of [-12,8]) {
      box(x+i,y-17,4,18,wood);
      box(x+i,y-17,3,16,gold);
      box(x+i,y-17,1,15,light);
    }
    box(x-12,y-20,24,3,wood);
    box(x-12,y-20,24,2,gold);
    gate(x,y);
  }
  function tower(x,y,c) {
    stone(x-6,y-21,12,21);
    stone(x-8,y-24,16,8);
    roof(x,y-33,9,c);
    box(x-5,y-22,10,4,ink);
    for(const i of [-3,2]) box(x+i,y-22,1,4,gold);
    for(const i of [-8,6]) box(x+i,y-17,3,3,wood);
    box(x-4,y-14,8,9,c[1]);
    box(x-4,y-14,5,7,c[2]);
    box(x-1,y-12,2,4,light);
  }
  function hall(x,y,c,camp) {
    const w=camp?16:20;
    stone(x-w,y-22,2*w,22);
    box(x+10,y-39,6,12,ink);
    box(x+11,y-38,4,9,'#756172');
    box(x+10,y-38,7,2,'#c0ad8f');
    roof(x-9,y-36,14,c,18);
    for(const i of [-w,w-3]) {
      box(x+i,y-22,3,22,wood);
      box(x+i,y-22,1,18,'#ffc970');
    }
    for(let i=-w;i<w;i+=8) {
      box(x+i,y-19,3,18,wood);
      box(x+i,y-19,1,17,'#dda15d');
    }
    if(camp) {
      box(x-11,y-19,22,20,ink);
      for(let i=-9;i<10;i+=5) box(x+i,y-18,2,14,'#4b3732');
      for(let j=-9;j<8;j+=9) {
        box(x+j,y-9,8,10,wood);
        box(x+j+1,y-8,6,6,'#ce8a41');
        ore(x+j+4,y-8);
      }
      box(x-10,y-23,20,4,'#e5ac5a');
      box(x-4,y-25,8,8,ink);
      ore(x,y-21);
      box(x-20,y-26,5,22,'#69412d');
      box(x-22,y-26,9,3,'#d6a867');
      for(const a of [-18,11]) {
        box(x+a,y-6,9,8,wood);
        box(x+a+1,y-5,7,6,'#c98244');
        box(x+a+2,y-4,5,4,wood);
        ore(x+a+4,y-7);
      }
    } else {
      gate(x,y);
      for(const i of [-14,14]) {
        box(x+i-3,y-19,7,13,c[1]);
        box(x+i-3,y-19,7,2,gold);
        box(x+i,y-15,1,6,light);
      }
      box(x-7,y-31,15,15,ink);
      box(x-6,y-30,13,13,c[1]);
      for(let j=-5;j<=5;j++) for(const d of [-1,1]) box(x+j*d,y-24+j,2,2,j>2?gold:'#fff9d8');
    }
  }
  function farm(x,y,c) {
    // A thatched croft, with the team colour on its eaves and shutters.
    box(x-7,y-10,14,11,ink);
    box(x-6,y-9,12,8,'#e6bd73');
    box(x-5,y-8,1,8,wood);
    box(x+4,y-8,1,8,wood);
    box(x-3,y-6,4,7,ink);
    box(x-2,y-5,2,5,'#975832');
    box(x+2,y-6,3,4,c[1]);
    box(x+3,y-5,1,2,light);
    box(x+3,y-16,3,6,wood);
    box(x+3,y-16,3,2,'#9c8580');
    for(let j=0;j<7;j++) {
      box(x-2-j,y-17+j,5+2*j,2,ink);
      box(x-1-j,y-17+j,3+2*j,1,j%3?'#d99037':'#f6c465');
      box(x-1-j,y-17+j,2,1,light);
      box(x+1,y-17+j,j+1,1,j%3?'#a25f2c':'#c78940');
    }
    box(x-8,y-10,17,3,c[0]);
    box(x-7,y-10,15,2,c[2]);
    box(x-1,y-12,3,4,c[2]);
    for(const i of [-7,-5,5,7]) {
      box(x+i,y-4,1,6,wood);
      box(x+i,y-5,2,3,'#d4a334');
      box(x+i,y-5,1,2,light);
    }
  }
  // Keep stonework and roofs in small shared stamps. Only the moving flag,
  // construction stencil and damage effects need painting per frame.
  const structures=colors.slice(0,2).map(c=>{
    const table={};
    for(const kind of ['base','citadel','tower','farm','barracks','camp']) {
      const img=document.createElement('canvas');
      img.width=64; img.height=72;
      ctx=img.getContext('2d');
      if(kind==='base') castle(32,65,c);
      else if(kind==='citadel') citadel(32,65,c);
      else if(kind==='tower') tower(32,65,c);
      else if(kind==='farm') farm(32,65,c);
      else hall(32,65,c,kind==='camp');
      table[kind]=img;
    }
    return table;
  });
  ctx=screen;
  function scaffold(b,x,y,w,h,p,t) {
    const narrow=w<12, c=colors[b.side];
    const paused=b.builders===0&&(p>0||frames[Math.floor(t)-1]?.buildings.some(v=>v.id===b.id));
    const phase=p<.2?0:p<.5?1:p<.8?2:3;
    const height=[7,Math.round(h*.51),Math.round(h*.8),h][phase];
    const left=x-w+2, right=x+w-2, top=y-height;
    function beam(a,b,X,Y) {
      line(a,b,X,Y,'#542e26',3);
      line(a-1,b-1,X-1,Y-1,'#d29653');
    }
    if(!phase) {
      // Mark the whole footprint before the first wall goes up.
      if(!narrow) {
        for(const X of [left,right-4]) for(const Y of [y-29,y-22,y-15]) {
          box(X-1,Y,5,6,'#605356');
          box(X,Y,3,4,'#bcae90');
          box(X,Y,3,1,'#efe0b4');
        }
        for(let j=0;j<3;j++) {
          box(x-10+j,y-29+j*3,17,3,wood);
          box(x-10+j,y-29+j*3,15,1,'#e49c58');
        }
        box(x+4,y-29,2,9,'#935634');
      }
      for(let i=left;i<right-2;i+=5) {
        box(i,y-3,5,4,ink);
        box(i,y-3,4,3,'#979296');
        box(i,y-3,4,1,'#eadcb3');
      }
      for(let j=0;j<2;j++) {
        box(x-4+j,y-8+j*3,10,3,wood);
        box(x-3+j,y-8+j*3,9,1,'#ffcd80');
      }
    }
    for(const a of [left,right]) {
      box(a-1,top,3,height+2,'#552e22');
      box(a-1,top,1,height,'#eab569');
      for(let z=top+4;z<y;z+=9) box(a-2,z,5,2,'#4c3c3b');
    }
    if(phase) {
      const brace=narrow?5:10;
      beam(left,top+4,left+brace,top+4+brace);
      beam(right,top+4,right-brace,top+4+brace);
      if(phase===2&&!narrow) {
        beam(left,y-1,left+10,y-11);
        beam(right,y-1,right-10,y-11);
      }
      box(left-2,top+1,2*w+1,4,'#582e24');
      box(left-2,top+1,2*w+1,2,'#eeae60');
      box(left,top+2,2,2,'#96512d');
      box(right-1,top+2,2,2,'#96512d');
    }
    box(left,top+1,5,6,c[0]);
    box(left+1,top+1,3,4,c[2]);
    if(!paused) {
      const drift=(t+b.id)%6;
      if(drift<3) spark(right-1,top+4-drift,1,light);
    }
    const bw=narrow?14:30, a=Math.max(10,Math.min(field.width-bw-1,x-bw/2)), Y=Math.max(5,top-6);
    box(a-1,Y-1,bw+2,6,ink);
    box(a,Y,bw,4,'#594a40');
    const done=Math.min(bw,Math.floor(p*bw));
    if(done) {
      box(a,Y,done,3,paused?'#ae9071':gold);
      box(a,Y,done,1,paused?'#ecd2a5':light);
    }
    for(let i=1;i<4;i++) box(a+bw*i/4,Y,1,4,'#392d2899');
    const X=a-5;
    box(X-5,Y-3,10,10,ink);
    if(paused) {
      box(X-3,Y-1,2,6,'#ffad51');
      box(X+1,Y-1,2,6,'#ffad51');
    } else {
      line(X-3,Y+5,X+1,Y+1,'#f0ab54',2);
      line(X-1,Y-1,X+3,Y+3,'#cdddea',2);
      box(X-2,Y-2,2,2,'#fffce2');
      for(let j=1;j<Math.min(3,b.builders);j++) {
        box(a+4*j-3,Y-5,5,4,ink);
        box(a+4*j-2,Y-4,3,2,c[3]);
      }
    }
  }
  function building(b,t) {
    const c=colors[b.side], spec=types[b.kind], outpost=spec.r===0;
    const x=px(b.x), y=px(b.y)+(outpost?6:16), w=outpost?9:23;
    const h=b.kind==='farm'?17:outpost?33:b.kind==='base'?52:36;
    const progress=b.left?1-b.left/spec.build:1;
    for(let i=-w;i<=w;i+=2) {
      const r=Math.round(Math.sqrt(w*w-i*i)), edge=(i*i)%5;
      box(x-r-edge,y-w+5+i,2*r+edge*2,2,'#bf9c5299');
      box(x-r,y-w+5+i,2*r,2,'#e5b86688');
    }
    if(!outpost) for(let i=-2;i<=2;i++) {
      box(x+5*i-2,y+3,4,2,'#efcb7c');
      box(x+4*i-2,y+5,3,2,'#ad8e52');
    }
    shade(x,y+3,w+2);
    if(b.left) {
      ctx.save();
      ctx.beginPath();
      const part=open?clamp((progress-.16)/.84):progress;
      ctx.rect(x-w-3,y-h*part,w*2+6,h+3);
      ctx.clip();
    }
    const tier2=b.kind==='base'&&b.tier===2;
    ctx.drawImage(structures[b.side][tier2?'citadel':b.kind],x-32,y-65);
    if(tier2) {
      for(const d of [-1,1]) flag(x+d*18,y-46,c,t+d);
      spark(x,y-60,3,gold);
      const age=t-upgrades.get(b.id);
      if(age>=0&&age<12) for(const d of [-1,1]) for(let i=0;i<4;i++) {
        const X=x+d*(7+5*i),Y=y-8-age*3-5*i;
        line(X,Y+4,X,Y,amber,2);
        spark(X,Y,2,light);
      }
    } else if(b.kind==='base') flag(x,y-52,c,t);
    if(b.upgrade>0) {
      const p=1-b.upgrade/Pine.upgrade.time;
      bar(x,y+3,32,p,gold);
      if(open) {
        const Y=y-12-t%6;
        for(const d of [-1,1]) line(x,Y,x+4*d,Y+4,light,2);
      }
      for(const d of [-1,1]) spark(x+d*23,y-4-38*p,3,light);
    }
    if(b.left) {
      ctx.restore();
      if(open) return scaffold(b,x,y,w,h,progress,t);
      const top=y-8-Math.floor(h*progress);
      for(const a of [x-w+2,x+w-3]) {
        box(a-1,top,4,y-top,wood);
        box(a,top,1,y-top,'#efbd76');
      }
      box(x-w,top+3,2*w,4,wood);
      box(x-w,top+3,2*w,1,'#f6d192');
      box(x-w+3,top+1,6,8,c[1]);
      box(x-w+3,top+1,6,4,c[2]);
      bar(x,y+3,w*1.5|0,progress,gold);
    } else {
      if(b.training) bar(x,y+3,28,1-b.training.left/types[b.training.kind].train,c[3]);
      const hp=b.hp/(b.maxHp||spec.hp);
      if(hp<1) bar(x,y-h-(b.kind==='base'?20:5),w*1.5|0,hp,c[2]);
      if(hp<.6) for(let i=0;i<6;i++) {
        const d=(t+i*7)%31;
        box(x+w/2+Math.sin(i*14+d/7)*4,y-16-d,4,6,d<12?'#ff8d23':'#58465199');
      }
    }
  }

  const PI=Math.PI, {sin,cos}=Math;
  const mix=(a,b,t)=>a+(b-a)*t;
  const clamp=n=>Math.max(0,Math.min(1,n));
  function smooth(t) {
    t=clamp(t);
    return t*t*(3-2*t);
  }
  function position(u,dt) {
    const f=u.walk?(u.walk-dt)/u.span:0;
    return f ? [px(u.x)+(u.fromX-u.x)*16*f,px(u.y)+(u.fromY-u.y)*16*f] : [px(u.x),px(u.y)];
  }
  function line(x,y,a,b,c,w=1) {
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(x-a),Math.abs(y-b))));
    const d=w>>1;
    ctx.fillStyle=c;
    for(let i=0;i<=n;i++) ctx.fillRect(Math.round(mix(x,a,i/n))-d,Math.round(mix(y,b,i/n))-d,w,w);
  }
  function contact(x,y,target,dt) {
    const [a,b]=position(target,dt);
    const r=types[target.kind]?.r===0?6:types[target.kind]?.r?20:4;
    const k=r/Math.max(1,Math.abs(x-a),Math.abs(y-b));
    return [a+(x-a)*k,b-3+(y-b)*k];
  }

  // The log records the impact. Schedule the preceding swing or arrow flight
  // from that tick and its actual target, including automatic counterattacks.
  const actions=frames.map(()=>[]);
  function entity(f,id) {
    return f.units.find(u=>u.id===id)||f.buildings.find(b=>b.id===id)||f.creeps?.find(u=>u.id===id);
  }
  for(let i=1;i<frames.length;i++) for(const [from,to] of frames[i].hits) {
    const prev=frames[i-1], a=entity(prev,from), b=entity(prev,to);
    if(!a || !b || a.remembered || b.remembered) continue;
    const [x,y]=position(a,1), [tx,ty]=contact(x,y,b,1);
    const shot=['bow','sage','base','tower'].includes(a.kind);
    const flight=shot?Math.min(i,Math.max(1.2,Math.hypot(tx-x,ty-y)/22)):0;
    const release=i-flight;
    const f=frames[Math.floor(release)], source=entity(f,from)||a;
    const [sx,sy]=position(source,release%1);
    const wind=a.kind==='giant'||a.kind==='vanguard'?5:a.kind==='bear'?4:a.kind==='rider'?2.7:3;
    const action={from,to,kind:a.kind,tx,ty,
      sx:sx+(a.kind==='sage'?14*(Math.sign(tx-sx)||1):0),sy:sy-(a.kind==='bow'?3:a.kind==='sage'?20:16),
      wind,release,hit:i,flight,dead:!frames[i].lost?.includes(to)&&!entity(frames[i],to),side:b.side};
    for(let j=Math.max(0,Math.floor(release-wind));j<=Math.min(i+4,frames.length-1);j++) {
      // Don't reveal an archer's position before the scout sees it.
      if(j<i&&frames[j].lights){
        const shooter=entity(frames[j],from),target=entity(frames[j],to);
        if(!shooter||!target||shooter.remembered||target.remembered)continue;
      }
      actions[j].push(action);
    }
  }

  // Wind-up and impact are indexed by replay time, so scrubbing is exact.
  for(let i=1;i<frames.length;i++) for(const e of frames[i].effects||[]) {
    if(e.tick!==i) continue;
    const action={spell:e,from:e.id,tx:px(e.x),ty:px(e.y),wind:4,release:i,hit:i};
    for(let j=Math.max(0,i-4);j<Math.min(frames.length,i+4);j++) {
      if(j<i&&frames[j].lights&&!entity(frames[j],e.id))continue;
      actions[j].push(action);
    }
  }
  const repairs=[];
  if(open) for(let n=1;n<frames.length;n++) {
    const prev=frames[n-1];
    if(!prev.units.some(u=>u.order[0]==='repair')) continue;
    for(const b of frames[n].buildings) {
      if(b.left) continue;
      const old=prev.buildings.find(a=>a.id===b.id);
      if(!old||old.left||b.hp<=old.hp) continue;
      const mark={tick:n,x:px(b.x)+6,y:px(b.y)-11};
      for(let i=n;i<Math.min(n+7,frames.length);i++) (repairs[i]??=[]).push(mark);
    }
  }
  function spell(e,t,above) {
    const age=t-e.tick;
    if(age< -4||age>=12) return;
    const {skill}=e, storm=skill==='storm', cleave=skill==='cleave', healing=skill==='mend';
    const magic=storm||cleave?amber:mint, pal=colors[e.side];
    const x=px(e.x), y=px(e.y), r=Pine.spells[skill].radius*16;
    const p=clamp(age/12), a=Math.atan2(e.y-e.fromY,e.x-e.fromX);
    ctx.save();
    ctx.globalAlpha=age<0?.32+.09*(4+age):1-smooth((age-5)/7);
    if(!above) {
      if(open&&age<2) {
        const q=smooth((age+4)/4),X=px(e.fromX),Y=px(e.fromY)-13;
        const xx=mix(X,x,q),yy=mix(Y,y,q)-18*sin(q*PI);
        line(mix(X,xx,.82),mix(Y,yy,.82),xx,yy,magic,2);
        spark(xx,yy,3,light);
      }
      arc(x,y,r,r,storm||cleave?'#63302190':'#153f5ba6',3);
      arc(x,y,r,r,magic);
      for(let i=0;i<8;i++) {
        const b=i*PI/4+t*.04;
        const X=x+r*cos(b), Y=y+r*sin(b);
        box(X-2,Y-2,5,5,pal[0]);
        box(X-1,Y-1,3,3,pal[2]);
        spark(X,Y,1,magic);
      }
      if(age<0) arc(x,y,5-age*3,5-age*3,light);
      else if(cleave) {
        const q=smooth(age/5), b=a-1.8+3.6*q;
        for(let j=0;j<6;j++) {
          const f=a+j*PI/3;
          line(x,y,x+cos(f)*r*.8,y+sin(f)*r*.8,'#7e3824b5',3);
          line(x,y,x+cos(f)*r*.7,y+sin(f)*r*.7,gold);
        }
        arc(x,y,r*.85,r*.85,'#fc751c',5,b-1.9,b);
        arc(x,y,r*.88,r*.88,light,3,b-1.4,b);
      } else {
        const wave=r*(.15+.85*smooth(age/8));
        arc(x,y,wave,wave,magic,2);
        if(!storm&&!healing) {
          arc(x,y,r,r*.62,'#acfaff',2,PI,2*PI);
          arc(x,y,r*.55,r,'#ecffff99',1,PI,2*PI);
        }
      }
    } else if(age>=0) {
      if(storm) {
        for(const d of [0,1,-1]) {
          const lag=age-(d===0?0:d===1?2:4);
          if(lag<0||lag>4) continue;
          const X=x+d*.43*r,Y=y-d*.27*r;
          let prev=X;
          for(let i=0;i<8;i++) {
            const xx=X+Math.round(6*sin(i*16+Math.floor(lag)*9+d));
            line(prev,Y-i*9,xx,Y-i*9-9,'#f38827af',6);
            line(prev,Y-i*9,xx,Y-i*9-9,'#ffffcb',2);
            prev=xx;
          }
          spark(X,Y,6,'#ffffff');
        }
      } else for(let i=0;i<10;i++) {
        const b=i*PI/5, h=(p+i*.37)%1;
        const X=x+cos(b)*r*(cleave?.97:healing?.45+.35*(i%2):1);
        const Y=y+sin(b)*r*(cleave?.97:healing?.45+.35*(i%2):1);
        if(cleave) spark(X,Y-16*p,2,light);
        else if(healing) {
          line(X,Y-21+22*h,X,Y-15+22*h,'#94ffdf95',2);
          spark(X,Y-15+22*h,h>.6?3:2,'#e8fff4');
        } else {
          line(X,Y,X,Y-15*h,'#aefff780');
          spark(X,Y-15*h,2,mint);
        }
      }
    }
    ctx.restore();
  }
  function shield(u,x,y,t) {
    const r=types[u.kind].hero?15:10;
    arc(x,y-3,r,r+2,'#12638377',3,.15,PI-.15);
    arc(x,y-3,r,r+2,mint,1,.15,PI-.15);
    spark(x+Math.sin(t*.36+u.id)*r*.8,y+r-2,2,'#e5fffa');
  }

  function dust(x,y,u,phase,mounted) {
    for(let j=0;j<(mounted?4:2);j++) {
      const f=(phase/PI+j*.53)%1, dist=5+f*(mounted?14:9);
      const a=x+(u.fromX-u.x)*dist+sin(j*4+u.id)*3;
      const b=y+(u.fromY-u.y)*dist-4*f;
      box(a,b,1+Math.round((1-f)*3),2,f<.5?'#f5df9fc4':'#ffefd06b');
    }
  }
  function legs(step,lift,c) {
    for(const d of [-1,1]) {
      const x=d*(2+step*3.6), y=-1+Math.min(0,d*lift*3);
      line(d,-6,x,y,ink,3);
      box(x-1,y-1,4,2,d===1?'#553833':ink);
      box(x-1,y-2,2,1,d===1?c[3]:c[1]);
    }
  }
  // Original pixel masks, baked once per palette. The feet, shields,
  // weapons, heads of animals and tails move independently of these layers.
  const masks={
    // The field labourer is intentionally tiny. Use a larger pose in the guide.
    artisan:`
      .....#####.........
      ....#ayyyt#........
      ...#ayyytto#...##..
      ...#2332221#..#mw#.
      ..#ttttyyytt##mmd#.
      .#ooorrrrrro#msd#..
      ..#ropp#pp#p#sd#...
      ..#rtpp#pp#t##o#...
      ..##rtowwto#.##t#..
      .#to#rtoot#.#pp#o#.
      .#o#321rr10#pt#.##.
      .#o#23t22t1#r#.....
      .#t#11towto##......
      ..##pp#orro#.......
      ...#tt#r#ro#.......
      ...###ro#rr##......
      .....#######.......
    `,
    worker:`
      ..####..
      .#ttto#.
      #oooooo#
      .#spp#p#
      .#rpptt#
      .#11oo#.
      .#ttro#.
      ..#rrr#.
    `,
    vanguard:`
      ..........##.........
      .......###aw#..#.....
      ....###wwwwa###w#....
      ...#wwwwmaaayyy#.....
      .##ammmwaoyyyya##....
      #aoyysmyymwmyyoyy#...
      .#aoyssymsdsdyoyo#...
      ..##oyoyyyooyyyy##...
      ....#ys#########o#...
      ....#sy#aw##wa#yo#...
      ...##dy###oy###yo#...
      ..#aya#oo#oy#ooy#....
      .#ayyy#ssyoyoys#ay##.
      #aywoyo#122221#yayyo#
      #y2321yo#3211#oy212y#
      #o2222yo#oyayo#o211o#
      .#y11yo#dsoyo2#oyyo#.
      .#0yy0#dssddsd#s#r#..
      ..#mm#1111ya110#.#...
      ..#ds#2211oo221#.....
      ...##23210001221#....
      ...#y2210#.#012yo#...
      ..#oyo00#...#00oy#...
      ...#####.....####....
    `,
    sage:`
      ........##.........
      .......#ww#........
      ..#...#wffm#...#...
      .#f#..#fvvf#..#f#..
      .#vf###gvvg###fv#..
      ..#vfggfwwfggfv#...
      ...#gwfffffwvg#....
      ...#fmwwmggwvv#....
      ..#vvwmpppppmvg#...
      ..#vmmg#ppp#pmg#...
      ..#gmg#ptpptpmg#...
      .#vwmv##pppp#mwf#..
      .#fmv#gf#yy#fgmwf#.
      #fv##3232vf221#gv#.
      #g##32111ww1112#g#.
      .##f1100#vf#011fg#.
      .#gf21g11yy12g2mf#.
      ..#gfg#2y11y2#fg#..
      ...##213v22v31##...
      ...#221vg22gv12#...
      ..#221vgfwwfgv12#..
      .#02yvgf#ww#fgvy0#.
      .#yygff#.##.#ffgy#.
      ..###f#......#f##..
    `,
    bow:`
      .....#####...
      ...##33222#..
      ..#33222111#.
      .#322211000#.
      .#2210#####0#
      #2210#pppppp#
      #110#rp#pp#p#
      .#110#tttptt#
      ..#112322221#
      .#322211110#.
      .#22122ro11#.
      #210111oro0#.
      #10#rrorrr#..
      #0#0211y10#..
      ##.#######...
    `,
    guard:`
      ....#####......
      ..##33221#.....
      .#32221110#....
      #2110#yyy#.....
      #10##mmwww##...
      .##smwmmmmss#..
      ..#smsmssdsd#..
      ..#dssddddd##..
      ..#d#########..
      ..#ds#w##w#s#..
      ..#ds#####sd#..
      ...#dsdddsd#...
      ..##22211#ss#..
      .#sm#1110#sd#..
      .#ds#sssds##...
      ..#rrryyrr#....
      .#22111100#....
      .##########....
    `,
    giant:`
      ......######.......
      .##..#ayyyyo#..##..
      .#y##yyaaaayy##y#..
      .#ay#yyayooyy#ya#..
      ..#oyyooyooyyyo#...
      ...#ooooyooooo#....
      ...#r########r#....
      ...#o#ww##ww#y#....
      ...#yo######oy#....
      .####yaoyyoyy####..
      #322#0oyyyyo#232#..
      #3112#22111#21112#.
      #y221#s3mm3s#2211#.
      #1221#ssyysd#1110#.
      .#111#ddssdd#000#..
      ..##rrooyyoorr##...
      ...#1122yy1110#....
      ..#221100001110#...
      ..##############...
    `,
    rider:`
      ..######......
      .#332222###...
      #2211111121#..
      #110###yy##...
      .##..#mwmsd#..
      ....#mmssdsd#.
      ....#dssyyyyo#
      ....#d#######.
      ....#ds#w##w#.
      ..###dssddsd#.
      .#2332#dddd#..
      #32211#21110#.
      #21100#11yo0#.
      #10###sddd#...
      ##...#####....
    `,
    horse:`
      ............###......
      ...........#rrr##....
      ..........#roooy#....
      .........#roottto#...
      .........#roy#yyo#...
      ........#roooyoyo###.
      ..#######royoyoottt#.
      .#t#00000#ooyoorott#.
      #oo#12211#ooyor####..
      #to#32221#ooyo#......
      #oo#21111#ryy#.......
      #or#11100#roy#.......
      #or#yyyyo#roy#.......
      .#r######rrr#........
      .###########.........
    `,
    wolf:`
      ....###......
      .###mmm###...
      #mmsssmdss##.
      #ssdsdssddsm#
      #dsdddsdssmw#
      .#dssmmsmmw#.
      .##dd###ds#..
      ..###..###...
    `,
    snout:`
      .#...#....
      #s###s#...
      #smmms#...
      #dsm###...
      #ms#y#wm##
      .#mmwww###
      ..#wwmm#..
      ...####...
    `,
    bear:`
      ......#####......
      ...###ttooo##....
      .##ttoooooto##...
      #ottooottooooo#..
      #oooooorrooorrro#
      #oorooroorroooro#
      #oroorrroooorrrr#
      #roorroorrrrorrr#
      #rrrorrroorrrrr#.
      .#rrrrrrrrrrrr#..
      ..############...
    `,
    muzzle:`
      .###...###...
      #otr###otr#..
      #rootttoor#..
      .#tootooto#..
      .#o#oro#oo#..
      .#orooottt##.
      .#rooottt####
      ..#rotttt###.
      ..#rrtttt#...
      ...######....
    `
  };
  const sprites=colors.map((c,side)=>{
    const palette={'#':ink,d:'#4a536b',s:'#8d9eb7',m:'#d0e1ed',w:'#fffae5',
      f:'#74ffdf',v:'#2abfb5',g:'#256487',a:'#fff5b8',y:'#fdc950',r:'#65352b',o:'#ac632f',t:'#e19b50',p:'#ffc180',...c};
    const table={};
    for(const [name,mask] of Object.entries(masks)) {
      if((side===2)!==['wolf','snout','bear','muzzle'].includes(name)) continue;
      const rows=mask.trim().split(/\s+/);
      const img=document.createElement('canvas'), g=img.getContext('2d');
      img.width=Math.max(...rows.map(row=>row.length));
      img.height=rows.length;
      const paint=name==='worker'?{...palette,'#':'#534538',1:c[1],r:'#755a40',o:'#96734c',
        t:'#c1a279',s:'#876844',p:'#ddae79'}:palette;
      rows.forEach((row,y)=>[...row].forEach((v,x)=>{
        if(v!=='.') { g.fillStyle=paint[v]; g.fillRect(x,y,1,1); }
      }));
      table[name]=img;
    }
    return table;
  });
  function horse(u,phase,bob) {
    const gait=u.walk?1:0;
    for(let i=0;i<4;i++) {
      const a=phase+[0,2.8,.9,3.7][i], x=i%2?4:-5;
      const hoof=x+(gait?5*cos(a):i<2?-2:1);
      const y=gait?Math.min(0,sin(a))*4:0;
      const knee=(hoof+x)/2+(i%2?1:-1);
      line(x,-7+bob,knee,y-4,i<2?ink:wood,3);
      line(knee,y-4,hoof,y-1,i<2?ink:'#a6552d',2);
      box(hoof-1,y-2,3,2,ink);
    }
    ctx.translate(0,bob);
    const tail=gait?Math.round(2*sin(phase)):0;
    line(-7,-10,-13,-7+tail,ink,3);
    line(-7,-10,-13,-7+tail,wood);
    ctx.drawImage(sprites[u.side].horse,-8,-18);
    box(7,-19,2,3,ink);
    box(7,-17,1,2,'#c67539');
    line(2,-10,8,-12,ink);
    ctx.translate(-3,-10);
    box(0,-3,3,7,ink);
    box(1,-2,1,5,'#9b5429');
    box(0,3,5,2,ink);
    box(1,3,3,1,gold);
  }

  function worker(u,step,lift,bob,active,aim,wind,drive,back,hit,building) {
    for(const d of [-1,1]) {
      const x=d*(1+step*2);
      box(x-1,-3,2,3+Math.min(0,d*lift),'#5b4634');
    }
    ctx.translate(0,building?Math.round(2*drive*(1-back)-wind*(1-drive)):Math.round(bob/2));
    ctx.drawImage(sprites[u.side].worker,-4,-10);
    if(u.cargo) {
      box(-5,-6,4,5,'#68513b');
      box(-5,-6,3,3,'#ae8958');
      box(-4,-7,2,2,'#c3a06b');
      box(-5,-5,3,1,'#805c3a');
    }
    let x=2-step*2,y=-4;
    if(active) {
      const a=mix(mix(-.7,-2.1,wind),aim,drive);
      const force=drive*(1-back);
      x=2+cos(a)*(2+force*2); y=-4+sin(a)*(2+force*2);
      const r=building?5:3,tx=x+cos(a)*r, ty=y+sin(a)*r;
      line(x,y,tx,ty,wood,building?2:1);
      if(building) {
        const dx=sin(a)*2,dy=cos(a)*2;
        line(tx-dx,ty+dy,tx+dx,ty-dy,ink,3);
        line(tx-dx,ty+dy-1,tx+dx,ty-dy-1,'#c7c4ad');
        if(force>.94) spark(tx+cos(a)*2,ty+sin(a)*2,1,light);
      } else box(tx-1,ty-1,2,2,'#6c6760');
    }
    line(1,-5,x,y,'#806348',2);
    box(x-1,y-1,2,2,'#cea173');
    if(hit) box(-3,-8,6,5,'#ffe4a955');
  }

  function soldier(u,c,step) {
    const img=sprites[u.side][u.kind];
    if(u.kind==='bow') {
      line(-5,-4,-8,-11,ink,4);
      line(-5,-4,-8,-11,wood,2);
      for(const a of [-2,0,2]) {
        line(-6,-6,-9+a,-15+a,wood);
        box(-10+a,-16+a,2,4,'#ede9cf');
      }
    } else if(u.kind==='rider') {
      const tail=Math.round(-9+step);
      line(-4,-7,tail,-5,c[0],7);
      line(-4,-8,tail,-6,c[2],5);
      line(-4,-9,tail,-7,c[3]);
    } else {
      const tail=-8+step*2;
      line(-4,-10,tail,-5,c[0],5);
      line(-4,-10,tail,-5,c[2],3);
    }
    ctx.drawImage(img,-Math.floor(img.width/2),-img.height-2);
    if(u.kind==='guard') {
      const x=-5+Math.round(step);
      for(let i=-5;i<=5;i++) {
        const h=12-Math.abs(i);
        box(x+i,-12,1,h,ink);
        if(Math.abs(i)<5) box(x+i,-11,1,h-2,'#e2f4ff');
        if(Math.abs(i)<4) box(x+i,-10,1,h-4,i<0?c[2]:c[1]);
      }
      box(x,-10,1,6,light);
      box(x-2,-9,5,1,light);
    } else if(u.kind==='giant') {
      // Wide brass pauldrons and a clenched gauntlet instead of a shield.
      const x=-9+Math.round(step);
      box(x-3,-14,10,8,ink);
      box(x-2,-13,8,6,c[1]);
      box(x-2,-13,6,5,c[2]);
      box(x-2,-13,8,2,gold);
      box(x-1,-10,2,2,light);
      box(x,-8,6,6,ink);
      box(x+1,-7,4,4,'#8b909f');
      box(x+1,-6,4,1,'#edeeee');
      box(x+2,-7,1,4,'#5e656e');
    }

  }

  function beast(u,x,y,phase,start,t,action,hit) {
    const bear=u.kind==='bear', img=sprites[2], c=bear?'#87502f':'#8092a7';
    const face=Math.sign(action?.tx-x)||Math.sign(start);
    const age=action?t-action.release:-100;
    const wind=smooth(1+age/(bear?4:2.5)), snap=smooth(1+age/1.1);
    const drive=snap*(1-smooth((age-.3)/(bear?3:2)));
    const load=wind*(1-snap);
    const pace=u.walk?1:0, gait=sin(phase)*pace;
    const bob=Math.round(pace?-Math.abs(gait)*(bear?1.5:2):.6*sin(t*.35+u.id));
    const dx=action?clamp(Math.abs(action.tx-x)/8):1;
    const dy=action?Math.sign(action.ty-y)*clamp(Math.abs(action.ty-y)/8):0;
    const push=Math.round(((bear?2:4)*drive-2*load)*dx)-(hit?1:0);
    const rise=Math.round(bob+3*dy*drive-(bear?3*load:drive));
    shade(x,y+6,bear?10:7);
    ctx.save();
    ctx.translate(Math.round(x)+face*push,Math.round(y)+6);
    ctx.scale(face,1);
    if(!bear) {
      line(-5,-8+rise,-11,-5+2*gait,ink,4);
      line(-5,-8+rise,-11,-5+2*gait,c,2);
      box(-13,-6+2*gait,2,2,'#e0dfd4');
    }
    for(let j=0;j<4;j++) {
      const a=phase+[0,3,.9,3.9][j];
      const hip=j%2?4:-5, leg=hip+(pace?cos(a)*3:j<2?-1:1);
      const bottom=pace?Math.min(0,sin(a))*3:0;
      if(bear&&j===3&&wind>0) continue;
      line(hip,-6+rise,leg,bottom-1,j<2?ink:c,bear?4:2);
      box(leg-1,bottom-2,bear?4:3,2,ink);
    }
    ctx.translate(0,rise);
    ctx.drawImage(img[u.kind],bear?-9:-7,bear?-14:-11);
    const head=(bear?1:3)+Math.round(2*drive-load);
    const chin=Math.round((bear?-16:-13)+dy*drive*2);
    ctx.drawImage(bear?img.muzzle:img.snout,head,chin);
    if(bear&&wind>0) {
      const pawX=6+7*drive, pawY=-1-13*load-7*drive+dy*5*drive;
      line(3,-8,pawX,pawY,ink,6);
      line(3,-8,pawX,pawY,'#a75c2e',4);
      if(drive>.3) for(const a of [-2,0,2]) line(pawX,pawY+a,pawX+3,pawY+a+1,light);
    } else if(!bear&&drive>.4) {
      box(head+6,chin+6,4,2,ink);
      box(head+7,chin+5,1,2,'#fffcea');
    }
    if(hit) box(-5,-10,11,6,'#f7d59052');
    ctx.restore();
    const hp=u.hp/(types[u.kind]||Pine.types[u.kind]).hp;
    if(hp<1&&(action||hit||hp<.5)) health(x,y-(bear?14:11),bear?12:8,hp,'#ecc279');
  }

  function bow(step,angle,dt) {
    const draw=smooth((dt+3)/2.6)*(1-smooth(dt/.65));
    const turn=smooth((dt+3)/2)*(1-smooth((dt-.6)/1.8));
    const a=mix(-.1,angle,turn);
    const dx=cos(a), dy=sin(a);
    const x=dx*(7+draw*2)-step, y=dy*(7+draw*2);
    const grip=2+draw*7, sx=x-grip*dx, sy=y-grip*dy;
    for(const d of [-8,8]) {
      const bx=x-d*dy-2*dx, by=y+d*dx-2*dy;
      line(bx,by,sx,sy,light);
      line(bx,by,x,y,ink,3);
      line(bx,by,x,y,'#ffb54e');
    }
    line(1,1,x,y,wood,2);
    box(x-1,y-1,3,3,'#ffd99e');
    if(dt<=0 || dt>2) line(sx,sy,x+dx*4,y+dy*4,ink);
    box(sx-1,sy-1,3,3,'#ffd99e');
  }
  function weapon(kind,step,c,dt,aim,reach,wind,drive,back) {
    const rider=kind==='rider', hammer=kind==='giant';
    const idle=(rider?-.42:-.88)-step*.32;
    const up=rider?-.24:Math.min(-1.94,aim-1.95);
    const follow=(rider?0:hammer?.24:.63)*smooth(dt/.75);
    const a=mix(mix(mix(idle,up,wind),aim+follow,drive),idle,back);
    const active=drive*(1-back);
    const dx=cos(a), dy=sin(a);
    const range=mix((rider?19:hammer?14:11)+step*2,reach,active);
    const x=dx*range, y=dy*range;
    const grip=rider?range-11:Math.min(range-3,4);
    const gx=grip*dx, gy=grip*dy;
    line(0,0,gx,gy,ink,3);
    if(rider) {
      line(gx-6*dx,gy-6*dy,x,y,wood,3);
      line(gx-6*dx,gy-6*dy,x,y,'#ffcb73');
      line(x-dx*4,y-dy*4,x,y,light,2);
      for(let j=0;j<7;j++) {
        box(x-dx*5-j,y-dy*5,1,6-j*.6|0,c[1]);
        box(x-dx*5-j,y-dy*5,1,4-j*.4|0,c[2]);
      }
    } else if(hammer) {
      line(0,0,x,y,wood,3);
      line(0,0,x,y,'#efbc66');
      const d=5;
      line(x-d*dy,y+d*dx,x+d*dy,y-d*dx,ink,8);
      line(x-d*dy,y+d*dx,x+d*dy,y-d*dx,'#70798d',6);
      line(x-d*dy,y+d*dx,x+d*dy,y-d*dx,'#c1c8d0',4);
      line(x-2*dx,y-2*dy,x+2*dx,y+2*dy,gold,4);
      line(x-d*dy+dx,y+d*dx+dy,x+d*dy+dx,y-d*dx+dy,light);
    } else {
      if(dt> -1.1 && dt<.85) {
        for(let j=0;j<12;j++) {
          const b=a-j*.12;
          box((range+1)*cos(b),(range+1)*sin(b),2,2,j<6?'#fff6ce':'#fff6ce84');
        }
      }
      line(gx,gy,x,y,ink,4);
      line(gx,gy,x,y,'#d3f7ff',2);
      line(gx-3*dy,gy+3*dx,gx+3*dy,gy-3*dx,gold,2);
    }
    box(gx-1,gy-1,3,3,'#fbc489');
  }
  const amber='#ffb321', mint='#5afbd7';
  function spark(x,y,r,c) {
    box(x-r,y,2*r+1,1,c);
    box(x,y-r,1,2*r+1,c);
    box(x,y,1,1,'#fff');
  }
  function arc(x,y,w,h,c,size=1,a=0,b=PI*2) {
    const count=Math.max(1,Math.ceil(Math.max(w,h)*(b-a)/size*1.4));
    ctx.fillStyle=c;
    for(let j=0;j<=count;j++) {
      const t=mix(a,b,j/count);
      ctx.fillRect(Math.round(x+cos(t)*w)-(size>>1),Math.round(y+sin(t)*h)-(size>>1),size,size);
    }
  }

  // Draw a permanent battle ring under each hero before the fighters.
  // The centre colour remains visible behind a moving crowd.
  function aura(u,x,y,t) {
    const mage=u.kind==='sage', c=mage?mint:amber, dir=mage?-1:1;
    const rim=mage?'#123a50':'#793318', r=15+sin(t*.32)*.7;
    y+=5;
    arc(x,y,r,6,rim,4);
    arc(x,y,r,6,c,2);
    arc(x,y,11,4,colors[u.side][2],2);
    for(let i=0;i<4;i++) {
      const a=i*PI/2+dir*t*.085;
      const X=x+cos(a)*r, Y=y+sin(a)*6;
      if(mage) {
        spark(X,Y,3,rim);
        spark(X,Y,2,'#f2ffff');
      } else {
        line(X,Y,X+cos(a)*3,Y+sin(a)*2,rim,4);
        line(X,Y,X+cos(a)*3,Y+sin(a)*2,light,2);
      }
    }
    const age=t-u.levelTick;
    if(age>=0&&age<12) {
      ctx.save();
      ctx.globalAlpha=1-age/12;
      arc(x,y,16+age*1.4,7+age*.5,light,2);
      for(const d of [-1,1]) for(let j=0;j<3;j++) {
        const X=x+d*(11+j*3), Y=y-(age*3.6+j*5)%37;
        line(X,Y,X,Y+6,c,2);
        spark(X,Y,2,'#fff');
      }
      ctx.restore();
    }
  }
  const digits=['','010110010010111','111001111100111','111001111001111','101101111001001','111100111001111'];
  function badge(u,x,y,t,heroes,labels) {
    const mage=u.kind==='sage', c=mage?mint:amber;
    const level=Math.max(1,Math.min(5,u.level||1)), fill=colors[u.side];
    const mana=u.maxMana>0&&Number.isFinite(u.mana);
    // A front rank's tag must never cover the face of the hero behind it.
    let top=Math.max(5,y-(mage?33:30));
    const clear=(X,Y)=>X>13&&X<field.width-(mana?19:12)&&Y<field.height-5&&
      !heroes.some(([v,a,b])=>u!==v&&Math.abs(a-X)<22&&Y>=b-27&&Y<=b+5)&&
      !labels.some(([a,b])=>Math.abs(a-X)<(mana?32:25)&&Math.abs(b-Y)<11);
    if(!clear(x,top)) {
      for(const [X,Y] of [[x,y+19],[x+24,top],[x-24,top],[x+24,y+19],[x-24,y+19]]) {
        if(clear(X,Y)) { x=X; top=Y; break; }
      }
    }
    x=Math.max(13,Math.min(field.width-(mana?19:12),x));
    top=Math.min(field.height-6,top);
    labels.push([x,top]);
    const age=t-u.levelTick;
    const hp=clamp(u.hp/(u.maxHp||types[u.kind].hp));
    const life=hp>.5?'#40d85c':hp>.25?'#ffca34':'#ff503b';
    if(mana) {
      const end=Math.ceil(21*clamp(u.mana/u.maxMana));
      box(x-11,top-5,27,10,ink);
      box(x-6,top-4,21,4,'#362836');
      box(x-6,top-4,Math.ceil(21*hp),4,life);
      box(x-6,top-4,Math.ceil(21*hp),1,'#ffffc285');
      box(x-6,top+1,21,3,'#122452');
      const cast=frames[Math.floor(t)].effects?.find(e=>e.id===u.id&&t-e.tick<6);
      if(cast) {
        const fade=1-(t-cast.tick)/6;
        const cost=Pine.spells[cast.skill].mana;
        const flash=Math.min(21-end,Math.ceil(21*cost/u.maxMana*fade));
        box(x-6+end,top+1,flash,3,'#96e5ff');
      }
      box(x-6,top+1,end,3,'#0653ff');
      box(x-6,top+1,end,1,'#68eaff');
      box(x+14,top+1,5,5,ink);
      box(x+15,top,3,2,ink);
      box(x+15,top+2,3,3,'#248bff');
      box(x+16,top+1,1,3,'#a1f8ff');
    } else {
      box(x-11,top-3,23,6,ink);
      box(x-6,top-2,17,4,'#362836');
      box(x-6,top-1,Math.ceil(17*hp),2,life);
    }
    box(x-13,top-5,9,10,ink);
    box(x-12,top-4,7,8,fill[1]);
    box(x-12,top-4,7,1,age>=0&&age<8?light:fill[3]);
    box(x-12,top+3,7,1,fill[2]);
    for(let i=0;i<15;i++) if(digits[level][i]==='1') box(x-10+i%3,top-3+Math.floor(i/3),1,1,'#fff');
    if(age>=0&&age<10) {
      const Y=top-6-age;
      for(const d of [-1,1]) line(x,Y,x+d*3,Y+3,light,2);
      spark(x-10,Y+3,2,c);
    }
  }

  // The sword follows a circular swing. The floating caster plants neither
  // foot and channels a little of the staff crystal into each projectile.
  function hero(u,c,step,t,dt,aim,wind,drive,back,hit) {
    const mage=u.kind==='sage', img=sprites[u.side][u.kind];
    const swing=drive*(1-back), load=wind*(1-drive), wave=sin(t*.55+u.id);
    if(mage) {
      ctx.translate(0,Math.round(-3+sin(t*.42)*1.5-load*2));
      for(const d of [-1,1]) {
        const x=10*d, y=-6-2*d*wave;
        line(d*5,-12,x,y,c[0],5);
        line(d*5,-12,x,y,c[2],3);
        line(x,y,x+d*2,y-4,mint,2);
      }
    } else {
      // Trailing cloth has a notched hem and two broad folds in team colour.
      for(let i=0;i<14;i++) {
        const top=-16+Math.round(i*.48+.9*sin(t*.5+i*.45)+step*1.1);
        const bottom=-2-Math.round(i*.22+.9*sin(t*.5+i*.45)+(i>11?1:0));
        const x=-5-i;
        box(x,top-1,1,bottom-top+3,c[0]);
        box(x,top,1,bottom-top,i%7<2?c[1]:c[2]);
        box(x,top,1,1,c[3]);
        box(x,bottom,1,1,gold);
      }
    }
    ctx.drawImage(img,-Math.floor(img.width/2),-img.height-2);
    if(hit) box(-7,-20,15,14,'#fff0b564');
    if(mage) {
      const X=11+3*swing, Y=-23-4*load+3*swing+wave;
      line(8,-4,X,Y,ink,4);
      line(8,-4,X,Y,gold,2);
      line(3,-10,10,-14-swing*2,ink,4);
      line(3,-10,10,-14-swing*2,c[2],2);
      box(7,-13-swing*2,3,2,gold);
      box(9,-15-swing*2,3,3,'#ffd8ad');
      for(const d of [-1,1]) {
        line(X,Y+4,X+d*4,Y,ink,3);
        line(X,Y+4,X+d*4,Y,gold);
      }
      for(let j=-5;j<=4;j++) {
        const w=3-Math.floor(Math.abs(j)*.6);
        box(X-w-1,Y+j-2,w*2+3,1,'#144254');
        box(X-w,Y+j-2,w*2+1,1,j>0?'#139c9a':mint);
      }
      spark(X-1,Y-3,1+Math.round(2*load),'#fff');
    } else {
      const rest=-.94-step*.08;
      const a=mix(mix(rest,-1.37,load),aim+.7*smooth(dt),swing);
      const dx=cos(a),dy=sin(a);
      const x=7+load+2*swing,y=-10-3*load+2*swing;
      const X=x+dx*18,Y=y+dy*18;
      if(dt>-.8&&dt<1.1) for(let i=0;i<13;i++) {
        const f=a-i*.11;
        box(x+17*cos(f),y+17*sin(f),2,2,i<6?light:'#ffc64399');
      }
      line(3,-11,x,y,ink,5);
      line(x-4*dx,y-4*dy,X,Y,ink,4);
      line(x+3*dx,y+3*dy,X-3*dx,Y-3*dy,ink,7);
      line(x+3*dx,y+3*dy,X-2*dx,Y-2*dy,'#eefaff',5);
      line(x+5*dx-dy,y+5*dy+dx,X-3*dx-dy,Y-3*dy+dx,'#849bbe',2);
      line(x+4*dx,y+4*dy,X,Y,light,2);
      line(x+5*dx,y+5*dy,X-5*dx,Y-5*dy,amber);
      line(x-5*dy,y+5*dx,x+5*dy,y-5*dx,ink,4);
      line(x-5*dy,y+5*dx,x+5*dy,y-5*dx,gold,2);
      box(x-1,y-1,3,3,c[2]);
    }
  }

  function unit(u,x,y,i,t,byId,action,hit) {
    const c=colors[u.side], spec=types[u.kind]||Pine.types[u.kind], n=Math.floor(t);
    const workerUnit=u.kind==='worker', mounted=u.kind==='rider', heavy=u.kind==='giant';
    const start=i<0?(u.side===1?-1:1):gait[n][i*2], speed=i<0?0:gait[n][i*2+1];
    const phase=(Math.abs(start)+speed*(t-n))*2*PI/(mounted?32:workerUnit?16:22);
    if(u.side===2) return beast(u,x,y,phase,start,t,action,hit);
    const step=u.walk?cos(phase):0, lift=u.walk?sin(phase):0;
    const target=workerUnit && byId.get(u.order[1]);
    const repair=target&&u.order[0]==='repair';
    const building=!u.walk&&target&&(repair?(frames[n].teams?.[u.side]?.gold??1)>0:
      u.order[0]==='build'&&target.builders!==0)&&
      Math.max(Math.abs(u.x-target.x),Math.abs(u.y-target.y))<=types[target.kind].r+1;
    const working=building||(!u.walk&&target&&u.order[0]==='mine'&&u.work);
    let tx,ty,dt=-100,span=3;
    if(action) {
      tx=action.tx;
      ty=action.ty;
      dt=t-action.release;
      span=action.wind;
    } else if(working) {
      [tx,ty]=contact(x,y,target,0);
      dt=((u.work?u.work+t-n:t+u.id)+5.5)%7-3.5;
    }
    const wind=smooth((dt+span)/(.64*span));
    const drive=smooth(1+dt/(span*.42));
    const back=smooth((dt-.55)/(heavy?3.2:2.25));
    const face=Math.sign(tx-x)||Math.sign(start);
    const bowman=u.kind==='bow'||u.kind==='sage';
    const facing=tx===undefined?1:clamp(Math.abs(tx-x)/10);
    const push=bowman?0:Math.round(mix(-2*wind,mounted?4:2,drive)*(1-back)*facing);
    const bob=(mounted?Math.round(lift*1.6):Math.round(-Math.abs(lift)*2))
      +Math.round((heavy?3:1)*(wind-drive)*(1-back));
    const recoil=hit?1:0;
    const ox=Math.round(x)+(push-recoil)*face, oy=Math.round(y)+6;
    shade(x,oy,workerUnit?4:mounted?10:7);
    if(u.walk&&!workerUnit) dust(x,oy,u,phase,mounted);
    ctx.save();
    ctx.translate(ox,oy);
    ctx.scale(face,1);
    if(workerUnit) {
      const aim=tx===undefined?0:Math.atan2(ty-oy+4,Math.abs(tx-ox));
      worker(u,step,lift,bob,working||action,aim,wind,drive,back,hit,open&&building);
      ctx.restore();
      if(working&&dt>=0&&dt<.7) box(tx,ty,1,1,'#deb96c');
      if(u.hp<spec.hp&&(hit||u.hp<spec.hp*.5)) health(x,oy-13,6,u.hp/spec.hp,c[3]);
      return;
    }
    if(spec.hero) {
      if(u.kind==='vanguard') legs(step,lift,c);
      ctx.translate(0,bob);
      const angle=tx===undefined?0:Math.atan2(ty-oy+9,Math.abs(tx-ox));
      hero(u,c,step,t,dt,angle,wind,drive,back,hit);
      ctx.restore();
      return;
    }
    if(mounted) horse(u,phase,bob);
    else {
      legs(step,lift,c);
      ctx.translate(0,bob);
    }
    soldier(u,c,step);
    if(hit) box(-4,-12,9,9,'#ffe4a958');
    const sx=mounted?4:Math.round((4-step*1.5)*facing), sy=-8;
    ctx.translate(sx,sy);
    const dx=tx===undefined?10:(tx-ox)*face-sx+(mounted?3:0);
    const dy=ty===undefined?0:ty-oy-sy-bob+(mounted?10:0);
    const aim=Math.atan2(dy,dx);
    if(bowman) bow(step,aim,dt);
    else weapon(u.kind,step,c,dt,aim,Math.hypot(dx,dy),wind,drive,back);
    ctx.restore();
    if(u.hp<spec.hp) health(x,oy-(mounted?31:heavy?25:23),12,u.hp/spec.hp,c[3]);
  }

  function effects(events,t) {
    const struck=new Set();
    for(const e of events) {
      if(e.spell) continue;
      const {tx,ty,sx,sy,flight,dead,kind}=e, age=t-e.hit;
      if(age<0) {
        if(!flight || age< -flight) continue;
        const p=(t-e.release)/flight;
        const dx=tx-sx, dy=ty-sy, arc=flight*2.4;
        const x=sx+dx*p, y=sy+dy*p-4*arc*p*(1-p);
        const a=Math.atan2(dy+4*arc*(2*p-1),dx);
        if(kind==='sage') {
          line(x-11*cos(a),y-11*sin(a),x,y,'#24667eaa',4);
          line(x-9*cos(a),y-9*sin(a),x,y,mint,2);
          spark(x,y,3,'#efffff');
          continue;
        }
        line(x-9*cos(a),y-9*sin(a),x,y,ink,2);
        line(x-8*cos(a),y-8*sin(a),x,y,'#ffc85e');
        box(x-1,y-1,2,2,light);
      } else if(!struck.has(e.to)) {
        struck.add(e.to);
        const heavy=kind==='giant'||kind==='bear';
        if(age<.85) {
          box(tx-3,ty-1,7,2,light);
          box(tx-1,ty-3,2,7,light);
        }
        if(age>(dead?4:heavy?3:2)) continue;
        const r=age*(dead?4:3);
        for(let j=0;j<(dead?9:heavy?7:4);j++) {
          const color=j%2?light:dead?colors[e.side][2]:gold;
          box(tx+cos(j*4)*r,ty+sin(j*4)*r-3*age+age*age,2,2,color);
          if(heavy) box(tx+cos(j*4)*r*1.8,ty+9+sin(j*4)*r*.55,3,2,'#e3c37eae');
        }
      }
    }
  }
  // The dark layer is cached at four pixels per tile. Only observed actors
  // are ever passed to this renderer, even on the soft outer edge of a disc.
  const mist=document.createElement('canvas');
  mist.width=field.width/4; mist.height=field.height/4;
  const mask=mist.getContext('2d'),discs=new Map();
  let masked=-1;
  function fog(s) {
    if(!s.lights)return;
    if(masked!==s.tick) {
      masked=s.tick;
      mask.globalCompositeOperation='copy';
      mask.fillStyle='#091526c7';
      mask.fillRect(0,0,mist.width,mist.height);
      mask.globalCompositeOperation='destination-out';
      for(const l of s.lights) {
        const r=l.r*4+4;
        if(!discs.has(r)) {
          const d=document.createElement('canvas');
          d.width=d.height=r*2;
          const dc=d.getContext('2d'),g=dc.createRadialGradient(r,r,Math.max(0,r-12),r,r,r);
          g.addColorStop(0,'#000');g.addColorStop(.48,'#000d');g.addColorStop(1,'#0000');
          dc.fillStyle=g;
          dc.fillRect(0,0,r*2,r*2);
          discs.set(r,d);
        }
        mask.drawImage(discs.get(r),l.x*4+2-r,l.y*4+2-r);
      }
    }
    ctx.drawImage(mist,0,0,field.width,field.height);
  }
  function beacon(f,t) {
    const x=px(f.x),y=px(f.y),lit=f.owner>=0,team=colors[lit?f.owner:2];
    const pulse=Math.round(5+sin(t*.63)*2);
    shade(x,y+5,12);
    arc(x,y+1,16,11,lit?team[1]:'#6b5842',3);
    arc(x,y,16,11,lit?team[3]:'#f7e6b3',1);
    // Three stone courses and a bronze bowl with two armoured supports.
    box(x-8,y+1,17,5,ink);box(x-7,y,15,4,'#695d59');box(x-7,y,15,2,'#c9bc99');
    box(x-5,y-13,11,14,ink);box(x-4,y-12,9,13,'#786656');
    box(x-4,y-12,5,13,'#af9777');
    for(let j=0;j<3;j++)box(x-4,y-3-j*4,9,1,ink);
    for(const d of [-1,1]) {
      box(x+d*6-1,y-17,3,17,ink);
      box(x+d*6,y-16,1,15,'#e2b867');
      box(x+d*6-1,y-14,3,2,wood);
    }
    box(x-7,y-16,15,4,ink);box(x-8,y-18,17,4,ink);
    box(x-7,y-17,15,2,'#a66a36');box(x-7,y-17,15,1,'#fad089');
    box(x-3,y-11,7,10,ink);box(x-2,y-10,5,8,lit?team[2]:'#e8dcb5');
    if(lit) {
      flag(x+7,y-15,team,t);
      const glow=ctx.createRadialGradient(x,y-20,1,x,y-20,14+pulse);
      glow.addColorStop(0,'#ffe18d9e');glow.addColorStop(1,'#ffa63800');
      ctx.fillStyle=glow;ctx.fillRect(x-23,y-43,46,46);
      for(let i=-2;i<=2;i++) {
        const h=6+pulse-2*Math.abs(i)+Math.round(3*sin(t*.86+i));
        box(x+2*i,y-18-h,3,h,'#d64a23');box(x+2*i,y-15-h,2,h-3,'#ff9825');
        box(x+2*i,y-16-Math.floor(h*.65),2,Math.floor(h*.65)-2,'#ffe777');
      }
      box(x-2,y-22,4,4,'#fffac9');
      for(let k=0;k<4;k++)box(x+sin(t*.27+k*2)*4,y-25-(t*1.4+k*7)%13,1,2,light);
    } else {
      box(x-4,y-19,9,1,ink);
      const h=y-26+sin(t*.28);
      for(let i=-4;i<=4;i++)box(x-(4-Math.abs(i)),h+i,9-2*Math.abs(i),1,ink);
      for(let i=-3;i<=3;i++)box(x-(3-Math.abs(i)),h+i,7-2*Math.abs(i),1,'#ffdf8a');
      box(x-1,h-1,3,3,'#805230');
    }
    if(f.progress||f.contested) {
      const color=f.contested?'#ffb348':colors[f.taking][2];
      bar(x,y+15,28,f.progress/40,color);
      for(let i=0;i<4;i++){
        const a=t*.045+i*PI/2;
        arc(x,y,21,14,color,2,a,a+.8);
      }
      if(f.contested)for(const i of [-1,1]) {
        line(x+i*4,y-38,x-i*4,y-30,ink,4);
        line(x+i*4,y-38,x-i*4,y-30,light,2);
      }
    }
  }
  function portal(e,t,above) {
    const a=e.outcome==='arrived',age=t-e.end;
    const c=e.outcome==='broken'?'#ffc17a':colors[e.side][3];
    const n=e.outcome?1-age/10:(t-e.tick+1)/(e.end-e.tick+1);
    const x=px(a?e.toX:e.x),y=px(a?e.toY:e.y);
    const r=a?45+age*1.9:26+7*cos(t*.31);
    ctx.save();
    ctx.globalAlpha=e.outcome?clamp(n):.88;
    if(!above) {
      arc(x,y,r,r*.56,'#213051',4);
      arc(x,y,r,r*.56,c,2);
      arc(x,y,r+4,r*.56+3,light,2,-PI/2,-PI/2+n*PI*2);
    } else {
      for(let i=0;i<12;i++){
        const k=i*PI/6+t*.18,dist=r*(.81+sin(i*7)*.15);
        const X=x+cos(k)*dist,Y=y+sin(k)*dist*.53-(t*2.1+i*5)%29;
        line(X,Y,X,Y+4+(e.outcome?9:0),c,1);
        if(i%3===0)spark(X,Y,2,light);
      }
      if(!e.outcome)bar(x,y+18,32,clamp(n),c);
    }
    ctx.restore();
  }
  function weather(s,t) {
    if(!s.beacons)return;
    const snow=s.size==='large',leaves=s.size==='medium';
    const count=snow?600:leaves?115:72;
    for(let i=0;i<count;i++) {
      const x=(i*329.89+t*(snow?.48:.21)+8*sin(i*7+t*.046)+16)%field.width;
      const y=(i*521.23+t*(snow?.65:leaves?.35:.05)+14*sin(i*4+t*.024)+18)%field.height;
      if(snow)box(x,y,i%3?1:2,2,i%3?'#ffffffaf':'#ffffffd0');
      else if(leaves) {
        box(x,y,2,1,'#c4722bb5');box(x+1,y+cos(t*.43+i),2,1,'#ffdd789f');
      } else if(sin(t*.13+i)>.4)box(x,y,1,2,'#fffeaba1');
    }
  }
  function draw(time) {
    const n=Math.floor(time), s=frames[n];
    groundAt(n);
    for(const [x,y,w] of water) {
      const z=(time*.24+x)%5;
      box(x,y+z-2,w,1,z<2?'#b4fbe196':'#63dfda6b');
    }
    const byId=new Map();
    for(const m of s.mines) { byId.set(m.id,m); mine(m,time); }
    for(const b of s.buildings) if(b.remembered) building({...b,hp:types[b.kind].hp,left:0},0);
    fog(s);
    for(const f of s.beacons||[])beacon(f,time);
    for(const u of s.units) if(u.order[0]==='place') {
      const [,kind,x,y]=u.order, c=colors[u.side][2], r=types[kind].r===0?7:23;
      for(const i of [-r,r]) for(const j of [-r,r]) {
        box(px(x)+i-(i>0?5:0),px(y)+j,7,2,c);
        box(px(x)+i,px(y)+j-(j>0?5:0),2,7,c);
      }
    }
    for(const b of s.buildings) byId.set(b.id,b);
    for(const b of [...s.buildings].sort((a,b)=>a.y-b.y)) if(!b.remembered)building(b,time);
    for(const e of s.portals||[])portal(e,time,false);
    const events=actions[n], attacking=new Map(), hurt=new Set();
    for(const e of events) {
      if(e.spell&&time<e.hit) spell(e.spell,time,false);
      if(time>=e.release-e.wind && time<e.release+4) attacking.set(e.from,e);
      if(!e.spell&&time>=e.hit&&time<e.hit+.8) hurt.add(e.to);
    }
    const units=s.units.map((u,i)=>[u,...position(u,time-n),i]);
    if(s.creeps) for(const u of s.creeps) units.push([u,...position(u,time-n),units.length]);
    units.sort((a,b)=>a[2]-b[2]);
    for(const e of s.effects||[]) spell(e,time,false);
    const heroes=s.effects?units.filter(([u])=>types[u.kind].hero):[];
    for(const [u,x,y] of heroes) aura(u,x,y,time);
    for(const [u,x,y,i] of units) {
      unit(u,x,y,i,time,byId,attacking.get(u.id),hurt.has(u.id));
      if(u.shield) shield(u,x,y,time);
      const a=time-u.restTick;
      if(a>=0&&a<7) {
        box(x+6,y-12-a,5,1,'#15523c');box(x+8,y-14-a,1,5,'#15523c');
        box(x+6,y-13-a,5,1,'#80ffaa');box(x+8,y-15-a,1,5,'#80ffaa');
      }
    }
    effects(events,time);
    for(const repair of repairs[n]||[]) {
      const age=time-repair.tick;
      const X=repair.x,Y=repair.y-age*1.6;
      box(X-3,Y-1,7,3,'#174832');
      box(X-1,Y-3,3,7,'#174832');
      spark(X,Y,3,'#80ffab');
    }
    for(const e of s.effects||[]) spell(e,time,true);
    for(const e of s.portals||[])portal(e,time,true);
    weather(s,time);
    const labels=[];
    for(const [u,x,y] of heroes) badge(u,x,y,time,heroes,labels);
  }
  // Site navigation reuses the exact sprites and weapons from this match.
  // Cache the native pixels once; callers may choose any backing resolution.
  const icons=new Map();
  function icon(dest,kind,side=0,tier=1) {
    const neutral=kind==='wolf'||kind==='bear';
    side=kind==='beacon'&&side<0?-1:neutral?2:side===1?1:0;
    const key=kind+'-'+side+'-'+tier;
    if(!icons.has(key)) {
      const image=document.createElement('canvas');
      image.width=image.height=80;
      const tmp=image.getContext('2d',{willReadFrequently:true});
      ctx=tmp;
      try {
        if(kind==='beacon')beacon({x:2,y:2,owner:side},4);
        else if(kind==='mine') mine({id:0,gold:1,x:2,y:2},5);
        else if(kind==='worker') tmp.drawImage(sprites[side].artisan,31,31);
        else if(structures[side]?.[kind]) {
          const keep=kind==='base'&&tier===2;
          ctx.drawImage(structures[side][keep?'citadel':kind],8,6);
          if(keep) for(const d of [-1,1]) flag(40+d*18,25,colors[side],3);
          else if(kind==='base') flag(40,19,colors[side],3);
        } else {
          const u={id:1,kind,side,order:['hold'],hp:Pine.types[kind].hp};
          if(Pine.types[kind].hero) aura(u,40,48,3);
          unit(u,40,48,-1,0,new Map());
        }
      } finally { ctx=screen; }
      const data=tmp.getImageData(0,0,80,80).data;
      let l=79,r=0,a=79,b=0;
      for(let i=0;i<6400;i++) if(data[i*4+3]) {
        const x=i%80,y=i/80|0;
        l=Math.min(l,x); r=Math.max(r,x);
        a=Math.min(a,y); b=Math.max(b,y);
      }
      icons.set(key,{image,l,a,w:r-l+1,h:b-a+1});
    }
    const {image,l,a,w,h}=icons.get(key),g=dest.getContext('2d');
    const W=dest.width,H=dest.height,k=Math.min(W/(w+1),H/(h+1));
    g.clearRect(0,0,W,H);
    g.imageSmoothingEnabled=false;
    g.drawImage(image,l,a,w,h,Math.round((W-w*k)/2),Math.round((H-h*k)/2),Math.round(w*k),Math.round(h*k));
  }
  draw.icon=icon;
  return draw;
}
