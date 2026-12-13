import * as T from './lib/three.js';
import {lengths} from './objects.mjs';
import {rng} from './city.mjs';
const V=T.Vector3;
const jitter=()=>Math.random()-.5;
function cloudMap(haze){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d'),random=rng(41);
  for(let i=0;i<(haze?83:1);i++){
    const a=random()*6.28,r=haze?random()*37:0,x=64+Math.cos(a)*r,y=64+Math.sin(a)*r;
    let g=ctx.createRadialGradient(x,y,0,x,y,haze?9+18*random():63);
    g.addColorStop(0,haze?'#ffffff86':'#ffffffff');g.addColorStop(.43,haze?'#ffffff39':'#ffffff71');g.addColorStop(1,'#ffffff00');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
  }
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;return t
}
// One short trace for an instantaneous shot. The projectile trail instead
// follows authoritative positions and disappears with its snapshot ID.
export function actionEffects(scene,camera){
  const sparks=cloudMap(false),haze=cloudMap(true),lineGeo=new T.BoxGeometry(),core=new T.SphereGeometry(1,12,9);
  const glow=new T.PointLight(0xff9540,0,11),light=new T.PointLight(0xffbc69,0,16);scene.add(glow,light);
  const particles=[],flying=new Map();
  const streak=new T.MeshBasicMaterial({color:0xffdb94,transparent:true,opacity:.62,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
  // Reuse a fixed pool of electric arcs. No geometry allocation per hit.
  const bolts=Array.from({length:28},()=>{
    const g=new T.BufferGeometry();
    const attr=new T.BufferAttribute(new Float32Array(3*19),3);
    attr.setUsage(T.DynamicDrawUsage);g.setAttribute('position',attr);
    const line=new T.Line(g,new T.LineBasicMaterial({color:0x72eaff,blending:T.AdditiveBlending,
      transparent:true,depthWrite:false,toneMapped:false}));
    line.frustumCulled=false;line.visible=false;scene.add(line);
    return {line,attr,age:1}
  });
  let nextArc=0;
  const current=streak.clone();current.color.set(0x72eaff);current.opacity=.87;
  const ion=new T.MeshBasicMaterial({color:0x6defff,toneMapped:false});
  function arc(a,b,strength=.17){
    const o=bolts[nextArc++%bolts.length];
    o.age=0;o.line.visible=true;
    for(let i=0;i<=18;i++){
      const u=i/18,k=Math.sin(Math.PI*u)*strength;
      o.attr.setXYZ(i,a.x+(b.x-a.x)*u+jitter()*k,a.y+(b.y-a.y)*u+jitter()*k,a.z+(b.z-a.z)*u+jitter()*k)
    }
    o.attr.needsUpdate=true
  }
  function electricBurst(p){
    if(camera.position.distanceToSquared(p)>72*72)return;
    for(let i=0;i<3;i++){
      const a=Math.random()*6.28;
      arc(new V(p.x+.36*Math.cos(a),p.y+.26,p.z+.36*Math.sin(a)),
          new V(p.x+.36*Math.cos(a+1.7),p.y+1.56,p.z+.36*Math.sin(a+1.7)),.28);
    }
    pop(new V(p.x,p.y+1.18,p.z),0x3cbfff,.88,.18)
  }
  const ordinary=new T.MeshBasicMaterial({color:0xffe58b,toneMapped:false});
  const purple=new T.MeshBasicMaterial({color:0xd199ff,toneMapped:false});
  const fleck=new T.MeshStandardMaterial({color:0x3d3d43,metalness:.46});
  function spawn(o,pos,vel,t,style){
    if(particles.length>255){if(o.isSprite)o.material.dispose();return}
    o.position.copy(pos);scene.add(o);
    particles.push({o,vel,t,age:0,style,size:o.scale.clone(),alpha:o.material.opacity})
  }
  function pop(pos,color,size,t,vel=new V(),smoke=false,alpha=1){
    const sprite=new T.Sprite(new T.SpriteMaterial({map:smoke?haze:sparks,color,transparent:true,opacity:alpha,
      blending:smoke?T.NormalBlending:T.AdditiveBlending,depthWrite:false,rotation:Math.random()*6.28,toneMapped:false}));
    sprite.scale.setScalar(size);spawn(sprite,pos,vel,t,smoke?'puff':'flare')
  }
  function streaks(p,n,energy,shield=false){
    for(let i=0;i<n;i++){
      const v=new V(jitter()*2,Math.random()*1.4,jitter()*2).multiplyScalar(energy);
      const bit=new T.Mesh(lineGeo,shield?purple:i%6?ordinary:fleck);
      bit.scale.set(.012,.012,.035+Math.random()*.027*energy);
      spawn(bit,p,v,.13+Math.random()*.035*energy,'spark');bit.lookAt(p.clone().add(v))
    }
  }
  function flash(e,held){
    const length=lengths[e.gun]||.7,short=e.gun===0||e.gun===9;
    const from=held?held.localToWorld(new V(0,.004,(short?.065:.174)-length)):new V(...e.o).add(new V(0,-.13,0));
    if(camera.position.distanceToSquared(from)>150*150)return;
    if(!e.confirmed){
      glow.position.copy(from);glow.color.set(e.electric?0x52d9ff:0xff9540);glow.intensity=e.delivery==='PROJECTILE'?12:4.1;
      pop(from,e.electric?0x29ddff:0xffba5a,e.electric?.49:.34,.072);pop(from,0xfff4d1,.113,.061);
      pop(from,0xac9b82,.26,.29,new V(jitter()*.36,.53,jitter()*.36),true,.24)
    }
    for(let [i,end] of e.ends.entries()){
      const to=new V(...end),style=e.surfaces?.[i],len=from.distanceTo(to);
      const ray=new T.Mesh(lineGeo,e.electric?current:streak);
      if(e.electric&&i<3)arc(from,to,Math.min(.28,len*.013));
      ray.scale.set(.006,.006,len);spawn(ray,from.clone().lerp(to,.5),new V(),.049,'trace');ray.lookAt(to);
      if(style==='miss'||camera.position.distanceToSquared(to)>115*115)continue;
      const shield=style==='shield',metal=style==='vehicle';
      pop(to,e.electric?0x51eaff:shield?0x48deff:metal?0xff9d3b:0xffdfb5,shield?.84:.36,.12);
      if(style!=='player')streaks(to,metal?9:3,metal?6:3,shield);
      if(style==='world')pop(to,0xc4b3a1,.83,.52,new V(jitter(),.48,jitter()),true,.54)
    }
  }
  function boom(e){
    let p=new V(...e.o),range=camera.position.distanceTo(p);
    if(range>200)return 0;
    light.position.copy(p);light.intensity=510;
    pop(p,0xff9d36,6.4,.41);pop(p,0xffe8b9,3.25,.29);
    for(let i=0;i<20;i++){
      const v=new V(jitter()*10,Math.random()*7.1,jitter()*10);
      const origin=p.clone().addScaledVector(v,.138);
      pop(origin,i%2?0xff6218:0xffad42,1.6+Math.random()*2.8,.28+Math.random()*.36,v);
      pop(origin,i%2?0x494446:0x685d5b,1+Math.random(),.92+Math.random()*1.34,v.clone().multiplyScalar(.52).add(new V(0,1.34,0)),true,.87)
    }
    streaks(p,32,10);return Math.min(.89,6.8/Math.max(1,range))
  }
  function vehicle(pos,drift=false){
    pop(pos,drift?0xbbbdc0:0x453e40,drift?.67:.93,drift?.68:1.6,new V(jitter(),drift?.42:2,jitter()),true,drift?.32:.66)
  }
  function update(shots,dt){
    for(const o of bolts)if(o.line.visible){
      o.line.material.opacity=Math.max(0,1-o.age/.135);
      o.line.visible=o.age<.135;o.age+=dt
    }
    for(const [id,{mesh}] of flying)if(!shots.some(q=>q.id===id)){scene.remove(mesh);flying.delete(id)}
    for(const shot of shots){
      const {id,gun}=shot,target=new V(...shot.o);
      let f=flying.get(id);
      if(!f){
        const mesh=new T.Mesh(core,shot.electric?ion:gun===6?purple:ordinary);mesh.scale.setScalar(.083);
        mesh.position.copy(target);scene.add(mesh);f={mesh,t:0,last:target.clone()};flying.set(id,f)
      }
      const pos=f.mesh.position;pos.lerp(target,1-Math.exp(-dt*49));
      const length=f.last.distanceTo(pos);
      if(length>.27){
        if(shot.electric)arc(f.last,pos,.15);
        const count=Math.min(7,Math.ceil(length/.38));
        for(let i=0;i<count;i++){
          const p=f.last.clone().lerp(pos,i/count);
          pop(p,shot.electric?0x44dfff:gun===6?0x9356ff:0xff8f27,.47,.19);
          if(i%2===0)pop(p,0xb2a998,.21,.53,new V(jitter()*.38,.29,jitter()*.38),true,.45)
        }
        f.last.copy(pos)
      }
    }
    for(let i=particles.length-1;i>=0;i--){
      const f=particles[i],{o,vel,style}=f;
      if(f.age>=f.t){scene.remove(o);if(o.isSprite)o.material.dispose();particles.splice(i,1);continue}
      const phase=f.age/f.t;
      if(style==='spark')vel.y-=dt*12;
      if(o.isSprite){
        o.material.opacity=f.alpha*(1-phase)**1.35;
        o.scale.copy(f.size).multiplyScalar(style==='puff'?.7+phase*1.93:1+phase*.15);
      }else if(style==='trace')o.scale.set(f.size.x*(1-phase),f.size.y*(1-phase),f.size.z);
      else o.scale.copy(f.size).multiplyScalar(1-phase);
      o.position.addScaledVector(vel,Math.min(f.age,dt));f.age+=dt
    }
    glow.intensity*=Math.exp(-dt*21);light.intensity*=Math.exp(-dt*8)
  }
  return {flash,boom,vehicle,update,electricBurst}
}
