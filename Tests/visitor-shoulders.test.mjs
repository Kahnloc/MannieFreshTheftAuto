// Measure the actual supplied meshes before and after the visitor-only fit.
// This is a deformation diagnostic. The appearance still needs capture review.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {BufferAttribute,BufferGeometry,MeshBasicMaterial,Vector3} from '../Match/public/lib/three.js';
import {newBody} from '../Match/public/actors.mjs';
import {guestSource,pedestrianPose} from '../Match/public/promenade.mjs';
import {seatedPose} from '../Match/public/patrons.mjs';
function source(i){
 const bytes=fs.readFileSync('Match/public/art/cast'+i+'.glb'),end=20+bytes.readUInt32LE(12);
 const src=JSON.parse(bytes.toString('utf8',20,end)),prim=src.meshes[0].primitives[0];
 const geo=new BufferGeometry();
 for(const [key,k] of Object.entries({position:'POSITION',uv:'TEXCOORD_0',normal:'NORMAL',skinIndex:'JOINTS_0',skinWeight:'WEIGHTS_0',_fabric:'_FABRIC',_cavity:'_CAVITY',index:'index'})){
   const a=src.accessors[k==='index'?prim.indices:prim.attributes[k]],v=src.bufferViews[a.bufferView];
   const C={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
   const attr=new BufferAttribute(new C(bytes.buffer,bytes.byteOffset+end+8+(v.byteOffset||0),v.byteLength/C.BYTES_PER_ELEMENT),{SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type]);
   if(k==='index')geo.setIndex(attr);else geo.setAttribute(key,attr)
 }
 return {geo,material:new MeshBasicMaterial()};
}

function assess(src,look,bind=src.geo.attributes.position){
  const a=src.geo.attributes,idx=src.geo.index.array,p=bind,normal=a.normal;
  const m=newBody(src),point=i=>new Vector3().fromBufferAttribute(p,i);
  const tris=[],ids=new Set();
  for(let j=0;j<idx.length;j+=3){
    const i=idx[j],x=Math.abs(p.getX(i)),y=p.getY(i);
    if(x<.13||x>.36||y<1.41||y>1.57)continue;
    const t=[i,idx[j+1],idx[j+2]];
    t.forEach(n=>ids.add(n));tris.push(t);
  }
  let stretch=0,distort=0,count=0,error=0,area=0;
  const pos=[],n=[],rest=[];for(const id of ids)rest[id]=point(id);
  for(let step=0;step<16;step++){
    if(step<8)pedestrianPose(m,look,true,step/8);
    else seatedPose(m,look,(step-8)/8);
    m.updateMatrixWorld(true);m.skeleton.update();
    const b=m.skeleton.bones;
    for(const id of ids){
      pos[id]=m.getVertexPosition(id,new Vector3());
      const v=new Vector3().fromBufferAttribute(normal,id);
      n[id]=new Vector3();
      for(let k=id*4;k<id*4+4;k++){
        if(a.skinWeight.array[k])n[id].addScaledVector(v.clone().applyQuaternion(b[a.skinIndex.array[k]].quaternion),a.skinWeight.array[k]);
      }
      n[id].normalize()
    }
    // Area-weighted agreement between skinned normals and the posed surface.
    for(const [u,v,w] of tris){
      const surface=pos[v].clone().sub(pos[u]).cross(pos[w].clone().sub(pos[u]));
      const face=n[u].clone().add(n[v]).add(n[w]).normalize();
      area+=surface.length();error+=surface.length()-face.dot(surface);
      for(const [i,j] of [[u,v],[v,w],[w,u]]){
        const len=rest[i].distanceTo(rest[j]);if(len<.005)continue;
        const ratio=pos[i].distanceTo(pos[j])/len;
        if(ratio>1.75)stretch++;
        if(ratio>1.6||ratio<.6)distort++;
        count++;
      }
    }
  }
  return {stretch,distort,count,alignment:1-error/area}
}


test('Guest shoulders retain surface detail and avoid pulling the sleeve into sharp ridges',t=>{
  let before=0,after=0,edges=0;
  for(let i=0;i<6;i++){
    const src=source(i),a=src.geo.attributes;
    const weights=a.skinWeight.array.slice(),normals=a.normal.array.slice();
    const original=assess(src,i),guest=guestSource(src,i),g=guest.geo.attributes;
    assert.deepEqual(a.skinWeight.array,weights);
    assert.deepEqual(a.normal.array,normals);
    assert.equal(a.skinIndex,g.skinIndex);
    assert.equal(guest.geo.index,src.geo.index);
    for(let j=0;j<a.position.count;j++){
      const k=4*j,p=j*3;
      const w=g.skinWeight.array;
      assert(Math.abs(w[k]+w[k+1]+w[k+2]+w[k+3]-1)<1e-5);
      if(w[k]===weights[k]&&g.normal.array[p]===normals[p])continue;
      const x=Math.abs(a.position.getX(j)),y=a.position.getY(j);
      assert(x>.114&&x<.416&&y>1.325&&y<1.58);
      assert(w[k]>=0&&w[k+1]>=0);
      assert(Math.abs(new Vector3().fromBufferAttribute(g.normal,j).length()-1)<1e-5);
    }
    // Use the exact same reference triangles and rest lengths for both fits.
    const fitted=assess(guest,i,a.position);
    assert.equal(fitted.count,original.count);
    assert(fitted.alignment>original.alignment,'normal agreement for outfit '+i);
    assert(fitted.distort<=original.distort,'edge distortion for outfit '+i);
    edges+=fitted.count;before+=original.stretch;after+=fitted.stretch;
  }
  assert(edges>200000&&after<before*.2);
  t.diagnostic(edges+' shoulder triangle-edge samples, over 1.75x stretch before '+before+', after '+after)
});

// Measure the actual silhouette in a plane relative to each moving upper arm.
// The exposed deltoid should blend into the biceps without a hard notch.
function contourSample(g,look){
  const p=g.geo.attributes.position,m=newBody(g),indices=[];
  for(let i=0;i<p.count;i++){
    const x=Math.abs(p.getX(i)),y=p.getY(i);
    if(x>.164&&x<.405&&y>1.421&&y<1.57)indices.push(i)
  }
  const samples=[];
  for(let frame=0;frame<16;frame++){
    if(frame<8)pedestrianPose(m,look,true,frame/8);
    else seatedPose(m,look,(frame-8)/8);
    m.updateMatrixWorld(true);m.skeleton.update();
    const b=m.skeleton.bones;
    for(const side of [-1,1]){
      const joint=side<0?2:8,base=b[joint].position;
      const axis=b[joint+1].position.clone().sub(base).normalize();
      const outward=new Vector3(0,0,side).cross(axis).normalize();
      let cap=-Infinity,arm=-Infinity;
      for(const i of indices){
        if(p.getX(i)*side<0)continue;
        const q=m.getVertexPosition(i,new Vector3()).sub(base),d=q.dot(axis);
        if(d>=.03&&d<.085)cap=Math.max(cap,q.dot(outward));
        if(d>=.122&&d<.164)arm=Math.max(arm,q.dot(outward));
      }
      assert(Number.isFinite(cap)&&Number.isFinite(arm));
      samples.push([cap,arm])
    }
  }
  return samples
}

test('Sleeveless visitors keep the arm volume while softening the outside shoulder contour',t=>{
  for(const i of [0,5]){
    const s=source(i),p=s.geo.attributes.position,original=p.array.slice();
    const fitted=guestSource(s,i),q=fitted.geo.attributes.position;
    assert.deepEqual(p.array,original,'source mesh must stay private to the player');
    for(let j=0;j<p.count;j++){
      const x=Math.abs(p.getX(j)),y=p.getY(j);
      if(x>.59)continue; // the wrists have their own fit
      assert.equal(p.getX(j),q.getX(j));
      assert.equal(p.getZ(j),q.getZ(j));
      if(q.getY(j)===y)continue;
      assert(x>.147&&x<.416&&y>1.42&&y<1.58);
      assert(Math.abs(q.getY(j)-y)<.01201);
    }
    const measurements=contourSample(fitted,i);
    for(const [cap,arm] of measurements){
      assert(cap>(i===0?.062:.044)&&arm>(i===0?.053:.038),'preserve upper arm fullness');
      assert(Math.abs(cap-arm)<(i===0?.016:.011),'sudden notch under the shoulder');
    }
    const mean=measurements.reduce((s,[cap,arm])=>s+Math.abs(cap-arm),0)/measurements.length;
    t.diagnostic('Outfit '+i+' average outer radius difference '+(mean*1000).toFixed(1)+' mm')
  }
});

