// Build the Vector R. See CREDITS.md for the CC BY 4.0 source and changes.
// No input texture, decal, license plate or trademark is carried across.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import * as T from '../Match/public/lib/three.js';
import {GLTFLoader} from '../Match/public/lib/GLTFLoader.js';
import {mergeGeometries} from '../Match/public/lib/BufferGeometryUtils.js';
import {fleet} from '../Match/public/city.mjs';
const require=createRequire(import.meta.url);
const opt=process.env.MESHOPT_PATH?require(process.env.MESHOPT_PATH):require('meshoptimizer').MeshoptSimplifier;
await opt.ready;
const b=fs.readFileSync(process.argv[2]||'.work/real/concept.glb');
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1});
const glb=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');
const src=glb.scene,channels=new Map();
src.updateMatrixWorld(true);
const box=new T.Box3().setFromObject(src,true),mid=box.getCenter(new T.Vector3());
const spec=fleet[3],scale=new T.Vector3(spec[5],spec[7],spec[6]).divide(box.getSize(new T.Vector3()));
mid.y=box.min.y;
const fix=new T.Matrix4().makeScale(...scale.toArray()).multiply(new T.Matrix4().makeTranslation(...mid.clone().negate().toArray()));
const colors={
  lacquer:['e83017',.48,.225],glass:['20303d',.72,.115],black:['191c23',.36,.39],metal:['b7bdc2',.83,.23],
  back:['8e1723',.18,.23],lamp:['effbff',.14,.23],rubber:['19191b',.08,.61],signal:['fc9832',.21,.31]
};
src.traverse(o=>{
  if(!o.isMesh)return;
  let p=o;
  while(p.parent&&p.parent!==src&&!/^Wheel(Front|Rear)[LR]$/.test(p.name))p=p.parent;
  const wheel=/^Wheel(Front|Rear)[LR]$/.test(p.name)?p.name:'';
  if(!wheel&&/Interior|License|Engine|Wipers|Axles/.test(o.name))return;
  const mat=o.material.name;
  let k=/Glass/.test(mat)?'glass':/Paint 1/.test(mat)?'lacquer':/Hardware|Rim2|Mirror|Disc/.test(mat)?'metal':
    /Headlight/.test(mat)?'lamp':/Brakelight|^Brake$/.test(mat)?'back':/Signallight/.test(mat)?'signal':
    /^Tire/.test(mat)?'rubber':'black';
  const g=o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(fix);
  for(const name in g.attributes)if(!['normal','position'].includes(name))g.deleteAttribute(name);
  // Simplification retains feature edges. Small lenses are left alone.
  if(g.index.count>900){
    const [ix]=opt.simplify(g.index.array,g.attributes.position.array,3,3*Math.floor(g.index.count*(wheel?.051:.12)),.0014,wheel?['Prune']:['LockBorder']);
    g.setIndex(new T.BufferAttribute(ix,1))
  }
  g.setIndex(new T.Uint32BufferAttribute(g.index.array,1));
  const key=(wheel||'body')+'_'+k;
  if(!channels.has(key))channels.set(key,[]);channels.get(key).push(g)
});
const output={asset:{version:'2.0',copyright:'Adapted by Breakline from Car Concept, Eric Chadwick © 2024 Darmstadt Graphics Group GmbH, CC BY 4.0. See CREDITS.md.'},scene:0,
  scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],buffers:[{byteLength:0}],bufferViews:[],accessors:[]};
const chunks=[];
function numbers(...values){let b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeUInt32LE(v,4*i));return b}
function stream(data,vector=false,info={}){
  const b=Buffer.from(data.buffer,data.byteOffset,data.byteLength),o=output.buffers[0].byteLength;
  chunks.push(b);output.buffers[0].byteLength+=b.length;
  const view=output.bufferViews.push({buffer:0,byteOffset:o,byteLength:b.length,target:vector?34962:34963})-1;
  return output.accessors.push({bufferView:view,componentType:vector?5126:5125,count:vector?data.length/3:data.length,type:vector?'VEC3':'SCALAR',...info})-1;
}
for(let [name,[color,metallicFactor,roughnessFactor]] of Object.entries(colors)){
  output.materials.push({name,pbrMetallicRoughness:{baseColorFactor:[...new T.Color('#'+color).toArray(),1],metallicFactor,roughnessFactor}})
}
let total=0;
for(let [key,geos] of channels){
  const g=mergeGeometries(geos),indices=Uint32Array.from(g.index.array),[map,n]=opt.compactMesh(indices);
  const pack=data=>{
    const a=new Float32Array(n*3);
    for(let i=0;i<map.length;i++)if(map[i]<n)a.set(data.subarray(i*3,i*3+3),map[i]*3);
    return a
  };
  const pos=pack(g.attributes.position.array),norm=pack(g.attributes.normal.array);
  const box=new T.Box3().setFromArray(pos),translation=key.startsWith('Wheel')?box.getCenter(new T.Vector3()):new T.Vector3();
  for(let i=0;i<n;i++){pos[i*3]-=translation.x;pos[i*3+1]-=translation.y;pos[i*3+2]-=translation.z}
  box.setFromArray(pos);
  const attributes={POSITION:stream(pos,true,{min:box.min.toArray(),max:box.max.toArray()}),NORMAL:stream(norm,true)};
  const material=Object.keys(colors).indexOf(key.split('_')[1]);
  const mesh=output.meshes.push({name:key,primitives:[{attributes,indices:stream(indices),material}]})-1;
  output.scenes[0].nodes.push(output.nodes.push({mesh,name:key,translation:translation.toArray()})-1);
  total+=indices.length/3
}
let json=Buffer.from(JSON.stringify(output)),bin=Buffer.concat(chunks);
json=Buffer.concat([json,Buffer.alloc((-json.length)&3,32)]);
fs.writeFileSync('Match/public/art/vector.glb',Buffer.concat([numbers(0x46546c67,2,28+json.length+bin.length,json.length,0x4e4f534a),json,numbers(bin.length,0x004e4942),bin]));
console.log(total,'triangles,',channels.size,'parts,',bin.length,'bytes');

