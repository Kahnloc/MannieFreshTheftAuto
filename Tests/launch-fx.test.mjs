import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../Match/public/lib/three.js';
import {launchEffects} from '../Match/public/launch-fx.mjs';

function stage(mobile=false){
  const scene=new T.Scene();
  const fx=launchEffects(scene,new T.PerspectiveCamera(),new T.Texture(),mobile);
  const batches=scene.children;
  return {fx,batches,counts:()=>batches.map(o=>o.geometry.instanceCount)}
}
const origin=new T.Vector3(.18,-.2,-1),axis=new T.Vector3(0,0,-1);
for(const gun of [5,6]){
  test('prediction and echo give one launch flash, then a fading wake for slot '+gun,()=>{
    const {fx,counts,batches}=stage();
    const event={gun,id:14,serial:71};
    fx.fire({...event,predicted:true},origin,axis);
    fx.update(.002);
    const before=counts();
    assert(before.every(n=>n>0));
    fx.fire({...event,confirmed:true,projectile:10},origin,axis);
    fx.update(0);
    assert.deepEqual(counts(),before);
    const shot={gun,id:10,v:[0,0,-42]};
    fx.flight(shot,new T.Vector3(.11,-.2,-3));
    fx.update(.016);
    assert(counts()[0]>before[0]);
    fx.flight(shot,new T.Vector3(.09,-.26,-5));
    fx.burst({gun,projectile:10,vehicle:-1},new T.Vector3(.09,-.31,-6),false);
    fx.update(.111);
    assert(counts().every(n=>n>10));
    for(let i=0;i<100;i++)fx.update(.05);
    assert(counts().every(n=>!n));assert(batches.every(o=>!o.visible))
  })
}
test('simultaneous wrecks stay in two bounded batches on desktop and mobile',()=>{
  for(const mobile of [false,true]){
    const {fx,counts,batches}=stage(mobile);
    for(let i=0;i<12;i++){
      fx.burst({gun:i%2?6:5,vehicle:i},new T.Vector3(i,1,-4),false);
      fx.update(.033)
    }
    assert.equal(batches.length,2);
    for(const [i,o] of batches.entries()){
      const n=counts()[i];
      assert(n>0&&n<=(mobile?150:420));
      for(const key of ['centre','direction','shape','tint']){
        const a=o.geometry.attributes[key];
        assert(n<=a.count&&a.array.every(Number.isFinite))
      }
    }
    for(let i=0;i<100;i++)fx.update(.05);
    assert(counts().every(n=>!n))
  }
});
