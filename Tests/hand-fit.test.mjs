import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../Match/public/lib/three.js';
import {GLTFLoader} from '../Match/public/lib/GLTFLoader.js';
import {newBody,pose,poseHands,rest} from '../Match/public/actors.mjs';
import {blaster,breakerRim} from '../Match/public/objects.mjs';
import {cameraSleeves} from '../Match/public/cast.mjs';
import {frameView,braceBreaker} from '../Match/public/view-rig.mjs';
import {exchange} from '../Match/public/prop-motion.mjs';
import {magazinePose,carryMagazine,separateMagazine} from '../Match/public/carbine.mjs';
import {feel} from '../Match/public/handling.mjs';
import {gear,castNames} from '../Match/public/sim.mjs';

function character(geo=new T.BufferGeometry()){
  const body=newBody({geo,material:new T.MeshStandardMaterial()});
  body.rotation.y=Math.PI;
  return body
}
function compare(actual,expected,context){
  for(let j=0;j<16;j++)assert(Math.abs(actual.elements[j]-expected.elements[j])<1e-6,context)
}
test('compact poses keep both forearms outside the street cast shirts',()=>{
  const body=character(),bones=body.skeleton.bones;
  const local=k=>bones[k].position.clone().sub(bones[0].position)
    .applyQuaternion(bones[0].quaternion.clone().invert()).add(rest[0]);
  for(const slot of [0,9]){
    const gun=blaster(slot,new T.Group()).clone();
    for(const pitch of [-.91,-.64,-.30,0,.5]){
      pose(body,{gun,pitch});
      for(const j of [3,9]){
        const middle=local(j).lerp(local(j+1),.5);
        assert(middle.z>.12,gear[slot][0]+' forearm reaches the torso at '+pitch);
        assert(local(j+1).z>.20);
      }
    }
  }
});
test('both rigs keep their own contacts across movement, aim and reloads',()=>{
  const first=character(),world=character();
  const moves=[{}, {pitch:1.08,speed:7,phase:2.4,strafe:-1,recoil:.7},
    {pitch:-.99,jump:true,vy:-7,air:.56}, {pitch:.47,slide:true,duck:1},
    {speed:2,duck:1,land:.8,phase:4,hurt:.55,critical:true,side:-1}];
  for(const [slot,[name]] of gear.entries()){
    const gun=blaster(slot,new T.Group()).clone();
    const hand=k=>first.skeleton.bones[k].matrixWorld;
    poseHands(first,0,false,slot);first.updateMatrixWorld(true);
    const fixed=hand(4).clone(),start=hand(10).clone();
    const worldPath=[];
    for(const move of moves){
      let previous;
      for(let tick=0;tick<=40;tick++){
        const load=tick/40;
        poseHands(first,load,false,slot,tick/40);
        pose(world,{gun,load,...move});
        first.updateMatrixWorld(true);world.updateMatrixWorld(true);gun.updateMatrixWorld(true);
        const inverse=gun.matrixWorld.clone().invert();
        compare(hand(4),fixed,name+' primary hand slipped');
        const wrists=[4,10].map(k=>new T.Matrix4().multiplyMatrices(inverse,world.skeleton.bones[k].matrixWorld));
        if(!worldPath[tick])worldPath[tick]=wrists;
        compare(wrists[0],worldPath[0][0],name+' world primary hand slipped');
        compare(wrists[1],worldPath[tick][1],name+' world support hand slipped');
        if(tick===0){
          poseHands(first,0,false,slot,1);first.updateMatrixWorld(true);
          compare(hand(4),fixed,name+' moved primary hand during aim');
          compare(hand(10),start,name+' moved support hand during aim')
        }
        const joints=[first,world].flatMap(b=>[2,3,4,8,9,10].map(k=>b.skeleton.bones[k].quaternion.clone()));
        if(previous)joints.forEach((q,i)=>assert(q.angleTo(previous[i])<.32,name+' arm flipped at '+load));
        previous=joints
      }
      assert(new T.Vector3().setFromMatrixPosition(hand(10)).distanceTo(new T.Vector3().setFromMatrixPosition(start))>.08);
      poseHands(first,0,false,slot);first.updateMatrixWorld(true);
      compare(hand(10),start,name+' failed to return after reload')
    }
  }
});

// Load the shipped triangles and skinning without needing a DOM or texture decoder.
async function model(path){
  const f=readFileSync(new URL('../Match/public/art/'+path+'.glb',import.meta.url));
  const loader=new GLTFLoader().register(()=>({name:'shapeOnly',loadMaterial:async()=>new T.MeshStandardMaterial()}));
  return (await loader.parseAsync(f.buffer.slice(f.byteOffset,f.byteOffset+f.length),'')).scene
}
// Split the surface into boxes so testing hundreds of glove vertices against
// every character and prop combination stays cheap enough for the unit suite.
function surface(items){
  const box=new T.Box3();
  for(const t of items)box.expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c);
  box.expandByScalar(.005);
  if(items.length<=12)return {items,box};
  const size=box.getSize(new T.Vector3()),axis=size.x>size.y&&size.x>size.z?'x':size.y>size.z?'y':'z';
  items.sort((a,b)=>a.center[axis]-b.center[axis]);
  const mid=items.length>>1;
  return {box,left:surface(items.slice(0,mid)),right:surface(items.slice(mid))}
}
const scratch=new T.Vector3();
function touches(node,p){
  if(!node.box.containsPoint(p))return false;
  if(node.items)return node.items.some(t=>t.closestPointToPoint(p,scratch).distanceToSquared(p)<.005**2);
  return touches(node.left,p)||touches(node.right,p)
}
function triangles(root){
  const items=[];
  root.updateMatrixWorld(true);
  root.traverse(o=>{
    if(!o.isMesh)return;
    const g=o.geometry;
    const vertex=j=>new T.Vector3().fromBufferAttribute(g.attributes.position,g.index.getX(j)).applyMatrix4(o.matrixWorld);
    for(let j=0;j<g.index.count;j+=3){
      const t=new T.Triangle(vertex(j),vertex(j+1),vertex(j+2));
      if(!t.getArea())continue;
      t.center=t.getMidpoint(new T.Vector3());items.push(t)
    }
  });
  return surface(items)
}
for(const prefix of ['','mobile/'])test('both gloves touch every '+(prefix?'mobile':'desktop')+' model on all characters',async()=>{
  const cast=await Promise.all(castNames.map(async(_,i)=>{
    const geo=(await model(prefix+'cast'+i)).children[0].geometry;
    return [character(geo),character(cameraSleeves(geo))]
  }));
  for(const [slot,[name]] of gear.entries()){
    const source=blaster(slot,await model(prefix+'kit'+slot)),tree=triangles(source);
    for(const [i,pair] of cast.entries())for(const [first,body] of pair.entries()){
      if(first)poseHands(body,0,false,slot);
      else {
        body.position.set(0,0,0);body.rotation.set(0,Math.PI,0);body.updateMatrix();
        const gun=source.clone();
        pose(body,{gun});gun.updateMatrixWorld(true);
        body.applyMatrix4(gun.matrixWorld.clone().invert())
      }
      body.updateMatrixWorld(true);
      const position=body.geometry.attributes.position,point=new T.Vector3();
      const count=[0,0],hits=[0,0];
      for(let j=0;j<position.count;j++){
        const x=position.getX(j),side=x<0?0:1;
        if(Math.abs(x)<.763)continue; // Beyond the sleeve and blended wrist vertices.
        body.getVertexPosition(j,point).applyMatrix4(body.matrixWorld);
        count[side]++;
        if(touches(tree,point))hits[side]++
      }
      for(const side of [0,1])assert(hits[side]/count[side]>.04,castNames[i]+(first?' camera':' world')+' hand '+side+' misses '+name)
    }
  }
});

for(const prefix of ['','mobile/'])test('Tempest magazine stays in the support palm across all '+(prefix?'mobile':'desktop')+' sleeves',async()=>{
  const template=blaster(1,await model(prefix+'kit1')),view=template.clone();
  const whole=template.children[0].children[0].geometry;
  const magazine=separateMagazine(view);
  assert(magazine);
  const fixed=view.children[0].children[0].geometry.index.array;
  const loose=magazine.children[0].children[0].geometry.index.array;
  assert.equal(loose.length,prefix?1698:2760);
  const first=whole.index.array.indexOf(loose[0]);
  assert.deepEqual([...fixed.subarray(0,first),...loose,...fixed.subarray(first)],[...whole.index.array]);
  assert.equal(template.children.length,1);
  assert.equal(separateMagazine(view),null);
  for(const i of castNames.keys()){
    const body=character(cameraSleeves((await model(prefix+'cast'+i)).children[0].geometry));
    const pos=body.geometry.attributes.position,point=new T.Vector3();
    let grip;
    for(const t of [.22,.305,.41,.49,.6,.688,.745]){
      const pose=magazinePose(t);
      poseHands(body,pose.reach,false,1);carryMagazine(body,magazine,pose);
      body.updateMatrixWorld(true);
      const fixedHand=body.skeleton.bones[4].matrixWorld;
      if(grip)compare(fixedHand,grip,'firing hand drifted');else grip=fixedHand.clone();
      const tree=triangles(magazine);
      let hits=0,total=0;
      for(let j=0;j<pos.count;j++){
        if(pos.getX(j)<.763)continue;
        body.getVertexPosition(j,point).applyMatrix4(body.matrixWorld);
        total++;if(touches(tree,point))hits++
      }
      assert(hits/total>.04,castNames[i]+' missed magazine at '+t+' ('+hits+'/'+total+')')
    }
  }
});

for(const prefix of ['','mobile/'])test('Breaker rim and front sight clear the reticle throughout aimed recoil on '+(prefix?'mobile':'desktop'),async()=>{
  const frame=new T.Group(),gun=blaster(3,await model(prefix+'kit3'));
  frame.add(gun);frame.updateMatrixWorld(true);
  const mesh=gun.children[0].children[0],position=mesh.geometry.attributes.position;
  const point=new T.Vector3(),rim=new T.Box3();
  for(let j=0;j<position.count;j++){
    point.fromBufferAttribute(position,j).applyMatrix4(mesh.matrixWorld);
    if(point.y>-.012&&point.z<-.69115)rim.expandByPoint(point)
  }
  assert(!rim.isEmpty()&&rim.getCenter(point).distanceTo(new T.Vector3(...breakerRim))<.0002);
  for(const aspect of [.51,.72,1.06,16/9])for(const ads of [.75,.9,1])for(let i=0;i<=8;i++){
    const slope=Math.tan((74-ads*14)*Math.min(1.36,Math.max(1,1.05/aspect))*Math.PI/360);
    frameView(frame,3,{ads,kick:i/8,nod:.0264*(1-ads),aspect});frame.updateMatrixWorld(true);
    for(let j=0;j<position.count;j++){
      point.fromBufferAttribute(position,j).applyMatrix4(mesh.matrixWorld);
      if(point.z<-.033)assert(point.y<.03*point.z*slope,'sight obscures target at '+[aspect,ads,i,j])
    }
  }
});

test('raised Breaker keeps the elbow under the pump across stride, turn and reverse',()=>{
  const frame=new T.Group(),body=character(),bones=body.skeleton.bones;
  frame.add(body);
  const aspect=16/9,slope=Math.tan(77.2*Math.PI/360);
  const x=p=>.5-p.x/(2*aspect*slope*p.z);
  for(const turn of [-.049,0,.049])for(let i=0;i<96;i++){
    const bob=i*Math.PI/48,stride=Math.sin(bob),nod=Math.sin(2*bob)*.0264;
    frameView(frame,3,{carry:{lift:1,turn},sprint:1,bob,nod,aspect});
    poseHands(body,0,false,3);
    braceBreaker(body,frame,1,aspect);
    frame.updateMatrixWorld(true);
    const wrist=bones[10].getWorldPosition(new T.Vector3()),elbow=bones[9].getWorldPosition(new T.Vector3());
    assert(Math.abs(frame.position.z+.329+.006*stride)<1e-6);
    assert(Math.abs(frame.position.x-.322-.012*stride)<1e-6);
    assert(x(elbow)>.62&&x(elbow)<x(wrist)&&x(wrist)<.73);
    assert(elbow.y<0&&wrist.y>0&&elbow.z<-.30);
    assert(Math.abs(elbow.distanceTo(wrist)-rest[9].distanceTo(rest[10]))<1e-6)
  }
});

for(const prefix of ['','mobile/'])test('Breaker keeps wrists fixed, sleeve cuts hidden and sightline open on '+(prefix?'mobile':'desktop'),async()=>{
  const frame=new T.Group(),gun=blaster(3,await model(prefix+'kit3'));
  frame.add(gun);
  const mesh=gun.children[0].children[0],point=new T.Vector3();
  for(const look of castNames.keys()){
    const body=character(cameraSleeves((await model(prefix+'cast'+look)).children[0].geometry));
    frame.add(body);
    const pos=body.geometry.attributes.position,bones=body.skeleton.bones;
    const lengths=()=>[3,4,9,10].map(j=>bones[j].position.distanceTo(bones[j-1].position));
    for(const aspect of [.51,.72,1.06,1.25,1.44,1.6,16/9,2.16])for(let i=0;i<=10;i++)for(const turn of [-.049,.049]){
      const slope=Math.tan(77.2*Math.min(1.36,Math.max(1,1.05/aspect))*Math.PI/360);
      const lift=i/10,bob=i+turn*30,nod=Math.sin(2*bob)*.0264;
      frameView(frame,3,{carry:{lift,turn},sprint:1,bob,nod,aspect});
      poseHands(body,0,false,3);
      const start=lengths();
      const hands=[4,10].map(k=>{bones[k].updateMatrix();return bones[k].matrix.clone()});
      braceBreaker(body,frame,lift,aspect);
      frame.updateMatrixWorld(true);
      for(const [n,k] of [4,10].entries())compare(bones[k].matrix,hands[n],'wrist lost contact');
      lengths().forEach((L,k)=>assert(Math.abs(L-start[k])<1e-6));
      for(let j=0;j<pos.count;j+=4){
        body.getVertexPosition(j,point).applyMatrix4(body.matrixWorld);
        if(point.z>-.033)continue;
        const x=point.x/(-point.z*slope),y=point.y/(-point.z*slope);
        assert(x*x+y*y>.015**2,'forearm covers reticle');
        if(Math.abs(pos.getX(j))<.19)assert(Math.max(Math.abs(x/aspect),Math.abs(y))>1,'visible sleeve edge')
      }
      const vertices=mesh.geometry.attributes.position;
      for(let j=0;j<vertices.count;j+=19){
        point.fromBufferAttribute(vertices,j).applyMatrix4(mesh.matrixWorld);
        if(point.z<-.033)assert(Math.hypot(point.x,point.y)>-.015*point.z*slope,'barrel covers reticle')
      }
    }
    frame.remove(body)
  }
});

test('the arm cut stays out of frame and the gloves clear the reticle',async()=>{
  const geo=(await model('cast0')).children[0].geometry;
  const body=character(cameraSleeves(geo)),frame=new T.Group(),p=new T.Vector3();
  const position=body.geometry.attributes.position;
  frame.add(body);
  for(const [slot,[name]] of gear.entries()){
    const stages=Array.from({length:11},(_,i)=>[0,Math.sin(i*Math.PI/10),0,0,exchange({gun:slot,load:100-10*i,loadSpan:100})]);
    for(const [ads,tilt,sprint,kick,clip] of [[0,0,0,0],[1,0,0,0],[.5,0,0,0],[0,.5,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1],[1,0,0,1],...stages]){
      if(ads===1&&slot===8)continue; // Dedicated scope overlay.
      for(const aspect of [16/9,.51,1.06]){
        poseHands(body,clip?.hand??tilt,false,slot,ads);
        frameView(frame,slot,{ads,tilt,sprint,kick,aspect,clip});
        if(slot===1&&clip&&tilt>.99)assert(frame.rotation.x>.35,'carbine must lift during the exchange');
        frame.updateMatrixWorld(true);
        const fov=(74+8*sprint-ads*feel(slot).zoom)*Math.min(1.36,Math.max(1,1.05/aspect));
        const slope=Math.tan(fov*Math.PI/360);
        for(let j=0;j<position.count;j+=3){
          body.getVertexPosition(j,p).applyMatrix4(body.matrixWorld);
          if(p.z>-.033)continue;
          const x=p.x/(-p.z*slope),y=p.y/(-p.z*slope);
          assert(x*x+y*y>.015**2,name+' blocks the reticle');
          if(Math.abs(position.getX(j))<.19)assert(Math.max(Math.abs(x/aspect),Math.abs(y))>1,name+' has a visible sleeve edge')
        }
      }
    }
  }
});
