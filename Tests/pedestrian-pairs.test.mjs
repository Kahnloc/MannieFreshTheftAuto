import test from 'node:test';
import assert from 'node:assert/strict';
import {routes,guests,promenadeAt,circumference} from '../Match/public/promenade.mjs';
import {shoulderView} from '../Match/public/shoulder.mjs';
import {passPlayer,makeLanes,clearPaths} from '../Match/public/walking-space.mjs';
import {gapToView} from './view-segment.mjs';

function closest(players,hz){
  const r=routes[2],p=guests[40],lanes=makeLanes(routes),s={};
  const {offset}=shoulderView(-1.463,.558,16/9,0,0);
  const actor=players.find(p=>p.x===12.5);
  let shoulder=9,pole=9,curb=9,body=9;
  clearPaths(lanes,players);
  for(let i=0;i<=hz*circumference(r)/r.speed;i++){
    const pose=promenadeAt(p,i/hz);
    passPlayer(lanes[2],s,pose,i/hz,p.scale);
    const [x,z]=pose;
    for(const q of players)body=Math.min(body,Math.hypot(x-q.x,z-q.z));
    shoulder=Math.min(shoulder,gapToView(x,z,actor.x,actor.z,actor.x+offset.x,actor.z+offset.z));
    curb=Math.min(curb,x-10.75);
    for(const post of [-32.5,-51.5])
      pole=Math.min(pole,Math.hypot(Math.max(0,Math.abs(x-11.32)-.11),Math.max(0,Math.abs(z-post)-.11)))
  }
  return {shoulder,pole,curb,body}
}
test('plaza crossing clears both standing players, both walking directions and the shoulder camera',()=>{
  for(const hz of [15,30,60,144]){
    const p={x:12.5,z:-34,car:-1,y:0};
    for(const group of [[p],[p,{...p,x:11.67,z:-34.15}],[p,{...p,x:12.85,z:-35.4}],[p,{...p,x:13.4,z:-34.1}]]){
      const m=closest(group,hz);
      assert.deepEqual(closest([...group].reverse(),hz),m);
      assert(m.body>.65&&m.shoulder>.39&&m.curb>.17&&m.pole>.38,JSON.stringify(m))
    }
  }
});
test('wide curb turns ease into and out of the detour without accelerating through a pair',()=>{
  for(const hz of [15,30,60,144])for(const meter of [-32.5,-51.5]){
    const player={x:12.5,z:meter-1.5,y:0,car:-1};
    const peer={...player,x:11.67,z:meter-1.65};
    const lanes=makeLanes(routes),lane=lanes[2],s={},history=[];
    clearPaths(lanes,[player,peer]);
    const n=Math.ceil(.22*hz),speed=lane.speed;
    let turn=0,fast=0,travel=0,nearest=Infinity;
    for(let i=0;i<=8*hz;i++){
      const t=i/hz,raw=peer.z+(4-t)*speed;
      const p=[lane.centre-lane.radius,raw,-Math.PI,speed*t/1.25];
      passPlayer(lane,s,p,t,1);
      nearest=Math.min(nearest,Math.hypot(p[0]-peer.x,p[1]-peer.z));
      assert.equal(p[1],raw);
      if(i){
        const step=Math.hypot(p[0]-history[i-1][0],p[1]-history[i-1][1]);
        fast=Math.max(fast,step*hz);
        travel+=step
      }
      if(i>=n)turn=Math.max(turn,Math.abs(p[2]-history[i-n][2]));
      history.push(p)
    }
    const message=JSON.stringify({hz,meter,turn,fast,nearest,travel});
    assert(fast<1.75&&turn<.40&&turn>.20&&nearest>.65,message);
    assert(Math.abs(s.ox)<1e-5&&Math.abs(s.turn)<1e-5,message);
    // Stride count can wrap, but the planted phase must account for
    // the actual arc length rather than sliding along the old lane.
    const cycles=history.at(-1)[3]-travel/1.25;
    assert(Math.abs(cycles-Math.round(cycles))<1e-5,message)
  }
});
test('a missed update within a wide turn keeps heading, stride and curb clearance',()=>{
  const player={x:12.5,z:-34,y:0,car:-1};
  const peer={...player,x:11.67,z:-34.15};
  const lanes=makeLanes(routes),lane=lanes[2],guest=guests[40];
  clearPaths(lanes,[player,peer]);
  function frame(s,t){
    const p=promenadeAt(guest,t);
    passPlayer(lane,s,p,t,guest.scale);
    return p
  }
  for(const end of [3.35,3.56,4.19,4.68])for(const gap of [.12,.24,.492,.72]){
    const state={},start=end-gap;
    for(let i=0;i<=120;i++)frame(state,start-2+i/60);
    const steady={...state};
    for(let i=1;i<60;i++)frame(steady,start+gap*i/60);
    const a=frame(steady,end),b=frame(state,end);
    const phase=Math.abs(a[3]-b[3]);
    assert(Math.abs(a[0]-b[0])<.018&&Math.abs(a[2]-b[2])<.045,JSON.stringify({a,b,end,gap}));
    assert(Math.abs(phase-Math.round(phase))<.018);
    assert(Math.hypot(b[0]-peer.x,b[1]-peer.z)>.65)
  }
});
test('when meters leave no curb lane, both pedestrian streams pass the group on the inside',()=>{
  for(const z of [-51.5,-32.5]){
    const p={x:12.5,z,car:-1,y:0};
    const m=closest([p,{...p,x:11.87,z:z-.15}],60);
    assert(m.body>.65&&m.pole>.38,JSON.stringify(m))
  }
});
