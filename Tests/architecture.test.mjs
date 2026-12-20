import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../Match/public/lib/three.js';
import {city} from '../Match/public/city.mjs';
import {architecture,districtPlans} from '../Match/public/architecture.mjs';
import {sites} from '../Match/public/highrises.mjs';
import {LIGHT,OFFICE} from '../Match/public/facades.mjs';

test('north beach towers stay on actual podiums and both pairs of roof lights persist at distance',()=>{
  const world=city(true),banks=sites.filter(s=>s.skylineRange);
  assert.equal(banks.length,4);
  const roofs=banks.map(({x,z,name})=>{
    const i=world.boxes.findIndex(b=>b[7]===5&&b[0]===x&&b[2]===z);
    assert(i>=0,name+' requires an existing dry lot');
    const [,y,,w,h,d]=world.boxes[i+1];
    return {x,z,w,d,top:y+h/2,name};
  });
  // Collect the full-height glazing and lamps consumed by the district
  // bake. No tower may overhang its podium or float above the roof deck.
  function landmarks(parts){
    const marks=[];
    for(const {matrix,surface} of parts)for(let i=0;i<surface.length;i+=4){
      const style=surface[i+3];
      if(![LIGHT,OFFICE].includes(style%100))continue;
      const m=matrix.subarray(i*4,i*4+16),[x,y,z]=m.subarray(12);
      const lot=roofs.find(b=>Math.abs(x-b.x)<20&&Math.abs(z-b.z)<20&&y>b.top+2.4);
      if(!lot)continue;
      assert(Math.abs(x-lot.x)+m[0]/2<=lot.w/2&&Math.abs(z-lot.z)+m[10]/2<=lot.d/2,lot.name);
      marks.push([lot.name,style,x,y,z,m[5]]);
    }
    return marks;
  }
  const baked=landmarks([...districtPlans(world)].filter(([tier])=>tier===0).flatMap(([,p])=>p.filter(Boolean)));
  for(const lot of roofs){
    const glass=baked.filter(([key,style])=>key===lot.name&&style%100===OFFICE);
    assert(glass.some(([,,,y,,h])=>Math.abs(y-h/2-lot.top-2.37)<.08),lot.name);
  }
  assert.equal(baked.filter(([name,t])=>name==='Rosario'&&t===100+LIGHT).length,4);
  for(const profile of ['fast','high','ultra']){
    const scene=new T.Scene(),update=architecture(scene,world,{});
    for(const [x,z] of [[120,-36],[-140,140],[132,-135]]){
      update({x,z},profile);
      const streamed=landmarks(scene.children.filter(o=>o.name.startsWith('Port Sol / Silhouettes')).map(o=>({
        matrix:o.instanceMatrix.array,surface:o.geometry.attributes.architectureData.array.subarray(0,o.count*4)
      })));
      assert.deepEqual(streamed.sort(),baked.sort());
    }
  }
});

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

test('the facade stream stays within budget on approaches to the harbor and the offshore views',()=>{
  const scene=new T.Scene(),update=architecture(scene,city(true),{});
  for(const [x,z] of [[0,0],[0,140],[250,400],[350,450],[100,600],[100,650],[0,745],[0,923],[-102,1124],[166,1401],[0,1488]]){
    update({x,z},'ultra');
    assert.equal(scene.children.length,4);
    const triangles=scene.children.reduce((n,o)=>n+o.count*o.geometry.index.count/3,0);
    assert(triangles<120000,'at '+[x,z]+' got '+triangles);
  }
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

test('western shore, marina and inland transitions keep four stable batches across the coastal grid',()=>{
  const scene=new T.Scene(),update=architecture(scene,city(true),{});
  update({x:0,z:0},'ultra');
  const batches=[...scene.children];
  for(let z=530;z<1500;z+=18)for(let x=-720;x<=720;x+=25){
    update({x,z},'ultra');
    assert(scene.children.length===4&&scene.children.every((m,i)=>m===batches[i]));
    const triangles=batches.reduce((n,m)=>n+m.count*m.geometry.index.count/3,0);
    assert(triangles<120000,'at '+[x,z]+' got '+triangles);
  }
});
