// Offline preparation for the Port Sol cast. Node 24 + sharp.
// Input: the web directory of ffunch/vrm-avatar-maker at
// 1435345c66da752e0e7a3b6cbae2c09bb1766c98. Art is CC0, tools are MIT.
// The shipped game loads only the fitted, clothed meshes and atlases.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {rest} from '../Match/public/actors.mjs';
import * as T from '../Match/public/lib/three.js';
const sharp=createRequire(import.meta.url)('sharp');
const root=path.resolve(process.argv[2]||'.work/look08/web'),out='Match/public/art/';
const data=path.join(root,'assets');
function moduleFile(name,hash){
  const code=fs.readFileSync(path.join(root,'lib',name),'utf8').replaceAll('\r\n','\n');
  if(createHash('sha256').update(code).digest('hex')!==hash)throw new Error('Use the pinned '+name);
  return code
}
const url=code=>'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
const rigModule=url(moduleFile('vrm-export.js','6cfea3e630f5b7bbae314fc29b3520cb2f6de75e004184a40452d5ee8fead3c7')
  .replace('from "three"','from "'+new URL('../Match/public/lib/three.js',import.meta.url).href+'"'));
const coreModule=url(moduleFile('avatar-core.js','5aa5b5d34375073240333e5a4ee4bf2a90084350242b76d744e57592ee406efc')
  .replace('./vrm-export.js',rigModule).replace('await fetch(url)','new Response(await readFile(url))')+
  '\nimport {readFile} from "node:fs/promises";');
const {loadBase,morphBody,loadItem,fitItem,visibleBodyIndices}=await import(coreModule);
const {fitRig,tPose,skinPositions,smoothNormals}=await import(rigModule);
const base=await loadBase(data+path.sep);
await base.loadMore();

const cast=[
  // Body age, build and facial variation are independent of gameplay stats.
  {name:'Cruz',male:true,shape:[.51,.84,.61],mix:[.62,.2,.18],skin:'caucasian',hair:'short04',glasses:'spamrakuen_sagerfrogs_glasses_02',eyes:'brown',suit:'male_casualsuit05',shoes:'shoes03',brow:'eyebrow001',face:{chinWidth:.28,cheekbones:.29,noseHump:.22,mouthWidth:.09,eyeSize:-.09}},
  {name:'Jade',shape:[.5,.64,.47],mix:[.23,.02,.75],skin:'asian',hair:'ponytail01',eyes:'brown',suit:'male_casualsuit01',shoes:'shoes05',brow:'eyebrow003',face:{cheekbones:.27,chinWidth:-.18,lips:.18,noseSize:-.13}},
  {name:'Miles',male:true,shape:[.53,.89,.65],mix:[.05,.91,.04],skin:'african',hair:'short04',eyes:'brown',suit:'elvs_crude_t-shirt_male',bottom:'cortu_cargo_pants',shoes:'shoes05',brow:'eyebrow003',face:{chinWidth:.36,noseWidth:.13,lips:.13,headWidth:.17}},
  {name:'Rae',shape:[.49,.71,.51],mix:[.83,.12,.05],skin:'caucasian',hair:'toigo_inverted_bob',eyes:'bluegreen',suit:'female_casualsuit01',shoes:'shoes06',brow:'eyebrow007',face:{headWidth:-.14,noseSize:-.1,cheekbones:.28,lips:.13}},
  {name:'Stone',male:true,shape:[.67,.71,.56],mix:[.94,.04,.02],skin:'caucasian',hair:'short01',glasses:'spamrakuen_sagerfrogs_glasses_03',eyes:'brownlight',suit:'male_elegantsuit01',shoes:'shoes04',brow:'eyebrow002',face:{chinProminent:.24,noseHump:.3,noseWidth:-.14,headLength:.18}},
  {name:'Noa',shape:[.52,.77,.52],mix:[.18,.68,.14],skin:'african',hair:'braid01',eyes:'brown',suit:'male_casualsuit03',shoes:'shoes03',brow:'eyebrow005',face:{eyeSize:.07,headWidth:.07,noseWidth:.06,lips:.17}}
];
const vec=(a,i)=>new T.Vector3().fromArray(a,i*3);
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
function mapBone({name}){
  if(/^(eye_|head)/.test(name))return 1;
  if(!/_[lr]$/.test(name)||name.startsWith('clavicle'))return 0;
  const offset=name.endsWith('_r')?2:8;
  if(name.startsWith('upperarm'))return offset;
  if(name.startsWith('lowerarm'))return offset+1;
  if(name.startsWith('thigh'))return offset+3;
  if(name.startsWith('calf'))return offset+4;
  if(/^(foot|ball)/.test(name))return offset+5;
  return offset+2
}
const remap=base.rig.bones.map(mapBone);
function segment(t,x,y){
  let i=1;while(i<x.length-1&&t>x[i])i++;
  return y[i-1]+(y[i]-y[i-1])*(t-x[i-1])/(x[i]-x[i-1])
}
function fitRunner(bones,sole,top){
  // Align the source's shoulders, wrists, knees and soles to the shared IK
  // targets. Preserve facial detail and use real source skin weights.
  const height=[sole,bones[4].y,bones[3].y,bones[2].y,bones[15].y,bones[53].y,top];
  const target=[.009,.104,.49,.895,1.447,1.665,1.818];
  const anchors=[0,bones[15].x,bones[16].x,bones[17].x,bones[29].x];
  const width=.18/bones[15].x;
  const sz=clamp(width,.97,1.14);
  return pt=>{
    const y=segment(pt.y,height,target),s=pt.x<0?-1:1;
    const spread=segment(pt.y,height.slice(0,4),[bones[4].x*sz-.115,bones[4].x*sz-.115,bones[3].x*sz-.113,bones[2].x*sz-.101]);
    const arm=smooth(1.22,1.37,y)*(1-smooth(1.51,1.585,y));
    const x=Math.abs(pt.x);
    let u=x*sz-Math.max(0,spread)*smooth(0,.07,x)*(1-smooth(.74,1,y));
    const armX=segment(x,anchors,[0,.18,.49,.731,.823]);
    u+=(armX-u)*arm;
    const z=pt.z*sz+segment(pt.y,height,[-.079-bones[4].z*sz,-.079-bones[4].z*sz,
      -.036-bones[3].z*sz,-.045-bones[2].z*sz,-.068-bones[15].z*sz,-.055-bones[22].z*sz,-.055-bones[22].z*sz]);
    const side=clamp((u-.18)/.55)*arm;
    return new T.Vector3(s*u,y-.039*side,z+.018*side)
  }
}
// Bend the original MakeHuman digits before the small gameplay skeleton
// merges them into one hand joint. Rotate the full cross section along
// each curve so the fingertips retain thickness instead of tapering flat.
const fingers=['index','middle','ring','pinky','thumb'];
const digit=base.rig.bones.map(b=>fingers.findIndex(f=>b.name.startsWith(f+'_')));
function glove(point,skin,k){
  const side=Math.sign(point.x),pivot=rest[side>0?10:4];
  const u=Math.abs(point.x)-Math.abs(pivot.x);
  if(u<.024||Math.abs(point.y-pivot.y)>.135)return;
  const y=point.y-pivot.y,z=point.z-pivot.z;
  let small=0,ring=0,thumb=0,index=0;
  for(let j=0;j<4;j++){
    const i=4*k+j,w=skin.weights[i];
    switch(digit[skin.joints[i]]){
      case 0:index+=w;break;
      case 2:ring+=w;break;
      case 3:small+=w;break;
      case 4:thumb+=w;break;
    }
  }
  const start=.068-.006*small-.003*ring;
  const t=Math.max(0,u-start);
  const angle=t*(28+10*small+3*ring);
  const bend=smooth(.062,.123,u);
  const radius=.042+y+.432*Math.max(0,u-.087+.013*small);
  const x=u-t+radius*Math.sin(angle);
  const h=t>0?radius*Math.cos(angle)-.042:y;
  const tuck=smooth(.025,.085,u)*thumb;
  point.x=side*(Math.abs(pivot.x)+x+(u*.83-x)*tuck);
  point.y=pivot.y+h+(y*1.07-h)*tuck;
  point.z=pivot.z+z*(1-.144*bend)+bend*(.009+.007*ring+.006*small-.014*index)-.021*tuck
}
function weights(skin,i){
  const acc=new Map();
  for(let k=0;k<4;k++){
    let b=remap[skin.joints[i*4+k]],weight=skin.weights[i*4+k];
    if(weight)acc.set(b,(acc.get(b)||0)+weight)
  }
  const indices=[0,0,0,0],values=[0,0,0,0];
  const sum=[...acc.values()].reduce((s,v)=>s+v,0);
  let n=0;
  for(const [id,v] of acc){indices[n]=id;values[n++]=v/sum}
  if(!n)values[0]=1;
  return [indices,values]
}
const squares=[[0,0,1024],[1024,0,1024],[0,1024,1024],[1024,1024,512],[1536,1024,512],[1024,1536,512],[1536,1536,256],[1792,1536,256],[1536,1792,256],[1792,1792,256]];
async function makeAvatar(def,number){
  const [age,muscle,weight]=def.shape,[caucasian,african,asian]=def.mix;
  const current=morphBody(base,{gender:def.male?1:0,age,muscle,weight,race:{caucasian,african,asian}},undefined,def.face);
  const {heads,tails}=fitRig(base.rig,current),matrices=tPose(base.rig,heads,tails);
  const bones=heads.map((h,i)=>h.applyMatrix4(matrices[i]).divideScalar(base.unitsPerMeter));
  const slots=[def.suit,def.hair,def.shoes,def.beard||def.bottom,def.brow,'eyelashes01','low-poly','teeth_front',def.glasses];
  const parts=[];
  for(const [index,name] of slots.entries()){
    if(!name)continue;
    const item=await loadItem(base,name),skin=item.skin;
    const p=skinPositions(fitItem(item,current),skin.joints,skin.weights,matrices);
    const tex=name==='low-poly'?'eye_'+def.eyes+'.jpg':item.info.texture;
    parts.push({...item,tex,p,slot:index+1})
  }
  const body=skinPositions(current,base.joints,base.weights,matrices);
  const low=new T.Box3().setFromArray(parts.find(p=>p.slot===3).p).min.y/10;
  const top=new T.Box3().setFromArray(parts.find(p=>p.slot===2).p).max.y/10;
  const fit=fitRunner(bones,low,top);
  parts.unshift({...base.body,slot:0,skin:base,p:body,indices:visibleBodyIndices(base,parts),
    tex:'skin_'+(age>.61?'middleage':'young')+'_'+def.skin+'_'+(def.male?'male':'female')+'.jpg'});
  const packed={pos:[],norm:[],uv:[],joints:[],weights:[],fabric:[],indices:[]},layers=[];
  for(const part of parts){
    const {p,indices,source,slot,skin}=part,[left,up,size]=squares[slot];
    const image=sharp(path.join(data,'textures',part.tex)).resize(size-8,size-8,{fit:'fill'}).ensureAlpha();
    if(slot===2){
      const tints=[[.63,.51,.42],[.27,.28,.34],[.17,.16,.16],[.48,.34,.29],[1.06,1.01,1.01],[.66,.56,.5]];
      const tone=tints[number];
      image.linear([...tone,1],[0,0,0,0])
    }
    if(slot===9)image.modulate({saturation:.32,brightness:.75});
    if(slot===7)image.modulate({saturation:.46,brightness:.88});
    const input=await image.png().toBuffer();
    layers.push({input,left:left+4,top:up+4});
    const coords=new Float32Array(p.length);
    for(let k=0;k<p.length/3;k++){
      const v=fit(vec(p,k).multiplyScalar(.1));
      const u=Math.abs(v.x);
      if(slot===0)glove(v,skin,k);
      // Taper the long sleeves toward the cuff. Keep the covered skin
      // beneath the fabric and stretch only the glove collar, not the fingers.
      if(u>.56&&slot<=1&&number!==2&&number!==3){
        const blend=smooth(.56,.719,u),delta=number===0?.042:.033;
        const pivot=rest[v.x>0?10:4];
        if(slot===1){
          const fold=blend*(number===0?.28:number===1?.08:.19);
          v.y+=(pivot.y-v.y)*fold;v.z+=(pivot.z-v.z)*fold
        }
        v.x-=Math.sign(v.x)*delta*blend*(slot===1?1:1-smooth(.731,.785,u))
      }
      if(slot===3&&v.y>.123){
        // Reduce the sock opening under the jeans.
        const inset=smooth(.123,.175,v.y)*.29;
        v.x+=(.115*Math.sign(v.x)-v.x)*inset;v.z+=(-.079-v.z)*inset
      }
      if(slot===2&&number===2)v.y-=smooth(1.7,1.82,v.y)*.026;
      if(slot===0&&v.y>1.68&&number===2)v.y-=smooth(1.7,1.82,v.y)*.026;
      if(number===2){
        // Keep the tee outside its separate cargo waistband through a hip bend.
        const hem=1-smooth(.92,1.09,v.y);
        if(slot===1){v.x*=1.04+.14*hem;v.z+=(v.z+.055)*(.035+.26*hem);v.y-=.019*hem}
        if(slot===4){v.x*=1-.10*smooth(.82,.97,v.y);v.z-=(v.z+.055)*.15*smooth(.82,.97,v.y)}
      }
      v.toArray(coords,k*3)
    }
    const normals=smoothNormals(coords,source,indices),seen=new Map();
    for(const j of indices){
      if(!seen.has(j)){
        const v=source[j],i=packed.pos.length/3;
        seen.set(j,i);
        const [ids,weights4]=weights(skin,v);
        packed.joints.push(...ids);packed.weights.push(...weights4);
        packed.pos.push(...coords.subarray(v*3,v*3+3));
        packed.norm.push(...normals.subarray(v*3,v*3+3));
        packed.uv.push((left+4+clamp(part.uv[j*2])*(size-8))/2048,(up+4+(1-clamp(part.uv[j*2+1]))*(size-8))/2048);
        packed.fabric.push(slot===1?1:slot===4&&def.bottom?.85:slot===3?.52:slot===0?0:slot===7?-.95:slot===9?-1.4:slot===2?-.5:-.38)
      }
      packed.indices.push(seen.get(j))
    }
  }
  packed.ao=occlusion(packed);
  const atlas=await sharp({create:{width:2048,height:2048,channels:4,background:'#0000'}}).composite(layers).png().toBuffer();
  for(const mobile of [false,true]){
    const map=await sharp(atlas).resize(mobile?1024:2048).webp({quality:mobile?84:90,alphaQuality:90}).toBuffer();
    const asset=glb(packed,map,def.name);
    fs.writeFileSync(out+(mobile?'mobile/':'')+'cast'+number+'.glb',asset);
    if(!mobile)console.log(def.name,packed.pos.length/3,'vertices',packed.indices.length/3,'triangles',Math.round(asset.length/1024),'KiB')
  }
}


// Orthographic visibility bake on the clothed mesh. Weight visibility by
// the local surface normal so folds, collars and eye sockets retain depth.
function occlusion(p){
  const n=p.pos.length/3,visible=new Float32Array(n),sum=new Float32Array(n);
  const res=640,depth=new Float32Array(res*res),x=new Float32Array(n),y=new Float32Array(n),z=new Float32Array(n);
  for(let sample=0;sample<52;sample++){
    const dy=(sample+.5)/26-1,t=sample*2.399963,side=Math.sqrt(1-dy*dy);
    const c=Math.cos(t),s=Math.sin(t),dx=side*c,dz=side*s;
    depth.fill(-10);
    for(let i=0;i<n;i++){
      const u=p.pos[3*i],v=p.pos[3*i+1]-.89,w=p.pos[3*i+2];
      x[i]=320+296*(s*u-c*w);
      y[i]=320+296*(v*side-(u*c+w*s)*dy);
      z[i]=u*dx+v*dy+w*dz;
    }
    for(let j=0;j<p.indices.length;j+=3){
      const a=p.indices[j],b=p.indices[j+1],d=p.indices[j+2];
      if(p.fabric[a]<0)continue;
      const l=Math.max(0,Math.ceil(Math.min(x[a],x[b],x[d]))),r=Math.min(res-1,Math.max(x[a],x[b],x[d]));
      const top=Math.max(0,Math.ceil(Math.min(y[a],y[b],y[d]))),low=Math.min(res-1,Math.max(y[a],y[b],y[d]));
      const ax=x[b]-x[a],ay=y[b]-y[a],bx=x[d]-x[a],by=y[d]-y[a],det=ax*by-bx*ay;
      if(Math.abs(det)<.00001)continue;
      for(let row=top;row<=low;row++)for(let col=l;col<=r;col++){
        const u=col-x[a],v=row-y[a],m=(u*by-v*bx)/det,q=(v*ax-u*ay)/det;
        if(m<0||q<0||m+q>1)continue;
        const k=row*res+col;
        depth[k]=Math.max(depth[k],z[a]+m*(z[b]-z[a])+q*(z[d]-z[a]))
      }
    }
    for(let i=0;i<n;i++){
      const dot=p.norm[i*3]*dx+p.norm[i*3+1]*dy+p.norm[i*3+2]*dz;
      if(dot<=0)continue;
      const k=Math.round(y[i])*res+Math.round(x[i]),delta=depth[k]-z[i];
      const weight=dot*(1+.29*dy);
      sum[i]+=weight;
      if(delta<.004/dot||delta>.35)visible[i]+=weight
    }
  }
  return Array.from(visible,(v,i)=>clamp(.31+.69*v/Math.max(.01,sum[i])))
}

function glb(p,map,name){
  const bufferViews=[],accessors=[],chunks=[];let bytes=0;
  function add(buffer){
    const index=bufferViews.length,pad=(-buffer.length)&3;
    bufferViews.push({buffer:0,byteLength:buffer.length,byteOffset:bytes});
    chunks.push(buffer,Buffer.alloc(pad));bytes+=buffer.length+pad;return index
  }
  function attribute(src,type,ArrayType=Float32Array,componentType=5126){
    if(!src.every(Number.isFinite))throw new Error('Invalid '+type+' in '+name);
    const width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type];
    const bufferView=add(Buffer.from(new ArrayType(src).buffer));
    accessors.push({bufferView,componentType,count:src.length/width,type});
    return accessors.length-1
  }
  const box=new T.Box3().setFromArray(p.pos);
  const attributes={POSITION:attribute(p.pos,'VEC3'),NORMAL:attribute(p.norm,'VEC3'),TEXCOORD_0:attribute(p.uv,'VEC2'),
    JOINTS_0:attribute(p.joints,'VEC4',Uint8Array,5121),WEIGHTS_0:attribute(p.weights,'VEC4'),_FABRIC:attribute(p.fabric,'SCALAR'),_CAVITY:attribute(p.ao,'SCALAR')};
  accessors[0].min=box.min.toArray();accessors[0].max=box.max.toArray();
  const indices=attribute(p.indices,'SCALAR',Uint16Array,5123);
  const matrices=rest.flatMap(b=>new T.Matrix4().makeTranslation(-b.x,-b.y,-b.z).toArray());
  const inverseBindMatrices=attribute(matrices,'MAT4'),image=add(map),joints=rest.map((_,i)=>i+2);
  const doc={asset:{version:'2.0',generator:'Port Sol - CC0 MakeHuman cast'},scene:0,
    scenes:[{nodes:[0]}],nodes:[{name,mesh:0,skin:0,children:[1]},{name:'Root',children:joints},
      ...rest.map((b,i)=>({name:'Pivot'+i,translation:b.toArray()}))],skins:[{skeleton:1,joints,inverseBindMatrices}],
    meshes:[{primitives:[{attributes,indices,material:0}]}],
    materials:[{name:'Street',alphaMode:'MASK',alphaCutoff:.36,doubleSided:true,pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.68}}],
    extensionsUsed:['EXT_texture_webp'],extensionsRequired:['EXT_texture_webp'],
    textures:[{extensions:{EXT_texture_webp:{source:0}}}],images:[{mimeType:'image/webp',bufferView:image}],
    accessors,bufferViews,buffers:[{byteLength:bytes}]};
  const json=Buffer.from(JSON.stringify(doc));
  const words=(...fields)=>Buffer.from(new Uint32Array(fields).buffer);
  const pad=(-json.length)&3;
  return Buffer.concat([words(0x46546c67,2,28+json.length+pad+bytes,json.length+pad,0x4e4f534a),
    json,Buffer.alloc(pad,32),words(bytes,0x004e4942),...chunks])
}
for(const [number,def] of cast.entries()){
  if(process.argv.length<=3||process.argv.slice(3).includes(String(number)))await makeAvatar(def,number)
}
