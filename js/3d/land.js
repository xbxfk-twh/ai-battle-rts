'use strict';
// Board coordinates are in logical tiles. At (x+.5, z+.5) the colour and
// surface agree with the referee's cell. The shoulders between tiles slope.
const PineLand=(()=>{
 const T=THREE,{sin,cos,abs,min,max,floor,sqrt}=Math;
 const mix=(a,b,t)=>a+(b-a)*t,clamp=t=>min(1,max(0,t)),soft=t=>(t=clamp(t),t*t*(3-2*t));
 const palettes={
   small:['537f46','98b949','38643c','b3a16d','d5b56e','5cbeb1','307e8c'],
   medium:['537443','a9b751','376143','b5a06a','e3ba76','61c0ae','287a89'],
   large:['477652','8ca659','366353','939077','cfb785','66c1c5','297391']
 };
 function create(s,cpu=false){
   const map=s.terrain,H=map.length,W=map[0].length,pad=10,dx=W+2*pad,dz=H+2*pad;
   const random=PineGrove.rng(s.seed^178869);
   const field=new Float32Array(65536);
   for(let i=0;i<field.length;i++)field[i]=random();
   const hash=(x,z)=>field[(x&255)+((z&255)<<8)];
   function noise(x,z){
     const ix=floor(x),iz=floor(z),u=soft(x-ix),v=soft(z-iz);
     return mix(mix(hash(ix,iz),hash(ix+1,iz),u),mix(hash(ix,iz+1),hash(ix+1,iz+1),u),v);
   }
   const kind=(x,z)=>map[min(H-1,max(0,z))][min(W-1,max(0,x))];
   function weights(x,z){
     const ix=floor(x-.5),iz=floor(z-.5),a=x-ix-.5,b=z-iz-.5;
     const u=soft(a+(noise(x*2,z*2)-.5)*a*(1-a)),v=soft(b+(noise(z*2+9,x*2)-.5)*b*(1-b));
     const i=kind(ix,iz),j=kind(ix+1,iz),k=kind(ix,iz+1),l=kind(ix+1,iz+1);
     const parts=c=>mix(mix(+(i===c),+(j===c),u),mix(+(k===c),+(l===c),u),v);
     return [parts('~'),parts('#'),parts('T')];
   }
   const outside=(x,z)=>max(0,-x,-z,x-W,z-H);
   function height(x,z){
     const [lake,hill]=weights(x,z);
     const slope=noise(x*.21,z*.21)*.117+noise(x*.453,z*.453)*.056-.054;
     const rim=soft((outside(x,z)-.4)*.254);
     return mix(slope+hill*(.46+noise(x*.383,z*.383)*.41),-.137,soft(lake*1.26))+
       rim*(.047+noise(x*.139,z*.139)*1.863);
   }
   const floorGeometry=new T.PlaneGeometry(dx,dz,dx*2,dz*2);
   floorGeometry.rotateX(-Math.PI/2);floorGeometry.translate(W*.5,0,H*.5);
   const pos=floorGeometry.attributes.position;
   for(let i=0;i<pos.count;i++)pos.setY(i,height(pos.getX(i),pos.getZ(i)));
   floorGeometry.computeVertexNormals();
   const group=new T.Group(),sites=[...s.buildings,...s.mines,...s.beacons||[]];
   // A low-frequency colour wash is overpainted with tiny clustered strokes.
   const palette=(palettes[s.size]||palettes.medium).map(hex=>[0,2,4].map(i=>parseInt(hex.substr(i,2),16)));
   const coarse=document.createElement('canvas'),low=coarse.getContext('2d');
   coarse.width=dx*5;coarse.height=dz*5;
   const image=low.createImageData(coarse.width,coarse.height);
   for(let j=0,index=0;j<coarse.height;j++)for(let i=0;i<coarse.width;i++){
     const x=(i+.5)/5-pad,z=(j+.5)/5-pad,[water,hill,woods]=weights(x,z);
     const a=noise(x*.126,z*.156),b=noise(x*.469+12,z*.528),c=noise(x*1.492,z*1.976);
     const green=soft((a*.584+b*.416-.157)*1.614),beach=soft(water*4.1)*soft((.664-water)*3.81);
     const brightness=(.913+.081*c+.072*b+.039*random())*
       (1-.571*soft(outside(x,z)*.593))*(1-.137*hill-.047*woods);
     const deep=soft((water-.284)*1.261)*(.79+a*.209);
     for(let n=0;n<3;n++){
       const base=mix(palette[0][n],palette[1][n],green);
       let col=mix(mix(base,palette[2][n],woods*.909),palette[3][n],hill*.917);
       col=mix(col,palette[4][n],beach);
       col=mix(col,mix(palette[5][n],palette[6][n],deep),soft((water-.422)*6.018));
       image.data[index++]=col*brightness;
     }
     image.data[index++]=255;
   }
   low.putImageData(image,0,0);
   const px=cpu?14:W>=150?22:28,c=document.createElement('canvas'),g=c.getContext('2d',{alpha:false});
   c.width=dx*px;c.height=dz*px;g.drawImage(coarse,0,0,c.width,c.height);
   g.scale(px,px);g.translate(pad,pad);
   function ellipse(x,z,w,h,color,rotation=0){
     g.fillStyle=color;g.beginPath();g.ellipse(x,z,w,h,rotation,0,Forge.tau);g.fill();
   }
   function patch(x,z,w,d,color){
     g.save();g.translate(x,z);g.scale(w,d);
     const grad=g.createRadialGradient(0,0,0,0,0,1);
     grad.addColorStop(0,color);grad.addColorStop(.48,color);grad.addColorStop(1,color.slice(0,7)+'00');
     g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore();
   }
   for(const o of sites){
     const r=o.kind==='base'?3.22:o.gold?1.736:1.167;
     patch(o.x+.5,o.y+.5,r,r*.916,o.gold?'#c99552ba':'#c19965ad');
     patch(o.x+.55,o.y+.44,r*.64,r*.56,'#694c3e92');
   }
   // Visible at the board edge even at camera angles where the strip of
   // raised forest beyond it occupies the entire horizon.
   g.lineWidth=.048;g.strokeStyle='#f6d488b0';g.strokeRect(0,0,W,H);
   const items=[];
   const clear=(x,z)=>sites.some(o=>max(abs(o.x+.5-x),abs(o.y+.5-z))<(o.kind==='base'?2:.873));
   function place(id,x,z,r,light=1){
     if(s.openField&&(id===5||id===6)&&!outside(x,z))[x,z,r]=PineGrove.gravel(x,z,r);
     items.push([id,x,height(x,z)-.029,z,r,random()*6.28,light]);
     if(id>6)return;
     const tree=id<5,w=r*(tree?.338:.471);
     ellipse(x+r*.22,z-r*.224,w*.876,w*1.36,tree?'#0c32314c':'#162a3037',.786);
     ellipse(x,z,w*1.257,w,'#3035202a');
     ellipse(x,z,w*.797,w*.686,'#192c2e50');
   }
   const summer=s.size==='small',autumn=s.size==='medium';
   function tree(){return random()<(summer?.18:autumn?.393:.06)?autumn?3:4:random()<(summer?.34:.17)?0:random()<.5?1:2}
   const strokes=['#3856253e','#3748212a','#decb7955','#dbe77c4a','#ffdd713b','#365d2b5a','#41483147'];
   for(let i=-pad+1;i<H+pad-1;i++)for(let j=-pad+1;j<W+pad-1;j++){
     const x=j+.5,z=i+.5,tile=kind(j,i),edge=outside(x,z);
     if(edge){
       if(edge<6&&random()<.452/(1+edge*.174))
         place(tree(),x+random()-.5,z+random()-.5,.641+min(2.65,edge)*(.52+random()),.451+.24*random());
       if(edge<4&&random()<.112)place(5,x,z,.72+random()*1.87,.571);
       continue;
     }
     const wet=tile==='~',brush=tile==='T',high=tile==='#';
     const amount=noise(x*.225+9,z*.226+2),open=!wet&&!brush&&!high;
     const X=x+random()-.5,Z=z+random()-.5;
     for(let k=0;k<(wet?4:9);k++){
       const color=wet?(k%2?'#a5f6e039':'#18364521'):high?(k%2?'#7050444f':'#f2da983d'):strokes[floor(random()*strokes.length)];
       const a=k%2?X+(random()-.5)*.65:j+random(),b=k%2?Z+(random()-.5)*.59:i+random();
       const w=.038+random()**3*(wet?.274:.136);
       ellipse(a,b,w,(.016+random()*.038)*(high?1.571:1),color,wet?-.141:(random()-.53)*1.07);
     }
     if(wet) {
       const shore=kind(j+1,i)!==tile||kind(j-1,i)!==tile||kind(j,i+1)!==tile||kind(j,i-1)!==tile;
       if(shore){
         for(let k=0;k<5;k++){
           const u=j+random(),v=i+random(),q=weights(u,v)[0];
           if(q<.724)ellipse(u,v,.057+random()*.125,.023,'#cdffea8a');
         }
         if(random()<.23)place(random()<.68?8:6,X,Z,.36+random()*.68);
       }
       continue;
     }
     const free=!clear(x,z);
     if(brush&&free&&random()<.657){
       // Cover is passable. Keep trunks away from cell centres where actors stand.
       const u=x+(random()<.5?1:-1)*.367,v=z+(random()<.5?1:-1)*.381;
       const solid=!s.openField;
       const r=(solid?1.253:.648)+random()*(solid?1.473:.817);
       place(tree(),u,v,r,.797+.34*random());
       if(random()<.476)place(8,u+.182,v+.317,1.426);
     }else if(high&&free&&random()<.429)place(random()<.681?5:6,X,Z,.416+random()*.647);
     else if(open&&free&&amount>.68&&random()<.104)place(random()<.753?6:5,X,Z,.419+random()*.356);
     if(open&&free&&amount>.805&&random()<.152)place(tree(),j+.893,i+.871,.796+random()*.435,.934);
     if(free&&random()<(brush?.619:high?.241:.196+amount*.247)){
       const id=brush&&random()<.128?10:random()<.143?9:amount>.523?7:8;
       place(id,X,Z,.594+random()*.689,.859+random()*.298);
       if(id!==10&&random()<.468)place(id,X+.233,Z-.136,.467+random()*.524);
     }
   }
   const texture=new T.CanvasTexture(c);
   texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
   const mask=new Uint8Array(W*H*4);mask.fill(255);
   const fog=new T.DataTexture(mask,W,H);
   fog.magFilter=fog.minFilter=T.LinearFilter;fog.needsUpdate=true;
   const glimmer={value:0};
   function decorate(material,land){
     material.customProgramCacheKey=()=>land?'valley':'grove';
     material.onBeforeCompile=shader=>{
       shader.uniforms.sight={value:fog};
       shader.uniforms.sightScale={value:new T.Vector2(1/W,1/H)};
       shader.uniforms.pineTime=glimmer;
       shader.vertexShader='varying vec3 onMap;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`
         #include <worldpos_vertex>
         vec4 here=vec4(transformed,1.);
         #ifdef USE_INSTANCING
           here=instanceMatrix*here;
         #endif
         onMap=(modelMatrix*here).xyz;`);
       shader.fragmentShader='uniform sampler2D sight;uniform vec2 sightScale;uniform float pineTime;varying vec3 onMap;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',`
          float vis=texture2D(sight,onMap.xz*sightScale).r;
          ${land?`if(onMap.y<-.06){
            float line=sin(onMap.z*19.+2.6*sin(onMap.x*3.4+pineTime*.7)+pineTime*2.5);
            float glint=pow(max(0.,line),16.)*max(0.,sin(onMap.x*3.+onMap.z*2.-pineTime));
            outgoingLight+=vec3(.14,.27,.25)*glint*smoothstep(.06,.12,-onMap.y);
          }`:''}
          outgoingLight=mix(outgoingLight*vec3(.14,.185,.247)+vec3(.005,.012,.024),outgoingLight,vis);
          #include <opaque_fragment>`);
     };
     return material;
   }
   const grass=decorate(new T.MeshLambertMaterial({map:texture}),true);
   const foliage=decorate(new T.MeshLambertMaterial({vertexColors:true}),false);
   const ground=new T.Mesh(floorGeometry,grass);ground.receiveShadow=true;group.add(ground);
   const surface=ground.userData.ground={map:c,W,H,pad,visibility:mask};
   const chunks=new Map(),small=new T.Group(),trees=new T.Group();
   group.add(small,trees);
   for(const item of items){
     const [id,x,,z]=item,key=(id>=7?'s':'t')+floor(x/24)+'/'+floor(z/24);
     if(!chunks.has(key))chunks.set(key,[]);
     chunks.get(key).push(item);
   }
   for(const [key,list] of chunks)PineGrove.scatter(key[0]==='s'?small:trees,list,foliage);
   // Tree shadows are part of the ground wash, even far outside the live
   // shadow frustum. Reserve the directional atlas for buildings and actors.
   for(const a of [small,trees])for(const m of a.children)m.castShadow=false;
   let previous=null;
   function update(t,s,span){
     glimmer.value=t;small.visible=span<57;surface.lights=s.lights;
     if(previous===s.lights)return;
     previous=s.lights;
     mask.fill(s.lights?0:255);
     for(const {x,y,r} of s.lights||[]){
       for(let dz=-r;dz<=r;dz++){
         if(y+dz<0||y+dz>=H)continue;
         const w=floor(sqrt(r*r-dz*dz)),row=(y+dz)*W;
         mask.fill(255,(row+max(0,x-w))*4,(row+min(W,x+w+1))*4);
       }
     }
     fog.needsUpdate=true;
   }
   function dispose(){
     for(const m of [...small.children,...trees.children])m.dispose();
     for(const m of [fog,texture,grass,foliage,floorGeometry])m.dispose();
   }
   return {group,height,update,dispose};
 }
 return {create};
})();
