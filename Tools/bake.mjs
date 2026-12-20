// Offline content build. The generated data is checked in for UE packaging.
import fs from 'node:fs';
import * as T from '../Match/public/lib/three.js';
import {GLTFLoader} from '../Match/public/lib/GLTFLoader.js';
import {city,fleet} from '../Match/public/city.mjs';
import {rooftopTrees} from '../Match/public/roof-club.mjs';
import {deckTrees} from '../Match/public/pool-terrace.mjs';
import {watersideTrees} from '../Match/public/keys.mjs';
import {gardenTrees} from '../Match/public/square.mjs';
import {plantingPlan} from '../Match/public/border.mjs';
import {strandTrees} from '../Match/public/headland.mjs';
import {gear,handling,COMET_SPEED,COMET_GRAVITY} from '../Match/public/sim.mjs';
import {frag} from '../Match/public/frags.mjs';
import {refillPair} from '../Match/public/orbs.mjs';
import {fittedMotor,plate} from '../Match/public/motors.mjs';
import {finishStrada} from '../Match/public/strada.mjs';
import {piece,blaster,propSizes,fit} from '../Match/public/objects.mjs';
import {prepareBody,newBody,pose,poseHands} from '../Match/public/actors.mjs';
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1}); // copy the original JPEG bytes below
const folder='Content/City/',art='Content/ArtSources/';
for(const d of [folder,art])fs.mkdirSync(d,{recursive:true});
const load=async(n,output=n)=>{
  const b=fs.readFileSync('Match/public/art/'+n+'.glb');
  const o=20+b.readUInt32LE(12),doc=JSON.parse(b.subarray(20,o));
  const mat=doc.materials?.find(m=>m.pbrMetallicRoughness?.baseColorTexture);
  if(mat&&!process.argv.includes('--plates')&&!process.argv.includes('--strada')){
    for(const [suffix,tex] of [['',mat.pbrMetallicRoughness.baseColorTexture],['_n',mat.normalTexture],['_orm',mat.pbrMetallicRoughness.metallicRoughnessTexture]]){
      if(!tex)continue;
      const image=doc.images[doc.textures[tex.index].source];
      const {byteOffset=0,byteLength}=doc.bufferViews[image.bufferView];
      fs.writeFileSync(art+output+suffix+'.jpg',b.subarray(o+8+byteOffset,o+8+byteOffset+byteLength))
    }
  }
  return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'')).scene
};
const round=(n)=>Math.round(n*10000)/10000;
const meshKeys=[];
function bake(name,root,texture='',flip=true){
  root.updateMatrixWorld(true);
  root.traverse(o=>{if(o.skeleton)o.skeleton.update()});
  const groups=new Map();
  root.traverse(o=>{
    if(!o.isMesh)return;
    const g=o.geometry,uv=g.attributes.uv,mat=o.material;
    const pos=new T.Vector3(),base=mat.color.getHexString();
    // The distant single-draw body stores one flat colour per triangle.
    // Unreal reserves vertex colours for vehicle wear so split by finish.
    if(g.attributes.color && /^v\d+$/.test(name)){
      const palette=g.attributes.color,cache=new Map();
      for(let j=0;j<g.index.count;j++){
        const i=g.index.getX(j);
        const color=new T.Color().fromBufferAttribute(palette,i).getHexString();
        if(!groups.has(color))groups.set(color,[color,[],[]]);
        const [,verts,indices]=groups.get(color);
        if(!cache.has(i)){
          o.getVertexPosition(i,pos).applyMatrix4(o.matrixWorld);
          cache.set(i,verts.length/3);
          verts.push(round(pos.z*100),round(-pos.x*100),round(pos.y*100))
        }
        indices.push(cache.get(i))
      }
      return
    }
    const motor=name.startsWith('motor'),key=motor?base+mat.name:base;
    if(!groups.has(key))groups.set(key,motor?[base,[],[],[],mat.map?name+'.jpg':'',mat.name]:texture?[base,[],[],[],texture+'.jpg']:[base,[],[]]);
    const [,verts,indices,coords,jpeg]=groups.get(key),start=verts.length/3;
    for(let j=0;j<g.attributes.position.count;j++){
      o.getVertexPosition(j,pos).applyMatrix4(o.matrixWorld);
      // UE is left handed in centimetres. Web models face +Z except the held props.
      verts.push(round(pos.z*(flip?100:-100)),round(pos.x*(flip?-100:100)),round(pos.y*100));
      if(jpeg)coords.push(round(uv.getX(j)),round(uv.getY(j)))
    }
    for(let i=0;i<(g.index?.count||g.attributes.position.count);i++)indices.push(start+(g.index?g.index.getX(i):i))
  });
  const t=name==='vector'?3:/^motor[0-6]$/.test(name)?Number(name.slice(5)):-1;
  if(t>=0){
    // Use the same fitted tailgate as WebGL. UE derives UVs and serials
    // from the registration section and the live vehicle ID.
    const panel=plate(root,t);
    if(!panel)throw Error('Missing rear panel on '+name);
    const xyz=panel.attributes.position,verts=[];
    for(let j=0;j<xyz.count;j++)
      verts.push(round(100*xyz.getZ(j)),round(-100*xyz.getX(j)),round(100*xyz.getY(j)));
    groups.set('serial',['ffffff',verts,[...panel.index.array],[],'','registration']);
  }
  if(process.argv.includes('--plates')||process.argv.includes('--strada')){
    const old=JSON.parse(fs.readFileSync(folder+name+'.json'));
    const original=old.filter(s=>s[5]!=='registration').map(s=>name==='motor0'?s.slice(0,6):s);
    if(JSON.stringify(original)!==JSON.stringify([...groups.values()].slice(0,-1)))
      throw Error('Vehicle has changed outside the registration plate: '+name);
  }
  if(name==='motor0'){
    const body=root.children[0],patch=[];
    if(body.userData.axle||body.material.name!=='MAT_Motor')throw Error('Unexpected Strada body order');
    finishStrada(body.geometry,patch);
    if(!patch.length)throw Error('Missing shoulder normals');
    groups.values().next().value.push(patch);
  }
  fs.writeFileSync(folder+name+'.json',JSON.stringify([...groups.values()]));meshKeys.push(name)
}
if(process.argv.includes('--strada')){
  bake('motor0',fittedMotor(await load('motor0'),0));
  process.exit(0)
}
if(process.argv.includes('--plates')){
  for(let t=0;t<7;t++){
    const key=t===3?'vector':'motor'+t;
    bake(key,fittedMotor(await load(key),t),t===3?key:'');
  }
  process.exit(0)
}
const trafficOnly=process.argv.includes('--traffic');
for(let t=0;t<(trafficOnly?9:fleet.length);t++){
  const m=fleet[t],key='v'+t;bake(key,fit((await load(key)).children[0],[m[5],m[7],m[6]]),t<9?key:'')
  if(t!==3)bake('motor'+t,fittedMotor(await load('motor'+t),t))
}
bake('vector',fittedMotor(await load('vector'),3),'vector');
if(trafficOnly)process.exit(0);
bake('refill',refillPair());
for(let t=0;t<gear.length;t++){
  const name='g'+t;
  bake(name,blaster(t,await load('kit'+t,name)),name,false)
}
const shield=new T.Group(),pad=new T.Group(),smoke=new T.Group();
piece(shield,'fc5a38',0,.975,0,1,1.95,1);
piece(shield,'232c39',0,1.53,0,1.02,.2,1.02);
piece(pad,'23334b',0,0,0,3.55,.2,3.55);
for(let i=-1;i<=1;i++)piece(pad,'4fffd2',0,.12,i*.76,2.55,.04,.34);
piece(smoke,'555662',0,0,0,1,1,1,new T.IcosahedronGeometry(.5,1));
bake('barricade',shield);bake('pad',pad);bake('smoke',smoke);
for(let [key,size] of Object.entries(propSizes))bake(key,fit((await load(key)).children[0],size),key);
const source=prepareBody((await load('male','runner')).children[0]);
const avatar=newBody(source);
const hands=newBody(source,true);
poseHands(hands,0,false);bake('hands',hands,'runner');
poseHands(hands,1,false);bake('reloadHands',hands,'runner');
bake('rider',pose(avatar,{ride:true}),'runner');
bake('crouching',pose(avatar,{duck:1}),'runner');
bake('sliding',pose(avatar,{slide:true}),'runner');
bake('jumping',pose(avatar,{jump:true,speed:3.8,phase:.75}),'runner');
bake('falling',pose(avatar,{jump:true,speed:2.8,phase:3.6,vy:-5}),'runner');
bake('landing',pose(avatar,{land:1}),'runner');
bake('flinch',pose(avatar,{hurt:1}),'runner');
bake('sprinting',pose(avatar,{speed:6.6,phase:2.2}),'runner');
for(let i=0;i<9;i++)bake('runner'+i,pose(avatar,{speed:i?6:0,phase:(i-1)*Math.PI/4}),'runner');
const {solids,boxes,palms,props,signs,items,refills,pads}=city(true);
fs.writeFileSync(folder+'PortSol.json',JSON.stringify({solids,boxes,palms,props,signs,items,refills,pads,gear,handling,fleet,meshKeys,frag,comet:{speed:COMET_SPEED,gravity:COMET_GRAVITY},coast:[...strandTrees(),...rooftopTrees(),...gardenTrees(),...deckTrees(),...watersideTrees()],planting:plantingPlan({boxes})},(k,v)=>typeof v==='number'?round(v):v));
console.log(meshKeys.length,'meshes,',props.length,'props,',boxes.length,'instances')
