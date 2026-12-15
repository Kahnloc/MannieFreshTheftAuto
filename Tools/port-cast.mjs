// Fit the six Meshy T-poses to the shared 14-pivot runtime skeleton.
// Node 24 + sharp, with the approved source GLBs outside the public tree.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import * as T from '../Match/public/lib/three.js';
import {glb,occlusion} from './street-rig.mjs';
const sharp=createRequire(import.meta.url)('sharp');
const manifest=JSON.parse(fs.readFileSync(new URL('./port-cast.json',import.meta.url)));
const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b),mix=(a,b,t)=>a+(b-a)*t;
function curve(x,xs,ys){
  for(let j=1;j<xs.length;j++)if(x<=xs[j])return mix(ys[j-1],ys[j],Math.max(0,(x-xs[j-1])/(xs[j]-xs[j-1])));
  return ys.at(-1)
}
// Source landmarks in mm after normalization to the game height. Each
// scan has a different arm line, stance and forward offset from the pelvis.
const fit=[
  [951,[1447,1432,1421,1413,1398],[-70,-67,-65,-58,-45], [204,158,104],[-51,-20,1],-18],
  [820,[1410,1395,1399,1397,1391],[19,14,36,50,57], [84,80,90],[23,27,28],-17],
  [864,[1419,1396,1386,1381,1375],[-58,-70,-67,-64,-51],[58,72,87],[-17,-38,-2],2],
  [854,[1442,1432,1434,1430,1424],[-59,-55,-40,-25,-14],[208,156,109],[-13,-38,-6],-30],
  [944,[1424,1414,1411,1405,1397],[-4,-9,-11,-5,-4],[196,162,106],[11,35,33],7],
  [813,[1381,1380,1376,1370,1362],[2,4,13,17,27],[45,56,84],[10,-27,7],-4]
];

function read(bytes){
  const end=20+bytes.readUInt32LE(12),g=JSON.parse(bytes.toString('utf8',20,end));
  const mesh=g.meshes[0].primitives[0];
  function attr(name){
    const a=g.accessors[mesh.attributes[name]??mesh.indices],view=g.bufferViews[a.bufferView];
    const Type=a.componentType===5125?Uint32Array:a.componentType===5123?Uint16Array:Float32Array;
    return new Type(bytes.buffer,bytes.byteOffset+end+8+(view.byteOffset||0)+(a.byteOffset||0),view.byteLength/Type.BYTES_PER_ELEMENT)
  }
  const p=attr('POSITION'),u=attr('TEXCOORD_0'),n=attr('NORMAL'),idx=attr('index');
  const a=g.accessors[mesh.attributes.POSITION],scale=1820/(a.max[1]-a.min[1]);
  const pts=Array.from({length:p.length/3},(_,i)=>[p[3*i]*scale,(p[3*i+1]-a.min[1])*scale,p[3*i+2]*scale,u[i*2],u[i*2+1],...n.subarray(3*i,3*i+3)]);
  const map=g.bufferViews[g.images[0].bufferView],start=end+8+(map.byteOffset||0);
  return {pts,idx,image:bytes.subarray(start,start+map.byteLength)}
}

// The loose jeans on Miles overlap in front projection. Walk actual
// connected surfaces below the hip to assign each side. Splitting by X
// alone would tear the inside of the shoe off when he takes a step.
function limbSides({pts,idx}){
  const parent=pts.map((_,i)=>i),seen=new Map();
  function root(i){
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
    return i
  }
  for(const [i,p] of pts.entries()){
    if(p[1]>836)continue;
    const k=p.slice(0,3).join(',');
    if(seen.has(k))parent[i]=seen.get(k);
    else seen.set(k,i)
  }
  for(let i=0;i<idx.length;i+=3)for(let k=0;k<3;k++){
    const a=idx[i+k],b=idx[i+(k+1)%3];
    if(pts[a][1]<=836&&pts[b][1]<=836)parent[root(a)]=root(b)
  }
  const sum=new Map();
  for(let i=0;i<pts.length;i++){
    const j=root(i);sum.set(j,(sum.get(j)||0)+pts[i][0]-13)
  }
  return pts.map((p,i)=>sum.get(root(i))<0?-1:1)
}

// Noa's lower legs touch in places. Clip the shared triangles
// down the centre and close the two inner surfaces before assigning weights.
// The split tapers to zero at the pelvis and follows each leg independently.
function split({pts,idx}){
  const indices=[],cut=new Map(),edge=[];
  for(let j=0;j<idx.length;j+=3){
    const tri=Array.from(idx.subarray(j,j+3));
    if(tri.every(k=>pts[k][1]>885)||tri.every(k=>pts[k][0]>=0)||tri.every(k=>pts[k][0]<0)){
      indices.push(...tri);continue
    }
    for(const side of [-1,1]){
      const poly=[],section=[];
      for(let n=0;n<3;n++){
        const a=tri[n],b=tri[(n+1)%3],v=pts[a],w=pts[b];
        if(Math.sign(v[0])===side||(!v[0]&&side===1))poly.push(a);
        if((v[0]<0)===(w[0]<0))continue;
        const key=side*(1+Math.min(a,b)*65536+Math.max(a,b));
        if(!cut.has(key)){
          const t=v[0]/(v[0]-w[0]),p=v.map((x,k)=>mix(x,w[k],t));
          p[0]=side*.000001;cut.set(key,pts.length);pts.push(p)
        }
        const k=cut.get(key);poly.push(k);section.push(k)
      }
      for(let t=2;t<poly.length;t++)indices.push(poly[0],poly[t-1],poly[t]);
      if(section.length===2&&section.some(k=>pts[k][1]<862))edge.push(section)
    }
  }
  // Project each cut rim onto a common inner line. Keep the UV on the
  // adjoining denim, so there are no untextured strips on the moving legs.
  const centre=new Map();
  function fold(k){
    if(centre.has(k))return centre.get(k);
    const pt=pts[k].slice();
    pt[2]=curve(pt[1],[0,110,360,590,830],[12,-30,-46,-10,0]);
    pt[5]=-Math.sign(pt[0]);pt[6]=pt[7]=0;
    const i=pts.push(pt)-1;centre.set(k,i);return i
  }
  for(const [a,b] of edge)indices.push(a,b,fold(a),b,fold(b),fold(a));
  return indices
}

// A shared set of previously fitted CC0 gloves keeps the fingers and the
// contact pads consistent across scans. Only the meshes beyond the cuffs
// are copied. Their colour comes from the game material, not a skin atlas.
const gloves=fs.readFileSync(path.join(process.argv[2]||'.work/gear17','gloves.glb'));
function fitGloves(p){
  const end=20+gloves.readUInt32LE(12),g=JSON.parse(gloves.toString('utf8',20,end));
  const m=g.meshes[0].primitives[0],get=k=>{
    const a=g.accessors[m.attributes[k]??m.indices],v=g.bufferViews[a.bufferView];
    const type=a.componentType===5123?Uint16Array:a.componentType===5121?Uint8Array:Float32Array;
    return new type(gloves.buffer,gloves.byteOffset+end+8+v.byteOffset,v.byteLength/type.BYTES_PER_ELEMENT)
  };
  const x=get('POSITION'),ids=get('index'),n=get('NORMAL'),w=get('WEIGHTS_0'),j=get('JOINTS_0');
  const map=new Map();
  for(let k=0;k<ids.length;k+=3){
    const tri=ids.subarray(k,k+3);
    if(!tri.some(i=>Math.abs(x[3*i])>.671))continue;
    for(const i of tri){
      if(!map.has(i)){
        map.set(i,p.fabric.length);
        const a=smooth(.649,.673,Math.abs(x[3*i]))*(1-smooth(.678,.724,Math.abs(x[3*i])));
        p.pos.push(x[3*i],1.407+(x[3*i+1]-1.407)*(1+.16*a),-.05+(x[3*i+2]+.05)*(1+.16*a));
        p.norm.push(...n.subarray(3*i,3*i+3));p.uv.push(.5,.5);
        p.weights.push(...w.subarray(4*i,4*i+4));p.joints.push(...j.subarray(4*i,4*i+4));
        p.fabric.push(0)
      }
      p.indices.push(map.get(i))
    }
  }
}

function skin(data,id){
  const [half,alt,depth,stance,mid,faceZ]=fit[id];
  const sides=id===2?limbSides(data):null;
  const p={pos:[],norm:[],uv:[],joints:[],weights:[],fabric:[],indices:id===5?split(data):Array.from(data.idx)};
  const armU=[.32,.55,.70,.78,.83],legY=[100,490,835];
  for(const [k,point] of data.pts.entries()){
    const [x,y,z,u,v,nx,ny,nz]=point;
    const s=sides&&y<830?sides[k]:(x>=0?1:-1),a=Math.abs(x),f=a/half;
    const arm=smooth(115,245,a)*smooth(1160,1320,y)*(1-smooth(1490,1590,y));

    const leg=(1-smooth(720,910,y))*smooth(0,35,a);
    const lateral=curve(y,legY,stance);
    const offset=curve(y,legY,[115,113,101])-lateral;
    const seam=id===2||id===5;
    const separation=seam?1-smooth(720,865,y):leg;
    const centre=id===2?curve(y,[90,220,500,850],[19,14,10,8]):0;
    let X=s*(x-centre*separation)+offset*separation;
    // Keep the full height of the jaw even on the high bun and afro.
    const lift=(1440-alt[0])*smooth(910,1380,y);
    let Y=y+lift*(1-smooth(1630,1850,y)*.38);
    let Z=z+mix(curve(y,[100,490,835,1200],[-79-mid[0],-36-mid[1],-45-mid[2],-52-mid[2]]),-44-faceZ,smooth(1360,1530,y));
    X=mix(X,curve(f,[0,.32,.55,.795,1],[0,294,490,731,904]),arm);
    Y=mix(Y,y-curve(f,armU,alt)+curve(f,armU,[1441,1430,1415,1407,1407]),arm);
    Z=mix(Z,z-curve(f,armU,depth)+curve(f,armU,[-72,-79,-57,-50,-50]),arm);
    // Restore a rounder profile across the bent elbows. The narrow
    // forearms on the tank tops need more volume than the sweater.
    const volume=(id===5?.205:id===3?.135:id===1?.10:id===0?.09:.035)
      *smooth(182,336,X)*(1-smooth(505,651,X))*arm;
    Y+=(Y-curve(X,[295,490,650],[1441,1430,1415]))*volume;
    Z+=(Z-curve(X,[295,490,650],[-72,-79,-57]))*volume;
    if(X>645){
      // End the sleeve inside the separate glove cuff.
      const taper=1-.68*smooth(647,693,X);
      Y=1407+(Y-1407)*taper;Z=-50+(Z+50)*taper
    }
    const upper=smooth(110,245,a)*smooth(1220,1350,Y)*(1-smooth(1500,1580,Y));
    const thigh=(1-smooth(785,976,Y)),head=smooth(1488,1605,Y)*(1-upper);
    if(upper>0){
      const j=s<0?2:8,elbow=smooth(442,531,X),hand=smooth(698,761,X);
      p.joints.push(0,j,j+1,j+2);p.weights.push(1-upper,upper*(1-elbow),upper*(elbow-hand),upper*hand)
    }else if(thigh>0){
      const j=s<0?5:11,knee=1-smooth(415,566,Y),foot=1-smooth(55,165,Y);
      const blend=1-smooth(732,880,Y)*(1-smooth(0,74,a));
      p.joints.push(0,j,j+1,j+2);p.weights.push(1-thigh*blend,(thigh-knee)*blend,knee-foot,foot)
    }else{
      p.joints.push(0,1,0,0);p.weights.push(1-head,head,0,0)
    }
    p.pos.push(s*X*.001,Y*.001,Z*.001);
    p.uv.push(u,v);p.norm.push(nx,ny,nz);
    const exposed=(id===0||id===5||id===3)&&Y>1240&&(X>(id===3?306:139)||Y>1410);
    p.fabric.push(exposed?.02:.56*(1-smooth(1450,1540,Y)))
  }
  const keep=p.indices,remap=new Map();
  const out={pos:[],norm:[],uv:[],joints:[],weights:[],fabric:[],indices:[]};
  for(let k=0;k<keep.length;k+=3){
    const tri=keep.slice(k,k+3);
    if(tri.some(i=>Math.abs(p.pos[i*3])>.716))continue;
    for(const i of tri){
      if(!remap.has(i)){
        remap.set(i,out.fabric.length);
        for(const [key,n] of [['pos',3],['norm',3],['uv',2],['joints',4],['weights',4],['fabric',1]])
          for(let j=0;j<n;j++)out[key].push(p[key][i*n+j])
      }
      out.indices.push(remap.get(i))
    }
  }
  // Average the normals at the UV splits of the imported scan. Blend
  // back towards the supplied detail on hair, clothing and faces.
  const sums=new Map(),at=[];
  const point=i=>new T.Vector3().fromArray(out.pos,i*3);
  for(let i=0;i<out.fabric.length;i++){
    const key=point(i).toArray().map(x=>Math.round(x*1e6)).join(',');
    if(!sums.has(key))sums.set(key,new T.Vector3());
    at.push(sums.get(key))
  }
  for(let k=0;k<out.indices.length;k+=3){
    const [a,b,c]=out.indices.slice(k,k+3),v=point(a);
    const face=point(b).sub(v).cross(point(c).sub(v));
    for(const j of [a,b,c])at[j].add(face)
  }
  at.forEach((sum,i)=>{
    if(sum.lengthSq()<1e-17)return;
    const pt=point(i),n=new T.Vector3().fromArray(out.norm,3*i);
    const strength=pt.y>1.54?.22:pt.y>1.2?.55:.37;
    if(sum.dot(n)>0)n.lerp(sum.clone().normalize(),strength).normalize().toArray(out.norm,3*i)
  });
  fitGloves(out);
  out.ao=occlusion(out);return out
}

for(const [i,m] of manifest.entries()){
  if(process.argv.length>3&&!process.argv.slice(3).includes(String(i)))continue;
  const bytes=fs.readFileSync(path.join(process.argv[2]||'.work/gear17','actor'+i+'.glb'));
  if(createHash('sha256').update(bytes).digest('hex')!==m.sha256)throw Error('Unexpected Meshy export for '+m.name);
  const data=read(bytes),p=skin(data,i);
  for(const mobile of [false,true]){
    const map=await sharp(data.image).resize(mobile?1280:2048).sharpen({sigma:.78,m1:.46,m2:1.12}).webp({quality:mobile?87:93}).toBuffer();
    const file='Match/public/art/'+(mobile?'mobile/':'')+'cast'+i+'.glb';
    const asset=glb(p,map,m.name,'Port Sol / Meshy Pro / cast 17');
    fs.writeFileSync(file,asset);
    if(!mobile)console.log(m.name,p.fabric.length,p.indices.length/3,asset.length)
  }
}
