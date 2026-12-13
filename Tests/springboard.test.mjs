import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {host} from '../Match/server.mjs';
import {K,HP,SPRINT,SPRING_COOLDOWN,abilities,motion,combatStep,makeCar} from '../Match/public/sim.mjs';

const sprint=K.W|K.RUN;
const events=(m,type)=>m.events.filter(e=>e.type===type);
function track(tool=3){
  const m=new Match(223);
  m.cars=[];m.w.pads=[];m.w.near=()=>[];
  const p=m.add('Runner',false,tool);
  Object.assign(p,{x:0,z:15,shield:0,a:0});
  const tick=(k=0,a=0,tilt=0)=>m.step(new Map([[p.id,{k,a,p:tilt,seq:m.tick+1}]]));
  const run=(n,k=0)=>{for(let i=0;i<n;i++)tick(k)};
  return {m,p,tick,run}
}

test('Springboard joins as the fourth tool and recharges exactly seven seconds after takeoff',()=>{
  const {m,p,tick,run}=track();
  assert.equal(abilities[3],'Springboard');assert.equal(p.tool,3);assert.equal(p.hp,HP);
  assert.equal(SPRING_COOLDOWN,7*60);
  tick(K.SPECIAL);
  assert.equal(p.cool,420);assert(p.spring&&!p.floor);
  const [event]=events(m,'spring');
  assert.equal(event.id,p.id);assert.equal(event.seq,1);assert.equal(event.tool,3);
  assert.deepEqual(event.o,[0,0,15]);assert(event.velocity[1]>18);
  run(419);
  assert.equal(p.cool,1);assert(!p.spring&&p.floor);
  tick(K.SPECIAL);assert.equal(p.cool,420);
  run(421,K.SPECIAL);
  assert.equal(p.cool,0);assert.equal(events(m,'spring').length,2,'holding F never auto-relaunches');
  tick();tick(K.SPECIAL);m.damage(p,HP,p.id,-1);run(183);
  assert.equal(p.tool,3);assert.equal(p.cool,0);assert(!p.spring);
  assert.equal(m.add('Invalid',false,5).tool,0)
});

function arc(k,slide=false){
  const {p,tick,run}=track();
  run(70,k);
  if(k===sprint)assert(Math.abs(-p.vz-SPRINT)<.001);
  if(slide){
    tick(k|K.JUMP);run(30,k);
    assert(!p.floor);
    for(let i=0;i<25&&!p.floor;i++)tick(k|K.DUCK);
    assert(p.floor);tick(k|K.DUCK);assert(p.slide>0&&-p.vz>SPRINT)
  }
  const z=p.z;
  tick(K.SPECIAL);
  let peak=0,ticks=1;
  for(;ticks<160&&!p.floor;ticks++){
    tick(k);peak=Math.max(peak,p.y)
  }
  assert(p.floor&&!p.spring);assert(Math.hypot(p.vx,p.vz)<=SPRINT+.00001);
  return {distance:z-p.z,peak,ticks}
}

test('takeoff speed controls range, with a modest bonus for running, jumping and sliding',()=>{
  const idle=arc(0),walk=arc(K.W),run=arc(sprint),slide=arc(sprint,true);
  assert.equal(idle.distance,0);assert(walk.distance>26&&walk.distance<run.distance);
  assert(run.distance>34&&run.distance<36);
  assert(slide.distance>run.distance*1.05&&slide.distance<run.distance*1.15);
  for(const flight of [idle,walk,run,slide]){
    assert.equal(flight.ticks,97);assert(flight.peak>7&&flight.peak<8)
  }
});

test('shared prediction matches the host through a jump, landing slide, spring, wall and landing',()=>{
  const {m,p,tick}=track();
  m.w.near=()=>[{l:-30,r:30,b:0,h:40,t:-3,f:0}];
  const local={...p};let launches=0;
  for(let frame=0;frame<245;frame++){
    const k=frame<65?sprint:frame===65?sprint|K.JUMP:frame<96?sprint:
      frame<112?sprint|K.DUCK:frame===112?sprint|K.SPECIAL:K.W|K.AIM;
    const pressed=k&~local.last;
    motion(local,{k,a:0,p:0},m.w,m.cars,()=>launches++);
    combatStep(local,k,pressed);tick(k);
    for(const key of ['x','y','z','vx','vy','vz','floor','cool','spring','springBank','duck','landSlide','slide','ads'])
      assert.equal(local[key],p[key],key+' at frame '+frame);
    assert(p.z>=.36,'cannot pass through buildings')
  }
  assert.equal(launches,1);assert.equal(events(m,'spring').length,1);
  assert.equal(p.z,.36);assert(!p.spring&&p.floor)
});

test('host and prediction spend the bank first, then start seven seconds on the regular launch',()=>{
  const {m,p,tick}=track(),q=m.add('Rival');
  Object.assign(q,{x:0,z:6,hp:10,shield:0});p.ads=1;
  tick(K.SPECIAL|K.AIM|K.FIRE,0,-.095);
  assert(q.down&&p.spring);assert.equal(p.kills,1);assert.equal(p.cool,0);
  assert.deepEqual(m.events.map(e=>e.type),['spring','fire','hit','ko','refresh']);
  assert.deepEqual(events(m,'refresh')[0],{type:'refresh',id:p.id,tool:3,victim:q.id,
    airborne:true,banked:true,bank:1});
  assert.equal(p.springBank,1);
  const predicted=structuredClone(m.snapshot().people.find(q=>q.id===p.id));
  let launches=0;
  function step(k=0){
    const pressed=k&~predicted.last;
    motion(predicted,{k,a:0,p:0},m.w,m.cars,()=>launches++);
    combatStep(predicted,k,pressed);tick(k);
    for(const key of ['cool','springBank','spring','floor','y','vy'])
      assert.equal(predicted[key],p[key],key+' at tick '+m.tick);
    assert.equal(events(m,'spring').length,1+launches)
  }
  step();const rising=p.vy;step(K.SPECIAL);
  assert(p.vy>rising);assert.equal(launches,1);assert.equal(p.cool,0);assert.equal(p.springBank,0);
  step(K.SPECIAL);step(K.SPECIAL);assert.equal(launches,1,'holding F cannot spend the primary');
  step();step(K.SPECIAL);
  assert.equal(launches,2);assert.equal(p.cool,420);assert.equal(p.springBank,0);
  step();step(K.SPECIAL);assert.equal(launches,2,'there is no third charge');
  for(let i=0;i<417;i++)step();
  assert.equal(p.cool,1);step(K.SPECIAL);assert.equal(launches,3);assert.equal(p.cool,420)
});

test('a grounded KO immediately restores just the regular charge',()=>{
  const {m,p,tick}=track(),q=m.add('Rival');
  Object.assign(q,{x:0,z:6,hp:10,shield:0});p.ads=1;p.cool=150;
  tick(K.AIM|K.FIRE,0,-.05);
  assert(q.down&&p.floor);assert.equal(p.cool,0);assert.equal(p.springBank,0);
  assert.deepEqual(events(m,'refresh'),[{type:'refresh',id:p.id,tool:3,victim:q.id,
    airborne:false,banked:false,bank:0}]);
  tick(K.SPECIAL);assert.equal(p.cool,420);assert.equal(events(m,'spring').length,1)
});

test('a driver earns a regular refresh even after entering the car during a jump',()=>{
  const {m,p,tick}=track(),q=m.add('Rival');
  tick(K.JUMP);assert(!p.floor);
  const c=makeCar([0,14,0,0],0);m.cars=[c];m.use(p);
  assert.equal(p.car,0);c.s=17;p.cool=150;
  Object.assign(q,{x:0,z:c.z-1.5,hp:10,shield:0});
  tick();assert(q.down);assert.equal(p.kills,1);assert.equal(p.cool,0);assert.equal(p.springBank,0);
  assert.deepEqual(events(m,'refresh'),[{type:'refresh',id:p.id,tool:3,victim:q.id,
    airborne:false,banked:false,bank:0}]);
  tick(K.SPECIAL);assert.equal(events(m,'spring').length,0);
  m.release(p);tick();tick(K.SPECIAL);assert.equal(p.cool,420)
});

test('ordinary jump KOs bank at most one even when ready, and landing and ground KOs preserve it',()=>{
  const {m,p,tick,run}=track();
  const rivals=['First','Second','Third'].map(name=>m.add(name));
  for(const q of rivals)q.shield=0;
  tick(K.JUMP);assert(!p.spring&&!p.floor);assert.equal(p.cool,0);
  for(const q of rivals.slice(0,2))m.damage(q,HP,p.id,1);
  assert.equal(p.kills,2);assert.equal(p.springBank,1);assert.equal(p.cool,0);
  run(60);assert(p.floor);assert.equal(p.springBank,1);
  m.damage(rivals[2],HP,p.id,1);assert.equal(p.springBank,1);assert.equal(p.cool,0);
  assert.deepEqual(events(m,'refresh').map(e=>[e.victim,e.airborne,e.banked,e.bank]),[
    [rivals[0].id,true,true,1],[rivals[1].id,true,false,1],[rivals[2].id,false,false,1]
  ]);
  tick(K.SPECIAL);assert.equal(p.springBank,0);assert.equal(p.cool,0);
  tick();tick(K.SPECIAL);assert.equal(p.cool,420)
});

test('delayed projectiles use the attacker’s airborne status at KO time',()=>{
  for(const jumpAfterShot of [true,false]){
    const {m,p,tick}=track(),q=m.add('Rival');
    Object.assign(q,{x:0,z:4,hp:10,shield:0});
    Object.assign(p,{gun:5,ammo:3,ads:1,cool:150});
    if(!jumpAfterShot)Object.assign(p,{y:.04,vy:-1,floor:false});
    tick(K.AIM|K.FIRE,0,-.04);
    assert.equal(p.floor,jumpAfterShot);assert.equal(m.shots.length,1);assert(!q.down);
    tick(jumpAfterShot?K.JUMP:0);
    for(let i=0;i<30&&!q.down;i++)tick();
    assert(q.down);assert.equal(p.floor,!jumpAfterShot);assert.equal(p.cool,0);
    assert.equal(p.springBank,Number(jumpAfterShot));
    const [refresh]=events(m,'refresh');
    assert.equal(refresh.airborne,jumpAfterShot);assert.equal(refresh.banked,jumpAfterShot)
  }
});

test('death clears the bank immediately and respawn starts with one regular charge',()=>{
  const {m,p,tick,run}=track(),q=m.add('Rival'),r=m.add('Other');
  q.shield=0;tick(K.JUMP);m.damage(q,HP,p.id,1);
  assert.equal(p.springBank,1);
  m.damage(p,HP,r.id,1);assert(p.down);assert.equal(p.springBank,0);
  run(183);assert(!p.down);assert.equal(p.springBank,0);assert.equal(p.cool,0);
  tick(K.SPECIAL);assert.equal(p.cool,420)
});

test('shielded, nonlethal, self and posthumous hits and other tools cannot grant a refresh',()=>{
  for(const scenario of ['down','self','shield','wound','other']){
    const {m,p,tick}=track(scenario==='other'?1:3),q=m.add('Rival');
    q.shield=scenario==='shield'?60:0;
    p.cool=150;tick(K.JUMP);
    if(scenario==='down')p.down=5;
    m.damage(scenario==='self'?p:q,scenario==='wound'?20:HP,p.id,5);
    assert.equal(p.cool,149,scenario);assert.equal(p.springBank,0,scenario);
    assert.equal(events(m,'refresh').length,0,scenario)
  }
});

test('Springboard cannot activate in a vehicle and its timer continues while driving',()=>{
  const {m,p,tick,run}=track();
  m.cars=[makeCar([0,14,0,0],0)];m.use(p);
  assert.equal(p.car,0);tick(K.SPECIAL);assert(!p.spring&&!p.cool);
  p.cool=18;run(18);assert.equal(p.cool,0);assert(!events(m,'spring').length)
});

test('room protocol replicates launch sequence, airborne refresh and the stored charge',async()=>{
  const server=await host({port:0,bots:0});
  const ws=new WebSocket('ws://127.0.0.1:'+server.port+'/play');
  try{
    const state=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('No Springboard event')),3500);
      let sent=false;
      ws.onopen=()=>ws.send(JSON.stringify({type:'join',version:1,room:server.room,name:'Test',tool:3}));
      ws.onmessage=({data})=>{
        const s=JSON.parse(data);if(s.type!=='state')return;
        if(!sent){ws.send(JSON.stringify([1,K.SPECIAL,0,0,s.tick]));sent=true}
        if(s.events.some(e=>e.type==='spring')){clearTimeout(timer);resolve(s)}
      };
      ws.onerror=()=>{clearTimeout(timer);reject(new Error('Socket failed'))}
    });
    const [p]=state.people;
    assert.equal(p.tool,3);assert(p.spring&&p.y>0&&p.cool>=418&&p.cool<=420);
    assert.equal(p.springBank,0);assert.equal(events(state,'spring')[0].seq,1);
    const q=server.game.add('Opponent');q.shield=0;
    const refreshed=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('No Springboard refresh')),3500);
      ws.onmessage=({data})=>{
        const s=JSON.parse(data);
        if(s.type==='state'&&events(s,'refresh').length){clearTimeout(timer);resolve(s)}
      };
      server.game.damage(q,HP,p.id,1)
    });
    assert.equal(refreshed.people[0].cool,0);assert.equal(refreshed.people[0].springBank,1);
    assert.deepEqual(events(refreshed,'refresh'),[{type:'refresh',id:p.id,tool:3,victim:q.id,
      airborne:true,banked:true,bank:1}])
  }finally{ws.close();server.close()}
});

test('Springboard lets a runner cut across an opponent’s view without free acceleration or extra height',()=>{
  const {p,tick,run}=track();
  run(70,sprint);tick(K.SPECIAL);
  const takeoff=Math.hypot(p.vx,p.vz),x=p.x;
  assert(Math.abs(takeoff-23.76)<.001);
  run(15,K.D|K.W|K.AIM);
  assert(p.x-x>1.8&&p.vx>13,'an early right bank changes the flight line');
  const r=p.x;
  run(25,K.A|K.W);
  assert(p.vx< -8&&p.x>r);
  const gravity=p.vy;
  run(18,K.A);
  assert(p.vx< -18&&p.x<r);
  assert(Math.abs(Math.hypot(p.vx,p.vz)-takeoff*.998**58)<1e-6);
  assert(Math.abs(p.vy-(gravity-23*18/60))<1e-6);
  run(38);assert(p.floor);assert(Math.hypot(p.vx,p.vz)<=SPRINT+.00001)
});
