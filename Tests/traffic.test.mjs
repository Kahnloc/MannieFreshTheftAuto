import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readModel} from '../Tools/motor-asset.mjs';
import {fittedMotor} from '../Match/public/motors.mjs';
import {pose} from '../Match/public/actors.mjs';
import {fleet,isBike} from '../Match/public/city.mjs';
import * as T from '../Match/public/lib/three.js';

const art=name=>new URL('../Match/public/art/'+name+'.glb',import.meta.url);
function audit(name){
  const file=fs.readFileSync(art(name));
  const g=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)));
  assert.equal(file.readUInt32LE(8),file.length);
  assert(g.buffers.every(b=>!b.uri));
  const sections=g.meshes.flatMap(m=>m.primitives);
  let triangles=0;
  for(const part of sections){
    const {POSITION,NORMAL,TEXCOORD_0}=part.attributes;
    assert.equal(g.accessors[POSITION].count,g.accessors[NORMAL].count);
    if(g.materials[part.material].pbrMetallicRoughness.baseColorTexture){
      assert.equal(g.accessors[POSITION].count,g.accessors[TEXCOORD_0].count);
    }
    const count=g.accessors[part.indices].count;
    assert(count>0&&count%3===0);triangles+=count/3;
  }
  return {triangles,bytes:file.length,draws:sections.length}
}
test('the nine mobile close-ups fit the existing vehicle budget including their distance models',()=>{
  let bytes=0;
  for(let i=0;i<9;i++){
    const key=i===3?'vector':'motor'+i;
    const big=audit(key),mobile=audit('mobile/'+key),far=audit('v'+i);
    assert(mobile.triangles<=15000&&mobile.triangles<big.triangles,key);
    assert(far.triangles<mobile.triangles&&far.triangles<=10500,key);
    assert.equal(far.draws,1);
    bytes+=far.bytes+mobile.bytes
  }
  assert(bytes<6543324,'Playtest 18 mobile traffic budget exceeded')
});

test('mobile wheels are round, grounded and aligned to the desktop assemblies',async()=>{
  for(let t=0;t<9;t++){
    const name=t===3?'vector':'motor'+t;
    const wheels=async key=>{
      const model=fittedMotor(await readModel(art(key)),t),axles=new Map();
      for(const mesh of model.children){
        const id=mesh.userData.axle;
        if(!id)continue;
        if(!axles.has(id))axles.set(id,new T.Box3());
        axles.get(id).union(mesh.geometry.boundingBox)
      }
      return axles
    };
    const desktop=await wheels(name),mobile=await wheels('mobile/'+name);
    assert.equal(desktop.size,isBike(t)?2:4);
    assert.equal(desktop.size,mobile.size);
    for(const [id,box] of mobile){
      const size=box.getSize(new T.Vector3()),target=desktop.get(id).getCenter(new T.Vector3());
      assert(Math.abs(size.y-size.z)<.0001);
      assert(Math.abs(box.min.y)<.0001);
      assert(target.distanceTo(box.getCenter(new T.Vector3()))<.04,fleet[t][0]+' '+id)
    }
  }
});

test('the three vehicle detail levels use the complete Meshy fleet and embedded textures',()=>{
  const sources=JSON.parse(fs.readFileSync(new URL('../Tools/port-motors.json',import.meta.url)));
  assert.deepEqual(sources.map(s=>s.name),fleet.slice(0,9).map(m=>m[0]));
  assert.equal(new Set(sources.flatMap(s=>[s.task,s.reference])).size,18);
  for(const [t,source] of sources.entries()){
    assert.match(source.sha256,/^[\da-f]{64}$/);
    const key=t===3?'vector':'motor'+t;
    for(const asset of [key,'mobile/'+key,'v'+t]){
      const b=fs.readFileSync(art(asset)),end=20+b.readUInt32LE(12);
      const doc=JSON.parse(b.toString('utf8',20,end));
      assert(doc.asset.generator.includes(source.name+' / Meshy Pro'));
      assert.equal(doc.materials.length,1);
      assert.equal(doc.images.length,1);
      const image=doc.bufferViews[doc.images[0].bufferView];
      assert.equal(b.readUInt16BE(end+8+image.byteOffset),0xffd8);
      assert.equal(doc.nodes.length,asset==='v'+t?1:isBike(t)?3:5);
      const native=asset.startsWith('mobile/')?null:new URL('../Content/ArtSources/'+asset+'.jpg',import.meta.url);
      if(native)assert(b.subarray(end+8+image.byteOffset,end+8+image.byteOffset+image.byteLength).equals(fs.readFileSync(native)));
    }
  }
});

test('the Velo and Drifter put knees, feet and wrists at different contact points',()=>{
  function seated(bikeType){
    const bones=Array.from({length:14},()=>new T.Bone());
    pose({skeleton:{bones}},{ride:true,bikeType});
    for(const b of bones)assert([...b.position,...b.quaternion].every(Number.isFinite));
    return bones
  }
  const sport=seated(7),cruiser=seated(8);
  assert(sport[0].position.y>cruiser[0].position.y+.13);
  assert(sport[1].position.z>cruiser[1].position.z+.1);
  assert(sport[4].position.y<cruiser[4].position.y);
  assert(sport[7].position.z<cruiser[7].position.z-.35);
});
