import {test} from 'node:test';
import assert from 'node:assert/strict';
import {K,combatStep,player} from '../Match/public/sim.mjs';
import {Match} from '../Match/game.mjs';
import {shellSound,shellFeedback} from '../Match/public/comet-audio.mjs';

test('each shell triggers once at credit, including a buffered shot on the same tick',()=>{
  for(const ammo of [0,1,2,3,4]){
    const p=Object.assign(player(1,'Local',0,0,0),{gun:6,ammo});
    const silent={...p},heard=[];
    const tick=(t,k=0)=>{
      const step=(q,observe)=>combatStep(q,k,k,undefined,undefined,observe);
      const shot=step(p,q=>heard.push([t,q.ammo,q.fired]));
      assert.equal(shot,step(silent));assert.deepEqual(p,silent);
      return shot
    };
    tick(0,K.LOAD);
    const count=p.load;
    for(let t=1;t<=count;t++)tick(t);
    const expected=ammo?Array.from({length:5-ammo},(_,i)=>63+42*i):[102,159,201,243,285];
    assert.deepEqual(heard,expected.map((t,i)=>[t,ammo+i+1,0]))
  }
  const p=Object.assign(player(1,'Local',0,0,0),{gun:6,ammo:0});
  const order=[];
  for(let t=0;t<=102;t++){
    const k=t===99?K.FIRE:0;
    combatStep(p,k,k,q=>order.push(['shot',t,q.ammo,q.fired]),undefined,
      q=>order.push(['seat',t,q.ammo,q.fired]))
  }
  assert.deepEqual(order,[['seat',102,1,0],['shot',102,0,1]]);
  assert.equal(p.load,285)
});

test('no credit for cancelled, interrupted or replaced shells',()=>{
  for(const button of [K.SWAP,K.GRENADE,K.FIRE]){
    const p=Object.assign(player(1,'Local',0,0,0),{gun:6,ammo:3});
    for(let t=0;t<=64;t++){
      const k=t===0?K.LOAD:t===62?button:0;
      combatStep(p,k,k,undefined,undefined,()=>assert.fail('premature seat'))
    }
    assert.equal(p.shell,0)
  }
});

test('only the loading player receives a shell event, including full network frames',()=>{
  const m=new Match(38),p=m.add('Runner'),other=m.add('Other');
  Object.assign(p,{gun:6,ammo:3,x:-15.85,z:-39.5});
  const heard=[];
  // Tick 106 is delivered in the network frame ending at 108.
  for(let t=0;t<108;t++){
    m.step(new Map([[p.id,{seq:t+1,k:t===0?K.LOAD:0,a:0,p:0}]]));
    if(m.tick%3)continue;
    const seats=(viewer,full=false)=>m.snapshot(full,viewer).events.filter(e=>e.type==='shell');
    assert.deepEqual(seats(p),seats(p,true));
    assert.deepEqual(seats(other),[]);assert.deepEqual(seats(null),[]);assert.deepEqual(seats(null,true),[]);
    const events=seats(p);
    if(events.length){
      m.footfalls.set(p.id,{type:'foot',id:p.id});
      assert.deepEqual(m.snapshot(false,p).events.slice(-2).map(e=>e.type),['foot','shell']);
      heard.push(...events)
    }
    m.flush();assert.deepEqual(seats(p),[])
  }
  assert.deepEqual(heard,[{type:'shell',id:p.id,tick:64,ammo:4,fired:0},
    {type:'shell',id:p.id,tick:106,ammo:5,fired:0}])
});

test('a predicted seat, a late echo, and a replay-only credit each produce one voice per shell',()=>{
  const log=[],s=shellFeedback(n=>log.push(n));
  const p={ammo:4,fired:2};
  s.seat(p);s.seat({...p});
  s.seat({ammo:5,fired:2});
  s.seat({ammo:4,fired:3});s.seat(p);
  for(const ammo of [-1,0,1.2,6])s.seat({ammo,fired:4});
  assert.deepEqual(log,[4,5,4]);
  s.reset();s.seat({ammo:4,fired:0});assert.deepEqual(log,[4,5,4,4])
});

test('Comet samples are reproducible, distinct and end at zero with a separate final catch',()=>{
  const energy=a=>a.reduce((sum,v)=>sum+v*v,0)/a.length;
  for(let n=1;n<=5;n++){
    const pcm=shellSound(n);
    assert.deepEqual(pcm,shellSound(n));assert(pcm[0]===0&&pcm.at(-1)===0);
    assert(pcm.every(v=>Number.isFinite(v)&&Math.abs(v)<.95));
    assert(energy(pcm.subarray(0,320))>.01);
    assert.equal(energy(pcm.subarray(2100,2470))>.003,n===5);
    if(n>1)assert.notDeepEqual(pcm.subarray(0,300),shellSound(n-1).subarray(0,300))
  }
});
