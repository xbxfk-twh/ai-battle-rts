'use strict';

// A compact fallback for machines without WebGL 2. Pinefront only needs an
// orthographic camera, flat-coloured triangles and one bone per vertex.
// The game, meshes, poses, hit testing and replay clock stay exactly the same.
const PineRaster=(()=>{
 const T=THREE,{min,max,ceil,floor,round,sqrt}=Math;
 const tone=Uint8ClampedArray.from({length:2049},(_,i)=>255*(i/2048)**.4545);
 const srgb=v=>tone[min(2048,max(0,v*2048|0))];
 const canvas=()=>document.createElement('canvas');
 function create(target){
   const g=target.getContext('2d',{willReadFrequently:true});
   const layer=canvas(),ink=layer.getContext('2d',{willReadFrequently:true});
   const projection=new T.Matrix4(),screen=new T.Matrix4(),instance=new T.Matrix4(),world=new T.Matrix4();
   const paint=new T.Color(),bones=[],light=[],fog=canvas(),mist=fog.getContext('2d');
   let w,h,image,rgba,depth,mask,active,verts=new Float32Array(0);
   function resize(){
     w=layer.width=target.width;h=layer.height=target.height;
     image=ink.createImageData(w,h);
     rgba=new Uint32Array(image.data.buffer);depth=new Float32Array(w*h);
     screen.set(w/2,0,0,w/2,0,-h/2,0,h/2,0,0,1,0,0,0,0,1);
   }
   function ground(surface){
     active=surface;
     const {map,W,H,pad,visibility,lights}=surface;
     const m=projection.elements;
     g.setTransform(m[0],m[1],m[8],m[9],m[12],m[13]);
     g.drawImage(map,-pad,-pad,W+2*pad,H+2*pad);
     if(!lights)return;
     if(fog.width!==W||fog.height!==H){
       fog.width=W;fog.height=H;mask=mist.createImageData(W,H);
     }
     for(let i=0;i<visibility.length;i+=4){
       mask.data[i]=8;mask.data[i+1]=22;mask.data[i+2]=39;
       mask.data[i+3]=visibility[i]?0:166;
     }
     mist.putImageData(mask,0,0);
     g.drawImage(fog,0,0,W,H);
   }
   // Flat decals sit below every miniature. Keep the two team colours, auras
   // and the selection ring visible even on low-power devices.
   function decal(o){
     const m=projection.elements,ring=o.geometry.type==='RingGeometry';
     const a=o.instanceMatrix.array;
     if(!ring&&o.instanceColor)return;
     g.setTransform(m[0],m[1],m[8],m[9],m[12],m[13]);
     for(let i=0;i<o.count;i++){
       const j=i*16,y=a[j+13];
       const x=a[j+12]+y*m[5]*m[1]/(m[1]*m[1]+m[9]*m[9]);
       const z=a[j+14]+y*m[5]*m[9]/(m[1]*m[1]+m[9]*m[9]);
       g.beginPath();g.ellipse(x,z,a[j],Math.abs(a[j+6]),0,0,Forge.tau);
       if(ring){
         o.getColorAt(i,paint);g.strokeStyle=paint.getStyle();
         g.lineWidth=max(.043,1.2/Math.max(1,Math.hypot(m[0],m[8])));g.stroke();
       }else{g.fillStyle='#12211d59';g.fill()}
     }
   }
   function prepare(j,matrix,brightness){
     const p=bones[j]??=new T.Matrix4();
     p.multiplyMatrices(projection,matrix);
     const v=light[j]??=new Float32Array(6),a=matrix.elements;
     for(let d=0;d<3;d++){
       const i=d*4,x=a[i],y=a[i+1],z=a[i+2],f=1/(sqrt(x*x+y*y+z*z)||1);
       v[d]=(-.45*x+.77*y+.41*z)*f*brightness;
       v[3+d]=y*f;
     }
   }
   function model(o,matrix,shade){
     const geom=o.geometry,at=geom.attributes,faces=geom.index.array;
     const count=at.position.count,p=at.position.array,c=at.color.array,n=at.normal.array;
     const uv=at.uv.array,ids=at.skinIndex?.array,skeleton=o.skeleton;
     if(skeleton){
       for(let j=0;j<skeleton.bones.length;j++){
         world.multiplyMatrices(skeleton.bones[j].matrixWorld,skeleton.boneInverses[j]);
         prepare(j,world,shade);
       }
     }else prepare(0,matrix,shade);
     if(verts.length<count*3)verts=new Float32Array(count*3);
     for(let i=0,v=0;i<count;i++,v+=3){
       const m=bones[ids?ids[i*4]:0].elements,x=p[v],y=p[v+1],z=p[v+2];
       verts[v]=m[0]*x+m[4]*y+m[8]*z+m[12];
       verts[v+1]=m[1]*x+m[5]*y+m[9]*z+m[13];
       verts[v+2]=m[2]*x+m[6]*y+m[10]*z+m[14];
     }
     const flash=o.material.emissive?.r||0,alpha=round(o.material.opacity*255)<<24;
     for(let i=0;i<faces.length;i+=3){
       const a=faces[i]*3,b=faces[i+1]*3,d=faces[i+2]*3;
       const x=verts[a],y=verts[a+1],z=verts[a+2];
       const dx=verts[b]-x,dy=verts[b+1]-y,ex=verts[d]-x,ey=verts[d+1]-y;
       const area=dx*ey-dy*ex;
       if(area>=-.001)continue;
       const loX=max(0,ceil(x+min(0,dx,ex)-.5)),hiX=min(w-1,floor(x+max(0,dx,ex)-.5));
       const loY=max(0,ceil(y+min(0,dy,ey)-.5)),hiY=min(h-1,floor(y+max(0,dy,ey)-.5));
       if(loX>hiX||loY>hiY)continue;
       const l=light[ids?ids[faces[i]*4]:0],nx=n[a],ny=n[a+1],nz=n[a+2];
       const sun=nx*l[0]+ny*l[1]+nz*l[2],up=nx*l[3]+ny*l[4]+nz*l[5];
       const f=(.61+.22*up+.82*max(0,sun)+uv[faces[i]*2+1])*shade;
       const gleam=uv[faces[i]*2]*max(0,sun-.64)*.49;
       const color=alpha|srgb(c[a]*f+gleam+flash)|srgb(c[a+1]*f+gleam+flash*.29)<<8|srgb(c[a+2]*f+gleam)<<16;
       const ux=ey/area,uy=-ex/area,vx=-dy/area,vy=dx/area,dz=verts[b+2]-z,ez=verts[d+2]-z;
       for(let row=loY;row<=hiY;row++){
         let u=(loX+.5-x)*ux+(row+.5-y)*uy,v=(loX+.5-x)*vx+(row+.5-y)*vy;
         let k=row*w+loX;
         for(let col=loX;col<=hiX;col++,k++,u+=ux,v+=vx){
           if(u<0||v<0||u+v>1)continue;
           const here=z+dz*u+ez*v;
           if(here<depth[k]){depth[k]=here;rgba[k]=color}
         }
       }
     }
   }
   function visit(o){
     if(!o.isMesh||o.material.depthFunc===T.GreaterDepth)return;
     if(o.userData.ground){ground(o.userData.ground);return}
     if(!o.geometry.attributes.color){if(o.isInstancedMesh)decal(o);return}
     if(!o.isInstancedMesh){model(o,o.matrixWorld,1);return}
     const m=projection.elements;
     const scale=Math.hypot(m[0],m[8]),small=o.userData.tuft;
     if(small&&scale<24)return;
     for(let i=0;i<o.count;i++){
       o.getMatrixAt(i,instance);
       instance.premultiply(o.matrixWorld);
       const a=instance.elements,x=a[12],y=a[13],z=a[14];
       const u=m[0]*x+m[4]*y+m[8]*z+m[12],v=m[1]*x+m[5]*y+m[9]*z+m[13];
       const pad=scale*(small?.7:3.6);
       if(u<-pad||v<-pad||u>w+pad||v>h+pad)continue;
       let shade=o.instanceColor?.array[i*3]??1;
       if(active?.lights){
         const {visibility,W,H}=active;
         if(x<0||z<0||x>=W||z>=H||!visibility[(floor(x)+floor(z)*W)*4])shade*=.29;
       }
       model(o,instance,shade);
     }
   }
   function render(scene,camera){
     if(!image||w!==target.width||h!==target.height)resize();
     scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
     projection.multiplyMatrices(screen,camera.projectionMatrix).multiply(camera.matrixWorldInverse);
     depth.fill(2);rgba.fill(0);active=null;
     g.resetTransform();g.clearRect(0,0,w,h);
     scene.traverseVisible(visit);
     ink.putImageData(image,0,0);
     g.resetTransform();g.drawImage(layer,0,0);
   }
   const dispose=()=>{rgba=depth=image=null;layer.width=layer.height=1};
   return {cpu:true,render,domElement:target,dispose,shadowMap:{},renderLists:{dispose(){}},
     setSize(w,h){target.width=w;target.height=h},getContext:()=>({isContextLost:()=>false})};
 }
 return {create};
})();
