import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../Match/public/lib/three.js';
import {gear} from '../Match/public/sim.mjs';
import {gesture,tracks,exchange} from '../Match/public/prop-motion.mjs';
import {launchEffects} from '../Match/public/launch-fx.mjs';

test('the support hand leaves and returns on the magazine clock, independently of the shell clock',()=>{
  for(const gun of gear.keys()){
    const hand=load=>exchange({gun,load,loadSpan:120},0)?.hand??0;
    assert.equal(hand(120),0);
    assert(hand(92)>0&&hand(92)<1);
    assert.equal(hand(65),1);
    assert(hand(38)>0&&hand(38)<1);
    assert.equal(hand(11),0);
    assert.equal(exchange({gun,load:0,loadSpan:120}),null);
  }
  const loading={gun:6,loadSpan:285,load:126,shellSpan:42,shell:42};
  assert.equal(exchange(loading).hand,0);
  assert.equal(exchange({...loading,shell:22,load:106}).hand,1);
  assert.equal(exchange({...loading,shell:1,load:85}).hand,0)
});

test('each visual pulse settles independently and switching cancels it',()=>{
  assert.equal(gear.length,tracks.length);
  for(const gun of gear.keys()){
    const motion=gesture();
    motion.trigger(gun,15);
    const first=motion.step(1/30,gun);
    assert(first.back===1&&first.shine===1);
    for(let i=0;i<16;i++)assert(Object.values(motion.step(1/30,gun)).every(Number.isFinite));
    assert.equal(motion.step(0,gun).lift,0);
    motion.trigger(gun);
    assert.equal(motion.step(1/60,(gun+1)%gear.length).back,0);
    for(let t=0;t<=100;t++){
      const p=exchange({gun,load:100-t,loadSpan:100},4);
      if(p)assert(Object.values(p).every(Number.isFinite)&&p.hand>=0&&p.hand<=1)
    }
  }
});
test('all eleven flashes are bounded and confirmations never double the light',()=>{
  for(const mobile of [true,false])for(const gun of gear.keys()){
    const scene=new T.Scene(),fx=launchEffects(scene,new T.PerspectiveCamera(),new T.Texture(),mobile);
    const event={gun,id:1,serial:3},point=new T.Vector3(0,0,-1),dir=new T.Vector3(0,0,-1);
    const fire=gun===5||gun===6?fx.fire:fx.flare;
    const counts=()=>scene.children.map(m=>m.geometry.instanceCount);
    fire({...event,predicted:true},point,dir);fx.update(.012);
    const first=counts();assert(first[scene.children.findIndex(m=>m.name==='Launch light')]>=5);
    fire({...event,confirmed:true},point,dir);fx.update(0);
    assert.deepEqual(counts(),first);
    for(let k=0;k<50;k++){fire({...event,electric:true},point,dir);fx.update(.001)}
    for(const m of scene.children)assert(m.geometry.instanceCount<=m.geometry.attributes.centre.count);
    for(let k=0;k<40;k++)fx.update(.05);
    assert.deepEqual(counts(),[0,0])
  }
});
