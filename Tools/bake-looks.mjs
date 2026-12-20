// Shared full-body rigs for on-foot actors. The atlas stores joint transforms,
// never per-frame copies of the six meshes. Each column is an existing pose
// from the browser, in Unreal centimetres with forward X, right Y and up Z.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import * as T from '../Match/public/lib/three.js';
import {castNames,gear} from '../Match/public/sim.mjs';
import {PLAYER_SCALE} from '../Match/public/hit-rig.mjs';
import {newBody,pose} from '../Match/public/actors.mjs';
import {fullOutfit} from './bake-sleeves.mjs';
import {drape} from '../Match/public/tailor.mjs';
import {equipment} from '../Match/public/style-runner.mjs';
import {GLTFLoader} from '../Match/public/lib/GLTFLoader.js';

const cycle=(n,f)=>Array.from({length:n},(_,i)=>f(i/n));
const movement=(speed,params={})=>cycle(8,t=>({speed,phase:Math.PI*2*t,...params}));
export const poses=[
  ...cycle(4,t=>({clock:t*2.5})),
  ...movement(2),...movement(4.8),...movement(6.6),
  ...movement(4.8,{forward:0,strafe:1}),...movement(4.8,{forward:0,strafe:-1}),
  ...movement(4.8,{forward:-1}),...movement(3,{duck:1}),
  {duck:1},{jump:true,air:.16},{jump:true,air:.47},{jump:true,air:.41,vy:-6},
  {land:1},{slide:true},{hurt:.85},{load:1},{recoil:1}
];
export const pitches=[-1,-.5,0,.5,1];
const axis=[2,0,1],sign=[1,-1,1];
export function worldFrame(body,gun,slot,pitch,state){
  gun.userData.slot=slot;gun.visible=slot<gear.length;
  pose(body,{...state,pitch,gun});body.updateMatrixWorld(true);body.skeleton.update();
  gun.updateMatrix();
  const m=body.skeleton.boneMatrices,frame=new Float32Array(15*12);
  // Both position and direction vectors enter in Unreal bind coordinates.
  // The handheld prop stays in the scene frame, facing -Z in the browser.
  for(let b=0;b<15;b++){
    const mat=b===14?gun.matrix.elements:m;
    const factor=b===14?[-1,1,1]:sign;
    for(let i=0;i<3;i++)for(let j=0;j<4;j++){
      const scale=j===3?100:factor[j];
      frame[12*b+4*i+j]=factor[i]*scale*mat[(b===14?0:b*16)+4*(j===3?3:axis[j])+axis[i]]
    }
  }
  assert(frame.every(Number.isFinite));
  return frame
}
// Use the actual equipment attachment transforms from the client. Native
// stores these surface codes in the same skin section to avoid extra draws.
export const bagColor=new URL('../Content/ArtSources/shoulder-bag.jpg',import.meta.url);
const bagFile=new URL('../Match/public/art/sling.glb',import.meta.url);
export function bagPhoto(){
  const raw=fs.readFileSync(bagFile),end=20+raw.readUInt32LE(12);
  const gltf=JSON.parse(raw.toString('utf8',20,end));
  const tex=gltf.materials[0].pbrMetallicRoughness.baseColorTexture.index;
  const image=gltf.images[gltf.textures[tex].source];
  assert.equal(image.mimeType,'image/jpeg');
  const {byteOffset=0,byteLength}=gltf.bufferViews[image.bufferView];
  return raw.subarray(end+8+byteOffset,end+8+byteOffset+byteLength)
}
export async function wornParts(look){
  const base=drape(await fullOutfit(look),look),parts=[{geo:base,code:0}];
  if(look!==1&&look!==5)return parts;
  const loader=new GLTFLoader().register(()=>({
    name:'geometryOnly',loadMaterial:async()=>new T.MeshStandardMaterial()
  }));
  const b=fs.readFileSync(bagFile);
  const {scene:sling}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');
  const body=newBody({geo:base,material:new T.MeshStandardMaterial()});
  equipment(body,{sling},true,0xf3ad24,look);
  body.updateMatrixWorld(true);
  const mount=body.skeleton.bones[0];
  assert.equal(mount.children.length,3);
  for(const [k,group] of mount.children.entries())group.traverse(o=>{
    if(!o.isMesh)return;
    const geo=o.geometry.clone();
    // The bag uses normalized 16-bit positions. Applying a translation
    // before expanding them to metres would wrap values beyond ±1.
    for(const key of ['position','normal']){
      const a=geo.attributes[key];
      if(!a.normalized)continue;
      const buffer=new T.Float32BufferAttribute(new Float32Array(3*a.count),3);
      for(let j=0;j<a.count;j++)buffer.setXYZ(j,a.getX(j),a.getY(j),a.getZ(j));
      geo.setAttribute(key,buffer)
    }
    geo.applyMatrix4(o.matrixWorld);
    if(!geo.index)geo.setIndex([...Array(geo.attributes.position.count).keys()]);
    if(o.material.side===T.DoubleSide){
      const idx=[...geo.index.array];
      geo.setIndex(idx.concat(idx.slice().reverse()))
    }
    parts.push({geo,code:k+1})
  });
  return parts
}
export async function bakeLooks(){
  const buffers=[],push=a=>buffers.push(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
  const header=(...items)=>push(Int32Array.from(items));
  assert.equal(poses.length,69);
  header(0x31545343,castNames.length,gear.length+1,poses.length,pitches.length,14);
  push(Float32Array.of(PLAYER_SCALE));
  for(const [i,name] of castNames.entries()){
    const parts=await wornParts(i);
    const count=parts.reduce((sum,t)=>sum+t.geo.attributes.position.count,0);
    const records=new Float32Array(18*count),indices=[];
    let base=0;
    for(const {geo,code} of parts){
      const a=geo.attributes;
      for(let j=0;j<a.position.count;j++){
        const p=new T.Vector3().fromBufferAttribute(a.position,j);
        const n=new T.Vector3().fromBufferAttribute(a.normal,j);
        const weights=code?[-code,1,0,0,0,0,1,0,0,0]:[
          a._fabric.getX(j),a._cavity.getX(j),...a.skinIndex.array.subarray(4*j,4*j+4),
          ...a.skinWeight.array.subarray(4*j,4*j+4)];
        records.set([p.z*100,-p.x*100,p.y*100,n.z,-n.x,n.y,a.uv?.getX(j)??0,a.uv?.getY(j)??0,
          ...weights],18*(base+j));
      }
      for(const index of geo.index.array)indices.push(index+base);
      base+=a.position.count
    }
    header(count,indices.length);
    assert(records.every(Number.isFinite));
    push(records);push(Uint32Array.from(indices));
    console.log(name,count,indices.length/3,'triangles')
  }
  const body=newBody({geo:new T.BufferGeometry(),material:new T.MeshStandardMaterial()}),gun=new T.Object3D();
  for(let slot=0;slot<=gear.length;slot++)for(const pitch of pitches)for(const state of poses){
    push(worldFrame(body,gun,slot,pitch,state))
  }
  return Buffer.concat(buffers)
}
if(fileURLToPath(import.meta.url)===process.argv[1]){
  const bytes=await bakeLooks(),target=new URL('../Content/City/Looks.bin',import.meta.url);
  if(process.argv.includes('--verify')){
    assert(bytes.equals(fs.readFileSync(target)),'Stale playable character data');
    assert(bagPhoto().equals(fs.readFileSync(bagColor)),'Stale bag atlas')
  }else{
    fs.writeFileSync(target,bytes);
    fs.writeFileSync(bagColor,bagPhoto())
  }
  console.log(bytes.length,'bytes')
}
