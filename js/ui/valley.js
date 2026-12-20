// Original Pinefront backdrop. All coordinates are whole pixels on a 170-row grid.
function drawValley(canvas) {
  const width=canvas.clientWidth||640;
  const W=canvas.width=Math.max(320,Math.round(width/2)), H=canvas.height=170;
  const ctx=canvas.getContext('2d',{alpha:false}), sun=Math.round(W*.55), scale=2*W/width;
  canvas.style.imageRendering='pixelated';
  let state=369;
  const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  const int=n=>Math.floor(n*rand());
  const box=(x,y,w,h,color)=>{
    ctx.fillStyle=color;
    ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
  };
  const dot=(x,y,c)=>box(x,y,1,1,c);
  function fade(y,end,...colors) {
    const g=ctx.createLinearGradient(0,y,0,end);
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
    box(0,y,W,end-y,g);
  }
  function oval(x,y,rx,ry,c) {
    for(let i=-ry;i<=ry;i++) {
      const r=Math.round(rx*Math.sqrt(1-(i/(ry+.2))**2));
      box(x-r,y+i,r*2+1,1,c);
    }
  }

  fade(0,59,'#486489','#8c89ad','#db9099','#ffba82','#ffe6a1');
  fade(59,H,'#ffe6a1','#8b8eb2','#315371');
  for(let i=0;i<W/19;i++) {
    const x=int(W), y=int(19);
    dot(x,y,'#fff0d7a6');
    if(i%7===0) {
      box(x-1,y,3,1,'#fff4d554');box(x,y-1,1,3,'#fff4d578');
    }
  }
  const light=ctx.createRadialGradient(sun,36,7,sun,36,Math.max(78,W*.24));
  light.addColorStop(0,'#ffda79ed');
  light.addColorStop(.28,'#ffaf6795');
  light.addColorStop(1,'#ffa98000');
  box(0,0,W,73,light);
  oval(sun,35,21*scale,19,'#ffe79632');
  oval(sun,35,16*scale,15,'#ffe38e61');
  oval(sun,34,13*scale,13,'#ffe092');
  oval(sun,34,12*scale,12,'#fff9cc');
  box(sun-18*scale,40,43*scale,1,'#ffcc83ac');
  box(sun-30*scale,43,48*scale,2,'#ffa571c9');

  // Cloud banks are shaded in horizontal steps with light along their lower edge.
  function cloud(at,y,length,height,colors) {
    const x=Math.round(W*at), r=Math.round(W*length/2);
    const profile=new Float32Array(2*r);
    for(let i=-r;i<r;i+=3+int(10)) {
      const k=1-Math.abs(i/r);
      const w=3+int(12)+k*8, top=(.35+.65*rand())*height*k**.65;
      for(let j=Math.max(-r,Math.ceil(i-w));j<i+w&&j<r;j++) {
        profile[j+r]=Math.max(profile[j+r],top*(1-((j-i)/w)**2));
      }
    }
    for(let i=-r;i<r;i++){
      const h=Math.round(profile[i+r]);
      const base=y+Math.round(.7*Math.cos(i*.13)+.55*Math.sin(i*.33));
      if (!h) continue;
      box(x+i,base-h,1,h,colors[0]);
      if(h>2) box(x+i,base-h,1,Math.ceil(h*.65),colors[1]);
      if(h>5) box(x+i,base-h,1,Math.ceil(h*.33),colors[2]);
      if(rand()>.24) dot(x+i,base-1,colors[3]);
    }
    for(let i=0;i<8;i++) box(x+int(2*r)-r,y+int(4),2+int(13),1,colors[i%2?0:3]);
  }
  const violet=['#b97d9a','#896d96','#646795','#ffb18f'];
  const coral=['#ef9c8c','#cb8292','#ac7995','#ffd094'];
  const peach=['#ffcd86','#ffad78','#fc9877','#ffedab'];
  cloud(.10,14,.4,24,violet);cloud(.27,22,.27,10,coral);
  cloud(.89,16,.46,26,violet);cloud(.70,25,.20,8,coral);
  cloud(.03,27,.33,12,coral);cloud(.90,33,.37,14,coral);
  cloud(.40,34,.13,6,peach);cloud(.67,39,.10,5,peach);

  // Irregular crags with warm east- and west-facing ledges.
  const ridge=(points,rough)=>{
    const line=[];
    let j=1;
    for(let x=0;x<W;x++) {
      const p=x/W;
      if(p>points[j][0]) j++;
      const [a,y]=points[j-1], [b,t]=points[j];
      const noise=Math.sin(.1*x)+.7*Math.sin(.23*x)+.45*Math.cos(.39*x)+.5*(rand()-.5);
      line.push(Math.round(y+(t-y)*(p-a)/(b-a)+rough*noise));
    }
    return line;
  };
  function peaks(points,color,rock,light) {
    const heights=ridge(points,1.45);
    for(let x=0;x<W;x++) {
      const y=heights[x], slope=(heights[x+(x<sun?6:-6)]||y)-y;
      box(x,y,1,H-y,color);
      if(slope>0) {
        box(x,y,1,Math.round(1.45*slope)+int(3),rock);
        if(slope>2) box(x,y,1,1+int(2),light);
      }
    }
  }
  peaks([[0,40],[.12,24],[.2,37],[.22,35],[.29,43],[.35,32],[.44,46],[.5,42],[.55,51],[.62,44],[.68,34],[.74,45],[.87,24],[1,41]],'#ad7387','#dc8b84','#ffc783');
  fade(40,72,'#ffc58000','#ffbc8aae','#ffc88c');
  peaks([[0,37],[.07,27],[.18,50],[.27,40],[.36,57],[.43,48],[.52,62],[.61,51],[.64,54],[.72,42],[.81,51],[.94,27],[1,36]],'#695e81','#916c85','#e68d7b');
  fade(43,92,'#f2928900','#f4aa9380','#fec691');

  function pine(x,y,h,dark,lit) {
    x=Math.round(x);
    const dir=x<sun?1:-1;
    box(x,y-h,1,h,dark);
    if(h>35) box(x-1,y-h*.6,3,h*.6,dark);
    for(let t=2;t<h*.9;) {
      const size=1+Math.floor(t*.1), spread=h<13 ? .34 : .17;
      const left=spread+.17*rand(), right=spread+.17*rand();
      for(let k=0;k<size;k++) {
        const y0=y-h+t+k, extent=(t+k)*(.68+.6*k/size);
        const l=Math.round(extent*left), r=Math.round(extent*right);
        box(x-l,y0,l+r+1,1,dark);
        if(h>10 && rand()>.7) dot(x+(dir<0?-l:r),y0,lit);
        if(size>2 && k===size-1) {
          for(let j=-l;j<r;j+=1+int(3)) box(x+j,y0,1,1+int(size*.5),dark);
        }
      }
      t+=size;
    }
  }
  function forest(points,color,edge,h,step) {
    const heights=ridge(points,1);
    for(let x=0;x<W;x++) box(x,heights[x],1,H-heights[x],color);
    for(let x=0;x<W;x+=1+int(step)) pine(x,heights[x]+2,4+int(h),color,edge);
  }
  forest([[0,41],[.15,56],[.25,51],[.43,77],[.65,70],[.77,48],[.85,51],[.94,39],[1,52]],'#454865','#796381',9,4);

  // Sunlit keep above the right bank.
  const dark='#393653', wall='#595070', rim='#ef9678', gold='#ffe298';
  const keep=Math.round(W*.79);
  box(keep-16,41,35,16,dark);
  for(let i=-16;i<19;i+=4) box(keep+i,39,2,2,dark);
  function tower(x,y,w,roof) {
    x+=keep;
    box(x-w,y,w*2+1,51-y,dark);
    box(x-w,y,Math.ceil(w*.8),46-y,wall);
    box(x-w,y,1,42-y,rim);
    box(x-w-1,y,2*w+3,2,dark);
    if(roof) {
      for(let i=0;i<roof;i++) {
        const d=Math.floor((w+1)*(i/roof)**1.3);
        box(x-d,y-roof+i,2*d+1,1,dark);
        if(d) dot(x-d,y-roof+i,rim);
      }
    } else for(let i=-w-1;i<=w+1;i+=3) box(x+i,y-2,2,2,dark);
    for(let i=y+4;i<44;i+=5) {
      box(x-1,i,1,2,gold);dot(x+2,i,rim);
    }
  }
  tower(-5,28,5,0);tower(1,24,3,10);tower(10,32,3,7);tower(-14,35,3,0);tower(18,38,2,0);
  box(keep+1,6,1,11,dark);
  for(let i=0;i<15;i++) {
    const y=7+Math.round(Math.sin(i*.48));
    box(keep+2+i,y,1,i>11?2:4,'#b1374d');
    dot(keep+2+i,y,'#f06751');
  }
  dot(keep+1,5,gold);
  for(let i=-25;i<=25;i++) {
    const y=44+Math.floor(Math.abs(i)*.20)+int(3);
    box(keep+i,y,1,60-y,dark);
    if(Math.abs(i)>12&&rand()>.5) pine(keep+i,y+3,5+int(7),dark,'#87617b');
  }

  fade(47,91,'#e6969700','#e99a9777','#ffcf9c');
  forest([[0,56],[.08,71],[.16,64],[.26,79],[.44,99],[.63,87],[.80,62],[.93,68],[1,55]],'#343e5b','#766279',17,6);
  fade(60,117,'#b790ab00','#bd8fa989','#f7baa9');
  forest([[0,75],[.1,97],[.27,89],[.43,118],[.7,119],[.91,81],[1,87]],'#22384c','#655c7b',22,8);
  fade(84,145,'#af93a400','#8d859779','#a9a1b3');
  forest([[0,98],[.26,122],[.61,146],[.88,119],[1,96]],'#192c3c','#465369',29,10);
  for(const [x,base,h] of [[.012,104,99],[.035,103,77],[.076,124,75],[.106,126,55],[.91,126,64],[.96,108,79],[.989,122,114]]) {
    pine(W*x,base,h,'#132635','#394a64');
  }
  fade(98,H-1,'#10181e00','#10181e7a','#10181e');
  box(0,H-1,W,1,'#10181e');

  // Windward flock.
  for(const [dx,y,r] of [[-83,19,2],[-73,24,3],[-62,21,2],[-57,27,1],[-48,24,1],[40,16,1],[47,13,2]]) {
    const x=sun+dx*Math.min(1,W/485);
    for(let i=1;i<=r;i++) {
      const t=y-Math.ceil(i*.55);
      dot(x-i,t,dark);dot(x+i,t,dark);
    }
    dot(x,y,dark);
  }
}
