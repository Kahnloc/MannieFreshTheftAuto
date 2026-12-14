import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {browserSnapshot} from '../Match/server.mjs';
import {fleet,isBike,ARENA_HALF} from '../Match/public/city.mjs';
import {HP,K,carSize,makeCar,motion,interactable,motorPower,damageStage,carRay} from '../Match/public/sim.mjs';
import {hitVolumes} from '../Match/public/hit-rig.mjs';

const input=k=>({a:0,p:0,k});
const wall={l:-65,r:65,t:-1,f:0,b:0,h:10};
function lot(type,speed,kind='parked',angle=0){
  const m=new Match(13),bodies=kind==='wall'?[wall]:[];
  const c=makeCar([0,0,angle,type],0),other=makeCar([0,0,0,0],1);
  other.z=-carSize(other)[2];
  c.z=carSize(c)[2]+.05;
  m.cars=kind==='parked'?[c,other]:[c];
  m.w.near=()=>bodies;m.w.pads=[];m.w.items=[];m.w.refills=[];
  const seat=(car,s)=>{
    const q=m.add('Driver');
    Object.assign(q,{car:car.id,x:car.x,z:car.z,shield:0});
    Object.assign(car,{s,driver:q.id});
    return q
  };
  const p=seat(c,speed);
  function run(steps=1,k=0){
    for(let i=0;i<steps;i++)m.step(new Map([[p.id,input(k)]]))
  }
  const hits=()=>m.events.filter(e=>e.type==='hit'&&e.id===p.id);
  return {m,p,c,other,run,hits,seat,bodies}
}

test('every bike ejects over a parked car, loses health on landing then by slide distance, and can ride again',()=>{
  for(const [t] of fleet.entries())if(isBike(t)){
    const {m,p,c,other,run,hits}=lot(t,32);
    run();
    assert.equal(p.tumble.phase,'air');assert.equal(p.hp,HP);
    assert.equal(p.car,-1);assert.equal(c.driver,0);assert.equal(c.auto,0);
    assert.equal(c.tip!==0,true);assert(p.vz< -22&&p.vy>6);
    assert(other.s>0&&c.hp>fleet[t][8]*.85&&c.hp<fleet[t][8]);
    let max=0;
    for(let i=0;i<90&&p.tumble.phase==='air';i++){
      assert.equal(p.hp,HP);max=Math.max(max,p.y);run()
    }
    assert(max>1.9&&p.z< -15);assert.equal(p.tumble.phase,'slide');
    assert.equal(p.tumble.clearance,0);
    assert(hitVolumes(p)[1].a[1]<.39,'pelvis settles at contact');
    assert.deepEqual(hits().map(e=>e.cause),['landing']);
    const health=p.hp,z=p.z;
    assert(health>150&&health<HP);
    run(120);assert.equal(p.tumble,null);
    assert.equal(p.y,0);assert(p.floor&&p.z<z-6&&p.hp<health);
    assert(hits().filter(h=>h.cause==='slide').length>1);
    assert.equal(hits().reduce((n,h)=>n+h.n,0),HP-p.hp);
    assert.equal(Math.abs(c.tip),18);
    assert.equal(carSize(c)[1],.59);
    assert.equal(carRay(c,[c.x,1,c.z],[1,0,0],5),5);
    Object.assign(p,{x:c.x+1.5,z:c.z});
    m.use(p);assert.equal(p.car,c.id);assert.equal(c.tip,0);
    assert.equal(m.events.filter(e=>e.type==='eject').length,1)
  }
});

test('gentle bumps, near-parallel scrapes, a collapsing prop and sliding along the arena edge do not throw a rider',()=>{
  for(const [speed,angle] of [[9,0],[14,0],[39,1.36]]){
    const {p,c,run}=lot(11,speed,'wall',angle);run();
    assert.equal(p.car,0);assert.equal(p.tumble,null);assert.equal(p.hp,HP);
    if(speed<10)assert.equal(c.hp,fleet[c.t][8])
  }
  const {m,c,p,run}=lot(11,40,'road');
  m.w.furniture=[{x:0,z:0,threshold:6,key:'bin'}];
  m.impact(c,{breakaway:true,speed:40,street:0,dx:0,dz:-40});
  c.z=-ARENA_HALF+carSize(c)[2]+.03;run();
  assert.equal(p.car,0);assert.equal(p.hp,HP);assert.equal(c.hp,fleet[c.t][8])
});

test('a solid wall stops the body, with separate wall and pavement injuries and no movement through geometry',()=>{
  const {p,c,run,hits}=lot(12,41,'wall');run();
  assert.equal(p.hp,HP);assert.equal(p.tumble.phase,'air');
  for(let i=0;i<160;i++){run();assert(p.z>=.379);assert(p.y>=0)}
  assert.equal(p.tumble,null);assert(p.hp<150&&p.hp>0);
  assert.equal(hits().filter(e=>e.cause==='collision').length,1);
  assert.equal(hits().filter(e=>e.cause==='landing').length,1);
  assert(hits().some(e=>e.cause==='slide'));assert(!c.down)
});

test('a low barrier is cleared and the rider cannot fly beyond the invisible perimeter',()=>{
  const {p,c,run,bodies,hits}=lot(11,36,'road');
  c.z=-125;
  bodies.push({...wall,h:.53,t:-126.9,f:-126.16});
  run();assert(p.tumble);
  for(let i=0;i<180;i++){run();assert(p.z>=-ARENA_HALF+.36)}
  assert.equal(p.tumble,null);assert.equal(hits().length,1);
  assert.equal(hits()[0].cause,'landing')
});

test('a parked motorcycle knocked away by a car falls on its side and comes to rest',()=>{
  const {p,run,other}=lot(0,30);
  other.t=11;other.hp=fleet[11][8];other.z=-carSize(other)[2];
  run();assert(other.tip&&other.s>20);assert.equal(p.hp,HP);
  run(300);assert.equal(Math.abs(other.tip),18);
  assert(Math.hypot(other.s,other.drift)<.01)
});

test('a stationary rider can be knocked off by another driver and a delayed fatal landing gives one KO',()=>{
  const {m,c,p,run,other,seat}=lot(0,30);
  other.t=11;other.hp=fleet[11][8];other.z=-carSize(other)[2];
  const rider=seat(other,0);rider.hp=1;rider.regen=540;run();
  assert(rider.tumble&&rider.vz< -10);assert.equal(rider.tumble.owner,p.id);
  assert.equal(p.car,c.id);assert.equal(p.hp,HP);assert.equal(rider.hp,1);
  run(110);assert(rider.down);assert.equal(rider.y,0);
  assert.equal(rider.deaths,1);assert.equal(p.kills,1);
  assert.equal(m.events.filter(e=>e.type==='ko').length,1);
  run(rider.down);assert.equal(rider.tumble,null);assert.equal(rider.hp,HP);assert.equal(rider.deaths,1)
});

test('moderate car impacts hurt the occupant without ejection, and only extreme frontal impacts throw them',()=>{
  const {c,p,run,hits}=lot(9,32,'wall');run();
  assert(p.car===c.id&&p.hp<HP&&p.hp>160);
  assert.equal(hits()[0].cause,'cabin');const hp=p.hp;
  run(50,K.W);assert.equal(p.hp,hp);
  const frontal=lot(10,46,'wall');frontal.run();
  assert(frontal.p.tumble&&frontal.p.vz< -25);
  const side=lot(10,0,'road');
  side.m.impact(side.c,{nx:1,nz:0,speed:46,delta:46,vx:46,vz:0});
  assert.equal(side.p.car,side.c.id);assert(side.p.hp<HP)
});

test('engine location, axles and off-centre contact marks affect condition independently of durability',()=>{
  function strike(t,nz,arm=0){
    const {m,c}=lot(t,0,'road');
    m.impact(c,{nx:0,nz,speed:50,arm});
    return c
  }
  const nose=strike(0,-1,.72),tail=strike(0,1),right=strike(0,-1,-.72);
  assert(nose.engine>tail.engine&&motorPower(nose)<motorPower(tail));
  assert(nose.frontWear>0&&!nose.rearWear&&tail.rearWear>0&&!tail.frontWear);
  assert(nose.buckle[0]>0&&right.buckle[0]<0);
  assert(nose.dmg[0]>60&&nose.hp>fleet[0][8]*.85);
  assert.equal(damageStage(nose),1);
  for(const car of [nose,right]){
    car.s=25;
    motion({car:0,last:0},{k:0,a:0,p:0},{near:()=>[]},[car])
  }
  assert(nose.steer<0&&right.steer>0);
  assert(strike(10,1).engine>strike(10,-1).engine);
  assert.equal(strike(7,-1).hp,fleet[7][8]*.85)
});

test('tumbling blocks new actions, has recoverable hit volumes and keeps rewind, prediction and observers in sync',()=>{
  const {m,p,c,run}=lot(12,32);p.tool=3;
  const spectator=m.add('Spectator');spectator.x=40;
  const k=K.SPECIAL|K.JUMP|K.USE|K.FIRE|K.GRENADE|K.DUCK;
  run();
  const before=m.poseHistory[m.tick].poses.get(p.id);
  const packet=JSON.parse(JSON.stringify(browserSnapshot(m,spectator)));
  assert.deepEqual(packet.people.find(q=>q.id===p.id).tumble,p.tumble);
  const local=structuredClone(p);const cars=structuredClone(m.cars);
  for(let i=0;i<100;i++){
    assert.equal(interactable(p,m.w,m.cars,m.missing),undefined);
    run(1,k);motion(local,input(k),m.w,cars);
    assert.deepEqual([local.x,local.y,local.z,local.tumble],[p.x,p.y,p.z,p.tumble]);
    assert(hitVolumes(p).every(part=>[...part.a,...part.b].every(Number.isFinite)))
  }
  assert.equal(before.tumble.age,0);
  assert.equal(p.tumble.phase,'slide');
  assert(hitVolumes(p).find(v=>v.zone==='head').b[1]<.75);
  assert.equal(local.hp,HP);assert(p.hp<HP);
  assert.equal(c.driver,0);assert.equal(p.grenades,3);assert.equal(p.cool,0);
  assert(!p.spring&&!p.preparing&&!p.fired);
  run(85);assert.equal(p.tumble,null);run(1,K.SPECIAL);assert(p.spring)
});
