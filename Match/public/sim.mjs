import {dynamics,bikePose} from './vehicle-dynamics.mjs';
import {invMass,invInertia,tumbleStep} from './crashes.mjs';
import {PLAYER_SCALE,STAND,CROUCH,SLIDE,advancePose,playerRay} from './hit-rig.mjs';
export {playerRay,playerProximity} from './hit-rig.mjs';
import {fleet,HALF_X,HALF_Z,ARENA_HALF,inArena,clamp,isBike,collisionHeight} from './city.mjs';
export const DT=1/60, EYE=1.59*PLAYER_SCALE, R=.36, TAU=Math.PI*2;
export const HP=250, SPRINT=6.6, SPRING_COOLDOWN=420;
export const FRAG_CAP=3, REFILL_AMOUNT=2, REFILL_TICKS=600;
export const castNames=['Cruz','Jade','Miles','Rae','Stone','Noa'];
export const TERSLA_ACTIVE=300, TERSLA_COOLDOWN=900;
export const COMET_SPEED=44, COMET_GRAVITY=13.5;
export const abilities=['Dash','Launch','Barricade','Springboard','Tersla Bullets'];
export const K={W:1,S:2,A:4,D:8,RUN:16,JUMP:32,DUCK:64,AIM:128,FIRE:256,USE:512,LOAD:1024,SWAP:2048,SPECIAL:4096,GRENADE:8192,CANCEL:16384};
export const gear=[
  // name, class, clip, cooldown ticks, refresh ticks, points, cone, count, range, colour, splash, projectile speed
  ['Vista','Sidearm',18,10,90,38,.008,1,90,'f7eee0'],
  ['Tempest','Carbine',36,6,141,21,.012,1,155,'57f7cd'],
  ['Rush','SMG',40,3.6,111,16,.016,1,85,'ffa632'],
  ['Breaker','Scatter',7,50,148,13,.032,9,42,'ff8056'],
  ['Meridian','Marksman',15,40/3,171,42,.006,1,220,'9eb6ff'],
  ['Sunburst','Rocket',3,56,165,125,0,1,162,'ff5430',6.2,42],
  ['Comet','Launcher',5,3600/71,285,105,0,1,160,'e9b1ff',3,COMET_SPEED],
  ['Monsoon','Heavy',70,6,213,20,.016,1,146,'f6d04c'],
  ['Halo','Precision',6,3600/46.9,201,130,.010,1,330,'bc92fe'],
  ['Torque','Hand cannon',6,180/7,150,76,.007,1,100,'ffa644'],
  ['Echo','Burst',27,10/3,144,24,.010,1,125,'65bfff']
];
export const delivery=gun=>gear[gun][11]?'PROJECTILE':'HITSCAN';
export const fireMode=gun=>gun===6?'TAP':gun===10?'BURST':[1,2,7].includes(gun)?'AUTO':'REPEAT';
// [full damage until, minimum reached by, retained fraction, critical multiplier].
// Close-range breakpoints use one 250 HP pool. Port Sol has long open
// streets, so taper over a longer distance than an indoor arena.
export const profiles=[[15,37,.65,1.5],[30,60,.62,1.5],[10,30,.52,1.5],[20,30,.65,1],
  [42,76,.75,2],[0,0,1,1],[0,0,1,1],[32,60,.64,1.5],[80,140,.83,1.75],[27.5,50,.7,2],[33.5,66,.66,1.5]];
export function points(gun,t,crit=false){
  const [a,b,min,m]=profiles[gun];
  const range=b?1-(1-min)*clamp((t-a)/(b-a),0,1):1;
  return gear[gun][5]*range*(crit?m:1)
}
export function makeCar([x,z,a,t,auto=0],id){return {
  id,x,z,a,t,auto,s:0,drift:0,hp:fleet[t][8],driver:0,down:0,lean:0,braking:0,crash:0,
  dmg:[0,0,0,0],buckle:null,burn:0,spin:0,skid:0,tip:0,engine:0,frontWear:0,rearWear:0
}}
// Panel order is front, rear, left, right. The server sends four integer
// percentages, plus the remaining ticks of any fire or wreck.
export function damageStage(c){
  if(c.down)return 3;
  if(c.burn)return 2;
  return c.hp<=fleet[c.t][8]*.5||c.engine>=55?1:0
}
export function motorPower(c){
  const wear=clamp((.7-c.hp/fleet[c.t][8])/.7,0,1);
  return (1-wear*(.43+.17*(c.dmg?.[0]||0)/100))*(1-.0042*(c.engine||0))
}
export function player(id,name,x,z,a){return {
  id,name,x,z,a,p:0,y:0,vx:0,vy:0,vz:0,hp:HP,car:-1,tumble:null,
  gun:1,ammo:gear[1][2],second:0,spare:gear[0][2],load:0,cd:0,spareCd:0,
  loadSpan:0,shell:0,shellSpan:0,
  grenades:FRAG_CAP,preparing:false,underhand:false,
  fired:0,trigger:0,reloadQueued:false,burst:0,ads:0,climb:0,sway:0,chain:0,rest:0,
  down:0,shield:120,kills:0,deaths:0,slide:0,duck:false,floor:true,pad:0,
  last:0,seq:0,regen:0,grace:0,queued:0,slideLock:0,tool:0,cool:0,dash:0,
  spring:false,springBank:0,landSlide:false,tersla:0,terslaKills:0,terslaRefreshed:false,slow:0,slowPct:0,weakSlow:0
}}
export const handling=[
  // Aim ticks, rise, sway, aimed spread, rise cap, recovery delay,
  // remaining kick per recovery tick, tactical reload ticks.
  [7, .009, .0014,.12,.029,4,.62,75],
  [10,.0052,.0016,.09,.048,8,.76,111],
  [7, .0039,.0025,.18,.043,6,.71,93],
  [9, .029, .0024,1,  .044,9,.72,123],
  [11,.014, .0012,.06,.028,4,.60,117],
  [13,.031, .0016,0,  .045,8,.73,139],
  [8, .017, .0006,0,  .028,5,.68,63],
  [14,.0066,.0022,.12,.062,9,.79,184],
  [16,.040, .001, .02,.047,9,.76,117],
  [9, .024, .0018,.09,.037,7,.63,132],
  [9, .0056,.0012,.08,.034,5,.62,129]
];
export function aimStep(p,k){
  const h=handling[p.gun];
  const goal=(k&K.AIM)&&!p.load&&p.car<0?1:0;
  p.ads=clamp(p.ads+(goal?1:-1.4)/h[0],0,1);
  if(p.ads>.99999)p.ads=1;
  p.rest=Math.min(120,p.rest+1);
  // Quick recovery after a pause, including on the slow repeaters. Keeping
  // recovery independent of animation time also keeps the two views aligned.
  const recovery=p.rest>h[5]||p.load;
  p.climb*=recovery?h[6]:.986;
  p.sway*=recovery?h[6]*.92:.975;
  if(p.rest>h[5]+8||p.load)p.chain=0;
  if(p.climb<.00001)p.climb=0;
  if(Math.abs(p.sway)<.00001)p.sway=0;
}
export function kick(p){
  const [,v,h,,cap]=handling[p.gun];
  p.rest=0;p.chain++;
  // One predictable pattern per profile. The view follows these exact
  // offsets. A separate cosmetic animation must never steer the server ray.
  const phase=p.chain*(.67+.045*(p.gun%5));
  const lift=1-(p.gun===7?.52:.29)*clamp((p.chain-3)/10,0,1);
  const brace=(1-.17*p.ads)*(p.duck&&!p.slide?.91:1);
  p.climb=Math.min(cap,p.climb+v*lift*brace);
  p.sway+=h*brace*(p.chain===1?.35:1)*(.76*Math.sin(phase+.4)+.24*Math.sin(phase*.42));
}
export function cone(p){
  const move=clamp(Math.hypot(p.vx,p.vz)/SPRINT,0,1),g=gear[p.gun];
  if(p.gun===3)return g[6]; // fixed pattern, even while moving or jumping
  const aim=p.ads*p.ads*(3-2*p.ads);
  const stable=1-aim*(1-handling[p.gun][3]);
  // A settled, fully aimed first round always travels through the reticle.
  // Scatter retains its pattern and has its own centred pellet.
  if(aim===1&&!p.chain&&p.floor&&!p.slide&&move<.15&&g[7]===1)return 0;
  const bloom=Math.min(1,p.chain/10)*.35;
  const instability=(move*.44+bloom)*(1-aim*.64)+(p.floor?0:.74)+(p.slide?.32:0);
  return g[6]*stable*(1+instability)*(p.duck&&!p.slide?.88:1);
}
export function cancelReload(p){
  p.load=p.loadSpan=p.shell=p.shellSpan=0;
  p.reloadQueued=false;
}
function beginReload(p,g){
  cancelReload(p);
  p.burst=p.trigger=0;
  const tactical=handling[p.gun][7];
  if(p.gun===6){
    // Empty: 102 + 57 + 42 + 42 + 42. Partial: 63 + 42 per extra round.
    p.shell=p.shellSpan=p.ammo?tactical:102;
    p.loadSpan=p.ammo?tactical+42*(g[2]-p.ammo-1):g[4]
  }else p.loadSpan=p.ammo?tactical:g[4];
  p.load=p.loadSpan
}
function advanceReload(p,g,onShell){
  if(!p.load)return;
  p.load--;
  if(p.gun===6){
    if(!--p.shell){
      p.ammo++;
      // A buffered trigger can consume this round during the same tick.
      // Observe the seat before evaluating that trigger or starting a new load.
      onShell?.(p);
      if(p.load)p.shell=p.shellSpan=p.shellSpan===102?57:42
    }
  }else if(!p.load)p.ammo=g[2];
  if(!p.load)cancelReload(p)
}
function resetHandling(p){
  cancelReload(p);
  p.preparing=p.underhand=false;
  p.burst=p.trigger=p.climb=p.sway=p.ads=p.chain=p.rest=0
}
// A swap cancels a reload without granting ammo. Each slot retains its own
// remaining cadence so repeatedly switching cannot bypass a long cooldown.
export function equip(p,gun,refill=false){
  let cd=p.cd,ammo=p.ammo;
  if(gun!==p.gun){
    const inReserve=gun===p.second;
    cd=inReserve?p.spareCd:0;
    ammo=inReserve?p.spare:gear[gun][2];
    p.second=p.gun;p.spare=p.ammo;p.spareCd=Math.max(0,p.cd);
  }
  resetHandling(p);
  p.gun=gun;p.ammo=refill?gear[gun][2]:ammo;p.cd=Math.max(cd,10)
}
function throwStep(p,k,pressed,onThrow){
  // A cancelled hold cannot restart until the player presses G again.
  if(pressed&(K.SWAP|K.USE)){
    const cancel=p.preparing;
    p.preparing=p.underhand=false;
    return cancel
  }
  if((pressed&K.GRENADE)&&p.grenades>0){
    p.preparing=true;p.trigger=p.burst=0;cancelReload(p)
  }
  if(!p.preparing)return false;
  aimStep(p,k&~K.AIM);
  if(k&K.GRENADE)p.underhand=!!(k&K.AIM);
  else{
    // The release packet may clear both buttons, so keep the last held mode.
    const underhand=p.underhand;
    p.preparing=p.underhand=false;
    if(p.grenades>0){p.grenades--;p.shield=0;onThrow?.(p,underhand)}
  }
  return true
}
// Called once per simulated tick after motion. Pass the rising edges captured
// before motion updates p.last. The optional callback observes the exact aim
// at trigger time before the new kick. Only the server resolves actual hits.
export function combatStep(p,k,pressed,resolveShot,onThrow,onShell){
  if(p.down){p.preparing=p.underhand=false;return false}
  p.cd=p.cd>0?p.cd-1:0;
  p.spareCd=Math.max(0,p.spareCd-1);
  if(p.car>=0||p.tumble){resetHandling(p);return false}
  if(k&K.CANCEL){p.preparing=p.underhand=false;p.trigger=p.burst=0;return false}
  if(pressed&K.SWAP&&p.second>=0&&!(pressed&K.USE)){
    equip(p,p.second);
    return false
  }
  if(throwStep(p,k,pressed,onThrow))return false;
  const g=gear[p.gun],tap=p.gun===6;
  advanceReload(p,g,onShell);
  if(pressed&K.FIRE){
    p.trigger=tap?9:6;
    p.reloadQueued=false
  }else if(p.trigger)p.trigger--;
  // Interrupt after crediting any shell inserted this tick. A short tap
  // just before the first shell arrives is buffered through the insertion.
  if(p.load&&p.ammo&&p.trigger)cancelReload(p);
  if(pressed&K.LOAD&&!(pressed&K.FIRE)&&p.ammo<g[2]&&!p.load)p.reloadQueued=true;
  if(!p.load&&(!p.ammo||(p.reloadQueued&&!p.burst)))beginReload(p,g);
  aimStep(p,k);
  if(p.load||p.cd>.00001||!((!tap&&(k&K.FIRE))||p.trigger||p.burst))return false;
  p.trigger=0;p.shield=0;p.ammo--;p.fired++;
  // Carry the fractional remainder from the previous shot. Rounding each
  // interval independently slows high-cadence profiles on a 60 Hz server.
  p.cd+=g[3];
  if(p.gun===10){
    p.burst=p.burst?p.burst-1:Math.min(p.ammo,2);
    // Three-shot volleys, preserving fractional time through the pause.
    if(!p.burst)p.cd+=3600/220-g[3];
  }
  resolveShot?.(p);
  kick(p);
  if(tap&&!p.ammo&&!p.down)beginReload(p,g);
  return true
}
export function look(a,p){return [Math.sin(a)*Math.cos(p),Math.sin(p),-Math.cos(a)*Math.cos(p)]}
export const height=p=>p.tumble?(p.floor?.72:1.56):p.slide?SLIDE:p.duck?CROUCH:STAND;
export const eye=p=>p.y+(p.slide?.99*PLAYER_SCALE:p.duck?1.09*PLAYER_SCALE:EYE);
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function cometSplash(distance){
  if(distance>3+1e-8)return 0;
  return Math.round(79-68*clamp((distance-.5)/2.5,0,1))
}
const inside=(s,x,z,r)=>x+r>s.l&&x-r<s.r&&z+r>s.t&&z-r<s.f;
export function clear(world,x,z,r,y=0,h=1.8){
  if(Math.abs(x)>HALF_X-r||Math.abs(z)>HALF_Z-r)return false;
  for(let s of world.near(x,z,r))if(inside(s,x,z,r)&&s.h>y+.01&&s.b<y+h)return false;
  return true
}
export function segment(o,d,box,max){
  let a=0,b=max;
  for(let i=0;i<3;i++){
    if(Math.abs(d[i])<1e-8){if(o[i]<box[i]||o[i]>box[i+3])return max;continue}
    let l=(box[i]-o[i])/d[i],r=(box[i+3]-o[i])/d[i];
    a=Math.max(a,Math.min(l,r));b=Math.min(b,Math.max(l,r));if(a>b)return max;
  }
  return a
}
export function sceneRay(world,o,d,max){
  let limit=d[1]<0?Math.min(max,-o[1]/d[1]):max;
  for(let t=0;t<limit+5;t+=10){
    for(let b of world.near(o[0]+t*d[0],o[2]+t*d[2],5.1))
      limit=segment(o,d,[b.l,b.b,b.t,b.r,b.h,b.f],limit)
  }
  return limit
}
const shellHeight=c=>Math.abs(c.tip)>10?.59:collisionHeight(c.t);
export function carSize(c){
  const m=fleet[c.t],s=Math.abs(Math.sin(c.a)),q=Math.abs(Math.cos(c.a));
  return [(q*m[5]+s*m[6])*.5,shellHeight(c),(q*m[6]+s*m[5])*.5]
}
export function canDriveHere(c){
  const [rx,,rz]=carSize(c);
  return inArena(c.x,c.z,rx,rz)
}
export function carRay(c,o,d,max){
  const m=fleet[c.t],s=Math.sin(c.a),q=Math.cos(c.a),x=o[0]-c.x,z=o[2]-c.z;
  return segment([x*q+z*s,o[1],z*q-x*s],[d[0]*q+d[2]*s,d[1],d[2]*q-d[0]*s],[-m[5]/2,0,-m[6]/2,m[5]/2,shellHeight(c),m[6]/2],max)
}
// Shared between the authority and the aiming guide. Optional rewind data
// is only supplied by the server for instant shots.
export function traceShot(w,people,cars,o,d,range,id,poses){
  let t=sceneRay(w,o,d,range),target=null,car=null,crit=false;
  for(const p of people)if(p.id!==id&&!p.down){
    const rider=p.car>=0;
    if(rider&&!isBike(cars[p.car].t))continue;
    const old=poses?.get(p.id);
    const pose=old&&old.deaths===p.deaths&&old.car===p.car?old:p;
    const hit=playerRay(pose,o,d,t,rider?cars[p.car].t:false);
    if(hit){t=hit.t;crit=hit.crit;target=p}
  }
  for(const c of cars)if(!c.down&&Math.abs(c.x-o[0])<=t+3&&Math.abs(c.z-o[2])<=t+3){
    const u=carRay(c,o,d,t);if(u<t){t=u;target=null;car=c;crit=false}
  }
  const surface=car?'vehicle':target?(target.shield?'shield':'player'):t<range?'world':'miss';
  return {t,target,car,crit,surface}
}
export function advanceComet(w,people,cars,shot){
  const {o,v,owner}=shot;
  v[1]-=COMET_GRAVITY*DT;
  const speed=Math.hypot(...v);
  if(!speed)return null;
  const distance=speed*DT,d=v.map(n=>n/speed);
  const hit=traceShot(w,people,cars,o,d,distance+1e-7,owner);
  shot.o=o.map((x,i)=>x+d[i]*Math.min(hit.t,distance));
  return hit.surface==='miss'?null:hit
}
export function predictComet(p,w,cars,people,maxTicks=150){
  const shot={o:[p.x,eye(p),p.z],v:look(p.a+p.sway,p.p+p.climb).map(n=>n*COMET_SPEED),owner:p.id};
  const points=[shot.o],runners=Array.isArray(people)?people:[...people.values()];
  for(let ticks=1;ticks<=maxTicks;ticks++){
    const hit=advanceComet(w,runners,cars,shot);
    points.push(shot.o);
    if(hit)return {points,impact:shot.o,surface:hit.surface,ticks}
  }
  return {points,impact:null,surface:'miss',ticks:points.length-1}
}
// Clip an explosion origin to the shell. A ray which already terminates on
// the shell keeps its exact contact point, including the height of roof hits.
export function carSurface(c,o){
  const m=fleet[c.t],q=Math.cos(c.a),s=Math.sin(c.a),w=m[5]/2,l=m[6]/2;
  const x=o?o[0]-c.x:s*l,z=o?o[2]-c.z:-q*l;
  const side=(x*q+z*s)/w,front=(x*s-z*q)/l;
  const zone=Math.abs(side)>Math.abs(front)?(side>0?3:2):(front<0?1:0);
  const scale=Math.max(1,Math.abs(side),Math.abs(front));
  return {zone,o:[c.x+x/scale,clamp(o?.[1]??.65,0,collisionHeight(c.t)),c.z+z/scale]}
}
export function impactPoint(c,nx,nz,arm){
  const m=fleet[c.t],q=Math.cos(c.a),s=Math.sin(c.a);
  const side=q*nx+s*nz,front=s*nx-q*nz,w=m[5]/2,l=m[6]/2;
  // The impulse arm is the signed distance along the contact tangent.
  // Project that patch onto the struck face, just inside its corners.
  let x=Math.sign(side)*w,z=Math.sign(front)*l;
  if(Math.abs(front)>=Math.abs(side))x=clamp((z*side-(arm||0))/front,-.97*w,.97*w);
  else z=clamp(((arm||0)+x*front)/side,-.97*l,.97*l);
  return [c.x+q*x+s*z,shellHeight(c)*.42,c.z+s*x-q*z]
}
// Test the four separating axes of two horizontal rectangles, using the
// crossed face for a new impact and the least overlap for a sustained one.
function overlap(q,s,w,l,dx,dz,bq,bs,bw,bl,other,mx,mz){
  let depth=Infinity,nx=0,nz=0,entry=-1;
  function axis(x,z){
    const gap=x*dx+z*dz;
    const a=w*Math.abs(x*q+z*s)+l*Math.abs(x*s-z*q);
    const b=bw*Math.abs(x*bq+z*bs)+bl*Math.abs(x*bs-z*bq);
    const d=a+b-Math.abs(gap);
    if(d<=0)return false;
    // A fast corner clip can overlap less sideways than it travels in
    // one tick. Prefer the face just crossed over the shallow side face.
    const closing=Math.sign(gap)*(x*mx+z*mz);
    const time=closing>=d?1-d/closing:-1;
    if(time>entry||(time===entry&&d<depth)){
      entry=time;depth=d;nx=gap<0?-x:x;nz=gap<0?-z:z
    }
    return true
  }
  if(!axis(q,s)||!axis(s,-q)||!axis(bq,bs)||!axis(bs,-bq))return;
  // Centre of the common tangent interval. A bumper-to-bumper hit produces
  // almost no rotation. Clipping a corner creates a lever arm on both cars.
  const ta=w*Math.abs(nz*q-nx*s)+l*Math.abs(nz*s+nx*q);
  const tb=bw*Math.abs(nz*bq-nx*bs)+bl*Math.abs(nz*bs+nx*bq);
  const offset=dx*nz-dz*nx;
  const low=Math.max(-ta,offset-tb),high=Math.min(ta,offset+tb);
  let patch=(low+high)*.5;
  if(!other){
    // A long wall covers the car's whole tangent interval. On an oblique
    // approach it actually touches the leading corner first. Blend back
    // to the shared midpoint as the bumper becomes flush with the wall.
    const right=q*nx+s*nz,front=s*nx-q*nz;
    const corner=(q*nz-s*nx)*Math.sign(right)*w+(s*nz+q*nx)*Math.sign(front)*l;
    patch+=(clamp(corner,low,high)-patch)*Math.min(.88,Math.abs(right*front)*4)
  }
  return {nx,nz,other,arm:patch,otherArm:patch-offset}
}
function obstruction(c,x,z,w,cars,q,s){
  const m=fleet[c.t],r=m[5]/2,l=m[6]/2;
  const rx=Math.abs(q)*r+Math.abs(s)*l,rz=Math.abs(s)*r+Math.abs(q)*l;
  for(const b of w.near(x,z,4)){
    if(b.b>=collisionHeight(c.t)||b.h<=.32||x+rx<=b.l||x-rx>=b.r||z+rz<=b.t||z-rz>=b.f)continue;
    const hit=overlap(q,s,r,l,(b.l+b.r)/2-x,(b.t+b.f)/2-z,1,0,(b.r-b.l)/2,(b.f-b.t)/2,null,x-c.x,z-c.z);
    if(hit){hit.street=b.street;return hit}
  }
  for(const v of cars)if(v.id!==c.id&&!v.down&&Math.abs(v.x-x)<6&&Math.abs(v.z-z)<6){
    const other=fleet[v.t];
    const hit=overlap(q,s,r,l,v.x-x,v.z-z,Math.cos(v.a),Math.sin(v.a),other[5]/2,other[6]/2,v,x-c.x,z-c.z);
    if(hit)return hit
  }
}
export function deflect(c,x,z,spin=0){
  const q=Math.cos(c.a),s=Math.sin(c.a);
  c.s+=x*s-z*q;c.drift+=x*q+z*s;
  c.spin=clamp((c.spin||0)+spin,-3.6,3.6);
  if(Math.hypot(x,z)>1.3){
    c.skid=Math.max(c.skid||0,Math.min(74,Math.ceil(14+Math.hypot(x,z)*2.3)));
    c.braking=1
  }
}
function rotateSlide(c){
  if(c.skid)c.skid--;
  if(!c.spin)return;
  const angle=c.spin*DT,q=Math.cos(angle),s=Math.sin(angle),speed=c.s;
  c.a=wrap(c.a+angle);
  c.s=speed*q+c.drift*s;c.drift=c.drift*q-speed*s;
  c.spin*=.953;
  if(Math.abs(c.spin)<.025)c.spin=0
}
export function coastCar(c,w,cars){
  const prev=c.a;
  rotateSlide(c);
  if(c.tip&&Math.abs(c.tip)<18)c.tip+=Math.sign(c.tip);
  const drag=(n,rate)=>Math.sign(n)*Math.max(0,Math.abs(n)-rate*DT);
  c.s=drag(c.s,c.auto?9.6:7.7);
  c.drift=drag(c.drift,11.8)*.989;
  c.lean*=.88;
  if(c.s||c.drift||c.spin){
    c.braking=c.auto?1:Math.min(.6,Math.hypot(c.s,c.drift)*.09);
    return advanceCar(c,w,cars,prev)
  }
  c.braking=c.lean=0
}
// Prediction can update its own car, never the other driver's velocity,
// damage or score. Return contact details to the host for the second body.
export function advanceCar(c,w,cars,prev=c.a,controlled=!!c.driver){
  const q=Math.cos(c.a),s=Math.sin(c.a);
  let vx=s*c.s+q*c.drift,vz=-q*c.s+s*c.drift;
  const bounds=controlled?carSize(c):null;
  const steps=Math.max(1,Math.ceil(Math.hypot(vx,vz)*DT/.48));
  for(let i=0;i<steps;i++){
    let x=c.x+vx*DT/steps,z=c.z+vz*DT/steps;
    if(bounds&&!inArena(x,z,bounds[0],bounds[2])){
      // Slide along the invisible perimeter. Cancel only outward velocity,
      // without a crash impulse, vehicle damage or camera shake.
      const ax=ARENA_HALF-bounds[0],az=ARENA_HALF-bounds[2];
      if(Math.abs(x)>ax&&x*vx>0)vx=0;
      if(Math.abs(z)>az&&z*vz>0)vz=0;
      x=clamp(x,-ax,ax);z=clamp(z,-az,az);
      c.s=s*vx-q*vz;c.drift=q*vx+s*vz
    }
    const contact=obstruction(c,x,z,w,cars,q,s);
    if(contact){
      const {nx,nz,other}=contact;
      let rx=vx,rz=vz;
      if(other){
        const bq=Math.cos(other.a),bs=Math.sin(other.a);
        rx-=bs*other.s+bq*other.drift;
        rz-=bs*other.drift-bq*other.s
      }
      const arm=contact.arm,bArm=contact.otherArm;
      const speed=rx*nx+rz*nz+arm*(c.spin||0)-bArm*(other?.spin||0);
      if(speed>0){
        const prop=w.furniture?.[contact.street];
        if(prop&&speed>=prop.threshold){
          const reduction=Math.min(.45,(prop.threshold*.36+1)/speed);
          deflect(c,-nx*speed*reduction,-nz*speed*reduction,-arm*.08);
          c.x=x;c.z=z;
          return {...contact,speed,breakaway:true,dx:vx,dz:vz}
        }
        c.a=prev;c.crash=speed;
        const invA=invMass[c.t],invB=other?invMass[other.t]:0;
        const ia=invInertia[c.t],ib=other?invInertia[other.t]:0;
        // Low restitution for sheet metal. A tangential scrape keeps most
        // of the incoming travel and bleeds energy through tyre friction.
        const bounce=other?.075:.032;
        const impulse=(1+bounce)*speed/(invA+invB+arm*arm*ia+bArm*bArm*ib);
        const tx=-nz,tz=nx,slide=tx*rx+tz*rz;
        const grip=clamp(slide*.12/(invA+invB),-impulse*.16,impulse*.16);
        const ix=nx*impulse+tx*grip,iz=nz*impulse+tz*grip;
        deflect(c,-ix*invA,-iz*invA,-arm*impulse*ia);
        return {...contact,speed,vx,vz,otherX:vx-rx,otherZ:vz-rz,delta:impulse*invA,
          transfer:impulse*invB,dx:ix*invB,dz:iz*invB,spin:bArm*impulse*ib}
      }
    }
    c.x=x;c.z=z
  }
}
function drive(p,c,k,w,cars,steer){
  const prev=c.a;
  rotateSlide(c);
  c.crash=0;
  const turn=steer??(!!(k&K.D)-!!(k&K.A));
  dynamics(c,!!(k&K.W)-!!(k&K.S),turn,!!(k&K.JUMP),!!(k&K.RUN),motorPower(c),DT);
  const impact=advanceCar(c,w,cars,prev,true);
  if(impact&&!impact.breakaway)c.yawRate*=.24;
  const q=Math.cos(c.a),s=Math.sin(c.a);
  p.rideYaw=c.a;p.lean=c.lean;
  if(isBike(c.t)){
    const seat=bikePose(c);
    p.ridePitch=seat.pitch;p.rideHeight=seat.height;p.rideOffset=seat.offset
  }
  p.x=c.x;p.z=c.z;p.y=0;p.vx=s*c.s+q*c.drift;p.vz=-q*c.s+s*c.drift;p.vy=0;
  return impact
}
// Change actual horizontal velocity once on each strength transition. A
// refreshed effect keeps the existing speed, and never touches gravity.
function setSlow(p,percent){
  if(p.slowPct===percent)return;
  if(p.car<0&&!p.tumble){
    const scale=(100-percent)/(100-(p.slowPct||0));
    p.vx*=scale;p.vz*=scale
  }
  p.slowPct=percent
}
export function applySlow(p,amplified){
  if(!amplified&&p.slowPct===50&&p.slow){
    // A new ordinary hit can outlast the strong effect. Only the remaining
    // part of its own three seconds applies after the strong effect ends.
    p.weakSlow=180;return
  }
  p.slow=amplified?300:180;p.weakSlow=0;
  setSlow(p,amplified?50:35)
}
function finishSlowTick(p){
  if(p.weakSlow)p.weakSlow--;
  if(p.slow&&!--p.slow){
    p.slow=p.weakSlow||0;p.weakSlow=0;
    setSlow(p,p.slow?35:0)
  }
}
function springboard(p,speed,pace){
  // Preserve the direction the player is actually moving, including a
  // sideways slide. Speed beyond a sprint earns a small, capped range bonus
  // so a midair refresh cannot stack unbounded horizontal speed.
  const entering=speed/pace*(p.slide===39?1.4:1);
  const launch=3.6*Math.min(entering,SPRINT)+clamp((entering-SPRINT)*1.08,0,2.9);
  const factor=speed>.0001?launch*pace/speed:0;
  p.vx*=factor;p.vz*=factor;p.vy=18.6;
  p.spring=true;p.floor=false;
  // A stored launch is spent first. Only the regular charge recharges
  // over time. The host and predicting client spend them in the same order.
  if(p.springBank)p.springBank=0;
  else p.cool=SPRING_COOLDOWN;
  p.slide=p.queued=p.grace=0;p.landSlide=false
}
export function motion(p,input,w,cars,onSpring,onTersla,onInjury){
  const {k,a,p:tilt}=input,pressed=k&~p.last;
  // A host timeout stops actions without inventing a key release. Otherwise
  // resuming the same held input could start another slide or tap action.
  if(!input.stale)p.last=k;
  // A preview interrupted by the timeout can resume on a fresh held packet.
  // Releasing during the gap still cancels, and a manual cancel stays final.
  else if(p.preparing)p.last&=~K.GRENADE;
  p.a=a;p.p=tilt;
  if(p.down)return;
  if(p.tersla&&!--p.tersla){p.terslaKills=0;p.terslaRefreshed=false}
  if(p.tumble){
    if(p.cool)p.cool--;
    finishSlowTick(p);
    tumbleStep(p,w,cars,carSize,DT,onInjury);
    return
  }
  if(p.car>=0){
    if((p.tool===3||p.tool===4)&&p.cool)p.cool--;
    finishSlowTick(p);
    return drive(p,cars[p.car],k,w,cars,input.steer)
  }
  const pace=1-(p.slowPct||0)/100;
  const dx=!!(k&8)-!!(k&4),dz=!!(k&1)-!!(k&2),speed=Math.hypot(p.vx,p.vz);
  if(p.slideLock)p.slideLock--;
  if(p.floor)p.grace=6;else if(p.grace)p.grace--;
  if(pressed&K.JUMP)p.queued=8;else if(p.queued)p.queued--;
  // Springboard lets a player hold slide through the end of a running jump.
  // Landing uses the existing slide impulse and cooldown.
  if(p.tool===3&&!p.floor&&(pressed&K.DUCK))p.landSlide=true;
  if(p.floor){
    if(((pressed&K.DUCK)||(p.landSlide&&(k&K.DUCK)))&&speed>5.5*pace&&!p.slideLock){
      p.slide=40;p.slideLock=57
    }
    p.landSlide=false
  }
  if(p.slide)p.slide--;
  p.duck=!!(k&K.DUCK)||p.slide>0;
  const fast=k&K.RUN&&dz>0&&!(k&K.FIRE),cap=pace*(p.duck?2.55:k&K.AIM?3.45:fast?SPRINT:dz<0?3.7:dz===0?4.2:5.1);
  const n=cap/Math.max(1,Math.hypot(dx,dz)),s=Math.sin(a),c=Math.cos(a);
  const tx=(dz*s+dx*c)*n,tz=(dx*s-dz*c)*n;
  if(p.cool)p.cool--;
  const activate=(pressed&K.SPECIAL)&&!p.cool;
  if(activate&&p.tool===4){
    p.tersla=TERSLA_ACTIVE;p.cool=TERSLA_COOLDOWN;
    p.terslaKills=0;p.terslaRefreshed=false;
    onTersla?.(p)
  }
  if(activate&&p.tool<2){
    if(!p.tool){const v=21*pace/(Math.hypot(tx,tz)||1);p.dash=11;p.vx=dx||dz?tx*v:21*pace*s;p.vz=dx||dz?tz*v:-21*pace*c;p.cool=300}
    else{p.vy=17.5;p.floor=false;p.grace=0;p.cool=480}
    p.slide=0;
  }
  if(activate&&p.tool===3){
    springboard(p,speed,pace);
    onSpring?.(p)
  }
  else if(p.spring){
    // Bank the existing velocity with lateral input. Repeated A/D taps can
    // change the line of flight, but they never build extra launch speed.
    const coast=speed*.998;
    if(dx||dz){
      const want=Math.atan2(tx,-tz),angle=Math.atan2(p.vx,-p.vz);
      const diff=wrap(want-angle),rate=(dx?2.64:1.52)*DT;
      const next=angle+clamp(diff,-rate,rate);
      if(speed<SPRINT*pace||Math.abs(diff)>Math.PI-.09){
        // Light acceleration from rest. Reversing opposes current momentum
        // instead of choosing an arbitrary left or right semicircle.
        const strength=speed<SPRINT*pace?.036:.079;
        const thrust=SPRINT*pace*strength/Math.max(.001,Math.hypot(tx,tz));
        p.vx=p.vx*(1-strength)+tx*thrust;
        p.vz=p.vz*(1-strength)+tz*thrust
      }else{
        p.vx=Math.sin(next)*coast;p.vz=-Math.cos(next)*coast
      }
    }else{
      p.vx*=.998;p.vz*=.998
    }
  }
  else if(p.dash){if(!--p.dash){p.vx*=.43;p.vz*=.43}}
  else if(p.slide){p.vx=p.vx*.986+tx*.017;p.vz=p.vz*.986+tz*.017;if(p.slide===39){p.vx*=1.4;p.vz*=1.4}}
  else{
    const f=p.floor?.26:dx||dz?.032:.002;
    p.vx+=(tx-p.vx)*f;p.vz+=(tz-p.vz)*f;
    if(!p.floor&&speed>cap&&tx*p.vx+tz*p.vz>0){
      const keep=speed*.996/Math.max(.001,Math.hypot(p.vx,p.vz));
      p.vx*=keep;p.vz*=keep
    }
  }
  if(p.grace&&p.queued){p.vy=8.3;p.floor=false;p.slide=0;p.queued=p.grace=0;p.duck=false}
  if(p.pad)p.pad--;
  if(!p.pad&&p.floor)for(let [x,z,y] of w.pads)if(Math.abs(p.x-x)<1.8&&Math.abs(p.z-z)<1.8&&Math.abs(p.y-y)<.55){p.vy=21;p.pad=70;p.floor=false;break}
  let carBlocks=[];
  for(let car of cars)if(!car.down&&Math.abs(car.x-p.x)<5&&Math.abs(car.z-p.z)<5){
    let [r,h,t]=carSize(car);carBlocks.push({l:car.x-r,r:car.x+r,t:car.z-t,f:car.z+t,h,b:0})
  }
  const local=[...w.near(p.x,p.z,1),...carBlocks];
  for(let axis of ['x','z']){
    let v='v'+axis;
    p[axis]+=p[v]*DT;
    for(let b of local){
      if(!inside(b,p.x,p.z,R)||p.y>=b.h-.001||p.y+height(p)<=b.b)continue;
      if((b.h-p.y<.46||((k&32)&&b.h-p.y<1.54&&p.vy>0))&&clear(w,p.x,p.z,R,b.h,STAND)){
        p.y=b.h;p.vy=0;continue
      }
      let lo=axis==='x'?b.l:b.t,hi=axis==='x'?b.r:b.f;
      p[axis]=p[axis]<(lo+hi)/2?lo-R:hi+R;p[v]=0;p.slide=0;
    }
    const limit=ARENA_HALF-R;
    if(Math.abs(p[axis])>limit){
      p[axis]=clamp(p[axis],-limit,limit);
      if(p[axis]*p[v]>0)p[v]=0
    }
  }
  const old=p.y;p.vy-=23*DT;p.y+=p.vy*DT;p.floor=false;
  let floor=0;
  for(let b of local)if(inside(b,p.x,p.z,R)){
    if(old>=b.h-.005)floor=Math.max(floor,b.h);
    if(old+height(p)<=b.b&&p.y+height(p)>b.b){p.y=b.b-height(p);p.vy=0}
  }
  if(p.y<=floor){
    p.y=floor;p.vy=0;p.floor=true;
    if(p.spring){
      const settle=SPRINT*pace/Math.max(SPRINT*pace,Math.hypot(p.vx,p.vz));
      p.vx*=settle;p.vz*=settle;p.spring=false
    }
  }
  advancePose(p,DT);
  finishSlowTick(p)
}
export function interactable(p,w,cars,unavailable){
  if(p.tumble)return;
  if(p.car>=0)return ['exit',p.car];
  let best=5.3,found=null;
  for(let c of cars)if(!c.down&&!c.driver){
    let d=dist(c,p);if(d<best&&d<(c.auto?5.3:3.7)&&p.y<2.7&&canDriveHere(c)){best=d;found=['drive',c.id]}
  }
  for(let i=0;i<w.items.length;i++){
    if(unavailable[i])continue;
    let [x,z,y]=w.items[i],d=Math.hypot(p.x-x,p.z-z,p.y-y);
    if(d<Math.min(best,2.75)&&inArena(x,z)){best=d;found=['grab',i]}
  }
  return found
}
