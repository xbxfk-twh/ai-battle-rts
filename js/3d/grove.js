'use strict';
// Fir, larch, moss and granite. All vegetation uses the same vertex dye as
// the figures. Geometry is shared between the plinth and the battlefield.
const PineGrove=(()=>{
 const {sin,cos,PI}=Math,{Sculpt,tau,tone}=Forge;
 const cache=new Map();
 function rng(seed){
   let state=seed>>>0;
   return ()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
 }
 function fir(m,id,rand){
   const dye=id===1?['194139','20634e','277258','459363','77ad62']:
    id===2?['1a3635','254e48','285c54','3b7267','5a8978']:
    ['274432','416633','58873d','719a40','9cba52'];
   m.rod([0,-.092,0],[0,.789,0],.073,'614332',6,.023);
   for(let j=0;j<4;j++){
     const n=9-j,r=(.326-.053*j)*(id===2?.89:1),y=.178+j*.169,h=.377+(3-j)*.061;
     const point=(i,height,size)=>{
       const a=(i/n+j*.36)*tau;
       return [cos(a)*size*r,y+height*h,sin(a)*size*r];
     };
     const top=point(0,1,.051),core=[0,y+.004,0],edges=[];
     for(let i=0;i<n;i++)edges.push(point(i,.016+rand()*.13,.841+rand()*.262));
     for(let i=0;i<n;i++){
       const a=edges[i],b=edges[(i+1)%n],tip=point(i+.457,-rand()*.073,.924+rand()*.117);
       m.facet([a,b,tip],dye[j],.629);
       m.facet([tip,top,b],dye[j+1],1-rand()*.25);
       m.facet([a,top,tip],dye[j+1],.591+rand()*.29);
       m.facet([core,a,b],dye[0]);
     }
   }
 }
 function maple(m,id,rand){
   const c=id===3?['8a3e29','bb5422','db7727','eb972f','ffc055']:['315638','488448','6b9e45','8db646','b9ce4b'];
   m.rod([0,-.061,0],[.04,.833,.031],.093,'69412c',6,.029);
   for(let i=0;i<6;i++){
     const a=i*2.397,r=i===5?.055:.235*rand()+.115,h=.485+.071*i,x=cos(a)*r,z=sin(a)*r;
     if(i<4)m.rod([.02,.293,0],[x,h,z],.037,'6c3f2a',5,.02);
     m.oval(x,h,z,.256,.233,.237,(k,j)=>tone(c[Math.min(4,j+(i===5?1:0))],.799+rand()*.227),6,4,[rand()*.361,rand()*1.399,.087]);
   }
 }
 function rock(m,id,rand){
   const a=['504c54','70696a','8b8480','b2aa97'];
   for(let j=0;j<(id===6?1:3);j++){
     const x=j*.329,h=j===0?.625:.284+rand()*.133,w=h*(id===6?1.065:.805);
     m.at([x-.129,0,rand()*.345-.154],[.061-rand()*.201,j*1.47,.113+rand()*.25],()=>{
       m.lathe([[-.233,w*.691,w*.782],[h*.35,w,w*.941],[h*.759,w*.873,w*.745,.031],[h,w*.478,w*.477,.065,.014]],
          (i,k)=>k===2&&id===5&&i%3?'7d924c':a[Math.min(3,k+(i%2))],6,.27);
     });
   }
 }
 function tuft(m,id,rand){
   const c=id===7?['558139','a3b84d','cbd457']:id===8?['357752','6c9e44','9bc150']:['2e6940','5a913a','83b841'];
   for(let i=0;i<(id===9?12:6);i++){
     const a=i*2.366,h=(.247+.752*rand())*(id===9?.279:.209);
     m.at([cos(a)*.077,0,sin(a)*.077],[0,-a,0],()=>{
       const j=i%3,w=id===9?.056:.023;
       m.facet([[-w,-.019,0],[w,-.019,0],[h*.438,h,0]],c[j]);
       m.facet([[w,-.019,0],[-w,-.019,0],[h*.438,h,0]],c[j]);
       if(id===9&&i<4)m.oval(h*.438,h,0,.042,.043,.042,i%2?'fff7cf':'ffb220',5,3);
     });
   }
 }
 function mushroom(m){
   for(const [x,h] of [[-.104,.17],[.067,.105]]){
     m.at([x,0,0],[0,0,-x],()=>{
       m.rod([0,-.026,0],[0,h,0],h*.385,'f7dcad',6,h*.224);
       m.lathe([[.867*h,h*.467],[h,h*.921],[1.589*h,h*.584],[1.716*h,h*.236]],(i,j)=>j?'c14219':'e9ab81',8,.25);
       for(let j=0;j<4;j++)m.gem(Math.cos(j*1.57)*h*.657,h*1.413,Math.sin(j*1.57)*h*.657,.02,.029,'fff7df');
     });
   }
 }
 // Stand gravel between the eight lines joining neighbouring cell centres.
 // At offsets a, b=(sqrt(2)-1)a both the straight and the diagonal have b
 // units of clearance. A rock's horizontal radius is at most .854 at scale 1.
 function gravel(x,z,s){
   const u=Math.floor(x)+.5,v=Math.floor(z)+.5;
   const a=.49,b=a*(Math.SQRT2-1),side=Math.abs(x-u)>Math.abs(z-v);
   return [u+(x<u?-1:1)*(side?a:b),v+(z<v?-1:1)*(side?b:a),.116+.086*Math.min(1,s)];
 }
 function geometry(id){
   if(!cache.has(id)){
     const m=new Sculpt(),rand=rng(id*1234+8);
     const build=id<3?fir:id<5?maple:id<7?rock:id<10?tuft:mushroom;
     build(m,id,rand);
     cache.set(id,m.baked().geometry);
   }
   return cache.get(id);
 }
 function scatter(group,list,material=Forge.enamel){
   const dummy=new THREE.Object3D(),mat=new THREE.Color(),byKind=new Map();
   for(const p of list){
     if(!byKind.has(p[0]))byKind.set(p[0],[]);
     byKind.get(p[0]).push(p);
   }
   for(const [id,points] of byKind){
     const mesh=new THREE.InstancedMesh(geometry(id),material,points.length);
     mesh.userData.tuft=id>=7;
     mesh.castShadow=id<7;mesh.receiveShadow=id<7;
     points.forEach(([,x,y,z,s,a,brightness=1],i)=>{
       dummy.position.set(x,y,z);dummy.rotation.set(0,a,0);
       dummy.scale.setScalar(s);dummy.updateMatrix();
       mesh.setMatrixAt(i,dummy.matrix);
       mesh.setColorAt(i,mat.setScalar(brightness));
     });
     mesh.computeBoundingSphere();group.add(mesh);
   }
 }
 return {rng,geometry,gravel,scatter};
})();
