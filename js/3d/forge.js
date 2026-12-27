'use strict';
// Pinefront's miniature workshop. Coordinates are Y-up, facing +Z. Each solid
// is attached to a joint. One indexed mesh and one material per painted model.
const Forge=(()=>{
 const T=THREE, {sin,cos,PI}=Math, tau=PI*2;
 const v=(...a)=>new T.Vector3(...a);
 const angles=r=>new T.Euler(...r,'XYZ');
 const matrix=(p,r=[0,0,0],s=[1,1,1])=>new T.Matrix4().compose(v(...p),new T.Quaternion().setFromEuler(angles(r)),v(...s));
 const colors=new Map();
 function paint(c){
   if(typeof c==='object')return c;
   if(!colors.has(c)){
     const code=c[0]==='#'?c.slice(1):c;
     colors.set(c,{color:new T.Color('#'+code.slice(0,6)),metal:code.endsWith('m')?1:0,glow:code.endsWith('!')?1:0});
   }
   return colors.get(c);
 }
 function tone(c,f){const p=paint(c);return {...p,color:p.color.clone().multiplyScalar(f)}}
 const both=fn=>{fn(-1);fn(1)};
 // The last two attributes carry the metallic and luminous paint masks.
 const enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:.74,metalness:.035});
 enamel.onBeforeCompile=s=>{
  s.vertexShader='varying vec2 enamel;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nenamel=uv;');
  s.fragmentShader='varying vec2 enamel;\n'+s.fragmentShader
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.38,enamel.x);')
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,.28,enamel.x);')
   .replace('#include <opaque_fragment>',`
   float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
   outgoingLight+=edge*(.026+enamel.x*.17)*vec3(.72,.84,1.);
   outgoingLight+=enamel.y*diffuseColor.rgb*1.35;
   #include <opaque_fragment>`);
 };
 class Sculpt {
  constructor(){
    this.xyz=[];this.normals=[];this.rgb=[];this.surface=[];this.weights=[];this.joints=[];this.index=[];
    this.m=new T.Matrix4();this.b=0;
    this.bones=[{id:'root',parent:-1,m:this.m,rel:this.m}];
  }
  at(p,r,fn,scale){
   const m=this.m;this.m=m.clone().multiply(matrix(p,r,scale));fn();this.m=m;
  }
  joint(id,p,fn,r=[0,0,0]){
    const parent=this.b;
    this.at(p,r,()=>{
     const m=this.m,rel=this.bones[parent].m.clone().invert().multiply(m);
     this.b=this.bones.length;this.bones.push({id,parent,m,rel});
     fn();this.b=parent;
    });
  }
  // Flat, bevelled faces use a shared normal. Per-vertex dye makes the bases
  // of armour, timber and feathers darker without storing texture atlases.
  face(points,color,k=1,levels=null){
   const c=paint(color),n=this.xyz.length/3,N=points.length;
   const a=points[0],u=points[1].clone().sub(a),w=points[N-1].clone().sub(a);
   const normal=u.cross(w);
   if(normal.lengthSq()<1e-17)return;
   normal.normalize();
   for(let i=0;i<N;i++){
     const p=points[i],f=k*(levels?levels[i]:1);
     this.xyz.push(p.x,p.y,p.z);
     this.normals.push(normal.x,normal.y,normal.z);
     this.rgb.push(c.color.r*f,c.color.g*f,c.color.b*f);
     this.surface.push(c.metal,c.glow);
     this.joints.push(this.b,0,0,0);this.weights.push(1,0,0,0);
     if(i>=2)this.index.push(n,n+i-1,n+i);
   }
  }
  facet(pp,c,k=1){this.face(pp.map(p=>v(...p).applyMatrix4(this.m)),c,k)}
  skin(rings,c,shade=.78,caps=true){
    const N=rings[0].length,L=rings.length-1;
    for(let j=0;j<L;j++)for(let i=0;i<N;i++){
      const a=rings[j],b=rings[j+1],q=(i+1)%N;
      const f=shade+(1-shade)*j/L,g=shade+(1-shade)*(j+1)/L;
      this.face([a[i],a[q],b[q],b[i]],typeof c==='function'?c(i,j):c,1,[f,f,g,g]);
    }
    if(caps){
      this.face(rings[0].slice().reverse(),typeof c==='function'?c(0,0):c,shade);
      this.face(rings[L],typeof c==='function'?c(0,L-1):c);
    }
  }
  // Cross-sections are [height, half width, half depth, x drift, z drift].
  lathe(rows,c,n=12,phase=0,shade=.76){
   const rings=rows.map(([y,x,z=x,ox=0,oz=0])=>Array.from({length:n},(_,i)=>{
     const a=tau*(i+phase)/n;
     return v(ox+sin(a)*Math.max(x,.0004),y,oz+cos(a)*Math.max(z,.0004)).applyMatrix4(this.m);
   }));
   this.skin(rings,c,shade);
  }
  oval(x,y,z,w,h,d,c,n=10,l=6,r){
   if(r)return this.at([x,y,z],r,()=>this.oval(0,0,0,w,h,d,c,n,l));
   this.lathe(Array.from({length:l+1},(_,i)=>{
     const a=(i/l-.5)*PI;
     return [y+sin(a)*h,w*cos(a),d*cos(a),x,z];
   }),c,n);
  }
  block(x,y,z,w,h,d,c,r,b=.018){
   if(r)return this.at([x,y,z],r,()=>this.block(0,0,0,w,h,d,c,null,b));
   b=Math.min(b,w*.3,h*.3,d*.3);
   const ring=(Y,D)=>{
     const W=w/2-D,H=d/2-D,e=Math.max(b*.14,b-D*.6);
     const points=b?[[W-e,H],[W,H-e],[W,-H+e],[W-e,-H],[-W+e,-H],[-W,-H+e],[-W,H-e],[-W+e,H]]:[[W,H],[W,-H],[-W,-H],[-W,H]];
     return points.map(([a,t])=>v(x+a,y+Y,z+t).applyMatrix4(this.m));
   };
   this.skin(b?[ring(-h/2,b),ring(-h/2+b,0),ring(h/2-b,0),ring(h/2,b)]:[ring(-h/2,0),ring(h/2,0)],c,.84);
  }
  // Parallel transport around a path avoids twisting the cross section of antlers and bow limbs.
  pipe(pts,c,n=8,shade=.89){
   const pp=pts.map(([x,y,z])=>v(x,y,z));
   let u=null;
   const rings=pp.map((p,j)=>{
     const tangent=pp[Math.min(pp.length-1,j+1)].clone().sub(pp[Math.max(0,j-1)]).normalize();
     if(!u||Math.abs(u.dot(tangent))>.96)u=Math.abs(tangent.x)>.91?v(0,0,1):v(1,0,0);
     const w=u.clone().cross(tangent).normalize();u=tangent.clone().cross(w).normalize();
     const dx=Math.max(.0004,pts[j][3]),dz=Math.max(.0004,pts[j][4]??dx);
     return Array.from({length:n},(_,i)=>p.clone().addScaledVector(u,sin(tau*i/n)*dx).addScaledVector(w,cos(tau*i/n)*dz).applyMatrix4(this.m));
   });
   this.skin(rings,c,shade);
  }
  rod(a,b,r,c,n=8,r2=r){this.pipe([[...a,r],[...b,r2]],c,n)}
  ring(x,y,z,r,tube,c,rot=[0,0,0],n=24,m=6,start=0,span=tau){
    this.at([x,y,z],rot,()=>{
      const rings=Array.from({length:n+1},(_,i)=>Array.from({length:m},(_,j)=>{
        const a=start+span*i/n,b=tau*j/m,R=r+cos(b)*tube;
        return v(cos(a)*R,sin(a)*R,-sin(b)*tube).applyMatrix4(this.m);
      }));
      this.skin(rings,c,1,span<tau-.0001);
    });
  }
  // A forged convex plate facing forward; outlines can be asymmetric.
  plate(points,z,d,c,b=.008,bulge=.01){
    const poly=points.slice();
    let area=0,xc=0,yc=0;
    for(let i=0;i<poly.length;i++){
      const [x,y]=poly[i],[a,t]=poly[(i+1)%poly.length];
      area+=x*t-a*y;xc+=x;yc+=y;
    }
    if(area<0)poly.reverse();
    xc/=poly.length;yc/=poly.length;
    const row=(Z,k)=>poly.map(([x,y])=>v(xc+(x-xc)*k,yc+(y-yc)*k,Z).applyMatrix4(this.m));
    const back=row(z-d,1),rim=row(z,1),front=row(z+b,.88);
    this.skin([back,rim,front],c,.73,false);
    this.face(back.slice().reverse(),c,.66);
    const apex=v(xc,yc,z+b+bulge).applyMatrix4(this.m);
    for(let i=0;i<poly.length;i++)this.face([front[i],front[(i+1)%poly.length],apex],c);
  }
  diamond(x,y,z,w,h,c,d=.018){this.plate([[x,y+h],[x+w,y],[x,y-h],[x-w,y]],z,d,c,.003,d*.65)}
  gem(x,y,z,w,h,c){this.oval(x,y,z,w,h,w,c,6,3)}
  baked(){
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3));
   g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3));
   g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
   g.setAttribute('uv',new T.Float32BufferAttribute(this.surface,2));
   g.setIndex(this.index);
   if(this.bones.length>1){
     g.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.joints,4));
     g.setAttribute('skinWeight',new T.Float32BufferAttribute(this.weights,4));
   }
   g.computeBoundingBox();g.computeBoundingSphere();
   return {geometry:g,joints:this.bones.map(({id,parent,rel})=>({id,parent,rel}))};
  }
 }
 function create({geometry,joints},material=enamel){
   const skin=joints.length>1;
   const model=skin?new T.SkinnedMesh(geometry,material):new T.Mesh(geometry,material);
   model.castShadow=model.receiveShadow=true;
   if(skin){
     const pose=Object.create(null),bones=[];
     for(const {id,parent,rel} of joints){
       const bone=new T.Bone();
       rel.decompose(bone.position,bone.quaternion,bone.scale);
       bone.name=id;pose[id]=bone;
       bone.userData.start=bone.position.toArray();
       (bones[parent]||model).add(bone);bones.push(bone);
     }
     model.updateMatrixWorld(true);
     model.bind(new T.Skeleton(bones));
     model.frustumCulled=false;model.poseMap=pose;
   }
   return model;
 }
 const teams=[
  {dark:'102554',mid:'204ca8',dye:'2376dd',light:'5cbdfb',gem:'38e7ff!',silk:'c9e9ff',ui:'#5bb9ff'},
  {dark:'581733',mid:'a8273e',dye:'df3740',light:'ff7860',gem:'ff9853!',silk:'fff0c8',ui:'#ff6852'},
  {dark:'334035',mid:'6b7149',dye:'98965c',light:'d6cc75',gem:'ffca60!',silk:'ffe2a8',ui:'#ffd977'}
 ];
 return {Sculpt,create,v,tau,both,paint,tone,enamel,teams};
})();
