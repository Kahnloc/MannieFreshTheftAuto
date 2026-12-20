import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {hitVolumes} from '../Match/public/hit-rig.mjs';
import {
  K,HP,DT,gear,player,makeCar,motion,combatStep,fireMode,cone,eye,look,predictComet,
  playerProximity,cometSplash,COMET_SPEED,COMET_GRAVITY
} from '../Match/public/sim.mjs';

const events=(m,type)=>m.events.filter(e=>e.type===type);
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' vs '+b);
const repeat=(n,fn)=>{for(let i=0;i<n;i++)fn(i)};
function range(){
  const m=new Match(721),solids=[];
  m.cars=[];m.w.pads=[];m.w.near=()=>solids;
  const p=m.add('Runner');
  Object.assign(p,{x:0,z:0,a:0,p:0,shield:0,gun:6,ammo:5,ads:1});
  const tick=(k=0)=>m.step(new Map([[p.id,{k,a:p.a,p:p.p,seq:m.tick+1}]]));
  const target=(x,z)=>{
    const q=m.add('Rival');
    return Object.assign(q,{x,z,shield:0})
  };
  return {m,p,solids,tick,target}
}
function client(ammo){
  const p=Object.assign(player(1,'Local',0,0,0),{gun:6,ammo});
  const tick=(k=0)=>{
    const pressed=k&~p.last;p.last=k;
    return combatStep(p,k,pressed)
  };
  return {p,tick}
}

test('Comet is tap-only, accepts a late buffered tap and holds no random spread',()=>{
  const {p,tick}=client(5);
  assert.equal(fireMode(6),'TAP');assert.equal(gear[6][2],5);close(gear[6][3]*71,3600);
  assert(tick(K.FIRE));repeat(90,()=>assert(!tick(K.FIRE)));
  assert.equal(p.ammo,4);tick();assert(tick(K.FIRE));
  repeat(43,()=>tick());assert(!tick(K.FIRE));
  repeat(6,()=>assert(!tick()));assert(tick());assert.equal(p.ammo,2);
  Object.assign(p,{floor:false,ads:0,vz:-19,chain:10,slide:3});
  assert.equal(cone(p),0);
  const {m,p:shooter}=range();
  Object.assign(shooter,{a:1,p:.4,ads:0,vz:18,climb:.01,sway:.02});
  m.fire(shooter);
  look(1.02,.41).forEach((x,i)=>close(m.shots[0].v[i],x*COMET_SPEED))
});

test('empty and tactical reloads insert single shells on exact 60 Hz boundaries',()=>{
  for(const ammo of [0,1,2,3,4]){
    const {p,tick}=client(ammo);
    const intervals=ammo?[63,...Array(4-ammo).fill(42)]:[102,57,42,42,42];
    const total=intervals.reduce((a,b)=>a+b,0);
    tick(K.LOAD);assert.equal(p.loadSpan,total);assert.equal(p.load,total);
    if(!ammo)assert.equal(total*DT,4.75);
    let inserted=ammo;
    for(const span of intervals){
      assert.equal(p.shell,span);assert.equal(p.shellSpan,span);
      repeat(span-1,()=>tick());assert.equal(p.shell,1);assert.equal(p.ammo,inserted);
      tick();assert.equal(p.ammo,++inserted)
    }
    assert.equal(p.ammo,5);assert.equal(p.load,0);assert.equal(p.loadSpan,0);
    assert.equal(p.shell,0);assert.equal(p.shellSpan,0)
  }
});

test('interrupting a partial refill only spends inserted shells, including near the first insertion',()=>{
  const partial=client(1);
  partial.tick(K.LOAD);repeat(65,()=>partial.tick());
  assert.equal(partial.p.ammo,2);assert(partial.tick(K.FIRE));
  assert.equal(partial.p.ammo,1);assert.equal(partial.p.shell,0);assert.equal(partial.p.load,0);
  const empty=client(1);assert(empty.tick(K.FIRE));assert.equal(empty.p.load,285);
  repeat(96,()=>empty.tick());assert(!empty.tick(K.FIRE));
  repeat(4,()=>assert(!empty.tick()));assert(empty.tick());
  assert.equal(empty.p.fired,2);assert.equal(empty.p.ammo,0);assert.equal(empty.p.load,285);
  const swap=client(0);swap.tick();repeat(159,()=>swap.tick());
  swap.tick(K.SWAP);assert.equal(swap.p.spare,2);assert.equal(swap.p.shell,0);
  swap.tick();swap.tick(K.SWAP);assert.equal(swap.p.ammo,2);assert(!swap.p.load)
});

test('host and client keep identical shell counts and progress through interruption and swapping',()=>{
  const {m,p,tick}=range();
  p.ammo=1;
  const local={...p};
  repeat(410,i=>{
    const k=i===0||i===166?K.FIRE:i===175?K.LOAD:i===247||i===265?K.SWAP:i===285?K.LOAD:0;
    const pressed=k&~local.last;
    motion(local,{k,a:0,p:0},m.w,m.cars);
    const fired=combatStep(local,k,pressed);
    m.flush();tick(k);
    assert.equal(events(m,'fire').length,Number(fired));
    for(const key of ['gun','ammo','spare','load','loadSpan','shell','shellSpan','trigger','cd','fired'])
      assert.equal(local[key],p[key],key+' at frame '+i)
  });
  assert.equal(p.fired,2)
});

test('shared trajectory stops at the exact server contact with a player, floor, thin wall or turned car',()=>{
  for(const surface of ['player','world','wall','vehicle']){
    const {m,p,solids,tick,target}=range();
    if(surface==='player')target(0,-12);
    if(surface==='wall')solids.push({l:-2,r:2,t:-7.01,f:-7,b:0,h:3});
    if(surface==='vehicle')m.cars=[makeCar([0,-12,Math.PI/4,1],0)];
    const path=predictComet(p,m.w,m.cars,[...m.people.values()]);
    assert.equal(path.surface,surface==='wall'?'world':surface);
    assert.equal(path.points.length,path.ticks+1);
    assert.deepEqual(path.points[0],[p.x,eye(p),p.z]);
    close(path.points[1][1],eye(p)-COMET_GRAVITY*DT*DT);
    close(path.points[1][2],-COMET_SPEED*DT);
    for(let i=1;i<=path.ticks;i++){
      tick(i===1?K.AIM|K.FIRE:0);
      if(i<path.ticks)assert.deepEqual(m.shots[0].o,path.points[i])
    }
    assert.equal(m.shots.length,0);const [boom]=events(m,'boom');
    assert.deepEqual(boom.o,path.impact);assert.equal(boom.surface,path.surface);
    assert.equal(boom.r,3);assert.equal(boom.projectile,events(m,'fire')[0].projectile);
    if(surface==='wall')close(boom.o[2],-7)
  }
});

test('a high arc outlives the guide horizon and detonates only on impact',()=>{
  const {m,p,tick}=range();p.p=1.2;
  const guide=predictComet(p,m.w,m.cars,m.people);
  assert.equal(guide.impact,null);assert.equal(guide.surface,'miss');assert.equal(guide.ticks,150);
  const full=predictComet(p,m.w,m.cars,m.people,480);
  assert(full.ticks>300&&full.impact);close(full.impact[1],0);
  tick(K.FIRE);repeat(full.ticks-2,()=>tick());
  assert.equal(m.shots.length,1);assert.equal(events(m,'boom').length,0);
  tick();assert.deepEqual(events(m,'boom')[0].o,full.impact)
});

test('direct contacts deal 105 once, with 3 hits to eliminate at the 71-per-minute cadence',()=>{
  const {m,p,tick,target}=range(),q=target(0,-12),ticks=[],amounts=[];
  for(let i=0;i<140&&!q.down;i++){
    m.flush();tick(K.AIM|(p.cd<=1?K.FIRE:0));
    for(const hit of events(m,'hit')){
      assert.equal(hit.id,q.id);assert(hit.direct&&!hit.splash&&!hit.crit);
      ticks.push(m.tick);amounts.push(hit.n)
    }
  }
  assert.deepEqual(amounts,[105,105,40]);assert.equal(p.kills,1);assert.equal(q.hp,0);
  assert(Math.abs(ticks[2]-ticks[0]-7200/71)<1)
});

test('ground impacts measure distance to the foot capsule and stop at the three-metre edge',()=>{
  const {m,p,target}=range();p.z=12;
  const samples=[[0,79],[.5,79],[1.75,45],[3,11],[3.01,0]];
  const victims=samples.map(([d,expected])=>{
    const q=target(0,0);q.a=0;
    const toe=hitVolumes(q).filter(v=>v.zone==='foot').sort((a,b)=>a.b[0]-b.b[0])[0];
    q.z=-toe.b[2];q.x=-toe.b[0]+Math.sqrt((d+toe.r)**2-toe.b[1]**2);
    close(playerProximity(q,[0,0,0]).distance,d);assert.equal(cometSplash(d),expected);
    return q
  });
  m.cometBlast({id:99,gun:6,o:[0,0,0],v:[0,-44,0],owner:p.id},{surface:'world'});
  victims.forEach((q,i)=>assert.equal(HP-q.hp,samples[i][1]));
  assert.equal(events(m,'hit').length,4);
  assert(events(m,'hit').every(e=>e.splash&&!e.direct))
});

test('cover blocks splash on its far side while leaving the impact side exposed',()=>{
  const {m,p,solids,target}=range();
  p.z=10;solids.push({l:-4,r:4,b:0,h:4,t:-.15,f:0});
  const front=target(0,1.3),behind=target(0,-1.3);
  m.cometBlast({id:101,gun:6,o:[0,1,0],v:[0,0,-44],owner:p.id},{surface:'world'});
  assert(front.hp<HP);assert.equal(behind.hp,HP)
});

test('a vehicle can shield a player, and vehicle chain reactions retain their own explosion profiles',()=>{
  const {m,p,tick,target}=range(),q=target(0,-13.5);
  const bike=makeCar([0,-12,Math.PI/2,8],0);m.cars=[bike];p.p=-.04;
  tick(K.FIRE);repeat(25,()=>tick());
  assert.equal(bike.hp,187);assert(!bike.burn);assert.equal(events(m,'armor')[0].n,188);assert.equal(q.hp,HP);
  // Stage an already weakened bike to exercise the chain reaction.
  m.dent(bike,bike.hp-20,p.id,1);
  const next=makeCar([2.4,-12,0,1],1);next.hp=15;m.cars.push(next);
  m.flush();m.cometBlast({id:102,gun:6,o:[0,.8,-11.57],v:[0,0,-44],owner:p.id},
    {surface:'vehicle',car:bike});
  const blasts=events(m,'boom');
  assert.deepEqual(blasts.map(e=>e.vehicle),[-1,0,1]);
  assert.deepEqual(blasts.map(e=>e.r),[3,5.8,5.8]);
  assert.equal(m.cars.filter(c=>c.down).length,2)
});
