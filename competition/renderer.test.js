'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
const {stage}=require('./runtime');
const {types}=require('../js/core/game');

// Exercise the public browser bundle without a browser dependency in the
// tournament judge. No entrant code is loaded into this context.
const files=stage.filter(file=>!/\/(?:studio|stage|land)\.js$/.test(file));
const source=files.map(file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')).join('\n');
const {T,forge,units,towns,motion,lens,signals}=vm.runInNewContext(source+
  '\n;({T:THREE,forge:Forge,units:PineUnits,towns:PineTowns,motion:PineMotion,lens:PineLens,signals:PineSignals})');
const finite=a=>a.every(Number.isFinite);

function checkShape(built){
  const {geometry:g,joints}=built,{position,normal,color,skinIndex,skinWeight}=g.attributes;
  assert.ok(position.count>0&&g.index.count%3===0);
  assert.equal(new Set(joints.map(b=>b.id)).size,joints.length);
  for(const attr of [position,normal,color]){
    assert.equal(attr.count,position.count);
    assert.ok(finite(attr.array));
  }
  assert.ok(g.index.array.every(i=>i<position.count));
  if(!skinIndex)return;
  assert.equal(skinIndex.count,position.count);
  assert.ok(skinIndex.array.every(i=>i<joints.length));
  for(let i=0;i<position.count;i++)assert.equal(skinWeight.getX(i),1);
}
function snapshot(model){
  model.updateMatrixWorld(true);model.skeleton.update();
  const bones=Array.from(model.skeleton.boneMatrices);
  assert.ok(finite(bones));
  return bones;
}

test('the ten playable unit types and both creatures use separate animated rigs with reproducible poses',()=>{
  assert.deepEqual(Object.keys(units.actors).sort(),Object.keys(types).filter(k=>types[k].step).sort());
  const sizes=new Set();
  for(const kind of Object.keys(units.actors)){
    const built=units.build(kind,0);
    checkShape(built);
    const model=forge.create(built);
    assert.ok(model.isSkinnedMesh&&model.skeleton.bones.length>=12);
    sizes.add(model.geometry.index.count);
    motion.pose(model,kind,.34);
    const idle=snapshot(model);
    motion.pose(model,kind,.34,1,-2,false,0,true,0,.943);
    assert.notDeepEqual(snapshot(model),idle,kind);
    motion.pose(model,kind,.414,0,.44,false,1);
    assert.notDeepEqual(snapshot(model),idle,kind);
    motion.pose(model,kind,.34);
    assert.deepEqual(snapshot(model),idle,kind+' pose after seek');
    model.skeleton.dispose();model.geometry.dispose();
  }
  assert.equal(sizes.size,12);
});

test('team colours change without changing a silhouette or gameplay footprint',()=>{
  for(const k of Object.keys(units.actors).filter(k=>!types[k].bounty)){
    const a=units.build(k,0).geometry,b=units.build(k,1).geometry;
    assert.deepEqual(a.attributes.position.array,b.attributes.position.array);
    assert.notDeepEqual(a.attributes.color.array,b.attributes.color.array);
    a.dispose();b.dispose();
  }
});

test('buildings, resource and vision markers have solid meshes and an upgraded keep',()=>{
  for(const k of [...Object.keys(types).filter(k=>types[k].r!=null),'mine','beacon']){
    const shape=towns.build(k,0);
    checkShape(shape);
    const model=forge.create(shape);
    towns.pose(model,1.13);
    if(model.skeleton){snapshot(model);model.skeleton.dispose()}
    if(k==='base'){
      const upgrade=towns.build(k,1,2);
      checkShape(upgrade);
      assert.ok(upgrade.geometry.boundingBox.max.y>shape.geometry.boundingBox.max.y);
      upgrade.geometry.dispose();
    }
    shape.geometry.dispose();
  }
});

test('picking, zoom anchors and screen projection agree after rotating in 3D',()=>{
  const view=lens.create(112,56,()=>.197);
  for(const orbit of [-1.61,0,.65,3.07])for(const w of [112,30,12,6]){
    const x=56-w/2,y=28-w/4;
    view.set({x,y,w,orbit,pitch:.1});
    view.camera.updateMatrixWorld(true);
    for(const [a,b] of [[.1,.13],[.6,.23],[.5,.5],[.98,.996]]){
      const [u,v]=view.world([a,b]);
      const [sx,sy]=view.project(u,v);
      const projected=new T.Vector3(u,.197,v).project(view.camera);
      assert.ok(Math.hypot(sx-a,sy-b)<1e-8);
      assert.ok(Math.hypot((projected.x+1)/2-a,(1-projected.y)/2-b)<1e-8);
      const [left,top]=view.solve([u,v],[a,b],w,orbit,.1);
      assert.ok(Math.hypot(x-left,y-top)<1e-8);
    }
  }
});

test('an impact is reversible, and losing sight of a unit never plays its death',()=>{
  const a={kind:'guard',id:1,x:5,y:0},b={kind:'bow',id:2,x:5,y:1};
  const frames=Array.from({length:11},(_,tick)=>({
    tick,units:tick>=6?[a]:[a,b],hits:tick===5?[[1,2]]:[],buildings:[],creeps:[],lost:tick===6?[2]:[]
  }));
  const sample=signals.timeline(frames);
  assert.equal(sample(5).actions.get(1).phase,.48);
  assert.equal(sample(6.6).fallen.length,0);
  assert.equal(sample(2.5).hurt.size,0);
  assert.equal(sample(5).hurt.get(2),0);
  frames[6].lost=[];
  assert.equal(signals.timeline(frames)(6.6).fallen[0].u.id,2);
});

test('the gallery keeps weapon tips inside the default phone and desktop frames throughout a swing',()=>{
  const point=new T.Vector3();
  for(const k of Object.keys(units.actors)){
    const eye=types[k].air?.479:.184;
    const model=forge.create(units.build(k,0)),scale=lens.pedestalScale(k);
    const {position,skinIndex}=model.geometry.attributes;
    for(const mode of types[k].hero?[0,1,2,3]:[0,1,2]){
      const views=[];
      for(let j=0;j<16;j++) for(const ratio of [.68,1.12,1.68]){
        const yaw=j*Math.PI/8;
        views.push({...lens.miniature(k,mode,ratio,yaw),a:Math.cos(yaw),b:Math.sin(yaw)});
      }
      for(const u of [0,.21,.31,.42,.48,.64,.83]){
        motion.pose(model,k,u*(mode===3?1.818:1.156),mode===1?1:0,mode>1?u:-2,false,
          mode===3?Math.sin(Math.PI*u):0,mode===1);
        model.updateMatrixWorld(true);model.skeleton.update();
        const transforms=model.skeleton.bones.map((_,i)=>new T.Matrix4().fromArray(
          model.skeleton.boneMatrices,i*16));
        for(let i=0;i<position.count;i++){
          point.fromBufferAttribute(position,i).applyMatrix4(transforms[skinIndex.getX(i)]).multiplyScalar(scale);
          const {x,y,z}=point;
          for(const v of views){
            const h=v.a*x+v.b*z;
            const up=(y-v.middle)*Math.cos(eye)-(v.a*z-v.b*x)*Math.sin(eye);
            if(h<v.left||h>v.right||Math.abs(up)>v.top)
              assert.fail(k+' mode '+mode+' at '+u+' projects outside '+JSON.stringify({h,up,v}));
          }
        }
      }
    }
    model.geometry.dispose();model.skeleton.dispose();
  }
});

test('idle hero cloaks stay down, including after a strike or teleport',()=>{
  for(const k of ['vanguard','sage']){
    const model=forge.create(units.build(k,0)),b=model.poseMap.cape;
    const angles=()=>[b.rotation.x,b.rotation.y,b.rotation.z];
    motion.pose(model,k,0);
    const rest=angles();
    motion.pose(model,k,.65,1,.42);
    assert.notDeepEqual(angles(),rest);
    for(let i=0;i<=120;i++){
      motion.pose(model,k,i/20,0,-2,false,0,false,1.5);
      assert.deepEqual(angles(),rest);
    }
    model.skeleton.dispose();model.geometry.dispose();
  }
});

test('turns, footfalls and stops are continuous while streaming and reversible when seeking',()=>{
  for(const [k,rate] of Object.entries(motion.cadence)){
    assert.ok(rate>=(types[k].air?.3:1)&&rate<2);
    const span=types[k].step,frames=[];
    for(let i=0;i<4*span+10;i++){
      const leg=Math.floor(i/span),head=[1,1,-1,-1][leg]||0;
      const x=[7,8,9,8][leg]||7;
      const unit={id:1,kind:k,side:0,x:x+head,y:4,span,fromX:x,fromY:4,walk:head?span-i%span:0};
      frames.push({tick:i,units:[unit],creeps:[],buildings:[],hits:[]});
    }
    const stream=frames.slice(0,span+1),live=signals.timeline(stream,{types});
    const sample=signals.timeline(frames,{types});
    stream.push(...frames.slice(span+1));
    function pose(t,source=sample){return source(t).motion(frames[Math.floor(t)].units[0],t)}
    const mid=pose(span+.25);
    let old=pose(0);
    for(let i=1;i<=(frames.length-2)*10;i++){
      const t=i/10,p=pose(t);
      assert.ok(Math.abs(p.yaw-old.yaw)<.071,k+' angular speed');
      assert.ok(Math.abs(p.x-old.x)<.08,k+' translation');
      assert.ok(Math.abs(p.walk-old.walk)<=.041,k+' gait envelope');
      assert.ok(p.cycles>=old.cycles&&p.cycles-old.cycles<=.021);
      assert.deepEqual(p,pose(t,live));
      old=p;
    }
    assert.equal(old.walk,0);
    assert.equal(old.x,7.5);
    assert.ok(Math.abs(old.cycles-rate*4*span/10)<1e-9);
    assert.deepEqual(pose(span+.25),mid);
  }
});

test('touch projection respects the live viewport in portrait and landscape',()=>{
  const v=lens.create(112,56,()=>.26);
  for(const ratio of [.32,.61,1.67]){
    const w=22,h=w*ratio,x=19,y=11;
    v.set({x,y,w,h,orbit:.79,pitch:.1});
    v.camera.updateMatrixWorld(true);
    const uv=[.43,.08],anchor=v.world(uv);
    const screen=new T.Vector3(anchor[0],.26,anchor[1]).project(v.camera);
    assert.ok(Math.hypot((screen.x+1)/2-uv[0],(1-screen.y)/2-uv[1])<1e-8);
    const [u,z]=v.solve(anchor,uv,w,.79,.1,ratio);
    assert.ok(Math.hypot(u-x,z-y)<1e-8);
  }
});

test('at normal speed the planted boot or hoof stays close to its ground contact',()=>{
  for(const [k,rate] of Object.entries(motion.cadence)){
    if(k==='sage'||types[k].air)continue; // No planted feet while airborne.
    const model=forge.create(units.build(k,0)),span=types[k].step;
    model.scale.setScalar(units.actors[k]);
    const foot=model.poseMap.ankle1&&!model.poseMap.spine?model.poseMap.ankle1:model.poseMap['paw1:1'];
    const z=[],y=[];
    for(let i=-6;i<=6;i++){
      const cycles=(Math.PI+.1*i)/(2*Math.PI),time=cycles/rate;
      motion.pose(model,k,time,1,-2,false,0,false,0,cycles,span);
      model.position.z=time*10/span;
      model.updateMatrixWorld(true);
      const p=foot.getWorldPosition(new T.Vector3());
      z.push(p.z);y.push(p.y);
    }
    assert.ok(Math.max(...z)-Math.min(...z)<(k==='rider'?.08:.033),k+' sliding');
    assert.ok(Math.max(...y)-Math.min(...y)<.045,k+' lifting');
    model.skeleton.dispose();model.geometry.dispose();
  }
});

test('software fallback renders the same moving rig, with depth independent of draw order',()=>{
  const out={};
  const ctx={
    resetTransform(){},clearRect(){},drawImage(){},
    createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},
    putImageData(image){out.pixels=Buffer.from(image.data)}
  };
  const fake=()=>({getContext:()=>ctx});
  const cpu=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/3d/raster.js'),'utf8')+
    '\nPineRaster',{THREE:T,Forge:forge,document:{createElement:fake}});
  const backend=cpu.create(fake()),scene=new T.Scene();
  const camera=new T.OrthographicCamera(-2,2,3.5,-.5,.1,40);
  camera.position.z=9;
  const hero=forge.create(units.build('vanguard',0)),foe=forge.create(units.build('guard',1));
  hero.position.z=1;foe.position.set(.4,0,-1);
  scene.add(hero,foe);
  const render=walk=>{
    motion.pose(hero,'vanguard',.3,walk);
    backend.render(scene,camera);
    return out.pixels;
  };
  backend.setSize(128,128);
  const idle=render(0);
  assert.ok(idle.filter((c,i)=>i%4===3&&c).length>750);
  assert.equal(render(1).equals(idle),false);
  scene.children.reverse();
  assert.ok(render(0).equals(idle));
  backend.setSize(90,180);
  assert.equal(render(1).length,90*180*4);
  backend.dispose();
});

test('flybys and last strikes fit the wings and target from every approach or manual angle',()=>{
  const flat=lens.create(160,80,()=>0);
  for(let i=0;i<24;i++){
    const angle=i*Math.PI/12,points=[];
    for(let t=-1;t<=1;t+=.5){
      points.push([80+Math.cos(angle)*7+t,40+Math.sin(angle)*7+t*.5,3.1+t*.42,1.75,.88]);
      points.push([80,40,.96,1.8,1.24]);
    }
    for(const angle of [undefined,{orbit:0,pitch:0},{orbit:i*.711,pitch:.43},{orbit:-i*.613,pitch:-.24}]){
      const a=lens.encounter(160,points,angle);
      assert.deepEqual(a,lens.encounter(160,points,angle));
      if(angle)assert.deepEqual([a.orbit,a.pitch],[angle.orbit,angle.pitch]);
      const w=a.span,h=w/2;
      flat.set({x:a.x-w/2,y:a.z-h/2,w,h,orbit:a.orbit,pitch:a.pitch});
      for(const [x,z,y,rx,ry] of points) {
        const [u,v]=flat.project(x,z,y);
        assert.ok(Math.abs(u-.5)+rx/w<.5);
        assert.ok(Math.abs(v-.5)+ry/h<.5);
      }
    }
  }
});
