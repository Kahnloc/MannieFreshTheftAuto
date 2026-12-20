import * as T from './lib/three.js';
import {fleet,isBike} from './city.mjs';

// Contact shadows and tree grates follow the high-detail prop streaming radius.
// Ground quads never add a collision edge or change how vehicles take kerbs.
export function roadside(scene,w,painted){
  const plane=new T.PlaneGeometry().rotateX(-Math.PI/2);
  const scratch=new T.Object3D(),rows=[];
  const circle=painted((c,u,v)=>{
    const g=c.createRadialGradient(u*.5,v*.5,0,u*.5,v*.5,u*.5);
    for(const [at,a] of [[0,.91],[.21,.68],[.45,.36],[1,0]])g.addColorStop(at,'rgba(19,13,10,'+a+')');
    c.fillStyle=g;c.fillRect(0,0,u,v)
  },128,128);
  const grille=painted((c,u,v)=>{
    c.fillStyle='#645343';c.fillRect(0,0,u,v);
    c.fillStyle='#353635';c.fillRect(4,4,u-8,v-8);
    c.translate(u/2,v/2);
    for(let i=0;i<24;i++){
      c.rotate(Math.PI/12);c.fillStyle='#16191a';c.fillRect(-7,62,14,300);c.fillStyle='#545354';c.fillRect(-11,62,4,300)
    }
    for(let radius of [66,94,173,222]){
      c.strokeStyle='#4a4841';c.lineWidth=10;c.beginPath();c.arc(0,0,radius,0,7);c.stroke()
    }
    c.fillStyle='#261c15';c.beginPath();c.arc(0,0,60,0,7);c.fill()
  },512,512);
  const contact=new T.InstancedMesh(plane,new T.MeshBasicMaterial({map:circle,transparent:true,depthWrite:false}),512);
  const bases=new T.InstancedMesh(plane,new T.MeshStandardMaterial({map:grille,metalness:.51,roughness:.71}),256);
  for(const mesh of [contact,bases]){mesh.frustumCulled=false;scene.add(mesh);mesh.count=0}
  bases.receiveShadow=true;
  const sizes={palm:3.4,oak:4.6,hydrant:1.5,bin:1.68,light:.89,shelter:6,meter:.75};
  for(const [key,x,y,z,a,scale] of [...w.props,...w.palms.map(([x,z])=>['palm',x,.055,z,0,1])]){
    const width=sizes[key];if(!width)continue;
    const tree=key==='palm'||key==='oak';
    if(tree&&Array.from(w.near(x,z)).some(b=>b.l<x&&x<b.r&&b.t<z&&z<b.f&&b.h>1&&b.r-b.l>6))continue;
    scratch.position.set(x,y+.004,z);scratch.rotation.y=a;scratch.scale.set(width,1,key==='shelter'?2.8:width);
    scratch.updateMatrix();const matrix=scratch.matrix.clone();
    scratch.scale.set(1.38*scale,1,1.38*scale);scratch.position.y=y+.002;scratch.rotation.y=0;scratch.updateMatrix();
    rows.push({x,z,matrix,base:tree?scratch.matrix.clone():null})
  }
  const track=painted((c,w,h)=>{
    for(let i=0;i<w;i++){
      const edge=Math.min(i,w-i);
      c.fillStyle='rgba(9,7,6,'+Math.min(.79,edge/9)*(.74+.2*Math.cos(i*.33)+.055*Math.sin(i))+')';
      c.fillRect(i,0,1,h)
    }
  },64,16);
  const strips=new T.InstancedMesh(plane,new T.MeshBasicMaterial({map:track,transparent:true,depthWrite:false,opacity:.53}),360);
  const opacity=new T.InstancedBufferAttribute(new Float32Array(360),1);
  strips.geometry=plane.clone();strips.geometry.setAttribute('life',opacity);
  strips.material.onBeforeCompile=s=>{
    s.vertexShader='attribute float life;varying float mask;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nmask=life;');
    s.fragmentShader='varying float mask;\n'+s.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.a*=mask;')
  };
  strips.count=0;strips.frustumCulled=false;scene.add(strips);
  const last=new Map(),segments=[];let px=Infinity,pz=Infinity;
  return function draw(p,vehicles,time){
    if(Math.hypot(px-p.x,pz-p.z)>4){
      px=p.x;pz=p.z;contact.count=bases.count=0;
      for(const r of rows){
        if((r.x-px)**2+(r.z-pz)**2>91**2)continue;
        if(contact.count<contact.instanceMatrix.count)contact.setMatrixAt(contact.count++,r.matrix);
        if(r.base&&bases.count<bases.instanceMatrix.count)bases.setMatrixAt(bases.count++,r.base)
      }
      contact.instanceMatrix.needsUpdate=bases.instanceMatrix.needsUpdate=true
    }
    for(const c of vehicles){
      if(!c.driver||c.down||Math.abs(c.s)<4||(Math.abs(c.drift)<2.1&&c.braking<.71)||Math.hypot(c.x-p.x,c.z-p.z)>85){
        last.delete(c.id);continue
      }
      const old=last.get(c.id);
      if(old&&Math.hypot(old.x-c.x,old.z-c.z)<.29)continue;
      const pts=[];
      for(const side of isBike(c.t)?[0]:[-1,1]){
        const wheel=fleet[c.t][5]*.399*side,offset=fleet[c.t][6]*.29;
        const x=c.x+Math.cos(c.a)*wheel-Math.sin(c.a)*offset;
        const z=c.z+Math.sin(c.a)*wheel+Math.cos(c.a)*offset;
        const pair=old?.pts[pts.length];pts.push({x,z});
        if(!pair)continue;
        const len=Math.hypot(x-pair.x,z-pair.z);if(len>6)continue;
        scratch.position.set((pair.x+x)*.5,.039,(pair.z+z)*.5);
        scratch.rotation.y=Math.atan2(x-pair.x,z-pair.z);scratch.scale.set(.224,1,len+.045);scratch.updateMatrix();
        segments.push({time,matrix:scratch.matrix.clone()})
      }
      last.set(c.id,{x:c.x,z:c.z,pts})
    }
    while(segments.length>360||segments.length&&time-segments[0].time>11)segments.shift();
    strips.count=segments.length;
    for(let i=0;i<segments.length;i++){
      const s=segments[i];strips.setMatrixAt(i,s.matrix);
      opacity.setX(i,Math.min(1,(11-time+s.time)/3))
    }
    if(strips.count){strips.instanceMatrix.needsUpdate=true;opacity.needsUpdate=true}
  }
}

