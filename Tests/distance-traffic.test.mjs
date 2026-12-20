import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Match} from '../Match/game.mjs';
import {trafficSnapshot,browserSnapshot} from '../Match/server.mjs';
import {fleet,city} from '../Match/public/city.mjs';
import * as T from '../Match/public/lib/three.js';
import models from '../Match/public/distant-cars.mjs';
import {distanceGeometry,distantTraffic} from '../Match/public/traffic-distance.mjs';
import {receiveTraffic,MotionBuffer} from '../Match/public/net-motion.mjs';

test('distance traffic preserves all thirteen silhouettes and shares native data',()=>{
  const read=name=>JSON.parse(readFileSync(new URL('../Content/City/'+name+'.json',import.meta.url)));
  assert.deepEqual(read('DistanceCars'),models);
  assert.equal(models.length,fleet.length);
  for(const [t,[pts,indices,rgb]] of models.entries()){
    const original=read('v'+t),source=original.flatMap(x=>x[1]);
    assert(indices.length%3===0&&indices.every(i=>i>=0&&i<pts.length/3));
    assert(indices.length<original.reduce((s,r)=>s+r[2].length,0)*.3);
    assert.equal(pts.length,rgb.length*3);
    const g=distanceGeometry(t);
    g.computeBoundingBox();
    const {min,max}=g.boundingBox;
    const ueBounds=[[ -max.z,-min.z ],[min.x,max.x],[min.y,max.y]];
    for(let a=0;a<3;a++){
      const coord=source.filter((_,i)=>i%3===a);
      assert(Math.abs(Math.min(...coord)*.01-ueBounds[a][0])<.002);
      assert(Math.abs(Math.max(...coord)*.01-ueBounds[a][1])<.002);
    }
    assert(g.attributes.normal.array.every(Number.isFinite));
    assert(new Set(rgb).size>=3);
  }
});

test('the distant batches have room for the full fleet and release invisible slots',()=>{
  const {cars}=city(),scene=new T.Scene(),b=distantTraffic(scene,cars);
  b.begin();
  for(const [x,z,a,t] of cars)b.add({x,z,a,t});
  b.commit();
  assert.equal(scene.children.length,13);
  assert.equal(scene.children.reduce((n,k)=>n+k.count,0),cars.length);
  for(const o of scene.children)assert(o.count<=o.instanceMatrix.count);
  b.begin();b.commit();assert(scene.children.every(x=>!x.visible&&x.count===0))
});

test('through traffic reaches distant intersections with intact interpolation history',()=>{
  const game=new Match(635),viewer=game.add('Sol');
  Object.assign(viewer,{x:0,z:0});
  const frame=game.snapshot(true,viewer),decode=x=>JSON.parse(JSON.stringify(x));
  const live=decode(frame.cars),original=live.slice();
  const near=game.cars.find(c=>c.auto&&Math.hypot(c.x,c.z)<55);
  const far=game.cars.find(c=>c.auto&&Math.hypot(c.x,c.z)>320&&Math.hypot(c.x,c.z)<500&&c.id%100!==1);
  const before=live[far.id],net=new MotionBuffer();
  net.record(frame,live,0);
  far.z+=.75;far.s=15;far.braking=.36;
  game.tick=3;game.changed=new Set([near.id,far.id]);
  for(const smooth of [true,false]){
    const data=decode(trafficSnapshot(game,viewer,false,smooth));
    assert(data.cars.some(c=>c.id===near.id));
    assert(!data.cars.some(c=>c.id===far.id));
    const copy=original.slice();
    receiveTraffic(copy,data);
    assert(Math.abs(copy[far.id].z-far.z)<=.00501);
    assert.equal(copy[far.id].braking,.36);
    assert.equal(copy[far.id].s,15);
    assert.notEqual(copy[far.id],before);
  }
  const next=decode(trafficSnapshot(game,viewer));
  receiveTraffic(live,next);
  net.record(next,live,50);
  net.clock=1.5;
  const display=net.draw({vehicles:live,people:[viewer],me:viewer},0);
  assert(display.vehicles[far.id].z>before.z&&display.vehicles[far.id].z<live[far.id].z);
  assert.equal(original[far.id],before);
  far.hp-=10;
  assert(trafficSnapshot(game,viewer).cars.some(c=>c.id===far.id));
  far.auto=0;far.driver=viewer.id;
  assert(trafficSnapshot(game,viewer).cars.some(c=>c.id===far.id));
  assert.equal(trafficSnapshot(game,viewer,true).cars.length,game.cars.length);
  assert.equal(browserSnapshot(game,viewer).flow,undefined);
});

test('compact records stay disjoint from full refreshes and reduce traffic bandwidth',()=>{
  const game=new Match(44931),p=game.add('Sol'),vehicles=structuredClone(game.cars);
  let total=0,plain=0;
  for(let i=0;i<300;i++){
    game.step(new Map());
    if(game.tick%3)continue;
    const snap=trafficSnapshot(game,p);
    const seen=new Set(snap.cars.map(c=>c.id));
    const flat=snap.flow;
    assert.equal(flat.length%7,0);
    for(let j=0;j<flat.length;j+=7){
      assert(!seen.has(flat[j]));seen.add(flat[j]);
    }
    for(const c of game.cars)if(c.auto&&Math.hypot(c.x-p.x,c.z-p.z)<550)assert(seen.has(c.id));
    receiveTraffic(vehicles,snap);
    const size=s=>JSON.stringify(s,(_,v)=>typeof v==='number'?Math.round(v*1e5)/1e5:v).length;
    total+=size(snap);plain+=size(browserSnapshot(game,p));
    game.flush()
  }
  console.log('Mean bytes at 20 Hz',total/100,'legacy',plain/100);
  assert(total<plain);
});
