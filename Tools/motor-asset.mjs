// Small, offline-only GLB writer for indexed vehicle geometry in linear colour.
import fs from 'node:fs';
import * as T from '../Match/public/lib/three.js';
import {GLTFLoader} from '../Match/public/lib/GLTFLoader.js';
import {mergeGeometries} from '../Match/public/lib/BufferGeometryUtils.js';
export const vector=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export async function readModel(path){
  globalThis.self=globalThis;
  globalThis.createImageBitmap=async()=>({width:1,height:1});
  const b=fs.readFileSync(path);
  return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'')).scene;
}
export function geom(g){
  if(!g.attributes.normal)g.computeVertexNormals();
  for(const a of Object.keys(g.attributes))if(!['position','normal','color','uv'].includes(a))g.deleteAttribute(a);
  if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
  if(!(g.index.array instanceof Uint32Array))g.setIndex(new T.Uint32BufferAttribute(g.index.array,1));
  return g;
}
export function saveCar(path,groups,spec,credit){
  const doc={asset:{version:'2.0',copyright:credit},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],buffers:[{byteLength:0}],bufferViews:[],accessors:[]};
  const chunks=[];
  const numbers=(...v)=>Buffer.from(new Uint32Array(v).buffer);
  function attrib(arr,attr=''){
    const block=Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength);
    const view={buffer:0,byteOffset:doc.buffers[0].byteLength,byteLength:block.length,target:attr?34962:34963};
    doc.buffers[0].byteLength+=block.length;chunks.push(block);
    const a={bufferView:doc.bufferViews.push(view)-1,componentType:attr?5126:5125,count:arr.length/(attr==='uv'?2:attr?3:1),type:attr==='uv'?'VEC2':attr?'VEC3':'SCALAR'};
    if(attr==='position'){
      const b=new T.Box3().setFromArray(arr);
      a.min=b.min.toArray();a.max=b.max.toArray();
    }
    return doc.accessors.push(a)-1;
  }
  let triangles=0;
  for(const [name,[tint,metallicFactor,roughnessFactor]] of Object.entries(spec)){
    const rgb=new T.Color(tint).toArray();
    doc.materials.push({name,pbrMetallicRoughness:{baseColorFactor:[...rgb,1],metallicFactor,roughnessFactor}});
  }
  for(const [name,list] of groups){
    if(!name.endsWith(':registration'))for(const part of list)part.deleteAttribute('uv');
    const g=mergeGeometries(list.map(geom));
    const attributes={POSITION:attrib(g.attributes.position.array,'position'),NORMAL:attrib(g.attributes.normal.array,'normal')};
    if(g.attributes.uv)attributes.TEXCOORD_0=attrib(g.attributes.uv.array,'uv');
    if(g.attributes.color)attributes.COLOR_0=attrib(g.attributes.color.array,'color');
    const indices=attrib(Uint32Array.from(g.index.array));
    const material=Object.keys(spec).indexOf(name.split(':')[1]);
    if(material<0)throw Error('unknown finish '+name);
    const mesh=doc.meshes.push({name,primitives:[{attributes,indices,material}]})-1;
    doc.scenes[0].nodes.push(doc.nodes.push({mesh,name:name.replace(':','_')})-1);
    triangles+=g.index.count/3;
  }
  let j=Buffer.from(JSON.stringify(doc)),bin=Buffer.concat(chunks);
  j=Buffer.concat([j,Buffer.alloc((-j.length)&3,32)]);
  fs.writeFileSync(path,Buffer.concat([numbers(0x46546c67,2,28+j.length+bin.length,j.length,0x4e4f534a),j,numbers(bin.length,0x004e4942),bin]));
  console.log(path,triangles,'triangles',groups.size,'groups');
}
