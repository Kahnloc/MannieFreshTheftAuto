// Sol Plaza crash response. Velocities in m/s, positions in metres.
// The host decides who leaves a seat and applies injuries. The flight,
// drag and recovery use the same fixed step during local prediction.
import {ARENA_HALF,clamp,fleet,isBike} from './city.mjs';
import {resetDrive} from './vehicle-dynamics.mjs';

export const MIN_IMPACT_SPEED=10,PILEUP_TICKS=45;
const MAX_IMPACT_FRACTION=.15,BIKE_DISMOUNT=15.5;
const masses=[1490,2240,1690,1550,2520,2760,1130,265,240,1350,1440,205,267];
export const invMass=masses.map(m=>1/m);
export const invInertia=fleet.map((g,i)=>12*invMass[i]/(g[5]**2+g[6]**2));

// Work per unit mass is proportional to closing speed times the normal
// impulse per kg. A corner can spend most of that impulse spinning the car.
// Scale structural loss separately from how far the shell buckles.
export function crashLoad(c,zone,closing,delta){
  const bike=isBike(c.t),side=zone>1;
  const strength=Math.sqrt(closing*delta);
  const excess=Math.max(0,strength-MIN_IMPACT_SPEED);
  const peak=Math.min(Math.floor(fleet[c.t][8]*MAX_IMPACT_FRACTION),
    Math.max(1,Math.round(.04*excess**2*(side?1.21:zone===1?.92:1))));
  const crush=clamp(Math.round(Math.max(0,strength-9)**1.18*(bike?.83:side?1.11:.96)),1,86);
  const engineEnd=c.t===3||c.t===10?1:0;
  const drivetrain=bike?.51:zone===engineEnd?.88:side?.32:.14;
  const engine=Math.round(Math.max(0,crush-13)*drivetrain);
  const axle=Math.round(Math.max(0,crush-10)*(side?.94:bike?.87:.52));
  return {peak,crush,engine,axle}
}
export function applyCrush(c,zone,load,fraction,point){
  const add=(v,inc)=>Math.min(100,v+Math.round(inc*fraction));
  const x=point[0]-c.x,z=point[2]-c.z,q=Math.cos(c.a),s=Math.sin(c.a);
  const offset=zone<2?-(x*q+z*s)*2/fleet[c.t][5]:(x*s-z*q)*2/fleet[c.t][6];
  const weight=load.crush*fraction;
  c.buckle??=[0,0,0,0];
  c.buckle[zone]=Math.round((c.buckle[zone]*c.dmg[zone]+100*offset*weight)/(c.dmg[zone]+weight));
  c.dmg[zone]=add(c.dmg[zone],load.crush);
  c.engine=add(c.engine,load.engine);
  // A broadside can bend both axles. End impacts affect only that end.
  if(zone!==1)c.frontWear=add(c.frontWear,load.axle*(zone>1?.58+.43*offset:1));
  if(zone!==0)c.rearWear=add(c.rearWear,load.axle*(zone>1?.58-.43*offset:1))
}

// Use the incoming velocity, before the chassis bounced or spun. A rear
// or side strike can also throw a stationary rider away from the striker.
export function occupantLoad(c,nx,nz,delta,vx,vz){
  const bike=isBike(c.t),forward=Math.sin(c.a)*nx-Math.cos(c.a)*nz;
  const into=vx*nx+vz*nz;
  const eject=bike?delta>=BIKE_DISMOUNT:delta>=35&&into>=38&&forward>.82;
  if(!eject){
    const injury=bike?0:Math.round(.50*Math.max(0,delta-13)**1.56*(Math.abs(forward)<.5?1.23:1));
    return {injury:Math.min(injury,187)}
  }
  const shove=Math.min(26,Math.max(0,delta-Math.max(0,into))*.64);
  const retain=bike?.84:.67;
  let x=retain*vx-nx*shove,z=retain*vz-nz*shove;
  const speed=Math.hypot(x,z);
  const limit=40/Math.max(40,speed);
  return {vx:x*limit,vz:z*limit,vy:clamp(4.65+.11*delta,5.5,10.6),delta}
}

const tipSide=c=>Math.sign(c.spin||c.lean)||(c.id%2?-1:1);
export function tipBike(c,delta,sign=tipSide(c)){
  if(!isBike(c.t)||c.auto||c.driver||c.down||c.tip||delta<BIKE_DISMOUNT)return;
  c.tip=sign;
  c.spin=clamp(c.spin+sign*1.9,-3.6,3.6);
  c.skid=Math.max(38,c.skid)
}
export function eject(p,c,kick,owner){
  const bike=isBike(c.t),{vx,vy,vz,delta}=kick;
  const sign=tipSide(c);
  const y=(bike?.48:.78)+Math.max(0,c.lift||0)*.6;
  Object.assign(p,{car:-1,x:c.x,y,z:c.z,vx,vy,vz,floor:false,duck:false,
    slide:0,dash:0,queued:0,grace:0,stance:0,air:0,landing:0,ads:0,
    spring:false,landSlide:false,preparing:false,underhand:false,
    tumble:{car:c.id,owner,phase:'air',age:0,stage:0,angle:Math.atan2(vx,-vz),
      sign,delta,rotation:.31,rate:4.4*19/(vy+Math.sqrt(vy*vy+38*y)),
      scrape:0,wall:0,loss:0}});
  c.driver=0;c.auto=0;resetDrive(c);
  tipBike(c,delta,sign)
}
const radius=.38,limit=ARENA_HALF-radius;
const inside=(p,b)=>p.x+radius>b.l&&p.x-radius<b.r&&p.z+radius>b.t&&p.z-radius<b.f;
export const RISE_TICKS=32;
export function recovery(t){
  if(t?.phase!=='rise')return 0;
  const x=clamp((t.stage/RISE_TICKS-.2)/.8,0,1);
  return x*x*(3-2*x)
}
export function facing(p){
  if(!p.tumble)return p.a;
  const {angle}=p.tumble,d=p.a-angle;
  return angle+Math.atan2(Math.sin(d),Math.cos(d))*recovery(p.tumble)
}

export function tumbleStep(p,w,cars,size,dt,hurt){
  // Replace the packet object so interpolation and rewind never observe a
  // later phase through a shared reference.
  const t=p.tumble={...p.tumble};
  t.age++;t.stage++;
  if(t.wall)t.wall--;
  const blocks=[...w.near(p.x,p.z,2)];
  for(const c of cars){
    if(c.down||Math.abs(c.x-p.x)>5||Math.abs(c.z-p.z)>5)continue;
    const [x,h,z]=size(c);
    blocks.push({l:c.x-x,r:c.x+x,t:c.z-z,f:c.z+z,b:0,h,car:true})
  }
  // All damage is emitted as contact events, never as a launch penalty.
  function hit(n,kind){
    n=Math.round(n);
    if(n<=0||p.down)return;
    t.loss+=n;
    hurt?.(p,n,t.owner,kind)
  }
  const speed=Math.hypot(p.vx,p.vz);
  const steps=Math.max(1,Math.ceil(speed*dt/.24));
  let distance=0,slam=0;
  for(let i=0;i<steps;i++){
    const x=p.x,z=p.z;
    for(const axis of ['x','z']){
      const key='v'+axis,old=p[axis];
      if(!p[key])continue;
      p[axis]+=p[key]*dt/steps;
      if(Math.abs(p[axis])>limit){
        p[axis]=clamp(p[axis],-limit,limit);p[key]=0
      }
      for(const b of blocks){
        if(!inside(p,b)||p.y>=b.h-.005||p.y+(p.floor?.64:1.42)<=b.b)continue;
        // Clear the bonnet on the way up. Tall vans and masonry still stop
        // the body. Descending onto a roof is handled by the floor sweep.
        if(b.car&&p.vy>0&&p.y+1.18>=b.h)continue;
        const lo=(axis==='x'?b.l:b.t)-radius,hi=(axis==='x'?b.r:b.f)+radius;
        if(old>lo+.001&&old<hi-.001)continue;
        p[axis]=old<=lo+.001?lo:hi;
        slam=Math.max(slam,Math.abs(p[key]));
        p[key]*=-.23;
      }
    }
    distance+=Math.hypot(p.x-x,p.z-z)
  }
  if(slam>6&&!t.wall){
    t.wall=15;
    hit(.113*(slam-4)**2,'collision');
  }
  const old=p.y;
  p.vy-=19*dt;p.y+=p.vy*dt;
  let floor=0;
  for(const b of blocks)if(inside(p,b)){
    if(old>=b.h-.005)floor=Math.max(floor,b.h);
    if(old+1.42<=b.b&&p.y+1.42>b.b){p.y=b.b-1.42;p.vy=0}
  }
  p.floor=p.y<=floor;
  // Finish the roll onto the contacted surface, even on a roof. The
  // pelvis and camera settle on the tick that registers landing damage.
  t.clearance=p.vy<0?clamp((p.y-floor)/.98,0,1):1;
  if(!p.floor){
    if(t.phase!=='air'){t.phase='air';t.stage=0;t.rate=0}
    t.rotation=Math.min(4.71,t.rotation+t.rate*dt);
    p.vx*=.998;p.vz*=.998;
    return
  }
  p.y=floor;
  const fall=-p.vy;
  p.vy=0;
  if(t.phase==='air'){
    t.phase='slide';t.stage=0;
    if(fall>3)hit(.75*(fall-2)**2+.032*(p.vx**2+p.vz**2),'landing');
    p.vx*=.68;p.vz*=.68;
    return
  }
  t.rotation+=(4.712-t.rotation)*.34;
  if(t.phase==='slide'){
    const v=Math.hypot(p.vx,p.vz),drag=(11.2+.035*v*v)*dt;
    const m=Math.max(0,1-drag/Math.max(.001,v));
    p.vx*=m;p.vz*=m;
    t.scrape+=distance*(1.72+speed*.075);
    if(t.stage%8===0||!m){
      const amount=Math.floor(t.scrape);t.scrape-=amount;
      hit(amount,'slide');
      if(p.down)return
    }
    if(!m&&t.stage>=11&&!p.down){t.stage=0;t.phase='rise'}
  }else if(t.stage>=RISE_TICKS){
    p.tumble=null;p.air=p.landing=0
  }
}
