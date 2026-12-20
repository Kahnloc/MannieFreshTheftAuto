import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {outerBank} from '../Match/public/outer-bank.mjs';
import {reaches} from '../Match/public/estuary.mjs';
test('the water surface covers all retired links before the old road-depth discard',()=>{
  const source=readFileSync('Match/public/environment.mjs','utf8');
  const mask=source.indexOf('${tideGaps}'),clip=source.indexOf('if(off<-.6)discard;');
  assert(mask>0&&mask<clip&&source.slice(mask,clip).includes('off=max(off,access);'));
  for(const {x,z,east,r} of reaches){
    const axis=east?x:z;
    for(let i=-r+.25;i<r;i+=.5)for(let j=-18;j<=18;j+=.5){
      const X=x+(east?i:j),Z=z+(east?j:i);
      const h=X<375?32:X<500?30:X<625?33:31;
      const width=Z>0?33:Z< -125?32:29;
      const span=east?h:width;
      const distance=Math.min(31-Math.abs(j),span-Math.abs(axis+i-axis));
      assert(distance>0);
    }
  }
});
test('the offshore skyline is a single bounded batch beyond traffic and present in the Unreal bake',()=>{
  const [[key,g]]=outerBank(),p=g.attributes.position;
  assert(g.index.count<6500*3&&p.count<13000);
  assert.equal(key,'strandClub');
  assert(p.getX(0)>850);g.computeBoundingBox();
  assert(g.boundingBox.min.x>750&&g.boundingBox.min.y< -1&&g.boundingBox.max.y>110);
  assert(g.attributes.uv.array.some(x=>x===-22));
  const data=readFileSync('Content/City/Venues.bin');
  let i=16+data.readUInt32LE(8)*4,found=0;
  for(let n=0;n<data.readUInt32LE(12);n++){
    const count=data.readUInt32LE(i+24),len=data.readUInt32LE(i+28);
    if(data.toString('ascii',i,i+24).split('\0')[0]===key&&count===p.count){
      found++;assert.equal(len,g.index.count);
      for(let j=0;j<count;j++){
        for(const [k,q] of [-p.getZ(j)*100,p.getX(j)*100,p.getY(j)*100,g.attributes.uv.getX(j)].entries())
          assert(Math.abs(data.readFloatLE(i+32+j*24+4*k)-q)<.01)
      }
      for(let j=0;j<len;j++)assert.equal(data.readUInt32LE(i+32+count*24+j*4),g.index.getX(j));
    }
    i+=32+24*count+len*4;
  }
  assert.equal(found,1)
});
