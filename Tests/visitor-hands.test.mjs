import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {BufferAttribute,BufferGeometry} from '../Match/public/lib/three.js';
import {guestSource,guestLevels,guestLevel} from '../Match/public/promenade.mjs';
import {handTones} from '../Match/public/visitor-hands.mjs';

function load(file){
  const bytes=fs.readFileSync(file),end=20+bytes.readUInt32LE(12);
  const src=JSON.parse(bytes.toString('utf8',20,end));
  const prim=src.meshes[0].primitives[0];
  const attribute=id=>{
    const a=src.accessors[id],view=src.bufferViews[a.bufferView];
    const Type={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    const n={SCALAR:1,VEC2:2,VEC3:3}[a.type];
    assert(!view.byteStride&&!a.normalized);
    return new BufferAttribute(new Type(bytes.buffer,
      bytes.byteOffset+end+8+(view.byteOffset||0)+(a.byteOffset||0),a.count*n),n);
  };
  const geo=new BufferGeometry();
  geo.setIndex(attribute(prim.indices));
  for(const [name,key] of [['position','POSITION'],['uv','TEXCOORD_0'],['_cavity','_CAVITY'],['_fabric','_FABRIC']]){
    geo.setAttribute(name,attribute(prim.attributes[key]));
  }
  return {geo};
}

test('Phone crowd levels preserve close detail through the first transition and retain the original skinning',()=>{
  const sources=Array.from({length:6},(_,i)=>guestSource(load('Match/public/art/mobile/cast'+i+'.glb')));
  const file=fs.readFileSync('Match/public/art/mobile/sidewalk.bin');
  const levels=guestLevels(sources,file.buffer.slice(file.byteOffset,file.byteOffset+file.length),true);
  assert.equal(levels.length,4);
  for(let k=0;k<6;k++){
    const geo=sources[k].geo;
    const {position,uv,_fabric}=geo.attributes;
    const middle=new Set(levels[1][k].index.array);
    for(let i of geo.index.array){
      if(position.getY(i)>1.538||_fabric.getX(i)>.60)assert(middle.has(i),'Missing face or hand vertex '+k+' '+i);
    }
    let last=Infinity;
    let sourceArea=0;
    for(const [tier,level] of levels.entries()){
      const g=level[k],idx=g.index.array;
      assert(g.attributes.position===position&&g.attributes.uv===uv);
      assert(idx.length<last&&idx.length%3===0);
      last=idx.length;
      let hands=0,area=0,span=0;
      for(let i=0;i<idx.length;i+=3){
        const [a,b,c]=idx.subarray(i,i+3);
        const ab=uv.getX(b)-uv.getX(a),ac=uv.getX(c)-uv.getX(a);
        const vb=uv.getY(b)-uv.getY(a),vc=uv.getY(c)-uv.getY(a);
        area+=Math.abs(ab*vc-ac*vb)/2;
        span=Math.max(span,Math.hypot(ab,vb),Math.hypot(ac,vc),Math.hypot(ab-ac,vb-vc));
        const hand=_fabric.getX(idx[i])>.60;
        for(let j=i;j<i+3;j++){
          assert(idx[j]<position.count);
          assert.equal(_fabric.getX(idx[j])>.60,hand);
        }
        if(hand)hands++;
      }
      if(!tier)sourceArea=area;
      assert(span<[.1,.16,.24,.5][tier], 'Texture seam crossing on outfit '+k+' tier '+tier);
      if(tier===1||tier===2)assert(Math.abs(area/sourceArea-1)<(tier===1?.01:.04));
      assert(hands>8);
    }
    assert(last<=2350*3);
  }
});

test('Zoom restores full pedestrian detail and repeated crossings stay stable',()=>{
  for(const [d,level] of [[5,0],[8,1],[14,2],[32,3]]){
    assert.equal(guestLevel(d*d,1),level);
    assert.equal(guestLevel(d*d*4,2),level);
  }
  for(const [i,d] of [7.2,11.3,31].entries()){
    assert.equal(guestLevel((d*1.04)**2,1,i),i);
    assert.equal(guestLevel((d*1.04)**2,1,i+1),i+1);
    assert.equal(guestLevel((d*1.09)**2,1,i),i+1);
    assert.equal(guestLevel((d*.99)**2,1,i+1),i);
  }
});

test('Guest wrists tuck inside both sleeves and leave player buffers and finger positions intact',()=>{
  assert.equal(handTones.length,6);
  for(let look=0;look<6;look++){
    const source=load('Match/public/art/cast'+look+'.glb');
    const {position:p,_fabric:m,uv}=source.geo.attributes;
    const positions=p.array.slice(),mask=m.array.slice();
    const {geo}=guestSource(source),{position:q,_fabric:f}=geo.attributes;
    assert.equal(geo.index,source.geo.index);
    assert.equal(uv,geo.attributes.uv);
    assert.notEqual(p.array,q.array);assert.notEqual(f.array,m.array);
    assert.deepEqual(p.array,positions);assert.deepEqual(m.array,mask);
    const inset=[0,0],end=[1,1];
    for(let i=0;i<p.count;i++){
      const x=Math.abs(p.getX(i)),side=+(p.getX(i)>0);
      const skin=uv.getX(i)===.5&&uv.getY(i)===.5&&x>.6;
      assert.equal(f.getX(i)>.60,skin);
      if(!skin)assert.equal(f.getX(i),mask[i]);
      if(!skin||x>=.704){
        assert(p.getX(i)===q.getX(i)&&p.getY(i)===q.getY(i)&&p.getZ(i)===q.getZ(i));
      }else{
        assert(Math.abs(q.getX(i))<=x);
        end[side]=Math.min(end[side],Math.abs(q.getX(i)));
        inset[side]++;
      }
    }
    assert(end.every(v=>v>.61&&v<.625)&&inset.every(v=>v>15));
    assert(handTones[look].every(v=>Number.isInteger(v)&&v>=0&&v<=255));
  }
});

test('Full and reduced crowd triangles keep skin separate from outfit tint',()=>{
  const reduced=fs.readFileSync('Match/public/art/promenade.bin');
  let cursor=0;
  for(let look=0;look<6;look++){
    const {geo}=guestSource(load('Match/public/art/mobile/cast'+look+'.glb'));
    const skin=i=>geo.attributes._fabric.getX(i)>.60;
    const length=reduced.readUInt16LE(cursor);cursor+=2;
    const far=new Uint16Array(reduced.buffer,reduced.byteOffset+cursor,length);
    cursor+=2*length;
    for(const idx of [geo.index.array,far]){
      let hands=0;
      for(let i=0;i<idx.length;i+=3){
        const a=skin(idx[i]),b=skin(idx[i+1]),c=skin(idx[i+2]);
        assert(a===b&&a===c,'Mixed triangle '+look+' at '+i);
        if(a)hands++;
      }
      assert(hands>8);
    }
  }
  assert.equal(cursor,reduced.length);
});
