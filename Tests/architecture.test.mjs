import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../Match/public/lib/three.js';
import {city} from '../Match/public/city.mjs';
import {architecture} from '../Match/public/architecture.mjs';

test('architectural detail streams in four batches, preserving authoritative buildings and cover',()=>{
  const scene=new T.Scene(),world=city(true);
  const original=JSON.stringify([world.boxes,world.solids,world.covers]);
  const update=architecture(scene,world,{});
  const versions=()=>scene.children.map(o=>o.instanceMatrix.version);
  const triangles=()=>scene.children.reduce((n,o)=>n+o.count*o.geometry.index.count/3,0);
  const counts=()=>scene.children.map(o=>o.count);
  update({x:0,z:0},'fast');
  assert.equal(scene.children.length,4);
  assert(scene.children.every(o=>o.isInstancedMesh&&o.count>0));
  const fast=triangles(),previous=versions();
  update({x:1,z:1},'fast');
  assert.deepEqual(versions(),previous);
  update({x:1,z:1},'ultra');
  assert(triangles()>fast);
  const centre=counts();
  for(const [x,z] of [[720,954],[-596,740],[-730,-986],[681,-930],[83,56]]){
    update({x,z},'ultra');
    assert(triangles()<120000);
    assert(scene.children.length<=4);
    for(const o of scene.children){
      assert(o.count<=o.instanceMatrix.count);
      assert(o.count<=o.geometry.attributes.architectureData.count);
      assert(o.instanceMatrix.array.subarray(0,o.count*16).every(Number.isFinite));
    }
  }
  update({x:2000,z:2000},'ultra');
  assert.equal(triangles(),0);
  update({x:1,z:1},'ultra');
  assert.deepEqual(counts(),centre);
  assert.equal(JSON.stringify([world.boxes,world.solids,world.covers]),original);
});

test('Sol Plaza has elevated crowns, visible street detail and no isolated clusters',()=>{
  const scene=new T.Scene(),w=city(true);
  architecture(scene,w,{})({x:0,z:0},'ultra');
  const m=new T.Matrix4(),v=(...p)=>new T.Vector3(...p);
  const unit=new T.Box3().setFromCenterAndSize(v(),v(1,1,1));
  const detail=[];
  for(const o of scene.children)for(let i=0;i<o.count;i++){
    o.getMatrixAt(i,m);
    assert(m.determinant()>0);
    detail.push(unit.clone().applyMatrix4(m));
  }
  assert(detail.some(b=>b.max.y>103));
  assert(detail.some(b=>b.min.y<.1&&b.max.y>2));
  // Conservative bounds only. Geometry is decoration, never physical cover.
  const anchors=w.boxes.filter(([,,,,h,,,mat])=>h>.13&&mat!==1&&mat!==8)
    .map(([x,y,z,dx,dy,dz])=>new T.Box3().setFromCenterAndSize(v(x,y,z),v(dx,dy,dz)));
  const boxes=[...anchors,...detail].sort((a,b)=>a.min.x-b.min.x);
  const attached=new Set(anchors),neighbours=new Map(detail.map(b=>[b,[]]));
  for(let i=0;i<boxes.length;i++){
    const a=boxes[i];
    for(let j=i+1;j<boxes.length&&boxes[j].min.x<=a.max.x;j++){
      const b=boxes[j];
      if(!a.intersectsBox(b))continue;
      if(attached.has(a))attached.add(b);
      else if(attached.has(b))attached.add(a);
      else {neighbours.get(a).push(b);neighbours.get(b).push(a)}
    }
  }
  for(const b of attached)for(const next of neighbours.get(b)||[])attached.add(next);
  assert.equal(detail.filter(b=>!attached.has(b)).length,0);
});
