import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../Match/public/lib/three.js';
import {city} from '../Match/public/city.mjs';
import {sites,highrise} from '../Match/public/highrises.mjs';
import {OFFICE,VENT} from '../Match/public/facades.mjs';

function inspect(name,mobile){
  const file=(mobile?'mobile/':'')+name+'.glb';
  const bytes=readFileSync(new URL('../Match/public/art/'+file,import.meta.url));
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  const g=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  const material=g.materials[0],pbr=material.pbrMetallicRoughness;
  for(const ref of [pbr.baseColorTexture,pbr.metallicRoughnessTexture,material.normalTexture]){
    const i=g.textures[ref.index].extensions.EXT_texture_webp.source;
    assert.equal(g.images[i].mimeType,'image/webp');
    assert(g.bufferViews[g.images[i].bufferView].byteLength>0);
  }
  const model=new T.Group(),mat=new T.MeshStandardMaterial({map:new T.Texture()});
  let faces=0;
  for(const node of g.nodes){
    const [{indices,attributes}]=g.meshes[node.mesh].primitives;
    const pos=g.accessors[attributes.POSITION];
    assert.equal(pos.count,g.accessors[attributes.NORMAL].count);
    assert.equal(pos.count,g.accessors[attributes.TEXCOORD_0].count);
    assert.equal(pos.min[1],0);
    faces+=g.accessors[indices].count/3;
    const geometry=new T.BufferGeometry();
    geometry.boundingBox=new T.Box3(new T.Vector3(...pos.min),new T.Vector3(...pos.max));
    const part=new T.Mesh(geometry,mat);
    part.name=node.name;
    model.add(part);
  }
  return {model,faces,bytes:bytes.length}
}

test('gallery miniatures keep their PBR maps and fit the mobile and desktop art budgets',()=>{
  let full=0,small=0;
  for(const k of ['block','works','district']){
    const desktop=inspect(k,false),mobile=inspect(k,true);
    for(const {model} of [desktop,mobile]){
      assert.deepEqual(model.children.map(o=>o.name),[k+'-exhibit']);
      const bounds=model.children[0].geometry.boundingBox;
      const centre=bounds.getCenter(new T.Vector3());
      assert(Math.abs(centre.x)+Math.abs(centre.z)<.001);
      assert(bounds.max.y>.9);
    }
    assert(mobile.faces<desktop.faces*.6);
    assert(mobile.bytes<desktop.bytes*.65);
    full+=desktop.bytes;small+=mobile.bytes;
  }
  assert(full<10*1024**2&&small<4*1024**2);
});

test('eleven completed buildings have distinct host lots, aligned storeys and a finished roof',()=>{
  const w=city(true),lots=new Set();
  assert.equal(sites.length,11);
  for(const site of sites){
    const {x,z,name}=site;
    const i=w.boxes.findIndex(b=>b[7]===5&&b[0]===x&&b[2]===z);
    assert(i>=0,name);
    assert(!lots.has(i),name+' shares a site');lots.add(i);
    const host=w.boxes[i+1],base=host[1]+host[4]*.5+2.37;
    const parts=[];
    highrise(site,base,(...p)=>parts.push(p));
    const wings=parts.filter(p=>p[7]===OFFICE);
    assert(wings.length>0,name);
    const onGrid=m=>Math.abs(m/3.4-Math.round(m/3.4))<.0001;
    for(const [u,y,v,width,height,depth] of wings){
      assert(onGrid(y-height/2-base)&&onGrid(height),name+' floor alignment');
      assert(Math.abs(u)+width/2<host[3]*.45&&Math.abs(v)+depth/2<host[5]*.45,name+' overhang');
      assert(height>=6.8);
    }
    const floor=Math.min(...wings.map(p=>p[1]-p[4]/2));
    const roof=Math.max(...wings.map(p=>p[1]+p[4]/2));
    assert(Math.abs(floor-base)<.001,name+' footing');
    assert(roof-base>=17&&roof-base<=68,name+' height');
    assert(parts.some(p=>p[7]===VENT&&p[1]>roof),name+' roof plant');
    assert(parts.length<220,name+' geometry budget');
  }
});
