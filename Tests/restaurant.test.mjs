import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {practice} from '../Tools/Practice-Unreal.mjs';
import {clothByte} from '../Match/public/guest-wardrobe.mjs';
import {city} from '../Match/public/city.mjs';
import {advanceCar,makeCar,sceneRay,clear} from '../Match/public/sim.mjs';
import {court} from '../Match/public/parking-court.mjs';
import {dining} from '../Match/public/dining.mjs';

test('Both diner bays can reach the avenue and reverse into the cross-drive',()=>{
  const w=city(false);
  for(const [x,z,a,t] of court.parked)for(const dir of [1,-1]){
    const cars=w.cars.map(makeCar),c=cars.find(c=>c.x===x&&c.z===z);
    assert(c&&!c.auto&&c.a===a&&c.t===t);
    c.driver=1;c.s=dir*7;
    for(let i=0;i<420&&c.z>8&&c.z<62;i++)assert(!advanceCar(c,w,cars));
    assert(dir===1?c.z<=8:c.z>=62);
  }
});

test('Diner sightline and walking route cross the new court in both worlds',()=>{
  const w=city(true);
  assert.deepEqual(w.solids,city(false).solids);
  const dist=sceneRay(w,[-56,1.55,52.55],[-1,0,0],30);
  assert(Math.abs(dist-23.301)<.002);
  for(let x=-56;x>-78;x-=.2)assert(clear(w,x,52.55,.44));
  for(const [x,z] of court.palms)assert(!clear(w,x,z,.22,1.2));
  for(const z of court.piers)assert(!clear(w,-78.64,z,.15));
  assert(!clear(w,-77,52.55,.125,3.56,.34));
});

test('Each booth top agrees with the collision surface and the seated rig height',()=>{
  const world=city(true),v=world.venues.find(p=>p.id==='rio');
  for(const mobile of [true,false]){
    let count=0;
    const place=dining(v,{box(){},poster(){},add(g,key,c,x,y,z,w=1,h=1){
      if(c!=='322f2c'&&c!=='ffe8c7')return;
      g.computeBoundingBox();
      const top=y+h*g.boundingBox.max.y;
      assert(Math.abs(top-.086-.77)<1e-5);
      assert(Math.abs(sceneRay(world,[x,1.2,z],[0,-1,0],1)-1.2+top)<1e-5);
      count++;
    }},mobile);
    v.parts.forEach(place);
    assert.equal(count,16);
  }
});

test('Guest height fits below the hand range and preserves cuff occlusion',()=>{
  for(let i=0;i<2048;i++){
    const y=i/1000,code=clothByte(y,.56);
    assert(Number.isInteger(code)&&code>=0&&code<=143);
    if(y>=.72&&y<=1.864)assert(Math.abs(.72+2.04*code/255-y)<=.004001);
  }
  for(let i=160;i<=255;i++)assert.equal(clothByte(1.41,i/255),i);
});

test('Unreal practice starts a private server and releases its port if launching fails',async()=>{
  let port;
  await assert.rejects(practice(async args=>{
    assert(args[0].endsWith('Breakline.uproject')&&args.includes('-game'));
    assert(args.some(arg=>/^-Room=[a-f0-9]{12}$/.test(arg)));
    const host=args.find(arg=>arg.startsWith('-MatchHost='));
    assert.match(host,/^-MatchHost=127\.0\.0\.1:[0-9]+$/);
    port=Number(host.split(':')[1]);
    assert(port>0);
    const res=await fetch('http://127.0.0.1:'+port+'/');
    assert.equal(res.status,200);
    await res.text();
    throw Error('test launch failure');
  }),/test launch failure/);
  const check=createServer();
  check.listen(port,'127.0.0.1');
  await once(check,'listening');
  check.close();
});
