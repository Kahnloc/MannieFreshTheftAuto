import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {HP, K, dist, gear, makeCar} from '../Match/public/sim.mjs';

const idle=new Map();
const run=(m,n,observe=()=>{})=>{
  for(let i=0;i<n;i++){
    m.step(idle);
    observe(m.events);
    m.flush();
  }
};
function sandbox(seed=10){
  const m=new Match(seed);
  m.cars=[];m.w.items=[];
  return m;
}
function place(p,x,z,a=0){
  return Object.assign(p,{x,z,a,shield:0});
}

test('bot tools vary without class health, spawn protection or inventory advantages',()=>{
  const m=sandbox(),human=m.add('Tester');
  const bots=[0,1,2].map(i=>m.add('AI '+i,true));
  assert.deepEqual(bots.map(p=>p.tool),[0,1,2]);
  for(const b of bots){
    for(const field of ['hp','shield','gun','second','ammo','spare'])assert.equal(b[field],human[field]);
  }
  const b=bots[0];
  b.shield=0;
  const brain=m.brains.get(b.id);brain.target=human.id;
  m.damage(b,HP,human.id,1);
  run(m,183);
  assert.equal(b.hp,HP);
  assert.equal(brain.target,0);
  assert.equal(brain.seenAt,-Infinity);
  assert.equal(brain.attacker,0);
  assert.equal(b.tool,0);
  m.drop(b.id);
  assert(!m.bots.has(b.id)&&!m.brains.has(b.id));
  assert(!('target' in m.snapshot().people[0]));
});

test('spawn shield and temporary barricades interrupt visual contact and bots find a way around',()=>{
  const m=sandbox(2);
  const bot=place(m.add('Bot',true),0,8),opponent=place(m.add('Opponent'),0,-8);
  const brain=m.brains.get(bot.id);
  opponent.shield=120;
  brain.scan(m,bot);
  assert.equal(brain.target,0);
  opponent.shield=0;
  brain.scan(m,bot);
  assert.equal(brain.target,opponent.id);
  assert.equal(brain.seenAt,0);
  m.w.covers.push({l:-4,r:4,t:-.4,f:.4,h:3,b:0,until:2000});
  brain.spawn(m,bot);
  bot.a=0;
  let side=0,firstShot=0,hit=false;
  run(m,270,events=>{
    side=Math.max(side,Math.abs(bot.x));
    if(events.some(e=>e.type==='fire'))firstShot||=m.tick;
    if(events.some(e=>e.type==='hit'&&e.id===opponent.id))hit=true;
    if(m.tick<32)assert.equal(brain.seenAt,-Infinity);
  });
  assert(firstShot>60&&side>4,'went around the obstruction before firing');
  assert(hit,'regained contact from a valid angle');
});

test('bot selects a visible rival, respects a reaction interval, and loses the target on disconnect',()=>{
  const m=sandbox(47);
  const p=place(m.add('AI',true),0,8),q=place(m.add('AI',true),0,-4,Math.PI);
  const human=place(m.add('Tester'),0,14);
  human.shield=120;
  let first=0;
  run(m,60,events=>{if(events.some(e=>e.type==='fire'&&e.id===p.id))first||=m.tick});
  assert(first>16,'cannot fire instantly on acquiring a target');
  assert.equal(m.brains.get(p.id).target,q.id);
  m.drop(q.id);run(m,3);
  assert.equal(m.brains.get(p.id).target,0);
  assert.equal(p.last&K.FIRE,0);
});

test('bots lose distant targets and wait for a closer shot after reacquiring',()=>{
  const m=sandbox(811),bot=place(m.add('AI',true),0,0),target=place(m.add('Runner'),0,-71);
  m.w.near=()=>[];
  const brain=m.brains.get(bot.id);
  brain.scan(m,bot);
  assert.equal(brain.target,0,'no long-range radar pursuit');
  target.z=-69;brain.scan(m,bot);
  assert.equal(brain.target,target.id);assert.equal(brain.seenAt,0);
  target.z=-42;
  const aim=()=>{
    const cmd=brain.command(m,bot);
    bot.a=cmd.a;bot.p=cmd.p;m.tick++;
    return cmd.k
  };
  for(let i=0;i<65;i++)assert.equal(aim()&K.FIRE,0,'starting loadout holds fire beyond 40m');
  target.z=-93;brain.scan(m,bot);
  assert(!brain.inView);
  assert.equal(brain.contact.z,-42,'only the last sighting is remembered');
  for(let i=0;i<88;i++)assert.equal(aim()&K.FIRE,0);
  assert.equal(brain.target,0);assert.equal(brain.contact,null);
  target.z=-36;bot.a=0;brain.scan(m,bot);
  const start=m.tick;
  assert(brain.nextFire-start>=34&&brain.nextFire-start<=57);
  let first=-1;
  for(let i=0;i<60;i++)if(aim()&K.FIRE){first=i;break}
  assert(first>=34&&first<=59,'give the opponent time to react, then engage')
});

test('bots use real map pickups, cooldowns and the normal tool input',()=>{
  const m=sandbox(17),p=place(m.add('Nova',true),1,9);
  m.w.items.push([1,9,0,2]);
  run(m,2);
  assert.equal(p.gun,2);
  assert.equal(p.ammo,gear[2][2]);assert.equal(p.second,1);
  assert(m.missing[0]>m.tick);
  const rival=place(m.add('Rival'),1,2);
  p.a=0;m.brains.get(p.id).nextAbility=0;
  run(m,10);assert.equal(p.cool,0,'does not dash the instant a rival appears');
  run(m,18);assert(p.cool>0);
  m.drop(rival.id);p.ammo=2;
  run(m,3);
  assert(p.load>0);
  run(m,gear[2][4]);
  assert.equal(p.ammo,gear[2][2]);
});

test('switches out of a short-range pickup when a contact is farther away',()=>{
  const m=sandbox(114);
  const bot=place(m.add('Bot',true),0,22);
  place(m.add('Opponent'),0,-14,Math.PI);
  Object.assign(bot,{gun:3,ammo:gear[3][2],second:1,spare:11});
  run(m,10);assert.equal(bot.gun,3);
  run(m,19);assert.equal(bot.gun,1);assert.equal(bot.second,3);
  assert.equal(bot.ammo,11);
});

test('evades an approaching driver but ignores a departing vehicle',()=>{
  for(const approaching of [true,false]){
    const m=sandbox(55);
    const bot=place(m.add('Bot',true),0,0),driver=place(m.add('Driver'),0,-11);
    const c=makeCar([0,-11,approaching?Math.PI:0,0],0);
    Object.assign(c,{s:19,driver:driver.id});
    m.cars.push(c);driver.car=0;
    const ai=m.brains.get(bot.id);
    ai.nextAbility=0;
    run(m,10);assert.equal(bot.dash,0,'no frame-perfect dodge');
    let sidestep=false;
    run(m,9,()=>{if(bot.dash&&Math.abs(bot.vx)>15)sidestep=true});
    assert.equal(sidestep,approaching);
    if(approaching){
      run(m,24);
      assert.equal(bot.hp,HP);
    }
  }
});

test('navigates past a full city block to an initially occluded opponent',()=>{
  const m=sandbox(340);
  const bot=place(m.add('Bot',true),10,38);
  const opponent=place(m.add('Opponent'),68,38);
  let firstContact=0,deviation=0,damage=0;
  run(m,60*18,events=>{
    if(events.some(e=>e.type==='fire'))firstContact||=m.tick;
    if(events.some(e=>e.type==='hit'&&e.id===opponent.id))damage++;
    deviation=Math.max(deviation,Math.abs(bot.z-38));
  });
  assert(deviation>10,'used an alley or surrounding street');
  assert(firstContact>2*60&&damage>0,'engaged after clearing the building');
});

// Keep the full map and parked vehicles. Omit the moving traffic controllers
// for the quick suite. "node Tests/bots.test.mjs --traffic" also benchmarks
// both the original trio and the expanded room with all traffic enabled.
function practice(seed,mode,traffic,count){
  const m=new Match(seed);
  if(!traffic)m.cars=m.cars.filter(c=>!c.auto);
  else assert(m.cars.some(c=>c.auto),'expected live city traffic');
  const person=m.add('Tester');
  for(const name of ['Nova','Jett','Milo','Zia','Rush','Alba'].slice(0,count))m.add(name,true);
  const commands=new Map(),stats={humanDamage:0,rivalDamage:0,rivalKO:0,humanKO:0,liveTicks:0,
    soloTicks:0,pileTicks:0,tripleTicks:0,skills:0,pickups:0,shots:0,quietTicks:0,crowdedTicks:0,throws:0,comets:0};
  let lastShot=0;
  for(let t=0;t<3600;t++){
    if(mode==='active'){
      // Strafe and return occasional fire from a predictable controller.
      commands.set(person.id,{a:Math.sin(t/96)*1.4,p:-.025,k:(t%300<150?K.A:K.D)|(t%180<80?K.FIRE:0)});
    }else if(mode==='tracking'){
      // A more aggressive simulated player tracks the closest live opponent
      // with some aim drift. This uses the same inputs as a remote client.
      const q=[...m.people.values()].filter(q=>q!==person&&!q.down)
        .sort((a,b)=>dist(a,person)-dist(b,person))[0];
      if(q)commands.set(person.id,{
        a:Math.atan2(q.x-person.x,person.z-q.z)+Math.sin(t*.055)*.037,p:-.026,
        k:(t%300<130?K.A:K.D)|K.AIM|(t%180<94?K.FIRE:0)
      });
      else commands.clear();
    }
    m.step(commands);
    if(!person.shield&&!person.down){
      stats.liveTicks++;
      const locks=[...m.brains.values()].filter(b=>!m.people.get(b.id).down&&b.target===person.id&&m.tick-b.seenAt<10);
      if(locks.length===1)stats.soloTicks++;
      if(locks.length>1)stats.pileTicks++;
      if(locks.length>2)stats.tripleTicks++;
      const nearby=[...m.people.values()].filter(p=>p!==person&&!p.down&&dist(p,person)<8);
      if(nearby.length>1)stats.crowdedTicks++;
    }
    for(const p of m.people.values())if(m.bots.has(p.id)){
      assert(Number.isFinite(p.a+p.p+p.x+p.y+p.z));
      if(p.last&K.SPECIAL)stats.skills++;
    }
    for(const e of m.events){
      if(e.type==='grab'&&m.bots.has(e.id))stats.pickups++;
      if(e.type==='throw'&&m.bots.has(e.id))stats.throws++;
      if(e.type==='fire'&&m.bots.has(e.id)){
        stats.shots++;lastShot=m.tick;
        if(e.gun===6)stats.comets++;
      }
      if(!m.bots.has(e.owner)||e.id===e.owner)continue;
      const human=e.id===person.id;
      if(e.type==='hit')stats[human?'humanDamage':'rivalDamage']+=e.n;
      if(e.type==='ko')stats[human?'humanKO':'rivalKO']++;
    }
    if(m.tick-lastShot>120)stats.quietTicks++;
    m.flush();
  }
  return stats;
}

function checkPractice(mode,rounds,traffic=false,count=3){
  const totals={};
  for(let seed=1;seed<=rounds;seed++){
    const round=practice(seed,mode,traffic,count);
    for(const [k,n] of Object.entries(round))totals[k]=(totals[k]||0)+n;
  }
  const {humanDamage,rivalDamage,humanKO,rivalKO,liveTicks,pileTicks,skills,pickups,
    soloTicks,tripleTicks,quietTicks,crowdedTicks,shots,throws,comets}=totals;
  const share=rivalDamage/(humanDamage+rivalDamage);
  const percent=n=>(100*n).toFixed(1)+'%';
  console.log(mode,'player,',count,'bots,',rounds,'60 s rounds,',traffic?'live traffic':'parked vehicles',
    rivalKO,'AI vs AI eliminations,',humanKO,'AI vs human,',percent(rivalKO/(rivalKO+humanKO)),'of AI KOs vs AI,',
    rivalDamage.toFixed(1),'damage to AI,',humanDamage.toFixed(1),'damage to human,',percent(share),'AI damage vs AI,',
    percent(soloTicks/liveTicks),'single focus,',percent(pileTicks/liveTicks),'overlapping focus,',
    percent(tripleTicks/liveTicks),'triple focus,',percent(crowdedTicks/liveTicks),'crowded within 8m,',
    shots,'AI shots,',comets,'Comet shots,',throws,'throws,',percent(quietTicks/(rounds*3600)),'time without AI fire for 2s');
  assert(share>.51&&share<.95,'rivals take most AI damage and the human participates');
  assert(rivalKO>humanKO&&humanKO>0);
  assert(pileTicks/liveTicks<.28,'AI should usually spread across opponents');
  assert(skills>10&&pickups>1,'different approaches should appear during play');
  if(count===6){
    assert(share>.63&&rivalKO>humanKO*1.5,'bots should spend most of the match fighting other bots');
    assert(soloTicks/liveTicks>.25&&pileTicks/liveTicks<.2&&tripleTicks/liveTicks<.05,'keep the player involved without dogpiling');
    assert(crowdedTicks/liveTicks<.12,'leave room to move in close fights');
    assert(quietTicks/(rounds*3600)<.09,'avoid long stretches of empty streets');
    assert(throws<=rounds*5,'occasional grenades only');
  }
}

test('seeded solo practice is a free-for-all, including while the player returns fire',()=>{
  checkPractice('idle',6);
  checkPractice('active',6);
});

test('six bots spread across opponents in the expanded practice room',()=>{
  checkPractice('tracking',3,false,6);
});

if(process.argv.includes('--traffic')){
  for(const count of [3,6])test(count+' bots in live traffic spread out under repeated player pressure',()=>{
    checkPractice('tracking',3,true,count);
  });
}

