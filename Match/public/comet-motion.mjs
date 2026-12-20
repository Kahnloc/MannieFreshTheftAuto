import * as T from './lib/three.js';

// Forward, right and up in centimetres relative to the support grip.
// The two tracks join at the same port, including when a newly seated
// round is fired immediately and the empty cycle starts over.
const ease=t=>t<0?0:t>1?1:t*t*(3-2*t);
const port=[-13,-5.2,9.3],pocket=[-18,-17,-44];
export function feedPose(t,from,narrow=0){
  const pull=ease((t-.035)/.34),rise=ease((t-.385)/.41),press=ease((t-.775)/.21);
  const arc=Math.sin(Math.PI*pull),sweep=Math.sin(Math.PI*rise);
  const mix=(k,align)=>from[k]*(1-pull)+pocket[k]*(pull-rise)+align*(rise-press)+port[k]*press;
  // On a tall view the wider vertical lens would reveal the hand picking
  // up a round in midair. Reach toward the vest, under the crop, instead.
  const vest=narrow*(pull-rise);
  return [mix(0,-15)-3*sweep-25.1*vest,mix(1,-14)-9*arc-3*sweep,mix(2,9.3)+3*arc+4*sweep-8.2*vest]
}
export function cometClock(){
  let phase=-1,span=0,left=0,age=0,lower=0,from=[0,0,0];
  const pose={lift:0,shift:[0,0,0],round:false,phase:-1,high:0};
  return (p,dt,visible,aspect=16/9)=>{
    const active=visible&&p.gun===6&&!p.down&&!p.preparing&&p.car<0&&!p.tumble;
    if(!active){
      if(phase>=0||pose.lift){
        phase=pose.phase=-1;pose.lift=pose.high=0;pose.round=false;pose.shift=[0,0,0]
      }
      return null
    }
    if(p.shell>0&&p.shellSpan>0&&p.load){
      const sample=1-p.shell/p.shellSpan;
      if(phase<0||span!==p.shellSpan||p.shell>left+6){
        from=pose.shift;
        phase=sample
      }else{
        // Smooth between updates without inventing a seat or advancing
        // more than the time covered by one normal host packet.
        phase=Math.max(phase,Math.min(1,sample+3/span,Math.max(sample,phase+dt*60/span)))
      }
      span=p.shellSpan;left=p.shell;
      pose.shift=feedPose(phase,from,T.MathUtils.clamp((1.1-aspect)/.335,0,1));
      pose.lift+=Math.min(1-pose.lift,dt*4.4);
      pose.round=phase>=.36;
      pose.phase=phase;
      // Only the first empty stroke has a guaranteed no-fire interval.
      // Bring the bore forward before the buffered shot can be consumed.
      pose.high=span===102?ease((phase-.04)/.20)*(1-ease((phase-.755)/.23)):0;
      return pose
    }
    if(!pose.lift)return null;
    if(phase>=0){
      phase=pose.phase=-1;age=0;lower=pose.lift;from=pose.shift;pose.round=false;pose.high=0
    }
    age+=dt;
    const a=ease(age/.215);
    pose.lift=lower*(1-ease(age/.215));
    pose.shift=[from[0]*(1-a),from[1]*(1-a)-6*Math.sin(Math.PI*a),from[2]*(1-a)];
    return pose
  }
}

// Short, bevelled bands on the existing first-person prop. The orange
// collar remains visible above the glove during the approach.
export function cometRound(){
  const round=new T.Group();
  const band=(color,metalness,profile)=>{
    const points=profile.map(([x,r])=>new T.Vector2(r*.01,x*.01));
    const mat=new T.MeshStandardMaterial({color,roughness:.34,metalness});
    const mesh=new T.Mesh(new T.LatheGeometry(points,24),mat);
    mesh.rotation.x=-Math.PI/2;
    round.add(mesh)
  };
  band(0xefaf4b,.6,[[-5.8,0],[-5.8,2.12],[-5.65,2.27],[-5.2,2.27],[-5.1,2.08],[-3.8,2.08],[-3.68,2.02]]);
  band(0xff901c,.18,[[-3.68,2.02],[-3.6,2.1],[2.68,2.1],[2.8,2.02]]);
  band(0x364657,.56,[[2.8,2.02],[3.1,2.02],[3.24,1.93],[4.55,1.93],[5.4,1.56],[5.8,.83],[5.8,0]]);
  round.visible=false;
  return round
}
export function carryComet(body,round,pose){
  round.visible=!!pose?.round;
  if(!pose)return;
  const [forward,right,up]=pose.shift;
  // The sleeve group faces backward. Translate all three support joints
  // equally so that the wrist and elbow keep their original separation.
  for(let j=8;j<=10;j++){
    const pos=body.skeleton.bones[j].position;
    pos.x-=right*.01;pos.y+=up*.01;pos.z+=forward*.01
  }
  // Tilt about the grip centre, then square up to the port before seating.
  round.rotation.x=pose.round?Math.PI/6*(1-pose.high)*(1-ease((pose.phase-.74)/.20)):0;
  round.position.set((4.3+right)*.01,(-10.8+up)*.01,(-30.3-forward)*.01)
}
