// Original Sol Plaza handling, in metres, radians and seconds. Every state
// needed for replay lives on the vehicle. No render clocks or local inputs.
import {BLOCK,clamp,fleet,isBike} from './city.mjs';

const rad=Math.PI/180;
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
const approach=(x,to,step)=>x+clamp(to-x,-step,step);
const mix=(a,b,q)=>a+(b-a)*q;
const ratios={
  4:[.32,.55,.79,1],5:[.291,.476,.67,.854,1],
  6:[.252,.406,.556,.715,.867,1],7:[.228,.372,.508,.644,.78,.9,1]
};
// Wheelbase, front static load, front drive fraction, lock, steering speed,
// gears, shift time, launch acceleration, brake deceleration, front brake
// fraction, peak cornering acceleration, sliding fraction, peak slip angle,
// spring frequency, body roll (bike bank) in degrees and loose-surface grip.
function setup(base,front,drive,lock,rack,gears,shift,launch,stop,bias,grip,slide,peak,spring,roll,dirt){
  return Object.freeze({base,front,drive,lock:lock*rad,rack,ratios:ratios[gears],shift,launch,stop,bias,grip,slide,peak:peak*rad,spring,roll:roll*rad,dirt})
}
export const chassis=[
  setup(2.69,.51,.00,38,4.8,6,.135, 8.4,11.9,.62,17.9,.79,10.6,13,3.6,.68), // Strada
  setup(2.92,.55,.47,36,3.5,5,.205, 6.6, 9.7,.65,14.4,.83,12.2, 9,6.9,.91), // Mesa
  setup(2.79,.55,.00,36,4.1,5,.194, 5.9,10.2,.64,14.6,.76,11.8,10,5.4,.66), // Cab
  setup(2.60,.45,.32,39,5.4,7,.087,10.7,13.6,.61,20.2,.83, 9.3,16,2.5,.57), // Vector
  setup(3.14,.57,.39,35,3.1,5,.217, 5.9, 9.2,.66,13.5,.78,12.9, 8,7.2,.95), // Outrider
  setup(3.32,.60,1.0,34,3.0,4,.246, 5.1, 8.8,.67,12.5,.79,13.4, 8,7.6,.73), // Relay
  setup(2.46,.60,1.0,40,5.2,6,.152, 7.5,11.4,.65,16.8,.81,10.1,13,4.3,.71), // Zip
  setup(1.43,.50,.00,32,5.6,6,.104,10.4,12.3,.71,18.7,.81,10.6,15,39,.67), // Velo
  setup(1.63,.45,.00,35,4.3,5,.173, 8.0,10.2,.68,15.0,.76,12.1,10,31,.80), // Drifter
  setup(2.67,.53,.00,39,4.6,5,.165, 7.8,12.1,.62,17.8,.74,11.6,12,4.2,.69), // Evo II
  setup(2.45,.43,.00,37,5.2,5,.134, 9.1,12.9,.59,19.1,.75, 9.9,15,3.0,.60), // 348
  setup(1.49,.48,.00,39,6.4,5,.115,10.2,11.7,.70,17.6,.80,11.1,13,38,.93), // SXV
  setup(1.41,.51,.00,30,5.8,6,.096,11.5,13.3,.73,20.1,.84, 9.8,16,44,.61)  // 748
];

const fields=['gear','rpm','shifting','pedal','reverseWait','rack','steer','yawRate','load','eBrake','slip','wheelspin','pitch','pitchRate','rollRate','heave','heaveRate','lift','liftRate','surface'];
export function resetDrive(c){
  for(const f of fields)delete c[f];
  c.braking=c.lean=0
}
// The origin sits halfway between the wheels. Pitch around the rear
// contact patch during a wheelie, keeping the rider and the bike together.
export function bikePose(c){
  const lift=c.lift||0,arm=chassis[c.t].base*.5;
  return {pitch:(c.pitch||0)-lift,height:(c.heave||0)+arm*Math.sin(lift),
    offset:arm*(Math.cos(lift)-1)}
}

// Sample road, pavement and plaza bands at the two individual axles.
// Avoid a step in traction or a collision impulse at a material seam.
export function road(x,z){
  const a=Math.abs(x-Math.round(x/BLOCK)*BLOCK),b=Math.abs(z-Math.round(z/BLOCK)*BLOCK);
  const kerb=smooth((Math.min(a,b)-10.27)/.52);
  const park=x>20.5&&x<104.5&&z< -20.5&&z> -104.5;
  return {height:.055*kerb,grip:1-.104*kerb,loose:park&&Math.max(Math.abs(x-62.5),Math.abs(z+62.5))>10}
}
function gearbox(c,m,u,throttle,hardBrake,dt){
  const top=fleet[c.t][2],r=m.ratios;
  const initial=c.gear==null;
  let g=initial?0:Math.max(0,c.gear-1);
  if(initial)while(g<r.length-1&&u>top*r[g]*.93)g++;
  let left=Math.max(0,(c.shifting||0)-dt);
  if(!left){
    if(g<r.length-1&&u>=top*r[g]*(throttle>.72?.96:.86)){g++;left=m.shift}
    else if(g&&u<top*r[g-1]*(hardBrake?.79:.71)){g--;left=m.shift*.7}
  }
  if(u<2){g=0;left=0}
  c.shifting=left;
  c.gear=c.s<-.15?-1:g+1;
  const rev=c.gear<0?u/14:u/(top*r[g]);
  const rpm=clamp(.135+.865*rev+Math.max((c.wheelspin||0)*.42,throttle*.23*(1-smooth(u/7))),.135,1);
  c.rpm=mix(c.rpm??rpm,rpm,1-Math.exp(-dt*19));
  const torque=(1-.39*smooth((rev-.78)/.26))*(1-.59*g/(r.length-1));
  const clutch=left?1-.84*Math.sin(Math.PI*clamp(left/m.shift,0,1)):1;
  return torque*clutch
}
function corner(slip,peak,drop,capacity){
  const t=Math.abs(slip)/peak;
  const factor=t<1?Math.sin(1.571*t):mix(1,drop,smooth((t-1)/1.07));
  return capacity*Math.sign(slip)*factor
}
// Damped pitch, heave and roll. Rebound is slightly slower than compression.
function suspend(c,key,to,freq,dt){
  const v=key+'Rate',k=key==='lean'?'rollRate':v;
  const x=c[key]||0,d=c[k]||0,w=freq;
  c[k]=d+((to-x)*w*w-(d>0?1.53:1.68)*w*d)*dt;
  c[key]=x+c[k]*dt
}

export function dynamics(c,throttle,steer,handbrake,leanBack,power,dt){
  const m=chassis[c.t],bike=isBike(c.t),top=fleet[c.t][2],u=Math.abs(c.s);
  const direction=Math.sign(c.s),against=u>.002&&throttle*direction<0,reverse=throttle<0;
  const frontDist=m.base*(1-m.front),rearDist=m.base*m.front;
  const sn=Math.sin(c.a),cs=Math.cos(c.a);
  const trackWidth=bike?0:fleet[c.t][5]*.77;
  // Keep individual tyre heights at kerbs. One wheel climbing a pavement
  // should first roll the body and only then lift the whole chassis.
  const axle=(along)=>{
    const x=c.x+sn*along,z=c.z-cs*along;
    const a=road(x-cs*trackWidth*.5,z-sn*trackWidth*.5);
    const b=bike?a:road(x+cs*trackWidth*.5,z+sn*trackWidth*.5);
    return {height:(a.height+b.height)*.5,roll:(a.height-b.height)/Math.max(1,trackWidth),
      grip:(a.grip+b.grip)*.5,loose:(Number(a.loose)+Number(b.loose))*.5}
  };
  const front=axle(frontDist),rear=axle(-rearDist);
  const sideWear=((c.dmg?.[2]||0)+(c.dmg?.[3]||0))*.005;
  const health=1-sideWear*.24-(1-power)*.16;
  const pedal=against?0:Math.abs(throttle);
  c.pedal=approach(c.pedal||0,pedal,dt*(pedal?9:15));
  c.eBrake=approach(c.eBrake||0,handbrake?1:0,dt*(handbrake?12:4.5));
  c.braking=approach(c.braking,against||handbrake?1:0,dt*12);
  const gearForce=gearbox(c,m,u,c.pedal,against,dt);
  const boost=1+.105*(u/top)**2;
  const axleGrip=surface=>m.grip*boost*health*mix(surface.grip,m.dirt,surface.loose);
  const fg=axleGrip(front)*(1-.0033*(c.frontWear||0)),rg=axleGrip(rear)*(1-.0033*(c.rearWear||0));
  const transfer=clamp((c.load||0)*(bike?.021:.011+m.roll*.039),-.235,.175);
  const frontLoad=clamp(m.front-transfer,.21,.8),rearLoad=1-frontLoad;
  const frontCap=fg*frontLoad,rearCap=rg*rearLoad;
  const hold=c.eBrake;
  const brakeForce=against?m.stop*(1-.1*sideWear):0;
  const travel=Math.hypot(u,c.drift);
  const stall=handbrake&&travel<.6;
  const drive=against||!throttle?0:power*c.pedal*(reverse?-Math.min(6,m.launch):m.launch*gearForce);
  const low=1-smooth(u/10);
  const bite=1-low*(bike?.16:.19);
  const fx=drive*m.drive,rx=drive*(1-m.drive);
  const maxF=frontCap*bite,maxR=rearCap*bite*(1-.86*hold);
  const pull=clamp(fx,-maxF,maxF)+clamp(rx,-maxR,maxR);
  const spin=clamp((Math.abs(fx)+Math.abs(rx)-Math.abs(pull))/m.launch,0,1);
  c.wheelspin=approach(c.wheelspin||0,Math.max(spin,stall&&throttle>0?.74:0),dt*5);
  // Closed throttle gives engine drag, then a rolling stop. Braking must
  // finish before the reverse gear engages, even if S is continuously held.
  const engineDrag=(bike?1.18:.92)*(.46+.032*u)*(1.16-.32*Math.max(0,c.gear-1)/m.ratios.length);
  const resistance=surface=>surface.loose?1.3*(1-m.dirt)+.26:surface.height*.55;
  const friction=.29+(throttle||handbrake?0:engineDrag)+.00069*(55/top)**1.35*u*u+
    resistance(front)+resistance(rear);
  const service=Math.min(brakeForce*m.bias,frontCap)+Math.min(brakeForce*(1-m.bias),rearCap);
  const brake=Math.max(service,hold*(bike?6.25:5.35));
  let forward=approach(c.s+pull*dt,0,(friction+brake)*dt);
  if(against&&(forward===0||Math.sign(forward)!==direction)){
    forward=0;c.reverseWait=reverse?7:2
  }else if((c.reverseWait||0)>0){
    c.reverseWait--;forward=0
  }
  if(stall)forward=0;
  const limit=top*(.35+.65*power);
  if(forward>limit)forward=Math.max(limit,forward-dt*(5+forward-limit));
  forward=Math.max(-12.4,forward);
  c.load=mix(c.load||0,(forward-c.s)/dt,1-Math.exp(-dt*12));

  // The rack centres faster than it reaches full lock. At speed a full
  // keypress asks for a corner near the front tyres' useful slip range.
  const rackRate=m.rack*(steer===0?1.58:steer*c.rack<0?1.31:1);
  c.rack=approach(c.rack||0,steer,dt*rackRate);
  const fast=smooth((travel-2)/5),lift=bike?(c.lift||0):0;
  const lock=Math.min(m.lock,Math.atan2(m.base*m.grip*1.08,u*u+6)+m.peak*.67/(1+u*u/1170));
  const stability=1-.51*lift;
  // An offset crush can pull a bent front axle toward the damaged corner.
  // Keep it possible to countersteer with small touch inputs at speed.
  const misalignment=bike?0:-(c.buckle?.[0]||0)*(c.frontWear||0)*.0000014*fast;
  const steerAngle=c.rack*lock*health*(1+.15*hold)*stability*(1-.0027*(c.frontWear||0))+misalignment;
  c.steer=bike?steerAngle*(1-.73*fast):steerAngle;
  const r=c.yawRate||0,track=Math.max(u,4);
  const fSlip=steerAngle*Math.sign(forward)-Math.atan2(c.drift+r*frontDist,track);
  const rSlip=-Math.atan2(c.drift-r*rearDist,track);
  const usageF=Math.min(.96,(Math.abs(fx)+brakeForce*m.bias)/Math.max(.1,frontCap));
  const usageR=Math.min(.96,(Math.abs(rx)+brakeForce*(1-m.bias))/Math.max(.1,rearCap));
  const gripF=frontCap*Math.sqrt(1-.77*usageF**2)*(1-.48*lift);
  const gripR=rearCap*Math.sqrt(1-.78*usageR**2)*(1-hold*(bike?.66:.82));
  const fy=corner(fSlip,m.peak,m.slide,gripF);
  const ry=corner(rSlip,m.peak*.93,m.slide,gripR);
  const inertia=m.base*m.base*(bike?.36:.29);
  const moment=(fy*frontDist-ry*rearDist)/inertia;
  const localSlip=Math.atan2(c.drift,track);
  // Blend into parking geometry at walking speed. Damping and catch assist
  // are reduced while the rear brake is held. Steering against the slide
  // restores grip sooner than holding the original turn.
  const skid=smooth((Math.abs(localSlip)-.135)/.46);
  const counter=steer*localSlip>0;
  const catchRate=(1-.85*hold)*(counter?4:2.6)*skid;
  const parking=forward*Math.tan(steerAngle)/m.base;
  const yawLimit=Math.min(bike?2.52:2.16,m.grip*1.31/track+.24+.81*hold);
  const next=clamp((r+moment*dt)/(1+dt*(.66+catchRate)), -yawLimit,yawLimit);
  c.yawRate=mix(parking,next,fast);
  if(forward===0&&travel<1)c.yawRate=0;
  const delta=c.yawRate*dt;
  const side=c.drift+(fy+ry)*dt;
  // Rotate both velocity components into the new chassis frame, retaining
  // sideways momentum when the rear breaks loose.
  const vel=forward*Math.cos(delta)+side*Math.sin(delta);
  c.s=mix(forward,vel,fast);
  const lateral=side*Math.cos(delta)-forward*Math.sin(delta);
  const scrub=Math.abs(fy*Math.sin(steerAngle))*.67+Math.abs(c.drift)*skid*.18;
  c.s=approach(c.s,0,scrub*fast*dt);
  const rolling=lateral/(1+dt*(.11+catchRate));
  c.drift=approach(rolling,rearDist*c.yawRate,(1-fast)*dt*18);
  if(travel<.06&&!forward)c.drift=0;
  c.a=Math.atan2(Math.sin(c.a+delta),Math.cos(c.a+delta));
  const scrubNoise=.36*smooth((Math.abs(fSlip)/m.peak-.95)*1.3);
  c.slip=clamp(Math.max(skid,c.wheelspin,hold*smooth(travel/8),scrubNoise)*smooth(travel/3)+c.wheelspin*low,0,1);
  const lateralG=clamp(mix(c.yawRate*c.s,fy+ry,fast)/m.grip,-1,1);
  const tilt=m.roll*lateralG+(front.roll+rear.roll)*.5;
  suspend(c,'lean',bike?tilt/.39:tilt/.043,m.spring,dt);
  const dip=-c.load*(bike?.0043:.0021+m.roll*.019);
  const step=(rear.height-front.height)/m.base;
  suspend(c,'pitch',clamp(dip,-.054,.083)+step,m.spring*1.12,dt);
  suspend(c,'heave',(front.height+rear.height)*.5,m.spring*1.42,dt);
  c.surface=front.loose||rear.loose?2:front.height+rear.height>.05?1:0;
  if(bike){
    const wheelie=leanBack&&throttle>0&&!handbrake&&!against&&c.s>2;
    const balance=(c.t===11?.62:c.t===8?.36:.51)*(1-smooth((u-16)/19))*(1-.66*Math.abs(c.rack));
    suspend(c,'lift',wheelie?balance:0,wheelie?6:10,dt);
    c.lift=clamp(c.lift,0,.67)
  }
}
