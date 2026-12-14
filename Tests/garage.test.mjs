import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {fleet,isBike} from '../Match/public/city.mjs';
import {K,interactable,carSize,carRay} from '../Match/public/sim.mjs';

test('SXV mirrors raise its visual height without changing the original collision envelope',()=>{
  const c={x:0,z:0,a:0,t:11};
  assert.equal(fleet[11][7],1.395);
  assert.equal(carSize(c)[1],1.25);
  assert.equal(carRay(c,[0,1.30,5],[0,0,-1],10),10);
  assert(carRay(c,[0,1.21,5],[0,0,-1],10)<10);
});

for(const [type,label,bike] of [[9,'190 E',false],[10,'348',false],[11,'SXV',true],[12,'748',true]]){
  test(label+' is parked near the opening spawn, runs in traffic, drives, takes damage and returns',()=>{
    const m=new Match(317),p=m.add('Driver');
    const car=m.cars.find(c=>!c.auto&&c.t===type&&Math.hypot(c.x-p.x,c.z-p.z)<11);
    assert(car);assert(m.cars.some(c=>c.t===type&&c.auto>0));
    assert(fleet[type][0].includes(label));assert.equal(isBike(type),bike);
    const origin=[car.x,car.z];
    // Isolate parked cars from passing traffic for the input check.
    for(const c of m.cars)c.auto=0;
    p.x=car.x-1.5*Math.sign(car.x);p.z=car.z;
    assert.deepEqual(interactable(p,m.w,m.cars,m.missing),['drive',car.id]);
    m.use(p);
    assert.equal(p.car,car.id);
    // Allow 0.7 seconds for pedal travel, tyre bite and steering load.
    for(let tick=0;tick<42;tick++)m.step(new Map([[p.id,{k:K.W|(tick>15?K.A:0),a:0,p:0}]]));
    assert(car.s>4);assert(Math.abs(car.lean)>.05);
    assert(Math.hypot(car.x-origin[0],car.z-origin[1])>.9);
    m.release(p);assert.equal(car.driver,0);assert.equal(p.car,-1);
    m.dent(car,36,0,1,[car.x,0.5,car.z-1]);
    assert(car.dmg.some(x=>x>0));assert.equal(car.hp,fleet[type][8]-36);
    m.dent(car,car.hp,0,1);
    assert(car.down);assert(m.events.some(e=>e.type==='boom'));
    car.down=1;m.step(new Map());
    assert.equal(car.hp,fleet[type][8]);assert.deepEqual(car.dmg,[0,0,0,0]);
    assert.deepEqual([car.x,car.z],origin)
  })
}
