import assert from 'node:assert/strict';
import test from 'node:test';
import {city} from '../Match/public/city.mjs';
import {routes,guests,circumference,routePoint,promenadeAt} from '../Match/public/promenade.mjs';
import {makeLanes,clearPaths,passPlayer} from '../Match/public/walking-space.mjs';

test('Noa at the covered hotel crossing gets a clear path at low and high frame rates',()=>{
  const player={x:12.5,z:-34,y:0,car:-1};
  const pink=guests.find(p=>p.path===2&&p.offset===41);
  assert.equal(pink.look,3);
  for(const hz of [15,30,60,144]){
    const lanes=makeLanes(routes),lane=lanes[2],state={};
    clearPaths(lanes,[player]);
    let raw=5,closest=5,angle=0,travel=0,prior,phase;
    for(let i=0;i<=hz*8;i++){
      const t=i/hz,pose=promenadeAt(pink,t);
      const d=()=>Math.hypot(player.x-pose[0],player.z-pose[1]);
      raw=Math.min(raw,d());
      passPlayer(lane,state,pose,t,pink.scale);
      closest=Math.min(closest,d());
      angle=Math.max(angle,Math.abs(state.turn));
      if(prior){
        const step=Math.hypot(prior[0]-pose[0],prior[1]-pose[1]);
        assert(step*hz<1.79);
        travel+=step;
      }else phase=pose[3];
      prior=pose
    }
    assert(raw<.20&&closest>.81&&angle>.35);
    assert(Math.abs(state.ox)<1e-4&&Math.abs(state.turn)<1e-4);
    assert(Math.abs((prior[3]-phase)*1.25*pink.scale-travel)<1e-5)
  }
});

test('moving guests clear a standing player on the straights and bends without going through walls',()=>{
  const lanes=makeLanes(routes),solids=city(true).solids.filter(b=>b.b<1.94&&b.h>.2);
  for(const [j,r] of routes.entries()){
    const near=solids.filter(b=>{
      const x=r.vertical?r.centre:(r.start+r.end)/2,z=r.vertical?(r.start+r.end)/2:r.centre;
      return Math.hypot(Math.max(0,b.l-x,x-b.r),Math.max(0,b.t-z,z-b.f))<.5*(r.end-r.start)+4
    });
    const loop=circumference(r);
    for(let s=0;s<loop;s+=.46){
      const [x,z,a]=routePoint(r,s);
      for(const side of [-.35,0,.17,.34,.5]){
        const sign=r.vertical?-1:1;
        const p={x:x+sign*side*Math.cos(a),z:z-sign*side*Math.sin(a),y:0,car:-1};
        clearPaths(lanes,[p]);
        let state={},closest=9;
        for(let i=0;i<112;i++){
          const dt=i/20,m=s+(dt-2.75)*r.speed;
          const pose=[...routePoint(r,(m+loop)%loop),m/1.25];
          passPlayer(lanes[j],state,pose,dt,1);
          const [px,pz]=pose;
          closest=Math.min(closest,Math.hypot(px-p.x,pz-p.z));
          if(i%5===0)for(const b of near){
            const gap=Math.hypot(Math.max(0,b.l-px,px-b.r),Math.max(0,b.t-pz,pz-b.f));
            assert(gap>.33,'scenery clearance '+gap+' lane '+j+' at '+s)
          }
        }
        assert(closest>.645,'pedestrian clearance '+closest+' lane '+j+' at '+s)
      }
    }
  }
});

test('moving players, spectators, vehicles, time resets and upper floors',()=>{
  const lanes=makeLanes(routes),lane=lanes[2],s={};
  const p={x:12.5,z:-34,y:0,car:-1};
  const q={x:12.5,z:-24,y:0,car:-1};
  clearPaths(lanes,[{...p,down:2},{...p,car:4},{...p,y:4},{...p,x:100}]);
  assert.equal(lane.cuts.length,0);
  clearPaths(lanes,[p,q]);assert.equal(lane.cuts.length,2);
  for(let i=0;i<240;i++){
    p.x+=.012;
    clearPaths(lanes,[p,q]);
    const prev=[s.ox,s.oz];
    const pose=[12.318,-32-i*.022,Math.PI,1];
    passPlayer(lane,s,pose,i/60,1);
    if(i)assert(Math.hypot(s.ox-prev[0],s.oz-prev[1])<=1.74/60+1e-8);
  }
  clearPaths(lanes,[]);
  const pose=[12.318,-34,Math.PI,1];
  passPlayer(lane,s,pose,1,1);
  assert.deepEqual(pose,[12.318,-34,Math.PI,1])
});
