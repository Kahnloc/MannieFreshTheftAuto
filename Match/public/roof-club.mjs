import * as T from './lib/three.js';
import {rng} from './city.mjs';
import {terracePalms} from './highrises.mjs';

// One sight line across Mirador. The roof garden stands on the penthouse
// above the west avenue. Its planters use the existing animated palm canopy.
export const court={x:-164.5,z:-85.5,y:24.43};
const beds=[[-12.9,-12.62,1.04],[-8.6,-12.62,.81],[1.6,-12.62,.94],[9.5,-12.62,.87],
  [13.4,-12.62,1.19],[-13.1,11.8,.8],[-8.2,11.8,.97],[3.2,11.8,.88],[12.9,11.8,1.09]];
export function rooftopTrees(){
  return beds.map(([x,z,s],i)=>['palm',court.x+x,court.y+.44,court.z+z,i*2.4%6.28,s]).concat(terracePalms())
}

// Shared indexed mesh, vertex-painted in linear space. Store only the final
// stream in the client. The same vertices are exported to the native bake.
export function roofClub(guests){
  const points=[],colors=[],coords=[],indices=[],rand=rng(72028);
  const tint=new T.Color(),pos=new T.Vector3(),turn=new T.Quaternion();
  const chalk=0xf5eee3,gunmetal=0x28393c,mesh=0x215348,wood=0x996447,azure=0x2d5573;
  function place(g,x,y,z,color,scale=1,angle=0,shade=null){
    const p=g.attributes.position,c=g.attributes.color,offset=points.length/3;
    const spin=typeof angle==='number'?turn.setFromAxisAngle(up,angle):angle;
    tint.setHex(color);
    for(let i=0;i<p.count;i++){
      pos.fromBufferAttribute(p,i).multiplyScalar(scale).applyQuaternion(spin);
      const k=shade?shade(pos.x,pos.z):1;
      points.push(court.x+x+pos.x,court.y+y+pos.y,court.z+z+pos.z);
      coords.push(pos.x,pos.z);
      colors.push(k*tint.r*(c?c.getX(i):1),k*tint.g*(c?c.getY(i):1),k*tint.b*(c?c.getZ(i):1))
    }
    const idx=g.index;
    for(let i=0;i<(idx?.count??p.count);i++)indices.push(offset+(idx?idx.getX(i):i))
  }
  const up=new T.Vector3(0,1,0);
  const box=(x,y,z,w,h,d,c)=>place(new T.BoxGeometry(w,h,d),x,y,z,c);
  function tube(a,b,r,c,sides=6){
    const delta=new T.Vector3(...b).sub(new T.Vector3(...a));
    const g=new T.CylinderGeometry(r,r,delta.length(),sides,1,true);
    const q=new T.Quaternion().setFromUnitVectors(up,delta.normalize());
    place(g,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,c,1,q)
  }
  const centre=-2.5;
  box(0,.027,centre,30.36,.059,18.34,0x327663);
  const pad=new T.PlaneGeometry(26.8,14.7,64,34).rotateX(-Math.PI/2);
  place(pad,0,.064,centre,0x457960,1,0,(x,z)=>{
    const edge=Math.min(13.4-Math.abs(x),7.35-Math.abs(z));
    return .95+.078*rand()+.024*Math.sin(x*1.2+z*.74)-.17*Math.exp(-1.6*edge)
  });
  const line=(x,z,w,d,c=chalk)=>box(x,.079,centre+z,w,.016,d,c);
  function arc(x,r,start,length){
    const g=new T.RingGeometry(r-.04,r+.04,72,1,start,length).rotateX(-Math.PI/2);
    place(g,x,.092,centre,chalk)
  }
  line(0,0,.092,14.7);
  arc(0,1.8,0,2*Math.PI);
  for(const sign of [-1,1]){
    line(0,sign*7.35,26.87,.082);line(sign*13.4,0,.082,14.7);
    box(sign*10.5,.069,centre,5.79,.006,4.88,azure);
    line(sign*7.61,0,.086,4.9);
    arc(sign*7.61,1.8,0,Math.PI*2);
    const from=sign>0?Math.PI:0;
    arc(sign*11.82,6.37,from-Math.PI/2,Math.PI);
    arc(sign*11.82,1.23,from-Math.PI/2,Math.PI);
    for(const side of [-1,1]){
      line(sign*10.5,side*2.45,5.8,.086);
      line(sign*12.61,side*6.37,1.59,.083);
      for(let i=0;i<4;i++)line(sign*(8.43+i*.91),side*2.59,.074,.22)
    }
    const pole=14.45*sign,back=12.18*sign,rim=11.83*sign;
    box(pole,1.61,centre,.19,3.18,.19,gunmetal);
    box(pole,.97,centre,.43,1.91,.43,0x16434a);
    tube([pole,2.55,centre],[back,3.36,centre],.082,gunmetal);
    for(const s of [-1,1])tube([pole,3.12,centre],[back,3.62,centre+s*.75],.047,gunmetal);
    box(back,3.59,centre,.072,1.17,1.85,chalk);
    for(const s of [-1,1]){
      box(back-.039*sign,3.34,centre+s*.31,.018,.49,.048,0xcd5333);
      box(back-.039*sign,3.34+s*.232,centre,.018,.046,.66,0xcd5333)
    }
    box(back-.09*sign,3.113,centre,.22,.098,.18,gunmetal);
    place(new T.TorusGeometry(.236,.022,5,24).rotateX(-Math.PI/2),rim,3.125,centre,0xff5834);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      tube([rim+.229*Math.cos(a),3.12,centre+.229*Math.sin(a)],
        [rim+.136*Math.cos(a+.55),2.74,centre+.136*Math.sin(a+.55)],.009,chalk,3)
    }
  }
  // Welded wire backstops and side rails with a clear walk-in opening.
  for(const s of [-1,1]){
    const x=15.13*s,z=centre+s*9.05;
    const h=3.86;
    for(let i=0;i<=8;i++)box(x,h*.5,centre+(i-4)*2.26,.081,h,.084,mesh);
    for(let i=0;i<=15;i++)box(x,.087+i*.25,centre,i%15?.018:.085,i%15?.018:.074,18.12,mesh);
    for(let i=0;i<72;i++)box(x,h*.5,centre+(i-35.5)*.25,.015,h,.015,mesh);
    for(const side of [-1,1]){
      const w=s>0?14.14:15.13,u=side*(15.13-w*.5);
      box(u,.232,z,w,.36,.131,chalk);
      for(let i=0;i<=6;i++)box(u+(i/6-.5)*w,1.157,z,.065,2.2,.065,mesh);
      for(let i=0;i<10;i++)box(u,.432+i*.201,z,w,i===9?.065:.019,.032,mesh);
    }
    for(const side of [-1,1]){
      const u=11.53*s,v=centre+9.14*side;
      tube([u,.09,v],[u,5.61,v],.064,gunmetal,8);
      box(u,5.5,v,1.19,.33,.38,gunmetal);
      box(u,5.48,v-side*.19,1.04,.26,.041,0xffefcf)
    }
  }
  // Garden terrace, shade slats, changing room, timber benches and pots.
  box(9.3,1.51,10.06,5.1,3,5.22,0xe5dfcd);
  box(9.31,3.061,10.06,5.68,.177,5.73,chalk);
  box(6.72,1.28,9.97,.115,2.49,1.73,0x435d5b);
  box(9.32,1.86,7.42,3.85,1.25,.13,0x335057);
  for(const x of [-11.6,-5.9,.04]){
    for(const z of [7.52,11.04])box(x,1.45,z,.144,2.9,.144,wood);
    box(x,2.867,9.25,.21,.32,4.28,wood);
    for(const z of [8.62,10.45]){
      box(x+1.66,.282,z,2.64,.49,.57,0x524e45);
      for(const t of [-.22,0,.22])box(x+1.66,.56,z+t,2.89,.08,.176,0xbf8559)
    }
  }
  for(let i=0;i<12;i++)box(-5.77,3.062,7.12+.38*i,12.64,.108,.227,0xe7d8b2);
  for(const [x,z] of beds){
    place(new T.CylinderGeometry(.81,.64,.65,12),x,.322,z,0xe9dfc5);
    place(new T.CylinderGeometry(.69,.69,.05,12),x,.67,z,0x45402f)
  }
  for(const [id,x,z,a] of [[4,-7.23,-4.7,1.24],[0,-6.1,-.22,1.76],
    [5,4.85,4.39,2.7],[1,-3.32,7.02,2.87]]){
    const g=guests.getObjectByName('guest'+id).geometry;
    place(g,x,z>6.6?.015:.073,z,0xfff4ea,.96+rand()*.075,a)
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
  return g
}

export function clubScene(scene,guests){
  const club=new T.Mesh(roofClub(guests),new T.MeshStandardMaterial({vertexColors:true,roughness:.76}));
  club.name='Mirador roof club';club.castShadow=true;club.receiveShadow=true;scene.add(club);
  return eye=>{
    club.visible=(eye.x-court.x)**2+(eye.z-court.z)**2<194**2
  }
}
