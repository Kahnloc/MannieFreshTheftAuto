import {test} from 'node:test';
import assert from 'node:assert/strict';
import {K,EYE} from '../Match/public/sim.mjs';
import {stickBits,touchFriction} from '../Match/public/touch.mjs';

test('thumb displacement controls walk, diagonal sprint, reverse and vehicle steering',()=>{
  assert.equal(stickBits(3,1,40),0);
  assert.equal(stickBits(0,-14,40),K.W);
  assert.equal(stickBits(32,-40,40),K.W|K.D|K.RUN);
  assert.equal(stickBits(-32,-40,40,true),K.W|K.A);
  assert.equal(stickBits(0,35,40),K.S);
  assert.equal(stickBits(27,2,40),K.D);
});
test('touch assist slows a swipe by at most 24% and ignores blocked or invalid targets',()=>{
  const me={id:1,x:0,y:0,z:0,car:-1,ads:1};
  const enemy={id:2,x:0,y:0,z:-12,car:-1};
  const walls=[],cars=[];
  const strength=(change={},yaw=0)=>touchFriction(me,{near:()=>walls},[me,{...enemy,...change}],cars,yaw,Math.atan2(1.2-EYE,12));
  assert.equal(strength(),.76);
  me.ads=0;
  assert(Math.abs(strength()-.82)<1e-6);
  assert.equal(strength({},.2),1);
  for(const change of [{shield:10},{down:1},{car:0},{id:1},{z:-47},{z:12}])assert.equal(strength(change),1);
  walls.push({l:-2,r:2,b:0,h:3,t:-6,f:-5});
  assert.equal(strength(),1);
  walls.length=0;
  cars.push({t:0,x:0,z:-6,a:0});
  assert.equal(strength(),1);
  cars.length=0;
  me.preparing=true;
  assert.equal(strength(),1);
  me.preparing=false;me.car=0;
  assert.equal(strength(),1);
});
