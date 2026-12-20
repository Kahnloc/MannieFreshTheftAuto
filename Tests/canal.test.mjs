import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../Match/public/lib/three.js';
import {city,ARENA_HALF} from '../Match/public/city.mjs';
import {architecture} from '../Match/public/architecture.mjs';
import {canalLots,canalShore,shoreLine,residences,watersideTrees} from '../Match/public/keys.mjs';
import {eastChannels,bayRadius} from '../Match/public/east-bay.mjs';

test('canal foundations have land behind the entire coping and stay inside the crossing',()=>{
  const lots=canalLots();
  assert.equal(lots.length,19);
  assert.equal(new Set(lots.map(b=>b.x+','+b.z)).size,lots.length);
  for(const b of lots){
    assert(b.x-bayRadius>ARENA_HALF);
    for(let v=-44.5;v<44.5;v+=.25){
      const u=shoreLine(b,v);
      assert(u<25&&u> -39);
      if(Math.abs(v-b.offset/2)<25)assert(u>-2.1);
    }
    for(const coarse of [true,false])residences(b,(x,y,z,w,h,d,col,style,a)=>{
      assert([x,y,z,w,h,d,col,style,a].every(Number.isFinite));
      assert(Math.abs(b.c*x-b.s*z)+w/2<45);
      assert(Math.abs(b.s*x+b.c*z)+d/2<44.5);
    },coarse);
  }
});
test('both species stand on dry terraces behind the towpath and outside the match',()=>{
  const rows=watersideTrees(),lots=canalLots();
  assert.equal(new Set(rows.map(r=>r[0])).size,2);
  assert(rows.length>220&&rows.length<360);
  for(const [tag,x,y,z,a,s] of rows){
    const b=lots.find(t=>Math.abs(t.x-x)<44.5&&Math.abs(t.z-z)<44.5);
    assert(b&&x>ARENA_HALF&&y<.52&&y>0&&Number.isFinite(a)&&s>0);
    const u=b.c*(x-b.x)-b.s*(z-b.z),v=b.c*(z-b.z)+b.s*(x-b.x);
    assert(u<shoreLine(b,v)-3);
    assert(u> -4.8||Math.abs(v-b.offset/2)>25.6);
    assert(['oak','palm'].includes(tag));
  }
});
test('the waterfront mesh clears all roads and uses the same geometry in the Unreal client',()=>{
  const [[key,g]]=canalShore(),p=g.attributes.position;
  assert.equal(key,'strandClub');
  assert(g.index.count<16000*3&&p.count<24000);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i);
    assert(eastChannels.some(b=>Math.abs(x-b.x)<=bayRadius&&Math.abs(z-b.z)<=bayRadius),'outside inlet '+[x,z]);
    assert(g.attributes.normal.getY(i)>-1.001);
  }
  const buf=fs.readFileSync('Content/City/Venues.bin');
  let start=16+buf.readInt32LE(8)*4,seen=0;
  for(let j=0;j<buf.readInt32LE(12);j++){
    const name=buf.subarray(start,start+24).toString().split('\0')[0];
    const count=buf.readUInt32LE(start+24),indices=buf.readUInt32LE(start+28);start+=32;
    if(name===key&&count===p.count){
      seen++;
      assert.equal(indices,g.index.count);
      for(let i=0;i<count;i++)[-p.getZ(i),p.getX(i),p.getY(i)].forEach((v,k)=>
        assert(Math.abs(buf.readFloatLE(start+i*24+4*k)-v*100)<.005));
      for(let i=0;i<indices;i++)assert.equal(buf.readUInt32LE(start+count*24+i*4),g.index.getX(i));
    }
    start+=24*count+indices*4
  }
  assert.equal(seen,1);
});
test('the added towers fit the facade budget across the playable coast and the high hotel view',()=>{
  const scene=new T.Scene(),update=architecture(scene,city(true),{});
  for(const [x,z] of [[-139,-2],[131,-165],[225,-152],[122,52],[124,-73],[132,-135]]){
    update({x,z},'ultra');
    const faces=scene.children.reduce((n,o)=>n+o.count*o.geometry.index.count/3,0);
    assert.equal(scene.children.length,4);
    assert(faces<120000,faces+' at '+[x,z])
  }
});
