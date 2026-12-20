import * as T from './lib/three.js';
import {fleet,isBike} from './city.mjs';

// Lens centers in cm, front then rear. Lateral offset and height measured
// in vehicle space. The native table is checked against these values.
export const lampCenters=[
  [64,71,60,94],[72,102,79,105],[65,78,68,81],[70,59,70,74],
  [82,122,88,101],[69,92,88,106],[63,79,59,101],[0,82,0,95],
  [0,85,0,89],[47,56,51,58],[53,33,48,67],[0,95,0,95],[0,76,0,93]
];
// Rear-most lens faces in cm from the fitted model origins. The SXV
// mudguard and tire project much farther back than the bulb.
export const rearFace=[222.6,209.7,93.53,94.89];

// Camera-facing scattering around the actual running lights. Depth testing
// keeps a car behind a wall from shining through. The distant lamps remain
// legible after the nearby light footprints have faded.
function makeGlare(scene,mobile,maps){
  const count=mobile?256:512,geo=new T.PlaneGeometry(2,2);
  const signal=new T.InstancedBufferAttribute(new Float32Array(2*count),2);
  geo.setAttribute('signal',signal);
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec2 signal;
      varying vec4 lens;
      void main(){
        lens=vec4(position.xy,signal);
        vec4 center=modelViewMatrix*instanceMatrix[3];
        // The real lens emits at close range. Attenuate the scattering
        // overlay independently of the projection on the wet street.
        lens.w*=mix(smoothstep(5.75,15.,length(center.xyz)),1.,signal.x);
        center.xy+=position.xy*instanceMatrix[0].x;
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader:`
      varying vec4 lens;
      void main(){
        vec2 p=lens.xy;
        float radius=length(p);
        float core=exp(-dot(p*p,vec2(81.,215.)));
        float soft=exp(-radius*5.8)*(1.-smoothstep(.72,1.,radius));
        float streak=exp(-abs(p.x)*4.3-abs(p.y)*39.);
        vec3 tint=mix(vec3(1.,.018,.005),vec3(1.,.90,.74),lens.z);
        float veil=mix(1.,.58,lens.z);
        gl_FragColor=vec4(tint*lens.w*(4.6*core+veil*(.68*soft+.42*streak)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const glow=new T.InstancedMesh(geo,mat,count),frame=new T.Matrix4(),local=new T.Vector3();
  signal.setUsage(T.DynamicDrawUsage);
  glow.instanceMatrix.setUsage(T.DynamicDrawUsage);
  glow.frustumCulled=false;glow.count=0;glow.visible=false;scene.add(glow);
  // Project the live lens positions onto the wet lane. A narrow quad from
  // the lamp towards its viewer supports a much longer grazing highlight
  // than the physical headlight pool. The mirror pass already sees lenses.
  const road=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    uniforms:{stone:{value:maps.asphalt},wear:{value:maps.patch},reflected:maps.air.mirrorEnabled},
    vertexShader:`
      attribute vec2 signal;
      varying vec2 point;
      varying vec3 glint;
      varying vec3 offset;
      void main(){
        vec3 lamp=instanceMatrix[3].xyz;
        vec2 toEye=cameraPosition.xz-lamp.xz;
        float distanceM=max(.1,length(toEye));
        vec2 axis=toEye/distanceM;
        float h=max(.09,cameraPosition.y-.037);
        // For a plane at y=.037 the exact specular point lies at the
        // lamp height fraction of the horizontal distance to the eye.
        float source=max(.08,lamp.y-.037);
        float center=distanceM*source/(h+source);
        // The near side of the reflection sees facets tilted toward the
        // viewer. Bound it by the eye height, even if the source is distant.
        float span=min(.97*distanceM,max(.55*distanceM,distanceM-1.4*h));
        float along=(position.y*.5+.5)*span;
        float widthM=.48+.015*distanceM;
        float lateral=position.x*widthM;
        point=lamp.xz+axis*along+vec2(axis.y,-axis.x)*lateral;
        offset=vec3(lateral,(along-center)/(.65+.15*distanceM),along/span);
        glint=vec3(signal.x,signal.y*(1.-smoothstep(3.,8.,h)),distanceM);
        gl_Position=projectionMatrix*viewMatrix*vec4(point.x,.037,point.y,1.);
      }`,
    fragmentShader:`
      uniform sampler2D stone,wear;
      uniform float reflected;
      varying vec2 point;
      varying vec3 glint;
      varying vec3 offset;
      void main(){
        vec2 grid=abs(mod(point+62.5,125.)-62.5);
        float edge=1.-smoothstep(9.32,10.03,min(grid.x,grid.y));
        float a=texture2D(stone,point*.285).g;
        float b=texture2D(wear,point.yx*.41).g;
        float grain=clamp((a-.078)*7.2+(b-.124)*4.6,-1.,1.);
        float nearM=smoothstep(.1,2.,offset.y);
        // Both footprint dimensions shrink toward the projection of
        // the eye. Dampen subpixel sparkle as it recedes into traffic.
        float shift=texture2D(wear,point*.19+point.yx*vec2(.117,-.116)).r;
        float grit=clamp((a-b)*8.5+(shift-.12)*3.2,-1.,1.);
        float side=offset.x+(grain*.69+grit*.55)*(.057+.0019*glint.z);
        float widthM=(mix(.153,.084,glint.x)+glint.z*.0029)*(1.-nearM*.49);
        float crossM=abs(side)/widthM;
        float along=offset.y+grain*.43;
        float core=exp(-crossM*1.51-abs(along)*1.34);
        float halo=exp(-crossM*.7-abs(along)*1.06);
        float mask=1.-smoothstep(.65,1.,abs(offset.x)/(.48+.015*glint.z));
        mask*=smoothstep(0.,.12,offset.z)*(1.-smoothstep(.89,1.,offset.z));
        float coverage=.18+.82*smoothstep(.074,.164,.53*a+.47*b);
        float fleck=smoothstep(-.53,.55,grain*.53+grit*.83);
        float tail=exp(-crossM*1.19-abs(along)*.25)*nearM;
        vec3 tint=mix(vec3(1.,.032,.021),vec3(1.,.833,.676),glint.x);
        float fade=1.-smoothstep(42.,118.,glint.z);
        float sparkle=tail*(.21+1.96*fleck)*fade*mix(1.3,1.,glint.x);
        float energy=((core*1.59+halo*.36)*coverage+sparkle)*edge*mask*glint.y*mix(1.12,.57,reflected);
        gl_FragColor=vec4(tint,energy);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  road.forceSinglePass=true;
  const glints=new T.InstancedMesh(geo,road,count);
  glints.instanceMatrix=glow.instanceMatrix;
  glints.frustumCulled=false;glints.visible=false;glints.count=0;
  scene.add(glints);
  return function lightSources(cars,states,eye,phase){
    glow.visible=false;glow.count=0;
    glints.visible=false;glints.count=0;
    if(!phase)return;
    const far=mobile?365:510;
    for(let i=0;i<cars.length&&glow.count<count;i++){
      const car=cars[i],s=states[i];
      if((!car.visible&&!car.userData?.distant)||s.down||!(s.auto||s.driver))continue;
      const {x,z}=car.position,dx=eye.x-x,dz=eye.z-z;
      const d=Math.hypot(dx,dz,eye.y-.8);
      if(d<4||d>=far)continue;
      const sin=Math.sin(car.rotation.y),cos=Math.cos(car.rotation.y);
      const facing=-(dx*sin+dz*cos)/d;
      const front=facing>0,offset=front?0:2;
      const power=T.MathUtils.smoothstep(Math.abs(facing),.42,.93)*T.MathUtils.smoothstep(d,4,9)*
        (1-T.MathUtils.smoothstep(d,far*.79,far))*(phase===1?.89:1)*
        (front?1:.35+.65*Math.min(1,3*(s.braking||0)));
      if(power<.005)continue;
      const fitted=!front&&s.t>=9;
      const anchors=lampCenters[s.t],axial=fitted?-(rearFace[s.t-9]+.45)*.01:
        (front?1:-1)*(fleet[s.t][6]*.5+.03);
      const body=fitted&&car.userData?.gear?.body;
      if(body)body.updateWorldMatrix(true,false);
      const scale=(front?.83:.57)+.006*d;
      frame.makeScale(scale,scale,1);
      for(let side=isBike(s.t)?0:-1;side<=1&&glow.count<count;side+=2){
        const lateral=side*anchors[offset]*.01;
        const height=anchors[offset+1]*.01;
        if(body){
          // Include suspension travel, wheelie, steering and bike lean.
          frame.setPosition(local.set(-lateral,height,axial).applyMatrix4(body.matrixWorld));
        }else frame.setPosition(x+cos*lateral-sin*axial,height,z-sin*lateral-cos*axial);
        glow.setMatrixAt(glow.count,frame);signal.setXY(glow.count++,front?1:0,power)
      }
    }
    if(glow.count){glow.visible=true;glow.instanceMatrix.needsUpdate=true;signal.needsUpdate=true}
    if(glow.count&&phase===2&&eye.y<8){glints.visible=true;glints.count=glow.count}
  }
}

// A single instanced draw for all headlight and tail light footprints.
// The small receivers only extend in front of an emitter, so adding a
// moving car doesn't add a dynamic light to every material in the scene.
export function trafficLighting(scene,maps,mobile){
  const limit=mobile?32:64;
  const panel=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2).translate(0,0,-.5);
  const power=new T.InstancedBufferAttribute(new Float32Array(limit*3),3);
  panel.setAttribute('fixture',power);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{grain:{value:maps.patch},phase:maps.air.phase},
    vertexShader:`
      attribute vec3 fixture;
      varying vec3 setUp;
      varying vec3 roadPoint;
      varying vec3 lampPoint;
      varying vec2 tip;
      void main(){
        setUp=fixture;
        tip=vec2(position.x,-position.z);
        roadPoint=(instanceMatrix*vec4(position,1.)).xyz;
        lampPoint=instanceMatrix[3].xyz+vec3(0.,fixture.z,0.);
        gl_Position=projectionMatrix*viewMatrix*vec4(roadPoint,1.);
      }`,
    fragmentShader:`
      uniform sampler2D grain;
      uniform float phase;
      varying vec3 setUp;
      varying vec3 roadPoint;
      varying vec3 lampPoint;
      varying vec2 tip;
      void main(){
        float front=setUp.x;
        float rough=texture2D(grain,roadPoint.zx*.72).g;
        float t=tip.y;
        float cone=abs(tip.x)/(.067+t*.56);
        float edge=(1.-smoothstep(.35,.5,abs(tip.x)))*(1.-smoothstep(.62,1.,t))*smoothstep(0.,mix(.18,.065,front),t);
        float diffuse=exp(-cone*cone*2.8)*exp(-3.9*t);
        // Intersect the eye to reflected lamp ray with the road. Stretch
        // highlights along the viewing axis and break them up on the tar.
        vec3 eye=cameraPosition-roadPoint;
        vec2 off=lampPoint.xz-roadPoint.xz;
        vec2 image=(eye.xz*setUp.z+off*eye.y)/max(.1,eye.y+setUp.z);
        vec2 axis=eye.xz/max(.05,length(eye.xz));
        float x=dot(image,vec2(axis.y,-axis.x));
        float z=dot(image,axis);
        // Tail lamps have a wide horizontal lens and a soft pool under
        // the bumper. The narrow headlight beams keep their longer throw.
        float size=mix(.173,.084,front)+.012*length(off);
        // Reflected lights stretch in the direction of the viewer. Keep
        // the transverse lobe narrow so pairs of lamps stay distinct.
        float longitudinal=.84+.19*length(off);
        float blur=exp(-abs(x+(rough-.12)*1.34)/size-abs(z)/longitudinal);
        float glitter=smoothstep(.063,.187,rough);
        float wet=step(1.5,phase);
        float apron=(1.-front)*exp(-tip.x*tip.x*31.-4.7*t);
        // On wet asphalt, keep the two bright lens images distinct from
        // the weaker diffuse beam falling on the surface underneath.
        float splash=mix(1.,.27+.37*glitter,wet*front);
        float energy=diffuse*mix(.21,.39,front)*splash+apron*.36+wet*blur*(.22+glitter*1.59);
        // Keep the sharper lens projection. Let the stripes and tar
        // show through the underlying pool, especially below both bikes.
        energy*=1.-wet*(1.-front)*(.46+.15*(1.-glitter));
        vec3 color=mix(vec3(1.,.012,.003),vec3(1.,.9,.74),front);
        gl_FragColor=vec4(color,energy*edge*setUp.y);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.InstancedMesh(panel,material,limit),temp=new T.Object3D();
  mesh.frustumCulled=false;mesh.visible=false;mesh.count=0;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  power.setUsage(T.DynamicDrawUsage);scene.add(mesh);
  const lightSources=makeGlare(scene,mobile,maps);
  // Queue nearby parking lights until after all driving lights. Keep the
  // same instance budget, including on phones, and reuse the queue.
  const moving=[],parked=[],ranges=[];
  const closest=(a,b)=>ranges[a]-ranges[b];
  return function illuminate(cars,states,eye){
    mesh.count=0;mesh.visible=false;
    const phase=maps.air.phase.value;
    lightSources(cars,states,eye,phase);
    if(!phase)return;
    const reach=mobile?42:66;
    moving.length=parked.length=0;
    for(let i=0;i<cars.length;i++){
      const car=cars[i],s=states[i];
      if(!car.visible||s.down)continue;
      const {x,z}=car.position,distance=Math.hypot(x-eye.x,z-eye.z);
      if(distance>=reach)continue;
      ranges[i]=distance;
      if(s.auto||s.driver)moving.push(i);
      else if(distance<22&&!isBike(s.t))parked.push(i)
    }
    moving.sort(closest);parked.sort(closest);
    for(let k=0;k<moving.length+parked.length&&mesh.count<limit;k++){
      const idle=k>=moving.length,i=idle?parked[k-moving.length]:moving[k];
      const car=cars[i],s=states[i],{x,z}=car.position,distance=ranges[i];
      const fade=(1-T.MathUtils.smoothstep(distance,idle?14.5:reach*.65,idle?22:reach))*(phase===1?.81:1);
      const spec=fleet[s.t],bike=isBike(s.t),yaw=car.rotation.y;
      const sin=Math.sin(yaw),cos=Math.cos(yaw);
      if(mesh.count+(idle||bike?2:4)>limit)continue;
      for(let side=bike?0:-1;side<=1;side+=2)for(let end=idle?-1:1;end>=-1;end-=2){
        const front=end===1;
        const anchors=lampCenters[s.t];
        const lateral=side*anchors[front?0:2]*.01,axial=end*(spec[6]*.5+.04);
        temp.position.set(x+cos*lateral-sin*axial,.044,z-sin*lateral-cos*axial);
        temp.rotation.y=yaw+(front?-side*.052:Math.PI);
        temp.scale.set(front?10:5,1,front?18:4.9);temp.updateMatrix();
        mesh.setMatrixAt(mesh.count,temp.matrix);
        const height=anchors[front?1:3]*.01;
        const strength=front?1:idle?.66:.78+Math.min(1,(s.braking||0)*3);
        power.setXYZ(mesh.count++,front?1:0,fade*strength,height)
      }
    }
    if(mesh.count){mesh.visible=true;mesh.instanceMatrix.needsUpdate=true;power.needsUpdate=true}
  }
}
