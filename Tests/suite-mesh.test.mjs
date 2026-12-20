import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from '../Match/public/lib/GLTFLoader.js';

function tile(u,v){
  assert(u>=0&&u<1&&v>=0&&v<1);
  const x=u*2048,y=v*2048;
  const col=Math.floor(x/682),row=Math.floor(y/1024);
  // Include only the image rectangle and the separate strip for hands.
  const localX=x-col*682,localY=y-row*1024;
  assert(col<3&&localX>=7.99&&localX<=674.01);
  assert(localY>=7.99&&localY<=952.01||Math.abs(localY-996)<.01);
  return [col+3*row,localY>960];
}

test('guest UVs stay on their own portrait or hand patches after index reduction',async()=>{
  const body=readFileSync('Match/public/art/terrace-guests.glb');
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(body).buffer,'');
  assert.equal(scene.children.length,6);
  for(let look=0;look<6;look++){
    const g=scene.getObjectByName('guest'+look).geometry;
    const {position,uv,color}=g.attributes;
    assert.equal(uv.count,position.count);
    assert.equal(color.count,position.count);
    let hands=0;
    const island=[];
    for(let i=0;i<uv.count;i++){
      const [slot,hand]=tile(uv.getX(i),1-uv.getY(i));
      assert.equal(slot,look);
      island.push(hand);
      if(hand)hands++;
    }
    assert(hands>0&&hands<uv.count/2);
    const indices=g.index.array;
    for(let i=0;i<indices.length;i+=3){
      const [a,b,c]=indices.subarray(i,i+3);
      assert(island[a]===island[b]&&island[a]===island[c],look+' mixed face and hand UVs');
    }
  }
});

test('Unreal glazing uses a single guest section with the same six texture tiles',()=>{
  const b=readFileSync('Content/City/Venues.bin');
  const count=b.readInt32LE(12);
  let off=16+b.readInt32LE(8)*4,sections=0;
  const slots=new Set();
  for(let i=0;i<count;i++){
    const key=b.toString('ascii',off,off+24).split('\0')[0];
    const verts=b.readInt32LE(off+24),indices=b.readInt32LE(off+28);
    off+=32;
    if(key==='loungeGuests'){
      sections++;
      for(let k=off;k<off+24*verts;k+=24){
        slots.add(tile(b.readFloatLE(k+12),b.readFloatLE(k+16))[0]);
      }
    }
    off+=24*verts+4*indices;
  }
  assert.equal(sections,1);
  assert.deepEqual(slots,new Set([0,1,2,3,4,5]));
  assert.equal(off,b.length);
});
