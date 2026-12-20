import {test} from 'node:test';
import assert from 'node:assert/strict';
import {city} from '../Match/public/city.mjs';
import {POOL} from '../Match/public/facades.mjs';
import {deckLevel,deckTrees,deckGuests,poolTerrace} from '../Match/public/pool-terrace.mjs';
import {guests} from '../Match/public/promenade.mjs';

function pieces(far){
  const out=[];
  poolTerrace({x:0,z:0},(x,y,z,w,h,d,color,mat,yaw,pitch,round,roll)=>{
    assert([x,y,z,w,h,d].every(Number.isFinite)&&Math.min(w,h,d)>0);
    const c=Math.cos(yaw||0),s=Math.sin(yaw||0);
    const width=w*Math.cos(roll||0)+h*Math.abs(Math.sin(roll||0));
    const west=x-(width*Math.abs(c)+d*Math.abs(s))/2;
    const low=y-(w*Math.abs(Math.sin(roll||0))+h*Math.cos(roll||0))/2;
    out.push({x,y,z,w,h,d,mat,round,west,low,rotated:yaw||pitch||roll,
      inside:(u,v)=>round?((u-x)/(w/2))**2+((v-z)/(d/2))**2<=1:
        Math.abs((u-x)*c-(v-z)*s)<=w/2&&Math.abs((v-z)*c+(u-x)*s)<=d/2})
  },far);
  return out
}

test('terrace bridge bears on both hotels and keeps the lane, sidewalks and parked vehicles clear',()=>{
  const w=city(),hotels=w.solids.filter(s=>s.l< -85&&s.r> -85&&s.b===4.6&&s.t< -22&&s.t> -103);
  assert.equal(hotels.length,2);
  for(const far of [false,true]){
    const parts=pieces(far);
    // Brackets alongside the walls reach down to 12.29 m. Across the
    // exposed lane the entire soffit must stay above 15 m.
    assert(parts.every(p=>p.low>12&&p.west> -111));
    assert(parts.filter(p=>p.z+p.d/2> -69&&p.z-p.d/2< -58).every(p=>p.low>15));
    const slabs=parts.filter(p=>p.w>7&&p.d>10&&!p.rotated&&Math.abs(p.y+p.h*.5-deckLevel)<.035);
    assert(hotels.every(lot=>slabs.some(p=>p.x-p.w/2<lot.r&&p.x+p.w/2>lot.l&&p.z-p.d/2<lot.f&&p.z+p.d/2>lot.t)));
    for(const [,x,,z] of deckTrees())assert(slabs.some(s=>s.inside(x,z)));
    for(let z=-71;z<=-55;z+=.25)for(let x=-109;x<=-76;x+=.5)
      assert(slabs.some(s=>s.inside(x,z)));
    assert(parts.filter(p=>p.mat===POOL).length===(far?1:3));
    if(far)assert(parts.length<40);
  }
});

test('pool visitors stand on a supported deck away from coping, palms and loungers',()=>{
  const parts=pieces(false);
  for(const p of deckGuests){
    assert(guests.includes(p)&&p.y===deckLevel);
    assert(parts.some(s=>s.w>7&&s.d>7&&!s.rotated&&Math.abs(s.y+s.h/2-p.y)<.03&&s.inside(p.x,p.z)));
    assert(Math.hypot(p.x+104.7,Math.max(0,Math.abs(p.z+63)-7.5))>3.8);
    assert(deckTrees().every(([,x,,z])=>Math.hypot(p.x-x,p.z-z)>1.35));
    assert(!parts.some(q=>q.y-q.h/2>deckLevel+.02&&q.y-q.h/2<p.y+1.75&&q.inside(p.x,p.z)))
  }
});
