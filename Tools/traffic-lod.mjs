// Static geometry helpers for the nine single-atlas Meshy models.
import {createRequire} from 'node:module';
import * as T from '../Match/public/lib/three.js';
const opt=createRequire(import.meta.url)(process.env.MESHOPT_PATH||'meshoptimizer').MeshoptSimplifier;
await opt.ready;
// Indexed, single-atlas GLB. Keep all axle pivots in the same local space
// as the body. The browser applies suspension and spin after fitting.
export function pack(parts,jpeg,name,far=false){
  const views=[],accessors=[],meshes=[],nodes=[],chunks=[];
  let bytes=0;
  function add(data,target){
    const chunk=Buffer.from(data.buffer,data.byteOffset,data.byteLength);
    const i=views.push({buffer:0,byteLength:chunk.length,byteOffset:bytes,target})-1;
    const pad=(-chunk.length)&3;
    chunks.push(chunk,Buffer.alloc(pad));bytes+=chunk.length+pad;
    return i
  }
  function attribute(array,type,componentType=5126,other={}){
    const count=array.length/({SCALAR:1,VEC2:2,VEC3:3}[type]);
    if(!Number.isInteger(count)||!count||!array.every(Number.isFinite))throw Error('Invalid '+name+' '+type);
    const bufferView=add(array,type==='SCALAR'?34963:34962);
    return accessors.push({bufferView,type,componentType,count,...other})-1
  }
  for(const [id,p] of parts){
    const box=new T.Box3().setFromArray(p.pos);
    if(p.pos.length/3>65535||!p.index.every(i=>i<p.pos.length/3))throw Error('Invalid indices '+id);
    const attributes={
      POSITION:attribute(p.pos,'VEC3',5126,{min:box.min.toArray(),max:box.max.toArray()}),
      NORMAL:attribute(p.norm,'VEC3'),
      TEXCOORD_0:attribute(Uint16Array.from(p.uv,v=>Math.round(T.MathUtils.clamp(v,0,1)*65535)),'VEC2',5123,{normalized:true})
    };
    const indices=attribute(Uint16Array.from(p.index),'SCALAR',5123);
    const mesh=meshes.push({name:id,primitives:[{attributes,indices,material:0}]})-1;
    nodes.push({name:id,mesh});
  }
  const image=add(jpeg),g={
    asset:{version:'2.0',generator:'Port Sol / '+name+' / Meshy Pro'},
    scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes,
    materials:[{name:far?'MAT_Traffic':'MAT_Motor',doubleSided:true,pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:.22,roughnessFactor:.4}}],
    textures:[{source:0}],images:[{mimeType:'image/jpeg',bufferView:image}],
    accessors,bufferViews:views,buffers:[{byteLength:bytes}]
  };
  const json=Buffer.from(JSON.stringify(g)),pad=(-json.length)&3;
  const words=(...v)=>Buffer.from(new Uint32Array(v).buffer);
  return Buffer.concat([words(0x46546c67,2,28+json.length+pad+bytes,json.length+pad,0x4e4f534a),json,
    Buffer.alloc(pad,32),words(bytes,0x004e4942),...chunks])
}

// Simplify on indexed positions with UV and normal costs. Keep hard
// edges and UV seams separate when compacting the resulting buffers.
export function compact(data,list,fraction){
  const {pos,norm,uv}=data;
  let index=Uint32Array.from(list);
  if(fraction<1){
    const attrs=new Float32Array(pos.length/3*5);
    for(let i=0;i<pos.length/3;i++){
      attrs.set(norm.subarray(i*3,i*3+3),5*i);
      attrs.set(uv.subarray(i*2,i*2+2),5*i+3)
    }
    const target=Math.max(72,Math.floor(list.length*fraction/3)*3);
    [index]=opt.simplifyWithAttributes(index,pos,3,attrs,5,[.08,.08,.08,.28,.28],null,target,.105,['Sparse','Prune','RegularizeLight']);
  }
  const [remap,count]=opt.compactMesh(index);
  function copy(array,n){
    const result=new Float32Array(count*n);
    for(let i=0;i<remap.length;i++)if(remap[i]<count)result.set(array.subarray(i*n,i*n+n),remap[i]*n);
    return result
  }
  return {pos:copy(pos,3),norm:copy(norm,3),uv:copy(uv,2),index}
}
