// Offline loader for the static, triangulated Meshy FBX 7.4 exports.
// Only read geometry arrays. No scene scripts, external paths or plugins.
import fs from 'node:fs';
import {inflateSync} from 'node:zlib';

export function meshArrays(file){
  const b=fs.readFileSync(file);
  if(b.toString('ascii',0,18)!=='Kaydara FBX Binary'||b.readUInt32LE(23)!==7400)throw Error('Expected binary FBX 7.4');
  const rows=[];
  const wanted=new Set(['Vertices','PolygonVertexIndex','UV','UVIndex','Normals','NormalsIndex']);
  function visit(start,last,mesh=null){
    for(let at=start;at+13<=last;){
      const end=b.readUInt32LE(at),size=b.readUInt32LE(at+8);
      if(!end)break;
      const prop=at+13+b[at+12];
      if(end<=at||end>last||prop+size>end)throw Error('Invalid FBX record');
      const name=b.toString('ascii',at+13,prop);
      let part=mesh;
      if(name==='Geometry'){part={};rows.push(part)}
      if(part&&wanted.has(name)){
        const type=String.fromCharCode(b[prop]),ctor={d:Float64Array,f:Float32Array,i:Int32Array}[type];
        if(!ctor)throw Error('Unsupported FBX array type '+type);
        const n=b.readUInt32LE(prop+1),packed=b.readUInt32LE(prop+5);
        const data=b.subarray(prop+13,prop+13+b.readUInt32LE(prop+9));
        const raw=packed?inflateSync(data,{maxOutputLength:200000000}):data;
        if(raw.byteLength!==n*ctor.BYTES_PER_ELEMENT)throw Error('Invalid '+name);
        part[name]=new ctor(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
      }
      if(['Objects','Geometry','LayerElementNormal','LayerElementUV'].includes(name))visit(prop+size,end,part);
      at=end
    }
  }
  visit(27,b.length);
  return rows
}

// Re-index by the combination of control point and UV seam. In FBX the
// last corner in each polygon is encoded as a complemented index.
export function triangleMesh(row,select){
  const {PolygonVertexIndex:corners,Vertices,UV,UVIndex,Normals,NormalsIndex}=row;
  const remap=new Map(),p=[],uv=[],n=[],idx=[];
  const stride=UV.length/2;
  for(let i=0;i<corners.length;i+=3){
    if(corners[i]<0||corners[i+1]<0||corners[i+2]>=0)throw Error('Expected triangles');
    if(select&&!select(corners[i],corners[i+1],~corners[i+2]))continue;
    for(let k=i;k<i+3;k++){
      const a=corners[k]<0?~corners[k]:corners[k],t=UVIndex[k],key=stride*a+t;
      let id=remap.get(key);
      if(id===undefined){
        id=p.length/3;remap.set(key,id);
        for(let c=0;c<3;c++){
          p.push(Vertices[3*a+c]);n.push(Normals[3*NormalsIndex[k]+c])
        }
        uv.push(UV[2*t],1-UV[2*t+1])
      }
      idx.push(id)
    }
  }
  return {p:Float32Array.from(p),n:Float32Array.from(n),uv:Float32Array.from(uv),idx:Uint32Array.from(idx)}
}

// Simplify with geometry locked across texture boundaries. Select UVs only
// after thinning the triangle list so each seam keeps both sides.
export async function reduce(mesh,target,facade=false,locked=null){
  const {MeshoptSimplifier:opt}=await import(process.env.MESHOPT_PATH||'meshoptimizer');
  await opt.ready;
  const {idx,p,n,uv}=mesh;
  let [faces]=locked?
    opt.simplifyWithAttributes(idx,p,3,uv,2,[.055,.055],locked,target*3,.018,['Prune']):
    opt.simplify(idx,p,3,target*3,.018,['Prune']);
  // Dense window seams on the crane and the scale model need a second
  // pass. Penalize changes in UV space to keep facade details legible.
  if(facade&&faces.length>target*3.05)
    [faces]=opt.simplifyWithAttributes(faces,p,3,uv,2,[.28,.28],null,target*3,.025,['Permissive','Prune']);
  const [map,count]=opt.compactMesh(faces);
  const out={p:new Float32Array(count*3),n:new Float32Array(count*3),uv:new Float32Array(count*2),idx:faces};
  for(let i=0;i<map.length;i++){
    if(map[i]===0xffffffff)continue;
    out.p.set(p.subarray(3*i,3*i+3),3*map[i]);
    out.n.set(n.subarray(3*i,3*i+3),3*map[i]);
    out.uv.set(uv.subarray(2*i,2*i+2),2*map[i]);
  }
  return out
}

export function sourceFile(root,id){
  const files=fs.readdirSync(root,{recursive:true});
  const file=files.find(k=>k.includes(id)&&k.endsWith('.fbx'));
  if(!file)throw Error('Missing '+id+' FBX in '+root);
  return root+'/'+file
}
