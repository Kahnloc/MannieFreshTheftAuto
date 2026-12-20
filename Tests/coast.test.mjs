import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../Match/public/lib/three.js';
import {city} from '../Match/public/city.mjs';
import {coast} from '../Match/public/coast.mjs';
import {datePalm} from '../Match/public/grove.mjs';
import {plaza} from '../Match/public/plaza.mjs';

test('ridge and palm geometry is deterministic, finite and within bounds',()=>{
  function sample(){
    const scene=new T.Scene(),map=new T.Texture();
    coast(scene,map,map);
    return [...scene.children,...datePalm(map)].map(m=>m.geometry)
  }
  const a=sample(),b=sample();
  assert.equal(a.length,4);
  for(const [i,g] of a.entries()){
    const p=g.attributes.position;
    assert.deepEqual(p.array,b[i].attributes.position.array);
    assert(p.array.every(Number.isFinite));
    assert(g.attributes.normal.array.every(Number.isFinite));
    assert(g.index.array.every(j=>j<p.count));
    g.computeBoundingBox();
  }
  assert(a[2].boundingBox.min.y<=0);
  assert(a[3].boundingBox.max.y>8&&a[3].boundingBox.max.y<10.4);
  assert(a[3].index.count/3<10000)
});

test('plaza signage fits the texture and landscape batches retain the cover layout',()=>{
  const w=city(true),scene=new T.Scene(),solids=JSON.stringify(w.solids);
  let letters='';
  const draw=(fn,width)=>{
    let origin=0;
    fn({fillRect(){},rotate(){},translate(x){origin=x},beginPath(){},arc(){},fill(){},
      fillText(c,x){
        assert(origin+x>68&&origin+x<width-68);
        letters+=c
      }
    },width,256);
    return new T.Texture()
  };
  const update=plaza(scene,w,{cement:null},draw);
  assert.equal(letters,'PORT SOL');
  // Perennials now share the street batches and their distance culling.
  assert.deepEqual(scene.children.map(o=>o.geometry.type),['BoxGeometry','PlaneGeometry']);
  for(const profile of ['ultra','high','fast']){
    update({x:62,z:-62},profile);
    for(const o of scene.children){
      assert(o.count>0&&o.count<=o.instanceMatrix.count);
      assert(o.instanceMatrix.array.subarray(0,16*o.count).every(Number.isFinite));
    }
  }
  assert.equal(JSON.stringify(w.solids),solids)
});

