import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {K,HP} from '../Match/public/sim.mjs';

function range(seed){
  const m=new Match(seed);m.cars=[];m.w.near=()=>m.w.covers;m.w.pads=[];m.w.items=[];
  const bot=Object.assign(m.add('AI',true),{x:0,z:11,a:0,shield:0});
  const rival=Object.assign(m.add('Runner'),{x:0,z:-11,shield:0});
  const brain=m.brains.get(bot.id);
  brain.nextAbility=Infinity;
  return {m,bot,rival,brain}
}

test('footsteps outside the view cone cannot give an instant lock even at close range',()=>{
  const {m,bot,rival,brain}=range(3);
  rival.z=15;
  brain.nextRadar=0;
  brain.scan(m,bot);
  assert(brain.search);
  const hint={...brain.search};
  assert.equal(brain.target,0);
  assert.equal(brain.contact,null);
  rival.x=4;m.tick+=10;brain.scan(m,bot);
  assert.deepEqual(brain.search,hint,'the radar clue stays fixed between glances');
  assert.equal(brain.command(m,bot).k&K.FIRE,0);
  bot.a=Math.PI;m.tick+=10;brain.scan(m,bot);
  assert.equal(brain.target,rival.id);assert(brain.nextFire>=m.tick+34)
});

test('sudden changes in movement only affect aim after another sighting and the tracking delay',()=>{
  const {m,bot,brain,rival}=range(11);
  // The rival reports an arbitrary velocity. Only visible displacement counts.
  rival.vx=25;brain.scan(m,bot);
  assert.equal(brain.contact.vx,0);
  const observe=()=>{
    brain.scan(m,bot);brain.nextScan=Infinity;brain.command(m,bot)
  };
  m.tick=10;rival.x=1;observe();
  assert.equal(brain.contact.vx,6);
  m.tick=20;rival.x=0;observe();
  assert.equal(brain.contact.vx,-6);
  assert.equal(brain.tracked.vx,6);
  m.tick+=brain.habits.lag-1;brain.command(m,bot);assert.equal(brain.tracked.vx,6);
  m.tick++;brain.command(m,bot);assert.equal(brain.tracked.vx,-6)
});

test('cover stops tracking, preserves the last location and forces reacquisition',()=>{
  const {m,bot,brain,rival}=range(13);
  brain.scan(m,bot);m.tick=80;brain.scan(m,bot);
  const last={...brain.contact};
  m.w.covers.push({l:-5,r:5,b:0,h:5,t:-1,f:0,until:2000});
  rival.x=4;m.tick=88;brain.scan(m,bot);
  assert(!brain.inView);assert.deepEqual(brain.contact,last);
  assert.equal(brain.command(m,bot).k&K.FIRE,0);
  m.w.covers.length=0;m.tick=96;brain.scan(m,bot);
  assert(brain.inView);assert.equal(brain.tracked,null);
  assert.equal(brain.contact.vx,0);assert(brain.nextFire>=m.tick+21)
});

test('different competitors keep distinct reaction and burst habits across lives',()=>{
  const {m}=range(43);
  for(let i=0;i<5;i++)m.add('Bot',true);
  const habits=[...m.brains.values()].map(b=>({...b.habits}));
  for(const key of ['turn','lag','burst','drift','hesitation']){
    assert(new Set(habits.map(h=>h[key])).size>1,key)
  }
  for(const brain of m.brains.values())brain.spawn(m,m.people.get(brain.id));
  assert.deepEqual([...m.brains.values()].map(b=>b.habits),habits)
});

// Same starting positions, reaction timer and random seeds in each condition.
// Keep the rival alive for all five seconds to avoid bias from earlier KOs.
function drill(moving){
  const rounds=80;
  let fired=0,hits=0,delay=0;
  for(let i=0;i<rounds;i++){
    const {m,bot,brain,rival}=range(1117+i*509);
    brain.scan(m,bot);
    let first=0;
    for(let t=0;t<300;t++){
      const k=moving?(t%100<50?K.D:K.A):0;
      rival.hp=HP;
      m.step(new Map([[rival.id,{a:0,p:0,k}]]));
      for(const e of m.events){
        if(e.type==='fire'&&e.id===bot.id){fired++;first||=m.tick}
        if(e.type==='hit'&&e.id===rival.id)hits++;
      }
      m.flush()
    }
    assert(first);delay+=first
  }
  return {rate:hits/fired,delay:Math.round(delay/rounds*1000/60),fired}
}
test('lateral movement reliably disrupts tracking while bots remain a threat',()=>{
  const still=drill(false),moving=drill(true);
  console.log('80 five-second trials each', {still,moving});
  assert(moving.delay>=600&&moving.delay<1000);
  assert(moving.rate>.1&&moving.rate<.32);
  assert(still.rate>.28&&still.rate<.55);
  assert(still.rate-moving.rate>.1);
  assert(moving.fired>1000)
});
