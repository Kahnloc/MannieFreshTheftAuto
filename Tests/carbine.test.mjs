import {test} from 'node:test';
import assert from 'node:assert/strict';
import {magazineClock,magazinePose,magazineSound} from '../Match/public/carbine.mjs';
import {combatStep,player,K,gear} from '../Match/public/sim.mjs';

test('local presentation does not advance ammo or duplicate cues after corrections',()=>{
  for(const span of [111,141])for(const hz of [30,60,144]){
    const p={gun:1,loadSpan:span,car:-1},sample=magazineClock(),log=[];
    for(let frame=0;frame<=Math.ceil(span*hz/60);frame++){
      const tick=Math.floor(frame*60/hz);
      p.load=Math.max(0,span-tick+(tick===Math.round(span*.32)?2:0));
      const before=structuredClone(p);
      const pose=sample(p,1/hz,i=>log.push(i));
      if(pose)assert(Object.values(pose).every(Number.isFinite));
      assert.deepEqual(p,before)
    }
    assert.deepEqual(log,[0,1,2]);
    assert.equal(sample({...p,load:0},1/hz,()=>assert.fail()),null)
  }
  const call=magazineClock(),poses=[];
  const p={gun:1,car:-1,load:28,loadSpan:111};
  call(p,1/60,i=>poses.push(i));
  for(let i=0;i<27;i++)call({...p,load:27-i},1/60,j=>poses.push(j));
  assert.deepEqual(poses,[]);
  for(const flag of [{gun:0},{car:5},{down:1},{preparing:true},{tumble:{}},{load:0}])
    assert.equal(call({...p,...flag},1/60,()=>assert.fail()),null)
});

test('interrupting an exchange by firing consumes the old round and cancels the seat cue',()=>{
  const p=player(1,'rig',0,0,0),sample=magazineClock(),log=[];
  p.ammo=12;
  const next=k=>{combatStep(p,k,k);return sample(p,1/60,i=>log.push(i))};
  next(K.LOAD);
  for(let t=0;t<52;t++)next(0);
  assert.equal(p.ammo,12);assert.deepEqual(log,[0,1]);
  const cancelled=next(K.FIRE);
  assert(cancelled.up<-.39&&cancelled.reach===1);assert.equal(p.ammo,11);
  for(let t=0;t<32;t++){
    const pose=next(0);
    if(t>=14)assert.equal(pose,null)
  }
  assert.deepEqual(log,[0,1]);
  next(K.LOAD);
  while(p.load)next(0);
  assert.equal(p.ammo,gear[1][2]);assert.deepEqual(log,[0,1,0,1,2])
});

test('interrupting the moving magazine preserves the last frame and reseats before the wrist settles',()=>{
  for(const hz of [24,30,60,90,144,240])for(const remaining of [101,80,55,46,38,22,10]){
    const sample=magazineClock(),p={gun:1,loadSpan:111,load:remaining,car:-1};
    const dt=1/hz,quiet=()=>assert.fail('unexpected reload cue');
    const clip={lift:.06,bank:.1,up:.01,turn:-.05,slide:.02,hand:1};
    const start=sample(p,dt,quiet,.9,clip);
    p.load=0;
    let prior=sample(p,dt,quiet);
    assert.deepEqual(prior,start);
    for(let f=1;f<=Math.ceil(.24*hz);f++){
      const pose=sample(p,dt,quiet);
      if(f/hz>=.235){assert.equal(pose,null);continue}
      assert(pose);
      const move=Math.hypot(...['up','right','forward'].map(k=>pose[k]-prior[k]));
      assert(move<dt*4.5);
      for(const key of ['up','right','forward','reach','tilt'])assert(Math.abs(pose[key])<=Math.abs(prior[key])+1e-9);
      if(f/hz<.14)assert.equal(pose.reach,start.reach);
      if(f/hz>=.145)assert.equal(pose.right,0);
      if(f/hz>=.155)assert(!pose.clip&&pose.tilt===0);
      if(f/hz>=.185)assert.equal(pose.up,0);
      prior=pose
    }
    assert.equal(sample(p,dt,quiet),null)
  }
});

test('rapid reload restart is continuous and stowing the weapon clears the return',()=>{
  for(const change of [{gun:0},{down:1},{car:0},{preparing:true},{tumble:{}}]){
    const sample=magazineClock(),p={gun:1,loadSpan:111,load:55,car:-1};
    const step=()=>sample(p,1/60,()=>assert.fail('stale cue'));
    step();p.load=0;step();const old=step();
    p.load=111;const restart=step();
    assert(restart.up<-.35&&restart.up>old.up);
    for(let i=0;i<5;i++){p.load--;step()}
    p.load=0;assert(step().reach>.9);
    assert.equal(sample({...p,...change},1/60,()=>assert.fail()),null);
    assert.equal(step(),null)
  }
});

test('carbine clears the well before swinging and seats before the support hand returns',()=>{
  const start=magazinePose(0),end=magazinePose(1);
  for(const p of [start,end])assert(Object.values(p).every(v=>Math.abs(v)<1e-9));
  assert(magazinePose(.22).reach===1&&magazinePose(.22).up===0);
  assert(magazinePose(.33).up<-.065&&Math.abs(magazinePose(.33).right)<1e-8);
  assert(magazinePose(.5).up<-.4);
  assert(magazinePose(.65).up<-.065&&Math.abs(magazinePose(.65).right)<1e-8);
  assert(magazinePose(.743).reach===1&&magazinePose(.743).up>0);
  for(const i of [0,1,2]){
    const pcm=magazineSound(i);
    assert.deepEqual(pcm,magazineSound(i));
    assert(pcm.every(x=>Number.isFinite(x)&&Math.abs(x)<1));
    assert(Math.abs(pcm[0])<.0001&&Math.abs(pcm.at(-1))<.01);
    assert(pcm.some(x=>Math.abs(x)>.2))
  }
});
