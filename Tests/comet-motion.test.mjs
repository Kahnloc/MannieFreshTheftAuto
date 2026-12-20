import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Object3D,PerspectiveCamera,Vector3} from '../Match/public/lib/three.js';
import {poseHands,rest} from '../Match/public/actors.mjs';
import {cometClock,cometRound,carryComet} from '../Match/public/comet-motion.mjs';
import {frameView} from '../Match/public/view-rig.mjs';
import {actionEffects} from '../Match/public/effects.mjs';

const state=(shell,span)=>({gun:6,car:-1,shell,shellSpan:span,load:shell});
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
test('Comet presents the collar on approach and aligns its axis with the port at the seat',()=>{
  const rig={skeleton:{bones:rest.map(()=>new Object3D())}},prop=cometRound();
  for(const span of [42,57,63,102]){
    const step=cometClock();
    for(let i=span;i>0;i--){
      const pose=step(state(i,span),1/60,true);
      poseHands(rig,0,false,6);
      carryComet(rig,prop,pose);
      const tip=new Vector3(0,0,-1).applyQuaternion(prop.quaternion);
      if(pose.phase>=.58&&pose.phase<=.74){
        assert(prop.visible);
        if(span===102)assert(Math.abs(tip.y)<1e-6);
        else assert(Math.abs(tip.y-.5)<1e-6)
      }
      if(pose.phase>=.94)assert(Math.abs(tip.z+1)<1e-6)
    }
  }
});
test('Only the local first-person Comet scales the near glow, preserving flight positions',()=>{
  const old=globalThis.document;
  const context={createRadialGradient(){return {addColorStop(){}}},fillRect(){}};
  globalThis.document={createElement(){return {getContext:()=>context}}};
  try{
    for(const mobile of [false,true]){
      const scene=new Object3D(),fx=actionEffects(scene,new PerspectiveCamera(),mobile);
      const attack={id:10,owner:2,gun:6,o:[0,0,-1],v:[0,0,-42]};
      for(const [shooter,gun,range,expected] of [[2,6,1,1/6.4],[3,6,1,1],[null,6,1,1],[2,5,1,1],[2,6,7,1]]){
        const shot={...attack,gun,o:[0,0,-range]};
        fx.update([shot],1/60,[],shooter);
        const ball=scene.children.find(o=>o.geometry?.type==='SphereGeometry');
        assert.deepEqual(ball.position.toArray(),shot.o);
        assert(Math.abs(ball.scale.x-.083*expected)<1e-7);
        fx.update([],1/60,[],shooter);
        assert(!ball.parent)
      }
    }
  }finally{
    if(old===undefined)delete globalThis.document;
    else globalThis.document=old
  }
});
test('Comet can fire from every interruptible phase with the barrel forward',()=>{
  const root=new Object3D();
  for(const span of [42,57,63,102]){
    const step=cometClock();
    let peak=0;
    for(let n=span;n>=1;n--){
      const feed=step(state(n,span),1/60,true);
      frameView(root,6,{feed});
      peak=Math.max(peak,root.rotation.x);
      if(span!==102||n===1)assert(Math.abs(root.rotation.x)<.03);
      if(span!==102||n===1)assert(Math.abs(root.rotation.y-.154)<.005)
    }
    if(span===102)assert(peak>.4);
    for(const [n,total] of [[102,102],[101,102],[0,0]]){
      const feed=step(state(n,total),1/60,true);
      frameView(root,6,{feed,kick:1});
      assert(root.rotation.x<.1&&root.rotation.x>.05);
      assert(!feed.round)
    }
  }
});
test('Comet stays cradled through empty and partial inserts at 30, 60 and 144 Hz',()=>{
  for(const spans of [[102,57,42,42,42],[63,42],[63],[102,102,57,42,42,42]]){
    for(const hz of [30,60,144]){
      const step=cometClock();
      let last=[0,0,0];
      for(const [index,span] of spans.entries()){
        let shown=false;
        for(let i=0;i<hz*span/60;i++){
          const pose=step(state(span-Math.floor(i*60/hz),span),1/hz,true);
          if(index>0)assert.equal(pose.lift,1);
          if(shown)assert(pose.round);
          shown=pose.round;
          assert(distance(pose.shift,last)<12);
          last=pose.shift
        }
        assert(shown);
        assert(distance(last,[-13,-5.2,9.3])<1)
      }
      const settled=step(state(0,0),1/hz,true);
      assert(!settled.round&&settled.lift>.9);
      for(let i=0;i<hz*.23;i++)step(state(0,0),1/hz,true);
      assert.equal(step(state(0,0),1/hz,true),null)
    }
  }
});
test('Comet interruptions recover from the current hand and discard stale rounds',()=>{
  for(const remaining of [51,27,8,1]){
    const step=cometClock();
    let pose;
    for(let n=63;n>=remaining;n--)pose=step(state(n,63),1/60,true);
    const before=pose.shift;
    pose=step(state(0,0),1/60,true);
    assert(!pose.round&&distance(pose.shift,before)<1.5);
    const start=pose.shift;
    pose=step(state(63,63),1/60,true);
    assert.equal(distance(pose.shift,start),0);
    assert(!pose.round)
  }
  for(const changed of [{down:1},{tumble:{}},{gun:1},{car:0},{preparing:true},{hidden:true}]){
    const step=cometClock();
    assert(step(state(15,63),1/60,true).round);
    assert.equal(step({...state(14,63),...changed},1/60,!changed.hidden),null);
    assert.equal(step(state(0,0),1/60,true),null)
  }
});
test('A delayed packet cannot create a new insert or rewind the motion',()=>{
  const step=cometClock();
  for(let i=0;i<240;i++)assert(step(state(22,42),1/120,true).phase<=23/42+1e-6);
  const old=step(state(17,42),1/60,true).phase;
  assert(step(state(19,42),1/60,true).phase>=old)
});
test('Fixed firing grip, constant forearm length, wrist attachment and projected round across aspect ratios',()=>{
  const rig={skeleton:{bones:rest.map(()=>new Object3D())}};
  const b=rig.skeleton.bones,prop=cometRound(),root=new Object3D();
  for(const aspect of [21/9,16/9,1,.82,.72,.46]){
    const step=cometClock();
    const camera=new PerspectiveCamera(74*Math.min(1.36,Math.max(1,1.05/aspect)),aspect,.033,4700);
    let previous=false,seen=0,offset;
    for(let n=63;n>=1;n--){
      const feed=step(state(n,63),1/60,true,aspect);
      poseHands(rig,0,false,6);
      const hand=b[4].position.clone(),length=b[10].position.distanceTo(b[9].position);
      carryComet(rig,prop,feed);
      assert(hand.equals(b[4].position));
      assert(Math.abs(length-b[10].position.distanceTo(b[9].position))<1e-6);
      if(!prop.visible)continue;
      const wrist=b[10].position.clone().multiply(new Vector3(-1,1,-1));
      const grip=prop.position.clone().sub(wrist);
      offset??=grip;
      assert(grip.distanceTo(offset)<1e-6);
      frameView(root,6,{feed,aspect});
      const v=prop.position.clone().applyQuaternion(root.quaternion).add(root.position).project(camera);
      if(!previous)assert(v.y< -1,'round first appears below crop');
      if(feed.phase>.65){
        assert(Math.abs(v.x)<.95&&Math.abs(v.y)<.95&&v.z<1);
        seen++
      }
      previous=true
    }
    assert(seen>=20);
    carryComet(rig,prop,null);assert(!prop.visible)
  }
});
