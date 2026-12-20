// Port Sol's east inlet. Terrain, the timber rescue station and the
// boardwalk share the sand and timber materials with the outer beach.
import * as T from './lib/three.js';
import {mergeGeometries} from './lib/BufferGeometryUtils.js';

export function eastTide(x,z){
  const run=z+(z< -125?187:z<0?62:-63);
  const reach=z< -125?161:z<0?159:162;
  return x-reach+.0051*run*run+3.14*Math.sin(.139*run)+.72*Math.sin(.45*run+.33);
}
export function eastGrade(x,z){
  const t=eastTide(x,z);
  const ledge=T.MathUtils.smoothstep(x,143,151);
  const dry=.5+.25*Math.sin(z*.28+x*.44)+.25*Math.sin(z*.62-x*.14);
  const swale=(1-T.MathUtils.smoothstep(-t,5,12))*.32;
  return -.32+Math.min(.328+.14*ledge*dry,Math.max(-.64,-t*(.06+swale*.097)))
}
function foreshore(center=-187.5){
  const points=[],uv=[],colors=[],index=[];
  const dry=new T.Color(0xe1ccac),wet=new T.Color(0x928470);
  const n=29,m=84;
  for(let j=0;j<=m;j++){
    const z=center-44.5+j*89/m;
    for(let i=0;i<=n;i++){
      const x=143+i*29/n,y=eastGrade(x,z);
      const tint=wet.clone().lerp(dry,T.MathUtils.smoothstep(-eastTide(x,z),.9,5.7));
      const dx=Math.max(0,Math.abs(x-151.45)-3.13),dz=Math.max(0,Math.abs(z+(center< -125?173.8:59.3))-2.95);
      const ao=.36*Math.exp(-.41*(dx*dx+dz*dz))+.35*Math.exp(-1.11*(x-143))
        +.23*Math.exp(-.37*Math.max(0,Math.abs(x-148.4)-2.1)**2)*beachShade(z);
      tint.multiplyScalar(1-ao+.023*Math.sin(x+z*5.1));
      points.push(x,y,z);uv.push(.18*x,.18*z);colors.push(...tint.toArray());
      if(i<n&&j<m){
        const a=j*(n+1)+i,b=a+n+1;
        index.push(a,b,a+1,a+1,b,b+1)
      }
    }
  }
  const g=new T.BufferGeometry();
  for(const [key,arr,size] of [['position',points,3],['uv',uv,2],['color',colors,3]])
    g.setAttribute(key,new T.Float32BufferAttribute(arr,size));
  g.setIndex(index);g.computeVertexNormals();return g
}

function beachShade(z){
  const d=z>0?Math.abs(z-62.5):Math.abs(z+62.5);
  if(z< -125||d>33||z<0&&d<15)return 0;
  return Math.exp(-.21*(d-Math.round(d/9.5)*9.5)**2)
}
function rescueDeck(center=-173.8){
  const pieces=[];
  const sail=0xffeaca,teal=0x21878b,coral=0xda5030,cedar=0x905539,
    water=0x263e48,bronze=0x594032,light=0xffd994;
  const station=new T.Matrix4().makeRotationY(center< -125?.22:-.29).setPosition(151.45,0,center);
  function place(g,col,timber=false){
    const {position:p,uv,normal}=g.attributes,colors=[],tint=new T.Color(col);
    for(let i=0;i<p.count;i++){
      const shade=.72+.28*Math.max(0,normal.getY(i));
      colors.push(tint.r*shade,tint.g*shade,tint.b*shade);
      if(col===light)uv.setX(i,80+uv.getX(i));
      else if(timber)uv.setXY(i,40+.34*(p.getX(i)+p.getZ(i)),.64*p.getY(i));
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    pieces.push(g.applyMatrix4(station))
  }
  function board(x,y,z,w,h,d,c,pitch=0,roll=0){
    place(new T.BoxGeometry(w,h,d).rotateX(pitch).rotateZ(roll).translate(x,y,z),c,c===cedar||c===sail)
  }
  function spar(a,b,r,tone){
    const start=new T.Vector3(...a),end=new T.Vector3(...b);
    const g=new T.CylinderGeometry(r,r,start.distanceTo(end),7);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),end.clone().sub(start).normalize()));
    g.translate(...start.lerp(end,.5).toArray());place(g,tone)
  }
  // Raised platform on splayed piles with diagonal storm bracing.
  for(const s of [-1,1]){
    for(const k of [-1,1]){
      spar([2.64*s,-.57,k*2.46],[1.93*s,2.86,k*1.89],.18,cedar);
      spar([s*2.37,.35,2.36*k],[-s*1.99,2.45,k*1.94],.075,bronze);
    }
    board(0,2.47,s*1.91,6.42,.3,.21,cedar);
    board(s*3.17,2.67,0,.16,.34,6.29,sail);
    board(0,2.67,s*3.1,6.39,.34,.15,teal);
    // Stainless handrail, sockets and middle cables, open at the stair.
    for(let i=-3;i<=3;i++){
      spar([i,2.75,s*3],[i,3.79,s*3],.039,sail);
      if(s===1||i<0||i>2)spar([s*3.03,2.75,i],[s*3.03,3.79,i],.039,sail);
    }
    for(const y of [3.12,3.43,3.79]){
      const r=y>3.5?.047:.012;
      spar([-3.05,y,s*3],[3.05,y,s*3],r,sail);
      spar([s*3.03,y,-3],[s*3.03,y,s===1?3:-.4],r,sail);
      if(s<0)spar([s*3.03,y,1.24],[s*3.03,y,3],r,sail)
    }
  }
  board(0,2.723,0,6.29,.18,6.14,cedar);
  for(let i=0;i<14;i++)board(-3.29-i*.314,2.70-i*.188,.42,.323,.113,1.73,cedar);
  for(const s of [-1,1]){
    const z=.42+s*.84;
    spar([-7.58,.05,z],[-3.12,2.55,z],.1,bronze);
    spar([-7.56,1.14,z],[-3.03,3.79,z],.064,sail);
    for(let i=0;i<4;i++)spar([-7.55+i*1.49,.01+i*.88,z],[-7.55+i*1.49,1.1+i*.88,z],.055,teal)
  }
  // Recessed glazed cabin, narrow louvres and a cantilevered fly roof.
  board(.23,3.45,-.22,3.84,1.31,3.58,teal);
  board(.23,4.85,-.22,3.72,1.61,3.44,water);
  for(let i=0;i<9;i++){
    board(.23,2.91+i*.139,-.22,3.89,.034,3.64,i===7?sail:0x12666e);
  }
  for(const s of [-1,1]){
    for(let i=-2;i<=2;i++){
      board(.23+s*1.91,4.83,-.22+i*.865,.105,1.64,.09,sail);
      board(.23+i*.937,4.83,-.22+s*1.77,.091,1.64,.109,sail);
    }
    board(.23+s*1.926,5.46,-.22,.088,.12,3.59,light);
    board(.23,5.46,-.22+s*1.795,3.9,.12,.084,light);
    board(.23+s*2.19,5.96,-.22,.103,.087,4.35,sail);
    board(.23,5.96,-.22+s*2.18,4.38,.087,.103,sail);
  }
  board(.23,4.07,-.22,4.07,.116,3.84,sail);
  board(.23,5.68,-.22,4.99,.18,4.81,bronze);
  board(.23,5.845,-.22,5.19,.182,4.99,coral);
  board(.23,6.17,-.22,5.36,.21,5.23,teal,0,.084);
  for(let i=-7;i<=7;i++)board(.23+i*.345,6.29+i*.029,-.22,.049,.038,5.26,sail);
  spar([1.97,6.11,1.25],[1.97,8.34,1.25],.042,sail);
  // Sewn pennant with a folded trailing edge.
  const flag=new T.PlaneGeometry(1.26,.72,7,2),p=flag.attributes.position;
  for(let i=0;i<p.count;i++){
    const u=p.getX(i)+.63;
    p.setXYZ(i,1.97-u,7.88+p.getY(i)-u*.136,1.25+u*.112*Math.sin(7*u));
  }
  flag.computeVertexNormals();place(flag,coral);
  for(const [dx,dz] of [[-3.09,-1.77],[3.1,0]]){
    place(new T.TorusGeometry(.32,.085,6,24).rotateY(Math.PI/2).translate(dx,3.31,dz),coral)
  }
  return mergeGeometries(pieces)
}

export function eastShoreMeshes(){
  return [['shoal',foreshore()],['strandClub',rescueDeck()]]
}

// The seafront sits behind the invisible arena limit. The entire route
// down the pavement stays unobstructed, including the crossings at 0 and -125.
function promenadeWall(center){
  const parts=[];
  function add(g,x,y,z,c,lit=false,angle=0){
    const shade=new T.Color(c),{position,normal,uv}=g.attributes;
    const colors=new Float32Array(position.count*3);
    for(let i=0;i<position.count;i++){
      const t=lit?1:.63+.29*Math.max(0,normal.getY(i))+.08*uv.getY(i);
      colors.set([shade.r*t,shade.g*t,shade.b*t],i*3);
      if(lit)uv.setX(i,80+uv.getX(i));
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    parts.push(g.rotateY(angle).translate(x,y,z))
  }
  function slab(x,y,z,w,h,d,c,lit=false){
    add(new T.BoxGeometry(w,h,d),x,y,z,c,lit)
  }
  const stone=0xd3baa0,cream=0xf5dfc1,bronze=0x594435;
  slab(142.808,.315,center,.468,.565,89,0x766251);
  const d=89/42;
  for(let i=0;i<42;i++){
    const z=center-44.5+(i+.5)*d;
    slab(142.753,.326,z,.416,.491,d-.014,[stone,0xdac4ae,0xcbb099,0xe2ceb8][i%4]);
    slab(142.796,.625,z,.611,.089,d-.009,cream)
  }
  for(let i=-4;i<=4;i++){
    const z=center+i*10.5;
    slab(142.8,.313,z,.713,.618,.769,stone);
    slab(142.8,.653,z,.762,.088,.822,cream);
    for(const s of [-1,1]){
      const face=142.8+s*.366;
      slab(face,.347,z,.042,.398,.477,bronze);
      slab(face+s*.023,.344,z,.024,.327,.421,0xffdd92,true);
      for(const lateral of [-.127,0,.127])slab(face+s*.039,.344,z+lateral,.022,.335,.018,bronze);
    }
    for(const [r,h,y,c] of [[.183,.042,.717,bronze],[.131,.204,.835,0xffebb1],[.159,.042,.952,bronze]]){
      add(new T.CylinderGeometry(r,r,h,8),142.8,y,z,c,y===.835)
    }
  }
  if(center> -125){
    // Cabanas have alternate panels, exposed piping and separate reclined
    // backrests. Keep each foot on the dry part of the sloping beach.
    for(let i=-3;i<=3;i++){
      if(center<0&&Math.abs(i)<2)continue;
      const z=center+9.5*i,x=148.4+.48*Math.sin(i*9.41+center);
      const y=eastGrade(x,z),a=i*1.39;
      add(new T.CylinderGeometry(.037,.049,2.59,7),x,y+1.25,z,bronze);
      for(let j=0;j<10;j++){
        add(new T.CylinderGeometry(.125,1.93,.62,2,1,true,0,Math.PI/5),
          x,y+2.455,z,j%2?cream:i%2===0?0xb75540:0x227380,false,j*Math.PI/5+a);
        add(new T.CylinderGeometry(1.93,1.94,.16,2,1,true,0,Math.PI/5),
          x,y+2.065,z,j%2?0xe4ccaa:i%2===0?0x963e32:0x1e575c,false,j*Math.PI/5+a);
      }
      for(const s of [-1,1]){
        const w=z+s*.827,ground=eastGrade(x+.46,w);
        slab(x+.54,ground+.29,w,2.13,.137,.814,0x80583d);
        slab(x+.84,ground+.402,w,1.49,.108,.738,cream);
        add(new T.BoxGeometry(.837,.123,.749).rotateZ(-.688),x-.185,ground+.645,w,cream);
        for(const k of [-1,1])slab(x+.54+k*.832,ground+.075,w,.087,.354,.656,bronze)
      }
    }
  }
  return mergeGeometries(parts)
}

export function beachFrontMeshes(){
  return [
    ['shoal',mergeGeometries([foreshore(-62.5),foreshore(62.5)])],
    ['strandClub',mergeGeometries([rescueDeck(-59.3),...[-187.5,-62.5,62.5].map(promenadeWall)])]
  ]
}
