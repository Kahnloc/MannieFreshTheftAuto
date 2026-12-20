// Client-side presentation. Never write smoothed positions into simulation
// objects, the prediction replay, or the authoritative server.
import {DT,K,fireMode,gear} from './sim.mjs';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const mix=(a,b,f)=>a+(b-a)*f;
const angle=(a,b,f)=>a+wrap(b-a)*f;
const sameLife=(a,b)=>a&&b&&a.car===b.car&&a.deaths===b.deaths&&!!a.down===!!b.down&&!!a.tumble===!!b.tumble;
export const PENDING_LIMIT=36;
// Each sample owns its position. Mutating a previous car in place also
// changes the interpolation history, making distant cars move at 20 Hz.
export function receiveTraffic(vehicles,state){
  for(const c of state.cars)vehicles[c.id]=c;
  const u=state.flow;
  if(!u)return;
  for(let i=0;i+6<u.length;i+=7){
    const id=u[i],car=vehicles[id];
    if(!car)continue;
    vehicles[id]={...car,x:u[i+1]/100,z:u[i+2]/100,a:u[i+3]/10000,
      s:u[i+4]/100,braking:u[i+5]/1000,lean:u[i+6]/1000}
  }
}
export function pendingInput(queue,cmd){
  if(queue.length===PENDING_LIMIT)queue.shift();
  queue.push(cmd)
}
// A host tick can reuse the last held input. The resulting shorter cooldown
// can move the next shot into the pending commands. Rebuild silently as usual,
// then surface only a single new round of an uninterrupted automatic hold.
export function replayInput(before,p,queue,step){
  let continuous=sameLife(before,p)&&!p.down&&!p.tumble&&p.car<0&&
    before.gun===p.gun&&before.fired===p.fired&&p.fired>0&&p.cd>0&&
    (p.last&K.FIRE)&&(before.last&K.FIRE)&&fireMode(p.gun)==='AUTO';
  let shot;
  for(const cmd of queue){
    if(!(cmd.k&K.FIRE)||(cmd.k&(K.LOAD|K.SWAP|K.USE|K.GRENADE|K.CANCEL)))continuous=false;
    if(step(p,cmd))shot=cmd
  }
  return continuous&&shot&&p.gun===before.gun&&p.fired===before.fired+1&&
    !p.down&&!p.tumble&&p.car<0&&!p.load?shot:null
}
// Anchor consecutive automatic reports to the audio clock. A correction can
// advance a predicted round by a tick. Allow at most that tick of alignment,
// without delaying a fresh press, simulation, visual feedback or a late shot.
export function automaticReports(){
  let gun=-1,serial=0,due=0;
  return {
    reset(){gun=-1},
    delay(event,now){
      if(fireMode(event.gun)!=='AUTO'){gun=-1;return 0}
      const consecutive=gun===event.gun&&serial+1===event.serial;
      const wait=consecutive?clamp(due-now,0,DT):0;
      gun=event.gun;serial=event.serial;
      // One late callback must not postpone every later sound in the burst.
      // Keep the original beat through ordinary jitter. Re-anchor after a
      // larger discontinuity so there is never a backlog of queued sounds.
      const beat=consecutive&&Math.abs(due-now)<=DT?due:now+wait;
      due=beat+gear[gun][3]*DT;
      return wait
    }
  }
}
function between(a,b,live,f){
  if(!sameLife(a,b)||!sameLife(b,live)||a.car>=0||live.down||
    (b.x-a.x)**2+(b.z-a.z)**2+(b.y-a.y)**2>16)return live;
  // Keep live health and inventory. Only sample the visible pose.
  const p={...live},near=f<.5?a:b;
  for(const k of ['x','y','z','p','vx','vy','vz','stance','air','landing','climb']){
    if(Number.isFinite(a[k])&&Number.isFinite(b[k]))p[k]=mix(a[k],b[k],f)
  }
  p.a=angle(a.a,b.a,f);
  p.gait=angle(a.gait||0,b.gait||0,f);
  p.floor=near.floor;p.duck=near.duck;p.slide=near.slide;
  if(near.tumble){
    p.tumble={...near.tumble};
    p.tumble.clearance=mix(a.tumble.clearance??1,b.tumble.clearance??1,f);
    if(a.tumble.phase===b.tumble.phase)for(const key of ['age','stage','rotation']){
      p.tumble[key]=mix(a.tumble[key],b.tumble[key],f)
    }
  }
  return p
}
export class MotionBuffer{
  constructor(){
    this.frames=[];this.clock=0;this.age=0;this.jitter=0;
    this.offset={x:0,y:0,z:0};this.step={x:0,y:0,z:0}
  }
  moved(p,x,y,z){
    // Interpolate only actual local movement, without delaying view angles.
    // A vault or spawn snap is not a stride to replay on the next frame.
    const d=this.step;
    d.x=p.x-x;d.y=p.y-y;d.z=p.z-z;
    if(p.down||Math.hypot(d.x,d.y,d.z)>1)d.x=d.y=d.z=0
  }
  record(state,vehicles,now){
    const frames=this.frames,last=frames.at(-1);
    if(last&&state.tick<=last.tick)return;
    if(!last||state.tick-last.tick>15){
      frames.length=0;this.clock=state.tick-3.5;this.jitter=0
    }else{
      const err=Math.abs((now-last.now)*.06-(state.tick-last.tick));
      this.jitter+=.12*(Math.min(5,err)-this.jitter)
    }
    // Vehicle packets are deltas. Store references to unchanged cars. The
    // locally driven car is predicted separately and never sampled here.
    frames.push({tick:state.tick,now,people:new Map(state.people.map(p=>[p.id,p])),cars:vehicles.slice()});
    if(frames.length>9)frames.shift();
    this.age=0
  }
  reconcile(before,after){
    const gap=this.offset;
    if(!sameLife(before,after)||after.down){
      gap.x=gap.y=gap.z=this.step.x=this.step.y=this.step.z=0;return
    }
    for(const k of ['x','y','z'])gap[k]+=before[k]-after[k];
    // Correct respawns, long stalls and teleports immediately. Limit the
    // difference between the local view and the physical collision point.
    const limit=after.car>=0?1.6:.65;
    const distance=Math.hypot(gap.x,gap.y,gap.z);
    if(distance>limit*3){gap.x=gap.y=gap.z=0;return}
    if(distance>limit)for(const k of ['x','y','z'])gap[k]*=limit/distance;
  }
  draw(game,dt,alpha=1){
    const frames=this.frames,newest=frames.at(-1);
    if(!newest||!game.me)return game;
    this.age+=dt*60;
    const delay=3.5+Math.min(2,this.jitter*1.35);
    const goal=newest.tick+Math.min(3,this.age)-delay;
    const rate=clamp(1+(goal-this.clock-dt*60)*.095,.86,1.24);
    // A late graphics frame must not also apply the full catch-up multiplier.
    // Spread the missing motion across later frames, keeping the displayed
    // time inside the server's history. Never run past a real sample.
    const advance=Math.min(4.5,dt*60*rate);
    this.clock=Math.min(newest.tick,Math.max(newest.tick-12,this.clock+advance));
    const tick=Math.max(frames[0].tick,this.clock);
    let i=0;
    while(i<frames.length-2&&frames[i+1].tick<=tick)i++;
    const a=frames[i],b=frames[i+1]||a,f=clamp((tick-a.tick)/(b.tick-a.tick||1),0,1);
    const gap=this.offset,fade=Math.exp(-dt*16),me={...game.me};
    for(const k of ['x','y','z']){gap[k]*=fade;me[k]+=gap[k]-this.step[k]*(1-alpha)}
    const people=game.people.map(q=>q.id===me.id?me:between(a.people.get(q.id),b.people.get(q.id),q,f));
    const vehicles=game.vehicles.slice();
    for(let id=0;id<vehicles.length;id++){
      const c=vehicles[id],l=a.cars[id],r=b.cars[id];
      if(id===me.car){
        vehicles[id]={...c,x:me.x,z:me.z};
        continue
      }
      if(!l||!r||l===r||c.down||r.down||l.down||c.driver!==r.driver||l.driver!==r.driver||
         Math.abs(c.x-me.x)>555||Math.abs(c.z-me.z)>555||
         (l.x-r.x)**2+(l.z-r.z)**2>25)continue;
      const view=vehicles[id]={...c,x:mix(l.x,r.x,f),z:mix(l.z,r.z,f),a:angle(l.a,r.a,f),lean:mix(l.lean,r.lean,f)};
      if(c.tip)view.tip=mix(l.tip||0,r.tip||0,f);
      if(c.driver)for(const key of ['steer','lift','heave','pitch','slip','rpm','s','drift']){
        if(r[key]!==undefined)view[key]=mix(l[key]||0,r[key],f)
      }
    }
    for(let n=0;n<people.length;n++){
      const q=people[n];if(q===me||q.car<0)continue;
      const car=vehicles[q.car];if(!car)continue;
      people[n]={...q,x:car.x,z:car.z,rideYaw:car.a,lean:car.lean}
    }
    return {...game,people,vehicles,me,viewTick:Math.round(tick)}
  }
}
