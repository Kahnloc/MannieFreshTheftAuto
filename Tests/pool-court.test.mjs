import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../Match/public/lib/three.js';
import {city} from '../Match/public/city.mjs';
import {pavilionMeshes} from '../Match/public/pavilion.mjs';
import {poolCourt,courtFootprints} from '../Match/public/pavilion-plan.mjs';
import {visiblePlants} from '../Match/public/plant-visibility.mjs';
import {routes,routePoint,circumference} from '../Match/public/promenade.mjs';

test('the reflecting basin is away from the walking loops and all three clients use the same step heights',()=>{
  const client=city(true),server=city(false),native=JSON.parse(fs.readFileSync('Content/City/PortSol.json'));
  const {x,z,w,d,lip,bed}=poolCourt;
  const bounds=[];
  courtFootprints((u,v,a,c,h,b=0)=>bounds.push({l:u-a/2,r:u+a/2,t:v-c/2,f:v+c/2,h,b}));
  assert.equal(bounds.length,5);
  for(const part of bounds){
    for(const world of [client,server,native])assert(world.solids.some(
      item=>Object.keys(part).every(key=>Math.abs(item[key]-part[key])<1e-4)));
    assert(part.h<=lip&&[0,bed].includes(part.b));
  }
  const clearance=(u,v)=>Math.hypot(Math.max(0,Math.abs(x-u)-w/2),Math.max(0,Math.abs(z-v)-d/2));
  for(const r of routes)for(let s=0;s<circumference(r);s+=.1)assert(clearance(...routePoint(r,s))>1);
  for(const [u,v] of [...server.spawns,...server.items,...server.pads,...server.refills])assert(clearance(u,v)>1);
});

test('both tiers render submerged tiles and the recessed lamps in two pavilion materials',()=>{
  for(const mobile of [false,true]){
    const old=pavilionMeshes(mobile,true,false),next=pavilionMeshes(mobile,true,true);
    assert.equal(next.length,2);
    let faces=0,water=0,bulbs=0;
    next.forEach(([name,g],i)=>{
      assert.equal(name,old[i][0]);
      faces+=(g.index.count-old[i][1].index.count)/3;
      const {position:p,uv}=g.attributes;
      for(let v=old[i][1].attributes.position.count;v<p.count;v++){
        const x=p.getX(v),y=p.getY(v),z=p.getZ(v);
        assert(Math.abs(x-poolCourt.x)<=poolCourt.w*.5+.05);
        assert(Math.abs(z-poolCourt.z)<=poolCourt.d*.5+.05);
        assert(y>-.001&&y<=poolCourt.lip+.001);
        if(uv.getX(v)===7){
          assert(y>=poolCourt.bed-.001&&y<poolCourt.lip);
          water++;
        }
        if(name==='coralLight'&&y<.54)bulbs++;
      }
    });
    assert(water>0&&bulbs>0&&faces<2300);
  }
});

test('moving street props keep the right transform when bounds leave and re-enter frame or shadows refresh',()=>{
  const mesh=new T.InstancedMesh(new T.BoxGeometry(1,2,1),new T.MeshBasicMaterial(),4);
  mesh.castShadow=true;
  const view={intersectsSphere:b=>b.center.x-b.radius<4};
  const table=visiblePlants(mesh),read=new T.Matrix4(),scratch=new T.Matrix4();
  const active=()=>Array.from({length:mesh.count},(_,i)=>{mesh.getMatrixAt(i,read);return read.elements[12]});
  const original=[0,10,2,3].map(x=>new T.Matrix4().makeTranslation(x,0,0));
  original.forEach(m=>table.add(m));
  table.draw(view,false);assert.deepEqual(active(),[0,2,3]);
  table.move(0,scratch.makeTranslation(8,0,0));
  table.move(1,scratch.makeTranslation(1,0,0));
  table.draw(view,false);assert.deepEqual(active(),[1,2,3]);
  table.move(1,scratch.makeTranslation(-3,0,0));
  table.draw(view,false);assert.deepEqual(active(),[-3,2,3]);
  table.draw(view,true);assert.deepEqual(active(),[8,-3,2,3]);
  table.reset();original.forEach(m=>table.add(m));
  table.draw(view,false);assert.deepEqual(active(),[0,2,3]);
  const version=mesh.instanceMatrix.version;
  table.draw(view,false);assert.equal(mesh.instanceMatrix.version,version);
});
