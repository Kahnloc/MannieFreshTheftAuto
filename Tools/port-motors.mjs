// Port Sol vehicle import. Run with the nine unmodified source GLBs from
// the Meshy source archive. The raw files are never served by the game.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import * as T from '../Match/public/lib/three.js';
import {readModel} from './motor-asset.mjs';
import {fleet} from '../Match/public/city.mjs';
import {compact,pack} from './traffic-lod.mjs';
const sharp=createRequire(import.meta.url)('sharp');
const manifest=JSON.parse(fs.readFileSync(new URL('./port-motors.json',import.meta.url)));
const raw=process.argv[2]||'.work/gear18',out=process.argv[3]||'Match/public/art';
fs.mkdirSync(path.join(out,'mobile'),{recursive:true});

// Measurements from the aligned scans, in metres. Each pair is the front
// or rear axle's longitudinal offset, ground radius and half track.
const axles=[
  [[1.415,.38,.773],[-1.251,.38,.773]],
  [[1.589,.443,.836],[-1.342,.443,.836]],
  [[1.431,.357,.734],[-1.216,.357,.734]],
  [[1.181,.38,.733],[-1.359,.391,.733]],
  [[1.837,.437,.809],[-1.494,.445,.793]],
  [[1.79,.355,.798],[-1.565,.355,.705]],
  [[1.167,.362,.712],[-1.283,.362,.712]],
  [[.741,.319,0],[-.743,.317,0]],
  [[.827,.348,0],[-.826,.349,0]]
];
function readImage(b){
  const end=20+b.readUInt32LE(12),g=JSON.parse(b.toString('utf8',20,end));
  if(g.images.length!==1||g.meshes.length!==1||g.meshes[0].primitives.length!==1)throw Error('Unexpected source');
  const {byteOffset=0,byteLength}=g.bufferViews[g.images[0].bufferView];
  return b.subarray(end+8+byteOffset,end+8+byteOffset+byteLength)
}

// Topological adjacency is independent of the texture islands. Join by
// position for connectivity only, preserving the original vertex splits.
function islands(points,indices){
  const parent=points.map((_,i)=>i),seen=new Map();
  function root(i){
    while(i!==parent[i])i=parent[i]=parent[parent[i]];
    return i
  }
  for(const [i,v] of points.entries()){
    const key=v.toArray().map(q=>q.toFixed(4)).join(',');
    if(seen.has(key))parent[i]=seen.get(key);else seen.set(key,i)
  }
  for(let i=0;i<indices.length;i+=3){
    for(let j=1;j<3;j++)parent[root(indices[i+j])]=root(indices[i])
  }
  const groups=new Map();
  for(let i=0;i<points.length;i++){
    const k=root(i);
    if(!groups.has(k))groups.set(k,{indices:[],count:0,bounds:new T.Box3()});
    const region=groups.get(k);region.count++;region.bounds.expandByPoint(points[i])
  }
  for(let i=0;i<indices.length;i+=3)groups.get(root(indices[i])).indices.push(indices[i],indices[i+1],indices[i+2]);
  return [...groups.values()].sort((a,b)=>b.count-a.count)
}

async function extract(t){
  const file=path.join(raw,'motor'+t+'.glb'),bytes=fs.readFileSync(file);
  if(createHash('sha256').update(bytes).digest('hex')!==manifest[t].sha256||manifest[t].name!==fleet[t][0])throw Error('Unexpected source for '+t);
  const model=await readModel(file);
  if(t===7)model.rotation.y+=Math.PI/2;
  model.updateMatrixWorld();
  const mesh=model.children[0],g=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  const [w,l,h]=fleet[t].slice(5,8);
  g.computeBoundingBox();
  const c=g.boundingBox.getCenter(new T.Vector3()),s=g.boundingBox.getSize(new T.Vector3());
  g.translate(-c.x,-g.boundingBox.min.y,-c.z).scale(w/s.x,h/s.y,l/s.z);
  const {position,normal,uv}=g.attributes;
  const points=Array.from({length:position.count},(_,i)=>new T.Vector3().fromBufferAttribute(position,i));
  const sections=new Map([['SM_Body',[]]]);
  function assign(name,tri){
    if(!sections.has(name))sections.set(name,[]);
    const bucket=sections.get(name);
    for(const i of tri)bucket.push(i)
  }
  for(const [id,group] of islands(points,g.index.array).entries()){
    const p=group.bounds.getCenter(new T.Vector3());
    const front=p.z>0,side=p.x>0?'L':'R';
    const [z,r,x]=axles[t][front?0:1];
    const axle='wheel_'+(front?'F':'R')+(t<7?side:'');
    if(t<7){
      // Including the separately modelled rear rim on the hatchback.
      const wheel=Math.abs(p.z-z)<.06&&Math.abs(p.y-r)<.072&&Math.abs(Math.abs(p.x)-x)<.14;
      assign(wheel?axle:'SM_Body',group.indices)
    }else if(t===8){
      const wheel=[1,2,3,11,13,20,68].includes(id);
      assign(wheel?axle:'SM_Body',group.indices)
    }else if(id===0||id===1){
      // On the Velo the fork and swingarm are welded to the wheels.
      // Keep them on the chassis. Split at the inner face of each hub.
      const a=group.indices,q=new T.Vector3();
      for(let j=0;j<a.length;j+=3){
        q.copy(points[a[j]]).add(points[a[j+1]]).add(points[a[j+2]]).multiplyScalar(1/3);
        const f=q.z>0,d=Math.hypot(q.z-(f?.741:-.745),q.y-(f?.318:.323));
        const contact=d<(f?.326:.328)&&Math.abs(q.x)<(f?.081:.085);
        assign(contact?f?'wheel_F':'wheel_R':'SM_Body',a.slice(j,j+3))
      }
    }else assign(id===27?'wheel_F':id===9?'wheel_R':'SM_Body',group.indices)
  }
  if(sections.size!==(t<7?5:3))throw Error('Missing axle '+t);
  const data={pos:position.array,norm:normal.array,uv:uv.array};
  const parts=new Map();
  for(const [id,indices] of sections)parts.set(id,compact(data,indices,1));
  return {parts,image:readImage(bytes)}
}

// Put a narrow strip of material swatches above the original UV island
// area, shared by the spoke repairs, wheel wells, glass and tail lenses.
const chips=['#181a1f','#343e4b','#495463','#949ca3','#c6130e','#dfe8ef'];
async function atlas(image,size,quality){
  const border=size/64,pixels=Buffer.alloc(size*border*3);
  for(let x=0;x<size;x++)for(let y=0;y<border;y++){
    pixels.writeUIntBE(parseInt(chips[Math.floor(x*chips.length/size)].slice(1),16),3*(y*size+x),3)
  }
  return sharp(image).resize(size,size-border,{fit:'fill'}).extend({top:border,bottom:0,left:0,right:0,background:'#111'})
    .composite([{input:pixels,raw:{width:size,height:border,channels:3},top:0,left:0}])
    .jpeg({quality,chromaSubsampling:quality>90?'4:4:4':'4:2:0'}).toBuffer()
}
function merge(parts){
  const pos=[],norm=[],uv=[],index=[];
  for(const m of parts){
    const offset=pos.length/3;
    for(const i of m.index)index.push(i+offset);
    for(const [a,b] of [[pos,m.pos],[norm,m.norm],[uv,m.uv]])for(const v of b)a.push(v)
  }
  return {pos:Float32Array.from(pos),norm:Float32Array.from(norm),uv:Float32Array.from(uv),index:Uint32Array.from(index)}
}
function tune(p,t,key){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(p.pos,3));
  geo.setAttribute('normal',new T.BufferAttribute(p.norm,3));
  geo.computeBoundingBox();
  if(key!=='SM_Body'){
    const b=geo.boundingBox,c=b.getCenter(new T.Vector3()),d=b.getSize(new T.Vector3());
    const [z,r,track]=axles[t][key[6]==='F'?0:1];
    if(d.y<.45||d.z<.45||Math.abs(z-c.z)>.08)throw Error('Wrong wheel '+key);
    geo.translate(-c.x,-c.y,-c.z).scale(1,2*r/d.y,2*r/d.z).translate((key.endsWith('L')?1:-1)*track,r,z)
  }
  for(let j=1;j<p.uv.length;j+=2)p.uv[j]=(1+p.uv[j]*63)/64;
  return p
}
function repair(t,key,distant){
  const parts=[];
  function add(g,slot){
    const {position,normal}=g.attributes,uv=new Float32Array(position.count*2);
    for(let i=0;i<position.count;i++){uv[2*i]=(slot+.5)/chips.length;uv[2*i+1]=1/128}
    parts.push({pos:position.array,norm:normal.array,uv,index:g.index.array})
  }
  const box=(w,h,l,x,y,z,slot)=>add(new T.BoxGeometry(w,h,l).translate(x,y,z),slot);
  if(key==='SM_Body'&&t<7){
    // Recess the backs of the open wheel arches. This also stops light
    // passing through the lifted SUV and pickup when seen in profile.
    for(const [z,r,x] of axles[t])for(const sign of [-1,1]){
      const depth=t===3?.27:.206;
      add(new T.CylinderGeometry(r*1.19,r*1.19,.04,16).rotateZ(Math.PI/2)
        .translate(sign*(x-depth),1.38*r,z),0)
    }
    if(t===1||t===4){
      box(1.12,.22,3.72,0,.458,.1,0);
      for(const [z,r] of axles[t])box(1.55,.093,.112,0,r,z,2)
    }
    // The front door glass is open in two scans. Inset the lower
    // sill and rake the upper edge to follow each A-pillar.
    if(t===5||t===1)for(const sign of [-1,1]){
      const corners=t===5?[[.819,1.174,.71],[.819,1.174,1.774],[.751,1.915,1.262],[.751,1.915,.709]]:
        [[.812,1.289,-.55],[.812,1.289,.849],[.665,1.814,.347],[.665,1.814,-.55]];
      const pane=new T.BufferGeometry();
      pane.setAttribute('position',new T.Float32BufferAttribute(corners.flatMap(([x,y,z])=>[sign*x,y,z]),3));
      pane.setIndex(sign===1?[0,2,1,0,3,2]:[0,1,2,0,2,3]);
      pane.computeVertexNormals();add(pane,1);
    }
  }
  if(key==='SM_Body'&&t>=7){
    const rear=t===7?[.166,.032,.048,.946,-.936]:[.112,.038,.046,.659,-1.015];
    const [w,h,l,y,z]=rear;
    box(w+.022,h+.015,l,0,y,z+.009,0);
    box(w,h,l,0,y,z-.008,4)
  }
  if(key!=='SM_Body'&&t===8){
    const [z,r]=axles[t][key==='wheel_F'?0:1];
    // The generator left disconnected brake discs inside both tyres.
    const count=distant?10:20;
    for(let i=0;i<count;i++){
      const a=2*Math.PI*i/count,side=i%2?1:-1;
      const start=new T.Vector3(side*.024,r+.055*Math.cos(a),z+.055*Math.sin(a));
      const end=new T.Vector3(0,r+.247*Math.cos(a+side*.29),z+.247*Math.sin(a+side*.29));
      const dir=end.clone().sub(start),middle=start.addScaledVector(dir,.5);
      const bar=new T.CylinderGeometry(.006,.011,dir.length(),distant?3:6,1,true);
      bar.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
      add(bar.translate(middle.x,middle.y,middle.z),2)
    }
    add(new T.CylinderGeometry(.064,.064,.141,12).rotateZ(Math.PI/2).translate(0,r,z),2)
  }
  return parts
}

for(const t of manifest.keys()){
  const {image,parts}=await extract(t),name=fleet[t][0],key=t===3?'vector':'motor'+t;
  const tris=[...parts.values()].reduce((a,p)=>a+p.index.length/3,0);
  const audit=[];
  for(const [target,edge,q,file] of [[tris,2048,93,key],[t>=7?11350:9700,896,87,'mobile/'+key],[t>=7?4700:3850,512,81,'v'+t]]){
    const far=file==='v'+t,combined=new Map();
    for(const [id,p] of parts){
      const lod=tune(compact(p,p.index,target/tris),t,id);
      combined.set(id,merge([lod,...repair(t,id,far)]))
    }
    const final=far?new Map([['SM_Traffic_LOD2',merge(combined.values())]]):combined;
    const bytes=pack(final,await atlas(image,edge,q),name,far);
    fs.writeFileSync(path.join(out,file+'.glb'),bytes);
    audit.push([file,[...final.values()].reduce((n,g)=>n+g.index.length/3,0),bytes.length])
  }
  console.log(name,JSON.stringify(audit))
}
