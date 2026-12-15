// Offline preparation for the Port Sol cast. Node 24 + sharp.
// Input: the web directory of ffunch/vrm-avatar-maker at
// 1435345c66da752e0e7a3b6cbae2c09bb1766c98. Art is CC0, tools are MIT.
// The supplied FBX files are required for Cruz, Miles and Stone. Set
// MESHY_MODELS to their extracted folder, or use .work/meshy14.
// The shipped game loads only the fitted, clothed meshes and atlases.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {dress} from './meshy-cast.mjs';
import {glb,occlusion} from './street-rig.mjs';
import {joinNeck} from './neck-fit.mjs';
import {rest} from '../Match/public/actors.mjs';
import * as T from '../Match/public/lib/three.js';
const sharp=createRequire(import.meta.url)('sharp');
const root=path.resolve(process.argv[2]||'.work/look08/web'),out='Match/public/art/';
const modelRoot=process.env.MESHY_MODELS||'.work/meshy14';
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
  {name:'Cruz',male:true,shape:[.56,.96,.65],mix:[.62,.2,.18],skin:'caucasian',hair:'short04',tank:true,eyes:'brown',suit:'toigo_camisole_top',bottom:'cortu_cargo_pants',shoes:'shoes06',brow:'eyebrow001',face:{chinWidth:.28,cheekbones:.29,noseHump:.22,mouthWidth:.09,eyeSize:-.09}},
  {name:'Jade',shape:[.5,.64,.47],mix:[.23,.02,.75],skin:'asian',hair:'ponytail01',eyes:'brown',suit:'toigo_fisherman_sweater',bottom:'cortu_cargo_pants',glasses:'spamrakuen_sagerfrogs_glasses_02',shoes:'shoes05',brow:'eyebrow003',face:{cheekbones:.27,chinWidth:-.18,lips:.18,noseSize:-.13}},
  {name:'Miles',male:true,shape:[.54,.87,.69],mix:[.05,.91,.04],skin:'african',hair:'short02',eyes:'brown',suit:'male_casualsuit03',plaid:true,shoes:'shoes05',brow:'eyebrow003',face:{chinWidth:.36,noseWidth:.13,lips:.13,headWidth:.17}},
  {name:'Rae',shape:[.49,.71,.51],mix:[.83,.12,.05],skin:'caucasian',hair:'toigo_blunt_bob_with_bangs',eyes:'bluegreen',suit:'joepal_crude_t-shirt_female',bottom:'cortu_cargo_pants',shoes:'shoes05',brow:'eyebrow007',face:{headWidth:-.14,noseSize:-.1,cheekbones:.28,lips:.13}},
  {name:'Stone',male:true,shape:[.64,.85,.92],mix:[.94,.04,.02],skin:'caucasian',hair:'short01',eyes:'brownlight',suit:'toigo_fisherman_sweater',bottom:'cortu_cargo_pants',shoes:'shoes05',brow:'eyebrow002',face:{chinProminent:.24,noseHump:.3,noseWidth:-.14,headLength:.18}},
  {name:'Noa',shape:[.52,.77,.52],mix:[.18,.68,.14],skin:'african',hair:'afro01',eyes:'brown',suit:'toigo_camisole_top',bottom:'cortu_cargo_pants',glasses:'spamrakuen_sagerfrogs_glasses_03',tank:true,shoes:'shoes05',brow:'eyebrow005',face:{eyeSize:.07,headWidth:.07,noseWidth:.06,lips:.17}}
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
  const sculpt=def.male,atlasWidth=sculpt?3072:2048;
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
  // Remove covered skin and the sections replaced by the supplied sculptures.
  if(def.bottom||sculpt){
    const pants=parts.find(p=>p.slot===4)||parts[0],hidden=new Set(number===0?[]:pants.hides);
    for(let i=0;i<base.N;i++){
      const y=fit(vec(body,i).multiplyScalar(.1)).y;
      if(sculpt?(y>1.592||y<1.032):y<1.032&&y>.18)hidden.add(i)
    }
    pants.hides=hidden
  }
  if(def.tank||number===3){
    const shirt=parts[0];
    shirt.hides=shirt.hides.filter(i=>fit(vec(body,i).multiplyScalar(.1)).y<1.294)
  }
  // Keep a full ring under the collar, including the skin masked out by
  // the hair and accessories that are replaced by the source sculpture.
  if(sculpt)for(const part of parts){
    part.hides=Array.from(part.hides).filter(i=>{
      const v=fit(vec(body,i).multiplyScalar(.1));
      return v.y<1.463||v.y>1.59||Math.abs(v.x)>.165
    })
  }
  parts.unshift({...base.body,slot:0,skin:base,p:body,indices:visibleBodyIndices(base,parts),
    tex:'skin_'+(age>.61?'middleage':'young')+'_'+def.skin+'_'+(def.male?'male':'female')+'.jpg'});
  const packed={pos:[],norm:[],uv:[],joints:[],weights:[],fabric:[],indices:[]},layers=[];
  for(const part of parts){
    if(sculpt&&part.slot>1)continue;
    const {p,indices,source,slot,skin}=part,[left,up,size]=sculpt?[0,part.slot*1024,1024]:squares[slot];
    const image=sharp(path.join(data,'textures',part.tex)).resize(size-8,size-8,{fit:'fill'}).ensureAlpha();
    if(slot===2){
      const tints=[[.63,.51,.42],[.27,.28,.34],[.17,.16,.16],[.48,.34,.29],[1.06,1.01,1.01],[.66,.56,.5]];
      const tone=tints[number];
      image.linear([...tone,number===5?1.42:1],[0,0,0,0])
    }
    if(slot===1&&def.tank)image.greyscale().linear(0.09,210);
    if(slot===9)image.modulate({saturation:.32,brightness:.75});
    if(slot===7)image.modulate({saturation:.46,brightness:.88});
    const input=await image.png().toBuffer();
    layers.push({input,left:left+4,top:up+4});
    const coords=new Float32Array(p.length);
    for(let k=0;k<p.length/3;k++){
      const v=fit(vec(p,k).multiplyScalar(.1));
      const u=Math.abs(v.x);
      if(slot===0){
        glove(v,skin,k);
        if(sculpt&&!def.tank){
          // Keep the restored upper shoulder ring just inside the collar.
          const tuck=smooth(.052,.09,u)*(1-smooth(.142,.18,u));
          v.y-=.032*tuck*smooth(1.43,1.472,v.y)*(1-smooth(1.49,1.526,v.y))
        }
        if(sculpt&&v.y>1.487&&u<.11){
          const neck=smooth(1.476,1.551,v.y);
          v.x*=1-.25*neck;v.z-=(v.z+.048)*.32*neck;
          v.y+=.025*neck
        }
      }
      // Taper the long sleeves toward the cuff. Keep the covered skin
      // beneath the fabric and stretch only the glove collar, not the fingers.
      if(u>.56&&slot<=1&&!def.tank&&number!==3){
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
      if(slot===2&&number===5){
        const fullness=smooth(1.692,1.791,v.y);
        v.x*=1+.12*fullness;v.z+=(v.z+.05)*.09*fullness;v.y+=.018*fullness
      }
      if(slot===0&&number===3&&u>.115&&u<.37){
        const tuck=.18*smooth(.115,.166,u)*(1-smooth(.247,.358,u));
        v.y+=(1.447-v.y)*tuck;v.z-=(v.z+.064)*tuck
      }
      if(slot===1&&def.tank&&v.y>1.27){
        v.z+=(v.z+.05)*.10;v.x*=1.032
      }
      if(slot===0&&(def.tank||number===3)){
        const amount=.125*smooth(1.21,1.32,v.y)*(1-smooth(1.475,1.524,v.y))*(1-smooth(.138,.2,u));
        v.z-=(v.z+.064)*amount
      }
      if(sculpt&&def.plaid&&slot===1){
        const hem=1-smooth(.95,1.10,v.y);
        v.x*=1+.12*hem;v.z+=(v.z+.055)*.2*hem;v.y-=.029*hem;
      }
      if(def.bottom){
        // Keep the tee outside its separate cargo waistband through a hip bend.
        const hem=1-smooth(.92,1.09,v.y);
        if(slot===1){
          const flare=def.tank?1-smooth(1.01,1.285,v.y):hem;
          const ease=(number===4?.085:.036)*(1-smooth(.19,.36,u));
          v.x*=1+ease+.09*flare;v.z+=(v.z+.055)*(ease+.21*flare);
          v.y-=(def.tank?.135:.038)*flare
        }
        if(slot===4){
          const tuck=smooth(.812,.951,v.y);
          v.x*=1-.10*tuck;v.z-=(v.z+.045)*.21*tuck
        }
      }
      if(slot===4){
        const leg=1-smooth(.72,.91,v.y);
        const loose=.096*leg;
        v.x+=(v.x-Math.sign(v.x)*.115)*loose*smooth(.016,.062,u);
        v.z+=(v.z+.055)*loose;
      }
      v.toArray(coords,k*3)
    }
    // Round off the coarse neckline edge without moving the sleeve cuffs.
    if(slot===1&&(def.tank||number===3)){
      const links=new Map();
      for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
        const a=source[indices[i+j]],b=source[indices[i+(j+1)%3]];
        if(!links.has(a))links.set(a,new Set());
        links.get(a).add(b)
      }
      for(let pass=0;pass<3;pass++){
        const src=coords.slice();
        for(const [a,others] of links){
          if(src[a*3+1]<1.29||Math.abs(src[3*a])>.118)continue;
          const average=new T.Vector3();
          for(const j of others)average.add(vec(src,j));
          vec(src,a).lerp(average.divideScalar(others.size),.32).toArray(coords,a*3)
        }
      }
    }
    const normals=smoothNormals(coords,source,indices),seen=new Map();
    for(let corner=0;corner<indices.length;corner++){
      const j=indices[corner];
      // Omit the original trousers by separating the suit’s UV islands.
      if(sculpt&&slot===1&&def.plaid&&corner%3===0&&coords[source[j]*3+1]<1.042&&
         (coords[source[j]*3+1]<.86||part.uv[j*2+1]>.625)){
        corner+=2;continue
      }
      if(!seen.has(j)){
        const v=source[j],i=packed.pos.length/3;
        seen.set(j,i);
        const [ids,weights4]=weights(skin,v);
        packed.joints.push(...ids);packed.weights.push(...weights4);
        packed.pos.push(...coords.subarray(v*3,v*3+3));
        packed.norm.push(...normals.subarray(v*3,v*3+3));
        packed.uv.push((left+4+clamp(part.uv[j*2])*(size-8))/atlasWidth,(up+4+(1-clamp(part.uv[j*2+1]))*(size-8))/2048);
        packed.fabric.push(slot===1?1:slot===4&&def.bottom?.85:slot===3?.52:slot===0?0:slot===7?-.95:slot===9?-1.4:slot===2?-.5:-.38)
      }
      packed.indices.push(seen.get(j))
    }
  }
  if(sculpt){
    await dress(modelRoot,number,packed,layers);
    joinNeck(packed,number)
  }
  packed.ao=occlusion(packed);
  const atlas=await sharp({create:{width:atlasWidth,height:2048,channels:4,background:'#0000'}}).composite(layers).png().toBuffer();
  for(const mobile of [false,true]){
    const map=await sharp(atlas).resize(mobile?atlasWidth/2:atlasWidth).webp({quality:mobile?84:90,alphaQuality:90}).toBuffer();
    const asset=glb(packed,map,def.name);
    fs.writeFileSync(out+(mobile?'mobile/':'')+'cast'+number+'.glb',asset);
    if(!mobile)console.log(def.name,packed.pos.length/3,'vertices',packed.indices.length/3,'triangles',Math.round(asset.length/1024),'KiB')
  }
}

for(const [number,def] of cast.entries()){
  if(process.argv.length<=3||process.argv.slice(3).includes(String(number)))await makeAvatar(def,number)
}
