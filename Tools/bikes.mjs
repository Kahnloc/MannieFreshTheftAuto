// Rebuild the two close-up bikes from Tevy's CC0 v1 LOD0 GLBs.
//   node Tools/bikes.mjs .work/bikes [11 or 12]
// Save https://tevy.dev/models/{dirt-bike,sport-motorcycle}/v1/lod0.glb
// under the corresponding slug.glb. Install meshoptimizer or point
// MESHOPT_DECODER at its CommonJS decoder. No texture conversion required.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import * as T from '../Match/public/lib/three.js';
import {GLTFLoader} from '../Match/public/lib/GLTFLoader.js';
import {mergeGeometries} from '../Match/public/lib/BufferGeometryUtils.js';

const require=createRequire(import.meta.url);
const decoder=process.env.MESHOPT_DECODER?require(path.resolve(process.env.MESHOPT_DECODER)):require('meshoptimizer').MeshoptDecoder;
const sources=[
  [11,'dirt-bike','1d7e3c531acd519281015e17a0408fa7a6f3d7749e7c2367e3016b270c903fbe',[820,1395,2220]],
  [12,'sport-motorcycle','4dad743176abd8a32cec49b4753944d0e2dd0edb09a64ea33b89605017422957',[780,1100,2050]]
];
const finishes={
  scarlet:['e81119',.21,.22], garnet:['be0811',.22,.24], racing:['f5f2df',.18,.25],
  carbon:['222731',.31,.32], rubber:['17181b',.05,.71], leather:['24242a',.03,.68],
  recess:['0d1116',.12,.56], alloy:['b4bcc5',.74,.31], steel:['60646a',.67,.39],
  disc:['949ca6',.75,.34], gold:['d6a055',.64,.27], bronze:['b58c55',.62,.31],
  titanium:['91897b',.73,.26], mirror:['e9f1fc',.85,.12], glass:['364651',.21,.15],
  ink:['10131a',.36,.25], bronzeCase:['918070',.59,.38], aluminium:['d3d6d8',.56,.29],
  pearl:['f4f5f5',.39,.24], ochre:['ffd11e',.19,.29], hose:['252931',.14,.64],
  blue:['20497a',.46,.39], suede:['cd1525',.03,.59],
  amber:['ff8518',.19,.18], red:['cd0b15',.2,.19], lamp:['e7f4ff',.18,.15]
};
const vector=a=>new T.Vector3(...a);
const signs=[-1,1],Y=vector([0,1,0]);
const geometry=(points,ix)=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
};

// The CC0 source joins UV islands into a few large meshes. Identify the
// separate physical pieces by connected triangles, welding the UV seams.
function islands(g){
  const p=g.attributes.position,ix=g.index.array;
  const parent=Array.from({length:p.count},(_,i)=>i),positions=new Map(),groups=new Map();
  function root(i){
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
    return i;
  }
  for(let i=0;i<p.count;i++){
    const key=[p.getX(i),p.getY(i),p.getZ(i)].join('/');
    if(positions.has(key))parent[i]=positions.get(key);
    else positions.set(key,i);
  }
  for(let i=0;i<ix.length;i+=3)parent[root(ix[i])]=parent[root(ix[i+1])]=root(ix[i+2]);
  for(const i of ix){
    const k=root(i);
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(i);
  }
  return [...groups.values()];
}

// Original component numbers match the pinned meshes above. Remove the
// donor plastics, off-road tread, side stands and lamps replaced below.
function dirtPart(name,n){
  // Retain the donor spoke sets, rims, machined hubs, bar controls and
  // footrest hardware. The steel frame and engine have their own layout.
  if(/^wheel_[FR]_mesh$/.test(name)){
    const rim=name==='wheel_F_mesh'?120:113;
    if(n===rim)return 'aluminium';
    if(n>rim&&n<=rim+36)return 'alloy';
  }
  if(/^wheel_[FR]_fittings_1$/.test(name))return 'steel';
  if(name==='fork_fittings_2')return 'alloy';
  if(name==='fork_mesh'&&n>=46)return n===46||n===53?'rubber':'steel';
  if(name==='body'&&(n===295||n===299||n>=314&&n<=323))return 'alloy';
}
function sportPart(name,n,mat){
  // Use the Tevy radial tyre and wheel lip, fork hardware and motor
  // internals. Replace its double-sided arm, tank and all of its plastics.
  if(name==='body'){
    if(n===363)return 'steel';
    if(n>=372&&n<=385)return 'carbon';
    if([20,21,22,24,25,26,334,336,337,339,340].includes(n))return 'steel';
  }
  if(name==='fork_mesh'){
    if(n===55||n===62)return 'rubber';
    if(n>=56)return 'steel';
  }
  if(name==='fork_fittings_2')return 'alloy';
  if(/^wheel_[FR]_mesh$/.test(name))return n<=60?'rubber':n===61?'bronze':undefined;
}
async function build([type,slug,hash,size]){
  const sxv=type===11,groups=new Map();
  const b=fs.readFileSync(path.join(process.argv[2]||'.work/bikes',slug+'.glb'));
  if(createHash('sha256').update(b).digest('hex')!==hash)throw Error('Unexpected Tevy mesh revision for '+slug);
  const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
  // Only geometry and material IDs are needed. Drop the donor atlas.
  j.materials=j.materials.map(({name})=>({name}));
  delete j.images;delete j.textures;
  for(const k of ['extensionsUsed','extensionsRequired'])j[k]=j[k].filter(v=>v!=='KHR_texture_basisu');
  b.fill(32,20,20+b.readUInt32LE(12));
  b.write(JSON.stringify(j),20);
  const data=b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
  const source=(await new GLTFLoader().setMeshoptDecoder(decoder).parseAsync(data,'')).scene;
  source.updateMatrixWorld(true);
  const box=new T.Box3().setFromObject(source,true),mid=box.getCenter(new T.Vector3());
  mid.y=box.min.y;
  function part(g,finish,group='body'){
    if(!finishes[finish])throw Error('Unrecognized finish '+finish);
    for(const key of Object.keys(g.attributes))if(!['normal','position'].includes(key))g.deleteAttribute(key);
    if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
    const id=group+'_'+finish;
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push(g);
  }
  source.traverse(o=>{
    if(!o.isMesh||o.name.startsWith('kickstand'))return;
    const g=o.geometry,axle=o.name.match(/^wheel_[FR]/)?.[0];
    const bucket=new Map();
    const parts=o.material.name.endsWith('_body0')?islands(g):[g.index.array];
    for(const [n,indices] of parts.entries()){
      const finish=(sxv?dirtPart:sportPart)(o.name,n,o.material.name);
      if(!finish)continue;
      if(!bucket.has(finish))bucket.set(finish,[]);
      for(const i of indices)bucket.get(finish).push(i);
    }
    const m=new T.Matrix3().getNormalMatrix(o.matrixWorld),v=new T.Vector3();
    for(const [finish,indices] of bucket){
      const p=[],normal=[],lookup=new Map();
      const ix=indices.map(i=>{
        if(lookup.has(i))return lookup.get(i);
        lookup.set(i,p.length/3);
        v.fromBufferAttribute(g.attributes.position,i).applyMatrix4(o.matrixWorld).sub(mid).multiplyScalar(1000);
        if(!sxv){
          if(axle==='wheel_R')v.z+=14;
          if(o.name==='body')v.x*=.77;
          if(o.name.startsWith('fork')){v.y+=35;v.z-=20}
        }
        if(sxv&&axle){
          const f=axle==='wheel_F',rim=finish==='aluminium';
          const scale=finish==='steel'?.70:rim?(f?.818:.902):(f?.86:.932);
          v.y=(v.y-(f?347:340))*scale+(f?300:315);
          v.z=(v.z-(f?730:-740))*scale+(f?810:-685);
          if(rim)v.x*=f?1.97:2.12;
        }else if(sxv&&o.name.startsWith('fork')){
          v.x*=.943;v.y-=54;v.z-=20;
        }else if(sxv){
          v.y-=22;v.z-=50;v.x*=.94;
        }
        p.push(...v.toArray());
        normal.push(...v.fromBufferAttribute(g.attributes.normal,i).applyNormalMatrix(m).toArray());
        return lookup.get(i);
      });
      const mesh=geometry(p,ix);
      mesh.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
      part(mesh,finish,axle);
    }
  });

  // All panel and trim dimensions below are millimetres. +Z is forward.
  function rod(a,b,r,finish,r2=r,sides=12,group){
    const v=vector(a),u=vector(b),dir=u.clone().sub(v),midpoint=u.add(v).multiplyScalar(.5);
    part(new T.CylinderGeometry(r2,r,dir.length(),sides)
      .applyQuaternion(new T.Quaternion().setFromUnitVectors(Y,dir.normalize())).translate(...midpoint.toArray()),finish,group);
  }
  function oval(center,dims,finish,angle=0){
    part(new T.SphereGeometry(1,20,12).scale(...dims).rotateZ(angle).translate(...center),finish);
  }
  // A bevel makes the edge of each painted panel catch a highlight.
  function shield(points,depth,finish,transform,r=2){
    const shape=new T.Shape(points.map(p=>new T.Vector2(...p)));
    const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:r,bevelThickness:r,bevelSegments:2});
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++)p.setXYZ(i,...transform(p.getX(i),p.getY(i),p.getZ(i)));
    g.computeVertexNormals();
    part(g,finish);
  }
  function front(z,points,finish,d=4,r=2,slope=0){
    shield(points,d,finish,(x,y,t)=>[x,y,z+t+y*slope],r);
  }
  // Closed asymmetric sections along the bike form a curved fender,
  // a shaped nose cone and a tapered seat cowl.
  function loft(sections,finish,power=.75){
    const p=[],ix=[],steps=32;
    const rounded=v=>Math.sign(v)*Math.abs(v)**power;
    for(const [row,[z,y,w,h]] of sections.entries()){
      for(let i=0;i<steps;i++){
        const angle=2*Math.PI*i/steps;
        p.push(w*rounded(Math.cos(angle)),y+h*rounded(Math.sin(angle)),z);
        const a=row*steps+i,b=row*steps+(i+1)%steps;
        if(row)ix.push(a-steps,b-steps,b,b,a,a-steps);
      }
    }
    const end=(sections.length-1)*steps;
    for(let i=1;i<steps-1;i++)ix.push(0,i+1,i,end,end+i,end+i+1);
    part(geometry(p,ix),finish);
  }
  if(sxv){
    sxvStreet({part,rod,oval,shield,loft,front});
  }else{
    ducatiStreet({part,rod,oval,shield,loft,front});
  }
  write(type,slug,groups,size);
}

// 1999 Biposto. Dimensions and unmodified photographic references:
// https://www.moto-data.net/ducati/748-biposto-1999/m%3Aamp
// https://images.collectingcars.com/073350/10-02-2025-AS-10.jpg
// https://images.collectingcars.com/073350/DSC02203.jpg
function ducatiStreet({part,rod,oval,shield,loft,front}){
  const line=(path,r,m,n=14)=>part(new T.TubeGeometry(new T.CatmullRomCurve3(path.map(vector)),n,r,8),m);
  const ring=(axle,x,y,z,r,w,finish)=>part(new T.TorusGeometry(r,w,6,64).rotateY(Math.PI/2).translate(x,y,z),finish,axle);
  const bolt=(s,x,y,z,r=6,m='aluminium')=>{
    rod([s*(x-6),y,z],[s*x,y,z],1.25*r,'steel',1.22*r,10);
    rod([s*x,y,z],[s*(x+3),y,z],r,m,r,6);
  };
  const sheet=(s,x,outline,finish,depth=4,r=1)=>shield(outline,depth,finish,(z,y,t)=>[s*x+depth*.5-t,y,z],r);
  const rotor=(axle,s,x,y,z,r)=>{
    const circle=(radius,count,dy=0,dz=0)=>Array.from({length:count},(_,i)=>{
      const q=Math.PI*2*i/count;
      return new T.Vector2(dz+radius*Math.cos(q),dy+radius*Math.sin(q));
    });
    const shape=new T.Shape(circle(r,64));
    shape.holes.push(new T.Path(circle(r-35,56)));
    for(let j=0;j<36;j++){
      const q=j*Math.PI/18+.011,d=r-(j%2?10:24);
      shape.holes.push(new T.Path(circle(3.25,6,d*Math.sin(q),d*Math.cos(q))));
    }
    const g=new T.ExtrudeGeometry(shape,{depth:5,bevelEnabled:false});
    part(g.rotateY(-Math.PI/2).translate(s*x,y,z),'disc',axle);
    ring(axle,s*x-2,y,z,r-33,4,'gold');
    for(let j=0;j<10;j++){
      const q=j*Math.PI/5,pt=(d,k)=>[s*x-2,y+d*Math.sin(q+k),z+d*Math.cos(q+k)];
      const [u,v,w]=pt(r-33,.14);
      rod(pt(36,0),pt(r-33,.14),11,'gold',6,8,axle);
      rod([u-6,v,w],[u+6,v,w],7,'alloy',7,8,axle);
    }
  };
  // Each curved arm broadens into both the hub and the cast bronze rim.
  for(const [axle,y,z,w] of [['wheel_F',300,723,43],['wheel_R',322,-688,73]]){
    const f=axle==='wheel_F';
    for(const s of signs)ring(axle,w*s,y,z,222,3,'bronze');
    for(let j=0;j<3;j++){
      const q=.35+j*Math.PI*2/3;
      const p=[],ix=[],steps=14;
      const sections=[[0,50,32],[43,59,29],[64,52,24],[85,37,20],[110,26,18],[155,20,17],[180,21,16],[205,31,20],[223,42,29]];
      for(const [i,[d,span,depth]] of sections.entries())for(let k=0;k<steps;k++){
        const t=Math.PI*2*k/steps,offset=Math.cos(t)*span;
        p.push(depth*Math.sin(t)+(f?0:-47+.20*d),y+d*Math.sin(q)+offset*Math.cos(q),z+d*Math.cos(q)-offset*Math.sin(q));
        const a=i*steps+k,b=i*steps+(k+1)%steps;
        if(i)ix.push(a-steps,b-steps,b,b,a,a-steps);
      }
      part(geometry(p,ix.reverse()),'bronze',axle);
      if(!f){
        const a=[-32,y+188*Math.sin(q),z+188*Math.cos(q)];
        rod([-15,a[1],a[2]],a,6,'steel',6,8,axle);
      }
    }
    rod([f?-54:-72,y,z],[f?54:75,y,z],48,'bronze',46,28,axle);
    if(f){
      for(const s of signs)rotor(axle,s,66,y,z,160);
    }else{
      rod([-86,y,z],[-61,y,z],34,'aluminium',34,22,axle);
      rod([-90,y,z],[-85,y,z],21,'ink',21,14,axle);
      ring(axle,-91,y,z,26,4,'titanium');
      for(let i=0;i<12;i++){
        const u=y+27*Math.sin(Math.PI*i/6),v=z+27*Math.cos(Math.PI*i/6);
        rod([-95,u,v],[-88,u,v],3,'steel',3,6,axle);
      }
      rotor(axle,1,74,y,z,110);
      rod([94,y,z],[108,y,z],91,'alloy',91,28,axle);
      for(let i=0;i<6;i++){
        const u=y+68*Math.sin(Math.PI*i/3),v=z+68*Math.cos(Math.PI*i/3);
        rod([105,u,v],[114,u,v],10,'steel',10,6,axle);
      }
    }
  }
  // Single-sided swingarm, chain, eccentric adjuster and yellow shock.
  sheet(1,115,[[-723,302],[-706,364],[-447,403],[-263,441],[-201,412],[-215,342],[-511,258],[-633,267]],'steel',34,9);
  line([[130,400,-687],[140,420,-434],[140,456,-244]],8,'ink');
  for(const y of [235,409]){
    const end=421+(y-322)*.49;
    rod([119,y,-688],[119,end,-180],6,'bronzeCase',6,8);
    for(let i=0;i<25;i++){
      const z=-688+i*20.3,h=y+(end-y)*i/25;
      rod([125,h,z],[133,h,z],4,'titanium',4,6);
    }
  }
  rod([111,322,-688],[154,322,-688],47,'steel',39,20);
  bolt(1,155,322,-688,24);
  for(let j=0;j<6;j++)bolt(1,119,322+66*Math.sin(j*Math.PI/3),-688+66*Math.cos(j*Math.PI/3),7);
  const spring=[];
  for(let i=0;i<=96;i++)spring.push([41*Math.cos(i*Math.PI/6),392+i*3,-238-i*.73+41*Math.sin(i*Math.PI/6)]);
  line(spring,7,'ochre',96);
  rod([0,390,-238],[0,684,-308],23,'alloy');
  rod([0,641,-296],[0,720,-317],47,'steel',42,16);
  rod([0,410,-160],[0,687,-198],46,'carbon',87,14);
  rod([0,465,-88],[0,707,25],95,'titanium',107,12);
  rod([0,300,15],[0,403,-234],73,'steel',44,12);
  rod([0,498,116],[0,806,329],130,'ink',58,14);
  rod([0,178,81],[0,390,60],114,'steel');
  rod([-177,447,-109],[155,447,-109],95,'titanium',95,36);
  rod([-180,447,-109],[-172,447,-109],75,'steel',75,28);
  rod([-187,447,-109],[-181,447,-109],63,'alloy',65,32);
  ring('body',-187,447,-109,51,2,'steel');
  rod([148,447,-109],[168,447,-109],66,'steel',65,24);
  ring('body',168,447,-109,52,3,'alloy');
  for(let j=0;j<9;j++)bolt(1,157,447+79*Math.sin(j*.698),-109+79*Math.cos(j*.698),5);
  for(let j=0;j<10;j++)bolt(-1,177,447+85*Math.cos(j*.628),-109+85*Math.sin(j*.628),4);
  for(const s of signs){
    const tubes=[
      [[-205,407],[-214,706]],[[-214,706],[133,568]],[[-210,496],[333,816]],
      [[-194,495],[-24,690]],[[-222,701],[-520,749]],[[-221,494],[-545,762]],
      [[-210,505],[39,398]],[[0,409],[199,709]],[[341,819],[435,825]]
    ];
    for(const [[z1,y1],[z2,y2]] of tubes)rod([s*116,y1,z1],[s*116,y2,z2],16,'bronze',16,12);
    rod([s*135,562,-76],[s*139,833,310],15,'bronze');
    rod([s*116,777,238],[s*56,887,431],18,'bronze');
    rod([s*104,785,237],[s*140,767,520],35,'carbon',26);
    rod([s*54,433,-223],[s*146,404,-216],37,'steel');
    line([[s*83,459,-132],[s*90,332,-207],[s*73,260,-157],[s*35,222,121]],19,'bronzeCase');
    line([[s*76,227,-217],[s*63,157,-160],[s*73,135,-15],[s*61,146,105]],19,'titanium');
    for(const [z,y] of [[-207,408],[-204,515],[-215,703]])bolt(s,135,y,z,13,'titanium');
    bolt(s,134,491,-212,9,'carbon');
    bolt(s,135,681,-216,8,'aluminium');
    rod([s*154,410,-262],[s*240,410,-262],12,'aluminium',11,12);
    for(let j=0;j<7;j++)rod([s*(170+j*9),410,-262],[s*(174+j*9),410,-262],13,'steel',13,12);
    for(const [[z,y],[z2,y2]] of [[[-268,409],[-205,397]],[[-207,397],[-217,455]],[[-217,455],[-268,409]]])
      rod([s*148,y,z],[s*148,y2,z2],9,'aluminium');
    sheet(s,141,[[-370,513],[-360,577],[-277,538],[-276,462],[-299,447]],'aluminium',13,5);
    bolt(s,151,509,-319);
    // Twin curved headers and two long oval under-seat mufflers.
    line([[s*41,196,98],[s*66,157,-115],[s*74,197,-291],[s*75,409,-338],
      [s*81,576,-357],[s*76,678,-528],[s*76,724,-604]],25,'bronzeCase',26);
    rod([s*76,709,-536],[s*76,852,-916],59,'titanium',65,28);
    rod([s*76,852,-916],[s*76,858,-936],65,'aluminium',56,28);
    rod([s*76,858,-936],[s*76,864,-959],36,'steel',34,24);
    rod([s*76,862,-955],[s*76,865,-961],27,'recess',27,24);
    for(const k of [.03,.51,.55,.96])rod([s*76,709+143*k,-536-380*k],[s*76,713+143*k,-548-380*k],61+6*k,'steel',61+6*k,22);
    rod([s*131,708,-487],[s*147,584,-553],12,'aluminium');
    rod([s*131,622,-361],[s*147,584,-553],11,'aluminium');
    rod([s*147,584,-553],[s*159,657,-607],14,'titanium');
    rod([s*159,657,-607],[s*129,651,-565],13,'titanium');
    rod([s*147,586,-554],[s*190,589,-555],10,'aluminium');
    bolt(s,152,587,-552,8);
    // Clip-ons, inverted fork tubes and radially separated brake hardware.
    const fork=t=>[102*s,300+t,723-t*.449];
    rod(fork(0),fork(275),22,'mirror',22,18);
    rod(fork(254),fork(657),27,'aluminium',25,18);
    for(const k of [0,231,484,588,649])rod(fork(k),fork(k+24),32,'steel',32,16);
    bolt(s,139,300,723,16);
    rod(fork(572),[s*281,880,395],14,'ink');
    rod([s*65,892,410],[s*227,890,399],12,'aluminium');
    sheet(s,80,[[535,304],[549,373],[596,401],[620,378],[594,295],[564,272]],'bronze',35,8);
    for(const [z,y] of [[568,317],[585,362]])bolt(s,107,y,z,10,'titanium');
    line([[s*74,363,594],[s*90,527,582],[s*91,707,442],[s*173,892,409]],4,'hose');
    rod([s*177,897,393],[s*177,933,409],13,'gold');
    rod([s*177,931,409],[s*177,954,409],21,'racing');
    rod([s*177,953,409],[s*177,960,409],22,'ink');
    line([[s*185,885,399],[s*201,877,458],[s*230,867,473],[s*306,843,423]],5,'steel');
    oval([s*306,843,423],[9,9,9],'steel');
  }
  for(const h of [784,887])rod([-122,h,723-(h-300)*.449],[122,h,723-(h-300)*.449],24,'steel');
  // Smooth tank hump, raised passenger seat and driver's saddle.
  loft([[-175,773,83,14],[-159,809,100,63],[-119,854,116,109],[-78,875,142,124],
    [-34,879,156,132],[55,878,177,129],[159,880,180,118],[228,879,161,96],
    [292,882,130,68],[336,878,102,34],[342,873,75,14]],'scarlet',.64);
  rod([0,995,84],[0,1008,84],57,'aluminium',54,32);
  rod([0,1008,84],[0,1011,84],38,'steel',39,24);
  loft([[-515,857,114,13],[-463,822,152,23],[-407,797,151,26],[-329,776,129,23],
    [-265,765,105,25],[-199,758,95,27],[-137,755,72,20]],'leather',.62);
  loft([[-934,941,79,8],[-897,936,109,28],[-798,921,128,54],[-655,876,145,85],
    [-539,824,156,96],[-457,769,150,51],[-314,726,123,42],[-201,723,93,36],[-125,740,74,16]],'scarlet',.61);
  loft([[-846,955,78,7],[-793,962,99,20],[-663,937,118,33],[-542,915,133,35],
    [-490,891,134,32],[-468,875,110,11]],'suede',.58);
  for(const s of signs){
    rod([s*36,882,-845],[s*65,669,-891],15,'carbon');
    rod([s*64,674,-886],[s*66,520,-990],10,'carbon');
    rod([s*48,735,-874],[s*172,735,-898],11,'ink');
    oval([s*168,735,-899],[31,22,31],'ink');
    oval([s*168,735,-916],[25,19,21],'amber');
    oval([s*55,931,-924],[57,27,24],'red',s*.12);
    sheet(s,139,[[-837,924],[-732,922],[-522,875],[-593,813],[-658,826]],'scarlet',19,6);
    sheet(s,156,[[-787,909],[-562,868],[-606,828],[-665,844]],'garnet',2,1);
    sheet(s,158,[[-757,902],[-577,868],[-594,853]],'recess',1,.3);
    sheet(s,117,[[-234,722],[-155,775],[149,768],[-33,661]],'scarlet',22,6);
  }
  front(-1455,[[-88,499],[88,499],[88,613],[-88,613]],'ink',7,3,.88);
  front(-1468,[[-82,506],[82,506],[82,606],[-82,606]],'racing',3,1,.88);
  for(const s of signs)rod([s*53,596,-919],[s*53,596,-949],6,'steel',6,6);
  ducatiPanels({part,rod,oval,shield,loft,front,line,sheet,bolt});
}

function ducatiPanels({part,rod,oval,shield,loft,front,line,sheet,bolt}){
  const cowl=(z,y)=>239-.000225*(y-477)**2-.000121*(z-190)**2;
  const p2=pts=>pts.map(p=>new T.Vector2(...p));
  // Subdivide a 2D fairing pattern before bending it over the radiator.
  // Holes and painted details follow the same curved surface, including
  // the ram-air channels and each fastener along the service seam.
  function patch(s,shape,m,d=0,holes=[],surface=cowl){
    const pattern=new T.Shape(p2(shape));
    for(const h of holes)pattern.holes.push(new T.Path(p2(h)));
    const flat=new T.ShapeGeometry(pattern),pos=flat.attributes.position,indices=flat.index.array;
    const points=[],ix=[],normals=[],seen=new Map();
    const vertex=([z,y])=>{
      const k=z+':'+y;
      if(seen.has(k))return seen.get(k);
      const i=points.length/3;
      points.push(s*(surface(z,y)+d),y,z);
      const dy=surface(z,y+1)-surface(z,y),dz=surface(z+1,y)-surface(z,y);
      normals.push(...new T.Vector3(s,-dy,-dz).normalize().toArray());
      seen.set(k,i);return i;
    };
    function triangle(a,b,c){
      const len=(u,v)=>Math.hypot(u[0]-v[0],u[1]-v[1]);
      const ab=len(a,b),bc=len(b,c),ca=len(c,a),long=Math.max(ab,bc,ca);
      if(long>39){
        if(long===bc)[a,b,c]=[b,c,a];
        else if(long===ca)[a,b,c]=[c,a,b];
        const mid=[(a[0]+b[0])*.5,(a[1]+b[1])*.5];
        triangle(a,mid,c);triangle(mid,b,c);
      }else ix.push(vertex(a),vertex(b),vertex(c));
    }
    const uv=i=>[pos.getX(i),pos.getY(i)];
    for(let i=0;i<indices.length;i+=3)triangle(uv(indices[i]),uv(indices[i+1]),uv(indices[i+2]));
    if(s>0)ix.reverse();
    const g=geometry(points,ix);
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    part(g,m);
  }
  // Stitch the perimeter to the inner shell. Sample each edge so the
  // reveal has the same compound curve as the outside.
  function reveal(s,outline,d,m){
    const p=[],ix=[];
    for(const [i,a] of outline.entries()){
      const b=outline[(i+1)%outline.length],n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/27);
      for(let j=0;j<n;j++){
        const t=j/n,y=a[1]*(1-t)+b[1]*t,z=a[0]*(1-t)+b[0]*t,x=cowl(z,y);
        p.push(s*x,y,z,s*(x-d),y,z);
      }
    }
    const N=p.length/3;
    for(let i=0;i<N;i+=2){
      const k=(i+2)%N;
      ix.push(i,i+1,k,k,i+1,k+1);
    }
    if(s>0)ix.reverse();
    // Two sides are visible through the hollow sport cowl.
    const g=geometry(p,ix);
    part(g,m);part(geometry(p,[...ix].reverse()),m);
  }
  const profile=[[-250,213],[-197,147],[-20,122],[202,104],[335,99],[343,139],[354,212],[378,299],
    [406,376],[446,452],[499,526],[560,589],[621,646],[595,690],[469,732],[279,772],[173,749],
    [55,695],[-57,616],[-118,554],[-85,529],[-64,504],[-55,473],[-58,433],[-75,394],[-102,369],[-184,320],[-261,267]];
  const vents=[
    [[85,647],[216,736],[343,707],[354,697],[269,596],[179,627]],
    [[-15,559],[7,596],[53,638],[94,649],[115,644],[71,623],[23,574],[5,541]],
    [[192,288],[205,339],[298,292]],
    [[284,129],[310,212],[324,208],[308,123]],
    [[-77,281],[-72,310],[-57,316],[-51,307],[-55,282],[-68,274]]
  ];
  loft([[-245,221,140,20],[-197,187,176,36],[72,158,200,46],[299,152,202,49],[342,157,183,42]],'scarlet',.42);
  loft([[181,735,145,20],[312,739,186,48],[512,741,183,41],[630,746,195,71],[726,759,132,26]],'scarlet',.52);
  loft([[430,707,144,13],[545,707,170,51],[621,702,204,57],[682,705,204,48],[741,717,178,19]],'scarlet',.64);
  loft([[245,213,171,79],[341,248,182,71],[360,282,180,29]],'ink',.52);
  loft([[165,145,192,34],[311,140,202,43],[337,145,197,44]],'scarlet',.38);
  // A radiator recessed behind the forks leaves a clear wheel arch.
  shield([[-157,264],[157,264],[167,678],[-167,678]],31,'recess',(x,y,t)=>[x,y,178+.38*y+t],4);
  for(let i=0;i<26;i++)rod([-159,282+i*14,318+i*5.32],[159,282+i*14,318+i*5.32],4,'steel',4,5);
  const glyphs={
    7:['0,8 0,10 8,10 8,8 4,0 1,0 5,8'],
    4:['0,2 0,4 4,10 7,10 7,4 8,4 8,2 7,2 7,0 4.5,0 4.5,2','2.5,4 4.5,4 4.5,7.5'],
    8:['0,1 0,4 1,5 0,6 0,9 1,10 7,10 8,9 8,6 7,5 8,4 8,1 7,0 1,0','3,6 5,6 5,8 3,8','3,2 5,2 5,4 3,4'],
    D:['0,0 0,10 6,10 8,8 8,2 6,0','3,2 3,8 5,8 5,2'],
    U:['0,2 0,10 3,10 3,2 5,2 5,10 8,10 8,2 6,0 2,0'],
    C:['0,2 0,8 2,10 7,10 8,9 8,6 5,6 5,8 3,8 3,2 5,2 5,4 8,4 8,1 7,0 2,0'],
    A:['0,0 2,10 6,10 8,0 5,0 5,2 3,2 3,0','3,4 5,4 4,8'],
    T:['0,8 0,10 8,10 8,8 5,8 5,0 3,0 3,8'],
    I:['2,0 2,10 5,10 5,0']
  };
  function text(s,str,z,y,w,h,slope,surface){
    for(const [i,k] of [...str].entries()){
      const [edge,...cuts]=glyphs[k].map(shape=>shape.split(' ').map(point=>{
        const [u,v]=point.split(',').map(Number),off=-s*w*((i+(u+v*.2)/9)/str.length-.51);
        return [z+off,y+v*h/10+off*slope];
      }));
      patch(s,edge,'pearl',2.1,cuts,surface);
    }
  }
  for(const s of signs){
    sheet(s,171,[[-184,243],[-70,245],[234,166],[294,232],[351,344],[408,548],[414,710],
      [219,735],[-76,553],[-41,382]],'ink',14,4);
    patch(s,profile,'scarlet',0,vents);
    reveal(s,profile,22,'scarlet');
    for(const [i,v] of vents.entries()){
      const deep=i===0?25:13;
      patch(s,v,i===0?'garnet':'recess',-deep);
      reveal(s,v,deep,i===0?'garnet':'scarlet');
    }
    patch(s,[[85,647],[216,736],[343,707],[337,692],[223,714],[140,659]],'garnet',1);
    patch(s,[[98,649],[212,725],[334,703],[322,689],[215,697]],'recess',-11);
    patch(s,[[92,647],[181,624],[271,593],[322,566],[232,590]],'garnet',1);
    patch(s,[[202,333],[280,301],[212,312]],'garnet',1);
    patch(s,[[-35,555],[356,229],[356,232],[-33,558]],'garnet',1);
    patch(s,[[300,763],[607,677],[600,670],[298,760]],'garnet',1);
    text(s,'748',434,626,130,51,-.27);
    for(const [z,y] of [[101,437],[246,323],[260,745],[569,661],[-48,570],[344,244],[-33,294]])
      bolt(s,cowl(z,y)+2,y,z,5,'titanium');
    oval([s*234,394,112],[14,14,42],'scarlet');
    // A separate painted front fender follows the tyre's arc.
    sheet(s,110,[[614,580],[700,604],[790,593],[764,565],[750,503],[744,413],
      [745,337],[710,336],[683,411],[664,488]],'scarlet',22,7);
    bolt(s,129,367,732);bolt(s,129,438,708);
    rod([s*162,761,545],[s*252,775,559],9,'ink');
    oval([s*251,774,563],[33,23,28],'ink');
    oval([s*253,774,578],[31,21,21],'amber');
    sheet(s,182,[[232,764],[440,789],[616,781],[656,775],[600,664]],'scarlet',22,4);
    sheet(s,195,[[573,684],[588,740],[687,733],[669,705]],'garnet',15,3);
    sheet(s,206,[[585,698],[598,730],[679,727],[664,719]],'recess',3,1);
    line([[s*160,791,348],[s*171,830,388],[s*164,825,526],[s*146,775,612]],12,'ink');
  }
  loft([[459,475,49,6],[486,512,69,11],[540,563,82,12],[603,596,106,13],[689,617,119,17],
    [768,615,110,16],[836,605,72,11],[881,582,14,4]],'scarlet');
  // Narrow twin trapezoidal lamps in the rounded fairing. The clear
  // lens ribs are modelled over the recessed reflectors.
  loft([[480,861,126,31],[543,853,173,69],[600,836,204,91],[662,810,222,98],
    [709,780,216,79],[748,766,211,74],[767,760,188,63],[777,757,147,58],
    [786,756,87,51],[790,748,33,39]],'scarlet',.61);
  for(const s of signs){
    const lens=(outline,m,d,depth=4)=>shield(outline.map(([x,y])=>[s*x,y]),depth,m,
      (x,y,t)=>[x,y,789+d+t-depth-.00069*x*x-.115*(y-752)],2);
    lens([[10,718],[14,772],[31,790],[158,808],[177,799],[181,762],[173,747],[24,707]],'ink',8,16);
    lens([[15,722],[20,770],[32,784],[157,802],[171,796],[174,763],[167,753],[26,715]],'alloy',12,8);
    lens([[24,727],[29,768],[38,778],[155,795],[164,790],[166,763],[160,759],[32,722]],'lamp',16,7);
    for(let j=0;j<13;j++){
      const x=36+j*10,y=727+j*2.58;
      rod([s*x,y,806-.00069*x*x-.115*(y-752)],[s*x,y+42-j,801-.00069*x*x-.115*(y-752)],1.1,'mirror',1,5);
    }
    rod([s*144,913,540],[s*300,1005,435],19,'ink',14);
    oval([s*310,1016,419],[80,39,38],'carbon',s*.33);
    oval([s*309,1016,400],[68,32,23],'mirror',s*.33);
    line([[s*161,849,649],[s*163,907,541],[s*155,959,424],[s*146,1003,302]],14,'scarlet');
    line([[s*145,816,420],[s*154,869,558],[s*156,866,655]],14,'ink');
  }
  // Gently domed smoke screen rising above the instruments.
  const p=[],ix=[];
  for(let i=0;i<=12;i++)for(let j=0;j<=20;j++){
    const a=i/12,b=j/10-1;
    p.push((163-19*a)*b,883+215*a+16*Math.sin(Math.PI*a)-(20+76*a)*b*b,
      686-299*a-84*b*b+31*Math.sin(Math.PI*a));
    if(i&&j){const k=p.length/3-1;ix.push(k-22,k-21,k,k,k-1,k-22)}
  }
  part(geometry(p,ix),'glass');
  part(geometry(p,[...ix].reverse()),'glass');
  line(Array.from({length:21},(_,j)=>p.slice(756+3*j,759+3*j)),3,'carbon',24);
  for(const x of [-65,41]){
    rod([x,888,525],[x,934,466],52,'ink',53,28);
    rod([x,934,466],[x,936,463],48,'aluminium',48,28);
    rod([x,936,463],[x,938,460],44,'recess',44,28);
    rod([x,937,458],[x+21,956,475],2,'scarlet');
  }
  // Lettering on the upper sides of the fuel tank.
  for(const s of signs)text(s,'DUCATI',98,939,136,25,-.09,(z,y)=>179-(y-939)*.32);
}

// Model the 2008 street trim around the axle and saddle datums. Sources:
// https://www.totalmotorcycle.com/photos/2008models/2008models-Aprilia-SXV45-55
// https://mcn-images.bauersecure.com/wp-images/52066/1440x960/466002.jpg
// Dimensions in millimetres. No reference photographs or imported logos
// are baked into the model. The striping and type are vector geometry.
function sxvStreet({part,rod,oval,shield,loft,front}){
  const paint='scarlet',metal='aluminium';
  const v2=pts=>pts.map(p=>new T.Vector2(...p));
  const line=(path,r,m,n=12)=>part(new T.TubeGeometry(new T.CatmullRomCurve3(path.map(vector)),n,r,7),m);
  function sheet(outer,holes,depth,r,transform,mat,group){
    const shape=new T.Shape(v2(outer));
    for(const hole of holes)shape.holes.push(new T.Path(v2(hole)));
    const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:r>0,bevelSize:r,bevelThickness:r,bevelSegments:2});
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++)p.setXYZ(i,...transform(p.getX(i),p.getY(i),p.getZ(i)));
    g.computeVertexNormals();
    part(g,mat,group);
  }
  function panel(s,x,outline,m,depth=5,r=1,holes=[],slope=0){
    sheet(outline,holes,depth,r,(z,y,t)=>[s*(x+slope*z)+depth*.5-t,y,z],m);
  }
  function bolt(s,x,y,z,r=8,m=metal){
    rod([s*(x-4),y,z],[s*x,y,z],r*1.35,'steel',r*1.32,10);
    rod([s*x,y,z],[s*(x+4),y,z],r,m,r,6);
  }
  // Rounded airfoils with an off-centre ridge through the top surface.
  function blade(sections,m){
    const verts=[],ix=[],loop=[[0,1],[.45,.87],[.81,.55],[1,.08],[.97,-.58],[.54,-.85],[0,-1],[-.54,-.85],[-.97,-.58],[-1,.08],[-.81,.55],[-.45,.87]];
    const n=loop.length;
    for(const [j,[z,y,x,h]] of sections.entries())for(const [i,[u,v]] of loop.entries()){
      verts.push(u*x,y+v*h,z);
      const a=j*n+i,b=j*n+(i+1)%n;
      if(j)ix.push(a-n,b,b-n,a-n,a,b);
    }
    const k=(sections.length-1)*n;
    for(let i=1;i<n-1;i++)ix.push(0,i,i+1,k,k+i+1,k+i);
    part(geometry(verts,ix),m);
  }
  function circle(r,n=24,z=0,y=0){
    return Array.from({length:n},(_,i)=>[z+r*Math.cos(Math.PI*2*i/n),y+r*Math.sin(Math.PI*2*i/n)]);
  }
  function rim(axle,z,y,width,r,thickness,mat){
    part(new T.TorusGeometry(r,thickness,6,56).rotateY(Math.PI/2).translate(width,y,z),mat,axle);
  }
  // The original 17-inch spoke and rim islands are retained. Street
  // tyres, broken-edge wave discs and calipers replace the MX parts.
  for(const [axle,z,y,w,brake] of [['wheel_F',810,300,60,160],['wheel_R',-685,315,90,120]]){
    const f=axle==='wheel_F',a=f?1:-1,b=f?65:88;
    const arc=[[0,214],[.63,214],[.76,221],[.89,235],[1,y-42],[.98,y-34],[.9,y-23],[.73,y-14],[.52,y-7],[.29,y-2],[0,y]];
    const profile=[...arc,...arc.slice(1,-1).reverse().map(([x,r])=>[-x,r]),arc[0]];
    part(new T.LatheGeometry(profile.map(([x,r])=>new T.Vector2(r,-x*w)),80)
      .rotateZ(Math.PI/2).translate(0,y,z),'rubber',axle);
    for(const s of signs){
      rim(axle,z,y,(f?43:66)*s,222,3.8,metal);
      rim(axle,z,y,w*.965*s,y-38,1.25,'hose');
      rim(axle,z,y,w*.975*s,y-45,1.15,'hose');
      // Narrow diagonal grooves follow the crown of the contact patch.
      for(let j=0;j<18;j++){
        const points=[],ix=[];
        for(let i=0;i<=5;i++){
          const [u,r]=arc[10-i];
          const angle=(j+(s>0?.42:0))*Math.PI/9+s*u*.19;
          for(const q of [-.009,.009])points.push(u*s*w,(r+1)*Math.sin(angle+q)+y,(r+1)*Math.cos(angle+q)+z);
          const t=i*2;
          if(i)ix.push(t-2,t-1,t,t,t-1,t+1);
        }
        if(s===1)ix.reverse();
        part(geometry(points,ix),'recess',axle);
      }
    }
    const edge=circle(1,100).map(([x,u],i)=>{
      const r=brake-4*(1+Math.cos(i*Math.PI*.2));
      return [x*r,u*r];
    });
    const apertures=[circle(brake-32,56)];
    for(let j=0;j<20;j++){
      // Stagger the holes to avoid collinear triangles.
      const q=Math.PI*j/10+.012;
      apertures.push(circle(4,6,(brake-18)*Math.cos(q),(brake-18)*Math.sin(q)));
    }
    sheet(edge,apertures,5,0,(u,v,t)=>[a*b-t,y+v,z+u],'disc',axle);
    for(let j=0;j<10;j++){
      const q=j*Math.PI/5,pt=(r,k)=>[a*(b-3),y+r*Math.sin(q+k),z+r*Math.cos(q+k)];
      rod(pt(27,0),pt(brake-27,.22),9,'steel',7,6,axle);
      const p=pt(brake-29,.22);
      rod([p[0]-5,p[1],p[2]],[p[0]+5,p[1],p[2]],6,metal,6,6,axle);
    }
    rod([-100,y,z],[100,y,z],16,'steel',16,12,axle);
    rod([a*(b-7),y,z],[a*b,y,z],34,metal,34,16,axle);
    if(!f){
      sheet(circle(111,48),[circle(84)],7,0,(u,v,t)=>[98-t,y+v,z+u],'steel',axle);
      for(let j=0;j<6;j++){
        const q=j*Math.PI/3;
        rod([94,y,z],[94,y+92*Math.sin(q),z+92*Math.cos(q)],12,'steel',8,6,axle);
      }
    }
  }
  // Inverted fork, yokes, black lower guards and stationary brackets.
  for(const s of signs){
    const fork=(t)=>[100*s,300+t,797-t*.44];
    for(const [lo,hi,r,m] of [[0,50,33,metal],[36,312,24,'mirror'],[317,831,29,'ink'],
      [298,342,32,'carbon'],[523,577,36,'alloy'],[748,790,37,'alloy'],[806,832,31,metal]]){
      rod(fork(lo),fork(hi),r,m,r,20);
    }
    rod([101*s,337,793],[101*s,584,690],33,'carbon',26,18);
    rod([101*s,565,698],[101*s,647,646],27,'ink',21);
    rod([102*s,305,772],[102*s,300,811],33,metal);
    bolt(s,136,300,810,19);
    rod([0,842,485],fork(545),29,'alloy',20);
    rod([0,1065,388],fork(766),27,'alloy',22);
    rod([78*s,1063,392],[78*s,1124,335],19,'steel',17);
  }
  rod([0,830,495],[0,1056,392],36,'ink',35,18);
  panel(1,68,[[624,269],[630,342],[663,377],[704,348],[699,271],[672,244]],'titanium',36,7);
  panel(-1,89,[[-720,390],[-676,447],[-586,431],[-569,400],[-647,377]],metal,25,5);
  line([[73,305,654],[76,439,697],[83,658,569],[81,888,531],[85,1108,481],[232,1163,273]],5,'hose',24);
  for(const y of [284,317,342])bolt(1,90,y,654,9,'bronzeCase');
  for(const z of [-671,-639,-605])bolt(-1,106,410,z,9,'steel');
  // Swingarm and trellis. The cast spars have true holes through them,
  // exposing the cylinders and the monoshock at both viewing angles.
  for(const s of signs){
    panel(s,125,[[-709,298],[-694,347],[-401,452],[-292,476],[-171,476],[-153,436],[-369,333],[-673,293]],metal,32,7,
      [[[-597,321],[-421,344],[-397,416],[-589,358]]]);
    panel(s,143,[[-400,351],[-374,422],[-201,456],[-362,353]],'alloy',4,2);
    panel(s,145,[[-718,303],[-707,339],[-625,330],[-627,295]],'alloy',5,2);
    bolt(s,152,315,-685,15);
    panel(s,129,[[-210,392],[-189,498],[-82,652],[-14,712],[201,695],[147,547],
      [-9,521],[-135,454],[-124,412],[-170,380]],metal,40,8,
    [[[ -111,541],[-20,667],[123,661],[7,566]],[[47,559],[153,633],[130,570]]]);
    panel(s,151,[[-194,410],[-176,499],[-84,621],[-122,499],[-102,471],[-159,427]],'alloy',3,1);
    for(const [z,y] of [[-173,430],[139,552],[-167,498]])bolt(s,155,y,z,9);
    rod([98*s,698,54],[82*s,956,353],23,'ink',18,14);
    rod([94*s,675,83],[88*s,627,154],14,'ink');
    rod([83*s,929,342],[42*s,944,431],22,'carbon');
    rod([115*s,673,-23],[113*s,739,-78],19,'aluminium');
    rod([99*s,703,148],[96*s,884,235],16,'steel');
    rod([93*s,690,102],[84*s,810,359],16,'ink',19,12);
    rod([98*s,752,116],[87*s,762,257],14,'ink');
    rod([108*s,472,-177],[84*s,781,-517],16,'alloy');
    rod([103*s,717,-48],[87*s,782,-541],14,'steel');
    rod([102*s,732,-350],[119*s,454,-252],12,'alloy');
    rod([105*s,407,-157],[108*s,373,-289],14,'alloy',9);
    rod([126*s,380,-146],[226*s,380,-146],13,'steel',14,8);
    panel(s,143,[[-458,432],[-411,451],[-395,418],[-448,405]],'ochre',2,.5);
    panel(s,146,[[-443,428],[-420,441],[-412,427],[-434,420]],'ink',1,0);
    bolt(s,128,649,-217,16,'blue');
    rod([105*s,674,-225],[112*s,611,-221],25,'steel');
    rod([54*s,463,187],[98*s,461,280],14,'steel');
  }
  rod([0,472,-198],[0,730,-261],36,'steel');
  const wire=[];
  for(let i=0;i<=120;i++)wire.push([38*Math.sin(i*Math.PI/6),495+1.8*i,-203-i*.46+38*Math.cos(i*Math.PI/6)]);
  line(wire,6,paint,120);
  for(const [lo,hi] of [[421,512],[207,377]]){
    rod([96,lo,-685],[96,hi,-146],6,'steel');
    for(let i=0;i<35;i++){
      const z=-685+15.4*i,y=lo+(hi-lo)*i/35;
      rod([99,y,z],[106,y,z],4,'alloy',4,6);
    }
  }
  // Compact 77-degree V2, wet liners, bronze side covers and cooler.
  oval([0,441,20],[132,131,192],'steel');
  oval([0,721,77],[92,111,185],'carbon');
  oval([0,771,278],[96,132,116],'ink');
  rod([-48,588,-176],[48,588,-176],73,'titanium',66,16);
  for(const deg of [-36,41]){
    const a=deg*Math.PI/180;
    const bank=t=>[0,432+Math.cos(a)*t,57+Math.sin(a)*t];
    for(const [lo,hi,r,m] of [[38,121,92,'steel'],[122,212,83,'alloy'],[213,248,93,'steel'],[249,292,81,'bronzeCase']]){
      rod(bank(lo),bank(hi),r,m,r,10);
    }
    for(let i=0;i<5;i++)rod(bank(126+17*i),bank(131+17*i),88,'titanium',88,12);
    for(const s of signs){
      const [,y,z]=bank(247);
      rod([s*55,y,z],[s*95,y,z],45,'bronzeCase',40,16);
      bolt(s,98,y,z,13);
    }
  }
  for(const s of signs){
    for(const [y,z,r,d,m] of [[405,13,107,111,'steel'],[409,12,94,125,'bronzeCase'],[409,12,82,129,'titanium'],
      [459,142,49,112,'alloy'],[393,165,36,112,metal]]){
      rod([s*50,y,z],[s*d,y,z],r,m,r*.9,24);
    }
    for(let j=0;j<9;j++)bolt(s,122,410+92*Math.cos(j*.698),13+92*Math.sin(j*.698),5);
    for(let j=0;j<10;j++)bolt(s,115,393+28*Math.cos(j*.628),165+28*Math.sin(j*.628),2.5,'steel');
    line([[s*86,437,-117],[s*160,439,-102],[s*165,394,-51],[s*165,389,51]],9,metal);
    line([[s*76,458,156],[s*92,469,275],[s*96,603,330],[s*97,747,360]],9,'hose');
    line([[s*88,543,115],[s*117,588,221],[s*118,673,256],[s*88,763,290]],11,'hose');
    line([[s*91,563,158],[s*121,568,220],[s*123,662,238],[s*118,681,300]],6,'blue');
    line([[s*111,380,-160],[s*147,380,-114],[s*157,352,-82]],7,'titanium');
    line([[s*110,505,10],[s*133,535,160],[s*123,503,212]],15,metal);
    for(const z of [64,167])bolt(s,146,523,z,7);
    rod([s*42,434,257],[s*82,557,300],24,'steel',19);
    rod([s*59,506,173],[s*75,638,292],38,'titanium',33);
  }
  blade([[-121,374,66,15],[-51,335,110,30],[62,320,118,33],[177,344,109,51],[241,401,79,49],[259,441,62,11]],'carbon');
  line([[0,628,211],[-45,521,306],[-65,454,310],[-106,511,214],[-123,525,86],[-96,544,-21],[-30,593,-147],[-34,739,-405]],21,'bronzeCase',30);
  line([[27,627,-110],[64,657,-224],[68,719,-357],[30,772,-474]],21,'titanium',16);
  line([[-115,512,214],[-132,528,137],[-135,526,84],[-129,516,42]],26,metal);
  bolt(-1,156,530,110,8);
  shield([[-133,546],[133,546],[145,771],[-145,771]],50,'recess',(x,y,z)=>[x,y,110+z+y*.37],7);
  for(let i=0;i<18;i++)rod([-123+i*14,545,363],[-123+i*14,770,446],4,'steel',4,5);

  sxvTrim({blade,panel,paint,rod,oval,shield,part,front,loft,line,bolt});
}

function sxvTrim({blade,panel,paint,rod,oval,shield,part,front,loft,line,bolt}){
  // Fitted two-tone saddle over the air box and the short, elevated tail.
  blade([[-715,937,53,16],[-551,913,107,28],[-409,870,119,61],[-269,838,118,78],
    [-159,818,100,87],[-72,822,99,79],[27,865,102,54],[141,912,108,36],[173,919,102,24]],'leather');
  blade([[-621,965,56,5],[-561,955,104,7],[-362,922,113,15],[-184,889,104,30],
    [-89,888,98,29],[-47,899,98,23],[52,915,99,17],[150,939,99,10]],'suede');
  blade([[26,832,67,34],[117,880,96,59],[213,906,113,88],[307,937,93,49],[345,902,57,29]],'carbon');
  rod([0,964,233],[0,1007,233],43,'ink',35,18);
  rod([0,1002,233],[0,1015,233],38,'steel',38,16);
  line([[0,1015,233],[0,1069,248],[0,1083,335],[0,1024,393]],6,'hose');
  blade([[-943,988,63,5],[-905,980,82,13],[-808,974,112,16],[-675,955,115,22],[-556,934,104,26],[-465,918,97,20]],'ink');
  blade([[-911,967,72,9],[-851,946,86,17],[-741,919,104,35],[-592,863,108,44],[-476,805,104,41]],'carbon');
  for(const s of signs){
    // Hot pipes go up the middle through a single heat shield. The
    // paired slanted tail outlets end near the top of the plate holder.
    line([[37*s,728,-407],[49*s,803,-526],[52*s,878,-635],[49*s,908,-733]],30,'steel');
    rod([49*s,883,-639],[49*s,933,-794],40,'titanium',34,18);
    rod([49*s,925,-774],[49*s,941,-820],39,'aluminium',32,18);
    rod([49*s,932,-796],[49*s,943,-824],23,'recess',24,16);
    rod([47*s,957,-875],[47*s,792,-961],16,'ink',13);
    rod([47*s,790,-961],[47*s,601,-1103],9,'carbon');
    rod([44*s,879,-910],[146*s,879,-922],9,'carbon');
    oval([141*s,879,-925],[37,21,24],'ink');
    oval([145*s,879,-936],[32,16,16],'amber');
    // Red subframe wing, stepped black side blade, white speed lines.
    panel(s,101,[[-506,786],[-425,731],[-291,744],[-107,816],[-38,740],[-263,663],[-322,654]],paint,24,5);
    panel(s,116,[[-283,745],[-112,806],[-52,741]],'steel',1,1);
    panel(s,115,[[-522,801],[-442,747],[-288,749],[-255,740],[-433,724]],'garnet',2,1);
    panel(s,118,[[-724,948],[-539,914],[-378,866],[-214,775],[-291,764],[-482,785]],'carbon',10,4);
    panel(s,126,[[-607,883],[-448,856],[-242,783],[-456,807]],'ink',2,.5);
    panel(s,128,[[-588,879],[-452,856],[-282,796],[-469,821]],'racing',1,0);
    panel(s,129,[[-563,875],[-467,855],[-298,811],[-484,832]],'garnet',1,0);
    panel(s,130,[[-489,845],[-309,814],[-278,778],[-424,801]],'ink',1,0);
    for(let i=0;i<3;i++)panel(s,129,[[-578+26*i,878-11*i],[-489+27*i,853-11*i],[-562+25*i,868-11*i]],'racing',1,0);
    for(const [z,y] of [[-280,783],[-291,686],[-107,746]])bolt(s,125,y,z,9);
    // Tank flank and ventilated radiator cover with swept contrasting
    // graphics. Three facets converge beneath the steering head.
    panel(s,124,[[-87,818],[85,909],[216,964],[297,933],[357,863],[314,831],[159,848],
      [27,756],[-8,742]],'ink',28,6);
    panel(s,145,[[-69,819],[130,925],[220,960],[297,929],[350,871],[264,843],[153,855],[21,763],[-4,758]],'steel',4,2);
    panel(s,150,[[45,874],[132,924],[215,955],[280,932],[213,914],[320,875],[172,893]],paint,1,1);
    panel(s,152,[[62,883],[159,899],[288,873],[138,891]],'pearl',1,.2);
    panel(s,152,[[116,918],[219,953],[274,934],[211,936],[307,887],[172,929]],'alloy',1,.3);
    panel(s,153,[[108,872],[154,918],[269,933],[324,868],[218,876]],paint,1,.3);
    panel(s,150,[[-67,822],[23,866],[107,832],[42,830],[6,764]],'ink',2,.5);
    panel(s,153,[[-43,831],[21,864],[90,840]],paint,1,.3);
    panel(s,138,[[292,929],[418,877],[497,817],[404,709],[305,526],[265,562],[339,765],[187,687],[224,761],[330,842]],'ink',23,5);
    panel(s,156,[[309,916],[403,878],[486,816],[404,712],[318,561],[287,567],[357,769],[249,729],[346,821]],'carbon',3,1);
    panel(s,159,[[315,909],[389,875],[451,828],[396,837],[429,799],[351,841]],'alloy',1,.3);
    panel(s,160,[[367,872],[397,853],[384,865]],paint,1,0);
    panel(s,159,[[342,825],[396,807],[446,762],[400,732],[350,742],[391,715],[296,664],[347,704],[366,715],[322,744],[276,742],[318,765],[393,750],[417,764],[367,794],[317,792]],'pearl',1,.2);
    panel(s,161,[[364,746],[396,737],[438,764],[392,802],[359,812],[424,766],[395,742]],'ink',1,.2);
    panel(s,160,[[332,721],[365,708],[308,670],[337,697]],paint,1,.2);
    panel(s,152,[[309,523],[333,566],[320,526],[294,489]],paint,4,1);
    for(const [z,y] of [[300,602],[201,709],[416,831]])bolt(s,159,y,z,7);
  }
  front(-936,[[-72,970],[72,970],[52,945],[-52,945]],'red',30,4);
  front(-1510,[[-85,715],[85,715],[85,599],[-85,599]],'carbon',6,3,.665);
  front(-1516,[[-79,708],[79,708],[79,606],[-79,606]],'racing',4,1,.665);
  for(const s of signs)rod([56*s,690,-1049],[56*s,690,-1062],5,'steel',5,7);

  // Swept mudguard with a red double bend and the rising black cowl.
  blade([[437,814,42,12],[504,845,77,36],[576,854,91,37],[660,849,84,31],
    [757,841,72,23],[812,826,70,25],[875,786,65,29],[922,764,55,15],[990,734,18,3]],paint);
  blade([[446,868,45,10],[548,892,83,19],[633,884,65,13],[775,862,34,5],[804,852,10,2]],'ink');
  const mask=[[-60,1169],[0,1182],[60,1169],[104,1118],[116,1075],[85,978],[57,919],[0,892],[-57,919],[-85,978],[-116,1075],[-104,1118]];
  shield(mask,57,'ink',(x,y,t)=>[x,y,1098-.62*y+t-.0018*x*x],6);
  front(1155,[[-78,1020],[0,1004],[78,1020],[55,943],[30,907],[0,899],[-30,907],[-55,943]],'steel',7,3,-.62);
  front(1168,[[-67,1006],[0,994],[67,1006],[43,939],[0,911],[-43,939]],'mirror',5,2,-.62);
  front(1178,[[-59,996],[0,984],[59,996],[39,942],[0,919],[-39,942]],'lamp',2,1,-.62);
  for(const s of signs){
    shield([[61*s,1160],[98*s,1110],[111*s,1074],[71*s,1014],[63*s,1031],[99*s,1076]],3,paint,
      (x,y,t)=>[x,y,1165-.62*y+t-.0018*x*x],1);
    panel(s,102,[[421,1088],[501,1025],[563,911],[488,921],[428,982]],'carbon',15,5);
    bolt(s,111,973,494,6);
    rod([95*s,1057,444],[192*s,1050,456],8,'carbon');
    oval([173*s,1053,454],[32,18,18],'alloy');
    oval([177*s,1054,466],[26,14,12],'amber');
    rod([58*s,1106,344],[203*s,1162,276],11,'aluminium');
    rod([199*s,1160,275],[369*s,1150,247],12,'steel');
    rod([224*s,1146,274],[241*s,1247,246],8,'ink',6);
    rod([241*s,1247,246],[323*s,1333,221],6,'ink');
    oval([330*s,1349,225],[79,41,21],'carbon',s*.48);
    oval([330*s,1350,215],[70,33,16],'mirror',s*.48);
    // Bar-end protectors sweep back to the ends of the rubber grips.
    line([[207*s,1158,302],[234*s,1130,373],[359*s,1140,365],[403*s,1140,260]],8,'aluminium');
    shield([[202*s,1153],[232*s,1179],[308*s,1190],[392*s,1164],[378*s,1117],[260*s,1104],[213*s,1118]],14,
      'ink',(x,y,t)=>[x,y,390+t-.0028*(Math.abs(x)-289)**2],4);
    line([[222*s,1148,301],[215*s,1118,378],[178*s,1195,478],[44*s,1124,470],[0,1037,415]],4,'hose');
    panel(s,136,[[724,444],[777,467],[795,414],[749,397]],paint,2,.5);
    panel(s,137,[[751,392],[796,409],[813,367],[768,350]],'ochre',1,.5);
    panel(s,139,[[762,386],[785,394],[786,375],[772,371]],'ink',1,0);
  }
  rod([221,1155,285],[221,1207,293],8,'carbon');
  rod([221,1198,293],[221,1223,293],24,'racing',24,14);
  rod([221,1223,293],[221,1228,293],26,'ink',26,14);
  shield([[-85,1116],[85,1116],[73,1068],[-73,1068]],31,'ink',(x,y,t)=>[x,y,388+t],4);
  front(382,[[-65,1108],[65,1108],[58,1079],[-58,1079]],'steel');
  sxvType({panel,part});
}

// Original small-scale lettering, including the short ascenders and
// descender of the lowercase name. Paths are reusable on either side.
function sxvType({panel}){
  const glyphs={
    a:[8,'0,6 1,8 6,8 7,7 7,0 1,0 0,1 0,4 1,5 5,5 5,6','2,3.5 5,3.5 5,1.5 2,1.5'],
    p:[8,'0,-3 0,8 6,8 7,7 7,1 6,0 2,0 2,-3','2,6.3 5,6.3 5,1.7 2,1.7'],
    r:[6,'0,0 0,8 5,8 5,6 3,6 2,5 2,0'],
    i:[3,'0,0 0,8 2,8 2,0','','0,9 2,9 2,11 0,11'],
    l:[3,'0,0 0,11 2,11 2,0'],
    S:[10,'0,0 1,2 6,2 6,4 1,4 0,5 0,9 1,10 9,10 8,8 3,8 3,6 8,6 9,5 9,1 8,0'],
    X:[11,'0,0 3.5,5 0,10 3.5,10 5,7 7,10 10,10 6.5,5 10,0 7,0 5,3 3,0'],
    V:[11,'0,10 3,10 5,3 7,10 10,10 6,0 4,0'],
    5:[9,'0,0 0,2 6,2 6,4 0,4 0,10 8,10 8,8 2,8 2,6 7,6 8,5 8,1 7,0'],
    0:[9,'1,0 0,1 0,9 1,10 7,10 8,9 8,1 7,0','2,2 6,2 6,8 2,8']
  };
  for(const s of signs){
    function text(word,x,z,y,w,h,m,slope=0,slant=.15){
      const span=[...word].reduce((a,c)=>a+glyphs[c][0],0);
      let start=-span*.5;
      for(const c of word){
        const [advance,outer,hole,extra]=glyphs[c];
        const contour=path=>path.split(' ').map(p=>{
          const [u,v]=p.split(',').map(Number),dz=-s*(start+u+v*slant)*w/span;
          return [z+dz,y+h*v/10+dz*slope];
        });
        panel(s,x,contour(outer),m,.48,0,hole?[contour(hole)]:[]);
        if(extra)panel(s,x,contour(extra),m,.48,0);
        start+=advance;
      }
    }
    text('SXV',132,-375,796,111,22,'pearl',-.20,.42);
    text('550',123,-163,763,53,13,'pearl',.08,.25);
    text('aprilia',155,209,883,139,35,'pearl',-.05);
    text('aprilia',132,13,395,111,29,'steel');
    text('aprilia',139,765,421,44,13,'pearl',.36);
  }
}

function write(type,slug,groups,size){
  // Plain float positions, indexed triangles, and finish channels shared
  // across both the live GLTFLoader and Tools/bake.mjs.
  const box=new T.Box3(),meshes=[];
  for(const [key,pieces] of groups){
    const g=mergeGeometries(pieces);
    g.computeBoundingBox();box.union(g.boundingBox);
    meshes.push([key,g]);
  }
  const mid=box.getCenter(new T.Vector3());mid.y=box.min.y;
  const scale=vector(size).divide(box.getSize(new T.Vector3())).multiplyScalar(.001);
  const out={asset:{version:'2.0',generator:'Breakline Tools/bikes.mjs',copyright:'Adapted from https://tevy.dev/models/'+slug+' (CC0 1.0)'},
    scene:0,scenes:[{nodes:[]}],nodes:[],materials:[],meshes:[],buffers:[{byteLength:0}],bufferViews:[],accessors:[]};
  const bytes=[];
  function store(data,ext={}){
    const index=data instanceof Uint32Array,view=out.bufferViews.length;
    out.bufferViews.push({buffer:0,byteOffset:out.buffers[0].byteLength,byteLength:data.byteLength,target:index?34963:34962});
    bytes.push(Buffer.from(data.buffer,data.byteOffset,data.byteLength));out.buffers[0].byteLength+=data.byteLength;
    return out.accessors.push({bufferView:view,componentType:index?5125:5126,type:index?'SCALAR':'VEC3',count:data.length/(index?1:3),...ext})-1;
  }
  let triangles=0;
  for(const [name,g] of meshes){
    g.translate(...mid.clone().negate().toArray()).scale(...scale.toArray());
    const finish=name.split('_').at(-1),[hex,metallicFactor,roughnessFactor]=finishes[finish];
    let material=out.materials.findIndex(m=>m.name===finish);
    if(material===-1)material=out.materials.push({name:finish,pbrMetallicRoughness:{
      baseColorFactor:[...new T.Color('#'+hex).toArray(),1],metallicFactor,roughnessFactor}})-1;
    const POSITION=store(g.attributes.position.array,{min:g.boundingBox.min.toArray(),max:g.boundingBox.max.toArray()});
    const NORMAL=store(g.attributes.normal.array),indices=store(Uint32Array.from(g.index.array));
    const mesh=out.meshes.push({name,primitives:[{attributes:{POSITION,NORMAL},indices,material}]})-1;
    out.scenes[0].nodes.push(out.nodes.push({mesh,name})-1);
    triangles+=g.index.count/3;
  }
  const ints=(...v)=>Buffer.from(new Uint32Array(v).buffer);
  let json=Buffer.from(JSON.stringify(out));
  json=Buffer.concat([json,Buffer.alloc((-json.length)&3,32)]);
  const n=out.buffers[0].byteLength;
  const glb=Buffer.concat([ints(0x46546c67,2,28+json.length+n,json.length,0x4e4f534a),json,ints(n,0x004e4942),...bytes]);
  fs.writeFileSync('Match/public/art/motor'+type+'.glb',glb);
  console.log(slug,triangles,'triangles,',meshes.length,'parts,',glb.length,'bytes');
}
await decoder.ready;
for(const source of sources)if(!process.argv[3]||source[0]===Number(process.argv[3]))await build(source);
