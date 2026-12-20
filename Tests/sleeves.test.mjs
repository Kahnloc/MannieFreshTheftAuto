import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../Match/public/lib/three.js';
import {castNames,gear} from '../Match/public/sim.mjs';
import {newBody,poseHands} from '../Match/public/actors.mjs';
import {garment} from '../Tools/bake-sleeves.mjs';
import {gameArgs} from '../Tools/Native.mjs';

test('first-person texture islands retain separate UVs with continuous lighting across matching skin bindings',async()=>{
  for(let i=0;i<castNames.length;i++){
    const {attributes:a}=await garment(i),first=new Map();
    let splits=0;
    for(let j=0;j<a.position.count;j++){
      const point=new T.Vector3().fromBufferAttribute(a.position,j);
      const key=[...point.toArray(),a._fabric.getX(j),...a.skinIndex.array.subarray(j*4,j*4+4),
        ...a.skinWeight.array.subarray(j*4,j*4+4)].join(',');
      const prior=first.get(key);
      if(prior===undefined){first.set(key,j);continue}
      const normal=new T.Vector3().fromBufferAttribute(a.normal,j);
      assert(Number.isFinite(normal.length())&&normal.length()>.99,castNames[i]+' has an invalid normal at '+j);
      assert(normal.equals(new T.Vector3().fromBufferAttribute(a.normal,prior)));
      if(a.uv.getX(j)!==a.uv.getX(prior)||a.uv.getY(j)!==a.uv.getY(prior))splits++;
    }
    assert(splits>0,castNames[i]+' has lost its UV cuts')
  }
});

test('Windows can request each existing outfit and leaves unrecognized choices automatic',()=>{
  const link='http://127.0.0.1:7890/#abcdef123456';
  const options=look=>gameArgs(link,'Test','3',look);
  for(let i=0;i<castNames.length;i++)assert.equal(options(String(i)).at(-1),'-LookId='+i);
  for(const s of ['','6','-1','1 -Switch'])assert.deepEqual(options(s),options())
});

test('native bind positions, surface attributes and all sampled joints follow the six camera rigs',async()=>{
  const bytes=fs.readFileSync(new URL('../Content/City/Sleeves.bin',import.meta.url));
  let pos=0;
  const int=()=>{pos+=4;return bytes.readInt32LE(pos-4)};
  assert.deepEqual(Array.from({length:5},int),[0x31564c53,castNames.length,gear.length+1,5,14]);
  const rigs=[];
  for(let i=0;i<castNames.length;i++){
    const armGeo=await garment(i),a=armGeo.attributes,count=int(),indices=int();
    assert.equal(count,a.position.count);assert.equal(indices,armGeo.index.count);
    const data=new Float32Array(bytes.buffer,bytes.byteOffset+pos,count*15);
    pos+=data.byteLength;
    const keys=['position','uv','_fabric','_cavity','skinIndex','skinWeight'];
    let j=0;
    for(let n=0;n<count;n++)for(const key of keys){
      const {array,itemSize}=a[key];
      for(let q=0;q<itemSize;q++)assert.equal(data[j++],array[n*itemSize+q])
    }
    for(const idx of armGeo.index.array)assert.equal(int(),idx);
    const body=newBody({armGeo,material:new T.MeshStandardMaterial()},true);
    rigs.push({body,data,count});
  }
  const palette=new Float32Array(bytes.buffer,bytes.byteOffset+pos,(bytes.length-pos)/4);
  assert.equal(palette.length,(gear.length+1)*5*2*14*12);
  const p=new T.Vector3(),ref=new T.Vector3();
  for(let slot=0;slot<=gear.length;slot++)for(let stage=0;stage<5;stage++)for(let focus=0;focus<=1;focus++){
    const offset=((slot*5+stage)*2+focus)*14*12;
    for(const {body,data,count} of rigs){
      poseHands(body,stage/4,slot===gear.length,slot,focus);
      body.updateMatrixWorld(true);body.skeleton.update();
      for(let n=0;n<count;n+=83){
        const i=15*n;
        body.getVertexPosition(n,ref);
        const expected=[ref.z*100,-ref.x*100,ref.y*100];
        p.set(0,0,0);
        for(let b=0;b<4;b++)for(let d=0;d<3;d++){
          const a=offset+data[i+7+b]*12+d*4;
          const v=palette[a]*data[i]+palette[a+1]*data[i+1]+palette[a+2]*data[i+2]+palette[a+3];
          p.setComponent(d,p.getComponent(d)+v*data[i+11+b]);
        }
        assert(p.toArray().every((v,j)=>Math.abs(v-expected[j])<.001))
      }
    }
  }
});
