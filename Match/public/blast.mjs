// Shared periodic noise tile. The shader advects it at two scales so the
// surface keeps curling independently of the motion of each billow.
import * as T from './lib/three.js';
import {rng,clamp} from './city.mjs';
const V=T.Vector3,tau=2*Math.PI;
function turbulence(){
  const n=256,random=rng(701),tile=new Uint8Array(n*n*4);
  const mix=(a,b,t)=>a+(b-a)*t,fade=t=>t*t*(3-2*t);
  for(let i=0;i<n*n;i++)tile[4*i+3]=255;
  let gain=102;
  for(let m=8;m<=256;m*=2){
    const grid=Float32Array.from({length:m*m*3},()=>random());
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const u=x*m/n,v=y*m/n,i=u|0,j=v|0,s=fade(u-i),t=fade(v-j);
      const a=(i+1)%m,b=(j+1)%m;
      for(let k=0;k<3;k++){
        const lo=mix(grid[3*(i+j*m)+k],grid[3*(a+j*m)+k],s);
        const hi=mix(grid[3*(i+b*m)+k],grid[3*(a+b*m)+k],s);
        tile[(x+n*y)*4+k]+=Math.round(gain*mix(lo,hi,t))
      }
    }
    gain*=.62
  }
  const tex=new T.DataTexture(tile,n,n);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;return tex
}
const vertexShader=`
  varying vec2 st;
  uniform vec2 size;
  void main(){
    st=uv-.5;
    vec4 p=modelViewMatrix[3];
    p.xy+=position.xy*size;
    gl_Position=projectionMatrix*p;
  }`;
const fragmentShader=`
  varying vec2 st;
  uniform sampler2D noiseMap;
  uniform vec2 seed;
  uniform float age,heat,alpha,dust,soot;
  void main(){
    vec2 uv=st*1.64;
    float r=length(uv);
    if(r>0.81)discard;
    vec2 drift=vec2(.021,-.143)*age;
    vec3 flow=texture2D(noiseMap,seed+uv*.52+drift).rgb-.5;
    vec2 warped=uv*(.48-.1*age)+flow.rg*.17+seed+drift*1.63;
    vec3 cloud=texture2D(noiseMap,warped).rgb;
    float grain=texture2D(noiseMap,warped*3.4+drift*1.8).b-.5;
    float n=cloud.r-.5+.34*flow.b+.33*grain;
    float depth=.49-r+n*.69+flow.g*.26;
    float coverage=smoothstep(-.12,.17,depth)*(1.-smoothstep(.63,.80,r));
    if(coverage<.009)discard;
    float shade=clamp(.31+uv.y*.55+uv.x*.21+flow.r+.86*n+.54*(cloud.b-.5),0.,1.);
    vec3 ash=mix(vec3(.017,.012,.014),vec3(.39,.359,.34),shade*shade)*(1.-soot*.66);
    ash=mix(ash,mix(vec3(.115,.077,.05),vec3(.56,.467,.356),shade),dust);
    float hot=heat*(.79+depth*.71+n*1.69+grain*.54);
    vec3 fire=mix(vec3(.55,.021,.002),vec3(2.92,.235,.009),smoothstep(.22,.76,hot));
    fire=mix(fire,vec3(6.,1.34,.08),smoothstep(.72,1.06,hot));
    fire=mix(fire,vec3(9.,5.7,2.1),smoothstep(1.,1.6,hot));
    vec3 col=mix(ash,fire,smoothstep(.25,.54,hot));
    col+=vec3(.34,.032,.002)*heat*heat;
    gl_FragColor=vec4(col,coverage*alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// Draw shrapnel and streaks in two instanced batches, even for a pile-up.
function debris(scene,mobile){
  const cap=mobile?60:176,entries=[],temp=new T.Object3D(),z=new V(0,0,1),dir=new V();
  const sparks=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({color:new T.Color(5,1.67,.16)}),cap);
  const chips=new T.InstancedMesh(new T.DodecahedronGeometry(.63),new T.MeshStandardMaterial({color:0x3b3332,roughness:.65}),cap);
  for(const mesh of [sparks,chips]){
    mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh)
  }
  let cursor=0;
  function emit(p,power,count){
    if(mobile)count=Math.ceil(count*.45);
    for(let i=0;i<count;i++){
      const spark=i%3!==0,a=tau*Math.random(),speed=(spark?13:6)*(.45+Math.random()*1.65)*power;
      const f=entries[cursor]??={p:new V(),v:new V()};cursor=(cursor+1)%cap;
      f.p.copy(p);f.p.y=Math.max(.12,f.p.y);
      f.spark=spark;f.age=0;f.size=(spark?.014:.067)*(.53+Math.random()*1.2)*power;
      f.life=(spark?.23:1.1)+Math.random()*(spark?.55:1.6);
      f.v.set(Math.cos(a)*speed,(.17+Math.random()*.95)*speed,Math.sin(a)*speed)
    }
  }
  function update(dt){
    sparks.count=chips.count=0;
    for(const f of entries){
      if((f.age+=dt)>=f.life)continue;
      const {v,p,spark,age,size,life}=f;
      v.multiplyScalar(Math.exp(-dt*(spark?2.68:.64)));v.y-=dt*17;
      p.addScaledVector(v,dt);
      if(p.y<.057){p.y=.057;v.y=Math.abs(v.y)*.32;v.x*=.58;v.z*=.58}
      temp.position.copy(p);
      const s=size*Math.min(1,4*(1-age/life));
      if(spark){
        const speed=v.length();
        temp.quaternion.setFromUnitVectors(z,dir.copy(v).normalize());
        temp.scale.set(s,s,Math.max(s,speed*.025)*(1-age/life))
      }else{
        temp.rotation.set(p.x*1.36,p.z*3,p.y*3.5);temp.scale.set(s,s*.48,s*1.92)
      }
      temp.updateMatrix();
      const mesh=spark?sparks:chips;
      mesh.setMatrixAt(mesh.count++,temp.matrix)
    }
    for(const mesh of [sparks,chips])if(mesh.count)mesh.instanceMatrix.needsUpdate=true
  }
  return {emit,update}
}

export function blastEffects(scene,camera,mobile){
  const tile=turbulence(),plane=new T.PlaneGeometry(),bits=debris(scene,mobile);
  const lobes=[],marks=[],cap=mobile?23:54;
  let cursor=0,nextMark=0;
  // The loading pass collects transparent materials even on hidden
  // meshes. Seed one reusable entry per program without playing an
  // effect, disturbing random state or filling the pool on a phone.
  function addSmoke(){
    const u={noiseMap:{value:tile},seed:{value:new T.Vector2()},size:{value:new T.Vector2()}};
    for(const k of ['age','alpha','heat','dust','soot'])u[k]={value:0};
    const mesh=new T.Mesh(plane,new T.ShaderMaterial({uniforms:u,vertexShader,fragmentShader,transparent:true,depthWrite:false}));
    mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
    lobes.push({mesh,u,age:0,life:0})
  }
  function addMark(){
    const material=new T.ShaderMaterial({
      uniforms:{tile:{value:tile},opacity:{value:1}},transparent:true,depthWrite:false,
      vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 st; uniform sampler2D tile; uniform float opacity;
        void main(){
          vec3 n=texture2D(tile,st).rgb;
          float r=length(st-.5)+.27*(n.r-.5)+.15*(n.g-.5);
          gl_FragColor=vec4(.012,.008,.006,opacity*(1.-smoothstep(.06,.45,r))*(.6+.36*n.b));
          #include <colorspace_fragment>
        }`
    });
    const mesh=new T.Mesh(plane,material);
    mesh.rotation.x=-Math.PI/2;mesh.visible=false;
    scene.add(mesh);marks.push({mesh})
  }
  addSmoke();addMark();
  function billow(p,velocity,size,life,heat,dust,soot,delay=0){
    if(!lobes[cursor])addSmoke();
    const f=lobes[cursor];cursor=(cursor+1)%cap;
    Object.assign(f,{velocity,size,life,heat,dust,soot,age:-delay});
    f.mesh.position.copy(p);f.mesh.visible=false;
    f.u.seed.value.set(Math.random(),Math.random());f.u.dust.value=dust;f.u.soot.value=soot
  }
  function mark(p,scale){
    if(p.y>1.6)return;
    if(!marks[nextMark])addMark();
    const f=marks[nextMark];nextMark=(nextMark+1)%(mobile?4:10);
    f.age=0;f.mesh.visible=true;f.mesh.position.set(p.x,.039,p.z);f.mesh.scale.setScalar(scale*7)
  }
  function boom(p,vehicle,frag,far,gun){
    const rocket=!vehicle&&gun===5,comet=!vehicle&&gun===6;
    const scale=vehicle?1.65:frag?1:rocket?1.22:comet?.91:.87,small=mobile||far;
    const count=small?6:vehicle?15:12;
    if(p.y<1.6){
      mark(p,scale);
      for(let i=0;i<count;i++){
        const a=tau*(i+Math.random()*.42)/count;
        const v=new V(Math.cos(a),.087,Math.sin(a)).multiplyScalar((9+Math.random()*9)*scale);
        billow(new V(p.x,.22,p.z),v,(3.8+Math.random()*2.6)*scale,1+Math.random()*.7,0,1,0)
      }
    }
    for(let i=0;i<=count;i++){
      const a=i*2.39996,spread=i?(2.1+Math.random()*5.4)*scale:0;
      const v=new V(Math.cos(a)*spread,(1.9+Math.random()*(vehicle?7:4))*scale,Math.sin(a)*spread);
      const life=(vehicle?3.27:rocket?2.1:comet?1.19:1.48)*(.67+Math.random()*.59);
      if(rocket)v.y*=1.42;
      if(comet)v.y*=.78;
      const origin=p.clone().addScaledVector(v,.048);origin.y+=.15;
      const launched=vehicle||rocket||comet;
      const heat=i?(launched?.43+Math.random()*.55:.56+Math.random()*.97):1.96;
      billow(origin,v,scale*(i?2.6+Math.random()*3.4:6.7),life,heat*(vehicle?1.08:rocket?1.04:comet?1.09:1),
        0,vehicle?1:rocket?.53:.2,i?Math.random()*.105:0)
    }
    if(!far)bits.emit(p,scale,vehicle?103:rocket?79:63)
  }
  function crash(e){
    if(!e.o||e.speed<4)return;
    const p=new V(...e.o);
    if(camera.position.distanceToSquared(p)>85**2)return;
    const force=clamp(e.speed/31,.36,1.13);
    bits.emit(p,force,Math.ceil(force*20));
    for(let i=0;i<3;i++){
      const v=new V(Math.random()*6-3,1+Math.random()*2,Math.random()*6-3);
      billow(p,v,force*2.6,.64+Math.random()*.37,0,.8,0)
    }
  }
  function update(dt){
    bits.update(dt);
    for(const f of marks)if(f.mesh.visible){
      f.mesh.visible=(f.age+=dt)<14;
      f.mesh.material.uniforms.opacity.value=Math.min(1,(14-f.age)/4)
    }
    for(const f of lobes){
      if(f.age>=f.life)continue;
      const step=Math.min(dt,Math.max(0,f.age+dt));
      f.age+=dt;
      const {age,life,u,mesh,velocity,size,dust,soot}=f;
      mesh.visible=age>=0&&age<life;
      if(!mesh.visible)continue;
      const t=age/life,k=dust?4.2:3.36,decay=Math.exp(-k*step);
      mesh.position.addScaledVector(velocity,(1-decay)/k);
      velocity.multiplyScalar(decay);
      mesh.position.y+=step*(dust?.12:.91+soot*.82);
      mesh.position.x+=step*t*.82;
      const s=size*(.31+.59*(1-Math.exp(-age*10))+t*.79);
      u.size.value.set(s,s*(dust?.38:1+t*.3));
      u.age.value=age;
      u.heat.value=f.heat*Math.max(0,1-age/(.46+soot*.42))**1.4;
      u.alpha.value=(dust?.54:.99)*Math.min(1,age*38)*(1-t*t)*(1-t*(dust?.54:.31))
    }
  }
  return {boom,crash,update,tile}
}
