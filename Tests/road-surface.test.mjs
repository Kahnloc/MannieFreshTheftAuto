import {test} from 'node:test';
import {inflateSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {city} from '../Match/public/city.mjs';
import {reaches,overWater} from '../Match/public/estuary.mjs';
import {roadFilter,roadAxes,roadHeader,roadFinish,streetSurface,pavement} from '../Match/public/pavement.mjs';
import {bayDaylight,coast} from '../Match/public/coast.mjs';
import * as T from '../Match/public/lib/three.js';

test('the ground paint replaced in Unreal is confined to the original road strips',()=>{
  const boxes=city(true).boxes;
  const strips=boxes.filter(b=>b[7]===7&&Math.abs(b[1]-.023)<1e-5&&Math.abs(b[4]-.025)<1e-5);
  assert.equal(strips.length,19200-50*reaches.length);
  let dash=0,cross=0;
  const cycle=(p,n)=>p-n*Math.floor(p/n);
  for(const b of strips){
    const [x,,z,w,,d]=b;
    assert(!overWater(x,z));
    const a=Math.max(w,d),side=Math.min(w,d);
    assert([[4,.12],[98,.115],[99,.17],[3.1,.65]].some(([u,v])=>a===u&&side===v));
    const along=cycle(w>d?x:z,125);
    if(a===4){
      assert.ok(along>=17&&along<=107);
      assert.equal(cycle(along-12,10),5);
      dash++;
    }else if(a===3.1){
      assert.ok(Math.abs(Math.min(along,125-along)-11.8)<.0001);
      cross++;
    }
  }
  assert.equal(dash,7680-20*reaches.length);
  assert.equal(cross,9984-26*reaches.length);
});

test('both games source the same world-space paint, damage, roughness and clear bay sky',()=>{
  const python=readFileSync(new URL('../Tools/UnrealMaterials.py',import.meta.url),'utf8');
  for(const name of ['roadAxes','roadFilter','streetSurface','roadFinish'])assert(python.includes('road_source("'+name+'")'));
  assert(!/\bmod\(/.test(roadFilter+roadAxes+streetSurface));
  assert.ok(roadHeader.includes(roadFilter)&&pavement[1].includes(roadAxes)&&pavement[1].includes(streetSurface));
  assert.ok(streetSurface.includes('cycleM(alongBlock-12.,10.)-5.'));
  assert.ok(roadFinish.includes('puddle'));
  assert.ok(python.includes('cafe_fragment("bayDaylight","coast.mjs")'));
  const scene=new T.Scene(),tex=new T.Texture();
  coast(scene,tex,tex);
  assert(scene.children.some(x=>x.material.fragmentShader?.includes(bayDaylight)));
  const png=readFileSync(new URL('../Content/ArtSources/RoadWear.png',import.meta.url));
  assert.equal(png.toString('ascii',1,4),'PNG');
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1536,1536]);
});

test('decoded native mask contains sparse wear on all three channels',()=>{
  const png=readFileSync(new URL('../Content/ArtSources/RoadWear.png',import.meta.url));
  assert.equal(png[24],8);
  assert.equal(png[25],2,'Expect independent RGB masks without transparency');
  const chunks=[];
  for(let i=8;i<png.length;){
    const n=png.readUInt32BE(i);
    if(png.toString('ascii',i+4,i+8)==='IDAT')chunks.push(png.subarray(i+8,i+8+n));
    i+=12+n;
  }
  const bytes=inflateSync(Buffer.concat(chunks));
  const counts=[0,0,0],stride=1536*3+1;
  assert.equal(bytes.length,stride*1536);
  for(let row=0;row<1536;row++){
    const i=row*stride;
    assert.equal(bytes[i],0,'Mask bake uses unfiltered rows');
    for(let j=0;j<stride-1;j++)if(bytes[i+1+j]>32)counts[j%3]++;
  }
  assert(counts.every(n=>n>500&&n<.2*1536*1536),'Absent or saturated cracks, repairs or spills');
});
