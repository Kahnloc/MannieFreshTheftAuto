// Shared by the renderer, server, touch friction and trajectory previews.
// Evaluate the actual joints without a mesh, assets, DOM or a graphics context.
import {Object3D,Vector3} from './lib/three.js';
import {pose,rest,stride} from './actors.mjs';
import {facing} from './crashes.mjs';
export const PLAYER_SCALE=1.065;
export const STAND=1.82*PLAYER_SCALE;
export const CROUCH=1.28*PLAYER_SCALE;
export const SLIDE=1.15*PLAYER_SCALE;

export function advancePose(p,dt){
  const speed=Math.min(7.4,Math.hypot(p.vx,p.vz));
  p.gait=((p.gait||0)+dt*stride(speed))%(Math.PI*2);
  p.landing=p.floor&&p.air>.075?1:Math.max(0,(p.landing||0)-dt*2.8);
  p.air=p.floor?0:(p.air||0)+dt;
  p.stance=p.slide?1:Math.min(1,Math.max(0,(p.stance??0)+(p.duck?1:-1)*dt*15));
}
export function reloadPose(p){
  if(!p.load)return 0;
  const span=p.shellSpan||p.loadSpan||p.load;
  const pulse=Math.sin(Math.PI*Math.min(1,(p.shell||p.load)/span));
  if(p.gun===6)return .22+.78*pulse;
  return Math.pow(pulse,p.gun===7||p.gun===5?.54:.79)
}
export function poseParams(p){
  const speed=Math.hypot(p.vx||0,p.vz||0),m=Math.max(.01,speed);
  const s=Math.sin(p.a||0),c=Math.cos(p.a||0);
  return {phase:p.gait||0,speed,duck:p.stance??Number(!!p.duck),jump:p.floor===false,
    slide:p.slide>0,pitch:(p.p||0)+(p.climb||0),vy:p.vy||0,air:p.air??.25,land:p.landing||0,
    forward:((p.vx||0)*s-(p.vz||0)*c)/m,strafe:-((p.vx||0)*c+(p.vz||0)*s)/m,
    load:reloadPose(p),tumble:p.tumble}
}

const bones=rest.map(()=>new Object3D());
const rig={skeleton:{bones}},prop=new Object3D();
const local=new Vector3();
const cache=new WeakMap();
const fields=['rideYaw','ridePitch','rideOffset','rideHeight','lean','x','y','z','a','p','vx','vy','vz','duck','slide','floor','stance','gait','air','landing','gun','preparing','load','climb','shell','shellSpan','loadSpan'];
// Capsules are in metres in the bind pose. Pads cover clothing and the small
// cosmetic flinch that never moves the server's critical zone.
export function hitVolumes(p,rider=false){
  const last=cache.get(p);
  if(last&&last.rider===rider&&last.tumble===p.tumble&&fields.every(k=>last[k]===p[k]))return last.parts;
  const seated=rider!==false,scale=seated?1:PLAYER_SCALE;
  prop.visible=!seated&&!p.preparing;
  prop.userData.slot=p.gun??1;
  pose(rig,{...poseParams(p),gun:prop,ride:seated,sxv:rider===11,ducati:rider===12});
  const a=seated?(p.rideYaw??p.a):facing(p);
  const s=Math.sin(a||0),c=Math.cos(a||0),base=seated?.018+(p.rideHeight||0):p.y;
  const pitch=seated?(p.ridePitch||0):0,cp=Math.cos(pitch),sp=Math.sin(pitch);
  const roll=seated?(p.lean||0)*.39:0,cr=Math.cos(roll),sr=Math.sin(roll);
  function joint(i,up=0,forward=0){
    const v=local.set(0,up,forward).applyQuaternion(bones[i].quaternion).add(bones[i].position);
    const x=(v.x*cr-v.y*sr)*scale,y=(v.x*sr+v.y*cr)*scale;
    const z=v.z*scale*cp+y*sp+(seated?p.rideOffset||0:0);
    return [p.x-c*x+s*z,base+y*cp-v.z*scale*sp,p.z-s*x-c*z]
  }
  const j=bones.map((_,i)=>joint(i)),parts=[];
  const add=(zone,a,b,r)=>parts.push({zone,a,b,r:r*scale});
  add('head',joint(1,.066,.013),joint(1,.152,.013),.146);
  add('torso',j[0],joint(0,.415),.224);
  add('torso',joint(0,.334),joint(0,.495),.214);
  add('shoulders',j[2],j[8],.137);
  for(const i of [2,8]){
    add('arm',j[i],j[i+1],.104);
    add('arm',j[i+1],j[i+2],.09);
    add('leg',j[i+3],j[i+4],.132);
    add('leg',j[i+4],j[i+5],.104);
    add('foot',j[i+5],joint(i+5,-.025,.143),.09)
  }
  const snapshot={parts,rider,tumble:p.tumble};
  for(const k of fields)snapshot[k]=p[k];
  cache.set(p,snapshot);
  return parts
}
// Normalised ray against a finite capsule, including both hemispheres.
// Return the first entry, including zero when the ray starts inside.
function capsule(o,d,{a,b,r},padding){
  r+=padding;
  const x=o[0]-a[0],y=o[1]-a[1],z=o[2]-a[2];
  const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2];
  const length=u*u+v*v+w*w,k=x*u+y*v+z*w,t=u*d[0]+v*d[1]+w*d[2];
  const proj=x*d[0]+y*d[1]+z*d[2],off=x*x+y*y+z*z-r*r;
  if(off<=0||off+length-2*k<=0)return 0;
  const A=length-t*t,B=length*proj-k*t,C=length*off-k*k;
  if(C<=0&&k>=0&&k<=length)return 0;
  const det=B*B-A*C;
  if(A>1e-10&&det>=0){
    const h=(-B-Math.sqrt(det))/A;
    if(h>=0&&k+h*t>=0&&k+h*t<=length)return h
  }
  const left=proj*proj-off,right=(proj-t)**2-(off+length-2*k);
  return Math.min(left>=0&&proj<0?-proj-Math.sqrt(left):Infinity,
    right>=0&&proj<t?t-proj-Math.sqrt(right):Infinity)
}
export function playerRay(p,o,d,limit,rider=false,padding=0){
  const x=p.x-o[0],y=(rider!==false?1.1:p.y+.94)-o[1],z=p.z-o[2];
  const along=Math.max(0,Math.min(limit,x*d[0]+y*d[1]+z*d[2]));
  if((x-d[0]*along)**2+(y-d[1]*along)**2+(z-d[2]*along)**2>(1.5+padding)**2)return null;
  let t=limit,crit=false;
  for(const part of hitVolumes(p,rider)){
    const contact=capsule(o,d,part,padding);
    if(contact<t){t=contact;crit=part.zone==='head'}
  }
  return t<limit?{t,crit}:null
}
// Explosion distance and line of sight use exactly the same posed surfaces.
export function playerProximity(p,o,rider=false){
  let best=Infinity,point,radius;
  for(const {a,b,r} of hitVolumes(p,rider)){
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
    const t=Math.max(0,Math.min(1,((o[0]-a[0])*x+(o[1]-a[1])*y+(o[2]-a[2])*z)/(x*x+y*y+z*z||1)));
    const u=a[0]+x*t,v=a[1]+y*t,w=a[2]+z*t;
    const gap=Math.hypot(u-o[0],v-o[1],w-o[2])-r;
    if(gap<best){best=gap;point=[u,v,w];radius=r}
  }
  return {point,radius,distance:Math.max(0,best)}
}
