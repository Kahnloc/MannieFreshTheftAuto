import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Match} from '../Match/game.mjs';
import {city,inArena} from '../Match/public/city.mjs';
import {clear,REFILL_TICKS} from '../Match/public/sim.mjs';

test('all 208 city refill sites are clear, separate from weapons, and shared by both maps',()=>{
  const w=city(),baked=JSON.parse(readFileSync(new URL('../Content/City/PortSol.json',import.meta.url)));
  assert.equal(w.refills.length,208);
  assert.deepEqual(w.refills,baked.refills);
  assert.deepEqual(city(true).refills,w.refills);assert(baked.meshKeys.includes('refill'));
  for(const [x,z,y] of w.refills){
    assert(clear(w,x,z,1.5,y+.1));
    assert(w.items.every(([a,b])=>Math.hypot(a-x,b-z)>5))
  }
});
function testRoom(){
  const m=new Match(718);m.cars=[];
  // Isolate a playable pickup as index zero for the depletion and respawn tests.
  m.w.refills=m.w.refills.filter(([x,z])=>inArena(x,z,2));
  const [x,z,y]=m.w.refills[0];
  const move=(p,n)=>Object.assign(p,{x,y,z,grenades:n});
  return {m,move,step:()=>m.step(new Map())}
}
test('an automatic pickup adds exactly two charges, respects the cap, and keeps both weapons',()=>{
  for(let n=0;n<=3;n++){
    const {m,move,step}=testRoom(),p=move(m.add('Sol'),n);
    const {gun,second,ammo}=p;
    step();
    assert.equal(p.grenades,Math.min(3,n+2));
    assert.deepEqual([p.gun,p.second,p.ammo],[gun,second,ammo]);
    const e=m.events.find(e=>e.type==='refill');
    if(n===3){assert(!m.missing.frag0&&!e);continue}
    assert.equal(e.added,p.grenades-n);assert.equal(e.total,p.grenades);
    assert.equal(m.missing.frag0,1+REFILL_TICKS)
  }
});
test('one shared pickup per spawn, replicated depletion and ten-second return',()=>{
  const {m,move,step}=testRoom(),a=move(m.add('Sol'),1),b=move(m.add('Lake'),0);
  step();assert.equal(a.grenades,3);assert.equal(b.grenades,0);
  assert.equal(m.events.filter(e=>e.type==='refill').length,1);
  m.flush();assert(m.snapshot(true).missing.frag0);
  for(let i=1;i<REFILL_TICKS;i++)step();
  assert.equal(b.grenades,0);step();assert.equal(b.grenades,2);
  assert.equal(m.events.filter(e=>e.type==='refill').length,1)
});
test('no collection through cover, from a vehicle, while knocked out or from a high jump',()=>{
  const {m,move}=testRoom(),p=move(m.add('Sol'),0);
  for(const extra of [{down:10},{car:0},{y:3},{x:p.x+2}]){
    m.collectRefill({...p,...extra});assert(!m.missing.frag0)
  }
  p.x-=1;
  m.w.covers=[{l:p.x+.35,r:p.x+.5,t:p.z-1,f:p.z+1,h:2,b:0}];
  m.collectRefill(p);assert.equal(p.grenades,0);
  m.w.covers=[];m.collectRefill(p);assert.equal(p.grenades,2)
});
