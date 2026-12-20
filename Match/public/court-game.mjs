import * as T from './lib/three.js';
import {court} from './roof-club.mjs';

const vec=(...v)=>new T.Vector3(...v);
const smooth=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const period=4,phase=.25;
export const athletes=[5.55,12.35].map((x,i)=>({
  x:court.x+x,y:court.y+.073,z:court.z-2.5,a:(i?-1:1)*Math.PI/2,
  look:i?2:3,tint:i?0x287085:0xf7e6cb,path:-2,compact:true,
  scale:1,offset:0,period,phase,receiver:Boolean(i)
}));

// The same four-second cycle drives the hands and the ball. Coordinates
// below are metres above the roof. The rim is 3.05 m above the playing area.
const release=vec(5.77,2.145,0),rim=vec(11.83,3.125,0);
const catchAt=vec(11.89,1.47,0),feed=vec(11.78,1.32,0);
const gather=vec(6.04,1.34,0),low=vec(5.94,1.07,-.29);
function arc(a,b,dt,duration){
  const p=a.clone().lerp(b,dt/duration);
  p.y+=4.905*dt*(duration-dt);
  return p
}
function ball(t){
  if(t<1.22)return arc(release,rim,t,1.22);
  // The hanging net absorbs the horizontal motion.
  if(t<1.5)return arc(rim,catchAt,t-1.22,.28);
  if(t<1.89)return catchAt.clone().lerp(feed,smooth(1.5,1.89,t));
  if(t<2.54)return arc(feed,gather,t-1.89,.65);
  if(t<2.79)return gather.clone().lerp(low,smooth(2.54,2.79,t));
  if(t<3.39){
    const u=Math.abs(t-3.09)/.3;
    const p=low.clone();
    p.y=.19+.88*u*(1.5-.5*u);
    return p
  }
  if(t<3.62)return low.clone().lerp(gather,smooth(3.39,3.62,t));
  return gather.clone().lerp(release,smooth(3.62,4,t))
}
export function ballPosition(time){
  const p=ball((time+period*phase)%period);
  return p.add(vec(court.x,court.y,court.z-2.5))
}

// Constrain each elbow to the two bone lengths. In a dribble the off hand
// opens out and the palm follows the ball only as far as the bent knees allow.
export function practicePose(body,p,cycle,restPose){
  const t=(cycle%1)*period,b=body.skeleton.bones;
  const receive=p.receiver;
  const stretch=receive?smooth(1.03,1.47,t)*(1-smooth(1.94,2.46,t)):
    1-smooth(.15,.79,t)+smooth(2.02,2.54,t);
  const dribble=receive?0:smooth(2.55,2.84,t)*(1-smooth(3.33,3.6,t));
  const knee=receive?.068*Math.sin(Math.PI*smooth(1.4,2,t)):.105*Math.sin(Math.PI*smooth(2.55,3.97,t));
  restPose(body,p.look,false,cycle,knee);
  b[1].rotation.set(-.47*Math.sin(Math.PI*smooth(0,1.54,t)),0,0);
  if(stretch===0)return;
  const follow=receive?T.MathUtils.clamp(t,1.46,1.89):t<1?0:Math.max(2.54,t);
  const target=ball(follow);
  for(const side of [-1,1]){
    const i=side<0?2:8,shoulder=b[i].position,line=vec(side,0,0);
    const wrist=vec((receive?1:-1)*target.z+side*.113,target.y-.167,
      (receive?12.35-target.x:target.x-5.55)-.048);
    if(side<0)wrist.lerp(vec(-.39,1.05,.24),dribble);
    else wrist.y+=dribble*.19;
    wrist.lerp(b[i+2].position,1-stretch);
    const axis=wrist.sub(shoulder),d=T.MathUtils.clamp(axis.length(),.09,.553);
    axis.normalize();
    const pole=vec(side*.67,-1,-.3);
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    const k=(.311**2-.244**2+d*d)/(2*d);
    const upper=axis.clone().multiplyScalar(k).addScaledVector(pole,Math.sqrt(Math.max(0,.311**2-k*k)));
    const lower=axis.multiplyScalar(d).sub(upper);
    b[i+1].position.copy(shoulder).add(upper);
    b[i+2].position.copy(b[i+1].position).add(lower);
    b[i].quaternion.setFromUnitVectors(line,upper.normalize());
    b[i+1].quaternion.setFromUnitVectors(line,lower.normalize());
    b[i+2].quaternion.copy(b[i+1].quaternion)
  }
}

export function basketball(){
  const g=new T.SphereGeometry(.122,40,24);
  const colors=[],v=vec(),leather=new T.Color(0xdf6925),rubber=new T.Color(0x391e16);
  for(let j=0;j<g.attributes.position.count;j++){
    v.fromBufferAttribute(g.attributes.position,j);
    const seam=Math.min(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<.001;
    colors.push(...(seam?rubber:leather).toArray())
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return g
}
