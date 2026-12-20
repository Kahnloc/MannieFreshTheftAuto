import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readModel} from '../Tools/motor-asset.mjs';
import {fittedMotor,plate} from '../Match/public/motors.mjs';
import {createWear} from '../Match/public/damage.mjs';
import {finishStrada} from '../Match/public/strada.mjs';
import {pose} from '../Match/public/actors.mjs';
import {fleet,isBike} from '../Match/public/city.mjs';
import * as T from '../Match/public/lib/three.js';

const art=name=>new URL('../Match/public/art/'+name+'.glb',import.meta.url);
test('Mesa damage contacts stay on the nearest shell through chassis turns, pitch and roll',async()=>{
  const root=fittedMotor(await readModel(art('motor1')),1);
  const panels=root.children.filter(m=>!m.userData.axle);
  for(const m of panels)m.material.side=T.DoubleSide;
  root.position.set(-2.65,.036,-12);root.rotation.set(.02,Math.PI,-.03);root.updateMatrixWorld();
  const scars={cursor:0,marks:Array.from({length:6},()=>new T.Vector4(0,0,0,0))};
  const wear=createWear(1,scars);
  const apply=(zone,across,y,crash=false)=>{
    const normal=new T.Vector3(...[[0,0,1],[0,0,-1],[1,0,0],[-1,0,0]][zone]);
    const start=new T.Vector3(zone<2?across:0,y,zone<2?0:across).addScaledVector(normal,4);
    const point=root.localToWorld(start),before=scars.cursor;
    wear.impact(root,panels,{zone,point,crash});
    if(scars.cursor===before)return null;
    const mark=scars.marks[before],local=new T.Vector3().copy(mark);
    assert.equal(mark.w,crash?.29:.088);
    assert(Math.abs(local.y-y)<1e-7);
    const axis=zone<2?'x':'z',corrected=local[axis];
    const ref=x=>{
      const origin=root.worldToLocal(point.clone());
      origin[axis]=x;
      const ray=new T.Raycaster(root.localToWorld(origin),normal.clone().negate().transformDirection(root.matrixWorld),0,4);
      return ray.intersectObjects(panels,false)[0]?.point
    };
    const nearest=ref(across);
    if(nearest)assert(Math.abs(corrected-across)<1e-7);
    else assert(!crash&&Math.abs(corrected)<Math.abs(across)&&Math.abs(corrected-across)<=.160001);
    assert(root.localToWorld(local).distanceTo(nearest??ref(corrected))<1e-6);
    return mark
  };
  for(let zone=0;zone<4;zone++){
    assert(apply(zone,.35,.93));
    assert(apply(zone,-.25,1.22,true))
  }
  for(const x of [-.843,.843])for(const y of [1.53,1.58,1.62,1.65,1.68,1.7]){
    assert.equal(apply(1,x,y,true),null);
    assert(apply(1,x,y))
  }
  assert.equal(apply(1,.96,1.68),null);
  // Front glass of vehicle 335. The two live approaches differ by 7 cm.
  for(const [x,y] of [[-.773,1.577],[-.770,1.604],[-.757,1.642],[-.760,1.686],[-.763,1.703],[-.762,1.7072]]){
    const inset=apply(0,x,y);
    assert(Math.abs(inset.x-x-.04)<1e-6);
    assert(Math.abs(apply(0,x+.07,y).x-x-.07)<1e-6)
  }
  wear.dispose()
});

test('damage contact lookup respects face winding, non-indexed panels, bikes and empty space',()=>{
  const root=new T.Group(),panel=new T.Mesh(new T.PlaneGeometry(.5,1).toNonIndexed());
  panel.geometry.translate(0,.8,.9);root.add(panel);root.updateMatrixWorld();
  for(const t of [1,7]){
    const scars={cursor:0,marks:Array.from({length:6},()=>new T.Vector4(0,0,0,0))};
    const wear=createWear(t,scars);
    const apply=x=>wear.impact(root,[panel],{point:new T.Vector3(x,.8,2),zone:0});
    panel.material.side=T.BackSide;apply(.2);assert.equal(scars.cursor,0);
    panel.material.side=T.FrontSide;apply(.2);assert.equal(scars.cursor,1);
    assert(Math.abs(scars.marks[0].z-.9)<1e-6);
    apply(.34);assert.equal(scars.cursor,isBike(t)?1:2);
    wear.dispose()
  }
});

test('Strada shoulder normals match the native sparse stream and leave axles, lamps and paint UVs intact',async()=>{
  const fitted=fittedMotor(await readModel(art('motor0')),0),mesh=fitted.children[0];
  assert(!mesh.userData.axle);
  const g=mesh.geometry,{position,uv,normal}=g.attributes;
  const before=[position,uv,normal].map(a=>a.array.slice());
  const [[,xyz,,,,,patch]]=JSON.parse(fs.readFileSync('Content/City/motor0.json'));
  const edits=[];
  finishStrada(g,edits);
  assert.deepEqual(edits,patch);
  assert.deepEqual([position.array,uv.array],before.slice(0,2));
  const sides=[0,0],indices=new Set();
  for(let j=0;j<edits.length;j+=4){
    const i=edits[j],p=new T.Vector3().fromBufferAttribute(position,i);
    const n=new T.Vector3().fromBufferAttribute(normal,i);
    assert(!indices.has(i)&&Math.abs(n.length()-1)<1e-5);
    indices.add(i);
    assert(n.x*p.x>0&&p.z> -1.926&&p.z<-.69&&Math.abs(p.x)>.715);
    assert(Math.hypot(p.z+1.247,p.y-.41)>.417);
    assert(new T.Vector3(p.z,-p.x,p.y).multiplyScalar(100).distanceTo(new T.Vector3().fromArray(xyz,i*3))<.001);
    sides[Number(p.x>0)]++;
  }
  assert(sides.every(x=>x>75));
  for(let j=0;j<normal.count;j++)if(!indices.has(j))
    for(let k=0;k<3;k++)assert.equal(normal.array[j*3+k],before[2][j*3+k]);
});
test('all seven painted cars carry one outward-facing registration at the browser tailgate position',async()=>{
  for(let t=0;t<7;t++){
    const model=t===3?'vector':'motor'+t;
    const parts=JSON.parse(fs.readFileSync(new URL('../Content/City/'+model+'.json',import.meta.url)));
    const matches=parts.filter(s=>s[5]==='registration');
    assert.equal(matches.length,1,model);
    const [,xyz,tri]=matches[0],fit=fittedMotor(await readModel(art(model)),t);
    const panel=plate(fit,t);
    assert.deepEqual(tri,[...panel.index.array]);
    assert.equal(xyz.length,12);
    const v=panel.attributes.position;
    for(let j=0;j<4;j++){
      const pt=new T.Vector3().fromBufferAttribute(v,j);
      const world=new T.Vector3(pt.z,-pt.x,pt.y).multiplyScalar(100);
      assert(world.distanceTo(new T.Vector3().fromArray(xyz,3*j))<.001,model);
      assert(pt.z<-fleet[t][6]*.39&&pt.z>-fleet[t][6]*.51);
    }
    const [a,b,c]=tri.map(i=>new T.Vector3().fromArray(xyz,i*3));
    assert(b.sub(a).cross(c.sub(a)).x>0);
  }
});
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
