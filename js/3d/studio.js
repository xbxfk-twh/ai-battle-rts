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

// Geometry, lights and portraits are shared by the map and miniature viewer.
// The referee and bot workers never load this code.
const PineStudio=(()=>{
 const T=THREE,{v}=Forge,templates=new Map(),icons=new Map(),devices=new WeakMap();
 function sideFor(k,s){
   return k==='wolf'||k==='bear'||k==='mine'||s===-1||s===2?2:s===1?1:0;
 }
 const key=(k,s,t)=>k+sideFor(k,s)+(k==='base'&&t===2?'b':'');
 function make(k,s=0,tier=1){
   const id=key(k,s,tier);
   if(!templates.has(id)){
     const source=PineUnits.actors[k]?PineUnits:PineTowns;
     templates.set(id,source.build(k,sideFor(k,s),tier));
   }
   const o=Forge.create(templates.get(id));
   o.name=k;
   return o;
 }
 function disposeActor(o){
   if(!o)return;
   o.removeFromParent();
   o.skeleton?.dispose();
 }
 let compatible=typeof location!=='undefined'&&new URLSearchParams(location.search).get('render')==='cpu';
 function device(canvas,software=false){
   if(devices.has(canvas))return devices.get(canvas);
   const opts={alpha:true,antialias:true};
   const context=!software&&!compatible&&canvas.getContext('webgl2',opts);
   if(!context){
     compatible=true;
     const r=PineRaster.create(canvas);
     canvas.dataset.render='cpu';
     devices.set(canvas,r);
     return r;
   }
   const r=new T.WebGLRenderer({canvas,context,...opts});
   r.shadowMap.type=T.PCFShadowMap;
   r.setClearColor(0,0);
   // A spectator may be paused on an imported recording. Keep the original
   // event target and draw beneath the HUD without navigating away.
   const render=r.render.bind(r);
   let last,backup;
   r.render=(scene,camera)=>{
     if(canvas.isConnected&&!canvas.closest('#pine-field'))last={scene,camera};
     if(backup){
       if(backup.domElement.width!==canvas.width||backup.domElement.height!==canvas.height)
         backup.setSize(canvas.width,canvas.height);
       backup.render(scene,camera);
     }else if(!context.isContextLost())render(scene,camera);
   };
   canvas.addEventListener('webglcontextlost',()=>{
     if(!last||!canvas.isConnected||canvas.closest('#pine-field'))return;
     const target=document.createElement('canvas');
     Object.assign(target.style,{position:'absolute',inset:0,pointerEvents:'none',width:'100%',height:'100%'});
     target.setAttribute('aria-hidden','true');
     canvas.after(target);canvas.style.opacity=0;
     compatible=true;
     backup=PineRaster.create(target);
     r.render(last.scene,last.camera);
   });
   canvas.addEventListener('webglcontextrestored',()=>{
     icons.clear();
     if(backup){
       backup.domElement.remove();backup.dispose();backup=null;
       canvas.style.opacity='';
       r.render(last.scene,last.camera);
     }
   });
   devices.set(canvas,r);
   return r;
 }
 function lights(scene,shadow=0){
   scene.add(new T.HemisphereLight(0xfff1e9,0x98a3c0,1.71));
   const add=(x,y,z,color,power)=>{
     const l=new T.DirectionalLight(color,power);
     l.position.set(x,y,z);scene.add(l);return l;
   };
   const sun=add(-4,6,5,0xffedcc,2.82);
   add(-3,3,-4,0x7dd9ff,3.74);
   add(3,2,-6,0xffb666,3.44);
   if(shadow){
     sun.castShadow=true;
     Object.assign(sun.shadow.camera,{left:-3,right:3,top:4,bottom:-3,near:1,far:19});
     sun.shadow.camera.updateProjectionMatrix();
     sun.shadow.mapSize.set(shadow,shadow);
     sun.shadow.normalBias=.012;sun.shadow.bias=-.00023;sun.shadow.radius=2;
   }
   return sun;
 }
 function halo(){
   const c=document.createElement('canvas');c.width=c.height=64;
   const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32);
   for(const [s,a] of [[0,1],[.27,.91],[.59,.472],[.87,.064],[1,0]])g.addColorStop(s,'rgba(255,255,255,'+a+')');
   ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
   return new T.CanvasTexture(c);
 }
 const spot=halo();
 const portrait={
   worker:[1.42,1.39],guard:[1.51,1.629],bow:[1.47,1.453],rider:[1.94,2.293],
   giant:[1.58,1.795],vanguard:[1.57,1.785],sage:[1.654,1.579],
   wolf:[.683,1.272,.647],bear:[.925,1.672,.721],
   kite:[1.414,2.806,.436],drake:[1.767,3.07,.537],whale:[1.403,3.16,.361],port:[1.267,3.939],
   mine:[.541,1.925],beacon:[.771,1.772],base:[1.638,4.274],tower:[1.496,3.739],
   barracks:[1.101,3.447],farm:[.832,2.146],camp:[.897,2.966]
 };
 let booth;
 function resetPhotos(){
   if(!compatible&&!booth?.r?.getContext().isContextLost())return;
   booth?.r?.dispose();booth=null;icons.clear();
 }
 function photo(k,side,tier,preview){
   if(!booth){
     const scene=new T.Scene();lights(scene);
     booth={scene,camera:new T.OrthographicCamera(-1,1,1,-1,.1,30)};
   }
   // During setup the stage is still empty. Use that context for the
   // portraits before the first frame instead of opening two devices at once.
   const r=preview||(booth.r??=device(document.createElement('canvas')));
   if(r.getContext().isContextLost())return;
   if(r.domElement.width!==208||r.domElement.height!==208)r.setSize(208,208,false);
   const {scene,camera}=booth,obj=make(k,side,tier),actor=PineUnits.actors[k];
   let [cy,size,cz=0]=portrait[k];
   if(k==='base'&&tier===2){size=4.915;cy=1.964}
   obj.rotation.y=PineFlight.air(k)?.761:k==='rider'?.589:k==='giant'?-.237:.387;
   if(actor)PineMotion.pose(obj,k,.061);
   else PineTowns.pose(obj,1.261);
   scene.add(obj);
   const c=v(Math.sin(obj.rotation.y)*cz,cy,Math.cos(obj.rotation.y)*cz);
   camera.position.copy(c).add(v(0,PineFlight.air(k)?4.07:actor?1.37:4.991,10));camera.lookAt(c);
   camera.zoom=2/size;camera.updateProjectionMatrix();
   r.render(scene,camera);
   const image=document.createElement('canvas');
   image.width=image.height=176;
   const g=image.getContext('2d');g.imageSmoothingQuality='high';
   g.drawImage(r.domElement,0,0,176,176);
   disposeActor(obj);
   if(!r.getContext().isContextLost())return image;
 }
 function icon(dest,k,s=0,tier=1,preview){
   if(!portrait[k])return;
   const id=key(k,s,tier);
   if(!icons.has(id)){
     const image=photo(k,s,tier,preview);
     if(!image)return;
     icons.set(id,image);
   }
   const g=dest.getContext('2d');
   g.clearRect(0,0,dest.width,dest.height);
   g.imageSmoothingQuality='high';
   g.drawImage(icons.get(id),0,0,dest.width,dest.height);
 }
 return {make,device,lights,spot,icon,disposeActor,sideFor,resetPhotos};
})();
