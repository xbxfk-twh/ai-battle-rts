'use strict';
// Run only when rebuilding the vendored browser library. Headless games have
// no dependency on npm, a graphics driver or a network connection.
const fs=require('node:fs'),path=require('node:path');
const workspace=path.resolve(__dirname,'../artifacts/three');
const fromTools=require('node:module').createRequire(path.join(workspace,'package.json'));
const builder=fromTools('esbuild');
const source=path.resolve(path.dirname(fromTools.resolve('three')),'..');
const version=JSON.parse(fs.readFileSync(path.join(source,'package.json'),'utf8')).version;
if(version!=='0.188.0'||builder.version!=='0.28.2')throw Error('Expected three@0.188.0 and esbuild@0.28.2');
const license=fs.readFileSync(path.join(source,'LICENSE'),'utf8').trim();
const api=`AdditiveBlending,Bone,BufferGeometry,CanvasTexture,Color,DataTexture,DirectionalLight,
DynamicDrawUsage,Euler,Float32BufferAttribute,GreaterDepth,Group,HemisphereLight,InstancedMesh,
LinearFilter,Matrix4,Mesh,MeshBasicMaterial,MeshLambertMaterial,MeshStandardMaterial,Object3D,
OrthographicCamera,PCFShadowMap,PlaneGeometry,Points,PointsMaterial,Quaternion,RingGeometry,Scene,
Skeleton,SkinnedMesh,SRGBColorSpace,Uint16BufferAttribute,Vector2,Vector3,WebGLRenderer`;
const outfile=path.join(__dirname,'../assets/three.js');
builder.buildSync({
  stdin:{contents:'export {'+api+'} from "three"',resolveDir:workspace},
  target:'es2021',format:'iife',globalName:'THREE',minify:true,bundle:true,legalComments:'none',
  banner:{js:'/*! three.js r188 · bundled for Pinefront with esbuild 0.28.2\n'+license+'\n*/'},outfile
});
console.log(path.basename(outfile),fs.statSync(outfile).size,'bytes');
