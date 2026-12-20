import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Vector3} from '../Match/public/lib/three.js';
import {shoulderView,placeShoulder} from '../Match/public/shoulder.mjs';
import {rearOptics} from '../Match/public/rear-lens.mjs';
import {city} from '../Match/public/city.mjs';
import {sceneRay,EYE} from '../Match/public/sim.mjs';

test('a pillar can obstruct the wider shoulder path even after the first rear sweep',()=>{
  const a=-1.405,p=.396;
  const right=new Vector3(Math.cos(a),0,Math.sin(a));
  const view=shoulderView(a,p,990/1238,0,0),paths=[];
  const arm=placeShoulder(view,(dir,len)=>{
    assert(Math.abs(dir.length()-1)<1e-8);
    paths.push(dir.clone().multiplyScalar(len));
    return paths.length===1?.82:.46
  });
  assert.equal(paths.length,2);
  assert(Math.abs(paths[1].dot(right)-paths[0].dot(right)-.38)<1e-6);
  assert(Math.abs(arm.travel-.30)<1e-6);
  assert(arm.direction.distanceTo(paths[1].normalize())<1e-7);
});
test('narrow shoulder clears the counter path and keeps the open curb composition and zoom',()=>{
  const w=city(true),a=-1.405,p=.396,right=new Vector3(Math.cos(a),0,Math.sin(a));
  for(const aspect of [.6,990/1238,1.05,1.32,16/9]){
    const view=shoulderView(a,p,aspect,0,0);
    const place=(x,z,frame=view)=>{
      const clip=(d,t)=>sceneRay(w,[x,EYE,z],d.toArray(),t);
      const result=placeShoulder(frame,clip);
      assert(clip(result.direction,result.travel+2)-result.travel>.149);
      return result.direction.clone().multiplyScalar(result.travel)
    };
    assert(place(10.1,-31.6).distanceTo(view.offset)<1e-6);
    for(let i=0;i<31;i++){
      const pt=-31.6-i*.055,goal=place(20.85,pt);
      const unshifted=place(20.85,pt,{...view,sideX:0,sideZ:0});
      if(aspect<=.81)assert(goal.dot(right)>unshifted.dot(right)+.09);
      if(aspect>=1.32)assert(goal.distanceTo(unshifted)<1e-7);
    }
    const zoom=shoulderView(a,p,aspect,0,1);
    assert.equal(Math.hypot(zoom.sideX,zoom.sideZ),0);
  }
});
test('each detailed rear optic covers its measured panel and the two clients share the equations',()=>{
  const shader=fs.readFileSync('Tools/UnrealMaterials.py','utf8');
  const web=fs.readFileSync('Match/public/motors.mjs','utf8');
  assert(shader.includes('cafe_fragment("rearOptics","rear-lens.mjs")'));
  assert(web.includes('${rearOptics}'));
  assert(rearOptics.includes('brake')&&rearOptics.includes('rangeM'));
  for(const [slot,localX,localY] of [[9,.42,.57],[10,.477,.673],[11,.064,.954],[12,.041,.931]]){
    const parts=JSON.parse(fs.readFileSync('Content/City/motor'+slot+'.json'));
    const lamps=parts.filter(row=>['light_rear','lamp_red','red_lens','red'].includes(row[5]));
    assert(lamps.some(([,verts])=>[localX,localY].every((target,j)=>{
      const values=verts.filter((v,i)=>i%3===j+1).map(v=>Math.abs(v)*.01);
      return Math.min(...values)<=target&&target<=Math.max(...values)
    })),String(slot));
  }
});
