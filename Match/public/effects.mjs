import * as T from './lib/three.js';
import {lengths,rear,breakerRim} from './objects.mjs';
import {rng} from './city.mjs';
import {launchEffects} from './launch-fx.mjs';
import {blastEffects} from './blast.mjs';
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
export function actionEffects(scene,camera,mobile=false){
  const blasts=blastEffects(scene,camera,mobile);
  const launch=launchEffects(scene,camera,blasts.tile,mobile);
  const sparks=cloudMap(false),haze=cloudMap(true),lineGeo=new T.BoxGeometry(),core=new T.SphereGeometry(1,12,9);
  const glow=new T.PointLight(0xff9540,0,11),light=new T.PointLight(0xffbc69,0,16);scene.add(glow,light);
  const particles=[],flying=new Map();
  let glowGun=null;
  const near=new V();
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
  const amber=new T.MeshBasicMaterial({color:0xffb954,toneMapped:false});
  const fleck=new T.MeshStandardMaterial({color:0x3d3d43,metalness:.46});
  function spawn(o,pos,vel,t,style,gun=null,end=null){
    if(particles.length>255){if(o.isSprite)o.material.dispose();return}
    o.position.copy(pos);scene.add(o);
    particles.push({o,vel,t,age:0,style,size:o.scale.clone(),alpha:o.material.opacity,gun,end})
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
  function flash(e,held,follow=false){
    const gun=follow&&e.gun===3?held:null;
    const from=held?held.localToWorld(gun?new V(...breakerRim):new V(0,.004,rear[e.gun]-lengths[e.gun])):new V(...e.o).add(new V(0,-.13,0));
    if(camera.position.distanceToSquared(from)>150*150)return;
    const axis=held?new V(0,0,-1).transformDirection(held.matrixWorld):
      e.velocity?new V(...e.velocity).normalize():e.ends?.length?new V(...e.ends[0]).sub(from).normalize():camera.getWorldDirection(new V());
    if(!e.confirmed)glowGun=gun;
    if(e.gun===5||e.gun===6){
      launch.fire(e,from,axis);
      if(!e.confirmed){
        glow.position.copy(from);glow.color.set(e.electric?0x55dfff:e.gun===5?0xff762c:0xffbf65);
        glow.intensity=e.gun===5?14:8
      }
      return
    }
    if(!e.confirmed){
      glow.position.copy(from);glow.color.set(e.electric?0x52d9ff:0xff9540);glow.intensity=e.delivery==='PROJECTILE'?12:4.1;
      launch.flare(e,from,axis,gun);
    }
    for(let [i,end] of e.ends.entries()){
      const to=new V(...end),style=e.surfaces?.[i],len=from.distanceTo(to);
      const ray=new T.Mesh(lineGeo,e.electric?current:streak);
      if(e.electric&&i<3)arc(from,to,Math.min(.28,len*.013));
      ray.scale.set(.006,.006,len);spawn(ray,from.clone().lerp(to,.5),new V(),.049,'trace',gun,gun?to:null);ray.lookAt(to);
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
    const vehicle=e.vehicle>=0,launcher=e.gun===5||e.gun===6;
    flashTime=.57;
    light.position.copy(p);light.position.y+=.84;
    light.intensity=vehicle?2320:launcher?(e.gun===5?1380:895):770;light.color.set(vehicle?0xff7e2a:0xffae4a);
    pop(p,0xff9d36,vehicle?9:6.4,.25);pop(p,0xfff4d6,vehicle?4.85:3.25,.132);
    blasts.boom(p,vehicle,e.gun===-2,range>70,e.gun);
    if(vehicle||launcher)launch.burst(e,p,range>85);
    return Math.min(.89,(vehicle?8.3:6.8)/Math.max(1,range))
  }
  function vehicle(pos,drift=false){
    pop(pos,drift?0xbbbdc0:0x453e40,drift?.67:.93,drift?.68:1.6,new V(jitter(),drift?.42:2,jitter()),true,drift?.32:.66)
  }
  // Reuse the transient local light for the nearest burning shell between
  // explosions. Wreck timers are replicated, so late joiners also see it.
  let pulse=0,flashTime=0;
  function update(shots,dt,vehicles=[],shooter=null){
    blasts.update(dt);
    for(const o of bolts)if(o.line.visible){
      o.line.material.opacity=Math.max(0,1-o.age/.135);
      o.line.visible=o.age<.135;o.age+=dt
    }
    for(const [id,{mesh}] of flying)if(!shots.some(q=>q.id===id)){scene.remove(mesh);flying.delete(id)}
    for(const shot of shots){
      const {id,gun}=shot,target=new V(...shot.o);
      let f=flying.get(id);
      if(!f){
        const mesh=new T.Mesh(core,shot.electric?ion:gun===6?amber:ordinary);
        mesh.position.copy(target);scene.add(mesh);f={mesh,t:0,last:target.clone()};flying.set(id,f)
      }
      const pos=f.mesh.position;pos.lerp(target,1-Math.exp(-dt*49));
      if(shot.electric&&f.last.distanceToSquared(pos)>.27**2){
        arc(f.last,pos,.15);f.last.copy(pos)
      }
      // Project a small tracer while our own round is close to the lens.
      const localComet=gun===6&&shooter!==null&&shot.owner===shooter;
      const size=localComet?Math.min(1,camera.position.distanceTo(pos)/6.4):1;
      f.mesh.scale.setScalar(.083*size);
      launch.flight(shot,pos,size)
    }
    launch.update(dt);
    for(let i=particles.length-1;i>=0;i--){
      const f=particles[i],{o,vel,style}=f;
      if(f.age>=f.t){scene.remove(o);if(o.isSprite)o.material.dispose();particles.splice(i,1);continue}
      const phase=f.age/f.t;
      if(style==='spark')vel.y-=dt*12;
      if(o.isSprite){
        o.material.opacity=f.alpha*(1-phase)**1.35;
        o.scale.copy(f.size).multiplyScalar(style==='puff'?.7+phase*1.93:1+phase*.15);
      }else if(style==='trace'){
        if(f.gun){
          if(!f.gun.visible||!f.gun.parent?.visible){scene.remove(o);particles.splice(i,1);continue}
          near.fromArray(breakerRim).applyMatrix4(f.gun.matrixWorld);
          f.size.z=near.distanceTo(f.end);
          o.position.lerpVectors(near,f.end,.5);o.lookAt(f.end)
        }
        o.scale.set(f.size.x*(1-phase),f.size.y*(1-phase),f.size.z)
      }
      else o.scale.copy(f.size).multiplyScalar(1-phase);
      o.position.addScaledVector(vel,Math.min(f.age,dt));f.age+=dt
    }
    pulse+=dt;flashTime-=dt;
    glow.intensity*=Math.exp(-dt*21);light.intensity*=Math.exp(-dt*8);
    if(glowGun){
      if(!glowGun.visible||!glowGun.parent?.visible||glow.intensity<.01){glowGun=null;glow.intensity=0}
      else glow.position.fromArray(breakerRim).applyMatrix4(glowGun.matrixWorld)
    }
    if(flashTime<=0){
      let best=56*56,source=null;
      for(const c of vehicles){
        if(!c.burn&&!(c.down>300))continue;
        const d=(camera.position.x-c.x)**2+(camera.position.z-c.z)**2;
        if(d<best){best=d;source=c}
      }
      if(source){
        const c=source;
        light.position.set(c.x+Math.sin(c.a)*.74,1.77,c.z-Math.cos(c.a)*.74);
        light.color.set(0xff6518);
        const power=c.down?94*Math.min(1,(c.down-300)/120):32;
        light.intensity=power*(.94+.16*Math.sin(23*pulse)+.11*Math.sin(43*pulse))
      }
    }
  }
  // Tracers only exist after the server returns an endpoint. Compile their
  // transparent material on a temporary mesh while the level loads.
  const preview=()=>new T.Mesh(lineGeo,streak);
  return {flash,boom,crash:blasts.crash,vehicle,update,electricBurst,preview}
}
