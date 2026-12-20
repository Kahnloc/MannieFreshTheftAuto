import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../Match/public/lib/three.js';
import {visiblePlants} from '../Match/public/plant-visibility.mjs';
import {datePalm} from '../Match/public/grove.mjs';

function view(yaw=0,pitch=0,aspect=1){
  const c=new T.PerspectiveCamera(72,aspect,.033,4700);
  c.position.set(0,1.67,0);
  c.rotation.set(pitch,yaw,0,'YXZ');c.updateMatrixWorld();
  return new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse));
}
const model=(x,z,a=0,s=1)=>new T.Matrix4().makeRotationY(a).scale(new T.Vector3(s,s,s)).setPosition(x,.05,z);
function submitted(mesh){
  const out=[];
  for(let i=0;i<mesh.count;i++){
    const m=new T.Matrix4();mesh.getMatrixAt(i,m);out.push(m.elements);
  }
  return out
}
test('mobile plants follow full turn, stationary view, shadow refresh and changed distance set',()=>{
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),4);
  mesh.castShadow=true;
  const rows=[model(0,-5),model(0,5),model(3.8,-5),model(10,3)];
  const v=visiblePlants(mesh);
  const expected=(...indices)=>indices.map(i=>Array.from(new Float32Array(rows[i].elements)));
  rows.forEach(m=>v.add(m));
  v.draw(view(),false);
  assert.deepEqual(submitted(mesh),expected(0,2));
  const version=mesh.instanceMatrix.version;
  v.draw(view(),false);
  assert.equal(mesh.instanceMatrix.version,version);
  v.draw(view(Math.PI),false);
  assert.deepEqual(submitted(mesh),expected(1));
  v.draw(view(),true);
  assert.deepEqual(submitted(mesh),expected(0,1,2,3));
  v.reset();v.add(rows[1]);v.draw(view(),false);
  assert.equal(mesh.count,0);
  v.draw(view(Math.PI),false);
  assert.deepEqual(submitted(mesh),expected(1));
});

test('all palms with even one vertex inside the image survive mobile selection',()=>{
  for(const src of datePalm(null)){
    const mesh=new T.InstancedMesh(src.geometry,src.material,48),v=visiblePlants(mesh),rows=[];
    for(let i=0;i<48;i++){
      const a=i*Math.PI/24,r=3+(i*17)%37;
      const m=model(Math.sin(a)*r,Math.cos(a)*r,a*5,.76+(i%5)*.14);
      rows.push(m);v.add(m);
    }
    const p=src.geometry.attributes.position,point=new T.Vector3();
    for(let k=0;k<8;k++){
      const f=view(k*.9,k%2?.49:-.12,k%3===0?844/390:796/729);
      v.draw(f,false);assert(mesh.count>0&&mesh.count<rows.length);
      const sent=submitted(mesh);
      for(const m of rows){
        const pos=m.elements;
        if(sent.some(s=>Math.abs(s[12]-pos[12])<.001&&Math.abs(s[14]-pos[14])<.001))continue;
        for(let i=0;i<p.count;i++)assert(!f.containsPoint(point.fromBufferAttribute(p,i).applyMatrix4(m)));
      }
    }
  }
});
