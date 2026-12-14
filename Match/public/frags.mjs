// Match-owned timed orbs. The preview runs the same 60 Hz collision step
// locally up to first contact. Only the match awards damage and credit.
import {DT,look,height,sceneRay,carSurface,playerRay,playerProximity} from './sim.mjs';
import {fleet,clamp,isBike} from './city.mjs';
// Game-world tuning. The damage bands are published, the arcs and timing
// are our own estimates. One tick is 1/60 of a second.
export const frag={speed:28,short:5.6,pitchBias:.055,shortBias:-.125,gravity:18,life:150,radius:.095,inner:2.75,outer:5.5,damage:165};
export const fragDamage=d=>Math.round(frag.damage*clamp((frag.outer-d)/(frag.outer-frag.inner),0,1));
const R=frag.radius;
function start(p,underhand){
  const speed=underhand?frag.short:frag.speed;
  const pitch=p.p+(underhand?frag.shortBias:frag.pitchBias)*Math.cos(p.p);
  const v=look(p.a,pitch).map(x=>x*speed);
  // Keep the hand release below the raised camera and preserve both arcs.
  return {owner:p.id,o:[p.x,p.y+(p.duck?.94:1.59),p.z],v,life:frag.life}
}

// Swept sphere against an expanded box in the object's frame. Carry the
// entering face normal back to world space, including for turned vehicles.
function sweep(f,w,cars,people,dt){
  const [x,y,z]=f.o;
  const [dx,dy,dz]=f.v.map(n=>n*dt);
  let t=1,normal=null,surface='miss';
  function box(px,pz,rx,rz,bottom,top,kind,angle=0){
    const c=Math.cos(angle),s=Math.sin(angle),a=x-px,b=z-pz;
    const local=[a*c+b*s,y,b*c-a*s],delta=[dx*c+dz*s,dy,dz*c-dx*s];
    const low=[-rx-R,bottom-R,-rz-R],high=[rx+R,top+R,rz+R];
    let enter=-Infinity,leave=t,axis=-1;
    for(let i=0;i<3;i++){
      const u=local[i],v=delta[i];
      if(Math.abs(v)<1e-8){if(u<low[i]||u>high[i])return;continue}
      const near=((v>0?low:high)[i]-u)/v,far=((v>0?high:low)[i]-u)/v;
      if(near>enter){axis=i;enter=near}
      leave=Math.min(leave,far);
      if(leave<enter)return
    }
    if(axis<0||enter<0||enter>t)return;
    const sign=-Math.sign(delta[axis]);
    normal=axis===1?[0,sign,0]:axis===0?[c*sign,0,s*sign]:[-s*sign,0,c*sign];
    t=enter;surface=kind
  }
  if(dy<0&&y+dy<=R){
    t=clamp((R-y)/dy,0,1);normal=[0,1,0];surface='world'
  }
  for(const b of w.near(x,z,1.1)){
    if(y+Math.abs(dy)+R<b.b||y-Math.abs(dy)-R>b.h)continue;
    box((b.l+b.r)/2,(b.t+b.f)/2,(b.r-b.l)/2,(b.f-b.t)/2,b.b,b.h,'world')
  }
  for(const c of cars){
    if(c.down||Math.abs(c.x-x)>4||Math.abs(c.z-z)>4)continue;
    const g=fleet[c.t];box(c.x,c.z,g[5]/2,g[6]/2,0,g[7],'vehicle',c.a)
  }
  for(const p of people){
    if(p.down||p.id===f.owner||Math.abs(p.x-x)>1.8||Math.abs(p.z-z)>1.8)continue;
    const bike=p.car>=0?cars[p.car].t:false;
    if(bike!==false&&!isBike(bike))continue;
    const length=Math.hypot(dx,dy,dz);
    if(length<1e-9)continue;
    const dir=[dx/length,dy/length,dz/length];
    const hit=playerRay(p,f.o,dir,t*length,bike,R);
    if(!hit)continue;
    const centre=f.o.map((value,i)=>value+dir[i]*hit.t);
    const {point}=playerProximity(p,centre,bike);
    const n=centre.map((value,i)=>value-point[i]),size=Math.hypot(...n);
    if(size<1e-8||n[0]*dx+n[1]*dy+n[2]*dz>=0)continue;
    normal=n.map(v=>v/size);t=hit.t/length;surface='player'
  }
  f.o=[x+dx*t,y+dy*t,z+dz*t];
  return {t,normal,surface}
}
// Spend the remainder of the tick after a bank. A low hop transitions
// to rolling friction, without a new sound or a big speed loss each tick.
function collide(f,w,cars,people){
  f.life--;
  if(f.asleep)return null;
  f.v[1]-=frag.gravity*DT;
  let left=DT,first=null;
  for(let pass=0;pass<4&&left>1e-6;pass++){
    const {t,normal,surface}=sweep(f,w,cars,people,left);
    if(!normal)break;
    left*=1-t;
    const dot=f.v.reduce((n,v,i)=>n+v*normal[i],0);
    const floor=normal[1]>.8,roll=floor&&-dot<2.1;
    const restitution=roll?0:surface==='player'?.24:surface==='vehicle'?.38:floor?.42:.56;
    const tangent=roll?Math.max(0,1-6.8*DT/Math.max(.01,Math.hypot(f.v[0],f.v[2]))):
      surface==='player'?.48:surface==='vehicle'?.68:floor?.59:.82;
    if(!first&&!roll)first={surface,point:[...f.o]};
    for(let i=0;i<3;i++){
      f.o[i]+=.001*normal[i];
      f.v[i]=(f.v[i]-normal[i]*dot)*tangent-normal[i]*dot*restitution
    }
    if(roll&&!tangent&&f.o[1]<R+.002){f.asleep=true;break}
  }
  return first
}

export function predictFrag(p,w,cars,people){
  const f=start(p,p.underhand),points=[f.o];
  let hit;
  do{
    hit=collide(f,w,cars,people);points.push(hit?.point??f.o)
  }while(f.life>0&&!hit);
  // The marker belongs exactly on the surface. Keep the end-of-tick
  // position too for reconciliation with authoritative snapshots.
  return {points,surface:hit?.surface??'miss',contact:points.at(-1),impact:f.o,ticks:points.length-1}
}
export function throwFrag(match,p,underhand){
  const f={id:++match.shotId,...start(p,underhand)};
  match.frags.push(f);
  match.events.push({type:'throw',id:p.id,underhand,seq:p.seq,projectile:f.id,o:[...f.o],v:[...f.v]})
}
function burst(m,f){
  const {o,owner,id}=f;
  m.events.push({type:'boom',o,r:frag.outer,owner,gun:-2,projectile:id,vehicle:-1});
  const dose=(x,y,z)=>{
    const d=[x-o[0],y-o[1],z-o[2]],r=Math.hypot(...d);
    if(r>=frag.outer||(r>.1&&sceneRay(m.w,o,d.map(a=>a/r),r)<r-.05))return 0;
    return fragDamage(r)
  };
  for(const p of m.people.values()){
    if(p.down||(p.car>=0&&!isBike(m.cars[p.car].t)))continue;
    const n=dose(p.x,p.car<0?clamp(o[1],p.y,p.y+height(p)):1.4,p.z);
    if(n)m.damage(p,n,owner,-2)
  }
  for(const c of m.cars){
    if(c.down||Math.abs(c.x-o[0])>9||Math.abs(c.z-o[2])>9)continue;
    const n=dose(...carSurface(c,o).o);
    if(n)m.vehicleHit(c,n,owner,-2,o)
  }
  m.shock(o,frag.outer)
}
export function advanceFrags(m){
  if(!m.frags.length)return;
  const people=[...m.people.values()];
  m.frags=m.frags.filter(f=>{
    const hit=collide(f,m.w,m.cars,people);
    if(!f.life){burst(m,f);return false}
    if(hit&&Math.hypot(...f.v)>1.8){
      m.events.push({type:'bounce',projectile:f.id,o:hit.point,surface:hit.surface})
    }
    return true
  })
}

