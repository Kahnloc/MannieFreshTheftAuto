// Reduce the game's six existing outfits for the glazed upper floors.
// Preserve UVs across outfit seams. All glazed rooms share one texture
// and one indexed mesh section. The court still uses vertex colors.
const fs=require('node:fs'),assert=require('node:assert/strict'),sharp=require('sharp');
const doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],accessors:[],bufferViews:[]};
let size=0;
const pieces=[],portraits=[];
const {pathToFileURL}=require('node:url');
const path=require('node:path');
let opt;
function attribute(data,type,edge={}){
  const view=doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:data.byteLength})-1;
  const aligned=Buffer.alloc((data.byteLength+3)&~3);
  Buffer.from(data.buffer).copy(aligned);pieces.push(aligned);size+=aligned.length;
  return doc.accessors.push({bufferView:view,componentType:data instanceof Uint16Array?5123:data instanceof Uint8Array?5121:5126,
    count:data.length/({VEC2:2,VEC3:3,VEC4:4,SCALAR:1}[type]),type,...edge})-1
}
async function guest(slot,T,{rest,newBody,pose}){
  const glb=fs.readFileSync('Match/public/art/cast'+slot+'.glb');
  const end=20+glb.readUInt32LE(12),src=JSON.parse(glb.toString('utf8',20,end)),draw=src.meshes[0].primitives[0];
  function bytes(id){
    const section=src.bufferViews[id],p=end+8+(section.byteOffset||0);
    assert(!section.byteStride);
    return glb.subarray(p,p+section.byteLength)
  }
  function field(name){
    const a=src.accessors[name==='index'?draw.indices:draw.attributes[name]];
    assert(!a.byteOffset&&!a.normalized);
    const Ctor={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    const data=bytes(a.bufferView);
    return new T.BufferAttribute(new Ctor(data.buffer,data.byteOffset,data.length/Ctor.BYTES_PER_ELEMENT),
      {VEC2:2,VEC3:3,VEC4:4,SCALAR:1}[a.type])
  }
  const geo=new T.BufferGeometry(),uv=field('TEXCOORD_0'),idx=field('index').array;
  geo.setAttribute('position',field('POSITION'));
  geo.setAttribute('skinIndex',field('JOINTS_0'));
  geo.setAttribute('skinWeight',field('WEIGHTS_0'));
  const {handTones,fitGuestHands}=await import('../Match/public/visitor-hands.mjs');
  const pos=geo.attributes.position.array,fabric=field('_FABRIC').array;
  fitGuestHands(pos,uv.array,fabric,field('_CAVITY').array);
  const body=pose(newBody({geo,material:new T.MeshBasicMaterial()}),{clock:slot*.45,phase:slot*1.7});
  const bones=body.skeleton.bones;
  bones[1].rotation.set(.045*(slot-2),.28*Math.cos(slot*3.2),.043*Math.sin(slot));
  for(const side of [-1,1]){
    const i=side<0?2:8;
    const gesture=slot%3!==2&&side===(slot%2?1:-1);
    const shoulder=rest[i].clone().sub(rest[0]).applyQuaternion(bones[0].quaternion).add(bones[0].position);
    const upper=new T.Vector3(side*.10,-.31,gesture?.046:-.037).normalize();
    const fore=new T.Vector3(side*(gesture?-.11:.011),gesture?.128:-.236,gesture?.202:.115).normalize();
    const axis=new T.Vector3(side,0,0);
    bones[i].position.copy(shoulder);
    bones[i].quaternion.setFromUnitVectors(axis,upper);
    bones[i+1].position.copy(shoulder).addScaledVector(upper,.311);
    bones[i+1].quaternion.setFromUnitVectors(axis,fore);
    bones[i+2].position.copy(bones[i+1].position).addScaledVector(fore,.244);
    bones[i+2].quaternion.copy(bones[i+1].quaternion)
  }
  body.updateMatrixWorld(true);body.skeleton.update();
  const {data,info}=await sharp(bytes(src.images[0].bufferView)).removeAlpha().raw().toBuffer({resolveWithObject:true});
  assert.equal(info.channels,3);
  const tone=handTones[slot];
  portraits.push({source:Buffer.from(bytes(src.images[0].bufferView)),tone});
  const [indices]=opt.simplifyWithAttributes(idx,pos,3,uv.array,2,[.48,.48],null,6300*3,.014,
    ['Prune','PreserveFolds']);
  const [remap,n]=opt.compactMesh(indices);
  const p=new T.Vector3(),positions=new Float32Array(3*n),colors=new Uint8Array(4*n),tex=new Float32Array(2*n);
  const offsetX=(slot%3)*682,offsetY=Math.floor(slot/3)*1024;
  let base=Infinity;
  for(let i=0;i<remap.length;i++){
    const id=remap[i];if(id>=n)continue;
    body.getVertexPosition(i,p);p.toArray(positions,id*3);
    base=Math.min(base,positions[id*3+1]);
    const u=T.MathUtils.clamp(uv.getX(i),0,1),v=T.MathUtils.clamp(uv.getY(i),0,1);
    const hand=Math.abs(pos[i*3])>.60&&u===.5&&v===.5;
    tex[2*id]=(offsetX+8+666*u)/2048;
    tex[2*id+1]=1-(offsetY+(hand?996:8+944*v))/2048;
    const x=Math.round(u*(info.width-1)),y=Math.round(v*(info.height-1));
    for(let k=0;k<3;k++){
      const c=(hand?tone[k]:data[(info.width*y+x)*3+k])/255;
      colors[id*4+k]=Math.round(255*(c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4)))
    }
    colors[id*4+3]=255
  }
  for(let i=0;i<n;i++)positions[3*i+1]-=base;
  const bounds=new T.Box3().setFromArray(Float32Array.from(positions));
  assert(bounds.min.y===0&&bounds.max.y>1.6&&bounds.max.y<2&&n<65536);
  const attributes={POSITION:attribute(Float32Array.from(positions),'VEC3',{min:bounds.min.toArray(),max:bounds.max.toArray()}),
    TEXCOORD_0:attribute(tex,'VEC2'),COLOR_0:attribute(Uint8Array.from(colors),'VEC4',{normalized:true})};
  doc.meshes.push({primitives:[{attributes,indices:attribute(Uint16Array.from(indices),'SCALAR')}]});
  doc.nodes.push({name:'guest'+slot,mesh:slot});doc.scenes[0].nodes.push(slot);
  console.log(slot,n,indices.length/3,bounds.max.y)
}
async function bake(){
  const T=await import('../Match/public/lib/three.js'),actors=await import('../Match/public/actors.mjs');
  ({MeshoptSimplifier:opt}=await import(process.env.MESHOPT_PATH?
    pathToFileURL(path.resolve(process.env.MESHOPT_PATH)).href:'meshoptimizer'));
  await opt.ready;
  for(let i=0;i<6;i++)await guest(i,T,actors);
  // Copy edge texels to protect the UV islands as the texture minifies.
  // Reserve the strip below each tile for the fitted hand swatch.
  const layers=[];
  for(const [i,{source,tone}] of portraits.entries()){
    const left=(i%3)*682,top=Math.floor(i/3)*1024;
    const input=await sharp(source).removeAlpha().resize(666,944,{fit:'fill'})
      .extend({left:8,right:8,top:8,bottom:8,extendWith:'copy'}).png().toBuffer();
    const [r,g,b]=tone;
    layers.push({input,left,top},{input:{create:{width:682,height:64,channels:3,background:{r,g,b}}},left,top:top+960})
  }
  const atlas=await sharp({create:{width:2048,height:2048,channels:3,background:'#402e22'}})
    .composite(layers).png().toBuffer();
  for(const [dir,width] of [['',2048],['mobile/',1024]]){
    await sharp(atlas).resize(width).jpeg({quality:93,chromaSubsampling:'4:4:4'})
      .toFile('Match/public/art/'+dir+'lounge-guests.jpg');
  }
  doc.buffers=[{byteLength:size}];
  const text=JSON.stringify(doc);
  const json=Buffer.from(text.padEnd((text.length+3)&~3,' '));
  const header=Buffer.alloc(20),tail=Buffer.alloc(8);
  header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+size+json.length,8);
  header.writeUInt32LE(json.length,12);header.write('JSON',16);
  tail.writeUInt32LE(size);tail.write('BIN',4);
  fs.writeFileSync('Match/public/art/terrace-guests.glb',Buffer.concat([header,json,tail,...pieces]))
}
bake().catch(e=>{console.error(e);process.exitCode=1})
