// Build index-only mobile guest levels over the six existing skin buffers.
// MESHOPT_PATH can select meshoptimizer 1.3.
import {strict as assert} from 'node:assert';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {fitGuestHands} from '../Match/public/visitor-hands.mjs';
const {MeshoptSimplifier:opt}=await import(process.env.MESHOPT_PATH?
  pathToFileURL(resolve(process.env.MESHOPT_PATH)).href:'meshoptimizer');
await opt.ready;
const home='Match/public/art/',middle=[],street=[],far=[];
for(let k=0;k<6;k++){
  const bytes=fs.readFileSync(home+'mobile/cast'+k+'.glb'),end=20+bytes.readUInt32LE(12);
  const glb=JSON.parse(bytes.toString('utf8',20,end)),prim=glb.meshes[0].primitives[0];
  const values=id=>{
    const a=glb.accessors[id],v=glb.bufferViews[a.bufferView];
    assert(!v.byteStride&&!a.normalized);
    const Type={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    return new Type(bytes.buffer,bytes.byteOffset+end+8+(v.byteOffset||0)+(a.byteOffset||0),
      a.count*({SCALAR:1,VEC2:2,VEC3:3,VEC4:4})[a.type]);
  };
  const field=key=>values(prim.attributes[key]);
  const pos=field('POSITION'),uv=field('TEXCOORD_0'),n=field('NORMAL'),mask=field('_FABRIC');
  const count=pos.length/3,index=Uint32Array.from(values(prim.indices));
  assert(count<65535);
  fitGuestHands(pos,uv,mask,field('_CAVITY'));
  const attrs=new Float32Array(count*6),lock=new Uint8Array(count);
  for(let i=0;i<count;i++){
    attrs.set([uv[i*2],uv[i*2+1],n[i*3],n[i*3+1],n[i*3+2],+(mask[i]>.60)],6*i);
    // Keep the face, cap brim, knuckles and cuffs at full resolution
    // through the first transition. Hips and shoulders retain normals.
    if(pos[i*3+1]>1.538||mask[i]>.60)lock[i]=1;
  }
  // Leave complete triangles on the face, hands and the seams next to
  // them untouched. A position lock alone can still discard an island.
  const protectedFaces=[],clothes=[],zone=lock.slice();
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    if(zone[a]||zone[b]||zone[c]){
      protectedFaces.push(a,b,c);
      lock[a]=lock[b]=lock[c]=1;
    }else clothes.push(a,b,c);
  }
  // Stay on each UV island. Collapsing a seam can make one triangle
  // sample patches of the entire wardrobe while barely moving its edges.
  for(const [out,target,err,weights] of [
    [middle,16400,.0022,[.4,.4,.02,.02,.02,1]],
    [street,5400,.014,[.22,.22,.015,.015,.015,1]],
    [far,2350,.025,[.1,.1,.004,.004,.004,1]]
  ]){
    const fixed=out===middle?protectedFaces:[];
    const source=out===middle?Uint32Array.from(clothes):index;
    const flags=['Prune','PreserveFolds'];
    let [trimmed,error]=opt.simplifyWithAttributes(source,pos,3,attrs,6,weights,
      out===middle?lock:null,Math.max(3,target*3-fixed.length),err,flags);
    // Some heavily split outfits cannot reach the distant budget while
    // keeping every seam. Protect large jumps, then use the copies at the
    // same location to choose UVs continuous with each triangle.
    if(out===far&&trimmed.length>target*3){
      const split=new Uint8Array(count),copies=[],seen=new Map();
      const dist2=(a,b)=>(uv[a*2]-uv[b*2])**2+(uv[a*2+1]-uv[b*2+1])**2;
      for(let i=0;i<count;i++){
        const key=pos.subarray(3*i,3*i+3).join()+"/"+(mask[i]>.60);
        if(!seen.has(key))seen.set(key,[]);
        const list=copies[i]=seen.get(key);
        if(list.length&&dist2(i,list[0])>.44**2)split[i]=split[list[0]]=2;
        list.push(i);
      }
      [trimmed,error]=opt.simplifyWithAttributes(source,pos,3,attrs,6,weights,
        split,target*3,err,['Permissive',...flags]);
      const score=(a,b,c)=>dist2(a,b)+dist2(b,c)+dist2(c,a);
      for(let i=0;i<trimmed.length;i+=3){
        const x=trimmed[i],y=trimmed[i+1],z=trimmed[i+2];
        let best=score(x,y,z);
        if(best<.05)continue;
        for(const a of copies[x])for(const b of copies[y])for(const c of copies[z]){
          const cost=score(a,b,c);
          if(cost<best){
            best=cost;
            trimmed[i]=a;trimmed[i+1]=b;trimmed[i+2]=c;
          }
        }
      }
    }
    const idx=[...fixed,...trimmed];
    assert(idx.length%3===0&&idx.length/3<65536&&idx.length>900&&error<=err);
    if(out===far)assert(idx.length<=target*3);
    // Zero marks the extended triangle count for detailed close-ups.
    const header=idx.length<65536?[idx.length]:[0,idx.length/3];
    const coded=Uint16Array.from([...header,...idx]);
    out.push(Buffer.from(coded.buffer));
    console.log(k,target,idx.length/3,'triangles, max relative error',error.toFixed(5));
  }
}
const file=home+'mobile/sidewalk.bin';
const data=Buffer.concat([...middle,...street,...far]);
if(process.argv.includes('--verify'))assert(fs.readFileSync(file).equals(data));
else fs.writeFileSync(file,data);
