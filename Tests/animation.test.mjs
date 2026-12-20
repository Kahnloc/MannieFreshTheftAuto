import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../Match/public/lib/three.js';
import {clips} from '../Match/public/motion-data.mjs';
import {newBody,pose,stride} from '../Match/public/actors.mjs';

function body(){
  const geo=new T.BufferGeometry();
  return newBody({geo,material:new T.MeshStandardMaterial()})
}

test('locomotion and impact clips produce finite unit rotations and unbroken chains',()=>{
  assert.equal(Object.keys(clips).length,12);
  const runner=body(),bones=runner.skeleton.bones;
  for(let frame=0;frame<120;frame++){
    const progress=frame/119,phase=progress*2*Math.PI;
    for(const state of [{speed:6.6},{speed:2,duck:1,strafe:1,forward:0},{speed:4,forward:-1},
      {jump:true,vy:19-38*progress,air:1.6*progress},{land:progress},{hurt:progress,critical:true},{fallen:progress}]){
      pose(runner,{...state,phase});
      for(const joint of bones){
        assert(joint.position.toArray().every(Number.isFinite));
        assert(Math.abs(joint.quaternion.length()-1)<1e-5)
      }
      for(let i of [2,8])for(const [k,d] of [[0,.313],[1,.248],[3,.413],[4,.401]]){
        assert(Math.abs(bones[i+k].position.distanceTo(bones[i+k+1].position)-d)<1e-5)
      }
    }
  }
  assert.equal(stride(0),0);assert(stride(6.6)>stride(4.1))
});

test('jump, descent, landing and hit poses are distinct and recover to idle',()=>{
  const runner=body(),joint=(state,i)=>pose(runner,state).skeleton.bones[i].position.clone();
  assert(joint({jump:true,vy:6},13).y>joint({jump:true,vy:-9},13).y+.11);
  const home=joint({},0);
  assert(joint({land:1},0).y<home.y-.11);
  assert(joint({hurt:1},1).z<joint({},1).z-.11);
  assert(joint({fallen:1},1).y<.38);
  assert(joint({hurt:0,land:0},0).distanceTo(home)<1e-6)
});

