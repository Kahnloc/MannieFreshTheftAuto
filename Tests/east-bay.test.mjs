import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ARENA_HALF,city} from '../Match/public/city.mjs';
import {eastInlets,beachInlets,eastChannels,bayRadius} from '../Match/public/east-bay.mjs';
import {reaches,overWater} from '../Match/public/estuary.mjs';
import {eastShoreMeshes,beachFrontMeshes,eastTide,eastGrade} from '../Match/public/east-shore.mjs';

const w=city(true), road=w.boxes.filter(b=>b[7]===1);
const onDeck=(x,z)=>road.filter(([u,,v,width,,depth])=>
  Math.abs(x-u)<width/2&&Math.abs(z-v)<depth/2);
test('every eastern inlet reaches the ocean plane and every crossing stays on asphalt',()=>{
  assert.equal(eastInlets.length,19);
  assert.equal(beachInlets.length,4);
  assert.equal(eastChannels.length,23);
  const cut=4*bayRadius*bayRadius*eastChannels.length+reaches.reduce((a,b)=>a+4*b.w*b.d,0);
  assert.equal(road.reduce((n,r)=>n+r[3]*r[5],0),3000000-cut);
  assert(w.boxes.some(([x,,z,dx,,dz,,m])=>m===8&&x===0&&z===0&&dx>1500&&dz>2000));
  for(const p of eastChannels){
    const {x,z}=p;
    assert(x-bayRadius>ARENA_HALF);
    if(eastInlets.includes(p))assert(-z-bayRadius>ARENA_HALF);
    else assert(beachInlets.includes(p)&&Math.abs(z)===62.5);
    for(const dx of [-44,0,44])for(const dz of [-44,0,44]){
      assert.equal(onDeck(x+dx,z+dz).length,0);
    }
    for(const off of [-62.5,-59.85,-52.5,52.5,59.85,62.5]){
      if(x+off<750)assert.equal(onDeck(x+off,z).length,overWater(x+off,z)?0:1);
      assert.equal(onDeck(x,z+off).length,overWater(x,z+off)?0:1);
    }
    assert(!w.solids.some(s=>s.l<x+44&&s.r>x-44&&s.t<z+44&&s.f>z-44&&s.h>3));
  }
  for(const [u,v] of [...w.items,...w.pads,...w.refills,...w.cars,...w.spawns]){
    assert(!eastChannels.some(({x,z})=>Math.abs(x-u)<bayRadius&&Math.abs(z-v)<bayRadius),'Unsupported object at '+[u,v]);
  }
});
test('seven navigable openings join facing inlets without taking a playable lane or stranding scenery',()=>{
  assert.equal(reaches.length,7);
  assert.equal(reaches.reduce((a,b)=>a+4*b.w*b.d,0),15840);
  for(const b of reaches){
    assert(b.x-b.w>ARENA_HALF);
    for(const side of [-1,1]){
      const x=b.x+(b.east?0:side*62.5),z=b.z+(b.east?side*62.5:0);
      assert(eastChannels.some(p=>p.x===x&&p.z===z));
      const t=side*(b.r+.2);
      assert.equal(onDeck(b.x+(b.east?t:0),b.z+(b.east?0:t)).length,1);
    }
    for(let x=b.x-b.w+.5;x<b.x+b.w;x+=2)for(let z=b.z-b.d+.5;z<b.z+b.d;z+=2)
      assert.equal(onDeck(x,z).length,0);
    for(const s of w.solids)assert(!(s.l<b.x+b.w&&s.r>b.x-b.w&&s.t<b.z+b.d&&s.f>b.z-b.d));
    for(const [x,z,a,,cruise] of w.cars){
      if(!cruise)continue;
      if(Math.abs(Math.sin(a))>.8)assert(Math.abs(z-b.z)>b.d+1);
      else assert(Math.abs(x-b.x)>b.w+1)
    }
  }
  const points=[...w.palms,...w.cars,...w.items,...w.refills,...w.spawns,...w.pads,
    ...w.props.map(([,x,,z])=>[x,z])];
  for(const [x,z] of points)assert(!overWater(x,z),'On water '+[x,z]);
  assert.deepEqual(city().cars,w.cars);
});
test('rescue station, stairs and graded strand stay clear of traffic and match bounds',()=>{
  const [[key,sand],[tag,club]]=eastShoreMeshes();
  assert.equal(key,'shoal');assert.equal(tag,'strandClub');
  for(const g of [sand,club]){
    for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite));
    g.computeBoundingBox();
    assert(g.boundingBox.min.x>ARENA_HALF&&g.boundingBox.max.z< -ARENA_HALF);
    for(const i of g.index.array)assert(i<g.attributes.position.count);
  }
  assert(club.boundingBox.max.y>8);
  for(let z=-231;z<-143;z+=1.25){
    assert(eastGrade(143,z)>-.32);
    assert(eastGrade(172,z)<-.32);
    const x=-eastTide(0,z);
    assert(Math.abs(eastGrade(x,z)+.32)<1e-6);
  }
  assert((sand.index.count+club.index.count)/3<9000);
});
test('the extended promenade leaves both the perimeter and crossings clear',()=>{
  const [[,bank],[,station]]=beachFrontMeshes();
  assert((bank.index.count+station.index.count)/3<=26000);
  for(const g of [bank,station]){
    for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite));
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      assert(p.getX(i)>ARENA_HALF);
      assert(Math.abs(p.getZ(i)-Math.round(p.getZ(i)/125)*125)>=18);
    }
    for(const i of g.index.array)assert(i<p.count);
  }
  for(const mid of [-62.5,62.5])for(let dz=-44;dz<=44;dz+=.25){
    const z=mid+dz;
    assert(eastGrade(143,z)>-.32);
    assert(eastGrade(172,z)<-.32);
    assert(Math.abs(eastGrade(-eastTide(0,z),z)+.32)<1e-6)
  }
});
test('same east shoreline geometry reaches the cooked Windows venue file',()=>{
  const bin=fs.readFileSync('Content/City/Venues.bin');
  const sections=bin.readUInt32LE(12),source=[...eastShoreMeshes(),...beachFrontMeshes()];
  let at=16+4*bin.readUInt32LE(8),matches=0;
  for(let i=0;i<sections;i++){
    const key=bin.toString('ascii',at,at+24).split('\0')[0],n=bin.readUInt32LE(at+24),indices=bin.readUInt32LE(at+28);
    at+=32;
    const g=source.find(([name,a])=>name===key&&a.attributes.position.count===n)?.[1];
    if(g){
      matches++;
      const p=g.attributes.position;
      for(let j=0;j<n;j++){
        const cm=[-100*p.getZ(j),100*p.getX(j),100*p.getY(j)];
        cm.forEach((v,k)=>assert(Math.abs(bin.readFloatLE(at+j*24+k*4)-v)<.003));
      }
      assert.equal(g.index.count,indices);
      for(let j=0;j<indices;j++)assert.equal(bin.readUInt32LE(at+24*n+4*j),g.index.getX(j));
    }
    at+=24*n+4*indices;
  }
  assert.equal(at,bin.length);assert.equal(matches,4);
  const baked=JSON.parse(fs.readFileSync('Content/City/PortSol.json'));
  assert.deepEqual(baked.boxes.filter(b=>b[7]===1),road);
  assert.deepEqual(w.solids,city().solids);
});
