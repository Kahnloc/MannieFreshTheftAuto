import * as T from './lib/three.js';
import {mergeGeometries} from './lib/BufferGeometryUtils.js';

// Local street furniture is built once per design and repeated in batches
// along the commercial edges. A balcony or canopy never enters a traffic lane.
function assembly(build){
  const pieces=[],v=new T.Vector3(),up=new T.Vector3(0,1,0);
  function part(geo,x,y,z,color,az=0,tilt=0){
    geo.rotateX(tilt);geo.rotateY(az);geo.translate(x,y,z);
    if(geo.index)geo=geo.toNonIndexed();
    const c=new T.Color(color),n=geo.attributes.position.count,colors=new Float32Array(n*3);
    for(let j=0;j<n;j++)c.toArray(colors,j*3);
    geo.setAttribute('color',new T.BufferAttribute(colors,3));pieces.push(geo)
  }
  const rail=(a,b,r,c)=>{
    const start=new T.Vector3(...a),end=new T.Vector3(...b);
    v.subVectors(end,start);
    const g=new T.CylinderGeometry(r,r,v.length(),6,1,true);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,v.normalize()));
    part(g,...start.lerp(end,.5).toArray(),c)
  };
  build(part,rail);
  return mergeGeometries(pieces)
}
const graphite=0x303638,wood=0xb0784c,gold=0xd3a268,ivory=0xf8e8c6;
function table(){
  return assembly((part,rail)=>{
    const disc=(r,h,y,c)=>part(new T.CylinderGeometry(r,r,h,24),0,y,0,c);
    disc(.247,.048,.027,graphite);disc(.056,.706,.386,graphite);
    disc(.427,.072,.734,graphite);disc(.419,.037,.779,ivory);
    // Porcelain cups, saucers and a glazed planter.
    for(const s of [-1,1]){
      part(new T.CylinderGeometry(.081,.066,.013,12),s*.22,.804,.06,ivory);
      part(new T.CylinderGeometry(.048,.034,.078,12),s*.22,.85,.06,0xf4efe6);
      part(new T.CylinderGeometry(.043,.043,.006,12),s*.22,.89,.06,0x4c2518)
    }
    part(new T.CylinderGeometry(.089,.057,.154,12),0,.873,-.158,0xb65b39);
    for(let j=0;j<9;j++){
      const a=j*2.4;
      part(new T.ConeGeometry(.042,.211,5),.054*Math.cos(a),1.007,-.158+.054*Math.sin(a),j%2?0x527344:0x96a94c,Math.PI/2-a,.695)
    }
    for(const side of [-1,1]){
      const x=side*.633;
      for(const s of [-1,1]){
        rail([x-side*.19,.011,s*.19],[x-side*.151,.446,s*.155],.022,graphite);
        rail([x+side*.216,.011,s*.19],[x+side*.195,.446,s*.155],.022,graphite);
        rail([x+side*.195,.446,s*.155],[x+side*.263,.913,s*.152],.022,graphite);
        rail([x-side*.16,.415,s*.16],[x+side*.196,.415,s*.16],.022,graphite)
      }
      for(let k=-2;k<=2;k++)part(new T.BoxGeometry(.078,.04,.405),x+k*.084,.454,0,k%2?wood:0xc4905c);
      for(let j=0;j<3;j++)part(new T.BoxGeometry(.384,.074,.026),x+side*(.227+j*.014),.69+j*.09,0,wood,Math.PI/2,side*.136);
    }
  })
}
function shade(tone){
  return assembly((part,rail)=>{
    rail([0,.02,0],[0,2.81,0],.032,graphite);
    part(new T.CylinderGeometry(.27,.32,.052,14),0,.036,0,graphite);
    const n=12,angle=2*Math.PI/n;
    for(let j=0;j<n;j++){
      const a=angle*j,c=j%2?tone:ivory;
      part(new T.CylinderGeometry(.062,1.823,.473,3,1,true,a,angle),0,2.494,0,c);
      part(new T.CylinderGeometry(1.823,1.823,.148,3,1,true,a,angle),0,2.184,0,c);
      const edge=[Math.sin(a)*1.8,2.247,Math.cos(a)*1.8];
      rail([0,2.706,0],edge,.009,graphite);
      rail([0,1.981,0],[edge[0]*.42,2.494,edge[2]*.42],.014,graphite)
    }
    part(new T.SphereGeometry(.076,10,6),0,2.77,0,gold)
  })
}
function wall(){
  return assembly((part,rail)=>{
    for(let i=0;i<2;i++){
      const y=3.51+i*1.21;
      part(new T.BoxGeometry(.137,.228,.133),0,y,.039,graphite);
      rail([0,y,.058],[0,y,1.447],.046,graphite)
    }
    part(new T.BoxGeometry(.192,1.33,1.33),0,4.116,.834,graphite);
    for(let s of [-1,1]){
      for(const t of [-1,1]){
        part(new T.BoxGeometry(.212,.052,1.4),0,4.116+t*.64,.834,gold);
        part(new T.BoxGeometry(.212,1.33,.052),0,4.116,.834+t*.654,gold)
      }
      rail([s*.26,4.84,0],[0,4.726,.95],.014,graphite)
    }
  })
}
export function terrace(scene,w,maps,painted){
  const labels=['CINEMA','OASIS','LOOP','MAR AZUL','RÍO CLUB','TIDELINE','HELIOS','SOL  /  24','FIERO','MIRAGE'];
  const palettes=[0xab5333,0x306955,0xb77737,0x246589,0x96382d,0x284f74,0x89502f,0x397466,0x893837,0x987342];
  const prints=painted((c)=>{
    labels.forEach((name,i)=>{
      c.save();c.translate(i%4*512+256,Math.floor(i/4)*512+256);
      c.fillStyle='#'+palettes[i].toString(16).padStart(6,'0');c.fillRect(-256,-256,512,512);
      c.strokeStyle=c.fillStyle='#fff1ca';c.lineWidth=5;c.strokeRect(-239,-239,478,478);
      c.beginPath();c.arc(0,-46,138,0,Math.PI*2);c.stroke();
      c.font='italic bold 210px Georgia';c.textAlign='center';c.fillText(name[0],-7,24);
      c.font='bold 56px Arial';c.fillText(name,0,185,422);c.restore()
    })
  },2048,1536);
  const batch=[],obj=new T.Object3D();
  function stream(geo,mat,range,casts=true){
    const rows=[];
    batch.push({rows,geo,mat,range,casts});
    return (x,y,z,a,i=0)=>{
      obj.position.set(x,y,z);obj.rotation.set(0,a,0);obj.updateMatrix();
      rows.push([x,z,obj.matrix.clone(),i])
    }
  }
  const solid=new T.MeshStandardMaterial({vertexColors:true,roughness:.49,metalness:.18});
  const fabric=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const tables=stream(table(),solid,80),mount=stream(wall(),solid,114);
  const parasols=[0x376667,0x9c412f,0x26476b].map(c=>stream(shade(c),fabric,131));
  const letter=new T.MeshStandardMaterial({map:prints,emissiveMap:prints,emissive:0xffeac5,emissiveIntensity:.43});
  letter.onBeforeCompile=s=>{
    s.vertexShader='attribute float storefront;\n'+s.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      vMapUv=(vec2(mod(storefront,4.),2.-floor(storefront/4.))+.014+.972*uv)/vec2(4.,3.);
      vEmissiveMapUv=vMapUv;`)
  };
  const logo=stream(new T.PlaneGeometry(1.252,1.222),letter,114,false);
  for(const [x,,z,, ,a,name] of w.signs){
    const i=labels.indexOf(name);
    const pivot=(u,d)=>[x+Math.cos(a)*u+Math.sin(a)*d,z-Math.sin(a)*u+Math.cos(a)*d];
    const [mx,mz]=pivot(10.71,.012);
    mount(mx,0,mz,a);
    for(let s of [-1,1]){
      const [u,v]=pivot(10.71+s*.101,.846);
      logo(u,4.116,v,a+s*Math.PI*.5,i)
    }
    if(![1,3,4,5,6,9].includes(i))continue;
    // Compact sidewalk tables. Keep the approaches to doors unobstructed.
    const sign=Math.sin(a)>.1?1:-1;
    for(let j=0;j<2;j++){
      const [u,v]=pivot(sign*(7.4+j*2.689),1.245);
      tables(u,.057,v,a)
    }
    const [u,v]=pivot(sign*8.747,1.833);
    parasols[(i+Math.floor(Math.abs(x)))%3](u,.058,v,a)
  }
  for(const b of batch){
    const m=b.mesh=new T.InstancedMesh(b.geo,b.mat,Math.max(1,b.rows.length));
    if(b.mat===letter)b.geo.setAttribute('storefront',new T.InstancedBufferAttribute(new Float32Array(b.rows.length),1));
    m.count=0;m.receiveShadow=true;m.castShadow=b.casts;m.frustumCulled=false;scene.add(m)
  }
  let last='',px=Infinity,pz=Infinity;
  return (p,profile)=>{
    if(last===profile&&(p.x-px)**2+(p.z-pz)**2<12)return;
    last=profile;px=p.x;pz=p.z;
    for(const {mesh,rows,range} of batch){
      const far=range*(profile==='fast'?.67:profile==='ultra'?1.39:1);
      const layer=mesh.geometry.attributes.storefront;
      let n=0;
      for(const [x,z,m,i] of rows)if((x-px)**2+(z-pz)**2<far**2){
        mesh.setMatrixAt(n,m);if(layer)layer.setX(n,i);n++
      }
      mesh.count=n;mesh.instanceMatrix.needsUpdate=true;
      if(layer)layer.needsUpdate=true
    }
  }
}

