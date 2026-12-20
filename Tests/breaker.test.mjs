import {test} from 'node:test';
import assert from 'node:assert/strict';
import {breakerMotion} from '../Match/public/view-rig.mjs';
import {player,K,combatStep,gear} from '../Match/public/sim.mjs';

const run=K.RUN|K.W;
const ready=()=>({...player(1,'step',0,0,0),gun:3,ammo:gear[3][2],floor:true,last:run});
test('Breaker sprint lift is time based, reversible and limited to first person',()=>{
  for(const hz of [24,30,60,90,120,144,240]){
    const p=ready(),before=structuredClone(p),step=breakerMotion(),dt=1/hz;
    assert.equal(step(p,5.1,dt).lift,0);
    let prior=0;
    for(let i=1;i<=hz;i++){
      const {lift}=step(p,6.6,dt);
      assert(lift>=prior&&lift<=1);
      const t=i*dt;
      assert(Math.abs(lift-(1-(1+20*t)*Math.exp(-20*t)))<=.0005);
      prior=lift
    }
    assert.deepEqual(p,before);
    for(const flag of [{gun:1},{down:1},{car:0},{tumble:{}},{preparing:true}]){
      assert.equal(step({...p,...flag},6.6,dt).lift,0);
      assert(step(p,6.6,dt).lift<.25)
    }
    assert.equal(step(p,6.6,dt,false).lift,0);
    for(const flag of [{last:K.W},{last:K.RUN},{duck:true},{slide:2},{floor:false},{dash:3}])
      assert.equal(step({...p,...flag},6.6,dt).lift,0)
  }
});
test('aim, firing and reload interrupt a raised Breaker without waiting for the visual blend',()=>{
  for(const bit of [K.AIM,K.FIRE,K.LOAD]){
    const p=ready(),step=breakerMotion();
    p.ammo--;
    for(let i=0;i<50;i++)step(p,6.6,1/60);
    p.last=run|bit;
    const shot=combatStep(p,p.last,bit);
    assert.equal(shot,bit===K.FIRE);
    if(shot)assert.equal(p.ammo,5);
    if(bit===K.LOAD)assert.equal(p.load,123);
    let prior=1;
    for(let i=0;i<9;i++){
      const {lift}=step(p,6.6,1/60);
      assert(lift<=prior);prior=lift;
      if(bit===K.FIRE)p.last=run;
      combatStep(p,p.last,0)
    }
    assert(prior<=.001);
    if(bit===K.AIM)assert.equal(p.ads,1)
  }
});
test('horizontal follow-through is bounded across angle wrap and reversal',()=>{
  const p=ready(),step=breakerMotion();
  p.a=Math.PI-.01;step(p,6.6,1/60);
  p.a=-Math.PI+.01;
  const sample=step(p,6.6,1/60);
  assert(sample.turn>0&&sample.turn<.01);
  p.a+=1;
  assert.equal(step(p,6.6,1/60).turn,.049);
  p.a-=1;
  assert.equal(step(p,6.6,1/60).turn,-.049);
  for(let i=0;i<19;i++)step(p,6.6,1/60);
  assert(Math.abs(step(p,6.6,1/60).turn)<.001)
});
