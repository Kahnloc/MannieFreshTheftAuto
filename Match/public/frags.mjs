// Match-owned timed orbs. The preview runs the same 60 Hz collision step
// locally up to first contact. Only the match awards damage and credit.
import {DT,look,eye,height,sceneRay,carSurface} from './sim.mjs';
import {fleet,clamp,isBike} from './city.mjs';
export const frag={speed:25,short:11,gravity:18,life:150,radius:.095,inner:2.75,outer:5.5,damage:165};
const R=frag.radius;
function start(p,underhand){
  const speed=underhand?frag.short:frag.speed;
  return {owner:p.id,o:[p.x,eye(p),p.z],v:look(p.a,p.p).map(x=>x*speed),life:frag.life}
}

// Swept sphere against an expanded box in the object's frame. Carry the
// entering face normal back to world space, including for turned vehicles.
function collide(f,w,cars,people){
  const [x,y,z]=f.o;
  f.v[1]-=frag.gravity*DT;
  const [dx,dy,dz]=f.v.map(n=>n*DT);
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
    if(p.down||p.car>=0||p.id===f.owner||Math.abs(p.x-x)>1.2||Math.abs(p.z-z)>1.2)continue;
    box(p.x,p.z,.32,.32,p.y,p.y+height(p),'player')
  }
  f.o=[x+dx*t,y+dy*t,z+dz*t];f.life--;
  if(normal){
    const dot=f.v.reduce((n,v,i)=>n+v*normal[i],0);
    for(let i=0;i<3;i++){
      f.o[i]+=.001*normal[i];
      f.v[i]=(f.v[i]-normal[i]*dot)*.73-normal[i]*dot*.47
    }
    if(normal[1]>.8&&Math.abs(f.v[1])<.38){
      f.v[1]=0;
      if(Math.hypot(f.v[0],f.v[2])<.12)f.v=[0,0,0]
    }
  }
  return surface
}

export function predictFrag(p,w,cars,people){
  const f=start(p,p.underhand),points=[f.o];
  let surface;
  do{
    surface=collide(f,w,cars,people);points.push(f.o)
  }while(f.life>0&&surface==='miss');
  return {points,surface,impact:f.o,ticks:points.length-1}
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
    return Math.round(frag.damage*clamp((frag.outer-r)/(frag.outer-frag.inner),0,1))
  };
  for(const p of m.people.values()){
    if(p.down||(p.car>=0&&!isBike(m.cars[p.car].t)))continue;
    const n=dose(p.x,p.car<0?p.y+height(p)*.48:1.4,p.z);
    if(n)m.damage(p,n,owner,-2)
  }
  for(const c of m.cars){
    if(c.down||Math.abs(c.x-o[0])>9||Math.abs(c.z-o[2])>9)continue;
    const n=dose(...carSurface(c,o).o);
    if(n)m.vehicleHit(c,n,owner,-2,o)
  }
}
export function advanceFrags(m){
  if(!m.frags.length)return;
  m.frags=m.frags.filter(f=>{
    const surface=collide(f,m.w,m.cars,m.people.values());
    if(!f.life){burst(m,f);return false}
    if(surface!=='miss'&&Math.hypot(...f.v)>1.8){
      m.events.push({type:'bounce',projectile:f.id,o:f.o,surface})
    }
    return true
  })
}

