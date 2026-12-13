import * as T from './lib/three.js';
import {GLTFLoader} from './lib/GLTFLoader.js';
import {signs,trafficLights} from './streets.mjs';
import {rollVehicle,vehicleImpact,releaseVehicle} from './motors.mjs';
import {actionEffects} from './effects.mjs';
import {blaster,piece,propSizes,fit} from './objects.mjs';
import {feel,reloadCycle,arcGuide} from './handling.mjs';
import {orb,worldOrbs} from './orbs.mjs';
import {roadside} from './roadside.mjs';
import {electrify,releaseCharge} from './charge.mjs';
import {finish} from './finish.mjs';
import {equipment,springFX} from './style-runner.mjs';
import {prepareBody,newBody,pose,poseHands,stride} from './actors.mjs';
import {terrace} from './terrace.mjs';
import {plaza} from './plaza.mjs';
import {strand} from './strand.mjs';
import {optics} from './optics.mjs';
import {architecture as skyline} from './architecture.mjs';
import {architecture,daylight,streetProps} from './environment.mjs';
import {fleet,clamp,isBike} from './city.mjs';
import {gear,sceneRay,look,wrap,playerRay,carRay,eye} from './sim.mjs';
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
    const result=playerRay(q,o,d,hit,q.car>=0);
    if(result)hit=result.t
  }
  for(const c of cars)if(!c.down&&Math.abs(c.x-o[0])<hit+3&&Math.abs(c.z-o[2])<hit+3)hit=carRay(c,o,d,hit);
  return new V(...o).addScaledVector(dir,hit)
}
export async function renderCity(canvas,w,mobile=false){
  const renderer=new T.WebGLRenderer({canvas,antialias:!mobile,powerPreference:'high-performance'});
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(72,1,.033,4700),sun=new T.DirectionalLight(0xffd3a0,4.34);
  scene.fog=new T.FogExp2(0xb3cde1,.00210);
  scene.add(cam,sun,sun.target,new T.HemisphereLight(0xbddcff,0xf0c399,1.085));
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.023;
  Object.assign(sun.shadow.camera,{left:-57,right:57,top:57,bottom:-57,near:.1,far:360});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00012;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const bounce=new T.DirectionalLight(0xffe8cf,0);bounce.position.set(-3.5,3,-4);scene.add(bounce);
  const names=[...Object.keys(propSizes).filter(k=>!['oak','palm','hedge'].includes(k)),'male','female','sling','visor','vector',...fleet.flatMap((_,i)=>i===3?[]:['motor'+i]),...fleet.map((_,i)=>'v'+i),...gear.map((_,i)=>'kit'+i)];
  const loadList=mobile?names.filter(n=>n!=='vector'&&!/^motor[0-8]$/.test(n)):names;
  const [maps,assets]=await Promise.all([daylight(scene,renderer,w,mobile),Promise.all(loadList.map(async n=>[n,(await loader.loadAsync('art/'+n+'.glb')).scene]))]);
  const models=Object.fromEntries(assets),populate=streetProps(scene,w,models,maps,renderer);
  models.probe=maps.probe;
  models.mobile=mobile;
  const updateArchitecture=skyline(scene,w,maps),expose=optics(renderer),beach=strand(scene,w,maps);
  const garden=plaza(scene,w,maps,painted),shops=terrace(scene,w,maps,painted);
  let profile=mobile?'fast':'high';
  if(mobile)sun.shadow.mapSize.set(768,768);
  function quality(value){
    if(value===profile)return;
    profile=value;resize();
    const pixels=mobile?(value==='fast'?768:1024):value==='fast'?1024:value==='ultra'?3072:2048;
    sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapSize.set(pixels,pixels)
  }
  const resize=()=>{
    const ratio=profile==='fast'?Math.min(.83,1280/innerWidth):
      profile==='ultra'?Math.min(Math.max(1.25,devicePixelRatio),2,2880/innerWidth):
      Math.min(devicePixelRatio,1.5,1920/innerWidth);
    renderer.setPixelRatio(mobile?Math.min(ratio,Math.sqrt((profile==='fast'?460000:920000)/(innerWidth*innerHeight))):ratio);
    renderer.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()
  };
  addEventListener('resize',resize);resize();
  const batches=new Map(),groups=[],materials=new Map(),temp=new T.Object3D();
  for(let b of w.boxes){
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
  const signals=trafficLights(scene,w.props),street=roadside(scene,w,painted);
  const avatars=['male','female'].map(k=>prepareBody(models[k].children[0]));
  const blobMat=new T.MeshBasicMaterial({map:painted((c,u,v)=>{
    let grad=c.createRadialGradient(u/2,v/2,0,u/2,v/2,u/2);grad.addColorStop(0,'#01030aff');grad.addColorStop(.45,'#01030ae9');grad.addColorStop(1,'#03071200');c.fillStyle=grad;c.fillRect(0,0,u,v)
  },128,128),transparent:true,opacity:.82,depthWrite:false});
  function blob(o,u,v){
    const sh=new T.Mesh(plane,blobMat);sh.rotation.x=-Math.PI/2;sh.scale.set(u,v,1);sh.position.y=.058;o.add(sh)
  }
  const tireShadows=new T.InstancedMesh(plane,blobMat,512);
  tireShadows.frustumCulled=false;
  scene.add(tireShadows);
  const wheelPoint=new V();
  const carTemplates=fleet.map((m,i)=>{
    const root=fit(models['v'+i].children[0],[m[5],m[7],m[6]]);
    root.rotation.y=Math.PI;
    root.material.roughness=.77;root.material.envMapIntensity=1.2;
    const holder=new T.Group();holder.add(root);blob(holder,m[5]*1.84,m[6]*1.57);
    return holder
  });
  // Bake both traffic poses once. Player and traffic use the same IK.
  function seated(t){
    const rider=pose(newBody(avatars[0]),{ride:true,sxv:t===11,ducati:t===12});rider.updateMatrixWorld(true);rider.skeleton.update();
    const bodyGeo=rider.geometry.clone(),pos=bodyGeo.attributes.position,pt=new V();
    for(let i=0;i<pos.count;i++){
      rider.getVertexPosition(i,pt);pos.setXYZ(i,pt.x,pt.y,pt.z)
    }
    bodyGeo.computeVertexNormals();bodyGeo.computeBoundingSphere();
    const mesh=new T.Mesh(bodyGeo,rider.material);mesh.castShadow=true;return mesh
  }
  const riderMesh=seated(7),motard=seated(11),sport=seated(12);
  const cars=w.cars.map(([x,z,a,t],i)=>{
    let o=carTemplates[t].clone();o.position.set(x,.018,z);o.rotation.y=-a;
    if(isBike(t)){o.userData.rider=(t===11?motard:t===12?sport:riderMesh).clone();o.add(o.userData.rider)}
    scene.add(o);return o
  });
  const gunTemplates=gear.map((_,i)=>finish(blaster(i,models['kit'+i]),maps));
  const drawGuide=arcGuide(document.getElementById('flight'));
  const drawOrbs=worldOrbs(scene,painted);
  const arms=new T.Group();cam.add(arms);
  const held=orb(painted);held.position.set(-.006,-.033,-.004);held.scale.setScalar(.88);arms.add(held);
  const hands=finish(newBody(avatars[0],true),maps,true,true);hands.rotation.y=Math.PI;arms.add(hands);
  const viewModels=gunTemplates.map(template=>template.clone());
  // This little panel rides on the in-world prop. Update only on state changes.
  const lcd=painted(()=>{},256,128),panel=new T.Mesh(plane,new T.MeshBasicMaterial({map:lcd,toneMapped:false}));
  panel.scale.set(.061,.03,1);panel.position.set(0,.019,.198);panel.rotation.x=-.13;arms.add(panel);
  let shown='';
  function instrument(p){
    panel.visible=!p.preparing&&[1,2,3,7,10].includes(p.gun);
    const key=p.gun+' '+p.ammo+' '+!!p.load+' '+(p.tersla>0);
    if(shown===key||!panel.visible)return;shown=key;
    const c=lcd.image.getContext('2d'),g=gear[p.gun];
    c.fillStyle='#28343e';c.fillRect(0,0,256,128);c.fillStyle='#061017';c.fillRect(6,6,244,116);
    const tint=p.tersla>0?'#7dfbff':p.ammo<g[2]*.22?'#ff684e':'#'+g[9];
    c.fillStyle=tint;c.font='bold 84px monospace';c.fillText(p.load?'--':String(p.ammo).padStart(2,'0'),20,88);
    c.fillStyle='#d9e2de';c.font='bold 19px Arial';c.fillText(g[0].toUpperCase(),132,57);
    c.font='bold 14px monospace';c.fillStyle=tint;c.fillText(p.tersla>0?'TERSLA':'PORT SOL',134,81);
    for(let i=0;i<18;i++){c.fillStyle=i/18<p.ammo/g[2]?tint:'#283338';c.fillRect(21+12*i,99,8,8)}
    lcd.needsUpdate=true
  }
  // Keep view models inside their own depth range without changing their FOV.
  for(const model of [hands,panel,held,...viewModels])model.traverse(o=>{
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
  // Compile both skinned paths during the lobby. On software WebGL the
  // first appearance of a remote runner can otherwise stall a live match.
  const preview=new T.Group();
  const prototype=finish(newBody(avatars[0],false,0x153755),maps,true);
  equipment(prototype,models,false,0xc5fc30);
  preview.add(prototype,viewModels[1]);
  await renderer.compileAsync(preview,cam,scene);
  preview.remove(viewModels[1]);
  await renderer.compileAsync(arms,cam,scene);
  const marks=['reticle','hit','amount'].map(id=>document.getElementById(id));
  const gunLight=new T.PointLight(0xffe6ce,.18,1.2);gunLight.position.set(.39,.26,-.19);cam.add(gunLight);
  let viewGun=null,gunId=-1;
  const ring=new T.RingGeometry(.54,.62,36),flat=c=>new T.MeshBasicMaterial({color:c,side:T.DoubleSide});
  const loot=w.items.map(([x,z,y,t])=>{
    let o=new T.Group(),m=flat('#'+gear[t][9]),r=new T.Mesh(ring,m);
    r.rotation.x=-Math.PI/2;o.add(r);
    let model=gunTemplates[t].clone();model.scale.setScalar(1.42);o.add(model);
    let beam=new T.Mesh(B,m);beam.scale.set(.028,1.88,.028);beam.position.y=.94;o.add(beam);
    o.position.set(x,y+.093,z);scene.add(o);return o
  });
  for(let [x,z,y] of w.pads){
    let pad=new T.Group();piece(pad,'1d293b',0,0,0,3.55,.16,3.55);
    for(let i=0;i<3;i++)for(let s of [-1,1])piece(pad,'3bffca',s*.48,.1,i*.72-.7,1.2,.044,.17).rotation.y=-s*.52;
    pad.position.set(x,y+.14,z);scene.add(pad)
  }
  const runners=new Map(),covers=[],fx=actionEffects(scene,cam,mobile),springs=springFX(scene);
  const layer=document.getElementById('opponents');
  function actor(p){
    const body=p.id===1?prototype:newBody(avatars[(p.id-1)%2],false,[0x153755,0xebe0c8,0xb84123,0x318175,0x5b395b,0xe9ad63][(p.id-1)%6]);
    const root=new T.Group();body.rotation.y=Math.PI;
    if(body!==prototype){
      finish(body,maps,true);
      equipment(body,models,p.id%2===0,p.tool===3?0xc5fc30:0xf7983f)
    }
    root.add(body);blob(root,1.35,1.12);scene.add(root);root.position.set(p.x,p.y,p.z);
    const label=document.createElement('div');label.className='enemy';label.textContent=p.name;
    label.appendChild(document.createElement('i'));layer.appendChild(label);
    const grenade=orb(painted);grenade.visible=false;root.add(grenade);
    const data={root,body,grenade,phase:0,crouch:0,recoil:0,gun:null,last:-1,label,air:0,land:0,hurt:0,down:0,side:1,pulse:0};
    runners.set(p.id,data);return data
  }
  let kick=0,swap=0,shake=0,land=0,wasFloor=true,headY=1.59,bob=0,ads=0,roll=0,tilt=0,nextPuff=0;
  let punch=0,impulse=0,toss=0;
  function effect(e,self,third){
    if(e.type==='throw'&&e.id===self)toss=1;
    if(e.type==='tersla'&&(e.id!==self||third))fx.electricBurst(new V(...e.o));
    if(e.type==='spring'){
      springs.launch(e);
      if(e.id===self)impulse=1
    }
    if(e.type==='hit'){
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
        if(own)kick=1;
        if(actor)actor.recoil=1
      }
      fx.flash(e,own&&!third?viewGun:actor?.gun)
    }
    if(e.type==='impact'||e.type==='scatter')fx.crash(e);
    if(e.type==='boom')shake=Math.max(shake,fx.boom(e))
  }
  function draw(game,dt,time){
    const {me:p,people,third,vehicles:states,missing}=game,live=!!p;
    bounce.intensity=live?0:1.12;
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
      headY+=((p.duck?.94:1.59)-headY)*Math.min(1,dt*18);
      ads+=(p.ads-ads)*Math.min(1,dt*28);kick*=Math.exp(-dt*style.settle);shake*=Math.exp(-dt*6.5);
      const a=p.a+(p.preparing?0:p.sway),aim=p.p+(p.preparing?0:p.climb);
      let dir=new V(...look(a,aim));
      const nod=(p.floor&&!car&&!p.slide?Math.sin(bob*2)*Math.min(speed,8)*.004:0)*(1-ads);
      let head=new V(p.x,p.y+headY-land+nod,p.z);
      if(car)head.y=1.5;
      const view=car||third||p.down;
      cam.position.copy(head);
      if(view){
        let offset=dir.clone().multiplyScalar(car?-7.2:-3.3+ads*1.42);
        offset.add(new V(Math.cos(a),0,Math.sin(a)).multiplyScalar(car?0:.62));offset.y+=car?1.55:.37;
        let distance=offset.length();offset.normalize();
        let limit=sceneRay(w,head.toArray(),offset.toArray(),distance);
        cam.position.addScaledVector(offset,Math.max(.04,limit-.16));cam.position.y=Math.max(.32,cam.position.y);
      }
      cam.position.y+=(Math.random()-.5)*shake*.26;
      let reach=35;
      cam.lookAt(head.clone().addScaledVector(dir,reach));
      roll+=((car?car.lean*.042:p.slide?.064:-Math.sin(bob)*Math.min(speed,7)*.0018)-roll)*Math.min(1,dt*12);
      cam.rotateZ(roll);cam.rotateX(shake*(Math.random()-.5)*.026);
      const targetFov=car?72+Math.abs(car.s)*.21:74+clamp((speed-5)*2,0,8)-ads*style.zoom;
      const wide=mobile?Math.min(1.36,Math.max(1,1.05/cam.aspect)):1;
      cam.fov+=(targetFov*wide-cam.fov)*Math.min(1,dt*16);
      arms.visible=!view;
      if(gunId!==p.gun){
        if(viewGun)arms.remove(viewGun);
        swap=gunId<0?0:1;gunId=p.gun;viewGun=viewModels[p.gun];arms.add(viewGun)
      }
      held.visible=!!p.preparing;viewGun.visible=!held.visible;
      const reload=reloadCycle(p);
      swap*=Math.exp(-dt*22);
      tilt+=(reload-tilt)*Math.min(1,dt*18);
      punch*=Math.exp(-13*dt);impulse*=Math.exp(-5.5*dt);
      const sprint=!car&&!p.duck&&p.floor?clamp((speed-5)/1.6,0,1)*(1-ads):0;
      const scoped=gunId===8||gunId===4;
      arms.position.set((.211+.012*Math.sin(bob)+.028*sprint-(p.preparing?.015:0))*(1-ads),
        -.192+ads*(scoped?.011:.094)+nod*.62-tilt*style.dip-.029*sprint-swap*.21-.038*impulse*(1-ads)
          +(p.preparing?(p.underhand?.019:.074):0)-toss*.18,
        -.535+kick*style.back+ads*.145+.031*Math.abs(punch)+(p.preparing?.13:0));
      arms.rotation.set(kick*style.pitch-.58*tilt-sprint*.063-.54*swap-.42*toss,.088*(1-ads)+.46*tilt+.17*sprint,-tilt*.89-.12*sprint-.32*swap+.083*punch*(1-ads)+kick*style.roll*(1-ads*.7));
      poseHands(hands,tilt,gunId===0||gunId===9||held.visible);
      electrify(hands,arms.visible&&p.tersla>0,time,true);
      instrument(p);
      gunLight.visible=arms.visible;
      gunLight.color.set(p.tersla>0?0x48deff:0xffe6ce);
      gunLight.intensity=p.tersla>0?.68+Math.sin(time*8)*.14:.18;
      cam.updateProjectionMatrix();cam.updateMatrixWorld();
      const previewPoint=drawGuide(p,w,states,people,cam,time,third);
      let shift='';
      if(third&&!car&&!p.down){
        const pt=(previewPoint?new V(...previewPoint):aimPoint(w,p,people,states,dir)).project(cam);
        if(pt.z<1&&pt.z>-1)shift=Math.round(pt.x*innerWidth*.5)+'px '+Math.round(-pt.y*innerHeight*.5)+'px'
      }
      for(const mark of marks)mark.style.translate=shift;
      for(let q of people){
        const r=runners.get(q.id)||actor(q),own=q.id===p.id,ride=states[q.car];
        r.label.hidden=true;
        if(!own&&!q.down&&!p.down){
          const pt=new V(q.x,q.y+(q.duck?1.4:ride?2.67:2.1),q.z);
          const d=pt.clone().sub(cam.position),len=d.length();
          if(len<65&&d.dot(dir)>0&&sceneRay(w,cam.position.toArray(),d.normalize().toArray(),len)>len-.16){
            pt.project(cam);r.label.hidden=false;r.label.style.left=(pt.x+1)*50+'%';r.label.style.top=(1-pt.y)*50+'%';
            r.label.style.setProperty('--hp',100*(ride?ride.hp/fleet[ride.t][8]:q.hp/250)+'%');
            r.label.style.setProperty('--tint',q.shield?'#71e6ff':q.slow>0?'#e292ff':'#ff5537')
          }
        }
        r.down=q.down?r.down+dt:0;
        const biking=ride&&isBike(ride.t)&&!ride.down;
        r.root.visible=r.down<1.52&&(!own||!!view)&&(!ride||biking);
        r.hurt=Math.max(0,r.hurt-dt*3.4);
        r.land=q.floor&&r.air>.075?1:Math.max(0,r.land-dt*2.8);
        r.air=q.floor?0:r.air+dt;
        r.recoil*=Math.exp(-dt*18);
        if(!r.root.visible)continue;
        const target=biking?new V(ride.x,.018,ride.z):new V(q.x,q.y,q.z);
        r.root.position.lerp(target,own||r.root.position.distanceTo(target)>5?1:Math.min(1,dt*20));
        r.root.rotation.y=-(ride?ride.a:q.a);
        if(q.slow>0&&!q.down&&time>=r.pulse&&r.root.position.distanceToSquared(cam.position)<35*35){
          r.pulse=time+(q.slowPct===50?.31:.51);fx.electricBurst(r.root.position)
        }
        const speed=Math.hypot(q.vx,q.vz);
        r.phase+=dt*stride(Math.min(7.4,speed));
        r.crouch+=((q.duck?1:0)-r.crouch)*Math.min(1,dt*16);
        if(r.last!==q.gun){
          if(r.gun)r.root.remove(r.gun);r.last=q.gun;r.gun=gunTemplates[q.gun].clone();r.root.add(r.gun)
        }
        const m=Math.max(.01,speed);
        r.gun.visible=!q.down&&!ride&&!q.preparing;
        r.grenade.visible=!!q.preparing&&!q.down&&!ride;
        r.body.rotation.set(0,Math.PI,biking?ride.lean*.39:0,'YXZ');
        if(biking){
          pose(r.body,{ride:true,sxv:ride.t===11,ducati:ride.t===12});electrify(r.body,q.tersla>0,time);continue
        }
        pose(r.body,{phase:r.phase,speed,duck:q.down?0:r.crouch,jump:!q.floor&&!q.down,slide:q.slide>0&&!q.down,pitch:q.p+(q.climb||0),gun:r.gun,recoil:r.recoil,
          clock:time,vy:q.vy,air:r.air,land:r.land,hurt:r.hurt,critical:r.critical,side:r.side,fallen:clamp(r.down/1.13,0,1),
          forward:(q.vx*Math.sin(q.a)-q.vz*Math.cos(q.a))/m,strafe:-(q.vx*Math.cos(q.a)+q.vz*Math.sin(q.a))/m,
          load:reloadCycle(q)});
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
    if(!live){arms.visible=false;drawGuide(null)}
    drawOrbs(game.frags,dt);
    maps.seconds.value=time;
    cam.updateProjectionMatrix();populate(cam.position,profile,game.tick,dt);updateArchitecture(cam.position,profile);
    beach(cam.position,profile);garden(cam.position,profile);shops(cam.position,profile);signals(cam.position,game.tick);
    sun.target.position.set(Math.round(cam.position.x/4)*4,0,Math.round(cam.position.z/4)*4);
    sun.position.copy(sun.target.position).add(new V(-85,73,68));
    for(let [mesh,r,pt] of groups)mesh.visible=pt.distanceToSquared(cam.position)<r*r;
    street(cam.position,states,time);
    let contacts=0;
    const puff=time>=nextPuff;if(puff)nextPuff=time+.11;
    for(let i=0;i<cars.length;i++){
      let o=cars[i],s=states[i];o.visible=Math.hypot(s.x-cam.position.x,s.z-cam.position.z)<(mobile?126:190);
      if(!o.visible){releaseVehicle(o);continue}
      {
        const delta=Math.hypot(o.position.x-s.x,o.position.z-s.z);
        const blend=!live||delta>5||p.car===i?1:Math.min(1,dt*24);
        o.position.x+=(s.x-o.position.x)*blend;o.position.z+=(s.z-o.position.z)*blend;
        o.rotation.y+=wrap(-s.a-o.rotation.y)*blend;
        let body=o.children[0];
        // Set all three angles together. A cloned 180-degree yaw may also
        // be encoded as 180 degrees of pitch and roll.
        body.rotation.set(.034*s.braking,Math.PI,s.lean*(isBike(s.t)?.39:-.043),'YXZ');
        const near=o.position.distanceTo(cam.position);
        rollVehicle(o,s,dt,near,models,i);
        if(near<39&&o.userData.gear){
          for(const {hub} of o.userData.gear.wheels){
            if(contacts>=tireShadows.instanceMatrix.count)break;
            hub.getWorldPosition(wheelPoint);
            temp.position.set(wheelPoint.x,.026,wheelPoint.z);
            temp.rotation.set(-Math.PI/2,o.rotation.y,0,'YXZ');
            temp.scale.set(isBike(s.t)?.48:.69,.86,1);temp.updateMatrix();
            tireShadows.setMatrixAt(contacts++,temp.matrix)
          }
        }
        if(o.userData.rider){
          o.userData.rider.visible=!s.down&&!!s.auto&&!s.driver;
          o.userData.rider.rotation.set(0,Math.PI,s.lean*.39,'YXZ');
        }
        if(puff&&!s.down&&Math.abs(s.drift)>2.6)fx.vehicle(new V(s.x,.14,s.z),true)
      }
    }
    tireShadows.count=contacts;tireShadows.instanceMatrix.needsUpdate=true;
    for(let i=0;i<loot.length;i++){
      let o=loot[i];o.visible=live&&!missing[i]&&o.position.distanceToSquared(cam.position)<6500;
      if(o.visible){o.children[1].rotation.y=time*1.9;o.children[1].position.y=.89+Math.sin(time*3)*.11}
    }
    springs.update(dt);fx.update(game.shots,dt);expose(scene,cam,profile,live?0:isBike(game.featured??10)?6.08:10.33)
  }
  return {draw,effect,quality,get fov(){return cam.fov}}
}
