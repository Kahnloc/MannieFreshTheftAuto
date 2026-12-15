// Prepare the licensed art for the game. Run from the project root with
// Node 24, sharp and meshoptimizer. No dependencies or remote fetch at runtime.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import * as T from '../Match/public/lib/three.js';
import {GLTFLoader} from '../Match/public/lib/GLTFLoader.js';
import {gear} from '../Match/public/sim.mjs';
const require=createRequire(import.meta.url),sharp=require('sharp');
const optimizer=require(process.env.MESHOPT_PATH||'meshoptimizer');
const opt=optimizer.MeshoptSimplifier||optimizer;
await opt.ready;
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
const manifest=JSON.parse(fs.readFileSync(new URL('./port-collection.json',import.meta.url)));
const cache=process.env.ART_SOURCE||'.work/props17',output='Match/public/art/';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const pad=.006;

async function read(slot,spec){
  const filename=path.join(cache,slot+'.glb');
  let bytes;
  if(fs.existsSync(filename))bytes=fs.readFileSync(filename);
  else{
    if(!process.argv.includes('--fetch'))throw Error('Missing '+filename+' (use --fetch to cache source art)');
    const res=await fetch('https://huggingface.co/datasets/allenai/objaverse/resolve/main/'+spec.file);
    if(!res.ok)throw Error(res.status+' '+res.statusText);
    bytes=Buffer.from(await res.arrayBuffer())
  }
  if(createHash('sha256').update(bytes).digest('hex')!==spec.sha256)throw Error('Source mismatch for '+spec.label);
  if(!fs.existsSync(filename)){fs.mkdirSync(cache,{recursive:true});fs.writeFileSync(filename,bytes)}
  const end=20+bytes.readUInt32LE(12),doc=JSON.parse(bytes.toString('utf8',20,end));
  const images=doc.images.map(img=>{
    const view=doc.bufferViews[img.bufferView],start=end+8+(view.byteOffset||0);
    return bytes.subarray(start,start+view.byteLength)
  });
  const root=(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene;
  root.updateMatrixWorld(true);
  const parts=[],surfaces=[];
  let n=0;
  root.traverse(o=>{
    if(!o.isMesh||spec.skip.includes(n++))return;
    const mat=doc.materials.find(m=>m.name===o.material.name);
    if(!mat)throw Error('Missing material '+o.material.name);
    if(!surfaces.includes(mat))surfaces.push(mat);
    const geometry=o.geometry.clone().applyMatrix4(o.matrixWorld);
    if(!geometry.attributes.normal)geometry.computeVertexNormals();
    parts.push({geometry,face:surfaces.indexOf(mat),reverse:o.matrixWorld.determinant()<0});
  });
  const cols=Math.ceil(Math.sqrt(surfaces.length)),rows=Math.ceil(surfaces.length/cols);
  const image=ref=>ref?images[doc.textures[ref.index].source]:undefined;
  return {parts,surfaces,cols,rows,image}
}

// Work in the game's common view space. Re-index UV islands separately
// when the source uses repeated tiles or distinct UDIMs.
function flatten(data,spec){
  const {parts,cols,rows}=data;
  const xyz=[],normals=[],uv=[],ix=[];
  for(const {geometry:g,face,reverse} of parts){
    g.rotateY(spec.yaw*Math.PI/180);g.rotateX(spec.pitch*Math.PI/180);
    if(spec.roll)g.rotateZ(spec.roll*Math.PI/180);
    const {position:p,normal:no,uv:st}=g.attributes;
    const lookup=new Map();
    for(let j=0;j<(g.index?.count||p.count);j+=3){
      const tri=[j,j+1,j+2].map(i=>g.index?g.index.getX(i):i);
      if(reverse)tri.reverse();
      const tileX=Math.floor(tri.reduce((s,i)=>s+st.getX(i),0)/3);
      const tileY=Math.floor(tri.reduce((s,i)=>s+st.getY(i),0)/3);
      for(const i of tri){
        const key=i+':'+tileX+':'+tileY;
        if(!lookup.has(key)){
          lookup.set(key,xyz.length/3);
          xyz.push(p.getX(i),p.getY(i),p.getZ(i));
          normals.push(no.getX(i),no.getY(i),no.getZ(i));
          uv.push((face%cols+pad+(1-2*pad)*clamp(st.getX(i)-tileX))/cols,
            (Math.floor(face/cols)+pad+(1-2*pad)*clamp(st.getY(i)-tileY))/rows)
        }
        ix.push(lookup.get(key))
      }
    }
  }
  const p=new T.Float32BufferAttribute(xyz,3),bb=new T.Box3().setFromBufferAttribute(p);
  const center=bb.getCenter(new T.Vector3()),size=bb.getSize(new T.Vector3());
  for(let i=0;i<p.count;i++)p.setXYZ(i,(p.getX(i)-center.x)/size.z,(p.getY(i)-bb.max.y)/size.z,(p.getZ(i)-bb.max.z)/size.z);
  return {xyz:p.array,normals:new Float32Array(normals),uv:new Float32Array(uv),ix:new Uint32Array(ix)}
}
function portable({xyz,normals,uv,ix}){
  if(ix.length<=24000)return {xyz,normals,uv,ix};
  const [simple]=opt.simplify(ix,xyz,3,Math.max(24000,Math.round(ix.length*.48/3)*3),.009);
  const [map,count]=opt.compactMesh(simple);
  const copy=(src,k)=>{
    const out=new Float32Array(count*k);
    map.forEach((v,i)=>{if(v<count)for(let j=0;j<k;j++)out[v*k+j]=src[i*k+j]});
    return out
  };
  return {xyz:copy(xyz,3),normals:copy(normals,3),uv:copy(uv,2),ix:simple}
}

// Pack scanned colour, surface normals and occlusion/roughness/metallic
// into a single material per prop. Repeat the outer texels into the gutters.
async function atlas(data,spec,channel,cell){
  const {surfaces,cols,rows,image}=data;
  const gutter=Math.round(cell*pad),side=cell-2*gutter,tiles=[];
  for(let i=0;i<surfaces.length;i++){
    const m=surfaces[i],p=m.pbrMetallicRoughness||{},legacy=m.extensions?.KHR_materials_pbrSpecularGlossiness;
    const ref=[p.baseColorTexture||legacy?.diffuseTexture,m.normalTexture,p.metallicRoughnessTexture||legacy?.specularGlossinessTexture][channel];
    const src=image(ref);
    const decoded=src?sharp(src):sharp({create:{width:side,height:side,channels:3,background:['#474e52','#8080ff','#ff9350'][channel]}});
    const pix=await decoded.resize(side,side,{fit:'fill'}).ensureAlpha().raw().toBuffer();
    const out=Buffer.alloc(side*side*3);
    const color=p.baseColorFactor||[1,1,1];
    for(let u=0,v=0;u<pix.length;u+=4,v+=3){
      if(channel===0){
        for(let j=0;j<3;j++){
          const x=pix[u+j]*spec.grade[j]*color[j]**.45;
          out[v+j]=clamp(Math.round(5+x*1.04),0,255)
        }
      }else if(channel===1){
        out[v]=pix[u];out[v+1]=pix[u+1];out[v+2]=pix[u+2]
      }else{
        const occ=m.occlusionTexture?pix[u]:255;
        const rough=legacy?255-pix[u+3]:pix[u+1]*(p.roughnessFactor??1);
        const metal=legacy?Math.max(36,pix[u]*1.25):pix[u+2]*(p.metallicFactor??1);
        out[v]=occ;out[v+1]=clamp(rough,57,238);out[v+2]=clamp(metal,0,242)
      }
    }
    const input=await sharp(out,{raw:{width:side,height:side,channels:3}})
      .extend({top:gutter,right:gutter,bottom:gutter,left:gutter,extendWith:'copy'}).png({compressionLevel:1}).toBuffer();
    tiles.push({input,top:Math.floor(i/cols)*cell,left:(i%cols)*cell})
  }
  return sharp({create:{width:cols*cell,height:rows*cell,channels:3,background:['#404349','#8080ff','#ff9455'][channel]}})
    .composite(tiles).jpeg({quality:channel===0?92:88,chromaSubsampling:'4:4:4'}).toBuffer()
}

function encode(mesh,maps,spec){
  const views=[],accessors=[],chunks=[];
  let total=0;
  function add(data){
    const chunk=Buffer.from(data.buffer,data.byteOffset,data.byteLength);
    views.push({buffer:0,byteOffset:total,byteLength:chunk.length});
    chunks.push(chunk);total+=chunk.length;
    const pad=(-total)&3;if(pad){chunks.push(Buffer.alloc(pad));total+=pad}
    return views.length-1
  }
  function attribute(data,k,componentType=5126){
    accessors.push({bufferView:add(data),componentType,count:data.length/k,type:k===1?'SCALAR':'VEC'+k});
    return accessors.length-1
  }
  const {xyz,normals,uv,ix}=mesh;
  const attributes={POSITION:attribute(xyz,3),NORMAL:attribute(normals,3),TEXCOORD_0:attribute(uv,2)};
  const box=new T.Box3().setFromBufferAttribute(new T.BufferAttribute(xyz,3));
  accessors[0].min=box.min.toArray();accessors[0].max=box.max.toArray();
  const indices=xyz.length/3<=65535?attribute(new Uint16Array(ix),1,5123):attribute(ix,1,5125);
  const images=maps.map(bytes=>({bufferView:add(bytes),mimeType:'image/jpeg'}));
  const doc={asset:{version:'2.0',generator:'Breakline / Port Sol',copyright:spec.artist+' | '+spec.url+' | CC BY 4.0 | adapted for Breakline'},
    scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name:spec.label}],meshes:[{primitives:[{attributes,indices,material:0}]}],
    materials:[{name:spec.label+' finish',pbrMetallicRoughness:{baseColorTexture:{index:0},metallicRoughnessTexture:{index:2}},
      normalTexture:{index:1,scale:.87},occlusionTexture:{index:2,strength:.86}}],
    textures:images.map((_,source)=>({source})),images,accessors,bufferViews:views,buffers:[{byteLength:total}]};
  const json=Buffer.from(JSON.stringify(doc)),data=Buffer.concat([json,Buffer.alloc((-json.length)&3,32)]);
  const words=(...n)=>Buffer.from(Uint32Array.from(n).buffer);
  return Buffer.concat([words(0x46546c67,2,28+data.length+total,data.length,0x4e4f534a),data,words(total,0x004e4942),...chunks])
}
for(const [i,spec] of manifest.entries()){
  if(process.argv.includes('--slot')&&!process.argv.slice(process.argv.indexOf('--slot')+1).includes(String(i)))continue;
  if(spec.label!==gear[i][0])throw Error('Unexpected game slot '+i);
  const data=await read(i,spec),full=flatten(data,spec),lite=portable(full);
  const cell=[0,2048,1152,768,576][data.cols];
  const base=await atlas(data,spec,0,cell);
  const detailSize=Math.min(1536,cell);
  const maps=[base,await atlas(data,spec,1,detailSize),await atlas(data,spec,2,detailSize)];
  const small=await Promise.all(maps.map((img,j)=>sharp(img).resize({width:j===0?896:512,height:j===0?896:512,fit:'inside'})
    .jpeg({quality:84,chromaSubsampling:'4:4:4'}).toBuffer()));
  const file='kit'+i+'.glb';
  fs.writeFileSync(output+file,encode(full,maps,spec));
  fs.writeFileSync(output+'mobile/'+file,encode(lite,small,spec));
  console.log(spec.label,full.ix.length/3,lite.ix.length/3)
}
