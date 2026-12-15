// Run with Node, sharp and meshoptimizer 1.3.0. Input is the unmodified
// extracted Meshy city FBX with its accompanying PBR images.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {sourceFile,meshArrays,triangleMesh,reduce} from './meshy-fbx.mjs';
import * as T from '../Match/public/lib/three.js';
const sharp=createRequire(import.meta.url)('sharp');
const kind=process.argv[3]||'district';
const input={district:'Grand_Theft_Auto_San_Andreas',block:'modern_urban_city_block',works:'Rising_Skyline'};
const file=sourceFile(process.argv[2]||'.work/meshy14',input[kind]);
const [row]=meshArrays(file);
// Preserve the streetscapes at display scale. No detached walls, crane
// fragments or cropped cuts are enlarged to the size of an office block.
async function exhibit(){
  const mesh=await reduce(triangleMesh(row,()=>true),{district:45000,block:34000,works:31500}[kind],true);
  // From Z-up to the renderer's Y-up convention without changing handedness.
  for(const data of [mesh.p,mesh.n])for(let k=0;k<data.length;k+=3){
    const y=data[k+1];data[k+1]=data[k+2];data[k+2]=-y
  }
  const bounds=new T.Box3().setFromArray(mesh.p),center=bounds.getCenter(new T.Vector3());
  for(let i=0;i<mesh.p.length;i+=3){
    mesh.p[i]-=center.x;mesh.p[i+1]-=bounds.min.y;mesh.p[i+2]-=center.z
  }
  console.log(kind,mesh.idx.length/3,'faces',bounds.getSize(new T.Vector3()).toArray());
  return mesh
}
const source=await exhibit();

async function pack(mobile){
  const blocks=[],bufferViews=[],accessors=[],meshes=[],nodes=[],images=[],textures=[];
  let size=0;
  function add(bytes){
    const index=bufferViews.length;
    bufferViews.push({buffer:0,byteOffset:size,byteLength:bytes.length});
    const pad=Buffer.alloc((-bytes.length)&3);
    blocks.push(bytes,pad);size+=bytes.length+pad.length;
    return index
  }
  function accessor(array,width,extra={}){
    const bufferView=add(Buffer.from(array.buffer,array.byteOffset,array.byteLength));
    const componentType=array instanceof Float32Array?5126:array instanceof Uint32Array?5125:5123;
    const type=['','SCALAR','VEC2','VEC3'][width];
    return accessors.push({bufferView,count:array.length/width,componentType,type,...extra})-1
  }
  const name=kind+'-exhibit',target=Math.floor(source.idx.length/3*.37);
  const {p,n,uv,idx}=mobile?await reduce(source,target,true):source;
  if(mobile)console.log(name,idx.length/3,'mobile faces');
  const b=new T.Box3().setFromArray(p);
  // The mobile pass can remove the vertex at the lowest point of a
  // building. Anchor the reduced geometry on the same support plane.
  if(mobile){
    const mid=b.getCenter(new T.Vector3());
    for(let i=0;i<p.length;i+=3){
      p[i]-=mid.x;p[i+1]-=b.min.y;p[i+2]-=mid.z
    }
    b.setFromArray(p)
  }
  const attributes={POSITION:accessor(p,3,{min:b.min.toArray(),max:b.max.toArray()}),NORMAL:accessor(n,3),TEXCOORD_0:accessor(uv,2)};
  const indices=accessor(p.length/3<65535?Uint16Array.from(idx):idx,1);
  nodes.push({name,mesh:meshes.length});meshes.push({name,primitives:[{attributes,indices,material:0}]})
  const texture=async(input,quality)=>{
    const bufferView=add(await input.webp({quality}).toBuffer());
    const source=images.push({mimeType:'image/webp',bufferView})-1;
    return {index:textures.push({extensions:{EXT_texture_webp:{source}}})-1}
  };
  const src=(suffix,w)=>sharp(file.replace(/\.fbx$/,suffix+'.png')).removeAlpha().resize(w,w);
  const edge=mobile?512:1024;
  const large=kind==='district';
  const baseColorTexture=await texture(src('',mobile?1024:(large?2048:1536)).sharpen({sigma:.65}),91);
  const normalTexture=await texture(src('_normal',edge),87);normalTexture.scale=.48;
  const channel=s=>src(s,edge).greyscale().raw().toBuffer();
  const rough=await channel('_roughness'),metal=await channel('_metallic');
  const mr=Buffer.alloc(edge*edge*3);
  for(let i=0;i<rough.length;i++){mr[3*i]=255;mr[3*i+1]=rough[i];mr[3*i+2]=metal[i]}
  const metallicRoughnessTexture=await texture(sharp(mr,{raw:{width:edge,height:edge,channels:3}}),90);
  const materials=[{name:'Sol / architectural model',doubleSided:true,normalTexture,
    pbrMetallicRoughness:{baseColorTexture,metallicRoughnessTexture,roughnessFactor:.84,metallicFactor:.5}}];
  const used=['EXT_texture_webp'];
  const doc={asset:{version:'2.0',generator:'Port Sol / Meshy district'},scene:0,
    scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes,materials,textures,images,
    extensionsUsed:used,extensionsRequired:used,accessors,bufferViews,buffers:[{byteLength:size}]};
  const json=Buffer.from(JSON.stringify(doc)),pad=(-json.length)&3;
  const words=(...a)=>Buffer.from(new Uint32Array(a).buffer);
  const glb=Buffer.concat([words(0x46546c67,2,28+json.length+pad+size,json.length+pad,0x4e4f534a),
    json,Buffer.alloc(pad,32),words(size,0x004e4942),...blocks]);
  fs.writeFileSync('Match/public/art/'+(mobile?'mobile/':'')+kind+'.glb',glb);
  console.log(mobile?'Mobile':'Desktop',Math.round(glb.length/1024),'KiB')
}
await pack(false);
await pack(true);
