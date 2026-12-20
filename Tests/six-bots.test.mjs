import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {K,gear,equip,HP} from '../Match/public/sim.mjs';

const idle=new Map();
function lane(seed){
  const m=new Match(seed);
  m.cars=[];m.w.near=()=>[];m.w.items=[];
  return m;
}
function place(p,x,z,a=0){
  return Object.assign(p,{x,z,a,shield:0});
}
function step(m){
  m.step(idle);
  const events=m.events;
  m.flush();
  return events;
}

test('six nearby competitors favour separate duels, even when the same runner recently hit each one',()=>{
  const m=lane(3),human=place(m.add('Runner'),0,0);
  human.fired=1;
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    place(m.add('AI',true),-6*Math.sin(a),6*Math.cos(a),a);
  }
  for(const [id,b] of m.brains){
    b.hurt(0,human.id);
    b.scan(m,m.people.get(id));
  }
  const targets=[...m.brains.values()].map(b=>b.target);
  assert(targets.every(id=>m.people.has(id)),'all six can find an opponent');
  assert(targets.filter(id=>id===human.id).length<=2);
  assert(new Set(targets).size>=4);
  // Even an already contested opponent remains eligible when alone.
  for(const p of m.people.values())if(p!==human&&p.id!==2)p.shield=120;
  const last=m.brains.get(2);
  last.scan(m,m.people.get(2));
  assert.equal(last.target,human.id);
});

test('the fifth bot picks up Comet and sends discrete taps through the shared match loop',()=>{
  const m=new Match(941);
  m.cars=[];
  const human=m.add('Runner');
  for(let i=0;i<4;i++)m.add('Rival',true).down=500;
  const bot=place(m.add('AI',true),0,15);
  const grabbed=step(m).find(e=>e.type==='grab'&&e.id===bot.id);
  assert.equal(grabbed?.gun,6);
  assert.equal(bot.gun,6);
  assert.equal(bot.ammo,gear[6][2]);
  assert.equal(bot.second,1);
  place(human,0,-4,Math.PI);
  const shots=[];
  let hits=0;
  for(let i=0;i<320&&!human.down;i++){
    const last=bot.last,events=step(m);
    if(bot.last&K.FIRE){
      assert.equal(last&K.FIRE,0,'no held trigger');
      const shot=events.find(e=>e.type==='fire'&&e.id===bot.id);
      assert.equal(shot?.gun,6);
      assert.equal(shot.delivery,'PROJECTILE');
      shots.push(m.tick);
    }
    hits+=events.filter(e=>e.type==='hit'&&e.id===human.id&&e.owner===bot.id&&e.gun===6).length;
  }
  assert(shots.length>=3);
  for(let i=1;i<shots.length;i++)assert(shots[i]-shots[i-1]>=gear[6][3]);
  assert(hits>0&&human.hp<HP,'ordinary server simulation resolved an impact');
});

test('Comet bot waits for the first shell, interrupts to shoot, then finishes loading after the duel',()=>{
  const m=lane(114),bot=place(m.add('AI',true),0,8);
  equip(bot,6,true);
  bot.ammo=0;
  step(m);
  const first=bot.shell;
  assert(first>0&&first<bot.load);
  const rival=place(m.add('Runner'),0,-10);
  for(let i=0;i<first;i++){
    step(m);
    assert.equal(bot.last&K.FIRE,0);
  }
  assert.equal(bot.ammo,1);
  assert(bot.load>0&&bot.shell>0);
  const second=bot.shell;
  for(let i=0;i<second-1&&!bot.fired;i++)step(m);
  assert.equal(bot.fired,1);
  assert.equal(bot.ammo,0);
  assert.equal(bot.shell,first,'last shell fired restarts the empty reload');
  m.drop(rival.id);
  for(let i=0;i<gear[6][4];i++)step(m);
  assert.equal(bot.ammo,gear[6][2]);
  assert.equal(bot.load,0);
  assert.equal(bot.fired,1);
});

test('a nearby contact prompts a swap out of Comet through the normal inventory',()=>{
  const m=lane(49),bot=place(m.add('AI',true),0,5);
  place(m.add('Runner'),0,2);
  equip(bot,6,true);
  m.brains.get(bot.id).scan(m,bot);
  step(m);assert.equal(bot.last&K.SWAP,0);
  for(let i=0;i<20&&bot.gun===6;i++)step(m);
  assert(bot.last&K.SWAP);
  assert.equal(bot.gun,1);
  assert.equal(bot.second,6);
  assert.equal(bot.spare,gear[6][2]);
  assert.equal(bot.fired,0);
});

test('an occasional bot throw uses the last sighting and a real hold and release',()=>{
  function lostContact(hiddenX){
    const m=lane(2),bot=place(m.add('AI',true),0,8),rival=place(m.add('Runner'),0,-10);
    const brain=m.brains.get(bot.id);
    assert.equal(bot.grenades,3);
    // Build three seconds of visual history, then obscure the entire lane.
    for(m.tick=0;m.tick<=184;m.tick+=8)brain.scan(m,bot);
    m.w.covers.push({l:-8,r:8,t:-6,f:-5.6,h:3,b:0,until:1000});
    m.w.near=()=>m.w.covers;
    rival.x=hiddenX;
    // Exercise the occasional throw on both branches of the comparison,
    // independent of the number of random decisions made while scanning.
    brain.rand=()=>.25;
    const releases=[];
    let held=0;
    for(let i=0;i<64;i++){
      const previous=bot.last;
      const events=step(m);
      if(bot.preparing){
        held++;
        assert(bot.last&K.GRENADE);
        assert.equal(bot.last&(K.AIM|K.FIRE),0);
      }
      for(const e of events)if(e.type==='throw'){
        assert(previous&K.GRENADE);
        assert.equal(bot.last&K.GRENADE,0);
        assert.equal(e.id,bot.id);
        assert(!e.underhand);
        releases.push(e);
      }
    }
    assert(held>=17&&held<=29);
    assert.equal(releases.length,1);
    assert.equal(bot.grenades,2);
    return releases[0].v;
  }
  assert.deepEqual(lostContact(-4),lostContact(4),'no tracking through cover');
});
