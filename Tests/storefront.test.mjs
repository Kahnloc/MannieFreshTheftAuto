import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../Match/public/lib/three.js';
import {city} from '../Match/public/city.mjs';
import {terrace} from '../Match/public/terrace.mjs';
import {pose} from '../Match/public/actors.mjs';

test('shop furniture stays on the commercial sidewalks and leaves simulation data alone',()=>{
  const scene=new T.Scene(),w=city(true);
  const original=JSON.stringify([w.solids,w.covers,w.cars,w.signs]);
  const update=terrace(scene,w,{},()=>new T.Texture());
  assert.equal(scene.children.length,6);
  const m=new T.Matrix4(),p=new T.Vector3();
  let visible=0;
  for(const [x,z] of [[0,0],[-498,-650],[708,950],[-712,25],[313,250]]){
    for(const mode of ['fast','high','ultra']){
      update({x,z},mode);
      for(const o of scene.children){
        assert(o.count<=o.instanceMatrix.count);
        for(let i=0;i<o.count;i++){
          visible++;
          o.getMatrixAt(i,m);p.setFromMatrixPosition(m);
          assert(m.determinant()>0);
          const road=v=>Math.abs(v-125*Math.round(v/125));
          assert(Math.min(road(p.x),road(p.z))>11.45);
          const label=o.geometry.attributes.storefront;
          if(label)assert(label.getX(i)>=0&&label.getX(i)<10)
        }
      }
    }
  }
  assert(visible>150);
  assert.equal(JSON.stringify([w.solids,w.covers,w.cars,w.signs]),original)
});
test('748 leans forward from a lower saddle and has a separate pose from the SXV',()=>{
  const sample=type=>{
    const bones=Array.from({length:14},()=>new T.Bone());
    pose({skeleton:{bones}},{ride:true,[type]:true});
    return bones
  };
  const low=sample('ducati'),high=sample('sxv');
  assert(low[0].position.y<high[0].position.y-.1);
  assert(low[1].position.z>high[1].position.z);
  assert(low[4].position.y<high[4].position.y-.15);
  assert(low[7].position.z<high[7].position.z-.08);
  for(const b of low)assert([...b.position,...b.quaternion].every(Number.isFinite))
});

