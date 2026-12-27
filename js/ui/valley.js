'use strict';
// Layered treelines at dusk, shared by the tournament masthead and gallery.
function drawValley(canvas,night=false,biome=-1){
 const width=canvas.clientWidth||900,height=canvas.clientHeight||260;
 const px=biome<0?Math.min(2,devicePixelRatio,2200/width):2.36;
 const W=canvas.width=Math.round(width*px),H=canvas.height=Math.round(height*px);
 const ctx=canvas.getContext('2d'),random=PineGrove.rng(9871+(biome+1)*3171);
 const fade=ctx.createLinearGradient(0,0,0,H);
 const skies=[
   ['#418591','#80caa6','#fff1b3','#327051','#173c35'],
   ['#386386','#5bbddb','#ffe4af','#397482','#133151'],
   ['#344575','#a293b0','#ffdac1','#414b77','#14223c']
 ];
 (skies[biome]||(night?['#0a1727','#244254','#596b70','#384b54','#121e29']:['#283954','#a87580','#ffbd83','#836372','#263d47'])).forEach((c,i)=>fade.addColorStop(i/4,c));
 ctx.fillStyle=fade;ctx.fillRect(0,0,W,H);
 const x=W*(night?.549:biome===0?.392:.617),y=H*(biome>=0?.286:.376);
 const glow=ctx.createRadialGradient(x,y,0,x,y,H*.619);
 glow.addColorStop(0,night?'#e9e6ca68':'#ffffd09c');glow.addColorStop(1,'#ffe2bf00');
 ctx.fillStyle=glow;ctx.fillRect(0,0,W,H);
 for(let i=0;i<(biome<0?94:7);i++){
   ctx.globalAlpha=.1+random()*.543;ctx.fillStyle='#ffeccc';
   ctx.beginPath();ctx.arc(random()*W,random()*H*.471,(.34+random()*.66)*px,0,Math.PI*2);ctx.fill();
 }
 ctx.globalAlpha=1;
 if(!night){
   ctx.fillStyle='#fff5c6';ctx.beginPath();ctx.arc(x,y,H*.129,0,Math.PI*2);ctx.fill();
 }else{
   ctx.lineWidth=.68*px;
   for(const r of [.307,.316,.347]){
     ctx.strokeStyle='#fff1b52c';ctx.beginPath();ctx.arc(W*.5,H*.417,H*r,0,Math.PI*2);ctx.stroke();
   }
   for(let j=0;j<60;j++){
     const a=j*Math.PI/30;
     ctx.beginPath();ctx.moveTo(W*.5+H*.334*Math.cos(a),H*.417+H*.334*Math.sin(a));
     ctx.lineTo(W*.5+H*(j%5?.338:.368)*Math.cos(a),H*.417+H*(j%5?.338:.368)*Math.sin(a));ctx.stroke();
   }
 }
 function pine(x,y,h){
   ctx.beginPath();ctx.moveTo(x,y-h);
   for(const s of [1,-1]){
     ctx.moveTo(x,y-h);
     for(let i=0;i<6;i++){
       const u=(i+1)/6;
       ctx.lineTo(x+s*h*u*(.127+random()*.139),y-h*(.834-.796*u));
       ctx.lineTo(x+s*h*u*.061,y-h*(.896-.801*u));
     }
     ctx.lineTo(x,y+h*.079);ctx.lineTo(x,y-h);
   }
   ctx.fill();
 }
 for(let l=0;l<6;l++){
   const atlas=[
     ['#83b87d','#5b955d','#346c49','#21563c','#173d36','#122d31'],
     ['#638e9d','#3c6e85','#356279','#1c475b','#153443','#092935'],
     ['#968da8','#6d6a92','#494d76','#363f65','#212c46','#172338']
   ];
   ctx.fillStyle=(atlas[biome]||(night?['#374e5a86','#28404eb7','#243844','#142937','#102331','#0d1923']:['#b18079','#925e5e','#674957','#3e3544','#26313e','#142332']))[l];
   const base=.513+l*.069,steps=[13,21,39,66,87,169][l],path=[];
   let last=0;
   for(let i=0;i<=steps;i++){
     const q=i/steps,f=Math.abs(q-.5)*2;
     last=last*.597+(random()-.5)*.068;
     const y=H*(base-f**2*.22-.084*Math.sin(q*8.536+l*.957)-random()*(l<2?.106:.032)+last);
     path.push([W*q,y]);
   }
   ctx.beginPath();ctx.moveTo(-5,H);
   for(const p of path)ctx.lineTo(...p);
   ctx.lineTo(W+5,H);ctx.fill();
   if(l===1&&biome===2){
     for(let j=0;j<5;j++){
       const x=W*(.081+j*.224),h=H*(.059+random()*.293);
       ctx.fillStyle=j%2?'#575c7c':'#626f9c';
       ctx.beginPath();ctx.moveTo(x,h);ctx.lineTo(x+H*.488,h+H*.477);ctx.lineTo(x-H*.406,h+H*.477);ctx.fill();
       ctx.fillStyle='#f5f4e4';ctx.beginPath();ctx.moveTo(x,h);ctx.lineTo(x+H*.174,h+H*.171);ctx.lineTo(x+H*.057,h+H*.128);
       ctx.lineTo(x-H*.05,h+H*.193);ctx.lineTo(x-H*.135,h+H*.16);ctx.fill();
     }
   }
   if(l===2&&biome===1){
     ctx.fillStyle='#61b6bd';ctx.fillRect(0,H*.423,W,H*.577);
     ctx.fillStyle='#ffebbb9e';
     for(let j=0;j<24;j++)ctx.fillRect(x+(random()-.5)*H*.681,H*(.453+random()*.214),random()*.25*H,1.628);
   }
   if(l<2)continue;
   for(let j=0;j<steps;j++){
     const [x,y]=path[j],f=Math.abs(x/W-.5)*2;
     for(let i=0;i<3;i++){
       const q=i*.333,h=(.044+random()*.131)*(l-1)*(.261+.641*f*f)*(biome<0?.79:biome===0?1:.511);
       pine(x+q*W/steps,y*(1-q)+path[j+1][1]*q+3,H*h);
     }
   }
 }
 const haze=ctx.createLinearGradient(0,H*.514,0,H);
 haze.addColorStop(0,'#08162000');haze.addColorStop(1,night?'#08131ec4':'#111b27fb');
 ctx.fillStyle=haze;ctx.fillRect(0,0,W,H);
}
