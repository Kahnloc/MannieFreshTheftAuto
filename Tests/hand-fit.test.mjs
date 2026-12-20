import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../Match/public/lib/three.js';
import {GLTFLoader} from '../Match/public/lib/GLTFLoader.js';
import {newBody,pose,poseHands,rest} from '../Match/public/actors.mjs';
import {blaster} from '../Match/public/objects.mjs';
import {cameraSleeves} from '../Match/public/cast.mjs';
import {frameView} from '../Match/public/view-rig.mjs';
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

test('the arm cut stays out of frame and the gloves clear the reticle',async()=>{
  const geo=(await model('cast0')).children[0].geometry;
  const body=character(cameraSleeves(geo)),frame=new T.Group(),p=new T.Vector3();
  const position=body.geometry.attributes.position;
  frame.add(body);
  for(const [slot,[name]] of gear.entries()){
    for(const [ads,tilt,sprint,kick] of [[0,0,0,0],[1,0,0,0],[.5,0,0,0],[0,.5,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1],[1,0,0,1]]){
      if(ads===1&&slot===8)continue; // Dedicated scope overlay.
      for(const aspect of [16/9,.51,1.06]){
        poseHands(body,tilt,false,slot,ads);
        frameView(frame,slot,{ads,tilt,sprint,kick,aspect});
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
