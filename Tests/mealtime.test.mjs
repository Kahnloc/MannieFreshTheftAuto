import test from 'node:test';
import assert from 'node:assert/strict';
import {Bone} from '../Match/public/lib/three.js';
import {seatedPose} from '../Match/public/patrons.mjs';

const pose=(look,t)=>{
  const body={skeleton:{bones:Array.from({length:14},()=>new Bone())}};
  return seatedPose(body,look,t).skeleton.bones;
};
test('Seated conversations have different timing, gaze and pauses at native sample times',()=>{
  const beats=new Set();
  for(let look=0;look<6;look++){
    const keys=Array.from({length:17},(_,i)=>pose(look,i/16));
    const lead=look%2?10:4;
    const heights=keys.slice(0,16).map(j=>j[lead].position.y);
    beats.add(heights.map(h=>Number(h>.886)).join(''));
    const yaw=keys.map(j=>j[1].rotation.y);
    assert(Math.max(...yaw)-Math.min(...yaw)>.31);
    for(const [i,b] of keys[0].entries()){
      assert(b.position.distanceTo(keys[16][i].position)<1e-6);
      assert(b.quaternion.angleTo(keys[16][i].quaternion)<1e-6);
    }
    for(let j=1;j<keys.length;j++){
      for(const w of [4,10]){
        assert(keys[j][w].position.distanceTo(keys[j-1][w].position)<.178);
        assert(keys[j][w].quaternion.angleTo(keys[j-1][w].quaternion)<1.35);
      }
      assert(keys[j][1].quaternion.angleTo(keys[j-1][1].quaternion)<.47);
    }
  }
  assert.equal(beats.size,6);
});
test('The free hand comes up toward the chin and settles without moving the feet',()=>{
  const start=pose(3,0),up=pose(3,5/16),end=pose(3,13/16);
  assert(up[4].position.y-start[4].position.y>.2);
  assert(up[4].position.distanceTo(up[1].position)<.32);
  assert(start[4].position.distanceTo(end[4].position)<.001);
  for(const foot of [7,13])assert(up[foot].position.equals(start[foot].position));
});
