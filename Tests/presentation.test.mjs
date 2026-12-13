import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Match} from '../Match/game.mjs';
import * as T from '../Match/public/lib/three.js';
import {city,fleet} from '../Match/public/city.mjs';
import {eye,look,gear,makeCar} from '../Match/public/sim.mjs';
import {aimPoint} from '../Match/public/scene.mjs';
import {propSizes} from '../Match/public/objects.mjs';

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
    }else if(/^v(9|1[012])$/.test(key)){
      assert(src.meshes[0].primitives.every(p=>p.attributes.COLOR_0!==undefined));
    }else if(!key.startsWith('kit')&&key!=='vector'){
      assert.equal(src.images.length,3);assert(src.images.every(i=>typeof i.bufferView==='number'))
    }
  }
});

