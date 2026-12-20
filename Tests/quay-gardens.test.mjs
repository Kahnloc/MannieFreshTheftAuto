import {test} from 'node:test';
import assert from 'node:assert/strict';
import {quayGardens} from '../Match/public/quay-gardens.mjs';
import {canalLots,shoreLine,watersideTrees} from '../Match/public/keys.mjs';
import {ARENA_HALF} from '../Match/public/city.mjs';

const parts=quayGardens(),[[key,g]]=parts;
const {position:p,normal,color,uv}=g.attributes,lots=canalLots();
const points=Array.from({length:p.count},(_,i)=>{
  const x=p.getX(i),z=p.getZ(i);
  const b=lots.find(lot=>Math.abs(x-lot.x)<44.5&&Math.abs(z-lot.z)<44.5);
  assert(b&&x>ARENA_HALF);
  return {x,z,b,u:b.c*(x-b.x)-b.s*(z-b.z),v:b.s*(x-b.x)+b.c*(z-b.z),walk:uv.getX(i)===0}
});

test('all 19 lots share one indexed landscape section in the two renderers',()=>{
  assert.equal(parts.length,1);assert.equal(key,'strandClub');
  assert.equal(new Set(points.map(pt=>pt.b)).size,19);
  assert(g.index.count/3<20000&&p.count<24000);
  for(const attr of [p,normal,color,uv])assert.equal(attr.count,p.count);
  assert(color.array.every(x=>x>=0&&x<=1));
  assert(uv.array.every(x=>x===0||x===-10));
  for(let i=0;i<p.count;i++){
    assert(p.getY(i)>.5199&&p.getY(i)<2.6);
    assert(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-5)
  }
  const [[,copy]]=quayGardens();
  for(const k of Object.keys(g.attributes))assert.deepEqual(copy.attributes[k].array,g.attributes[k].array);
  assert.deepEqual(copy.index.array,g.index.array)
});

test('turf, flowers and paths clear the buildings, lobby door, gangway and water',()=>{
  // Intersect every triangle edge with every bank segment it spans.
  // Along each straight segment the margin is linear between these points.
  const step=89/19;
  for(let i=0;i<g.index.count;i+=3){
    const row=[0,1,2].map(k=>points[g.index.getX(i+k)]);
    const [a,b,c]=row;
    assert((b.v-a.v)*(c.u-a.u)>(b.u-a.u)*(c.v-a.v));
    for(let j=0;j<3;j++){
      const first=row[j],last=row[(j+1)%3];
      assert(first.b===last.b&&first.walk===last.walk);
      const {b,u,v,walk}=first;
      const cell=Math.floor((v+44.5)/step),left=cell*step-44.5,t=(v-left)/step;
      // The curved walks join the first 7 cm of the existing towpath.
      assert(u<(1-t)*shoreLine(b,left)+t*shoreLine(b,left+step)-3+(walk?.08:0));
      assert(Math.abs(v)>=1.419&&v*last.v>0);
      assert(u> -4.65||Math.abs(v-b.offset*.375)>26.5);
      assert(u> -2.44||Math.abs(v)>5.2);
      const low=Math.min(v,last.v),high=Math.max(v,last.v);
      const next=step*Math.ceil((low+44.5)/step)-44.5;
      for(let w=next;w<high;w+=step){
        assert(u+(last.u-u)*(w-v)/(last.v-v)<shoreLine(b,w)-3+(walk?.2:0))
      }
    }
  }
});

test('trunk shading is anchored to each real tree and walk edges remain clear',()=>{
  const beds=new Set(),walks=[];
  const mark=(x,z)=>Math.fround(x)+','+Math.fround(z);
  for(const pt of points){
    if(pt.walk)walks.push(pt);
    else beds.add(mark(pt.x,pt.z))
  }
  assert(new Set(walks.map(pt=>pt.b)).size>=13);
  for(const [,x,,z] of watersideTrees()){
    assert(beds.has(mark(x,z)));
    for(const a of walks)assert((a.x-x)**2+(a.z-z)**2>.65**2)
  }
});
