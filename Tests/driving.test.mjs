import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rig,sample} from './driving-bench.mjs';
import {chassis,bikePose,resetDrive,road} from '../Match/public/vehicle-dynamics.mjs';
import {fleet,isBike,inArena} from '../Match/public/city.mjs';
import {K,motion,makeCar} from '../Match/public/sim.mjs';
import {hitVolumes} from '../Match/public/hit-rig.mjs';
import {stickSteering} from '../Match/public/touch.mjs';
import {Match} from '../Match/game.mjs';

test('all thirteen profiles produce distinct runs, class-specific brakes and plausible coast-down',()=>{
  assert.equal(chassis.length,fleet.length);
  const runs=fleet.map((_,t)=>sample(t));
  for(const [t,name,start,stop,coast,turn,corner,slide,recovery] of runs){
    assert(start>2.6&&start<12,name+' acceleration');
    assert(stop>=24&&stop<46,name+' braking');
    assert(coast>73&&coast<93,name+' coast');
    assert(turn>24&&turn<70&&slide>corner+9&&recovery<1,name+' handbrake');
    assert(chassis[t].ratios.every((gear,i,a)=>!i||gear>a[i-1]))
  }
  assert(runs[12][2]<runs[10][2]&&runs[10][2]<runs[9][2]&&runs[9][2]<runs[5][2]);
  assert(runs[3][3]<runs[2][3]&&runs[2][3]<runs[5][3]);
  assert(runs[11][5]>runs[5][5])
});

test('a shift drops engine revs, coasting does not reverse, braking has a pause before reverse',()=>{
  for(const t of fleet.keys()){
    const {c,tick}=rig(t,0,0,128);
    for(let i=0;i<240&&!(c.gear>1);i++)tick(K.W);
    assert.equal(c.gear,2);assert(c.shifting>0);
    const rev=c.rpm;tick(K.W,7);
    assert(c.rpm<rev-.05);
    const brakeStart=c.s;tick(K.S,14);assert(c.s<brakeStart&&c.braking>.75&&c.pitch>.01);
    for(let i=0;i<200&&c.s>0;i++)tick(K.S);
    assert.equal(c.s,0);
    tick(K.S,3);assert.equal(c.s,0);
    tick(K.S,25);assert(c.s<-.5&&c.gear===-1);
    tick(0,220);assert(Math.abs(c.s)<.03)
  }
});

test('parking geometry, speed-sensitive lock, proportional touch and mirrored steering',()=>{
  assert.equal(stickSteering(3,44),0);
  assert.equal(stickSteering(63,40),1);
  assert(stickSteering(16,40)>.1&&stickSteering(16,40)<.4);
  for(const t of fleet.keys()){
    const stopped=rig(t),left=rig(t,15),right=rig(t,15),fast=rig(t,32),partial=rig(t,15);
    stopped.tick(K.D,40);assert.equal(stopped.c.a,0);
    left.tick(K.A,28);right.tick(K.D,28);fast.tick(K.D,28);
    for(let i=0;i<28;i++)motion(partial.p,{k:K.D,steer:.18,a:0,p:0},{near:()=>[]},[partial.c]);
    assert(Math.abs(left.c.x+right.c.x)<1e-8&&Math.abs(left.c.a+right.c.a)<1e-8);
    assert(Math.abs(stopped.c.steer)>Math.abs(fast.c.steer));
    assert(partial.c.a>0&&partial.c.a<right.c.a);
    assert(right.c.lean>0&&fast.c.a<right.c.a)
  }
});

test('a held handbrake can rotate beyond a right angle without a sideways velocity snap',()=>{
  for(const t of fleet.keys()){
    const {c,tick}=rig(t,22);let peak=0,rate=0;
    for(let i=0;i<180;i++){
      const side=c.drift,v=c.s;
      tick(K.JUMP|K.D);peak=Math.max(peak,c.a);
      rate=Math.max(rate,Math.hypot(c.drift-side,c.s-v))
    }
    assert(peak>1.58&&rate<1.05,fleet[t][0]+' '+peak+' / '+rate);
    assert(Math.hypot(c.s,c.drift)<.05)
  }
});

test('different drive axles affect corner exit and the 4x4 retains more grip off the street',()=>{
  assert.equal(chassis[6].drive,1);assert.equal(chassis[10].drive,0);
  assert(chassis[1].drive>0&&chassis[1].drive<1);
  assert.equal(road(0,0).loose,false);
  const ratio=t=>{
    const street=rig(t,17),plaza=rig(t,17,39,-32);
    street.tick(K.D,28);plaza.tick(K.D,28);
    assert.equal(plaza.c.surface,2);
    return plaza.c.a/street.c.a
  };
  assert(ratio(1)>ratio(10)+.12);
  assert(ratio(11)>ratio(12)+.1);
  const raised=rig(0,0,10.5,35);
  raised.tick(0,50);assert(raised.c.heave>.01&&Math.abs(raised.c.lean)>.1)
});

test('bike lift shifts the rider pose, settles on release and never lifts a car',()=>{
  for(const t of fleet.keys()){
    const {p,c,tick}=rig(t,5,0,100);
    const y=hitVolumes(p,t)[0].a[1];
    tick(K.W|K.RUN,45);
    if(!isBike(t)){assert(!c.lift);continue}
    assert(c.lift>.24&&c.lift<.68);
    const seat=bikePose(c);assert.equal(seat.height,p.rideHeight);
    assert(hitVolumes(p,t)[0].a[1]>y+.02);
    tick(0,53);assert(c.lift<.018);
    resetDrive(c);assert.equal(c.gear,undefined);assert.equal(c.lift,undefined)
  }
});

test('snapshot replay stays deterministic under rapid direction, surface and gear changes',()=>{
  for(const t of fleet.keys()){
    const {p,c,tick}=rig(t,7);let copy={...c},rider={...p};
    for(let i=0;i<670;i++){
      const k=(i%236>191?K.S:K.W)|(i%190<70?K.D:i%190>96?K.A:0)|
        (i%157>130?K.JUMP:0)|(i%130<49?K.RUN:0);
      tick(k);motion(rider,{a:0,p:0,k},{near:()=>[]},[copy]);
      assert(inArena(c.x,c.z)&&[c.a,c.s,c.drift,c.pitch,c.lean,c.rpm].every(Number.isFinite));
      if(i%19===0){
        assert.deepEqual(copy,c);
        copy=JSON.parse(JSON.stringify(c));rider=JSON.parse(JSON.stringify(p))
      }
    }
    assert.deepEqual(copy,c)
  }
});

test('all model types brake before a red light and leave the crossing on green',()=>{
  const m=new Match(122);
  m.w.near=()=>[];
  m.w.cars=chassis.map((_,i)=>[-125+i*18,58,0,i,14]);
  m.cars=m.w.cars.map(makeCar);
  for(const c of m.cars)c.s=14;
  const inputs=new Map();
  for(let i=0;i<340;i++)m.step(inputs);
  for(const c of m.cars){
    assert(c.z>13.5&&c.z<15.5&&c.braking>.9);
    assert.equal(c.s,0)
  }
  for(let i=340;i<620;i++)m.step(inputs);
  for(const c of m.cars)assert(c.s>3&&c.z<13.5);
});
