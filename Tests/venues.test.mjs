import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {city} from '../Match/public/city.mjs';
import {venueAt} from '../Match/public/venues.mjs';
import {player,clear,sceneRay,motion,K,R,height} from '../Match/public/sim.mjs';

const w=city(true);
test('only the three central tower bases open, with identical client, server and export collision',()=>{
  const server=city(),baked=JSON.parse(readFileSync(new URL('../Content/City/PortSol.json',import.meta.url)));
  assert.deepEqual(w.venues,server.venues);
  assert.deepEqual(w.solids,server.solids);
  assert.deepEqual(baked.solids,JSON.parse(JSON.stringify(w.solids,(k,v)=>typeof v==='number'?Math.round(v*1e4)/1e4:v)));
  assert.deepEqual(w.venues.map(v=>v.id),['hotel','rio','gallery']);
  for(const v of w.venues){
    assert.equal(v.doors.length,v.id==='rio'?5:4);assert.equal(v.bays.length,8);
    assert.equal(venueAt(w.venues,v.x,v.z),v);
    assert(v.parts.every(o=>o.h>o.b&&o.w>0&&o.d>0));
    assert(w.items.some(([x,z,,id])=>x===v.x&&z===v.z&&id===v.loot));
    for(const g of v.goals)assert(clear(w,g.x,g.z,R));
    assert(Math.abs(sceneRay(w,[v.x,1,v.z],[0,1,0],50)-3.4)<1e-6);
  }
  assert.equal(w.roomBoxes.size,w.venues.reduce((n,v)=>n+v.parts.length,0));
  for(const [x,,z,,,,,m] of w.boxes)if(m===5&&!venueAt(w.venues,x,z)){
    assert(!clear(w,x,z,R),'non-venue has an open podium')
  }
  assert(!venueAt(w.venues,39.5,-39.5),'the plaza is still outdoors')
});

test('all doors and window bays pass the real player in both directions',()=>{
  for(const v of w.venues)for(const vault of [false,true]){
    for(const {x,z,nx,nz} of vault?v.bays:v.doors)for(const sign of [1,-1]){
      const a=Math.atan2(-nx*sign,nz*sign),label=v.name+' at '+x+', '+z+' from '+sign;
      const p=player(1,'Runner',x+nx*1.8*sign,z+nz*1.8*sign,a);
      assert(clear(w,p.x,p.z,R),label);
      let passed=false;
      for(let i=0;i<44;i++){
        const k=K.W|K.RUN|(vault&&i>5?K.JUMP:0);
        motion(p,{a,p:0,k},w,[]);
        if(((p.x-x)*nx+(p.z-z)*nz)*sign<-(sign>0?1.4:1.05))passed=true
      }
      assert(passed,label)
    }
  }
});

test('cover, open sightlines, solid headers and a low ceiling agree with the playable volume',()=>{
  for(const v of w.venues){
    for(const portal of [...v.doors,...v.bays]){
      const {x,z,nx,nz}=portal;
      const sight=y=>sceneRay(w,[x+nx,y,z+nz],[-nx,0,-nz],2);
      assert.equal(sight(1.66),2);
      assert.equal(sight(.84)<2,v.bays.includes(portal));
      assert(sight(3.75)<2)
    }
    const p=player(1,'Jumper',v.x,v.z,0);
    Object.assign(p,{tool:3,cool:0,floor:true});
    let peak=0;
    for(let i=0;i<138;i++){
      motion(p,{a:0,p:0,k:i?0:K.SPECIAL},w,[]);
      peak=Math.max(peak,p.y+height(p));
      assert(p.y+height(p)<=4.401)
    }
    assert(peak>4.39);assert(p.floor&&p.y===0)
  }
});

test('window seats and dispenser have matching cover and leave the full diner approach open',()=>{
  const v=w.venues.find(q=>q.id==='rio'),door=v.doors.find(q=>q.diner);
  const props=v.parts.filter(q=>['windowRail','beverage','urn'].includes(q.type));
  assert.equal(props.length,4);
  for(const q of props){
    const centre=(q.h+q.b)*.5;
    const from=[q.x+q.w*.5+.12,centre,q.z];
    assert(Math.abs(sceneRay(w,from,[-1,0,0],.15)-.12)<1e-5,q.type);
  }
  for(let x=door.x-1.8;x< -45.75;x+=.05)for(const z of [-.46,0,.46]){
    assert(clear(w,x,door.z+z,R),'Blocked aisle '+x+','+z);
  }
});
