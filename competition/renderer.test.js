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

test('the seven playable unit types and both creatures use separate animated rigs with reproducible poses',()=>{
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
  assert.equal(sizes.size,9);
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
  const eye=.184,point=new T.Vector3();
  for(const k of Object.keys(units.actors)){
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
