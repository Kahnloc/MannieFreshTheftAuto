import fs from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from '../Match/public/lib/three.js';
import {newBody,pose} from '../Match/public/actors.mjs';
import {castNames,gear,look} from '../Match/public/sim.mjs';
import {PLAYER_SCALE} from '../Match/public/hit-rig.mjs';
import {shoulderView,placeShoulder} from '../Match/public/shoulder.mjs';
import {garmentLight} from '../Match/public/cast.mjs';
import {trafficZones,reflectedRooms,trafficShader} from '../Match/public/coachwork.mjs';
import {fullOutfit} from '../Tools/bake-sleeves.mjs';
import {poses,pitches,wornParts} from '../Tools/bake-looks.mjs';

test('shared materials explicitly supply each vector component to both shader compilers',()=>{
  // Python translates vec3 to float3. A scalar splat legal in GLSL can
  // silently select Unreal's default material when the game is launched.
  for(const code of [garmentLight,trafficZones,reflectedRooms]){
   const calls=[...code.matchAll(/\bvec([234])\(/g)];
   assert(calls.length>=3);
   for(const call of calls){
    let depth=1,count=1;
    for(let i=call.index+5;i<code.length&&depth;i++){
      const c=code[i];
      if(c==='(')depth++;
      if(c===')')depth--;
      if(c===','&&depth===1)count++;
    }
    assert.equal(count,Number(call[1]),code.slice(call.index,call.index+64))
   }
  }
});
test('nine vehicle scans supply the original UVs and local metres for the shared lamp masks',()=>{
  assert(trafficShader.includes(trafficZones));
  const city=JSON.parse(fs.readFileSync('Content/City/PortSol.json'));
  for(let i=0;i<9;i++){
    const model=i===3?'vector':'motor'+i;
    const parts=JSON.parse(fs.readFileSync('Content/City/'+model+'.json'));
    const [width,length,height]=city.fleet[i].slice(5,8);
    const [part]=parts;
    assert.equal(parts.length,i<7?2:1);
    assert.equal(parts.filter(s=>s[4]).length,1);
    if(i<7){
      const [,xyz,tri,uv,atlas,finish]=parts[1];
      assert.equal(xyz.length,12);
      assert.deepEqual(tri,[0,2,1,2,3,1]);
      assert.deepEqual([uv,atlas,finish],[[],'','registration']);
    }
    assert.equal(part[4],model+'.jpg');
    if(i!==3)assert.equal(part[5],'MAT_Motor');
    assert.equal(part[3].length*3,part[1].length*2);
    let front=0,back=0,top=0,edge=0;
    for(let j=0;j<part[1].length;j+=3){
      const p=[-part[1][j+1]*.01,part[1][j+2]*.01,part[1][j]*.01];
      front=Math.max(front,p[2]);back=Math.min(back,p[2]);
      top=Math.max(top,p[1]);edge=Math.max(edge,Math.abs(p[0]));
    }
    assert(front/length>.38&&back/length<-.38&&top/height>.9&&edge/width>.42,model);
  }
});

test('third-person camera keeps the player on the left, expands at a run and leaves room for the tower',()=>{
  for(const aspect of [16/9,844/390,796/729,.62])for(const yaw of [0,1.2,-1.456]){
    const pitch=.635,dir=new T.Vector3(...look(yaw,pitch));
    const atRest=shoulderView(yaw,pitch,aspect,0,0);
    const sprint=shoulderView(yaw,pitch,aspect,1,0);
    const close=shoulderView(yaw,pitch,aspect,1,1);
    assert(sprint.offset.length()>atRest.offset.length()&&atRest.offset.length()>close.offset.length());
    const camera=new T.PerspectiveCamera(atRest.vertical,aspect,.03,4600);
    camera.position.copy(atRest.offset);camera.position.y+=1.59*PLAYER_SCALE;
    camera.lookAt(dir.multiplyScalar(24).add(new T.Vector3(0,1.59*PLAYER_SCALE,0)));
    camera.updateMatrixWorld();
    const head=new T.Vector3(0,1.74*PLAYER_SCALE,0).project(camera);
    assert(head.x<-.18&&head.x>-.82&&Math.abs(head.y)<.32);
    if(yaw===-1.456){
      const roof=new T.Vector3(-21.5354-10.1,76,-39.5+34).project(camera);
      assert(roof.y<.97&&roof.y>.5)
    }
  }
});
test('upward portrait framing fades out on wide screens, at speed, overhead and on aim',()=>{
  const yaw=-1.405,pitch=.396,aspect=990/1238;
  const view=(w,s=0,a=0)=>shoulderView(yaw,pitch,w,s,a);
  const wide=view(16/9),low=view(aspect);
  assert(Math.abs(wide.offset.y-low.offset.y-.434)<1e-6);
  assert(Math.abs(low.down-.052)<1e-6);
  assert(1.59*PLAYER_SCALE+low.offset.y>.86);
  for(const w of [1.32,1.56,16/9,21/9])assert.equal(view(w).down,0);
  for(const p of [-1,.08,.635,1.37])assert.equal(shoulderView(yaw,p,aspect,0,0).down,0);
  for(let i=0;i<=100;i++){
    const t=i/100;
    for(const [s,a] of [[t,0],[0,t]]){
      const cam=view(aspect,s,a);
      assert(Math.abs(cam.offset.y-view(16/9,s,a).offset.y+.434*(1-t))<1e-6);
      assert(Math.abs(cam.down-.052*(1-t))<1e-6);
    }
  }
});
test('under cover the tall-screen camera rechecks the raised path, preserving the open view',()=>{
  const low=shoulderView(-1.405,.396,990/1238,0,0);
  const start=low.offset.clone();
  let calls=0;
  const open=placeShoulder(low,(_,len)=>{calls++;return len});
  assert.equal(calls,1);
  assert(open.direction.clone().multiplyScalar(open.travel).distanceTo(start)<1e-8);
  assert.equal(open.lowerAngle,low.down);
  const paths=[];
  const near=placeShoulder(low,(dir,len)=>{
    paths.push(dir.clone().multiplyScalar(len));
    return paths.length===1?.78:.64;
  });
  assert.equal(paths.length,2);
  assert(paths[0].distanceTo(start)<1e-8);
  assert(Math.abs(paths[1].y-start.y-low.drop)<1e-8);
  assert.equal(near.lowerAngle,0);
  assert.equal(near.travel,.48);
  assert(start.equals(low.offset));
  for(const frame of [shoulderView(-1,.396,16/9,0,0),shoulderView(-1,.396,.8,0,1)]){
    calls=0;
    placeShoulder(frame,()=>{calls++;return .75});
    assert.equal(calls,1)
  }
});
test('the six Unreal outfits preserve the source UVs, the scale and the browser joint motion',async()=>{
  const bytes=fs.readFileSync(new URL('../Content/City/Looks.bin',import.meta.url));
  let at=0;
  const read=()=>{at+=4;return bytes.readInt32LE(at-4)};
  const floats=n=>{const arr=new Float32Array(bytes.buffer,bytes.byteOffset+at,n);at+=4*n;return arr};
  const slots=gear.length+1;
  assert.deepEqual(Array.from({length:6},read),[0x31545343,6,slots,69,5,14]);
  assert(Math.abs(floats(1)[0]-PLAYER_SCALE)<1.e-6);
  const rigs=[];
  for(let i=0;i<castNames.length;i++){
    const src=await fullOutfit(i),parts=await wornParts(i);
    const geo=parts[0].geo,a=geo.attributes,n=src.attributes.position.count,m=src.index.count;
    const total=read(),indices=read();
    assert.equal(a.position.count,n);assert.equal(geo.index.count,m);
    assert.deepEqual(a.uv.array,src.attributes.uv.array);
    assert.deepEqual(a.skinIndex.array,src.attributes.skinIndex.array);
    assert.deepEqual(a.skinWeight.array,src.attributes.skinWeight.array);
    assert.deepEqual(parts.map(p=>p.code),i===1||i===5?[0,1,2,3]:[0]);
    assert.equal(parts.reduce((s,p)=>s+p.geo.attributes.position.count,0),total);
    assert.equal(parts.reduce((s,p)=>s+p.geo.index.count,0),indices);
    const points=floats(total*18);
    let folds=0;
    for(let j=0;j<n;j++){
      const start=j*18;
      const before=new T.Vector3().fromBufferAttribute(src.attributes.position,j);
      const after=new T.Vector3().fromBufferAttribute(a.position,j);
      const d=before.distanceTo(after);
      assert(d<.016);
      if(d>.0001){
        assert(Math.abs(before.x)<.195&&before.y>.94&&before.y<1.47&&before.z<-.08);
        folds++
      }
      assert.equal(points[start+6],a.uv.getX(j));
      assert.equal(points[start+7],a.uv.getY(j));
      const weights=points.subarray(start+14,start+18);
      assert(Math.abs(weights.reduce((a,b)=>a+b,0)-1)<.001);
      assert(points.subarray(start+10,start+14).every(b=>Number.isInteger(b)&&b>=0&&b<14))
    }
    assert(folds>110);
    for(let j=0;j<m;j++)assert.equal(read(),src.index.getX(j));
    let cursor=n;
    for(const {geo:extra,code} of parts.slice(1)){
      for(let j=0;j<extra.index.count;j++)assert.equal(read(),cursor+extra.index.getX(j));
      for(let j=0;j<extra.attributes.position.count;j++){
        const start=(cursor+j)*18,pt=new T.Vector3().fromBufferAttribute(extra.attributes.position,j);
        const rebuilt=new T.Vector3(-points[start+1],points[start+2],points[start]).multiplyScalar(.01);
        assert(rebuilt.distanceTo(pt)<.00001);
        assert(pt.y>.95&&pt.y<1.57&&Math.abs(pt.x)<.23);
        assert.equal(points[start+8],-code);
        assert.equal(points[start+10],0);assert.equal(points[start+14],1)
      }
      cursor+=extra.attributes.position.count
    }
    rigs.push({body:newBody({geo,material:new T.MeshStandardMaterial()}),points,n});
  }
  const palette=floats(slots*5*69*15*12);
  assert.equal(at,bytes.length);
  const grip=new T.Object3D(),sample=new T.Vector3();
  let checks=0;
  for(let s=0;s<slots;s++)for(const [j,pitch] of pitches.entries())for(const [k,options] of poses.entries()){
    const base=((s*5+j)*69+k)*180;
    const {body,n,points}=rigs[(s+j+k)%rigs.length];
    grip.userData.slot=s;grip.visible=s<gear.length;
    pose(body,{...options,pitch,gun:grip});body.updateMatrixWorld(true);body.skeleton.update();
    const socket=[-grip.position.z*100,grip.position.x*100,grip.position.y*100];
    for(let axis=0;axis<3;axis++)assert(Math.abs(palette[base+168+axis*4+3]-socket[axis])<.001);
    for(let v=(j*479+k*73+s*13)%1297;v<n;v+=1297){
      body.getVertexPosition(v,sample);const expected=[sample.z*100,-sample.x*100,sample.y*100];
      const p=v*18;
      for(let d=0;d<3;d++){
        let total=0;
        for(let i=0;i<4;i++){
          const t=base+points[p+10+i]*12+d*4;
          total+=points[p+14+i]*(palette[t]*points[p]+palette[t+1]*points[p+1]+palette[t+2]*points[p+2]+palette[t+3])
        }
        assert(Math.abs(expected[d]-total)<.001)
      }
      checks++
    }
  }
  assert(checks>60000)
});
