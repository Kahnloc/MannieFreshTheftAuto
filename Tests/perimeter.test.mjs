import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {ARENA_HALF as H,city,inArena,HALF_X,HALF_Z} from '../Match/public/city.mjs';
import {motion,player,K,R,carSize,makeCar,canDriveHere,advanceCar,interactable,sceneRay,gear} from '../Match/public/sim.mjs';

const w=city(),edges=[[1,0],[-1,0],[0,1],[0,-1]];
const run=(p,cars,k,a)=>motion(p,{k,a,p:0},w,cars);
test('the arena retains all original spawns and pickup types, with the surrounding city intact',()=>{
  assert.equal(H,140);assert.equal(HALF_X*HALF_Z*4,3000000);
  assert(w.solids.some(b=>b.l>580&&b.f>850));
  assert.equal(w.spawns.length,16);
  assert(w.spawns.every(([x,z])=>inArena(x,z,30)));
  assert(w.venues.every(v=>inArena(v.x,v.z,v.w/2,v.d/2)));
  const pickups=w.items.filter(([x,z])=>inArena(x,z,R));
  assert.equal(new Set(pickups.map(r=>r[3])).size,gear.length);
  assert.equal(w.refills.filter(([x,z])=>inArena(x,z,R)).length,22);
  for(const [x,z] of edges){
    assert.equal(sceneRay(w,[x*(H-3),2,z*(H-3)],[x,0,z],8),8,'no physical or visible wall')
  }
});

test('sprint, slide, dash, jump and springboard respect the four edges and preserve return movement',()=>{
  for(const [dx,dz] of edges)for(const tool of [0,1,3,4]){
    const a=Math.atan2(dx,-dz),x=dx*(H-3),z=dz*(H-3);
    const p=Object.assign(player(3,'Runner',x,z,a),{tool,shield:0,floor:true});
    for(let i=0;i<126;i++){
      const key=i===13?(tool===4?K.DUCK:K.SPECIAL):0;
      run(p,[],K.W|K.RUN|key,a);
      assert(inArena(p.x,p.z,R))
    }
    assert(Math.abs(dx*p.x+dz*p.z-H+R)<.001);
    assert(Math.abs(dx*p.vx+dz*p.vz)<1e-8);
    for(let i=0;i<28;i++)run(p,[],K.W|K.RUN,a+Math.PI);
    assert(dx*p.x+dz*p.z<H-1.5)
  }
  const strafe=player(9,'Slide',H-R,0,0);
  for(let i=0;i<27;i++)run(strafe,[],K.W|K.D,0);
  assert.equal(strafe.x,H-R);assert(strafe.z<-1)
});

test('controlled cars and bikes stop without impact or damage, reverse and exit inside the arena',()=>{
  for(const [dx,dz] of edges)for(const type of [5,10,11,12]){
    const m=new Match(),a=Math.atan2(dx,-dz),p=m.add('Driver');
    const c=makeCar([dx*(H-5),dz*(H-5),a,type],0);
    m.cars=[c];c.driver=p.id;c.s=42;p.car=0;
    const original=c.hp;
    for(let i=0;i<40;i++){
      const impact=motion(p,{k:K.W,a,p:0},m.w,m.cars);
      assert(!impact&&canDriveHere(c)&&inArena(p.x,p.z));
      assert.equal(c.hp,original)
    }
    const [rx,,rz]=carSize(c);
    assert(Math.abs(dx*c.x+dz*c.z+Math.abs(dx)*rx+Math.abs(dz)*rz-H)<.001);
    assert(Math.abs(c.s)<.001);assert.equal(c.crash,0);
    const stop=dx*c.x+dz*c.z;
    for(let i=0;i<36;i++)motion(p,{k:K.S,a,p:0},m.w,m.cars);
    assert(dx*c.x+dz*c.z<stop-.6);
    m.release(p);assert(inArena(p.x,p.z,R));assert.equal(p.car,-1)
  }
});

test('through traffic crosses normally and cannot be used to bypass the edge',()=>{
  const p=player(1,'Pedestrian',H-1,0,0),c=makeCar([H-4,0,Math.PI/2,0,12],0);
  assert.deepEqual(interactable(p,w,[c],{}),['drive',0]);
  c.s=12;
  for(let i=0;i<25;i++)advanceCar(c,w,[c]);
  assert(c.x>H);assert(!canDriveHere(c));
  assert.equal(interactable(p,w,[c],{}),null)
});

test('an outer intersection cannot pull respawns or bot patrols into another block',()=>{
  const m=new Match(25),leader=m.add('Player'),bot=m.add('AI',true);
  const brain=m.brains.get(bot.id);
  for(const s of [-1,1])for(const t of [-1,1]){
    Object.assign(leader,{x:s*128,z:t*128});
    Object.assign(bot,{x:s*125,z:t*125});
    for(let n=0;n<48;n++){
      const p=m.spawn(bot.id,bot.name,false);
      assert(w.spawns.some(([x,z])=>x===p.x&&z===p.z));
      brain.choosePatrol(m,bot);
      assert(inArena(brain.patrol.x,brain.patrol.z,R))
    }
  }
});
