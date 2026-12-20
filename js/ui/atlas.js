'use strict';

// Hand-set skylines for the three battlefields. Use the engine's seeded
// random stream for brush texture so resizing never changes a silhouette.
function drawAtlas(canvas,biome) {
  const ctx=canvas.getContext('2d'), r=new RNG(75+biome);
  const w=canvas.width=76,h=canvas.height=42;
  const box=(x,y,width,height,c)=>{
    ctx.fillStyle=c;
    ctx.fillRect(Math.floor(x),Math.floor(y),width,height);
  };
  const line=(y,c)=>box(0,y,w,h-y,c);
  const skies=[
    ['#55a7a0','#96d58a','#ffea8c','#fff4b7','#65a461','#377359','#264e41'],
    ['#2b84aa','#5fc8da','#a6eff1','#f6f2ce','#59979e','#246577','#1a5160'],
    ['#687cb3','#97accb','#f4cac1','#fff4da','#9583a2','#575f8a','#323b64']
  ];
  const [sky,light,haze,snow,far,mid,dark]=skies[biome];
  line(0,sky);line(4,light);line(10,haze);
  for(let i=0;i<12;i++) {
    const x=r.int(w),y=r.int(9);
    box(x,y,r.range(6,18),1,snow);
    box(x+2,y-1,r.range(3,8),1,snow);
  }
  function ridge(coords,c,face,peaks=false) {
    let noise=0;
    for(let i=0;i<coords.length-2;i+=2) {
      const a=coords[i],b=coords[i+1],d=coords[i+2],e=coords[i+3];
      for(let x=a;x<d;x++) {
        noise=(noise+r.range(-1,1))*.65;
        const top=Math.floor(b+(e-b)*(x-a)/(d-a)+noise);
        box(x,top,1,h-top,c);
        if(face) box(x,top,1,b>e?r.range(4,9):r.range(0,2),face);
        if(peaks&&top<11) box(x,top,1,r.range(0,3)+Math.floor((11-top)/2),snow);
      }
    }
  }
  function pine(x,y,n,shade,c,glint) {
    box(x,y-n,1,n,shade);
    for(let i=1;i<n-1;i++) {
      const a=Math.floor(i*.23+(i%4)*.36);
      box(x-a,y-n+i,2*a+1,1,shade);
      box(x-a,y-n+i,a,1,c);
      if(i%4!==0) box(x-a,y-n+i,1,1,glint);
    }
  }
  if(biome===0) {
    ridge([0,8,13,15,26,9,45,18,70,6,76,9],far,light);
    ridge([0,19,19,16,36,21,66,12,76,13],mid);
    for(let x=0;x<w;x+=3) pine(x,23,r.range(4,10),mid,far,far);
    ridge([0,22,16,20,53,24,76,19], '#57843d','#b6d557');
    for(let y=22;y<h;y++) box(39+Math.sin(y*.45)*6,y,y-20,1,'#e1b85b');
  } else {
    ridge(biome===1?[0,9,14,16,24,6,33,15,44,9,57,14,71,5,76,7]:
      [0,13,13,4,19,12,31,1,47,16,56,6,66,12,76,4],mid,far,true);
    ridge([0,12,11,16,34,20,55,17,76,11],dark,mid);
    line(20,biome===1?'#2caac1':'#5897bf');
    for(let i=0;i<66;i++) box(r.int(w),r.range(20,35),r.range(1,8),1,i%3?light:snow);
    if(biome===1) {
      ridge([0,23,9,22,27,26,36,27,51,24,75,29,76,28],dark,'#489765');
      line(29,'#1d83ae');
      for(let x=29;x<53;x+=4) pine(x,26,r.range(5,10),dark,mid,far);
    } else {
      for(let y=18;y<h;y++) {
        const x=35+Math.sin(y*.52)*7, d=Math.floor((y-14)*.75);
        box(0,y,x-d,1,dark);
        box(x+d,y,46,1,mid);
        box(x+d,y,7,1,far);
      }
    }
  }
  for(const x of [0,76,10,67,19,60,4,74]) {
    const tall=biome===0?29:19;
    pine(x,31,tall-Math.min(x,76-x)*.7|0,dark,mid,biome===0?'#b8d854':far);
  }
  for(const x of [3,72,13,64,23,54,7,68])
    pine(x,39,r.range(12,23),'#102334',dark,mid);
}
