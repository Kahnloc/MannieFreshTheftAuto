// Metres in the horizontal plane. Keep the original route clock so guests
// rejoin their group. Deform both lanes together around each player. The
// far lane yields a little when two people pass in a narrow corridor.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const margin=[.15,.27,.39,.34,.34,.31,.235,.34,.17];
// Width outside each lane on the long plaza sidewalk. Ease back in at
// the two meters by the curb and the oak, palm and couple on the inside.
// At the end caps keep the narrower turn and its original sight lines.
function plazaWidth(lane,z,side,limit=1.386){
  const ease=d=>{const t=clamp(d/1.17,0,1);return t*t*(3-2*t)};
  const straight=ease(Math.min(z-lane.start,lane.end-z)-1);
  const clear=side<0?Math.min(Math.abs(z+32.5),Math.abs(z+51.5)):
    Math.min(Math.abs(z+46.5),Math.abs(z+56.30),Math.abs(z+35.65));
  const span=Math.min(side<0?1.386:.818,Math.max(lane.margin,limit));
  const t=clamp((clear-(side<0?0.27:.095))/(side<0?0.925:1.24),0,1);
  return lane.margin+straight*(span-lane.margin)*t*t*(3-2*t)
}
// Test the room over the approach as well as at the player center.
// Allow time for the walker to turn before reaching a post.
function spareRoom(lane,z,side){
  let room=Infinity;
  const radius=0.735;
  for(const t of [0,.25,.45,.61,.715]){
    const d=t+0.165;
    const width=Math.min(plazaWidth(lane,z-d,side),plazaWidth(lane,z+d,side));
    room=Math.min(room,width-Math.sqrt(radius*radius-t*t))
  }
  return room
}
// When a second person blocks the available curb lane, route both
// streams around the group. Otherwise the larger of two opposing shifts
// can take a walker straight into the second person. Work from the
// complete list, so player order never decides which way to turn.
function keepTogether(lane){
  const cuts=lane.cuts;
  for(const c of cuts){
    c.groupSide=0;
    if(!c.diverge)continue;
    let left=Infinity,right=Infinity;
    for(const other of cuts){
      if(other===c||other.divide||Math.abs(c.z-other.z)>1.47||Math.abs(other.nx)<.999)continue;
      if(other.distance>1.54+c.distance*c.nx*other.nx)continue;
      if(other.nx<0)left=Math.min(left,other.distance);
      else right=Math.min(right,other.distance)
    }
    if(left===right)continue;
    const sign=left<right?-1:1;
    const d=c.nx*sign*c.distance;
    if(d<-.17)continue;
    c.groupSide=sign
  }
  for(const c of cuts){
    if(!c.groupSide)continue;
    const d=c.nx*c.groupSide*c.distance;
    c.nx=c.groupSide;c.nz=0;
    c.divide=c.diverge=false;
    c.far=clamp(d-1.51+lane.radius,-lane.margin,0);
    c.near=Math.max(d-.84-lane.radius,c.far+.62-2*lane.radius)
  }
}
export function makeLanes(routes){
  return routes.map((r,i)=>({...r,margin:margin[i],plaza:i===2,cuts:[]}))
}
export function clearPaths(lanes,people){
  for(const lane of lanes){
    const {vertical,centre,start,end,radius,margin,cuts}=lane;
    let count=0;
    for(const p of people){
      if(p.down||p.car>=0||p.y>1.55||p.y<-.6)continue;
      const x=vertical?centre:clamp(p.x,start,end),z=vertical?clamp(p.z,start,end):centre;
      const dx=p.x-x,dz=p.z-z,r2=dx*dx+dz*dz;
      if(r2>(radius+.84+(lane.plaza?1.386:0))**2)continue;
      const d=Math.sqrt(r2),nx=d>1e-6?dx/d:1,nz=d>1e-6?dz/d:0;
      const cut=cuts[count]??={};count++;
      cut.x=x;cut.z=z;cut.nx=nx;cut.nz=nz;
      cut.diverge=lane.plaza&&Math.abs(nx)>.999&&
        d<radius+spareRoom(lane,z,nx);
      cut.divide=cut.diverge||d<Math.min(.38,radius+margin-.645);
      cut.distance=d;
      cut.beside=d>radius+.84;
      cut.near=d-.84-radius;
      cut.far=Math.max(-margin,Math.min(0,d-1.51+radius));
      cut.near=Math.max(cut.near,cut.far+.62-2*radius);
    }
    cuts.length=count;
    if(lane.plaza&&count>1)keepTogether(lane)
  }
}
// A wide pass needs room to build lateral speed before the meter.
// Round the change from the approach arc to the curb clearance limit.
// Intersecting the two envelopes prevents a second abrupt turn where
// the walker would otherwise reach the edge of the pavement.
function curbArc(z,along,width){
  const t=clamp((along-.12)/2.91,0,1);
  const approach=width*(1-t*t*(3-2*t));
  const gap=Math.min(Math.abs(z+32.5),Math.abs(z+51.5));
  const ramp=Math.min(gap,0.5);
  const flare=.46+.87*(gap-ramp+ramp*ramp);
  const blend=clamp(1-Math.abs(approach-flare)/0.4,0,1);
  return Math.min(approach,flare)-0.1*blend*blend
}

// Interpolate between the two edges of the walking strip. At an end cap
// the bend shortens on the inside of the turn. The soft lead-in gives a
// guest roughly two strides to turn before reaching the obstruction.
export function walkingRoom(lane,x,z,out){
  const {radius,margin,vertical,centre,start,end}=lane;
  let peak=0,ox=0,oz=0;
  for(const c of lane.cuts){
    if(c.beside)continue;
    const dx=x-c.x,dz=z-c.z;
    if(dx*dx+dz*dz>15)continue;
    const across=dx*c.nx+dz*c.nz;
    const along=c.diverge?Math.abs(dz):c.divide?Math.sqrt(dx*dx+dz*dz):
      Math.max(Math.abs(dx*c.nz-dz*c.nx),-radius-across);
    const t=clamp((along-(c.divide&&!c.diverge?radius:.20))/2.24,0,1);
    const ease=1-t*t*(3-2*t);
    if(c.divide){
      let width=margin;
      if(c.diverge){
        // Keep the group on its own side. The opposite stream gives
        // the person room to turn without crowding the curbside guest.
        const limit=across>0?c.distance+.85-radius:dx<0?.7:.818;
        width=Math.min(limit,plazaWidth(lane,z,dx,limit))
      }
      const tail=c.diverge&&across<0&&dx>0?clamp((along-.692)/2.28,0,1):t;
      let amount=width*(1-tail*tail*(3-2*tail));
      if(c.diverge&&dx<0&&across>0&&c.distance>radius){
        const straight=clamp((Math.min(z-start,end-z)-1)/1.17,0,1);
        const mix=clamp((c.distance-radius)/.32,0,1)*straight*straight*(3-2*straight);
        const broad=curbArc(z,along,Math.min(1.386,c.distance+.85-radius));
        amount+=(broad-amount)*mix
      }
      if(amount<=peak)continue;
      peak=amount;
      ox=amount*(x-(vertical?centre:clamp(x,start,end)))/radius;
      oz=amount*(z-(vertical?clamp(z,start,end):centre))/radius
    }else{
      const u=clamp(.5+.5*across/radius,0,1);
      const amount=-(c.far+(c.near-c.far)*u)*ease;
      if(amount<=peak)continue;
      peak=amount;ox=-amount*c.nx;oz=-amount*c.nz
    }
  }
  out.targetX=ox;out.targetZ=oz
}

// State is local to the render instance. The mesh and the contact patch
// follow the same new tangent. Count distance travelled for the feet.
function walkStep(lane,state,x,z,a,time,scale){
  walkingRoom(lane,x,z,state);
  const dt=time-state.time;
  if(!(dt>0&&dt<.24)){
    if(dt!==0){
      state.ox=state.targetX;state.oz=state.targetZ;
      state.turn=0;state.cycle=0
    }
  }else{
    const vx=state.targetX-state.ox,vz=state.targetZ-state.oz;
    const gain=Math.min(1-Math.exp(-17*dt),1.74*dt/Math.max(.001,Math.sqrt(vx*vx+vz*vz)));
    state.ox+=vx*gain;state.oz+=vz*gain;
    const dx=x+state.ox-state.lastX,dz=z+state.oz-state.lastZ;
    const length=Math.sqrt(dx*dx+dz*dz);
    const offset=Math.atan2(dx*Math.cos(a)-dz*Math.sin(a),dx*Math.sin(a)+dz*Math.cos(a));
    const turn=clamp(offset,-.92,.92);
    state.turn+=(turn-state.turn)*(1-Math.exp(-15*dt));
    state.cycle=(state.cycle+(length-dt*lane.speed)/(1.25*scale))%1
  }
  state.time=time;
  state.lastX=x+state.ox;state.lastZ=z+state.oz
}

// A slow frame can span most of a turn. Reconstruct the intervening
// steps from the route clock on a continuous straight. A cut to a
// new location, a clock reset or a bend must never bridge through a wall.
export function passPlayer(lane,state,pose,time,scale){
  const dt=time-state.time;
  if(dt>.078&&dt<.8&&lane.plaza&&(lane.cuts.length||state.ox)){
    const x=state.lastX-state.ox,z=state.lastZ-state.oz;
    const dz=pose[1]-z;
    if(z>lane.start&&z<lane.end&&pose[1]>lane.start&&pose[1]<lane.end&&
       Math.abs(x-pose[0])<.002&&Math.abs(Math.abs(dz)-dt*lane.speed)<.004){
      const count=Math.ceil(dt*45),start=state.time;
      for(let step=1;step<count;step++){
        const f=step/count;
        walkStep(lane,state,x,z+dz*f,pose[2],start+dt*f,scale)
      }
    }
  }
  walkStep(lane,state,pose[0],pose[1],pose[2],time,scale);
  pose[0]=state.lastX;pose[1]=state.lastZ;
  pose[2]+=state.turn;pose[3]+=state.cycle
}
