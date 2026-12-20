import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Match} from '../Match/game.mjs';
import {beachParking,city,fleet} from '../Match/public/city.mjs';
import {K,carSize,clear,canDriveHere,interactable} from '../Match/public/sim.mjs';
import {trafficSnapshot} from '../Match/server.mjs';

test('both layouts preserve the previous fleet and fill the east road without blocking starts',()=>{
  const w=city(),rows=w.cars;
  assert.deepEqual(city(true).cars,rows);
  const original=rows.slice(0,744).map(r=>r.slice());
  for(const {id,from:[x,z]} of w.detours){
    assert(id<744&&Math.max(Math.abs(x),Math.abs(z))>140);
    assert(Math.max(Math.abs(rows[id][0]),Math.abs(rows[id][1]))>140);
    original[id][0]=x;original[id][1]=z;
  }
  const digest=list=>createHash('sha256').update(JSON.stringify(list)).digest('hex');
  assert.equal(digest(original),'982835fd1ac72aebd32bf5a55effb20db967925918b2e9d83ba357e73c40c501');
  assert.equal(digest(rows.slice(0,744)),'cf6baf3428a756e12332c3535291270347afe1d18c157ded0d5a99eaffb2927d');
  const coast=rows.slice(744);
  assert.deepEqual(coast.slice(0,beachParking.length),beachParking);
  for(const [i,[x,z,a,t,s]] of coast.entries()){
    assert(w.spawns.every(([u,v])=>Math.hypot(u-x,v-z)>6));
    assert(Math.abs(z-Math.round(z/125)*125)>18);
    assert(clear(w,x,z,fleet[t][5]/2));
    if(s){
      assert.equal(x,a===0?127.65:122.35);
      assert(rows.every(([u,v],j)=>j===i+744||Math.abs(u-x)>=4.6||Math.abs(v-z)>=15))
    }
  }
  for(const x of [122.35,127.65]){
    const queue=coast.filter(c=>c[0]===x&&c[4]);
    assert.equal(new Set(queue.map(c=>Math.floor(c[1]/125))).size,16)
  }
});

test('every new curb vehicle is accessible, driveable, networked and clear of the moving lane',()=>{
  for(const [x,z,a,t] of beachParking){
    const m=new Match(3401),p=m.add('Driver');
    const c=m.cars.find(q=>q.x===x&&q.z===z);
    assert(c&&c.t===t&&!c.auto&&canDriveHere(c));
    const [rx,,rz]=carSize(c);
    assert(Math.abs(125-x)-rx>4.9);
    for(const q of m.cars){
      if(c===q)continue;
      const [qx,,qz]=carSize(q);
      assert(Math.abs(q.x-x)>rx+qx||Math.abs(q.z-z)>rz+qz);
    }
    Object.assign(p,{x:x+Math.sign(x-125)*(rx+.55),z,y:0});
    assert(clear(m.w,p.x,p.z,.39));
    assert.deepEqual(interactable(p,m.w,m.cars,m.missing),['drive',c.id]);
    m.use(p);assert.equal(c.driver,p.id);
    const input=new Map([[p.id,{k:K.W,a,p:0}]]);
    for(let i=0;i<24;i++)m.step(input);
    assert(Math.hypot(c.x-x,c.z-z)>.26);
    assert.equal(c.hp,fleet[t][8]);
    assert(trafficSnapshot(m,p,true).cars.some(q=>q.id===c.id&&q.driver===p.id));
    m.use(p);assert.equal(p.car,-1);assert.equal(c.driver,0);
    assert(clear(m.w,p.x,p.z,.39));
  }
});
