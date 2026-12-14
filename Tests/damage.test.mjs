import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {fleet,isBike} from '../Match/public/city.mjs';
import {DT,HP,K,carSize,carSurface,damageStage,makeCar,motion} from '../Match/public/sim.mjs';

const input=(k=0,a=0,p=0)=>({k,a,p});
const events=(m,type)=>m.events.filter(e=>e.type===type);
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' vs '+b);
function lot(specs,solids=[]){
  const m=new Match(481);
  m.w.cars=specs;m.cars=specs.map(makeCar);
  m.w.near=()=>solids;m.w.items=[];m.w.pads=[];
  const driver=(index,speed)=>{
    const p=m.add('Driver'),c=m.cars[index];
    Object.assign(p,{x:c.x,z:c.z,car:index,shield:0});
    Object.assign(c,{s:speed,driver:p.id});
    return p
  };
  const run=(n=1,k=0)=>{
    const commands=new Map([[1,input(k)]]);
    for(let i=0;i<n;i++)m.step(commands)
  };
  return {m,cars:m.cars,driver,run}
}

test('all vehicle shapes report local panels independent of heading',()=>{
  for(let t=0;t<fleet.length;t++)for(const a of [0,Math.PI/2,-2.1]){
    const c=makeCar([9,6,a,t],0),q=Math.cos(a),s=Math.sin(a);
    const w=fleet[t][5]/2,l=fleet[t][6]/2;
    for(const [zone,side,front] of [[0,0,l],[1,0,-l],[2,-w,0],[3,w,0]]){
      const x=q*side+s*front,z=s*side-q*front;
      const hit=carSurface(c,[c.x+x*2,.82,c.z+z*2]);
      assert.equal(hit.zone,zone);close(hit.o[0],c.x+x);close(hit.o[2],c.z+z)
    }
  }
});

test('direct traces, blast origins and simultaneous contacts mark the appropriate surfaces',()=>{
  const {m,cars:[c]}=lot([[0,0,Math.PI/2,1]]);
  const p=m.add('One');Object.assign(p,{x:0,z:12,ads:1});
  m.step(new Map([[p.id,input(K.AIM|K.FIRE)]]));
  const [impact]=events(m,'armor'),[shot]=events(m,'fire');
  assert.equal(impact.n,7);assert.equal(impact.zone,3);
  assert.deepEqual(shot.surfaces,['vehicle']);
  shot.ends[0].forEach((n,i)=>close(n,impact.o[i]));
  assert(c.dmg[3]>0);assert.deepEqual(c.dmg.slice(0,3),[0,0,0]);
  m.flush();m.blast([0,.75,-2],4,18,p.id,5);
  const [blast]=events(m,'armor');
  assert.equal(blast.zone,2);close(blast.o[2],-fleet[c.t][5]/2);
  assert(c.dmg[2]>0);
  m.flush();m.dent(c,39,p.id,3,[[3,.8,0],[3,.8,.1],[-3,.8,0]]);
  assert.equal(events(m,'armor').length,1);assert(c.dmg[0]>c.dmg[1]&&c.dmg[1]>0)
});

test('every model survives a burst from the starter and only sustained damage triggers fire',()=>{
  for(const [type,spec] of fleet.entries()){
    const {m,cars:[c]}=lot([[0,0,Math.PI/2,type]]);
    const p=m.add('Runner');Object.assign(p,{x:0,z:10,a:0,p:-.1,ads:1});
    const max=spec[8],hitsUntilFire=Math.ceil((max-Math.floor(max*.1))/7);
    assert(hitsUntilFire>=39,spec[0]);
    for(let i=1;i<=hitsUntilFire;i++){
      m.fire(p);
      assert.equal(c.hp,max-i*7,spec[0]);
      assert.equal(c.burn,i===hitsUntilFire?480:0);
      assert.equal(c.down,0)
    }
  }
});

test('minor bumps leave all vehicles intact and a single severe impact costs at most 15%',()=>{
  for(const [type,spec] of fleet.entries()){
    const {m,cars:[c],run}=lot([[0,0,0,type]]);
    const max=spec[8],strike=speed=>m.impact(c,{nx:0,nz:-1,speed});
    strike(10);assert.equal(c.hp,max);assert(!c.dmg.some(Boolean));
    strike(30);assert.equal(c.hp,max-16,spec[0]);
    run(46);strike(130);
    assert.equal(events(m,'impact').at(-1).n,Math.floor(max*.15));
    assert(!c.burn&&!c.down);
    run(46);strike(130);assert(!c.burn&&!c.down);
    assert(c.hp>max*.6);
    for(let n=0;n<5;n++){run(46);strike(130)}
    assert(c.burn||c.down)
  }
});

test('a multi-car pileup charges only its hardest hit, with a separate budget for each vehicle',()=>{
  const {m,cars:[bike,a,b],run}=lot([[0,0,0,11],[25,0,0,0],[50,0,0,0]]);
  const crash=(other,speed)=>m.impact(bike,{other,speed,nx:0,nz:-1});
  crash(null,30);assert.equal(bike.hp,284);
  run(5);crash(a,135);assert.equal(bike.hp,255);assert(a.hp<540);
  run(5);crash(b,125);assert.equal(bike.hp,255);assert(b.hp<540);
  m.vehicleHit(bike,21,0,1);assert.equal(bike.hp,248,'combat damage still gets through');
  run(35);crash(null,135);assert.equal(bike.hp,203,'another crash after 0.75s counts again');
  assert.equal(events(m,'impact').filter(e=>e.id===bike.id).length,3)
});

test('an exposed motorcycle rider can be eliminated independently of the vehicle',()=>{
  const {m,cars:[bike],driver}=lot([[0,0,0,11]]);
  const rider=driver(0,0);
  m.damage(rider,HP,0,1);
  assert(rider.down);assert.equal(bike.driver,0);assert.equal(bike.hp,300);
  assert(!bike.burn&&!bike.down);
  assert.equal(events(m,'boom').length,0)
});

test('a full Sunburst blast and a nearby wreck each apply their damage once',()=>{
  const {m,cars:[c]}=lot([[0,0,0,11]]);
  m.blast([0,.93,0],6.2,125,0,5);
  assert.equal(c.hp,258);assert(!c.burn);
  m.blast([0,.93,0],5.8,80,0,-1,0,1);
  assert.equal(c.hp,231);assert(!c.burn)
});

function wall(a,s){
  const setup=lot([[0,0,a,0]],[{l:-50,r:50,b:0,h:4,t:-2,f:0}]);
  const c=setup.cars[0];c.z=carSize(c)[2]+.01;
  const p=setup.driver(0,s);setup.run();
  const [hit]=events(setup.m,'impact');
  return {...setup,c,p,hit}
}
test('wall response preserves tangential velocity and gentle contact cannot farm damage',()=>{
  const direct=wall(0,32),graze=wall(1.12,32),reverse=wall(Math.PI,-13);
  assert.equal(direct.hit.other,-1);assert.equal(direct.hit.zone,0);
  assert.equal(reverse.hit.zone,1);assert.equal(graze.hit.zone,2);
  close(graze.hit.speed,direct.hit.speed*Math.cos(1.12));
  assert(graze.hit.n*2<direct.hit.n);assert(graze.p.vx>20&&direct.c.s<0);
  assert(graze.c.spin>0&&direct.c.spin===0);
  assert.equal(wall(0,5).hit,undefined);
  direct.run(180,K.W);
  assert.equal(events(direct.m,'impact').length,1)
});

function pair(s,a=0,t=0,u=0){
  const gap=(fleet[t][6]+fleet[u][6])/2+.04;
  const setup=lot([[0,gap,0,t],[0,0,a,u]]);
  const p=setup.driver(0,30),q=s===null?null:setup.driver(1,s);
  setup.run();return {...setup,p,q,hits:events(setup.m,'impact')}
}
test('two-body contacts use relative speed, opposing mass, local panels and one event per side',()=>{
  assert.equal(pair(29).hits.length,0);
  const parked=pair(null),opposing=pair(20,Math.PI);
  assert.equal(parked.hits.length,2);assert.equal(opposing.hits.length,2);
  assert.deepEqual(parked.hits.map(e=>e.zone),[0,1]);
  assert.deepEqual(opposing.hits.map(e=>e.zone),[0,0]);
  assert.deepEqual(opposing.hits.map(e=>e.owner),[opposing.q.id,opposing.p.id]);
  assert.deepEqual(opposing.hits.map(e=>e.other),[1,0]);
  assert(opposing.hits[0].n>parked.hits[0].n);
  opposing.run(20);assert.equal(events(opposing.m,'impact').length,2);
  const mixed=pair(null,0,7,5);
  assert(mixed.hits[0].n>mixed.hits[1].n)
});

test('prediction deflects the local car while only the host moves and damages its counterpart',()=>{
  const {m,cars,driver,run}=lot([[0,4.6,0,0],[0,0,0,0]]);
  const p=driver(0,24);driver(1,0);
  const copy=structuredClone(cars),predicted={...p};
  const hit=motion(predicted,input(),m.w,copy);
  assert(hit.speed>20);assert.deepEqual(copy[1],cars[1]);assert.equal(copy[0].hp,cars[0].hp);
  run();
  for(const k of ['x','z','s','drift','a'])close(copy[0][k],cars[0][k]);
  assert(cars[1].s>0);assert(cars.every(c=>c.hp<fleet[c.t][8]))
});

test('a simultaneous two-driver wreck preserves both drivers for scoring',()=>{
  const {cars,driver,run}=lot([[0,4.6,0,0],[0,0,Math.PI,0]]);
  const a=driver(0,30),b=driver(1,20);
  cars[0].hp=1;cars[1].hp=22;
  run();assert(cars.every(c=>c.down));assert(a.down&&b.down);
  assert.equal(a.kills,1);assert.equal(b.kills,1)
});

test('traffic reacts to an obstruction and cannot repeatedly damage the same parked car',()=>{
  const {m,cars:[traffic,parked],run}=lot([[0,4.6,0,0,13],[0,0,0,0]]);
  traffic.s=13;run();
  assert(traffic.s>0&&traffic.s<7&&parked.s>traffic.s);
  assert(parked.hp<fleet[0][8]);assert.equal(events(m,'impact').length,2);
  run(90);assert(parked.z< -1);assert.equal(events(m,'impact').length,2)
});

test('healthy handling is unchanged, damaged front and side panels affect performance',()=>{
  const {m,cars:[c],driver,run}=lot([[0,0,0,0]]);
  const p=driver(0,0);
  run(24,K.W);let expected=0;
  for(let i=0;i<24;i++)expected=(expected+fleet[0][3]*DT)*.999;
  close(c.s,expected);assert.equal(damageStage(c),0);
  const intact=structuredClone(c);
  m.dent(c,Math.ceil(c.hp*.55),0,1,[0,.5,-5]);assert.equal(damageStage(c),1);
  c.s=0;run(24,K.W);assert(c.s<expected);
  const side=structuredClone(c);
  side.dmg=[0,0,80,0];
  for(const car of [intact,c,side]){
    car.s=15;motion({...p},input(K.D|K.W),m.w,[car])
  }
  assert(c.s<side.s&&side.s<intact.s);
  assert(side.a<intact.a)
});

test('a single sustained pedestrian contact counts once until the vehicle separates',()=>{
  const {m,cars:[c],driver,run}=lot([[0,0,0,0]]);
  driver(0,16);const q=m.add('Runner');q.shield=0;
  for(let i=0;i<40;i++){
    Object.assign(q,{x:c.x,z:c.z-1,y:0});run(1,K.W)
  }
  assert.equal(q.hp,HP-100);
  q.x=20;run(30);
  Object.assign(q,{x:c.x,z:c.z-1,y:0});run();
  assert.equal(q.hp,HP-200)
});

test('ignition, credited elimination, replicated wreck and clean replacement use separate timers',()=>{
  const {m,cars:[c],driver,run}=lot([[0,0,0,0]]);
  const p=driver(0,0),q=m.add('Rival');Object.assign(q,{x:0,z:15});
  m.dent(c,Math.ceil(c.hp*.9)-1,q.id,1,[0,.6,-3]);
  assert.equal(c.burn,0,'no fire above the final ten percent');
  m.dent(c,1,q.id,1,[0,.6,-3]);
  assert.equal(c.burn,480);assert.equal(damageStage(c),2);assert.equal(c.dmg[0],100);
  run(479);assert.equal(c.burn,1);assert(!c.down);
  m.flush();run();
  assert.equal(c.burn,0);assert.equal(c.down,720);assert.equal(damageStage(c),3);
  assert.equal(p.car,-1);assert(p.down);assert.equal(q.kills,1);
  const [boom]=events(m,'boom');assert.equal(boom.vehicle,0);assert.equal(boom.owner,q.id);
  const packet=JSON.parse(JSON.stringify(m.snapshot(false,q)));
  assert.equal(packet.cars[0].down,720);assert.deepEqual(packet.cars[0].dmg,c.dmg);
  run(719);assert.equal(c.down,1);
  m.flush();run();assert.deepEqual(c,makeCar(m.w.cars[0],0));
  assert.equal(m.snapshot(false,q).cars.length,1);assert.equal(q.kills,1)
});

test('chain reactions cancel pending fire and explode each vehicle only once',()=>{
  const {m,cars,run}=lot([[0,0,0,0],[2.3,0,0,0],[-2.3,0,0,0]]);
  for(const c of cars)m.dent(c,c.hp-15,0,1);
  assert(cars.every(c=>c.burn));
  m.dent(cars[0],50,0,1);
  assert(cars.every(c=>c.down),'the first wreck should set off both weakened neighbours immediately');
  run(481);
  assert.deepEqual(events(m,'boom').map(e=>e.vehicle).sort(),[0,1,2]);
  assert(cars.every(c=>c.down&&!c.burn&&!c.hp))
});

test('a nearby wreck is cleared when traffic respawns outside the normal update radius',()=>{
  const {m,cars:[c],run}=lot([[0,500,0,1,12]]);
  c.z=0;m.dent(c,999,0,1);c.down=1;
  const viewer={x:0,z:5};
  assert.equal(m.snapshot(false,viewer).cars[0].down,1);
  m.flush();run();
  assert.equal(m.snapshot(false,viewer).cars[0].down,0);assert(c.z>490);
  m.flush();run(3);assert.equal(m.snapshot(false,viewer).cars.length,0)
});

test('direct Comet and Sunburst hits break cars in three and motorcycles in two, including mixed hits',()=>{
  for(const [t,spec] of fleet.entries())for(const order of [[5,5,5],[6,6,6],[5,6,5],[6,5,6]]){
    const {m,cars:[c]}=lot([[0,-3,0,t]]);
    const limit=isBike(t)?2:3;
    for(let i=0;i<limit;i++){
      const gun=order[i];
      m.shots.push({id:i+1,owner:0,gun,o:[0,.64,0],v:[0,0,-43],life:20});
      for(let j=0;j<12&&m.shots.length;j++)m.projectiles();
      assert.equal(m.shots.length,0,spec[0]);
      assert.equal(c.hp,Math.max(0,spec[8]-Math.ceil(spec[8]/limit)*(i+1)),spec[0]);
      assert.equal(Boolean(c.down),i+1===limit,spec[0]);
      assert.equal(events(m,'armor').length,i+1);
      assert.equal(events(m,'boom').filter(e=>e.vehicle===0).length,i+1===limit?1:0)
    }
  }
});
test('a launcher impact only applies the direct amount to the contacted vehicle',()=>{
  for(const gun of [5,6]){
    const {m,cars:[target,side]}=lot([[0,-3,0,0],[2.15,-3,0,0]]);
    m.shots.push({id:99,owner:0,gun,o:[0,.64,0],v:[0,0,-43],life:20});
    for(let j=0;j<12&&m.shots.length;j++)m.projectiles();
    assert.equal(target.hp,360);
    assert(side.hp>490&&side.hp<540);
    assert.equal(events(m,'armor').filter(e=>e.id===0).length,1)
  }
});
