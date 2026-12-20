import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {venueAt} from '../Match/public/venues.mjs';
import {K,HP,dist} from '../Match/public/sim.mjs';

const idle=new Map();
function step(m){
  m.step(idle);
  const events=m.events;
  m.flush();
  return events;
}
function practice(seed){
  const m=new Match(seed);
  // Retain the actual sidewalks, props, pickups and parked cars. The full
  // traffic regression runs separately via bots.test.mjs --traffic.
  m.cars=m.cars.filter(c=>!c.auto);
  return m;
}
function approach(i){
  const m=practice(939+i),v=m.w.venues[i===12?1:Math.floor(i/4)];
  const portal=i===12?4:i%4,entry=v.doors[portal],label=v.name+' door '+portal;
  const p=Object.assign(m.add('Bot',true),{
    x:entry.x+entry.nx*3.6,z:entry.z+entry.nz*3.6,shield:0
  });
  return {m,v,entry,label,p};
}

test('a solo bot crosses every venue from all thirteen entrances',()=>{
  for(let i=0;i<13;i++){
    const {m,v,entry,label,p}=approach(i);
    let entered=false,deep=false,exit;
    for(let tick=0;tick<60*18;tick++){
      step(m);
      if(!entered&&venueAt([v],p.x,p.z)){
        assert(dist(entry,p)<2.6,label+' entered the correct door');
        entered=true;
      }
      if(venueAt([v],p.x,p.z,-6))deep=true;
      if(entered&&!venueAt([v],p.x,p.z,1)){
        exit=v.doors.find(d=>dist(p,d)<3);
        break;
      }
    }
    assert(entered&&deep,label+' reached an interior lane');
    assert(exit&&exit!==entry,label+' returned to the street through a different door');
  }
});

test('blocked doors prompt a vault through a window before the barricade expires',()=>{
  for(let i=0;i<13;i++){
    const {m,v,entry,label,p}=approach(i);
    const u=entry.nx ? .17 : 2,w=entry.nz ? .17 : 2;
    m.w.covers.push({l:entry.x-u,r:entry.x+u,t:entry.z-w,f:entry.z+w,h:1.95,b:0,until:480});
    let jumped=false,crossed=false,entered=false;
    while(m.tick<479&&!entered){
      step(m);
      if(p.last&K.JUMP)jumped=true;
      if(p.y>=1&&v.bays.some(q=>dist(p,q)<3))crossed=true;
      if(venueAt([v],p.x,p.z,-2))entered=true;
    }
    assert(jumped&&crossed&&entered,label);
  }
});

test('each indoor patrol lane is reachable from the main room through the real partitions',()=>{
  for(let i=0;i<3;i++){
    const m=practice(412+i),v=m.w.venues[i];
    m.w.items=[];
    const p=m.add('Bot',true),brain=m.brains.get(p.id);
    for(const anchor of v.goals){
      // Specify only a destination, leaving path choice and motion to the bot.
      Object.assign(p,{x:v.x,z:v.z,y:0,vx:0,vz:0,vy:0});
      brain.spawn(m,p);
      brain.patrol=anchor;brain.patrolUntil=Infinity;
      for(let t=0;t<600&&dist(p,anchor)>2;t++)step(m);
      assert(dist(p,anchor)<=2,v.name+' '+anchor.x+', '+anchor.z);
    }
  }
});

test('an injured bot can reach cover, crouch and break line of sight in all three interiors',()=>{
  for(let i=0;i<3;i++){
    const m=practice(730+i),v=m.w.venues[i];
    const p=Object.assign(m.add('Bot',true),{x:v.x-3,z:v.z,a:Math.PI/2,hp:80,shield:0});
    const q=Object.assign(m.add('Rival'),{x:v.x+3,z:v.z,shield:0});
    const brain=m.brains.get(p.id);
    brain.scan(m,p);
    assert.equal(brain.target,q.id);
    let hidden=false;
    for(let t=0;t<240;t++){
      step(m);
      if((p.last&K.DUCK)&&!brain.inView&&brain.shelter&&dist(p,brain.shelter)<.55){
        assert(!(p.last&K.FIRE));
        assert.equal(venueAt(m.w.venues,p.x,p.z),v);
        hidden=true;break;
      }
    }
    assert(hidden,v.name);
  }
});

test('an opaque interior wall blocks tracking and leaves only a remembered sighting',()=>{
  const m=practice(455),v=m.w.venues.find(v=>v.id==='hotel');
  const wall=v.parts.find(b=>b.type==='feature');
  const p=Object.assign(m.add('Bot',true),{x:wall.x,z:wall.z+2,a:0,shield:0});
  const q=Object.assign(m.add('Rival'),{x:wall.x,z:wall.z+1,shield:0});
  const brain=m.brains.get(p.id);
  brain.scan(m,p);
  assert.equal(brain.target,q.id);
  const last={...brain.contact};
  q.z=wall.z-2;
  for(let i=1;i<=7;i++){
    q.x=wall.x+i*.35;
    m.tick=i*9;brain.scan(m,p);
    assert(!brain.inView);
    assert.deepEqual(brain.contact,last);
    assert(!(brain.command(m,p).k&K.FIRE));
  }
});

test('six-bot practice reaches and contests a player in each venue from ordinary street spawns',()=>{
  for(let i=0;i<3;i++){
    const m=practice(3190+i),v=m.w.venues[i];
    const human=Object.assign(m.add('Tester'),{x:v.x,z:v.z,a:0,shield:0});
    for(let j=0;j<6;j++)m.add('Rival',true);
    let hits=0,shots=0;
    for(let t=0;t<60*30;t++){
      human.hp=HP; // Keep the same test position for the full encounter.
      for(const event of step(m)){
        if(event.type!=='fire'&&event.type!=='hit')continue;
        const id=event.type==='fire'?event.id:event.owner;
        if(!m.bots.has(id))continue;
        const bot=m.people.get(id);
        if(!venueAt([v],bot.x,bot.z,-1))continue;
        if(event.type==='fire')shots++;
        else if(event.id===human.id)hits++;
      }
    }
    assert(shots>0&&hits>0,v.name+' had an indoor firefight');
  }
});

test('all six rival slots fight indoors and bots duel one another without a player leading them inside',()=>{
  const shooters=new Set(),duels=new Set();
  for(let seed=1;seed<=6;seed++){
    const m=practice(seed);
    m.add('Tester'); // Stay at the original outdoor spawn.
    for(let j=0;j<6;j++)m.add('Rival',true);
    const room=id=>{
      if(!m.bots.has(id))return;
      const p=m.people.get(id);
      return venueAt(m.w.venues,p.x,p.z,-1);
    };
    for(let t=0;t<60*60;t++){
      for(const event of step(m)){
        if(event.type==='fire'&&room(event.id))shooters.add(event.id);
        if(event.type!=='hit'||event.owner===event.id)continue;
        const v=room(event.id);
        if(v&&v===room(event.owner))duels.add(v.id);
      }
    }
    if(shooters.size===6&&duels.size===3)break;
  }
  assert.equal(shooters.size,6);
  assert.deepEqual(duels,new Set(['hotel','rio','gallery']));
});
