import test from 'node:test';
import assert from 'node:assert/strict';
import {city,rng} from '../Match/public/city.mjs';
import {promontories,quayPalms} from '../Match/public/quay-plan.mjs';
import {westQuay,peninsulaLot,residences} from '../Match/public/west-quay.mjs';
import {LIGHT,GLAZING} from '../Match/public/facades.mjs';
import {waterfront,harborLot} from '../Match/public/harbor.mjs';

test('all waterfront lobbies and planted edges bear on the curved sea walls',()=>{
  const onShore=(x,z)=>promontories.some(([a,b,w,d])=>Math.hypot((x-a)/w,(z-b)/d)<.98);
  for(const [x,z,w,d,,yaw] of residences){
    for(const u of [-w/2-4,w/2+4])for(const v of [-d/2-4,d/2+4])
      assert(onShore(x+u*Math.cos(yaw)+v*Math.sin(yaw),z+v*Math.cos(yaw)-u*Math.sin(yaw)));
  }
  const palms=quayPalms(rng(89526)),world=city(true);
  for(const [x,z,h] of palms){
    if(x<-300)assert(onShore(x,z));
    else assert(Math.hypot((x+170)/40,(z-1120)/32)<.95);
    assert(world.palms.some(row=>row[0]===x&&row[1]===z&&row[2]===h));
  }
});
test('distant shore retains every roof, beacon and lit crown within the streaming bounds',()=>{
  const lot=peninsulaLot();
  const plan=far=>{
    const pieces=[];
    westQuay(lot,(...p)=>{
      const [x,y,z,w,h,d]=p;
      assert([x,y,z,w,h,d].every(Number.isFinite)&&Math.min(w,h,d)>0);
      assert(Math.abs(x)<=lot.w/2&&Math.abs(z)<=lot.d/2&&y+h/2<=lot.h);
      pieces.push(p);
    },far);
    return pieces;
  };
  const near=plan(false),far=plan(true);
  assert(far.length<.6*near.length&&near.length<900);
  const silhouette=p=>p[1]>7&&!(p[7]===GLAZING&&p[4]<1); // thin balcony glass fades
  assert.deepEqual(near.filter(silhouette),far.filter(silhouette));
  const crowns=near.filter(p=>p[7]===LIGHT&&p[3]>10);
  assert.equal(crowns.length,residences.length);
  assert(new Set(crowns.map(p=>p[1])).size>=10);
});
test('mooring arms have staggered lengths, lit sailboat masts and a clear navigation channel',()=>{
  const lot=harborLot(),parts=[];
  waterfront(lot,(x,y,z,...p)=>parts.push([x,y,z+lot.z,...p]));
  const docks=parts.filter(p=>p[3]===3&&p[4]===1.52);
  assert.equal(new Set(docks.map(p=>p[5])).size,3);
  const masts=parts.filter(p=>p[0]<-10&&p[0]>-130&&p[2]>1064&&p[2]<1190&&p[7]===LIGHT&&p[1]>6);
  assert(masts.length>7);
  assert(new Set(masts.map(p=>p[1])).size===masts.length);
  assert(Math.max(...masts.map(p=>p[2]))<1190);
});

test('the far marina keeps each hull on the same berth at the same scale and heading',()=>{
  const lot=harborLot(),close=[],distant=[];
  waterfront(lot,(...r)=>{if(r[10]&&Math.abs(r[3]/r[5]-11.72/3.59)<1e-6)close.push(r)});
  waterfront(lot,()=>{},true,(...r)=>{if(Math.abs(r[3]/r[5]-11.72/3.31)<1e-6)distant.push(r)});
  assert(close.length>30&&close.length===distant.length);
  close.forEach(([x,y,z,w,,,,,yaw],i)=>{
    const [u,,v,a,,,,,bearing]=distant[i];
    assert.equal(yaw,bearing);assert.equal(w,a);
    assert(Math.abs(x-u-.33*w/11.72*Math.cos(yaw))<1e-6);
    assert(Math.abs(z-v+.33*w/11.72*Math.sin(yaw))<1e-6);
  });
});
