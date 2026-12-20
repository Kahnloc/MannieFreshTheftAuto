// Third-person boom in the player's local viewing frame. Keep the actor
// left of centre when the display narrows, and clear the feet at a sprint.
import {MathUtils as M,Vector3} from './lib/three.js';
export function shoulderView(yaw,pitch,aspect,pace,focus){
  const back=M.lerp(1.59+1.17*pace,1.26,focus);
  const side=M.lerp(.84+.07*pace,.69,focus)*M.clamp(aspect/1.56,.51,1);
  const lift=M.lerp(.24+.12*pace,.18,focus);
  const cp=Math.cos(pitch),sp=Math.sin(pitch),c=Math.cos(yaw),s=Math.sin(yaw);
  const flat=back*cp+lift*sp;
  // A low angle on a tall screen puts the shoulders in front of the
  // building. Blend out at a run, at full aim or when looking overhead.
  const narrow=1-M.smoothstep(aspect,.81,1.32);
  const portrait=narrow*M.smoothstep(pitch,.095,.38)*
    (1-M.smoothstep(pitch,.43,.63))*(1-pace)*(1-focus);
  const drop=.434*portrait;
  const offset=new Vector3(side*c-flat*s,lift*cp-back*sp-drop,side*s+flat*c);
  const tilt=M.smoothstep(pitch,.14,.61);
  // Reserve at most the shoulder width lost to a narrow viewport. This
  // lateral vector lies in the ground plane even when looking straight up.
  const extra=.38*narrow*(1-focus);
  return {offset,vertical:69+pace*9+(1-pace)*tilt*14,down:.052*portrait,drop,
    sideX:c*extra,sideZ:s*extra}
}

// A short boom also loses lateral clearance. Gradually restore the high
// shoulder position behind cover, then test the new path under overhangs.
// clip takes a unit direction and the requested length in metres.
export function placeShoulder(shoulder,clip){
  const {offset,drop,down,sideX,sideZ}=shoulder;
  const direction=offset.clone();
  let length,travel;
  const sweep=()=>{
    length=direction.length();
    direction.divideScalar(length);
    const hit=clip(direction,length);
    travel=hit<length?Math.max(.04,hit-.16):length;
  };
  sweep();
  const keep=drop>0||sideX||sideZ?M.smoothstep(travel/length,.38,.96):1;
  if(keep<1){
    direction.copy(offset);
    direction.y+=drop*(1-keep);
    direction.x+=sideX*(1-keep);
    direction.z+=sideZ*(1-keep);
    sweep();
  }
  return {direction,travel,lowerAngle:down*keep*M.smoothstep(travel/length,.35,1)}
}
