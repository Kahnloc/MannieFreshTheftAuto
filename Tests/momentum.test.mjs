import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {city,fleet} from '../Match/public/city.mjs';
import {advanceCar,makeCar,deflect} from '../Match/public/sim.mjs';
function road(specs){
  const m=new Match(122);
  m.w.near=()=>[];m.w.cars=specs;m.cars=specs.map(makeCar);
  return m
}
const run=(m,ticks)=>{for(let i=0;i<ticks;i++)m.step(new Map())};

test('an equal-mass bumper hit transfers momentum and dissipates energy without spinning',()=>{
  const m=road([[0,4.65,0,0],[0,0,0,0]]);
  const [a,b]=m.cars;a.s=25;
  const contact=advanceCar(a,m.w,m.cars);
  assert.equal(b.s,0,'prediction cannot move other players');
  m.impact(a,contact);
  assert(Math.abs(a.s+b.s-25)<.0001);
  assert(b.s>a.s&&a.s>0&&a.s*a.s+b.s*b.s<25*25);
  assert.equal(a.spin,0);assert.equal(b.spin,0);
  run(m,200);
  assert(b.z< -6&&a.z>b.z+4.5);
  assert(m.cars.every(c=>!c.s&&!c.spin&&!c.drift))
});

test('a fast corner clip still hits the bumper and turns both cars before settling',()=>{
  const m=road([[1.6,4.65,0,0],[0,0,0,0]]);
  const [a,b]=m.cars;a.s=26;
  run(m,1);
  assert(Math.abs(a.spin)>1&&Math.abs(b.spin)>1&&b.s>5);
  run(m,300);
  assert(m.cars.every(c=>!c.spin&&!c.drift&&!c.s&&Math.abs(c.a)>.25))
});

test('a parked motorcycle is displaced more than a van, and pileups propagate',()=>{
  function shove(t){
    const gap=(fleet[0][6]+fleet[t][6])/2+.04;
    const m=road([[0,gap,0,0],[0,0,0,t]]);
    m.cars[0].s=14;
    run(m,1);return m.cars[1].s
  }
  assert(shove(11)>shove(5)*2);
  const m=road([[0,4.65,0,0],[0,0,0,0],[0,-5.4,0,0]]);
  m.cars[0].s=26;run(m,160);
  assert(m.cars[2].z< -8);
  for(const c of m.cars)assert(c.hp>=.85*fleet[0][8])
});

test('traffic slides sideways, then steers back onto its original route',()=>{
  const m=road([[2.65,30,0,2,11]]),c=m.cars[0];c.s=10;
  deflect(c,7,0,1);run(m,32);
  const gap=Math.abs(c.x-2.65);
  assert(gap>1&&Math.abs(c.a)>.05);
  run(m,280);
  // The new stopping model brings the displaced cab back into its lane
  // and waits at the red signal. Northbound traffic gets green at 9 s.
  assert(Math.abs(c.x-2.65)<gap*.36&&Math.abs(c.a)<.18);
  assert.equal(c.s,0);
  run(m,308);
  assert(Math.abs(c.x-2.65)<gap*.36&&c.s>0&&Math.abs(c.a)<.18)
});

test('all 3072 street objects have matching visual and collision IDs, including zero',()=>{
  const m=new Match(10),w=city(true);
  assert.deepEqual(m.w.furniture,w.furniture);
  assert.equal(w.furniture.length,3072);
  const ids=w.props.map(([key,x,y,z])=>w.streetKeys.get(key+'/'+x+'/'+z)).filter(Number.isInteger);
  assert.equal(new Set(ids).size,w.furniture.length);
  for(const id of [0,1,2,3,4]){
    const {x,z,key}=m.w.furniture[id];
    const c=makeCar([x,z+2.65,0,0],0);m.cars=[c];c.s=24;
    const contact=advanceCar(c,m.w,m.cars);
    assert(contact.breakaway&&contact.street===id);
    m.impact(c,contact);
    assert(c.s>18&&m.w.knocked.has(id));
    assert(![...m.w.near(x,z,2)].some(b=>b.street===id));
    assert.equal(m.events.at(-1).kind,key);
    assert.equal(m.snapshot().knocked.at(-1)[0],id);
    m.flush();assert.equal(m.snapshot().knocked,undefined);
    assert.equal(m.snapshot(true).knocked.at(-1)[0],id)
  }
  m.tick=1679;run(m,1);
  assert.deepEqual([...m.w.knocked.keys()],[4],'do not rebuild an occupied prop');
  m.cars=[];run(m,60);
  assert.deepEqual(m.snapshot().knocked,[]);
  const {x,z}=m.w.furniture[0];
  assert([...m.w.near(x,z,2)].some(b=>b.street===0))
});

test('slow bumps leave a streetlight standing and a firm wall absorbs nearly all forward travel',()=>{
  const m=new Match(4),{x,z}=m.w.furniture[0],c=makeCar([x,z+2.41,0,0],0);
  c.s=6;
  const contact=advanceCar(c,m.w,[c]);
  assert(!contact.breakaway&&contact.street===0);
  assert(Math.abs(c.s)<.25);assert.equal(m.w.knocked.size,0)
});

test('the blast moves loose vehicles and props with cover blocking the shove',()=>{
  const m=road([[1.5,0,0,0],[-2.6,0,0,11]]);
  m.w.furniture=[{key:'bin',x:1.6,z:1.5,threshold:2}];
  m.w.near=()=>[{l:-1.3,r:-1.1,t:-4,f:4,b:0,h:4},{street:0,l:1.4,r:1.8,t:1.3,f:1.7,b:0,h:1}];
  m.shock([0,.3,0],5.5);
  assert(m.w.knocked.has(0));assert(m.cars[0].drift>1);
  assert.equal(m.cars[1].drift,0);assert.equal(m.cars[0].hp,fleet[0][8])
});
