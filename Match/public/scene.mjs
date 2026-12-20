import * as T from './lib/three.js';
import {GLTFLoader} from './lib/GLTFLoader.js';
import {signs,trafficLights} from './streets.mjs';
import {rollVehicle,vehicleImpact,releaseVehicle,trafficPreview} from './motors.mjs';
import {bikePose,chassis} from './vehicle-dynamics.mjs';
import {facing,recovery} from './crashes.mjs';
import {tyreTracks} from './drive-feedback.mjs';
import {gesture,exchange} from './prop-motion.mjs';
import {separateMagazine,magazineClock,carryMagazine} from './carbine.mjs';
import {cometClock,cometRound,carryComet} from './comet-motion.mjs';
import {actionEffects} from './effects.mjs';
import {blaster,piece,propSizes,fit,detailFinish} from './objects.mjs';
import {feel,aimView,reloadCycle,arcGuide} from './handling.mjs';
import {frameView,breakerMotion,braceBreaker} from './view-rig.mjs';
import {orb,worldOrbs,drawRefills} from './orbs.mjs';
import {roadside} from './roadside.mjs';
import {electrify,releaseCharge} from './charge.mjs';
import {shoulderView,placeShoulder} from './shoulder.mjs';
import {springFX} from './style-runner.mjs';
import {poseParams,PLAYER_SCALE} from './hit-rig.mjs';
import {newBody,pose,poseHands} from './actors.mjs';
import {wardrobe} from './cast.mjs';
import {promenade} from './promenade.mjs';
import {addPavilion} from './pavilion.mjs';
import {headland} from './headland.mjs';
import {eastShoreMeshes,beachFrontMeshes} from './east-shore.mjs';
import {canalShore} from './keys.mjs';
import {quayGardens} from './quay-gardens.mjs';
import {outerBank} from './outer-bank.mjs';
import {terrace} from './terrace.mjs';
import {plaza} from './plaza.mjs';
import {strand} from './strand.mjs';
import {clubScene} from './roof-club.mjs';
import {optics} from './optics.mjs';
import {streetLighting} from './coastal-light.mjs';
import {prepareSurfaces,preparePasses,prepareDamageDraw,prepareBindings} from './surface-loading.mjs';
import {trafficLighting} from './traffic-lighting.mjs';
import {distantTraffic} from './traffic-distance.mjs';
import {MobileResolution,mobileRatio,webkitViewport} from './mobile-render.mjs';
import {architecture as skyline} from './architecture.mjs';
import {interiors} from './interiors.mjs';
import {architecture,daylight,streetProps} from './environment.mjs';
import {fleet,clamp,isBike} from './city.mjs';
import {EYE,height,gear,sceneRay,look,wrap,playerRay,carRay,eye,castNames} from './sim.mjs';
const V=T.Vector3,B=new T.BoxGeometry(),loader=new GLTFLoader();
function painted(draw,w=512,h=256){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;draw(canvas.getContext('2d'),w,h);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex
}
// In shoulder view the camera looks past the avatar. Project the real line
// of fire onto the screen so a nearby obstruction never pulls the camera.
export function aimPoint(world,player,people,cars,dir){
  const o=[player.x,eye(player),player.z],d=dir.toArray(),range=gear[player.gun][8];
  let hit=sceneRay(world,o,d,range);
  for(const q of people){
    if(q.id===player.id||q.down||(q.car>=0&&!isBike(cars[q.car].t)))continue;
    const result=playerRay(q,o,d,hit,q.car>=0?cars[q.car].t:false);
    if(result)hit=result.t
  }
  for(const c of cars)if(!c.down&&Math.abs(c.x-o[0])<hit+3&&Math.abs(c.z-o[2])<hit+3)hit=carRay(c,o,d,hit);
  return new V(...o).addScaledVector(dir,hit)
}
export async function renderCity(canvas,w,mobile=false,reloadSound=()=>{}){
  const renderer=new T.WebGLRenderer({canvas,antialias:!mobile,powerPreference:'high-performance'});
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(72,1,.033,4700),sun=new T.DirectionalLight(0xffd4a6,5.17);
  scene.fog=new T.FogExp2(0xbacddd,.00226);
  const hemi=new T.HemisphereLight(0xbedcff,0xf3be94,.926);
  scene.add(cam,sun,sun.target,hemi);
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.023;
  Object.assign(sun.shadow.camera,{left:-57,right:57,top:57,bottom:-57,near:.1,far:360});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00012;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const bounce=new T.DirectionalLight(0xffe8cf,0);bounce.position.set(-3.5,3,-4);scene.add(bounce);
  const names=[...Object.keys(propSizes).filter(k=>!['oak','palm','hedge','pink'].includes(k)),...castNames.map((_,i)=>'cast'+i),'sling','vector',...fleet.flatMap((_,i)=>i===3?[]:['motor'+i]),...fleet.map((_,i)=>'v'+i),...gear.map((_,i)=>'kit'+i)];
  const compact=/^(?:cast|kit|district|block|works|vector$|motor[0-8]$)/;
  const guestFile=mobile?'art/mobile/sidewalk.bin':'art/promenade.bin';
  const [lod,maps,assets]=await Promise.all([new T.FileLoader().setResponseType('arraybuffer').loadAsync(guestFile),daylight(scene,renderer,w,mobile),Promise.all([...names,'district','block','works','terrace-guests'].map(async n=>[n,(await loader.loadAsync((mobile&&compact.test(n)?'art/mobile/':'art/')+n+'.glb')).scene]))]);
  const models=Object.fromEntries(assets);
  models.probe=maps.probe;
  models.phase=maps.air.phase;
  models.mobile=mobile;
  const populate=streetProps(scene,w,models,maps,renderer);
  const updateArchitecture=skyline(scene,w,maps),expose=optics(renderer),beach=strand(scene,w,maps);
  const roofGarden=clubScene(scene,models['terrace-guests']);
  const updatePavilion=addPavilion(scene,maps,mobile,models['terrace-guests']);
  headland(scene,maps,[...eastShoreMeshes(),...beachFrontMeshes(),...canalShore(),...quayGardens(),...outerBank()]);
  const indoor=interiors(scene,w,maps,mobile,hemi,models);
  const light=streetLighting(scene,renderer,maps,sun,hemi,bounce,mobile);
  const illuminate=trafficLighting(scene,maps,mobile);
  const farCars=distantTraffic(scene,w.cars);
  const tracks=tyreTracks(scene,mobile);
  const garden=plaza(scene,w,maps,painted),shops=terrace(scene,w,maps,painted);
  // A mobile display can afford finer pixels without paying the desktop
  // Ultra geometry, 4x HDR multisampling and screen-space effects costs.
  const auto=new MobileResolution();
  const appleTouch=mobile&&(/iPhone|iPad|iPod/.test(navigator.userAgent)||
    (navigator.maxTouchPoints>1&&navigator.platform==='MacIntel'));
  const stableViewport=appleTouch?webkitViewport(renderer,canvas):null;
  const quarterTurn=stableViewport?new T.Matrix4().makeRotationZ(-Math.PI/2):null;
  let lastRatio=0,portraitBuffer=false;
  let mode=mobile?'auto':'high',profile=mobile?'fast':'high',lastWidth=0,lastHeight=0;
  if(mobile){
    sun.shadow.mapSize.set(1024,1024);
    renderer.shadowMap.autoUpdate=false;
  }
  function quality(value){
    if(value===mode)return;
    mode=value;
    profile=mobile?(mode==='high'||mode==='ultra'?'high':'fast'):mode;
    const pixels=mobile?(value==='fast'?768:value==='ultra'?1536:1024):
      value==='fast'?1024:value==='ultra'?3072:2048;
    if(sun.shadow.mapSize.x!==pixels){
      sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapSize.set(pixels,pixels)
    }
    renderer.shadowMap.needsUpdate=true;
    auto.reset();resize()
  }
  function resize(){
    const width=Math.max(1,innerWidth),height=Math.max(1,innerHeight);
    const ratio=mobile?mobileRatio(mode,width,height,devicePixelRatio,auto.level):
      profile==='fast'?Math.min(.83,1280/width):
      profile==='ultra'?Math.min(Math.max(1.25,devicePixelRatio),2,2880/width):
      Math.min(devicePixelRatio,1.5,1920/width);
    if(width===lastWidth&&height===lastHeight&&ratio===lastRatio)return;
    lastWidth=width;lastHeight=height;lastRatio=ratio;
    if(stableViewport)portraitBuffer=stableViewport(width,height,ratio,devicePixelRatio);
    else renderer.setDrawingBufferSize(width,height,ratio);
    cam.aspect=width/height;cam.updateProjectionMatrix();
    auto.reset()
  }
  let resizeFrame=0;
  addEventListener('resize',()=>{
    if(!resizeFrame)resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;resize()})
  });
  addEventListener('visibilitychange',()=>auto.reset());
  canvas.addEventListener('webglcontextrestored',()=>{renderer.shadowMap.needsUpdate=true});
  resize();
  const frustum=new T.Frustum(),projection=new T.Matrix4(),bounds=new T.Sphere();
  // The mobile shadow texture contains static scenery only. Vehicles and
  // players retain their separate contact shadows as they move.
  let shadowX=Infinity,shadowZ=Infinity,shadowExtent=57;
  const lightAim=new V();
  const sunOffset=new V(-85,73,68);
  function lightStreet(){
    // Above street level, centre the same shadow map on the blocks
    // ahead. Keep the original texel density for street combat.
    const height=Math.max(0,cam.position.y-7);
    const extent=57+Math.min(108,Math.round(height*.72)*2);
    const lead=Math.min(105,height*1.32);
    lightAim.set(0,0,-1).applyQuaternion(cam.quaternion);
    const x=cam.position.x+lead*lightAim.x,z=cam.position.z+lead*lightAim.z;
    if(mobile){
      if(Math.abs(x-shadowX)<9&&Math.abs(z-shadowZ)<9&&Math.abs(extent-shadowExtent)<6&&
        !renderer.shadowMap.needsUpdate)return;
      renderer.shadowMap.needsUpdate=true;
      scene.traverseVisible(o=>{if(o.isMesh&&!o.isInstancedMesh)o.castShadow=false});
    }
    if(extent!==shadowExtent){
      shadowExtent=extent;
      Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,far:360+extent-57});
      sun.shadow.camera.updateProjectionMatrix()
    }
    shadowX=Math.round(x/4)*4;
    shadowZ=Math.round(z/4)*4;
    sun.target.position.set(shadowX,Math.round(lead*.17),shadowZ);
    sun.position.copy(sun.target.position).addScaledVector(sunOffset,1+lead*.007)
  }
  const batches=new Map(),groups=[],materials=new Map(),temp=new T.Object3D();
  for(let b of w.boxes){
    if(w.roomBoxes.has(b))continue;
    // The native bake keeps the generic beach and ocean surfaces.
    if(b[7]===0&&b[2]===1030)b=[...b.slice(0,7),9,b[8]];
    if(b[7]===8)b=[b[0],-.82,...b.slice(2)];
    let [x,,z,,,,,m]=b,detail=m===7||m===3,cell=detail?125:375;
    // The browser shader draws the lines on the road itself. Keep the
    // geometry in city() for native export, without double-drawing it here.
    if(m===7&&b[4]===.025&&b[1]===.023)continue;
    let key=[m,Math.floor(x/cell),Math.floor(z/cell)].join('/');
    if(!batches.has(key))batches.set(key,[]);
    batches.get(key).push(b)
  }
  for(let rows of batches.values()){
    let m=rows[0][7];
    if(!materials.has(m))materials.set(m,architecture(m,maps));
    let mesh=new T.InstancedMesh(B,materials.get(m),rows.length);
    rows.forEach(([x,y,z,l,h,d,c,,a],i)=>{
      temp.position.set(x,y,z);temp.rotation.set(0,-a,0);temp.scale.set(l,h,d);temp.updateMatrix();
      mesh.setMatrixAt(i,temp.matrix);mesh.setColorAt(i,new T.Color('#'+(m===1?'d9d8dd':c)))
    });
    mesh.castShadow=![1,2,3,7,8].includes(m);mesh.receiveShadow=true;
    mesh.computeBoundingSphere();scene.add(mesh);
    if(m===7||m===3)groups.push([mesh,150+mesh.boundingSphere.radius,mesh.boundingSphere.center])
  }
  const plane=new T.PlaneGeometry();
  signs(scene,w,groups,painted);
  // Thousands of distant signs never move. Detach out-of-range pieces
  // instead of walking their matrices on every frame.
  let streetX=Infinity,streetY=Infinity,streetZ=Infinity;
  function streetDetail(){
    const p=cam.position;
    if(mobile&&(p.x-streetX)**2+(p.y-streetY)**2+(p.z-streetZ)**2<9)return;
    streetX=p.x;streetY=p.y;streetZ=p.z;
    for(const [mesh,r,pt] of groups){
      const visible=pt.distanceToSquared(p)<r*r;
      if(mesh.visible!==visible){
        if(visible)scene.add(mesh);else mesh.removeFromParent()
      }
      mesh.visible=visible
    }
  }
  const signals=trafficLights(scene,w.props),street=roadside(scene,w,painted);
  const {sources:avatars,outfit}=wardrobe(models,maps,painted);
  const blobMat=new T.MeshBasicMaterial({map:painted((c,u,v)=>{
    let grad=c.createRadialGradient(u/2,v/2,0,u/2,v/2,u/2);grad.addColorStop(0,'#01030aff');grad.addColorStop(.45,'#01030ae9');grad.addColorStop(1,'#03071200');c.fillStyle=grad;c.fillRect(0,0,u,v)
  },128,128),transparent:true,opacity:.82,depthWrite:false});
  function blob(o,u,v){
    const sh=new T.Mesh(plane,blobMat);sh.rotation.x=-Math.PI/2;sh.scale.set(u,v,1);sh.position.y=.058;o.add(sh);return sh
  }
  const tireShadows=new T.InstancedMesh(plane,blobMat,512);
  tireShadows.frustumCulled=false;
  scene.add(tireShadows);
  const visitors=promenade(scene,avatars,mobile,plane,blobMat,lod,maps.air.phase);
  const wheelPoint=new V();
  function onApron(x,z){
    return x> -76.58&&x< -60.94&&z>27.94&&z<61.54
  }
  const carTemplates=fleet.map((m,i)=>{
    const root=fit(models['v'+i].children[0],[m[5],m[7],m[6]]);
    root.rotation.y=Math.PI;
    root.material.roughness=.77;root.material.envMapIntensity=1.2;
    const holder=new T.Group();holder.add(root);blob(holder,m[5]*1.84,m[6]*1.57);
    return holder
  });
  // Bake both traffic poses once. Player and traffic use the same IK.
  function seated(t){
    const rider=pose(newBody(avatars[0]),{ride:true,bikeType:t,sxv:t===11,ducati:t===12});rider.updateMatrixWorld(true);rider.skeleton.update();
    const bodyGeo=rider.geometry.clone(),pos=bodyGeo.attributes.position,pt=new V();
    for(let i=0;i<pos.count;i++){
      rider.getVertexPosition(i,pt);pos.setXYZ(i,pt.x,pt.y,pt.z)
    }
    bodyGeo.computeVertexNormals();bodyGeo.computeBoundingSphere();
    const mesh=new T.Mesh(bodyGeo,rider.material);mesh.castShadow=true;return mesh
  }
  const riders=new Map([7,8,11,12].map(t=>[t,seated(t)]));
  const cars=w.cars.map(([x,z,a,t],i)=>{
    let o=carTemplates[t].clone();o.userData.floorActor=true;o.position.set(x,.018,z);o.rotation.y=-a;
    if(isBike(t)){o.userData.rider=riders.get(t).clone();o.add(o.userData.rider)}
    return o
  });
  const gunTemplates=gear.map((_,i)=>blaster(i,models['kit'+i]));
  const drawGuide=arcGuide(document.getElementById('flight'));
  const drawOrbs=worldOrbs(scene,painted);
  const refills=drawRefills(scene,w,painted);
  const arms=new T.Group();cam.add(arms);
  const held=orb(painted);held.position.set(-.006,-.033,-.004);held.scale.setScalar(.88);arms.add(held);
  const handSets=avatars.map((_,i)=>{
    const m=outfit(i,true);m.rotation.y=Math.PI;m.visible=false;arms.add(m);return m
  });
  let hands=handSets[0];hands.visible=true;
  const viewModels=gunTemplates.map(template=>detailFinish(template.clone(),maps));
  const magazine=separateMagazine(viewModels[1]),cycleMagazine=magazineClock();
  const round=cometRound(),cycleShell=cometClock();
  arms.add(round);
  // Keep view models inside their own depth range without changing their FOV.
  for(const model of [...handSets,held,round,...viewModels])model.traverse(o=>{
    if(!o.isMesh)return;
    const original=o.material,hook=original.onBeforeCompile;
    const material=o.material=original.clone();o.castShadow=false;
    material.customProgramCacheKey=()=>original.customProgramCacheKey()+'-view';
    material.onBeforeCompile=shader=>{
      hook.call(material,shader);
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\ngl_Position.z=mix(-gl_Position.w,gl_Position.z,.5);')
    }
  });
  // Shader variants depend on the number of lights, even when the effect
  // is idle. Warm the actual match variant before a second player joins.
  const fx=actionEffects(scene,cam,mobile),springs=springFX(scene);
  const heat=new T.Color(0xffa259);
  const gunLight=new T.PointLight(0xffe6ce,0,1.2);
  scene.add(gunLight);
  const preview=new T.Group();
  const readyBodies=avatars.map((source,i)=>{
    renderer.initTexture(source.material.map);
    return outfit(i)
  });
  const vehicles=await trafficPreview(models,carTemplates);
  preview.add(...readyBodies,...viewModels,vehicles,drawOrbs.preview(),fx.preview());
  // The four traffic rider poses share a rigid mesh shader. Compiling the
  // skinned player does not prepare that program for the first bike in view.
  preview.add(riders.get(7).clone());
  preview.add(beach.preview());
  // World pickups and held props share images but use different programs.
  // Only the preview gets the duplicates. The gameplay hierarchy stays intact.
  for(const model of gunTemplates)model.traverse(o=>{
    if(o.isMesh)preview.add(new T.Mesh(o.geometry,o.material))
  });
  // Smoke and flash batches are allocated before the first frame but stay
  // hidden until the first impact. Reuse their material without reparenting.
  const roomDepth=new Set();
  scene.traverse(o=>{
    if(!o.isMesh)return;
    if(o.userData.venueSurface&&o.castShadow&&!mobile){
      const map=o.material.map,side=o.material.side===T.DoubleSide?T.DoubleSide:T.BackSide;
      const key=side+'/'+!!map;
      if(!roomDepth.has(key)){
        roomDepth.add(key);
        preview.add(new T.Mesh(o.geometry,new T.MeshDepthMaterial({map,side,depthPacking:T.RGBADepthPacking})))
      }
    }
    const effect=o.material?.isShaderMaterial&&o.material.transparent;
    if(o.isInstancedMesh&&(effect||o.userData.venueSurface||o.material?.isMeshStandardMaterial&&!o.material.map)){
      // Headlight footprints read instanceMatrix. Preserve the same vertex
      // attributes during compilation as the live vehicle and building draws.
      const sample=new T.InstancedMesh(o.geometry,o.material,1);
      if(o.instanceColor)sample.setColorAt(0,new T.Color());
      preview.add(sample)
    }else if(o.userData.venueSurface||effect)
      preview.add(new T.Mesh(o.geometry,o.material))
  });
  await prepareSurfaces(renderer,preview,mobile);
  await preparePasses(expose.prepare,preview,cam,scene,profile);
  if(!mobile&&expose.hdr&&profile!=='fast')prepareDamageDraw(renderer,vehicles,scene);
  preview.clear();
  await expose.prepare(arms,cam,scene,profile);
  await prepareBindings(renderer);
  const marks=['reticle','hit','amount'].map(id=>document.getElementById(id));
  let viewGun=null,gunId=-1;
  const ring=new T.RingGeometry(.54,.62,36),flat=c=>new T.MeshBasicMaterial({color:c,side:T.DoubleSide});
  const loot=w.items.map(([x,z,y,t])=>{
    let o=new T.Group(),m=flat('#'+gear[t][9]),r=new T.Mesh(ring,m);
    r.rotation.x=-Math.PI/2;o.add(r);
    let model=gunTemplates[t].clone();model.scale.setScalar(1.42);o.add(model);
    let beam=new T.Mesh(B,m);beam.scale.set(.028,1.88,.028);beam.position.y=.94;o.add(beam);
    o.userData.floorActor=true;
    o.position.set(x,y+.093,z);
    return o
  });
  for(let [x,z,y] of w.pads){
    let pad=new T.Group();piece(pad,'1d293b',0,0,0,3.55,.16,3.55);
    for(let i=0;i<3;i++)for(let s of [-1,1])piece(pad,'3bffca',s*.48,.1,i*.72-.7,1.2,.044,.17).rotation.y=-s*.52;
    pad.position.set(x,y+.14,z);scene.add(pad)
    if(mobile)groups.push([pad,138,pad.position])
  }
  const runners=new Map(),covers=[];
  const airShadow=blobMat.clone();airShadow.opacity=.21;
  const layer=document.getElementById('opponents');
  function actor(p){
    const lookId=p.lookId??(p.id-1)%avatars.length;
    const body=readyBodies[lookId]||outfit(lookId);
    readyBodies[lookId]=null;
    const root=new T.Group();body.rotation.y=Math.PI;
    root.userData.floorActor=true;
    root.add(body);const shadow=blob(root,1.35,1.12);scene.add(root);root.position.set(p.x,p.y,p.z);
    const label=document.createElement('div');label.className='enemy';label.textContent=p.name;
    label.appendChild(document.createElement('i'));layer.appendChild(label);
    const grenade=orb(painted);grenade.visible=false;root.add(grenade);
    const data={root,body,lookId,shadow,grenade,gesture:gesture(),gun:null,last:-1,label,hurt:0,down:0,side:1,pulse:0,dust:0};
    runners.set(p.id,data);return data
  }
  const motion=gesture(),breaker=breakerMotion();
  const breakerShots=[];
  let swap=0,shake=0,land=0,wasFloor=true,headY=EYE,bob=0,ads=0,roll=0,tilt=0,nextPuff=0;
  let punch=0,impulse=0,toss=0,shoulderPace=0,handReach=0;
  function effect(e,self,third){
    if(e.type==='throw'&&e.id===self)toss=1;
    if(e.type==='tersla'&&(e.id!==self||third))fx.electricBurst(new V(...e.o));
    if(e.type==='spring'){
      springs.launch(e);
      if(e.id===self)impulse=1
    }
    if(e.type==='hit'){
      if(e.cause&&e.id===self&&e.cause!=='slide')shake=Math.max(shake,Math.min(.56,.13+e.n*.005));
      const r=runners.get(e.id),src=runners.get(e.owner);
      if(r){
        if(e.electric&&(e.id!==self||third))fx.electricBurst(r.root.position);
        const from=src?r.root.worldToLocal(src.root.position.clone()):null;
        r.side=from?.x<0?1:-1;
        r.hurt=1;r.critical=e.crit;
        if(e.id===self)punch=r.side*(e.crit?1:.62)
      }
    }
    if((e.type==='impact'||e.type==='armor')&&cars[e.id]){
      vehicleImpact(cars[e.id],e);
      if(e.type==='impact'&&e.o){
        const away=cam.position.distanceTo(new V(...e.o));
        shake=Math.max(shake,Math.min(.48,e.speed*.018)*Math.max(0,1-away/16))
      }
    }
    if(e.type==='fire'){
      const actor=runners.get(e.id),own=e.id===self;
      if(!e.confirmed){
        if(own)motion.trigger(e.gun,e.serial);
        if(actor)actor.gesture.trigger(e.gun,e.serial)
      }
      // Use the pose drawn for this input, including the first frame of
      // recovery from sprint. Prediction and audio still run on the edge.
      if(own&&!third&&e.gun===3)breakerShots.push(e);
      else fx.flash(e,own&&!third?viewGun:actor?.root.visible?actor.gun:null)
    }
    if(e.type==='impact'||e.type==='scatter')fx.crash(e);
    if(e.type==='boom')shake=Math.max(shake,fx.boom(e))
  }
  function draw(game,dt,time){
    const {me:p,people,third,vehicles:states,missing}=game,live=!!p;
    if(mobile&&mode==='auto'&&live&&!document.hidden&&auto.sample(dt))resize();
    bounce.intensity=live?.18:1.12;
    if(!live){
      // Keep the vehicles at their true parking positions. Move only the
      // menu camera, shifting the subject clear of the entry controls.
      const t=game.featured??10,side=(t===10||t===12)?1:-1,bike=isBike(t);
      const x=7.8*side,z=bike?15:9;
      const ox=(t===10?-4.13:t===9?-4.63:side*3.32)+Math.sin(time*.095)*.137;
      const oz=bike?-3.77:-6.42;
      const h=t===11?.86:bike?.716:t===9?.88:.805;
      cam.position.set(x+ox,bike?1.1:1.338,z+oz);
        cam.fov=(bike?29.8:36)*Math.min(2.5,Math.max(1,1.24/cam.aspect));
        const offset=Math.tan(cam.fov*Math.PI/360)*Math.min(1.86,cam.aspect)*(cam.aspect<.82?0:.382);
      cam.lookAt(x-oz*offset,h,z+ox*offset);
    }else{
      let car=states[p.car],speed=Math.hypot(p.vx,p.vz);
      const style=feel(p.gun);toss*=Math.exp(-dt*10);
      bob+=dt*Math.min(9,speed)*1.68;
      if(!wasFloor&&p.floor)land=.105;
      wasFloor=p.floor;land*=Math.exp(-dt*13);
      headY+=(eye(p)-p.y-headY)*Math.min(1,dt*18);
      const view=car||third||p.down||p.tumble;
      const wide=mobile?Math.min(1.36,Math.max(1,1.05/cam.aspect)):1;
      if(view)ads+=(p.ads-ads)*Math.min(1,dt*28);
      else{
        const next=aimView(ads,cam.fov,p.ads,style.zoom,speed,wide,dt);
        ads=next.pose;cam.fov=next.fov
      }
      shake*=Math.exp(-dt*6.5);
      const a=p.a+(p.preparing?0:p.sway),aim=p.p+(p.preparing?0:p.climb);
      let dir=new V(...look(a,aim));
      const nod=(p.floor&&!car&&!p.slide?Math.sin(bob*2)*Math.min(speed,8)*.004:0)*(1-ads);
      let head=new V(p.x,p.y+headY-land+nod,p.z);
      const roadSpeed=car?Math.hypot(car.s,car.drift):0;
      const pace=clamp(roadSpeed/42,0,1);
      const motorcycle=car&&isBike(car.t);
      if(car)head.y=(motorcycle?1.26:1.04+fleet[car.t][7]*.18)+.22*pace+(car.lift||0)*.52;
      const tumble=p.tumble,rise=recovery(tumble);
      if(tumble){
        head.y=p.y+T.MathUtils.lerp(.58+.4*(tumble.clearance??1),headY,rise);
        dir.set(...look(a,T.MathUtils.lerp(clamp(aim,-.42,.18),aim,rise)));
      }
      const framed=third&&!car&&!p.down&&!tumble;
      shoulderPace=T.MathUtils.damp(shoulderPace,T.MathUtils.smoothstep(speed,.9,6.35),5.8,dt);
      const shoulder=framed||rise&&third?shoulderView(a,aim,cam.aspect,shoulderPace,ads):null;
      let tucked=false,lowerAngle=0;
      cam.position.copy(head);
      if(framed){
        const origin=head.toArray();
        const arm=placeShoulder(shoulder,(direction,len)=>sceneRay(w,origin,direction.toArray(),len));
        tucked=arm.travel<.58;
        lowerAngle=arm.lowerAngle;
        cam.position.addScaledVector(arm.direction,arm.travel);
        cam.position.y=Math.max(.32,cam.position.y);
      }else if(view){
        const boom=car?(motorcycle?4.95:4.72+fleet[car.t][6]*.47)+pace*1.16:0;
        let offset=dir.clone().multiplyScalar(car?-boom:tumble?-4.22:-3.3+ads*1.42);
        offset.add(new V(Math.cos(a),0,Math.sin(a)).multiplyScalar(car?0:tumble?1.02:.62));
        offset.y+=car?(motorcycle?1.03:1.23)-.13*pace:tumble?1.09:.37;
        if(rise){
          const end=third?shoulder.offset:new V();
          offset.lerp(end,rise)
        }
        let distance=offset.length();offset.normalize();
        let limit=sceneRay(w,head.toArray(),offset.toArray(),distance);
        const travel=Math.max(.04,limit-.16);
        cam.position.addScaledVector(offset,travel);cam.position.y=Math.max(.32,cam.position.y);
      }
      cam.position.y+=(Math.random()-.5)*shake*.26;
      let reach=tumble?1.1+33.9*rise:framed?24:35;
      cam.lookAt(head.clone().addScaledVector(dir,reach));
      if(lowerAngle)cam.rotateX(-lowerAngle);
      roll+=((car?clamp(car.lean*(motorcycle?.038:.014),-.073,.073):p.slide?.064:-Math.sin(bob)*Math.min(speed,7)*.0018)-roll)*Math.min(1,dt*10);
      cam.rotateZ(roll);cam.rotateX(shake*(Math.random()-.5)*.026);
      if(view){
        const targetFov=car?67+14*pace+2*(car.slip||0):framed?
          T.MathUtils.lerp(shoulder.vertical,74-style.zoom,ads):74+clamp((speed-5)*2,0,8)-ads*style.zoom;
        cam.fov+=(targetFov*wide-cam.fov)*Math.min(1,dt*16)
      }
      arms.visible=!view&&!(p.gun===8&&p.ads>.8&&!p.preparing);
      if(gunId!==p.gun){
        if(viewGun)arms.remove(viewGun);
        swap=gunId<0?0:1;handReach=tilt=0;gunId=p.gun;viewGun=viewModels[p.gun];arms.add(viewGun)
      }
      held.visible=!!p.preparing;viewGun.visible=!held.visible;
      const feed=cycleShell(p,dt,arms.visible,cam.aspect);
      const reload=gunId===6?0:reloadCycle(p),clip=gunId===6?null:exchange(p,speed),pulse=motion.step(dt,p.gun);
      swap*=Math.exp(-dt*22);
      tilt+=(reload-tilt)*Math.min(1,dt*18);
      punch*=Math.exp(-13*dt);impulse*=Math.exp(-5.5*dt);
      const sprint=!car&&!p.duck&&p.floor?clamp((speed-5)/1.6,0,1)*(1-ads):0;
      const carriage=cycleMagazine(p,dt,reloadSound,tilt,clip);
      if(carriage)tilt=carriage.tilt;
      const carry=breaker(p,speed,dt,arms.visible);
      frameView(arms,gunId,{ads,tilt,sprint,bob,nod,swap,impulse,punch,pulse,carry,feed,clip:carriage?.clip??clip,toss,
        preparing:p.preparing,underhand:p.underhand,aspect:cam.aspect});
      const nextHands=handSets[p.lookId??0];
      if(hands!==nextHands){hands.visible=false;hands=nextHands;hands.visible=true}
      handReach=carriage&&magazine?carriage.reach:T.MathUtils.damp(handReach,clip?.hand??0,clip?24:37,dt);
      poseHands(hands,handReach,held.visible,held.visible?undefined:gunId,ads);
      carryComet(hands,round,feed);
      if(gunId===3&&!held.visible)braceBreaker(hands,arms,carry.lift,cam.aspect);
      if(magazine){
        if(carriage)carryMagazine(hands,magazine,carriage);
        else magazine.position.set(0,0,0)
      }
      electrify(hands,arms.visible&&p.tersla>0,time,true);
      gunLight.color.set(p.tersla>0?0x48deff:0xffe6ce);
      if(!p.tersla)gunLight.color.lerp(heat,pulse.shine*.84);
      gunLight.intensity=!arms.visible?0:(p.tersla>0?.68+Math.sin(time*8)*.14:.18)+pulse.shine*.54;
      cam.updateProjectionMatrix();cam.updateMatrixWorld();
      if(mobile)frustum.setFromProjectionMatrix(projection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
      const previewPoint=drawGuide(p,w,states,people,cam,time,third);
      let shift='';
      if(third&&!car&&!p.down&&!tumble){
        const pt=(previewPoint?new V(...previewPoint):aimPoint(w,p,people,states,dir)).project(cam);
        if(pt.z<1&&pt.z>-1)shift=Math.round(pt.x*innerWidth*.5)+'px '+Math.round(-pt.y*innerHeight*.5)+'px'
      }
      for(const mark of marks)mark.style.translate=shift;
      for(let q of people){
        const r=runners.get(q.id)||actor(q),own=q.id===p.id,ride=states[q.car];
        if(q.lookId!==undefined&&r.lookId!==q.lookId){
          releaseCharge(r.body);r.root.remove(r.body);
          if(!readyBodies[r.lookId])readyBodies[r.lookId]=r.body;
          r.lookId=q.lookId;r.body=readyBodies[r.lookId]||outfit(r.lookId);
          readyBodies[r.lookId]=null;r.root.add(r.body)
        }
        r.label.hidden=true;
        if(!own&&!q.down&&!p.down){
          const pt=new V(q.x,q.y+(ride?2.23:height(q)+.23),q.z);
          const d=pt.clone().sub(cam.position),len=d.length();
          if(len<65&&d.dot(dir)>0&&sceneRay(w,cam.position.toArray(),d.normalize().toArray(),len)>len-.16){
            pt.project(cam);r.label.hidden=false;r.label.style.left=(pt.x+1)*50+'%';r.label.style.top=(1-pt.y)*50+'%';
            r.label.style.setProperty('--hp',100*(ride?ride.hp/fleet[ride.t][8]:q.hp/250)+'%');
            r.label.style.setProperty('--tint',q.shield?'#71e6ff':q.slow>0?'#e292ff':'#ff5537')
          }
        }
        r.down=q.down?r.down+dt:0;
        const biking=ride&&isBike(ride.t)&&!ride.down;
        r.root.visible=!(own&&tucked)&&r.down<1.52&&(!own||!!view&&(third||rise<.84))&&(!ride||biking);
        r.hurt=Math.max(0,r.hurt-dt*3.4);
        const shot=r.gesture.step(dt,q.gun);
        if(mobile&&!own&&r.root.visible){
          bounds.center.set(q.x,q.y+1,q.z);bounds.radius=2.4;
          r.root.visible=frustum.intersectsSphere(bounds)
        }
        if(!r.root.visible)continue;
        const saddle=biking?bikePose(ride):null;
        const target=biking?new V(ride.x+Math.sin(ride.a)*saddle.offset,.018+saddle.height,ride.z-Math.cos(ride.a)*saddle.offset):new V(q.x,q.y,q.z);
        r.root.position.copy(target);
        r.root.scale.setScalar(biking?1:PLAYER_SCALE);
        r.root.rotation.y=-(ride?ride.a:facing(q));
        r.shadow.position.y=.058-(q.tumble?q.y/PLAYER_SCALE:0);
        r.shadow.material=q.tumble&&!q.floor?airShadow:blobMat;
        if(q.tumble?.phase==='slide'&&time>=r.dust&&Math.hypot(q.vx,q.vz)>3&&target.distanceToSquared(cam.position)<1600){
          r.dust=time+.087;fx.vehicle(new V(q.x,q.y+.13,q.z),true)
        }
        if(q.slow>0&&!q.down&&time>=r.pulse&&r.root.position.distanceToSquared(cam.position)<35*35){
          r.pulse=time+(q.slowPct===50?.31:.51);fx.electricBurst(r.root.position)
        }
        if(r.last!==q.gun){
          if(r.gun)r.root.remove(r.gun);r.last=q.gun;r.gun=gunTemplates[q.gun].clone();r.root.add(r.gun)
        }
        r.gun.visible=!q.down&&!ride&&!q.preparing&&!q.tumble;
        r.grenade.visible=!!q.preparing&&!q.down&&!ride;
        r.body.rotation.set(saddle?.pitch||0,Math.PI,biking?ride.lean*.39:0,'YXZ');
        if(biking){
          pose(r.body,{ride:true,bikeType:ride.t,sxv:ride.t===11,ducati:ride.t===12});electrify(r.body,q.tersla>0,time);continue
        }
        pose(r.body,{...poseParams(q),gun:r.gun,recoil:shot.back,shot,clip:exchange(q,Math.hypot(q.vx,q.vz)),clock:time,
          hurt:r.hurt,critical:r.critical,side:r.side,fallen:clamp(r.down/1.13,0,1)});
        if(r.grenade.visible){r.grenade.position.copy(r.gun.position);r.grenade.position.y-=.05}
        electrify(r.body,q.tersla>0&&!q.down,time);
      }
      for(let [id,r] of runners)if(!people.some(q=>q.id===id)){scene.remove(r.root);releaseCharge(r.body);r.label.remove();runners.delete(id)}
      for(let i=0;i<Math.max(covers.length,w.covers.length);i++){
        let b=w.covers[i],o=covers[i]??=piece(scene,'ff663a',0,0,0,1,1,1);
        o.visible=!!b;if(!b)continue;
        o.scale.set(b.r-b.l,b.h-b.b,b.f-b.t);o.position.set((b.l+b.r)/2,(b.h+b.b)/2,(b.t+b.f)/2)
      }
    }
    if(!live){arms.visible=false;gunLight.intensity=0;drawGuide(null)}
    if(breakerShots.length){
      const visible=arms.visible&&gunId===3&&viewGun?.visible;
      for(const event of breakerShots)fx.flash(event,visible?viewGun:null,!!visible);
      breakerShots.length=0
    }
    drawOrbs(game.frags,dt);
    refills(cam,time,missing,live);
    maps.seconds.value=time;
    cam.updateProjectionMatrix();populate(cam.position,profile,game.tick,dt);updateArchitecture(cam.position,profile);
    roofGarden(cam.position);
    indoor(cam.position,profile,live);
    light.apply(live,cam.position.z,cam.position.y);
    beach(cam.position,profile);garden(cam.position,profile);shops(cam.position,profile);signals(cam.position,game.tick);
    streetDetail();
    street(cam.position,states,time);
    updatePavilion(cam.position);
    visitors(cam,time,game.me?game.tick/60:time,live?people:[]);
    let contacts=0;
    const puff=time>=nextPuff;if(puff)nextPuff=time+.11;
    farCars.begin();
    cam.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
    for(let i=0;i<cars.length;i++){
      const o=cars[i],s=states[i];
      const distance2=(s.x-cam.position.x)**2+(s.z-cam.position.z)**2;
      o.visible=distance2<(mobile?126:190)**2;
      o.userData.distant=false;
      if(!o.visible){
        if(o.parent)o.removeFromParent();
        if(o.userData.gear||o.userData.scars||o.userData.effects||o.userData.impacts?.length)releaseVehicle(o);
        if(!s.down&&distance2<(mobile?365:510)**2){
          bounds.center.set(s.x,1,s.z);bounds.radius=4;
          if(frustum.intersectsSphere(bounds)){
            farCars.add(s);
            o.position.set(s.x,.018,s.z);
            o.rotation.y=-s.a;
            o.userData.distant=true
          }
        }
        continue
      }
      if(!o.parent)scene.add(o);
      if(mobile&&live&&distance2>32*32){
        bounds.center.set(s.x,1,s.z);bounds.radius=5;
        o.visible=frustum.intersectsSphere(bounds);
        if(!o.visible){if(o.userData.gear||o.userData.effects)releaseVehicle(o);continue}
      }
      {
        const delta=Math.hypot(o.position.x-s.x,o.position.z-s.z);
        const blend=!live||game.viewTick!==undefined||delta>5||p.car===i?1:Math.min(1,dt*24);
        o.position.x+=(s.x-o.position.x)*blend;o.position.z+=(s.z-o.position.z)*blend;
        o.rotation.y+=wrap(-s.a-o.rotation.y)*blend;
        o.children[1].position.y=onApron(o.position.x,o.position.z)?.086:.058;
        let body=o.children[0];
        // Set all three angles together. A cloned 180-degree yaw may also
        // be encoded as 180 degrees of pitch and roll.
        const saddle=isBike(s.t)?bikePose(s):null;
        body.rotation.set(saddle?.pitch??s.pitch??.034*s.braking,Math.PI,s.lean*(isBike(s.t)?.39:-.043),'YXZ');
        body.position.y=saddle?.height??(s.heave||0);body.position.z=-(saddle?.offset||0);
        const near=o.position.distanceTo(cam.position);
        rollVehicle(o,s,dt,near,models,i);
        if(live&&near<86)tracks(s,i,time);
        if(near<39&&o.userData.gear){
          for(const {hub} of o.userData.gear.wheels){
            if(contacts>=tireShadows.instanceMatrix.count)break;
            hub.getWorldPosition(wheelPoint);
            temp.position.set(wheelPoint.x,onApron(wheelPoint.x,wheelPoint.z)?.086:.026,wheelPoint.z);
            temp.rotation.set(-Math.PI/2,o.rotation.y,0,'YXZ');
            temp.scale.set(isBike(s.t)?.48:.69,.86,1);temp.updateMatrix();
            tireShadows.setMatrixAt(contacts++,temp.matrix)
          }
        }
        if(o.userData.rider){
          o.userData.rider.visible=!s.down&&!!s.auto&&!s.driver;
          o.userData.rider.rotation.set(0,Math.PI,s.lean*.39,'YXZ');
        }
        if(puff&&!s.down&&near<60&&(s.slip>.56||Math.abs(s.drift)>3.4)){
          const rear=chassis[s.t].base*.5;
          fx.vehicle(new V(s.x-Math.sin(s.a)*rear,.14,s.z+Math.cos(s.a)*rear),true)
        }
      }
    }
    farCars.commit();
    tireShadows.count=contacts;tireShadows.instanceMatrix.needsUpdate=true;
    illuminate(cars,states,cam.position);
    for(let i=0;i<loot.length;i++){
      let o=loot[i];o.visible=live&&!missing[i]&&o.position.distanceToSquared(cam.position)<6500;
      // Hidden pickups can contain hundreds of nodes. Remove them from
      // transform traversal on desktop too, preserving the objects for reuse.
      if(o.visible&&!o.parent)scene.add(o);
      if(!o.visible&&o.parent)o.removeFromParent()
      if(o.visible){o.children[1].rotation.y=time*1.9;o.children[1].position.y=.89+Math.sin(time*3)*.11}
    }
    springs.update(dt);
    const shooter=live&&!third&&p.car<0&&!p.down&&!p.tumble?p.id:null;
    fx.update(game.shots,dt,states,shooter);
    lightStreet();
    if(mobile)populate.selectPlants(frustum,renderer.shadowMap.needsUpdate);
    if(mobile)populate.selectStreet(frustum,renderer.shadowMap.needsUpdate);
    if(mobile)for(const room of maps.roomBatches??[]){
      room.select(frustum,renderer.shadowMap.needsUpdate);
    }
    gunLight.position.set(.39,.26,-.19).applyQuaternion(cam.quaternion).add(cam.position);
    light.reflect(cam,profile,cam.position.y<4.5&&w.venues.some(v=>Math.abs(cam.position.x-v.x)<v.w*.5&&Math.abs(cam.position.z-v.z)<v.d*.5),gunLight);
    // Rotate clip space only during the final submission. Input, culling,
    // reticles, names and controls all use the normal, upright projection.
    if(portraitBuffer){
      cam.projectionMatrix.premultiply(quarterTurn);
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    }
    const updateWorld=scene.matrixWorldAutoUpdate;
    // The successful mirror submission has already updated the entire
    // hierarchy, including the hidden camera and its children. Only the
    // projection, visibility and light intensity have changed since then.
    if(maps.air.mirrorEnabled.value||maps.air.floorLive.value)scene.matrixWorldAutoUpdate=false;
    try{
      expose(scene,cam,mobile?'fast':profile,live?0:isBike(game.featured??10)?6.08:10.33);
    }finally{
      scene.matrixWorldAutoUpdate=updateWorld;
      if(portraitBuffer)cam.updateProjectionMatrix()
    }
  }
  return {draw,effect,quality,lighting:light.select,get fov(){return cam.fov}}
}
