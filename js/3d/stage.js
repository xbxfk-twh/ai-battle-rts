'use strict';
// The renderer owns no game state. The frame index, simulation camera and
// tick are its only inputs. Reuse GPU resources when the observer changes.
function renderer(canvas,frames,ruleSet){
 const T=THREE,{teams}=Forge,{min,max,abs,sin,cos,PI}=Math;
 const s=frames[0],W=s.terrain[0].length,H=s.terrain.length;
 const rules=ruleSet||Pine.rulesFor(s.size||'small',s.beacons?9:s.openField?6:s.effects?5:4);
 let r=PineStudio.device(canvas);
 canvas.style.aspectRatio='2 / 1';
 const scene=new T.Scene(),land=PineLand.create(s,r.cpu),lens=PineLens.create(W,H,land.height);
 let signals=PineSignals.overlay(canvas,lens);
 let sample=PineSignals.timeline(frames,rules);
 let chosen=new Set();
 const actors=new Map(),owned=new Set(),placements=new Map();
 const own=item=>(owned.add(item),item);
 const sun=new T.DirectionalLight(0xffeac5,2.534),rim=new T.DirectionalLight(0x9cddff,1.906);
 rim.position.set(3,2,-8);sun.castShadow=true;
 Object.assign(sun.shadow.camera,{near:.5,far:114});
 sun.shadow.mapSize.set(1024,1024);
 sun.shadow.radius=2.21;sun.shadow.normalBias=.029;sun.shadow.bias=-.00031;
 scene.add(land.group,new T.HemisphereLight(0xfff8ef,0x9da6c3,1.61),sun,sun.target,rim);
 const ghosts=own(new T.MeshLambertMaterial({vertexColors:true,transparent:true,opacity:.446,depthWrite:false}));
 const silhouettes=teams.map((p,i)=>own(new T.MeshBasicMaterial({
   color:i===0?0x68c2ff:i===1?0xff886d:0xffdb91,depthFunc:T.GreaterDepth,depthWrite:false
 })));
 const terrainMat=own(new T.MeshLambertMaterial({vertexColors:true}));
 const flash=own(new T.MeshStandardMaterial({vertexColors:true,emissive:0xff7731,emissiveIntensity:.589}));
 const rubble=PineGrove.geometry(5);
 const details=[],matrix=new T.Object3D();
 const baseColor=new T.Color(),glowColor=new T.Color();
 function batch(shape,opts){
   const material=own(new T.MeshBasicMaterial({depthWrite:false,transparent:true,...opts}));
   const m=new T.InstancedMesh(own(shape),material,256);
   m.frustumCulled=false;m.count=0;m.instanceMatrix.setUsage(T.DynamicDrawUsage);
   m.renderOrder=1+details.length;details.push(own(m));scene.add(m);return m;
 }
 const shadows=batch(new T.PlaneGeometry(2,2),{color:0x0b1726,opacity:.804,map:PineStudio.spot});
 const flightShade=batch(new T.PlaneGeometry(2,2),{color:0x101d2f,opacity:.321,map:PineStudio.spot});
 const shine=batch(new T.PlaneGeometry(2,2),{map:PineStudio.spot,opacity:.415,blending:T.AdditiveBlending});
 const discs=batch(new T.RingGeometry(.892,1,38),{opacity:.904});
 const inlay=batch(new T.RingGeometry(.963,1,46),{opacity:.977});
 function decal(m,x,y,z,r,d,color){
   if(m.count>=m.instanceMatrix.count)return;
   matrix.rotation.set(-PI/2,0,0);matrix.position.set(x,y,z);matrix.scale.set(r,d,1);
   matrix.updateMatrix();m.setMatrixAt(m.count,matrix.matrix);
   if(color)m.setColorAt(m.count,color);
   m.count++;
 }
 const scaffold=[],quivers=[];
 const starts=new WeakMap(),tip=new T.Vector3();
 let archer;
 function elevation(x,z,end){
   const run=Math.hypot(end.x-x,end.z-z);
   const rise=end.h+land.height(end.x,end.z)-land.height(x,z)-.879;
   return min(.69,max(-.27,Math.atan2(rise+min(.76,.211*run),run)));
 }
 // A projectile is independent of the shooter's recovery, movement and
 // visibility. Evaluate the nock at release even when seeking mid-flight.
 function launch(e,state){
   if(starts.has(e))return starts.get(e);
   const u=frames[Math.floor(e.release)]?.units.find(p=>p.id===e.a.id)||e.a;
   const {x,z,walk,yaw,cycles}=state.motion(u,max(0,e.release));
   const o=archer??=PineStudio.make('bow');
   PineMotion.pose(o,'bow',e.release/Pine.HZ,walk,.48,false,0,false,
     Math.abs(u.id)*.483,cycles,rules.types.bow.step,elevation(x,z,e.end));
   o.position.set(x,land.height(x,z),z);o.rotation.set(0,yaw,0,'YXZ');
   o.scale.setScalar(PineUnits.actors.bow);
   const p=o.poseMap.gear1.localToWorld(new T.Vector3(.036,.039,.623));
   starts.set(e,p);return p;
 }
 function shoot(state,time,unit){
   // At map zoom even a broadhead would be subpixel. Keep the high-contrast
   // line there. Close views get depth-tested arrows aligned with each bow.
   if(unit<58)return;
   for(const e of state.events){
     if(e.type!=='hit'||e.a.kind!=='bow'||time<e.release||time>=e.tick)continue;
     const side=e.a.side;
     let m=quivers[side];
     if(!m){
       const shape=new Forge.Sculpt();
       Armory.arrow(shape,teams[side]);
       m=quivers[side]=own(new T.InstancedMesh(own(shape.baked().geometry),Forge.enamel,96));
       m.frustumCulled=false;m.count=0;m.instanceMatrix.setUsage(T.DynamicDrawUsage);
       details.push(m);scene.add(m);
     }
     if(m.count>=m.instanceMatrix.count)continue;
     const {x,z,h}=e.end;
     tip.set(x,land.height(x,z)+h,z);
     Armory.fly(matrix,launch(e,state),tip,(time-e.release)/(e.tick-e.release));
     matrix.updateMatrix();m.setMatrixAt(m.count++,matrix.matrix);
     (state.arrows??=new Set()).add(e);
   }
 }
 function release(rec){
   PineTowns.construct(rec.model,1);
   PineStudio.disposeActor(rec.model);rec.brace?.removeFromParent();
 }
 function get(key,k,side,tier,spent){
   const tag=k+side+'-'+tier+(spent?'x':'');
   let rec=actors.get(key);
   if(rec&&rec.tag===tag)return rec;
   if(rec)release(rec);
   const model=spent?new T.Mesh(rubble,terrainMat):PineStudio.make(k,side,tier);
   scene.add(model);
   rec={tag,model};actors.set(key,rec);return rec;
 }
 function view(rect){
   lens.set(rect);
   const x=rect.x+rect.w/2,z=rect.y+rect.h/2;
   const margin=max(6,rect.w*.721,rect.h);
   sun.position.set(x-23,36,z+18);sun.target.position.set(x,0,z);
   const camera=sun.shadow.camera;
   Object.assign(camera,{left:-margin,right:margin,top:margin,bottom:-margin});camera.updateProjectionMatrix();
   r.shadowMap.enabled=!r.cpu&&rect.w<42&&canvas.clientWidth>=640;
 }
 function draw(time,rect=lens.view){
   const s=frames[Math.min(frames.length-1,max(0,Math.floor(time)))];
   if(!s)return;
   const width=canvas.clientWidth||canvas.parentElement.clientWidth||920;
   const dpr=min(2,window.devicePixelRatio||1,(r.cpu?1100:1920)/width),w=max(2,Math.round(width*dpr/2)*2);
   const h=Math.round(w*rect.h/rect.w);
   if(canvas.width!==w||canvas.height!==h)r.setSize(w,h,false);
   view(rect);
   const t=time/Pine.HZ,far=rect.w>=48,unit=w/rect.w/dpr;
   land.update(t,s,rect.w);
   for(const m of details)m.count=0;
   for(const rec of actors.values()){rec.model.visible=false;if(rec.brace)rec.brace.visible=false}
   const state=sample(time),items=[],visible=new Set();
   const all=[...s.buildings,...s.mines,...s.beacons||[],...s.creeps,...s.units];
   placements.clear();
   function place(u,fall=0){
     const k=u.id<0?'beacon':u.kind||'mine';
     const mobile=!!PineUnits.actors[k],spec=rules.types[k],size=spec?.r?1.48:.609;
     const stride=mobile&&state.motion(u,time);
     const x=mobile?stride.x:u.x+.5,z=mobile?stride.z:u.y+.5;
     const air=spec?.air,altitude=air?stride.altitude:0;
     const y=land.height(x,z),[cx,cz]=lens.project(x,z,altitude,y);
     const side=PineStudio.sideFor(k,u.side??u.owner),id=u.id;
     visible.add(id);
     const offX=max(.034,2/rect.w),offZ=offX/lens.projection.ratio;
     if(cx<-offX||cx>1+offX||cz<-offZ||cz>1+offZ*2.4)return;
     const tier=u.tier||1,spent=k==='mine'&&u.gold===0;
     const rec=get(id,k,side,tier,spent),o=rec.model;
     const phase=Math.abs(id)*.483;
     const action=state.actions.get(id),hit=state.hurt.get(id);
     const hero=!!u.level,work=!u.walk&&(u.work>0||['repair','build'].includes(u.order?.[0]));
     const h=mobile?PineMotion.offsets[k]:spent?.541:PineTowns.heights[k]+(tier===2?.556:0);
     let facing=0,lean=0,bank=0,above=altitude,shade=1;
     let scale=mobile?PineUnits.actors[k]:k==='tower'?.779:k==='farm'?.877:spent?.921:1;
     if(mobile){
       o.renderOrder=3;
       // Draw the same articulated shape through scenery, before the visible
       // fragments of the character. No second skeleton or faded building.
       if(!rec.outline){
         const view=new T.SkinnedMesh(o.geometry,silhouettes[side]);
         view.bind(o.skeleton,o.bindMatrix);view.frustumCulled=false;
         view.renderOrder=2;rec.outline=view;o.add(view);
       }
       rec.outline.visible=!far;
       facing=stride.yaw;
       if(air)bank=stride.bank||0;
       const pitch=k==='bow'&&action?.end?elevation(x,z,action.end):0;
       PineMotion.pose(o,k,t,stride.walk,action?.phase??-2,work,state.cast.get(id),u.cargo,phase,stride.cycles,spec.step,pitch);
       if(fall){
         lean=-fall*1.411;
         scale*=1-.82*fall**3;
         above=altitude*(1-fall*fall)-fall*.369;
         if(air)bank+=fall*(side?1:-1)*1.79;
       }
       if(hit!=null&&!fall){lean-=.107*sin(PI*hit);above+=.079*sin(PI*hit)}
     }else{
       facing=spent?phase:side===1?-.136:side===0?.094:.298;
       PineTowns.pose(o,t,phase);
       const progress=u.left?PineTowns.progress(u,spec,time%1,fall?null:frames[Math.floor(time)+1]?.buildings):1;
       shade=(1-fall)*min(1,.211+progress*17);
       if(fall)above-=h*fall*.914;
       if(spec?.build)PineTowns.construct(o,progress);
       if(u.left){
         if(!rec.brace){
           rec.brace=new T.Mesh(scaffold[side]??=own(PineTowns.scaffolding(side)),terrainMat);
           scene.add(rec.brace);
         }
         rec.brace.castShadow=rec.brace.receiveShadow=!u.remembered;
         rec.brace.visible=true;rec.brace.position.set(x,y+above,z);rec.brace.rotation.y=facing;
         rec.brace.scale.set(size*2.139,.609+progress*h*.591,size*2.026);
       }
     }
     o.visible=true;
     o.castShadow=!u.remembered&&!spent;
     o.position.set(x,y+above,z);o.rotation.set(lean,facing,bank,'YXZ');o.scale.setScalar(scale);
     o.material=u.remembered?ghosts:spent?terrainMat:hit!=null&&hit<.281?flash:Forge.enamel;
     const radius=air?1.738*scale:(mobile?(k==='rider'?.987:k==='bear'?.952:.734)*scale:size*1.285);
     if(!air)decal(shadows,x,y+.027,z,radius*shade,radius*.849*shade);
     else if(!r.shadowMap.enabled)decal(flightShade,x,y+.027,z,radius,radius*.494);
     if(hero||k==='beacon'){
       const r=hero?.809:.824,pulse=sin(t*3.246+phase);
       baseColor.set(teams[side].ui);
       glowColor.copy(baseColor).multiplyScalar(1.4);
       decal(shine,x,y+.043,z,r*(1.546+.127*pulse),r*(1.546+.127*pulse),glowColor);
       decal(discs,x,y+.061,z,r,r,baseColor);
       if(hero){
         glowColor.set(u.shield?'#83ffdc':'#ffdd7e');
         decal(inlay,x,y+.079,z,r*1.096,r*1.096,glowColor);
       }
     }else if(!rect.clean&&mobile&&side!==2&&k!=='worker'&&(!air||unit<36)){
       baseColor.set(teams[side].ui);
       const unitRing=air?.519:.478;
       decal(discs,x,y+.033,z,unitRing,unitRing,baseColor);
     }
     if(!fall&&chosen.has(id)){
       const radius=air?.816:mobile?(hero?1.045:k==='rider'?.774:.561):spec?.r?1.922:.937;
       baseColor.set(side===1?'#ff9076':side===0?'#a1ffce':'#fff3ac');
       decal(radius<.8?discs:inlay,x,y+.107,z,radius,radius,baseColor);
     }
     if(!fall){
       const record={u,x,z,h:above,k,size:h*scale,side};
       items.push(record);
       const [a,b]=lens.project(x,z,above+h*scale*.769,y);
       placements.set(id,{u,x:a,top:b,foot:cz,r:air?scale*1.178:mobile?max(.387,scale*.541):size,
         anchor:air?lens.project(x,z,above+h*scale*.61,y):null});
     }
   }
   for(const u of all)place(u);
   for(const e of state.fallen)place(e.u,max(.001,(time-e.tick)/7));
   for(const [id,rec] of actors)if(!visible.has(id)){release(rec);actors.delete(id)}
   shoot(state,time,unit);
   for(const m of details){
     m.visible=m.count>0;m.instanceMatrix.needsUpdate=true;
     if(m.instanceColor)m.instanceColor.needsUpdate=true;
     m.computeBoundingSphere();
   }
   r.render(scene,lens.camera);
   signals.draw(time,s,state,rules,items,dpr,rect.clean);
   return s;
 }
 // Keep the motion timeline and camera when a lost device is replaced.
 draw.rebind=next=>{
   signals.dispose();
   canvas=next;r=PineStudio.device(canvas);
   signals=PineSignals.overlay(canvas,lens);
 };
 draw.choose=ids=>{
   if(ids.length===chosen.size&&ids.every(id=>chosen.has(id)))return false;
   chosen=new Set(ids);return true;
 };
 draw.icon=PineStudio.icon;
 draw.project=lens.project;draw.world=lens.world;draw.solve=lens.solve;draw.view=view;
 draw.source=list=>{frames=list;sample=PineSignals.timeline(list,rules)};
 draw.anchor=id=>placements.get(id)?.anchor;
 let lastTake;
 // Use the current orbit for the last stand. Fit the firing line once per
 // angle, so late reinforcements and tall wings stay in the same shot.
 draw.encounter=(shot,angle)=>{
   if(angle&&lastTake?.shot===shot&&angle.orbit===lastTake.view.orbit&&angle.pitch===lastTake.view.pitch)return lastTake.view;
   const points=[],ids=shot.senders?[...shot.senders,shot.id]:[shot.sender,shot.id];
   for(let i=shot.start??max(0,shot.tick-9);i<=min(frames.length-1,shot.tick+4);i++){
     const f=frames[i];
     for(const id of ids){
       const u=f.units.find(o=>o.id===id)||f.buildings.find(o=>o.id===id&&!o.remembered);
       if(!u)continue;
       const scale=PineUnits.actors[u.kind];
       if(scale){
         const {x,z,altitude}=sample(i).motion(u,i);
         const h=scale*PineMotion.offsets[u.kind],air=PineFlight.air(u.kind);
         points.push([x,z,land.height(x,z)+(altitude||0)+h*.57,air?1.69:.818,h*(air?.711:.62)]);
       }else{
         const x=u.x+.5,z=u.y+.5,h=PineTowns.heights[u.kind];
         points.push([x,z,land.height(x,z)+h*.49,rules.types[u.kind].r?1.8:.84,h*.58]);
       }
     }
   }
   const view=PineLens.encounter(W,points,angle);
   if(angle)lastTake={view,shot};
   return view;
 };
 draw.follow=(u,time,span,orbit,pitch,ratio=.5)=>{
   const p=sample(time).motion(u,time);
   const focus=(p.altitude||0)+PineMotion.offsets[u.kind]*PineUnits.actors[u.kind]*.58;
   return lens.solve([p.x,p.z],[.5,.5],span,orbit,pitch,ratio,focus);
 };
 draw.pick=([x,y],pad=0)=>{
   const w=lens.projection.span;
   let best=Infinity,picked;
   for(const p of placements.values()){
     const dx=abs(x-p.x)*w,dz=max(0,p.top-y,y-p.foot)*w*lens.projection.ratio;
     const penalty=PineUnits.actors[p.u.kind]?0:.301;
     const d=Math.hypot(dx,dz)/p.r+.28*abs((p.anchor?.[1]??p.foot)-y)*w*lens.projection.ratio+penalty;
     if(dx<p.r+pad&&dz<p.r*.704+pad&&d<best){picked=p.u;best=d}
   }
   return picked;
 };
 draw.dispose=()=>{
   signals.dispose();land.dispose();PineStudio.disposeActor(archer);
   for(const rec of actors.values())release(rec);
   sun.shadow.dispose();
   for(const resource of owned)resource.dispose();
   actors.clear();owned.clear();placements.clear();r.renderLists.dispose();scene.clear();
 };
 return draw;
}
