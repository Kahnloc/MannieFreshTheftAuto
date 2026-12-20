import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {city} from '../Match/public/city.mjs';
import {clear,sceneRay} from '../Match/public/sim.mjs';
import {pavilion,pavilionSolids,cafe} from '../Match/public/pavilion-plan.mjs';
import {arcadePlan} from '../Match/public/esplanade-plan.mjs';
import {cafeGuests} from '../Match/public/cafe-guests.mjs';
import {pavilionMeshes,addPavilion} from '../Match/public/pavilion.mjs';
import {Scene} from '../Match/public/lib/three.js';
import {guests,promenadeAt} from '../Match/public/promenade.mjs';

test('both pavilion programs join the load preview even when the pavilion starts out of range',()=>{
  for(const mobile of [true,false]){
    const scene=new Scene(),maps={air:{phase:{value:0}},weave:[{}],timber:{},marble:{}};
    const update=addPavilion(scene,maps,mobile);
    update({x:-300,z:0});
    const group=scene.children[0];
    assert.equal(group.visible,false);
    const ready=[];
    scene.traverse(m=>{if(m.isMesh&&m.userData.venueSurface)ready.push(m.material)});
    assert.deepEqual(ready.map(m=>m.type).sort(),['MeshBasicMaterial','MeshBasicMaterial','MeshPhysicalMaterial',
      'MeshStandardMaterial','MeshStandardMaterial']);
    const east=scene.children[1];
    assert(!east.visible);
    update({x:127,z:-38});
    assert(east.visible&&east.children.length===3&&east.children.every(o=>ready.includes(o.material)));
    update(pavilion);
    assert(group.visible&&group.children.every(o=>ready.includes(o.material)));
  }
});

test('the arcade keeps the east sidewalk and guest routes open under a solid roof',()=>{
  const {columns,support,x,z,half,base,top}=pavilion;
  const solids=[];
  pavilionSolids((x,z,w,d,h,b=0)=>solids.push({l:x-w/2,r:x+w/2,t:z-d/2,f:z+d/2,h,b}));
  const all=solids.slice();
  arcadePlan((x,z,w,d,h,b=0)=>all.push({l:x-w/2,r:x+w/2,t:z-d/2,f:z+d/2,h,b}));
  const stored=JSON.parse(readFileSync(new URL('../Content/City/PortSol.json',import.meta.url))).solids;
  assert.deepEqual(stored.slice(-all.length),JSON.parse(JSON.stringify(all,(_,n)=>typeof n==='number'?Math.round(n*1e4)/1e4:n)));
  assert(solids.every(b=>b.l>10.5));
  for(const world of [city(false),city(true)]){
    assert.deepEqual(world.solids.slice(-all.length),all);
    // The existing hydrant at (13.5,-21.5) narrows the south entrance.
    // Verify a continuous path around its west side and beneath both eaves.
    for(let at=-44;at<=-20;at+=.125){
      assert(clear(world,12.62,at,.49));
      if(at<=-22.25)assert(clear(world,13.08,at,.49));
    }
    for(const at of columns){
      assert(!clear(world,support,at,.25));
      assert(clear(world,support-1.1,at,.31));
    }
    assert(Math.abs(sceneRay(world,[13.1,1,z],[0,1,0],15)-(base-1))<.001);
    assert(clear(world,x,z-half,.37,top));
    assert(!clear(world,x,z+half,.37,top));
    for(const p of guests)for(let time=0;time<63;time+=.25){
      const [px,pz]=promenadeAt(p,time);
      if(px<10||px>23||pz< -44||pz> -21)continue;
      assert(columns.every(at=>Math.hypot(px-support,pz-at)>1.06))
    }
  }
});

test('the pavilion keeps identical eaves, light positions and column feet at both detail levels',()=>{
  const {x,radius:r,z,half}=pavilion;
  for(const mobile of [true,false]){
    const layers=pavilionMeshes(mobile,false);
    assert.deepEqual(layers.map(([key])=>key),['coralHall','coralLight']);
    let triangles=0;
    for(const [key,g] of layers){
      triangles+=g.index.count/3;
      for(const attribute of Object.values(g.attributes))assert(attribute.array.every(Number.isFinite));
      g.computeBoundingBox();
      const {min,max}=g.boundingBox;
      assert(Math.abs(min.x-(x-r))<.03);
      assert(Math.abs(max.z-(z+half+r))<.06);
      assert(Math.abs(min.z-(z-half-r))<.06);
      if(key==='coralHall'){
        assert(Math.abs(min.y)<.001);
        assert(Math.abs(max.y-10.44)<.001)
      }
      const {normal}=g.attributes;
      for(let j=0;j<normal.count;j++)assert(Math.abs(1-Math.hypot(normal.getX(j),normal.getY(j),normal.getZ(j)))<.001);
    }
    assert(triangles<(mobile?6100:11600));
  }
});

test('pavilion finishes remain constant per triangle and bottles retain necks on the compact mesh',()=>{
  for(const mobile of [true,false]){
    const [[,hall]]=pavilionMeshes(mobile);
    const {uv,position}=hall.attributes,colors=new Set(),bottles=new Set();
    const a=hall.index.array;
    for(let j=0;j<a.length;j+=3){
      const kind=uv.getX(a[j]);
      assert(kind===uv.getX(a[j+1])&&kind===uv.getX(a[j+2]));
      colors.add(kind);
    }
    assert.deepEqual([...colors].sort(),[0,1,2,3,4,5,6]);
    let shoulder=0,neck=0;
    for(let i=0;i<uv.count;i++){
      const y=uv.getY(i);
      assert(y>=-1e-5&&y<=1.00001);
      if(uv.getX(i)!==5)continue;
      const offset=cafe.rear[0]-cafe.rear[2]*.5+.132-position.getX(i);
      if(mobile)assert(offset>=-1e-5);
      if(y<.7)shoulder=Math.max(shoulder,offset);
      if(y>.74)neck=Math.max(neck,offset);
      if(y===0)bottles.add(position.getZ(i).toFixed(3));
    }
    assert(bottles.size>50&&neck>.015&&shoulder>neck*2.1);
  }
});

test('rear shelving, brass rails, lamps and sign stay behind the service aisle collision face',()=>{
  const [x,z,w,d]=cafe.rear,front=x-w/2;
  for(const mobile of [false,true]){
    const shell=new Map(pavilionMeshes(mobile,false));
    for(const [name,g] of pavilionMeshes(mobile)){
      const p=g.attributes.position;
      let near=Infinity,points=0;
      // Only the added furniture. The ceiling lamps hang over the aisle.
      for(let i=shell.get(name).attributes.position.count;i<p.count;i++){
        if(p.getX(i)<20.2+.001||Math.abs(p.getZ(i)-z)>d/2)continue;
        near=Math.min(near,p.getX(i));points++;
      }
      assert(points>100&&near>=front&&near<front+.05,name+' cabinet extents '+near);
    }
  }
});

test('the east cafe leaves a continuous sidewalk and service route, with seating at table height',()=>{
  const w=city(true), {z}=pavilion;
  for(let v=-44;v<=-19.5;v+=.075)assert(clear(w,16.86,v,.53));
  for(let v=z-7;v<z+7;v+=.05)assert(clear(w,20.84,v,.46));
  for(const [x,at] of [cafe.counter,cafe.rear])assert(!clear(w,x,at,.31));
  assert.equal(cafeGuests.length,12);
  assert.equal(cafeGuests.filter(g=>g.path===-3).length,6);
  for(const [i,p] of cafeGuests.entries()){
    for(const other of cafeGuests.slice(i+1))assert(Math.hypot(other.x-p.x,other.z-p.z)>.81);
    if(p.path===-3){
      const booth=cafe.booths.find(b=>Math.abs(b.z-p.z)<.82);
      assert(booth&&Math.abs(booth.x-p.x)<.63);
      assert(Math.abs((booth.z-p.z)*Math.sign(Math.cos(p.a))-.79)<1e-5);
      assert(!clear(w,p.x,p.z,.14));
      assert.equal(p.y,.086);
    }else assert(clear(w,p.x,p.z,.36));
  }
});

test('cafe furnishings share the original two material batches and both levels keep all table lights',()=>{
  for(const mobile of [true,false]){
    const rendered=pavilionMeshes(mobile);
    assert.deepEqual(rendered.map(([id])=>id),['coralHall','coralLight']);
    assert(rendered.reduce((n,[,g])=>n+g.index.count/3,0)<(mobile?12000:33000));
    for(const [,geo] of rendered){
      const {position,normal}=geo.attributes;
      assert(geo.index.array.every(i=>i<position.count));
      for(const a of Object.values(geo.attributes))assert(a.array.every(Number.isFinite));
      for(let j=0;j<position.count;j++)assert(Math.abs(1-Math.hypot(normal.getX(j),normal.getY(j),normal.getZ(j)))<.001);
    }
    const lamps=rendered[1][1].attributes.position;
    for(const q of cafe.booths){
      let points=0;
      for(let j=0;j<lamps.count;j++)
        if(Math.hypot(lamps.getX(j)-q.x,lamps.getZ(j)-q.z)<.075&&Math.abs(lamps.getY(j)-1.017)<.09)points++;
      assert(points>=16);
    }
  }
});

test('both café meshes retain every plate rim, icing layer, fruit pair, cup lip and fork',()=>{
  for(const mobile of [true,false]){
    const [[,hall]]=pavilionMeshes(mobile);
    const p=hall.attributes.position;
    for(const {x,z} of cafe.booths)for(const side of [-1,1]){
      const details=new Set(),px=x+side*.573;
      for(let i=0;i<p.count;i++){
        const dx=(p.getX(i)-px)*side,dz=(p.getZ(i)-z)*side,y=p.getY(i);
        const r=Math.hypot(dx,dz);
        if(Math.abs(y-.879)<1e-5&&Math.abs(r-.142)<1e-5)details.add('rim');
        if(Math.abs(y-.942)<1e-5&&Math.abs(r-.075)<1e-5)details.add('icing');
        if(Math.abs(y-.969)<1e-5&&r<.034)details.add(dx>0?'left':'right');
        if(Math.abs(y-.999)<1e-5&&Math.abs(Math.hypot(dx+.207,dz+.164)-.05)<1e-5)details.add('cup');
        if(Math.abs(y-.874)<1e-5&&Math.abs(dx-.214)<.016&&Math.abs(dz+.073)<.015)details.add('fork');
      }
      assert.deepEqual([...details].sort(),['cup','fork','icing','left','right','rim']);
    }
  }
});
