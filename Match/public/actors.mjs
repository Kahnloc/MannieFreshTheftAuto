import * as T from './lib/three.js';
import {clips} from './motion-data.mjs';
import {clamp} from './city.mjs';
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);

// Author everything in metres, Y-up with the face looking along positive Z.
// Each joint is evaluated in model space. This also lets the offline UE bake
// sample identical joint transforms without shipping an animation library.
const rest=[v(0,.9,-.045),v(0,1.54,-.055)];
for(let s of [-1,1])rest.push(v(.18*s,1.447,-.068),v(.49*s,1.43,-.079),v(.731*s,1.407,-.05),
  v(.101*s,.895,-.04),v(.113*s,.49,-.036),v(.115*s,.104,-.079));
export function prepareBody(src){
  const geo=src.geometry.clone();geo.computeBoundingBox();
  const bounds=geo.boundingBox,mid=bounds.getCenter(v()),scale=1.82/(bounds.max.y-bounds.min.y);
  geo.translate(-mid.x,-bounds.min.y,-mid.z);geo.scale(scale,scale,scale);
  const idx=[],wt=[],p=geo.attributes.position,skin=[];
  for(let i=0;i<p.count;i++){
    let x=p.getX(i),y=p.getY(i),u=Math.abs(x),j=x<0?2:8;
    let a=0,b=0,f=0;
    if(u>.119&&y>1.26&&y<1.565){
      if(u<.32){b=j;f=smooth(.126,.246,u)*smooth(1.285,1.405,y)}
      else if(u<.63){a=j;b=j+1;f=smooth(.438,.535,u)}
      else{a=j+1;b=j+2;f=smooth(.7,.761,u)}
    }else if(y>1.46){b=1;f=smooth(1.46,1.58,y)}
    else if(y<.995){
      if(y>.7){b=j+3;f=1-smooth(.767,.99,y)}
      else if(y>.26){a=j+3;b=j+4;f=1-smooth(.432,.547,y)}
      else{a=j+4;b=j+5;f=1-smooth(.083,.16,y)}
    }
    idx.push(a,b,0,0);wt.push(1-f,f,0,0);skin.push(u>.365&&y>1.24);
  }
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(idx,4));
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(wt,4));
  const armGeo=geo.clone(),tri=[];
  for(let i=0;i<geo.index.count;i+=3){
    const [a,b,c]=geo.index.array.subarray(i,i+3);
    if(skin[a]&&skin[b]&&skin[c])tri.push(a,b,c)
  }
  armGeo.setIndex(tri);
  // Curve the fingers of the source's flat reference hands around the grips.
  for(const mesh of [armGeo,geo]){
  const forearm=mesh.attributes.position;
  for(let i=0;i<forearm.count;i++){
    const x=forearm.getX(i),s=Math.sign(x),over=Math.max(0,Math.abs(x)-.788);
    if(!over)continue;
    const curl=mesh===armGeo?22:26,angle=over*curl;
    forearm.setX(i,s*(.788+Math.sin(angle)/curl));
    forearm.setY(i,forearm.getY(i)+(mesh===armGeo?s:-1)*(1-Math.cos(angle))/curl)
  }
  mesh.computeVertexNormals();
  }
  return {geo,armGeo,material:src.material}
}
export function newBody(source,arms=false,palette=0){
  const mat=source.material.clone(),body=new T.SkinnedMesh(arms?source.armGeo:source.geo,mat);
  const joints=rest.map(p=>{let bone=new T.Bone();bone.position.copy(p);body.add(bone);return bone});
  body.bind(new T.Skeleton(joints));body.receiveShadow=true;body.castShadow=!arms;body.frustumCulled=false;
  if(arms){
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 restPt;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrestPt=position;');
      shader.fragmentShader='varying vec3 restPt;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float x=abs(restPt.x);
        float panel=smoothstep(.71,.72,x);
        float thread=sin(1780.*x)*sin(1640.*restPt.z);
        float strap=step(.688,x)*step(x,.715);
        vec3 fabric=mix(vec3(.017,.024,.032),vec3(.037,.042,.045),panel);
        fabric=mix(fabric,vec3(.009),strap);
        fabric=mix(fabric,vec3(.76,.29,.047),step(.707,x)*step(x,.709));
        diffuseColor.rgb=fabric*(.72+.75*diffuseColor.r+.108*thread);`);
    }
  }
  if(palette){
    mat.onBeforeCompile=shader=>{
      shader.uniforms.shirtTint={value:new T.Color(palette)};
      shader.vertexShader='varying vec3 restPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrestPos=position;');
      shader.fragmentShader='varying vec3 restPos; uniform vec3 shirtTint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float mask=smoothstep(.936,1.03,restPos.y)*(1.-smoothstep(1.50,1.54,restPos.y))*(1.-smoothstep(.25,.32,abs(restPos.x)));
        float gray=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
        float sleeve=step(1.26,restPos.y)*step(restPos.y,1.58)*smoothstep(.075,.121,abs(restPos.x));
        float stripe=1.-smoothstep(.008,.012,abs(abs(restPos.x)-.344));
        float cuff=smoothstep(.677,.693,abs(restPos.x))*step(1.2,restPos.y);
        float weave=sin(1412.*restPos.x)*sin(1430.*restPos.y)*(1.-smoothstep(.001,.003,fwidth(restPos.y)));
        vec3 cotton=shirtTint*(.14+.85*sqrt(gray))*(1.+.095*weave);
        cotton=mix(cotton,vec3(.61,.65,.62),stripe);
        diffuseColor.rgb=mix(diffuseColor.rgb,cotton,max(sleeve*.996,mask*.975));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.019,.026,.031)*(.7+gray),cuff);`);
    }
  }
  return body;
}
// Analytic two-link solve with pole controls. Clamping reach prevents popped
// elbows and knees at full extension, including at extreme camera pitches.
function chain(bones,i,base,end,pole,axis,upper,lower,foot=false){
  const ray=end.clone().sub(base),length=clamp(ray.length(),Math.abs(upper-lower)+.003,upper+lower-.002);
  ray.normalize();pole.addScaledVector(ray,-pole.dot(ray)).normalize();
  const along=(upper*upper-lower*lower+length*length)/(2*length);
  const middle=base.clone().addScaledVector(ray,along).addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-along*along)));
  const tip=base.clone().addScaledVector(ray,length);
  for(let k=0;k<2;k++){
    const p=k?middle:base,d=(k?tip:middle).clone().sub(p).normalize();
    bones[i+k].position.copy(p);bones[i+k].quaternion.setFromUnitVectors(axis,d);
  }
  bones[i+2].position.copy(tip);
  if(foot)bones[i+2].quaternion.identity();
  else bones[i+2].quaternion.copy(bones[i+1].quaternion);
}
// Distance advances the stride. Preserve the simulation's actual velocity,
// including sideways movement, so animation never moves collision or aim.
export function stride(speed){
  return speed/Math.max(1.5,Math.min(3.88,speed*.56+.61))*Math.PI*2
}
function mixClip(out,clip,t,weight=1){
  if(weight<=0)return;
  const at=clamp(t,0,1)*(clip.length-1),i=Math.min(clip.length-2,Math.floor(at)),f=at-i;
  const a=clip[i],b=clip[i+1];
  for(let k=0;k<a.length;k++)out[k]+=((a[k]+(b[k]-a[k])*f)*.001-out[k])*weight
}
const fract=x=>x-Math.floor(x);
export function pose(body,{phase=0,speed=0,duck=0,jump=false,ride=false,sxv=false,ducati=false,slide=false,pitch=0,gun=null,recoil=0,strafe=0,forward=1,
    load=0,clock=0,vy=5,air=.25,land=0,hurt=0,side=1,critical=false,fallen=0}={}){
  const bones=body.skeleton.bones,t=fract(phase/(2*Math.PI)),run=smooth(.1,2.4,speed);
  const motion=new Float32Array(24),fast=smooth(4.85,6.5,speed);
  mixClip(motion,clips.idle,fract(clock/2.5));
  mixClip(motion,clips.walk,t,run);
  mixClip(motion,clips.jog,t,smooth(2.35,4.75,speed));
  mixClip(motion,clips.sprint,t,fast);
  if(duck&&!slide){
    const low=new Float32Array(16);
    mixClip(low,clips.crouch,fract(clock*.42));
    mixClip(low,clips.low,t,run);
    for(let i=0;i<16;i++)motion[i]+=(low[i]-motion[i])*duck
  }
  if(jump){
    const lift=smooth(0,.13,air);
    mixClip(motion,clips.rise,Math.min(.54,.08+air*1.38),lift);
    mixClip(motion,clips.float,fract(air*.53),smooth(.25,.39,air));
    mixClip(motion,clips.land,.05,smooth(0,8,-vy)*.86)
  }else if(land>0){
    mixClip(motion,clips.land,.2+.57*(1-land),.58*smooth(0,.62,land))
  }
  const impulse=new Float32Array(16);
  if(hurt)mixClip(impulse,critical?clips.head:clips.chest,1-hurt);
  const impact=hurt*(1-fallen),kickBack=impact*((.18-impulse[1])+(critical?.19:.05));
  const hip=bones[0],head=bones[1];
  const moveY=motion[0]-.021+duck*.007;
  const bend=motion[1]*(duck?.52:.54)-.27*pitch-kickBack;
  const twist=motion[2]*.34+side*.17*impact,bank=motion[3]*.105-strafe*run*.106+side*impact*(.08+impulse[3]);
  const collapse=smooth(0,.24,fallen);
  if(fallen)mixClip(motion,clips.fall,fallen,collapse);
  // The supermoto has a taller saddle and narrower pegs. Targets are the
  // wrist and ankle, offset slightly from the grips and boot soles.
  // The 748's clip-ons and rearsets require a forward lean, with the
  // rider seated aft of the fuel tank. Offsets locate wrists and ankles.
  hip.position.set(motion[16],ducati?.874:sxv?1.018:ride?.808:slide?.293:moveY+(motion[0]-moveY)*collapse,
    ducati?-.262:sxv?-.115:ride?-.176:slide?-.22:-.046-.12*duck+motion[17]);
  hip.rotation.set(ducati?.922:sxv?.35:ride?.55:slide?-.26:bend+(motion[1]-bend)*collapse,ride?0:twist,ride?0:bank,'YXZ');
  const spine=p=>p.clone().sub(rest[0]).applyQuaternion(hip.quaternion).add(hip.position);
  head.position.copy(spine(rest[1]));
  head.rotation.set(ride?.07:-pitch*.58-.6*kickBack+motion[1]*collapse,side*impact*.15,bank*.6+side*impact*.17);
  const aim=clamp(pitch,-.99,1.08),shoulder=spine(rest[2]);
  const grip=v(-.14,shoulder.y-.067,shoulder.z+.31-recoil*.06);
  const tilt=new T.Euler(-aim-.07*recoil+.7*load+.08*fast,.025-.05*twist,-load*.67+.09*bank,'YXZ');
  grip.sub(shoulder).applyEuler(tilt).add(shoulder);
  if(gun){gun.position.set(-grip.x,grip.y,-grip.z);gun.rotation.set(-tilt.x,-tilt.y,-tilt.z,'YXZ')}
  for(let s of [-1,1]){
    const j=s<0?2:8,k=s<0?4:10;
    let hand=ducati?v(s*.261,.942,.348):sxv?v(s*.326,1.209,.205):ride?v(s*.286,1.085,.421):v(s<0?-.019:.055,-.108,s<0?-.058:.115-.16*load).applyEuler(tilt).add(grip);
    if(fallen)hand.lerp(v().fromArray(motion,s<0?18:21).add(hip.position),collapse);
    chain(bones,j,spine(rest[j]),hand,v(.52*s,-1,-.4),v(s,0,0),.313,.248);
    const move=run*(1-collapse),fwd=1+(forward-1)*move;
    const depth=motion[k+2]*(1-.19*move),height=Math.max(.104,motion[k+1]);
    const ankle=ducati?v(.22*s,.501,-.306):sxv?v(.197*s,.471,-.163):ride?v(.284*s,.325,-.08):slide?v(.15*s,.118,s<0?.41:.596):
      v(motion[k]+strafe*move*depth*.59+motion[16],height,-.046+depth*fwd+motion[17]);
    const pole=v(ride?.7*s:motion[k+4]*.85+strafe*move*.42,.08,1+motion[k+5]);
    chain(bones,j+3,spine(rest[j+3]),ankle,pole,v(0,-1,0),.413,.401,true);
    const foot=bones[j+5];
    foot.rotation.set(ride?.1:slide?-.52:clamp(motion[k+3],-.7,Math.min(1.16,(height-.088)*6)),s*.08+.34*strafe*move,0)
  }
  return body
}
// The first-person camera uses the same forearm and hand geometry, cropped
// above the elbow. Its frame moves with the held item, independent of the body.
export function poseHands(body,load,compact){
  const b=body.skeleton.bones;
  chain(b,2,v(-.285,-.32,-.44),v(-.014,-.148,-.054),v(-.63,-1,-.24),v(-1,0,0),.31,.25);
  chain(b,8,v(.304,-.33,-.26),v(.028,-.098-load*.13,compact?.03:.216-load*.217),v(.4,-1,-.1),v(1,0,0),.31,.25);
  b[4].quaternion.setFromUnitVectors(v(-1,0,0),v(-.16,.36,.92).normalize());
  b[10].quaternion.setFromUnitVectors(v(1,0,0),v(-.3,.88,.43).normalize());
}

