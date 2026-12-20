// Shared world-space effects for the two launchers and vehicle wrecks.
// Two fixed-size instanced passes. Smoke survives the snapshot that removes
// the projectile. Additive light and embers never write to the depth buffer.
import * as T from './lib/three.js';
import {tracks} from './prop-motion.mjs';
const V=T.Vector3,tau=2*Math.PI,rand=Math.random;
const vertex=`
  attribute vec3 centre,direction;
  attribute vec4 shape,tint;
  varying vec2 point;
  varying vec4 pigment;
  varying vec3 phase;
  void main(){
    vec4 p=viewMatrix*vec4(centre,1.);
    vec3 d=mat3(viewMatrix)*direction;
    // Perspective matters on trails running toward or away from the camera.
    d.xy+=p.xy*d.z/max(.08,-p.z);
    vec2 axis=vec2(1.,0.);
    if(length(d.xy)>.0001)axis=normalize(d.xy);
    float extent=shape.x+length(d.xy);
    p.xy+=axis*(position.x*extent)+vec2(-axis.y,axis.x)*(position.y*shape.x);
    gl_Position=projectionMatrix*p;
    point=uv*2.-1.;pigment=tint;phase=shape.yzw;
  }`;
const fragment=`
  uniform sampler2D tile;
  varying vec2 point;
  varying vec4 pigment;
  varying vec3 phase;
  void main(){
    vec2 st=point;
    float age=phase.x,kind=phase.y,seed=phase.z;
    vec3 color=pigment.rgb;
    float r=length(st),mask=1.;
    if(r>1.)discard;
    #ifdef SMOKE
      vec2 coord=st*.32+vec2(seed,seed*.37-age*.28);
      vec3 twist=texture2D(tile,coord).rgb-.5;
      vec3 n=texture2D(tile,coord*1.84+twist.rg*.35+age*.14).rgb-.5;
      float billow=.64-r+.63*n.r+twist.g*.53;
      float shade=clamp(.52+twist.r+n.b*.7+st.y*.27,0.,1.);
      mask=smoothstep(-.22,.19,billow)*(1.-smoothstep(.68,1.,r));
      color*=.46+shade*1.08;
      if(kind>1.5){
        float f=(1.-age)*(.67+billow*.71+n.g+twist.b*.64);
        color=mix(color,vec3(1.7,.15,.012),smoothstep(.34,.65,f));
        color=mix(color,vec3(3.77,.51,.022),smoothstep(.56,1.,f));
        color=mix(color,vec3(6.,2.2,.32),smoothstep(1.,1.4,f));
      }
    #else
      if(kind<.5){
        mask=pow(1.-r,2.65);
      }else if(kind<1.5){
        mask=pow(1.-abs(st.y),1.6)*(1.-smoothstep(.64,1.,abs(st.x)));
      }else if(kind<2.5){
        float a=atan(st.y,st.x)+seed;
        float wave=.10+.06*sin(5.*a)+.13*pow(abs(sin(4.*a+seed)),15.)+.36*pow(abs(sin(3.*a)),10.);
        float flash=1.-smoothstep(.02,wave+.095,r);
        mask=flash+.51*pow(1.-r,2.);
        color=mix(color,vec3(9.,6.,3.),1.-smoothstep(.025,.22,r));
      }else{
        float n=texture2D(tile,st*.46+seed).r;
        mask=(1.-smoothstep(.02,.16,abs(r-.79+n*.093)))*n;
      }
    #endif
    gl_FragColor=vec4(color,pigment.w*mask);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function batch(scene,tile,cap,smoke){
  const plane=new T.PlaneGeometry(),geo=new T.InstancedBufferGeometry();
  geo.setIndex(plane.index);geo.setAttribute('position',plane.attributes.position);geo.setAttribute('uv',plane.attributes.uv);
  const attr=(key,n)=>{
    const a=new T.InstancedBufferAttribute(new Float32Array(n*cap),n);
    a.setUsage(T.DynamicDrawUsage);geo.setAttribute(key,a);return a
  };
  const centre=attr('centre',3),direction=attr('direction',3),shape=attr('shape',4),tint=attr('tint',4);
  const mat=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,defines:smoke?{SMOKE:1}:{},
    uniforms:{tile:{value:tile}},transparent:true,depthWrite:false,
    blending:smoke?T.NormalBlending:T.AdditiveBlending});
  const mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false;mesh.renderOrder=smoke?3:4;
  mesh.name=smoke?'Drifting smoke':'Launch light';mesh.visible=false;geo.instanceCount=0;scene.add(mesh);
  const pool=[];
  let cursor=0;
  // The segment axis can follow velocity, or stay fixed along a sampled path.
  function spawn(pos,color,size,life,alpha,kind=0,velocity=null,drag=0,gravity=0,delay=0){
    const f=pool[cursor]??={p:new V(),v:new V(),axis:new V()};
    cursor=(cursor+1)%cap;
    f.p.copy(pos);if(velocity)f.v.copy(velocity);else f.v.set(0,0,0);
    f.axis.set(0,0,0);f.gun=null;
    Object.assign(f,{color,size,life,alpha,kind,drag,gravity,age:-delay,seed:rand()*19,stretch:0,grow:0});
    return f
  }
  const basis=new T.Matrix3();
  function draw(dt){
    let count=0;
    for(const f of pool){
      if(f.age>=f.life)continue;
      const step=Math.min(dt,Math.max(0,f.age+dt));
      f.age+=dt;
      if(f.age<0)continue;
      const t=Math.min(1,Math.max(0,f.age-step)/f.life);
      const {v,p,kind,axis}=f;
      if(f.gun){
        if(!f.gun.visible||!f.gun.parent?.visible){f.age=f.life;continue}
        p.copy(f.socket).applyMatrix4(f.gun.matrixWorld);
        axis.copy(f.localAxis).applyMatrix3(basis.setFromMatrix4(f.gun.matrixWorld))
      }
      if(f.stretch)axis.copy(v).multiplyScalar(f.stretch);
      const width=f.size*(1+f.grow*(1-(1-t)**2));
      const alpha=f.alpha*(1-t)**(smoke?.94:kind===1?.78:1.72);
      centre.setXYZ(count,p.x,p.y,p.z);direction.setXYZ(count,axis.x,axis.y,axis.z);
      shape.setXYZW(count,width,t,kind,f.seed);
      tint.setXYZW(count,f.color[0],f.color[1],f.color[2],alpha);count++;
      if(f.drag)v.multiplyScalar(Math.exp(-step*f.drag));
      v.y-=step*f.gravity;p.addScaledVector(v,step)
    }
    geo.instanceCount=count;mesh.visible=count>0;
    if(count)for(const a of [centre,direction,shape,tint])a.needsUpdate=true
  }
  return {spawn,draw}
}

const white=[7,4.3,1.49],amber=[4,.94,.062],orange=[3,.41,.018],ice=[.28,2.5,5.5];
const steel=[.38,.42,.46],grey=[.41,.365,.32],ash=[.081,.067,.065];
export function launchEffects(scene,camera,tile,mobile=false){
  const light=batch(scene,tile,mobile?142:406,false),cloud=batch(scene,tile,mobile?96:292,true);
  const pending=new Map(),trails=new Map();
  const jitter=()=>rand()-.5;
  const count=n=>mobile?Math.ceil(n*.49):n;
  let clock=0;
  function smoke(p,color,size,t,alpha,v,grow=1.6,hot=false,delay=0){
    const f=cloud.spawn(p,color,size,t,alpha,hot?2:0,v,1.75,hot?-1.3:-.5,delay);
    f.grow=grow;f.stretch=hot?.092:0
  }
  // Bind the short luminous core to the moving barrel. Smoke and sparks
  // separate at ignition and continue along their own world trajectories.
  const inverse=new T.Matrix4(),rotation=new T.Matrix3();
  function attach(f,gun){
    if(!gun)return;
    f.gun=gun;
    (f.socket??=new V()).copy(f.p).applyMatrix4(inverse);
    (f.localAxis??=new V()).copy(f.axis).applyMatrix3(rotation)
  }
  function jet(p,axis,span,width,color,life,alpha,gun=null){
    const mid=p.clone().addScaledVector(axis,span*.5);
    const particle=light.spawn(mid,color,width,life,alpha,1);
    particle.axis.copy(axis).multiplyScalar(span);
    attach(particle,gun)
  }
  // Fireballs, glare, streaks and haze share the two existing draw calls.
  // Vary the silhouette with each event. Shorter pulses leave less bloom
  // in the centre of the screen during sustained fire.
  function flare(event,p,axis,gun=null){
    if(event.confirmed)return;
    const k=event.gun,[,,,,width,reach,life,bits]=tracks[k];
    const dist=camera.position.distanceTo(p);
    const hue=event.electric?ice:k===3||k===9||k===5?orange:amber;
    if(gun)rotation.setFromMatrix4(inverse.copy(gun.matrixWorld).invert());
    const size=width*(.87+.22*rand())*(gun?.56:1),time=gun?.042:.042+size*.081;
    const start=p.clone().addScaledVector(axis,gun?0:size*.11);
    attach(light.spawn(start,hue,size*1.39,time,.91,2),gun);
    attach(light.spawn(start,white,size*.55,time*.8,.91),gun);
    if(dist>42)return;
    const run=reach*(.78+.33*rand());
    jet(start,axis,run,size*.35,hue,time,.88,gun);
    const right=new V(-axis.z,0,axis.x);
    if(right.lengthSq()<.0001)right.set(1,0,0);
    right.normalize();
    const up=new V().crossVectors(right,axis);
    const twist=rand()*tau,spokes=(mobile?2:3)+(k===3||k===9?2:0);
    for(let j=0;j<spokes;j++){
      const a=twist+j*tau/spokes;
      const v=axis.clone().multiplyScalar(.45+.42*rand())
        .addScaledVector(right,.57*Math.cos(a)).addScaledVector(up,.57*Math.sin(a)).normalize();
      jet(start,v,run*(.28+.47*rand()),size*.123,hue,time*(.67+.31*rand()),.88,gun)
    }
    if(k===5||k===6)return;
    for(let i=0;i<count(bits);i++){
      const v=new V(jitter(),jitter(),jitter()).multiplyScalar(2).addScaledVector(axis,1+rand()*3);
      light.spawn(start,i%2?hue:white,.006+.004*rand(),time+.08*rand(),.85,1,v,6,3).stretch=.013
    }
    for(let i=0;i<(mobile?1:2);i++){
      const drift=new V(.22*jitter(),.22+rand()*.29,.23*jitter()).addScaledVector(axis,.37+.48*rand());
      smoke(start,steel,size*.67,life,.22,drift,2.1,false,.018+i*.043)
    }
  }
  function fire(event,p,axis){
    const rocket=event.gun===5,electric=event.electric;
    const key=event.id+'/'+event.serial;
    // A local prediction lights immediately. Its later server echo only
    // supplies the ID used to connect the first segment to the same point.
    if(event.predicted)pending.set(key,{p:p.clone(),at:clock});
    if(event.projectile){
      const start=pending.get(key)?.p||p;
      pending.delete(key);
      trails.set(event.projectile,{last:start.clone(),at:clock,step:0})
    }
    if(event.confirmed)return;
    flare(event,p,axis);
    const size=rocket?1:.78,tone=electric?ice:rocket?orange:amber;
    light.spawn(p,tone,.73*size,.116,.89,2);
    light.spawn(p,white,.29*size,.087,1);
    jet(p,axis,rocket?.78:.36,.16*size,tone,.126,.95);
    for(let i=0;i<count(13);i++){
      const v=new V(jitter(),jitter(),jitter()).multiplyScalar(2.9).addScaledVector(axis,2+rand()*4);
      light.spawn(p,i%3?tone:white,.012+rand()*.012,.075+rand()*.11,.84,1,v,3,4).stretch=.026
    }
    for(let i=0;i<count(6);i++){
      const v=new V(jitter(),rand()*.62,jitter()).addScaledVector(axis,.49+rand()*1.4);
      smoke(p,rocket?grey:steel,size*(.10+.14*rand()),.29+rand()*.29,.245,v,1.8,i<2,i*.013)
    }
  }
  function sample(f,next,rocket,electric){
    const axis=next.clone().sub(f.last),distance=axis.length();
    if(distance<.085)return;
    if(distance>12){f.last.copy(next);return}
    axis.divideScalar(distance);
    const tone=electric?ice:rocket?orange:amber;
    const steps=Math.min(mobile?10:25,Math.ceil(distance/(mobile?.43:rocket?.24:.29)));
    const pos=new V();
    // A continuous hot centre connects the sampled positions. Let the
    // cooler eddies drift independently once the projectile has passed.
    const visibility=T.MathUtils.clamp(camera.position.distanceTo(next)/17,.64,2.1);
    // Looking lengthwise through the whole wake stacks dozens of layers.
    // Thin the smoke down that line, while leaving a broad side-on trail.
    const sight=pos.copy(next).sub(camera.position).normalize();
    const overlap=Math.abs(axis.dot(sight));
    const density=1-.87*T.MathUtils.smoothstep(overlap,.80,1);
    jet(f.last,axis,distance,(rocket?.168:.114)*visibility,tone,rocket?.157:.207,.88);
    for(let i=0;i<steps;i++){
      pos.copy(f.last).addScaledVector(axis,(i+.5)*distance/steps);
      const a=f.step++*2.4;
      const drift=new V(.14+.24*Math.cos(a),.18+.35*Math.sin(a),jitter()*.32);
      const size=(rocket?.46:.33)*(1+rand()*.38);
      const near=T.MathUtils.smoothstep(camera.position.distanceToSquared(pos),.7,16);
      smoke(pos,rocket?grey:steel,size,rocket?1.1:.65,(rocket?.58:.49)*density*near,drift,rocket?1.5:1.28);
      if(rocket&&f.step%2===0)light.spawn(pos,tone,.33,.134,.45*density);
      if(f.step%4===1)light.spawn(pos,electric?ice:white,.026,.24,.93,1,
        drift.multiplyScalar(2.1).addScaledVector(axis,-1.3),1.9,3).stretch=.055
    }
    f.last.copy(next)
  }
  function flight(s,pos,glow=1){
    const rocket=s.gun===5;
    let f=trails.get(s.id);
    if(!f){f={last:pos.clone(),step:0};trails.set(s.id,f)}
    f.at=clock;
    if(camera.position.distanceToSquared(pos)>155**2){f.last.copy(pos);return}
    sample(f,pos,rocket,s.electric);
    const d=new V(...s.v).normalize();
    const color=s.electric?ice:rocket?orange:amber;
    const size=glow*T.MathUtils.clamp(camera.position.distanceTo(pos)/15,.48,2.45);
    light.spawn(pos,color,(rocket?1.42:.92)*size,.044,1);
    if(!rocket){
      jet(pos,d,-.76*glow,.096*size,s.electric?ice:white,.062,1);
      light.spawn(pos,s.electric?ice:amber,.36*size,.051,.75,2)
    }
    if(rocket){
      jet(pos,d,-1.38,.28*size,color,.063,1);
      jet(pos,d,-.57,.129*size,s.electric?ice:white,.047,1)
    }
  }
  function burst(e,p,far){
    const wreck=e.vehicle>=0,rocket=!wreck&&e.gun===5;
    if(e.projectile){
      const f=trails.get(e.projectile);
      if(f)sample(f,p,rocket,false);
      trails.delete(e.projectile)
    }
    const scale=wreck?1.53:rocket?1.19:.90;
    const intensity=rocket||wreck?orange:amber;
    const centre=p.clone();centre.y=Math.max(centre.y,.27);
    light.spawn(centre,intensity,scale*6,.15,.69,2);
    const ring=light.spawn(centre,white,scale*.68,.245,.34,3);
    ring.grow=11;
    if(far)return;
    for(let i=0;i<count(wreck?61:rocket?38:25);i++){
      const a=rand()*tau,speed=scale*(6+rand()*19);
      const v=new V(Math.cos(a),.02+rand()*(wreck?1.32:.78),Math.sin(a)).multiplyScalar(speed);
      light.spawn(centre,i%3?intensity:white,.037+rand()*.052,.35+rand()*.64,.97,1,v,3.8,10,rand()*.075).stretch=.049
    }
    // A few longer jets break up the regular outline of the expanding cloud.
    for(let j=0;j<count(wreck?9:5);j++){
      const angle=j*2.4+rand()*.5;
      const dir=new V(Math.cos(angle),.19+rand()*1.36,Math.sin(angle)).normalize();
      const reach=scale*(2.5+rand()*2.1);
      for(let k=1;k<=(mobile?3:6);k++){
        const t=k/(mobile?3:6);
        const pos=centre.clone().addScaledVector(dir,.18*t*reach);
        smoke(pos,ash,scale*(.81-.44*t),.72+.25*rand(),.78,dir.clone().multiplyScalar(t*reach*4.46),1.7,
          k%3===1,j*.006+.013*k)
      }
    }
    // Delayed tongues of flame rise between the first fireball and the
    // smoke. Wrecks send separate plumes from either end of the body.
    const n=count(wreck?10:rocket?7:4);
    for(let j=0;j<n;j++){
      const a=j*2.4+rand()*.48,speed=(1.9+rand()*3.6)*scale;
      const v=new V(Math.cos(a)*speed,(wreck?4:rocket?3.6:1.7)+rand()*4,Math.sin(a)*speed);
      const origin=centre.clone().addScaledVector(v,.06);
      const delay=.035+j*.014;
      smoke(origin,ash,scale*(.63+rand()*.52),wreck?1.25:rocket?.79:.56,.92,v,1.24,true,delay);
      if(wreck||rocket){
        smoke(origin,ash,scale*1.39,wreck?3.25:1.68,.78,v.multiplyScalar(.75),1.83,false,delay+.24)
      }
    }
  }
  function update(dt){
    clock+=dt;
    for(const [key,f] of pending)if(clock-f.at>.75)pending.delete(key);
    for(const [key,f] of trails)if(clock-f.at>.27)trails.delete(key);
    cloud.draw(dt);light.draw(dt)
  }
  return {fire,flare,flight,burst,update}
}
