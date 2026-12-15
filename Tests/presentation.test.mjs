import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Match} from '../Match/game.mjs';
import * as T from '../Match/public/lib/three.js';
import {city,fleet} from '../Match/public/city.mjs';
import {eye,look,gear,makeCar} from '../Match/public/sim.mjs';
import {aimPoint} from '../Match/public/scene.mjs';
import {propSizes} from '../Match/public/objects.mjs';

test('each equipment slot ships a credited, textured single-draw mesh in both browser sizes',()=>{
  const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url));
  const sources=JSON.parse(read('Tools/port-collection.json')),credits=read('CREDITS.md').toString();
  assert.deepEqual(sources.map(s=>s.label),gear.map(g=>g[0]));
  assert.equal(new Set(sources.map(s=>s.file)).size,gear.length);
  for(const [slot,source] of sources.entries()){
    assert(credits.includes(source.url)&&credits.includes(source.artist));
    let desktop;
    for(const size of ['','mobile/']){
      const file=read('Match/public/art/'+size+'kit'+slot+'.glb');
      const end=20+file.readUInt32LE(12),g=JSON.parse(file.toString('utf8',20,end));
      assert.equal(file.length,file.readUInt32LE(8));
      assert.equal(g.nodes[0].name,source.label);
      assert.equal(g.meshes.length,1);assert.equal(g.meshes[0].primitives.length,1);
      const [prim]=g.meshes[0].primitives,m=g.materials[prim.material],a=prim.attributes;
      assert.deepEqual([m.pbrMetallicRoughness.baseColorTexture.index,m.normalTexture.index,
        m.occlusionTexture.index,m.pbrMetallicRoughness.metallicRoughnessTexture.index],[0,1,2,2]);
      assert.equal(g.images.length,3);
      for(const image of g.images){
        const view=g.bufferViews[image.bufferView];
        assert.equal(file.readUInt16BE(end+8+view.byteOffset),0xffd8);
        assert(view.byteLength>512&&end+8+view.byteOffset+view.byteLength<=file.length)
      }
      const p=g.accessors[a.POSITION],idx=g.accessors[prim.indices];
      assert.equal(g.accessors[a.NORMAL].count,p.count);
      assert.equal(g.accessors[a.TEXCOORD_0].count,p.count);
      assert(p.max[2]-p.min[2]>.96);
      const start=end+8+g.bufferViews[idx.bufferView].byteOffset;
      for(let j=0;j<idx.count;j++)assert((idx.componentType===5123?file.readUInt16LE(start+2*j):file.readUInt32LE(start+4*j))<p.count);
      if(!size)desktop={bytes:file.length,indices:idx.count};
      else assert(file.length<desktop.bytes&&idx.count<=desktop.indices)
    }
  }
});

test('shoulder reticle projects the same central ray as server hits for targets, cover and traffic',()=>{
  const game=new Match(8991),p=game.add('Sol'),target=game.add('West');
  Object.assign(p,{x:0,z:8,a:0,p:0,y:0,ads:1});
  Object.assign(target,{x:0,z:4,y:0,shield:0});
  const dir=look(0,0),origin=[0,eye(p),8],people=[p,target];game.cars=[];
  function checkRay(surface){
    const hit=game.ray(origin,dir,gear[p.gun][8],p.id);
    const mark=aimPoint(game.w,p,people,game.cars,new T.Vector3(...dir));
    assert.equal(hit.surface,surface);assert(Math.abs(8-hit.t-mark.z)<1e-6);
    assert.equal(mark.x,0);assert.equal(mark.y,eye(p))
  }
  checkRay('player');
  game.w.covers.push({l:-1,r:1,b:0,h:2,t:5,f:5.2});
  checkRay('world');
  game.w.covers=[];target.z=-12;
  game.cars.push(makeCar([0,0,Math.PI/4,1],0));
  checkRay('vehicle');
  game.cars[0].down=63;target.duck=true;checkRay('miss')
});
test('server, renderer and Unreal share city blockers including shade trees and shelters',()=>{
  const w=city(true),g=city(false);
  const baked=JSON.parse(fs.readFileSync(new URL('../Content/City/PortSol.json',import.meta.url)));
  assert.deepEqual(g.solids,w.solids);
  assert.equal(w.solids.length,baked.solids.length);
  for(const [key,x,,z] of w.props)if(['shelter','oak','bin','hydrant'].includes(key)){
    assert([...g.near(x,z,1)].some(b=>b.l<=x&&b.r>=x&&b.t<=z&&b.f>=z&&b.h>.6),key+' lacks cover')
  }
});
test('each current vehicle, prop, character and held model is embedded in the release assets',()=>{
  for(const key of [...fleet.map((_,i)=>'v'+i),...gear.map((_,i)=>'kit'+i),...Object.keys(propSizes),'male','female','vector','sling','visor',...fleet.flatMap((_,i)=>i===3?[]:['motor'+i])]){
    const data=fs.readFileSync(new URL('../Match/public/art/'+key+'.glb',import.meta.url));
    assert.equal(data.readUInt32LE(0),0x46546c67);
    assert.equal(data.readUInt32LE(8),data.length);
    const src=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));
    assert(src.meshes.length>0);assert(src.buffers.every(b=>!b.uri));
    if(key.startsWith('motor')||key==='sling'||key==='visor'){
      assert((src.images||[]).every(i=>typeof i.bufferView==='number'));
      assert(!src.extensionsRequired?.some(name=>['KHR_texture_basisu','EXT_meshopt_compression'].includes(name)))
    }else if(/^v[0-8]$/.test(key)){
      assert.equal(src.meshes.length,1);assert.equal(src.images.length,1);
      assert.equal(src.materials[0].name,'MAT_Traffic');
      assert(Number.isInteger(src.images[0].bufferView));
    }else if(/^v(9|1[012])$/.test(key)){
      assert(src.meshes[0].primitives.every(p=>p.attributes.COLOR_0!==undefined));
    }else if(key!=='vector'){
      assert.equal(src.images.length,3);assert(src.images.every(i=>typeof i.bufferView==='number'))
    }
  }
});
