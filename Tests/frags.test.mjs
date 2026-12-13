import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {advanceFrags,frag,fragDamage,predictFrag,throwFrag} from '../Match/public/frags.mjs';
import {K,HP,motion,combatStep,makeCar} from '../Match/public/sim.mjs';

function arena(){
  const m=new Match(121);
  m.cars=[];m.w.pads=[];m.w.items=[];
  m.w.near=()=>m.w.covers;
  const p=m.add('Sol',false,3);
  Object.assign(p,{x:0,z:0,a:0,shield:0});
  const tick=(k=0,pitch=0)=>m.step(new Map([[p.id,{seq:m.tick+1,k,a:0,p:pitch}]]));
  return {m,p,tick}
}

test('three free throws per life, no passive regen, fourth denied, full respawn',()=>{
  const {m,p,tick}=arena();
  assert.equal(p.grenades,3);
  const echo={...p},ammo=p.ammo;
  let predicted=0;
  for(let t=0;t<8;t++){
    const k=t%2?0:K.GRENADE,press=k&~echo.last;
    motion(echo,{k,a:0,p:0},m.w,[]);
    combatStep(echo,k,press,null,()=>predicted++);
    tick(k);
    for(const field of ['grenades','preparing','underhand','ammo','cd','cool'])assert.equal(echo[field],p[field])
  }
  assert.equal(predicted,3);assert.equal(m.frags.length,3);
  assert.equal(p.grenades,0);assert.equal(p.ammo,ammo);assert.equal(p.cool,0);
  assert.equal(m.events.filter(e=>e.type==='throw').length,3);
  for(let i=0;i<740;i++)tick();
  assert.equal(p.grenades,0);
  m.damage(p,HP,p.id,-1);for(let i=0;i<183;i++)tick();
  assert.equal(p.grenades,3);assert(!p.preparing);assert.equal(p.hp,HP)
});

test('no fuse runs in hand, short and long previews match the first bounce, no impact damage',()=>{
  let distance=Infinity;
  for(const short of [false,true]){
    const {m,p,tick}=arena();
    for(let i=0;i<210;i++)tick(K.GRENADE|(short?K.AIM:0)|K.FIRE);
    assert(p.preparing);assert.equal(p.grenades,3);assert(!m.frags.length);assert(!p.fired);
    const path=predictFrag(p,m.w,[],[p]);
    assert.equal(path.surface,'world');
    assert(Math.abs(path.impact[2])<distance);distance=Math.abs(path.impact[2]);
    tick();const f=m.frags[0];
    assert.equal(f.life,frag.life-1);assert.equal(p.grenades,2);
    for(let i=1;i<path.ticks;i++)tick();
    assert.deepEqual(f.o,path.impact);assert(f.v[1]>0);
    assert(!m.events.some(e=>e.type==='boom'||e.type==='hit'));
    while(f.life>1)tick();
    assert.equal(m.frags.length,1);tick();assert(!m.frags.length);
    assert.equal(m.events.filter(e=>e.type==='boom'&&e.gun===-2).length,1)
  }
});

test('ground bursts use the full inner band, then linear falloff to zero at the outer edge',()=>{
  const {m,p}=arena();
  const distances=[0,2.75,3.5,4.125,5,5.5,5.6],damage=[165,165,120,83,30,0,0];
  const targets=distances.map((x,i)=>Object.assign(m.add('Test'+i),{x,y:0,z:0,shield:0}));
  m.frags=[{id:1,owner:p.id,life:1,o:[0,.096,0],v:[0,0,0],asleep:true}];
  advanceFrags(m);
  assert.deepEqual(distances.map(fragDamage),damage);
  assert.deepEqual(targets.map(q=>HP-q.hp),damage)
});

test('level throws bank, roll to rest and keep ticking silently, while high throws can burst in flight',()=>{
  for(const [underhand,first,last] of [[true,2.018,3.61],[false,13.753,27.81]]){
    const {m,p}=arena();p.underhand=underhand;
    const guide=predictFrag(p,m.w,[],[p]);
    assert(Math.abs(-guide.contact[2]-first)<.001);
    assert(Math.abs(guide.contact[1]-frag.radius)<.00001);
    throwFrag(m,p,underhand);
    const f=m.frags[0];let steps=0;
    while(m.frags.length){
      advanceFrags(m);steps++;
      if(steps===guide.ticks)assert.deepEqual(f.o,guide.impact);
      assert(f.o[1]>=frag.radius)
    }
    assert.equal(steps,150);assert(f.asleep);
    assert(Math.abs(-f.o[2]-last)<.015);
    assert.equal(m.events.filter(e=>e.type==='bounce').length,2)
  }
  const {m,p}=arena();p.p=Math.PI/3;
  const path=predictFrag(p,m.w,[],[p]);
  assert.equal(path.surface,'miss');assert.equal(path.ticks,frag.life);
  throwFrag(m,p,false);while(m.frags.length)advanceFrags(m);
  const end=m.events.find(e=>e.type==='boom');
  assert.deepEqual(end.o,path.impact);assert(end.o[1]>2)
});

test('standing throws across a one-degree sweep stay inside the measured travel bands',()=>{
  const {m,p}=arena();let longest=0,furthest=0;
  for(let deg=0;deg<=90;deg++){
    p.p=deg*Math.PI/180;
    const guide=predictFrag(p,m.w,[],[p]);
    if(guide.surface==='world')longest=Math.max(longest,-guide.contact[2]);
    throwFrag(m,p,false);const f=m.frags[0];
    while(m.frags.length)advanceFrags(m);
    furthest=Math.max(furthest,-f.o[2])
  }
  assert(Math.abs(longest-44.70)<.02);
  assert(Math.abs(furthest-51.88)<.02)
});

test('cancellation, vehicle entry, KO and holding G across a cancel never spend a charge',()=>{
  for(const input of [K.CANCEL,K.SWAP,K.USE,'down','car']){
    const {m,p,tick}=arena();
    tick(K.GRENADE);
    if(input==='down')m.damage(p,HP,p.id,-1);
    else if(input==='car'){
      m.cars.push(makeCar([1.5,0,0,0],0));m.use(p);assert.equal(p.car,0)
    }
    tick(K.GRENADE|(Number.isInteger(input)?input:0));tick(K.GRENADE);tick();
    assert(!p.preparing);assert.equal(p.grenades,3);assert(!m.frags.length)
  }
});

test('a nearby wall, an avatar and traffic reflect a thrown orb before the timer expires',()=>{
  for(const surface of ['world','player','vehicle']){
    const {m,p,tick}=arena();
    if(surface==='world')m.w.covers.push({l:-2,r:2,t:-2,f:-1.95,h:4,b:0,until:999});
    if(surface==='player')Object.assign(m.add('B'),{x:0,z:-2,shield:0});
    if(surface==='vehicle')m.cars.push(makeCar([0,-5,0,1],0));
    tick(K.GRENADE);
    const path=predictFrag(p,m.w,m.cars,[...m.people.values()]);
    assert.equal(path.surface,surface);
    for(let i=0;i<path.ticks;i++)tick();
    assert.deepEqual(m.frags[0].o,path.impact);
    assert(m.frags[0].v[2]>0);assert(!m.events.some(e=>e.type==='hit'))
  }
});

test('a point-blank grenade no longer sets a fresh motorcycle or car on fire',()=>{
  for(const [type,hp] of [[11,300],[10,486]]){
    const {m,p}=arena(),car=makeCar([0,0,0,type],0);
    m.cars=[car];
    m.frags=[{id:3,owner:p.id,life:1,v:[0,0,0],o:[0,.5,1.25]}];
    advanceFrags(m);
    assert.equal(car.hp,hp-55);assert(!car.burn&&!car.down);
    assert.equal(p.hp,HP-frag.damage)
  }
});

test('timed blast falls off, respects cover and protection, and can refresh Springboard',()=>{
  const {m,p}=arena();
  const at=(name,x,z)=>Object.assign(m.add(name),{x,z,shield:0});
  const near=at('near',1.2,0),far=at('far',4,0),outside=at('out',6,0),safe=at('safe',0,2.4);
  const guarded=at('guarded',-1,0),victim=at('ko',0,-1);guarded.shield=60;victim.hp=50;
  m.w.covers=[{l:-1,r:1,t:.9,f:1.3,b:0,h:3}];
  p.cool=145;
  m.frags=[{id:2,owner:p.id,life:1,v:[0,0,0],o:[0,.86,0]}];
  advanceFrags(m);
  assert.equal(near.hp,HP-165);assert.equal(p.hp,HP-165);
  assert(far.hp>near.hp&&far.hp<HP);
  for(const q of [safe,guarded,outside])assert.equal(q.hp,HP);
  assert(victim.down);assert.equal(p.cool,0);assert.equal(p.kills,1)
})

