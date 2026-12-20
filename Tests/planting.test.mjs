import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {city} from '../Match/public/city.mjs';
import {borderPlants,plantingCells,plantingPlan,shadeBorder} from '../Match/public/border.mjs';
import {ShaderLib} from '../Match/public/lib/three.js';

test('Both renderers use the same planting, hosted on solid beds clear of the live entries',()=>{
  const world=city(true),layout=plantingPlan(world);
  const baked=JSON.parse(readFileSync('Content/City/PortSol.json'));
  assert.deepEqual(baked.planting,layout.map(([tag,...v])=>[tag,...v.map(n=>Math.round(n*10000)/10000)]));
  const clear=[...world.spawns,...world.items,...world.refills,...world.pads,...world.venues.flatMap(v=>v.doors.map(d=>[d.x,d.z]))];
  const active=layout.filter(([,x,,z])=>Math.max(Math.abs(x),Math.abs(z))<125);
  assert(active.length>300&&active.some(r=>r[0]==='palm')&&active.some(r=>r[0]==='oak'));
  const sites=new Map();
  for(const [x,z] of clear){
    const key=Math.floor(x/10)+Math.floor(z/10)*500;
    if(!sites.has(key))sites.set(key,[]);
    sites.get(key).push([x,z]);
  }
  for(const [tag,x,y,z,a,size] of layout){
    assert(['palm','oak','border'].includes(tag));
    assert(size>.6&&size<1.8&&Number.isFinite(a));
    assert([...world.near(x,z)].some(b=>x>b.l+.17&&x<b.r-.17&&z>b.t+.17&&z<b.f-.17&&
      !b.b&&Math.abs(b.h-y)<.11),'plant must root inside a raised bed');
    const cell=Math.floor(x/10)+Math.floor(z/10)*500;
    for(const u of [-1,0,1])for(const v of [-500,0,500])
      for(const [px,pz] of sites.get(cell+u+v)||[])assert((x-px)**2+(z-pz)**2>36);
  }
});

test('Perennial LOD retains coverage and the native binary carries the same vertices and indices',()=>{
  const bin=readFileSync('Content/City/Grove.bin');
  assert.equal(bin.toString('ascii',0,4),'PSG3');
  let offset=4;
  function slot(){
    const count=bin.readUInt32LE(offset),indices=bin.readUInt32LE(offset+4),start=offset+8;
    offset=start+36*count+indices*4;
    return {start,count,indices};
  }
  for(let i=0;i<4;i++)slot();
  for(const flowers of [false,true]){
    const lods=[false,true].map(low=>{
      const sources=borderPlants(null,null,low,flowers);
      let triangles=0;
      for(const {geometry:g,material} of sources){
        const {position:p,normal:n}=g.attributes;
        const {count,indices,start}=slot();
        assert.equal(p.count,count);assert.equal(g.index.count,indices);
        for(let i=0;i<p.count;i++){
          assert(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))>.999);
          const cm=[-p.getZ(i),p.getX(i),p.getY(i)].map(v=>v*100);
          for(let k=0;k<3;k++)assert(Math.abs(bin.readFloatLE(start+36*i+4*k)-cm[k])<.00001);
        }
        for(let i=0;i<indices;i++)assert.equal(bin.readUInt32LE(start+36*count+4*i),g.index.getX(i));
        g.computeBoundingBox();
        const floor=g.boundingBox.min.y;
        // Only the woody fork reaches the soil on the flowering shrub.
        if(flowers&&g===sources[1].geometry)assert(floor>.1&&floor<.22);
        else assert(floor<0);
        assert(g.boundingBox.max.y>(flowers?1.5:.58));
        const shader={...ShaderLib.lambert,uniforms:{}},phase={value:1};
        shadeBorder(material,phase);material.onBeforeCompile(shader);
        assert.equal(shader.uniforms.borderPhase,phase);
        assert(shader.fragmentShader.includes('vec3 pigment=')&&shader.vertexShader.includes('bedPoint='));
        triangles+=indices/3;
      }
      return triangles;
    });
    if(flowers)assert(lods[0]<2800&&lods[1]<lods[0]*.52);
    else assert(lods[0]<900&&lods[1]<lods[0]/4);
  }
  assert.equal(offset,bin.length);
});

test('Spatial filtering keeps all in-range beds and reflection prefixes across cell boundaries',()=>{
  const rows=plantingPlan(city(true)).filter(r=>r[0]==='border').map(([,x,,z])=>({x,z,local:Math.abs(x+44)<33&&Math.abs(z-23)<40}));
  rows.sort((a,b)=>Number(b.local)-Number(a.local));
  const query=plantingCells(rows);
  for(const [x,z] of [[0,0],[-42,42],[208.45,90.6],[-120,-10.2],[638,787]])for(const reach of [22,42,92,132,173]){
    const result=query({x,z},reach);
    const check=r=>Math.hypot(r.x-x,r.z-z)<reach;
    assert.deepEqual(new Set(result.filter(check)),new Set(rows.filter(check)));
    assert(result.length<rows.length/6);
    assert(result.every((v,i)=>!i||!v.local||result[i-1].local));
  }
});

