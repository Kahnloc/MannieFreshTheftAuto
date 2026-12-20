import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {player,playerRay,playerProximity,points,K,HP,gear,cone,eye} from '../Match/public/sim.mjs';
import {hitVolumes,PLAYER_SCALE} from '../Match/public/hit-rig.mjs';

const centre=part=>part.a.map((v,i)=>(v+part.b[i])/2);
const close=(a,b)=>assert(Math.abs(a-b)<.0001,a+' vs '+b);
function empty(){
  const m=new Match(123),p=m.add('Local'),q=m.add('Remote');
  m.w={near:()=>[],items:[],pads:[],covers:[],refills:[],knocked:new Map()};
  m.cars=[];Object.assign(p,{x:0,a:0,shield:0,ads:1});
  Object.assign(q,{x:0,z:0,a:Math.PI,shield:0});return {m,p,q}
}

test('each outfit has the same posed body, critical zone, clear leg gap and over-head space',()=>{
  const p=player(1,'First',0,0,0);
  const standing=hitVolumes(p);
  close(PLAYER_SCALE,1.065);
  for(let i=0;i<6;i++){
    const q={...p,lookId:i};
    assert.deepEqual(hitVolumes(q),standing);
    assert.equal(q.hp,250);
    assert.equal(playerRay(q,[0,.25,10],[0,0,-1],30),null);
    assert.equal(playerRay(q,[0,2.1,10],[0,0,-1],30),null);
    assert.equal(playerRay(q,[.27,1.83,10],[0,0,-1],30),null);
    assert(playerRay(q,[0,1.74,10],[0,0,-1],30).crit)
  }
});
test('rig follows a turn, sprint, crouch, slide, jump and seated lean across all equipment slots',()=>{
  const poses=[{},{a:Math.PI/2,vx:6.6,gait:1.6},{duck:true,stance:1},{duck:true,stance:1,slide:25},
    {y:1.2,floor:false,air:.3,vy:6},{car:1,lean:.45,rideYaw:1.4}];
  for(const spec of poses)for(let gun=0;gun<gear.length;gun++){
    const p={...player(1,'Move',0,0,0),...spec,gun},ride=p.car>=0?12:false;
    const parts=hitVolumes(p,ride);
    assert.equal(parts.length,14);
    for(const part of parts){
      const mid=centre(part);
      assert(mid.every(Number.isFinite));
      const hit=playerRay(p,mid,[0,1,0],4,ride);
      assert.equal(hit.t,0);
      assert.equal(playerProximity(p,mid,ride).distance,0)
    }
    const h=centre(parts[0]);
    const top=playerRay(p,[h[0],5,h[2]],[0,-1,0],10,ride);
    assert(top?.crit);
    if(p.slide){
      assert.equal(playerRay(p,[-3,1.71,0],[1,0,0],6),null);
      const toe=centre(parts.at(-1));
      assert(playerRay(p,[-3,toe[1],toe[2]],[1,0,0],6),'extended boot')
    }
  }
});
test('rewind retains the visible slide and limb pose through a move without mutating live state',()=>{
  const {m,p,q}=empty();
  p.z=14;Object.assign(q,{duck:true,stance:1,slide:18,a:Math.PI/2});
  m.tick=3;m.rememberPoses();
  const mid=centre(hitVolumes(q)[0]);
  Object.assign(q,{x:3,duck:false,stance:0,slide:0,gait:2,floor:false,air:.5});
  const ray=poses=>m.ray([mid[0],mid[1],12],[0,0,-1],30,p.id,poses);
  m.tick=17;
  assert.equal(ray().target,null);
  const result=ray(m.recentPoses(3));assert.equal(result.target,q);assert(result.crit);
  assert.equal(q.x,3);assert.equal(q.slide,0);
  m.tick=19;assert.equal(m.recentPoses(3),undefined)
});
test('damage holds through the intended ranges with exactly one critical multiplier and no scatter bloom',()=>{
  for(const [i,g] of gear.entries()){
    const start=[15,30,10,20,42,0,0,32,80,27.5,33.5][i];
    const mult=[1.5,1.5,1.5,1,2,1,1,1.5,1.75,2,1.5][i];
    close(points(i,start),g[5]);
    close(points(i,0,true),g[5]*mult);
    for(let d=1;d<=g[8];d++)assert(points(i,d)<=points(i,d-1)&&points(i,d)>0)
  }
  const p={...player(1,'Breaker',0,0,0),gun:3};
  assert.equal(cone(p),cone({...p,ads:1,chain:5,vx:7,slide:12,floor:false}));
  assert.equal(points(8,20,true),227.5);
  assert.equal(points(4,20),42);
  assert.equal(points(9,34)>HP/4,true)
});
test('server damage across open city lanes for all eleven profiles',()=>{
  const distances=[18,40,17,12,48,16,16,40,85,34,46];
  const maximum=[7,14,19,3,7,2,3,14,2,4,12];
  for(const [gun,g] of gear.entries()){
    const {m,p,q}=empty(),z=distances[gun];
    Object.assign(p,{gun,ammo:g[2],z});
    const hits=[];
    for(let tick=0;tick<270&&!q.down;tick++){
      const angle=Math.atan2(1.16-eye(p),z)+(gun===6?.055:0);
      const k=K.AIM|(gun===6&&p.cd>1?0:K.FIRE);
      m.step(new Map([[p.id,{a:-p.sway,p:angle-p.climb,k}]]));
      for(const e of m.events)if(e.type==='hit'&&e.id===q.id)hits.push(e);
      m.flush()
    }
    assert.equal(q.hp,0,g[0]);assert.equal(p.kills,1);
    assert.equal(hits.length,maximum[gun],g[0]);
    close(hits.reduce((n,e)=>n+e.n,0),HP);
    if(gun===3)assert(hits[0].n>=100);
    if(gun===5||gun===6){assert(hits.every(e=>e.direct));assert.equal(hits[0].n,g[5])}
  }
});
