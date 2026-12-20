import * as T from './lib/three.js';
import {clips} from './motion-data.mjs';
import {clamp} from './city.mjs';
import {RISE_TICKS} from './crashes.mjs';
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);

// Author everything in metres, Y-up with the face looking along positive Z.
// Each joint is evaluated in model space. This also lets the offline UE bake
// sample identical joint transforms without shipping an animation library.
export const rest=[v(0,.9,-.045),v(0,1.54,-.055)];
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
export function chain(bones,i,base,end,pole,axis,upper,lower,foot=false){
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
// Work in a rotating pelvis frame, then transform the solved joints back
// into model space. The renderer and the server use this same fall pose.
function tumblePose(body,t){
  const bones=body.skeleton.bones,hip=bones[0],head=bones[1];
  const rise=t.phase==='rise'?t.stage/RISE_TICKS:0;
  const seated=smooth(0,.58,rise),up=smooth(.44,1,rise);
  const flying=t.phase==='air'?1:1-smooth(0,9,t.stage+(rise?10:0));
  const curl=Math.sin(t.age*.25)*flying,fling=Math.sin(t.age*.36)*flying;
  const fall=t.rotation+seated*1.96-up*.39;
  const roll=t.sign*(.16+.32*flying+.17*curl)*(1-up);
  const turn=new T.Quaternion().setFromEuler(new T.Euler(fall,.19*curl,roll,'YXZ'));
  hip.position.set(0,0,0);
  hip.quaternion.identity();
  const point=i=>rest[i].clone().sub(rest[0]);
  head.position.copy(point(1));head.rotation.set(.21+.22*flying-.15*up,.17*fling,.07*t.sign);
  for(const s of [-1,1]){
    const j=s<0?2:8;
    const hand=v(s*(.59+.11*fling),.248+.21*s*curl,.045+.17*(1+s*fling)*flying);
    hand.lerp(v(.36*s,-.31,-.035),seated).lerp(v(.29*s,.06,.19),up);
    chain(bones,j,point(j),hand,v(s,-.8,-.1),v(s,0,0),.313,.248);
    bones[j+2].scale.setScalar(1);
    const ankle=v(s*(.19+.055*curl),-.74+.23*flying+s*.093*fling,.02+.19*flying);
    ankle.lerp(v(.17*s,-.29,.35),seated).lerp(v(.13*s,-.79,.025),up);
    chain(bones,j+3,point(j+3),ankle,v(.23*s,.12,1),v(0,-1,0),.413,.401,true);
    bones[j+5].rotation.set(-.11+.25*s*fling,s*.12,0)
  }
  let height=.225+.555*(t.clearance??1)*flying+.16*seated+.51*up;
  for(const [i,b] of bones.entries()){
    b.position.applyQuaternion(turn);
    b.quaternion.premultiply(turn);
    // Keep the head, knees and elbows above the pavement during the roll.
    height=Math.max(height,(i===1?.19:i===0?.22:.093)-b.position.y)
  }
  for(const b of bones)b.position.y+=height;
  return body
}
export function pose(body,{tumble=null,phase=0,speed=0,duck=0,jump=false,ride=false,bikeType=-1,sxv=false,ducati=false,slide=false,pitch=0,gun=null,recoil=0,shot=null,clip=null,strafe=0,forward=1,
    load=0,clock=0,vy=5,air=.25,land=0,hurt=0,side=1,critical=false,fallen=0}={}){
  if(tumble)return tumblePose(body,tumble);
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
  // The Velo has rearsets and a tall saddle. The Drifter has
  // forward foot controls and a lower, scooped seat behind its tank.
  const velo=ride&&bikeType===7,cruiser=ride&&bikeType===8;
  hip.position.set(motion[16],ducati?.874:sxv?1.018:velo?.929:cruiser?.752:ride?.808:slide?.293:moveY+(motion[0]-moveY)*collapse,
    ducati?-.262:sxv?-.115:velo?-.381:cruiser?-.326:ride?-.176:slide?-.22:-.046-.12*duck+motion[17]);
  hip.rotation.set(ducati?.922:sxv?.35:velo?.875:cruiser?.307:ride?.55:slide?-.26:bend+(motion[1]-bend)*collapse,ride?0:twist,ride?0:bank,'YXZ');
  const spine=p=>p.clone().sub(rest[0]).applyQuaternion(hip.quaternion).add(hip.position);
  head.position.copy(spine(rest[1]));
  head.rotation.set(ride?.07:-pitch*.58-.6*kickBack+motion[1]*collapse,side*impact*.15,bank*.6+side*impact*.17);
  const aim=clamp(pitch,-.99,1.08),shoulder=spine(rest[2]);
  const handLoad=clip?.hand??load;
  const tilt=new T.Euler(-aim-.095*(shot?.lift??recoil)+.35*load+.08*fast,.025-.05*twist,-load*.43+.09*bank,'YXZ');
  if(shot){tilt.y+=shot.side;tilt.z-=shot.roll*.039}
  if(clip){tilt.x-=clip.lift;tilt.z+=clip.bank;tilt.y+=clip.turn}
  const q=new T.Quaternion().setFromEuler(tilt);
  const fit=gun?.visible&&!fallen&&!ride?grips[gun.userData?.slot]:null;
  // A two-handed compact pose crosses the sternum. Centre both wrists
  // and give the forearm clearance over the front of the loose shirts.
  const closeHands=fit&&[0,9].includes(gun.userData.slot);
  const grip=v(closeHands?-.026:fit?-.10:-.14,shoulder.y-.067,shoulder.z+(closeHands?.414:fit?.328:.31)-recoil*.06);
  grip.sub(shoulder).applyQuaternion(q).add(shoulder);
  if(closeHands)grip.z+=.134*smooth(.04,.86,-aim);
  const shoulders=[shoulder,spine(rest[8])];
  const offsets=fit?.map((anchor,i)=>wristTarget(anchor,i,handLoad).applyQuaternion(q));
  if(fit){
    grip.x+=.066*load;grip.z+=.060*load;
    if(clip){grip.y+=clip.up;grip.z-=clip.slide}
    // Bring the whole posed prop into reach before solving either elbow.
    // Reserve some extension for shoulder motion. Moving the wrist alone
    // breaks the contact between a hand and the prop in the other hand.
    for(let i=0;i<2;i++){
      const excess=grip.clone().add(offsets[i]).sub(shoulders[i]);
      const distance=excess.length();
      if(distance>.583)grip.addScaledVector(excess,(.583-distance)/distance)
    }
  }
  if(gun){
    // The character faces +Z in bind space and is rotated 180 degrees
    // around Y in the scene. Conjugating by that turn preserves Y rotation.
    gun.position.set(-grip.x,grip.y,-grip.z);
    gun.quaternion.set(-q.x,q.y,-q.z,q.w)
  }
  for(let s of [-1,1]){
    const j=s<0?2:8,k=s<0?4:10,i=s<0?0:1;
    if(fit){
      reach(bones,i,shoulders[i],fit[i],handLoad,v(.52*s,-1,-.4),offsets[i].add(grip),q)
    }else{
      const hand=ducati?v(s*.261,.942,.348):sxv?v(s*.326,1.209,.205):
        velo?v(s*.279,.966,.302):cruiser?v(s*.345,1.028,.230):ride?v(s*.286,1.085,.421):
        v(s<0?-.019:.055,-.108,s<0?-.058:.115-.16*load).applyQuaternion(q).add(grip);
      if(fallen)hand.lerp(v().fromArray(motion,s<0?18:21).add(hip.position),collapse);
      chain(bones,j,shoulders[i],hand,v(.52*s,-1,-.4),v(s,0,0),.313,.248);
      bones[j+2].scale.setScalar(1)
    }
    const move=run*(1-collapse),fwd=1+(forward-1)*move;
    const depth=motion[k+2]*(1-.19*move),height=Math.max(.104,motion[k+1]);
    const ankle=ducati?v(.22*s,.501,-.306):sxv?v(.197*s,.471,-.163):
      velo?v(.228*s,.402,-.344):cruiser?v(.201*s,.343,.134):ride?v(.284*s,.325,-.08):slide?v(.15*s,.118,s<0?.41:.596):
      v(motion[k]+strafe*move*depth*.59+motion[16],height,-.046+depth*fwd+motion[17]);
    const pole=v(ride?.7*s:motion[k+4]*.85+strafe*move*.42,.08,1+motion[k+5]);
    chain(bones,j+3,spine(rest[j+3]),ankle,pole,v(0,-1,0),.413,.401,true);
    const foot=bones[j+5];
    foot.rotation.set(ride?.1:slide?-.52:clamp(motion[k+3],-.7,Math.min(1.16,(height-.088)*6)),s*.08+.34*strafe*move,0)
  }
  return body
}
// Palm centres in the normalized prop frame. Each pair defines the
// camera-right and camera-left hand [forward, height, glove pitch,
// palm offset, centre correction]. A 'cup' rotates the palm underneath.
const contacts=[
  [[-.024,-.066,10,.037,-.001],[ .006,-.088,   23,.042,-.001]], // Vista
  [[-.007,-.082,11,.034, .005],[ .238, .007,'cup',.040, .005]], // Tempest
  [[-.010,-.062,17,.032, .000],[ .205,-.047,    7,.030, .000]], // Rush
  [[-.057,-.056,53,.034, .000],[ .365,-.021,'cup',.036, .000]], // Breaker
  [[ .055,-.029,32,.034, .000],[ .247, .018,'cup',.037, .000]], // Meridian
  [[ .087,-.046,14,.035, .018],[ .185,-.069,   10,.027, .000]], // Sunburst
  [[ .069,-.124, 9,.035,-.006],[ .278,-.141,   12,.027,-.002]], // Comet
  [[ .034,-.064,11,.032,-.002],[ .234,-.016,'cup',.039,-.001]], // Monsoon
  [[ .036,-.084,13,.034, .012],[ .257,-.014,'cup',.036, .012]], // Halo
  [[-.046,-.068,20,.033, .000],[-.020,-.081,   25,.039, .000]], // Torque
  [[ .009,-.086,23,.032, .000],[ .279,-.014,'cup',.037, .000]]  // Echo
];
const gripScale=v(.95,.86,.82);
function rotationFromAxes(xAxis,yAxis){
  xAxis.normalize();
  yAxis.addScaledVector(xAxis,-xAxis.dot(yAxis)).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(xAxis,yAxis,v().crossVectors(xAxis,yAxis)))
}
const grips=contacts.map((pair,slot)=>pair.map(([z,y,pitch,span,cx],i)=>{
  const s=i?1:-1,cup=pitch==='cup',a=cup?0:T.MathUtils.degToRad(pitch);
  const yaw=T.MathUtils.degToRad(i?(slot===0||slot===9?32:17):18);
  const xAxis=cup?v(-.70,.36,.62):v(-Math.sin(yaw)*Math.cos(a),s*Math.sin(a),s*Math.cos(yaw)*Math.cos(a));
  const yAxis=cup?v(-.38,-.9,.1):v(s,0,0);
  const rotation=rotationFromAxes(xAxis,yAxis);
  // Convert the centre of the curved glove into a wrist pivot once.
  const palm=v((i ? .074 : .081)*s,-span/gripScale.y,-.008);
  const wrist=v(cx,y,z).sub(palm.multiply(gripScale).applyQuaternion(rotation));
  return {wrist,rotation}
}));
function wristTarget(anchor,i,load){
  const target=anchor.wrist.clone();
  if(i&&load){
    // The free hand arcs clear before returning to its original contact.
    target.x+=.070*(Math.sin(Math.PI*load)+load);
    target.y-=.082*load;
    target.z+=(.021-target.z)*load;
  }
  return target
}
const releaseRotation=rotationFromAxes(v(-.53,.17,.84),v(.72,-.46,.53));
function reach(bones,i,shoulder,anchor,load,pole,target=wristTarget(anchor,i,load),rotation){
  const s=i?1:-1,j=i?8:2,hand=bones[j+2];
  // The shoulder can protract slightly before full extension. In the
  // cropped view only the elbows and wrists are visible to the player.
  const ray=target.clone().sub(shoulder),d=ray.length();
  if(d>.522)shoulder.addScaledVector(ray,(d-.522)/d);
  chain(bones,j,shoulder,target,pole,v(s,0,0),.313,.248);
  hand.quaternion.copy(anchor.rotation);
  if(i&&load)hand.quaternion.slerp(releaseRotation,load);
  if(rotation)hand.quaternion.premultiply(rotation);
  hand.scale.copy(gripScale);
  // Carry wrist roll through the forearm. A swing-only arm solve
  // can leave the cuff twisted flat even when the wrist position is exact.
  const axis=v(s,0,0),palmAxis=axis.clone().applyQuaternion(hand.quaternion);
  const forearm=bones[j+1],dir=axis.clone().applyQuaternion(forearm.quaternion);
  forearm.quaternion.setFromUnitVectors(palmAxis,dir).multiply(hand.quaternion);
}

// Each camera hand has a palm contact, an independent roll and a line back
// to the elbow. Keep the visible forearm straight through the crop plane.
// The original hand centre comes from the prop. The offsets below are
// close-up corrections in millimetres for the near camera and glove mesh.
// Columns are right X/Y/Z, right yaw and pitch, then left X/Y/Z and yaw.
const viewFit=[
  [ 7,  6,-12,-13, 9,   1,-5,-16,38], // Vista
  [ 5, -5,-12,-23,13,   1,-3, -4, 0], // Tempest
  [ 4, -5,-16,-20,14,   2,-5,  2, 0], // Rush
  [ 4, -4,-12,-24,13,   2,-4, -7, 0], // Breaker
  [ 4, -3, -8,-22,26,   1,-4,  4, 0], // Meridian
  [ 8, -1, -8,-17,18,   0, 2,  3,26], // Sunburst
  [ 7, -4,-16,-25,13,  -2, 3, -1,29], // Comet
  [ 6, -4,-12,-24,14,   1,-3, -5, 0], // Monsoon
  [ 5, -4,-12,-24,14,   1,-4, -4, 0], // Halo
  [ 6,  6,-12,-14,10,   1,-5,-16,38], // Torque
  [ 5, -4,-11,-26,13,   0,-5, -6, 0]  // Echo
];
const cameraGrips=contacts.map((pair,slot)=>pair.map(([z,y,pitch,span,cx],i)=>{
  const cup=pitch==='cup',short=slot===0||slot===9;
  const [rx,ry,rz,spin,tilt,lx,ly,lz,leftSpin]=viewFit[slot];
  const s=i?1:-1,yaw=T.MathUtils.degToRad(i?leftSpin:spin);
  const a=T.MathUtils.degToRad(cup?0:i?pitch:tilt);
  const xAxis=cup?v(-.62,.56,.55):v(-Math.sin(yaw)*Math.cos(a),s*Math.sin(a),s*Math.cos(yaw)*Math.cos(a));
  const yAxis=cup?v(-.24,-.77,.36):v(s,i ? 0 : (short ? .21 : .13),0);
  const rotation=rotationFromAxes(xAxis,yAxis);
  const scale=i?v(1,.88,.99):v(.93,.87,.99);
  const palm=v((i ? .077 : .071)*s,-span/scale.y,-.008);
  const offset=i?v(lx,ly,lz):v(rx,ry,rz);
  const wrist=v(cx,y,z).addScaledVector(offset,.001).sub(palm.multiply(scale).applyQuaternion(rotation));
  const line=i?(short?v(-.66,.50,.52):v(-.73,.51,.46)):short?v(.55,.47,.67):v(.58,.55,.63);
  // Rest point of the free hand in a reload. Each silhouette has a
  // different lower edge. The primary hand stays fixed in the prop frame.
  const down=[.212,.196,.197,.148,.168,.160,.191,.212,.175,.226,.179][slot];
  const release=v(short ? .094 : .073,-down,short?-.058:z*.25-.018);
  return {wrist,rotation,scale,line:line.normalize(),release}
}));
const orbGrips=[-1,1].map(s=>({
  wrist:v(.006+s*.084,s<0?-.078:-.092,-.079),
  rotation:rotationFromAxes(v(-.06,s*.33,s*.94),v(s,-.20,.11)),
  scale:v(.96,.92,.98),line:v(-s*.66,.60,.45).normalize()
}));
function viewArm(bones,i,anchor,load,ads){
  const s=i?1:-1,k=i?10:4,hand=bones[k],forearm=bones[k-1];
  const line=anchor.line.clone();
  hand.position.copy(anchor.wrist);
  hand.quaternion.copy(anchor.rotation);
  if(i&&load&&anchor.release){
    const t=smooth(0,1,load),swing=Math.sin(Math.PI*t);
    hand.position.lerp(anchor.release,t);
    hand.position.x+=.053*swing;
    hand.position.y-=.030*swing;
    line.y-=.25*t;
    hand.quaternion.slerp(releaseRotation,t)
  }
  hand.scale.copy(anchor.scale);
  line.x*=1+(i ? .08 : -.07)*ads;line.normalize();
  const axis=v(s,0,0).applyQuaternion(hand.quaternion);
  forearm.quaternion.setFromUnitVectors(axis,line).multiply(hand.quaternion);
  forearm.position.copy(hand.position).add(rest[k-1].clone().sub(rest[k]).applyQuaternion(forearm.quaternion));
  const upper=bones[k-2];
  upper.quaternion.copy(forearm.quaternion);
  upper.position.copy(forearm.position).add(rest[k-2].clone().sub(rest[k-1]).applyQuaternion(upper.quaternion));
}
export function poseHands(body,load,compact,slot,ads=0){
  const b=body.skeleton.bones,fit=compact?orbGrips:cameraGrips[slot];
  if(fit){
    viewArm(b,0,fit[0],load,ads);viewArm(b,1,fit[1],load,ads);
    return
  }
  b[4].scale.setScalar(1);b[10].scale.setScalar(1);
  chain(b,2,v(-.285,-.32,-.44),v(-.014,-.148,-.054),v(-.63,-1,-.24),v(-1,0,0),.31,.25);
  chain(b,8,v(.304,-.33,-.26),v(.028,-.098-load*.13,compact?.03:.216-load*.217),v(.4,-1,-.1),v(1,0,0),.31,.25);
  b[4].quaternion.setFromUnitVectors(v(-1,0,0),v(-.16,.36,.92).normalize());
  b[10].quaternion.setFromUnitVectors(v(1,0,0),v(-.3,.88,.43).normalize());
}
