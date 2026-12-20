import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {makeCar} from '../Match/public/sim.mjs';

function approach(rows,tick){
  const g=new Match(1797371902886);
  g.w.cars=rows;
  g.cars=rows.map(makeCar);
  g.tick=tick;
  return g
}

test('the first green waits for the last cross traffic to exit in all directions',()=>{
  for(const east of [true,false])for(const sign of [-1,1]){
    const through=east?[-15.25,2.65,Math.PI/2,0,11]:[2.65,15.25,0,0,11];
    const other=east?[2.65*sign,9*sign,sign>0?0:Math.PI,1,10]:
      [-9*sign,2.65*sign,Math.PI/2*sign,1,10];
    const g=approach([through,other],east?0:540);
    g.traffic();
    const [wait,cross]=g.cars;
    assert.equal(wait.s,0);
    assert(cross.s>0);
    if(east)cross.z=-sign*8;else cross.x=sign*8;
    g.traffic();assert(wait.s>0)
  }
});

test('a car that leaves a junction cannot reserve the neighboring green',()=>{
  for(const x of [-125,125]){
    const g=approach([[-15.25,2.65,Math.PI/2,0,10],[x+2.65,2,0,0,10]],0);
    g.traffic();
    assert(g.cars[0].s>0)
  }
});

test('the northern intersection clears across repeated changes of priority',()=>{
  const game=new Match(1797371902886),input=new Map();
  game.add('Observer');
  // At this density, two conflicting streams used to stop indefinitely
  // inside the same crossing before the end of the second signal cycle.
  let blocked=new Set(),checks=0;
  for(let tick=1;tick<=1080*3;tick++){
    game.step(input);game.flush();
    if(tick%540!==0)continue;
    const waiting=new Set();
    for(const c of game.cars){
      if(!c.auto||c.down||Math.abs(c.x)>7||Math.abs(c.z+125)>7||Math.abs(c.s)>1)continue;
      assert(!blocked.has(c.id),'Stationary in the crossing across both phases: '+c.id);
      waiting.add(c.id)
    }
    blocked=waiting;checks++
  }
  assert.equal(checks,6)
});
