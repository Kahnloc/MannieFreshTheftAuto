import * as T from './lib/three.js';
import {mergeGeometries} from './lib/BufferGeometryUtils.js';
import {fleet,isBike} from './city.mjs';
import {bikePose,chassis,road} from './vehicle-dynamics.mjs';
import {createWear,motorEffects,preparePanelContacts} from './damage.mjs';
import {cityTrim,trafficShader,panelCurve,reflectedRooms} from './coachwork.mjs';
import {rearOptics} from './rear-lens.mjs';
import {finishStrada} from './strada.mjs';
import {damageStage} from './sim.mjs';

// Bake the scene hierarchy into vehicle space once, for both the Unreal
// export and the close-up browser models. Each returned mesh is in metres,
// +Z forward, +X left, with its original UVs, paint and texture references.
export function fittedMotor(source,t){
  source.updateWorldMatrix(true,true);
  const output=new T.Group(),bounds=new T.Box3(),matrix=new T.Matrix4();
  const size=new T.Vector3(),mid=new T.Vector3(),meta=fleet[t];
  source.traverse(node=>{
    if(!node.isMesh)return;
    let axle='';
    for(let o=node;o;o=o.parent){
      if(/kickstand|side_stand/i.test(o.name))return;
      const key=o.name.match(/^wheel_([FR][LR]?)(?:_|$)/i);
      const sport=o.name.match(/^Wheel(Front|Rear)([LR])_(metal|black|rubber)/);
      if(key)axle=key[1].toUpperCase();
      if(sport)axle=sport[1][0]+sport[2];
    }
    // Expand quantized GLB coordinates before baking. Applying a transform
    // back to Int16 would wrap positions beyond a metre.
    const geo=node.geometry.clone();
    for(const [key,a] of Object.entries(geo.attributes)){
      if(a.array instanceof Float32Array&&!a.isInterleavedBufferAttribute)continue;
      const b=new T.BufferAttribute(new Float32Array(a.count*a.itemSize),a.itemSize);
      for(let i=0;i<a.count;i++)for(let j=0;j<a.itemSize;j++)b.setComponent(i,j,a.getComponent(i,j));
      geo.setAttribute(key,b);
    }
    geo.applyMatrix4(node.matrixWorld);
    geo.computeBoundingBox();
    bounds.union(geo.boundingBox);
    const mesh=new T.Mesh(geo,node.material);
    mesh.name=node.name;mesh.userData.axle=axle;
    output.add(mesh);
  });
  // The fitted traffic meshes share exact metre-space pivots across
  // detail levels. A second fit would distort the tyres after reduction.
  if(t<9&&output.children[0]?.material.name==='MAT_Motor')return output;
  bounds.getCenter(mid);bounds.getSize(size);
  matrix.makeScale(meta[5]/size.x,meta[7]/size.y,meta[6]/size.z);
  matrix.multiply(new T.Matrix4().makeTranslation(-mid.x,-bounds.min.y,-mid.z));
  for(const child of output.children)child.geometry.applyMatrix4(matrix);
  return output;
}

// Event contacts arrive in world space before the interpolated transform is
// updated. Queue only nearby impacts, then project onto the rendered shell.
export function vehicleImpact(o,e){
  if(!o?.visible||!e.o||!(e.zone>=0&&e.zone<4))return;
  const hits=o.userData.impacts??=[];
  if(hits.length===6)hits.shift();
  hits.push({point:new T.Vector3(...e.o),zone:e.zone,crash:e.type==='impact'});
}
export function releaseVehicle(o){
  const data=o.userData;
  if(data.impacts)data.impacts.length=0;
  if(data.effects){data.effects.dispose();data.effects=null}
  if(data.scars)data.scars=null;
  if(data.gear)releaseDetail(o);
}
function releaseDetail(o){
  const data=o.userData;
  if(data.gear){
    o.remove(data.gear.parts);
    data.gear.dispose();
    data.gear=null;
  }
}

// Batch panels by render mode once per loaded vehicle. Per-vertex finish
// attributes preserve different metals, lamp types, rubber and paint while
// keeping each complete model to one draw per axle plus 2–3 for the body.
const prototypes=new WeakMap();
const paintColors=[
  [0x74102a,0x1e3b68,0xcac9bf,0x282e3b,0x12464c],
  [0x234956,0x6d1621,0xe8e3d9,0x184352,0x373b34],
  [0xffb607],
  [0x18bdea,0xe83919,0xffac14,0x242b31,0xeeeae2,0x86c335],
  [0x1a51ac,0x7c1c13,0x576666,0xdad9d1,0x24343e],
  [0xeeeae2,0xdddeda,0x788786,0xe3e5dd],
  [0xd52d22,0xb0b0af,0xeea01a,0x2f63ae,0x2e333a],null,null,
  [0x29323f],[0xe51a0d]
];
let registration;
export function tags(){
  if(registration)return registration;
  const c=document.createElement('canvas');c.width=512;c.height=128*16;
  const a=c.getContext('2d');
  for(let n=0;n<15;n++){
    a.fillStyle='#1c2536';a.fillRect(0,0,512,128);
    a.fillStyle='#fffaef';a.fillRect(5,5,502,118);
    a.fillStyle='#a85535';a.textAlign='center';a.font='bold italic 32px Georgia';a.fillText('Port Sol',256,33);
    a.fillStyle='#142437';a.font='bold 96px monospace';
    a.fillText('PS '+String((427+763*n)%10000).padStart(4,'0'),256,112);
    a.fillStyle='#70898d';
    for(const x of [23,489]){a.beginPath();a.arc(x,64,7,0,6.283);a.fill()}
    a.translate(0,128);
  }
  a.fillStyle='#ffdf8b';a.fillRect(0,0,512,128);
  a.fillStyle='#15171a';a.font='bold 124px Arial';a.fillText('T A X I',256,109);
  registration=new T.CanvasTexture(c);registration.colorSpace=T.SRGBColorSpace;
  registration.anisotropy=4;return registration;
}

export function plate(fitted,t){
  // Trace the actual tailgate, keeping the plate snug to the panel.
  const y=[.624,.999,.757,.494,1.021,.828,.592][t];
  const ray=new T.Raycaster(new T.Vector3(0,y,-4),new T.Vector3(0,0,1),0,3);
  const hit=ray.intersectObjects(fitted.children,false)[0];
  if(!hit)return;
  // Use the foremost lip of the recess, so the bumper cannot hide
  // the lower half of a plate on the hatchback or pickup.
  let edge=hit.point.z;
  for(const dy of [-.064,.064]){
    ray.ray.origin.y=y+dy;
    const lip=ray.intersectObjects(fitted.children,false)[0];
    if(lip)edge=Math.min(edge,lip.point.z)
  }
  const plate=new T.PlaneGeometry(.462,.126).rotateY(Math.PI);
  plate.translate(0,y,edge-.009);
  const m=new T.MeshStandardMaterial();m.name='registration';
  fitted.add(new T.Mesh(plate,m));
  return plate;
}

function prepareGeometry(mesh){
  const g=mesh.geometry,m=mesh.material,name=m.name;
  const color=m.color.clone();
  let mode=0,metal=m.metalness??.2,rough=m.roughness??.48;
  if(/^(paint|lacquer)/.test(name)){mode=1;metal=.47;rough=.224}
  if(/^(light_front|lamp$)/.test(name)){mode=2;color.set(0xc8e3fa)}
  if(/^(light_rear|back$|red$)/.test(name)){mode=3;color.set(0xa9160c)}
  if(/^(lamp_amber|amber$|signal$)/.test(name)){mode=4;color.set(0xfc7403)}
  if(name==='registration'||name==='plate')mode=5;
  if(name==='sign_glow')mode=6;
  if(/^(lamp_red|red_lens)/.test(name))mode=7;
  if(name==='MAT_Motor'){
    mode=mesh.userData.axle?11:10;metal=.23;rough=.41;
    if(m.map)m.map.anisotropy=4;
  }
  if(/^(scarlet|garnet|racing)$/.test(name))mode=8;
  if(/^(tire|rubber)/.test(name)){metal=.066;rough=.74;color.set(0x191b1c)}
  if(/^(rim_paint|rim_machined|metal$)/.test(name)){metal=.77;rough=.243;color.set(name==='rim_paint'?0x747981:0xc3c3c5)}
  if(/^(glass|tint)/.test(name)){metal=.42;rough=.112;color.set(0x303e4a)}
  if(!g.attributes.normal)g.computeVertexNormals();
  for(const a in g.attributes)if(!['position','normal','uv'].includes(a))g.deleteAttribute(a);
  const n=g.attributes.position.count;
  if(!g.index)g.setIndex(Array.from({length:n},(_,i)=>i));
  if(!g.attributes.uv)g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(n*2),2));
  const rgb=new Float32Array(n*3),style=new Float32Array(n*3);
  const pos=g.attributes.position,uv=g.attributes.uv;
  for(let i=0;i<n;i++){
    if(mode===6){
      const side=pos.getZ(i)>-.25?1:-1;
      uv.setXY(i,.5+side*pos.getX(i)/.74,.5+(pos.getY(i)-1.58)/.139);
    }
    if(name==='plate'){
      const front=pos.getZ(i)>0;
      uv.setXY(i,.5+(front?1:-1)*pos.getX(i)/.467,.5+(pos.getY(i)-(front?.465:.615))/.14);
    }
    color.toArray(rgb,i*3);
    style[3*i]=metal;style[3*i+1]=rough;style[3*i+2]=mode;
  }
  g.setAttribute('color',new T.BufferAttribute(rgb,3));
  g.setAttribute('finish',new T.BufferAttribute(style,3));
  return g;
}
function prepareModel(source,t){
  if(prototypes.has(source))return prototypes.get(source);
  const fitted=fittedMotor(source,t);
  if(t===0)for(const mesh of fitted.children){
    if(!mesh.userData.axle&&mesh.material.name==='MAT_Motor')finishStrada(mesh.geometry);
  }
  if(t<7)plate(fitted,t);
  const sections=new Map();
  for(const mesh of fitted.children){
    const m=mesh.material,axle=mesh.userData.axle||'';
    // Lamp internals are rendered directly below the trim. Skip the
    // expensive transparent lens passes and keep the cabin glazing.
    if(/^lens/.test(m.name))continue;
    const glass=/^(glass|tint)/.test(m.name);
    const textured=!!m.map&&!/^paint/.test(m.name);
    const bucket=axle+(glass?'window':textured?m.map.uuid:'opaque');
    if(!sections.has(bucket))sections.set(bucket,{axle,glass,texture:textured?m:null,geos:[]});
    sections.get(bucket).geos.push(prepareGeometry(mesh));
  }
  const wheels=new Map(),panels=[];
  for(const {axle,glass,texture,geos} of sections.values()){
    const geo=mergeGeometries(geos);
    geo.computeBoundingBox();geo.computeBoundingSphere();
    const detail={geo,glass,texture};
    if(!axle){
      preparePanelContacts(geo);
      panels.push(detail);continue
    }
    if(!wheels.has(axle))wheels.set(axle,{axle,bounds:new T.Box3(),groups:[]});
    const wheel=wheels.get(axle);
    wheel.bounds.union(geo.boundingBox);
    wheel.groups.push(detail);
  }
  for(const wheel of wheels.values()){
    const p=wheel.centre=wheel.bounds.getCenter(new T.Vector3());
    const dim=wheel.bounds.getSize(new T.Vector3());
    wheel.radius=dim.y*.5;
    wheel.ratio=dim.z/dim.y;
    // Spin a round wheel inside a stationary fit transform. Non-uniform
    // vehicle dimensions must not turn it into an egg-shaped rotating tyre.
    for(const {geo} of wheel.groups)geo.translate(-p.x,-p.y,-p.z).scale(1,1,1/wheel.ratio);
  }
  const model={wheels,panels};
  prototypes.set(source,model);return model;
}

function finish(section,control,coated){
  const {glass,texture}=section;
  const Finish=coated?T.MeshPhysicalMaterial:T.MeshStandardMaterial;
  const m=new Finish({
    vertexColors:true,metalness:1,roughness:1,envMapIntensity:glass?1.42:1.15,
    opacity:glass?.76:1,transparent:glass,depthWrite:!glass,
    map:texture?.map??null,normalMap:texture?.normalMap??null,
    metalnessMap:texture?.metalnessMap??null,roughnessMap:texture?.roughnessMap??null
  });
  if(coated){m.clearcoat=.84;m.clearcoatRoughness=.134}
  const city=control.fleetSlot!==undefined&&texture?.name==='MAT_Motor';
  if(city)m.side=T.DoubleSide;
  const reflectCity=!!control.portSol.value&&(coated||glass||city);
  m.customProgramCacheKey=()=> (city?'traffic-':'')+(reflectCity?'probe-':'')+(glass?'city-window':coated?'city-lacquer':'city-shell');
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,control);
    shader.vertexShader='attribute vec3 finish; flat varying vec3 surface; varying vec2 serialUV; varying vec3 pointOnCar;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsurface=finish;serialUV=uv;pointOnCar=position;');
    shader.fragmentShader=`
      uniform vec3 paint;
      uniform float portSky;
      uniform float brakeGlow;
      uniform float lampKind;
      uniform float brake;
      uniform float tag;
      uniform sampler2D tagMap;
      uniform bool cab;
      uniform bool scorched;
      flat varying vec3 surface;
      varying vec2 serialUV;
      varying vec3 pointOnCar;
    `+shader.fragmentShader.replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      vec4 layer=vec4(0.);
      float glazing=`+(glass?'1.':'0.')+`;
      metalnessFactor*=surface.x;
      roughnessFactor*=surface.y;
      if(surface.z==1.){
        diffuseColor.rgb=paint;
        if(cab&&abs(pointOnCar.x)>.68&&abs(pointOnCar.z+.06)<.82&&abs(pointOnCar.y-.735)<.068){
          vec2 squares=floor((pointOnCar.yz-vec2(.735,0.))/.068);
          diffuseColor.rgb*=.034+.94*mod(squares.x+squares.y,2.);
        }
      }
      if(surface.z==2.)totalEmissiveRadiance=vec3(1.39,1.73,2.2)*(1.+2.*step(.5,portSky));
      if(surface.z==3.)totalEmissiveRadiance=vec3(1.,.012,.004)*brakeGlow;
      if(surface.z==4.){
        // Unpowered indicators catch light from the street. They do not
        // illuminate when the red brake circuit closes.
        totalEmissiveRadiance=vec3(0.);
        roughnessFactor=.22;
        metalnessFactor=.16;
        diffuseColor.rgb*=vec3(.73,.61,.48);
      }
      if(surface.z==5.)diffuseColor.rgb=texture2D(tagMap,vec2(serialUV.x,(tag+clamp(serialUV.y,.003,.997))*.0625)).rgb;
      if(surface.z==6.){
        diffuseColor.rgb=texture2D(tagMap,vec2(serialUV.x,clamp(serialUV.y,.003,.997)*.0625)).rgb;
        totalEmissiveRadiance=diffuseColor.rgb*.36;
      }
      if(surface.z==7.){
        float rib=.56+.44*pow(abs(cos(pointOnCar.y*173.)),3.);
        totalEmissiveRadiance=vec3(.181,.0008,.0001)*brakeGlow*rib;
      }
      if(lampKind>8.5&&(surface.z==3.||surface.z==7.)){
        vec2 faceM=pointOnCar.xy;
        float rangeM=length(vViewPosition);
        float cosView=abs(dot(normalize(vNormal),normalize(vViewPosition)));
        float power=brakeGlow;
        ${rearOptics}
        totalEmissiveRadiance=tailLight;
        roughnessFactor=.155;
        metalnessFactor=.14;
        diffuseColor.rgb=vec3(.145,.003,.006);
      }
      if(scorched){
        diffuseColor.rgb*=.14;metalnessFactor*=.36;roughnessFactor=.94;
      }
    `);
    if(city)shader.fragmentShader=trafficShader+shader.fragmentShader
      .replace('if(scorched){',`
        if(surface.z==10.){
          TrafficFinish skin=streetFinish(pointOnCar,diffuseColor.rgb,paint);
          diffuseColor.rgb=skin.colour;
          layer=skin.layer;
          glazing=layer.y;
          float chrome=smoothstep(.22,.52,min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)))*(1.-layer.x);
          metalnessFactor=mix(mix(.19,.58,layer.x),.75,chrome);
          roughnessFactor=mix(mix(.45,.216,layer.x),.19,chrome);
          metalnessFactor=mix(metalnessFactor,.32,glazing);
          roughnessFactor=mix(roughnessFactor,.124,glazing);
          totalEmissiveRadiance+=vec3(.65,.002,.001)*brakeGlow*layer.z+vec3(.91,1.09,1.33)*layer.w*(1.+2.*step(.5,portSky));
          if(fleetSlot==0)totalEmissiveRadiance+=vec3(.56,.064,.019)*brakeGlow*layer.z*smoothstep(.24,1.73,layer.z);
        }
        if(surface.z==11.){
          float rim=smoothstep(.013,.107,max(diffuseColor.r,diffuseColor.g));
          diffuseColor.rgb+=vec3(.025,.027,.031)*rim;
          metalnessFactor=mix(.04,.74,rim);
          roughnessFactor=mix(.74,.245,rim);
          // Broad reflected street light on the outer machined faces.
          // Tyres stay matte and spokes retain the scanned recesses.
          float relief=smoothstep(.04,.44,max(diffuseColor.r,diffuseColor.g));
          float nightRim=step(1.5,portSky)*rim*(.16+.84*relief);
          vec3 cut=inverseTransformDirection(vNormal,viewMatrix);
          float glint=pow(max(0.,dot(cut,vec3(.51,.76,-.40))),6.);
          totalEmissiveRadiance+=(vec3(.015,.011,.012)+vec3(.126,.069,.047)*glint)*nightRim;
        }
        if(scorched){`);
    shader.fragmentShader=shader.fragmentShader.replace('if(scorched){','if(scorched){totalEmissiveRadiance=vec3(0.);');
    // The city panorama is captured once in the asset build. Shift the
    // reflected direction within a local street block as each car moves.
    // Use surface roughness to filter fine detail at the grazing angle.
    if(reflectCity)shader.fragmentShader='uniform sampler2D portSol;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float clearFilm=max(max(glazing,layer.x),float(surface.z==1.||surface.z==8.));
        if(clearFilm>0.&&!scorched&&(${coated||glass?'true':'portSky>.5'})){
        vec3 incident=normalize(vViewPosition);
        vec3 reflected=inverseTransformDirection(reflect(-incident,normal),viewMatrix);
        float facing=clamp(dot(normal,incident),0.,1.);
        float wetCoat=step(1.5,portSky);
        float fresnel=mix(.062+.72*pow(1.-facing,4.),.129+.76*pow(1.-facing,3.),wetCoat);
        vec3 eyeRay=inverseTransformDirection(incident,viewMatrix);
        vec3 pt=cameraPosition-eyeRay*length(vViewPosition);
        vec3 offset=vec3(sin(pt.x*.05026548)*.32,.003*pt.y,sin(pt.z*.05026548)*.32);
        vec3 dir=normalize(reflected+offset);
        vec2 uv=vec2(atan(dir.z,dir.x)*.15915494+.5,asin(clamp(dir.y,-1.,1.))*.31830989+.5);
        float lod=clamp(roughnessFactor*6.+layer.y*.71+.045*length(vViewPosition)-.35,.45,4.8);
        vec3 probe=textureLod(portSol,uv,lod).rgb;
        probe=min(vec3(3.),.785*probe/max(vec3(.04),1.-probe));
        if(portSky>.5){
          // Project nearby ribbons into the existing roughness-filtered
          // panorama. Their apparent position moves over curved panels.
          vec3 panelM=pointOnCar,bounceRay=reflected;
          ${panelCurve}
          reflected=bounceRay;
          vec2 block=mod(pt.xz+62.5,125.)-62.5;
          vec2 reach=(18.-sign(reflected.xz)*block)/max(vec2(.001),abs(reflected.xz));
          float across=max(0.,max(reach.x,reach.y));
          // Account for a wall beside the car even when the reflection
          // points back along this block toward the intersection.
          vec2 crossAt=block.yx+reflected.zx*reach;
          if(reach.x>0.&&abs(crossAt.x)>18.)across=min(across,reach.x);
          if(reach.y>0.&&abs(crossAt.y)>18.)across=min(across,reach.y);
          vec3 hit=pt+reflected*across;
          float y=hit.y;
          vec3 strip=mix(vec3(.009,.64,1.),vec3(1.,.01,.24),smoothstep(-.42,.23,sin(hit.x*.043+hit.z*.031)));
          float edge=min(abs(y-4.36),abs(y-5.52));
          float bay=(abs(across-reach.x)<.01?hit.z:hit.x)*.41;
          float blur=min(.31,roughnessFactor*.37+fwidth(bay)*.24);
          float pane=1.-smoothstep(.39-blur,.47+blur,abs(fract(bay)-.5));
          float shop=smoothstep(-.55,.72,y)*(1.-smoothstep(2.6,4.5,y));
          vec3 lobby=vec3(1.1,.5,.22)*pane*shop*wetCoat;
          float elevation=y,polish=roughnessFactor,wetFilm=wetCoat;
          vec3 bodyP=pt;
          ${reflectedRooms}
          float roomSheen=.62+.38*pow(1.-facing,2.);
          probe=probe*vec3(.36,.33,.46)+(strip*ribbon*4.55+lobby*paneTint+rooms*roomSheen)*(1.-smoothstep(32.,84.,across));
          probe+=wetRoad*1.26;
          if(lampKind<.5){
            float wing=wetFilm*smoothstep(.69,.85,abs(panelM.x))*
              (1.-smoothstep(-1.35,-.81,panelM.z))*(1.-glazing);
            probe*=mix(vec3(1.),vec3(.96,.48,.54),wing);
          }
          probe+=glazing*(rainGlass-.93*wetFilm*inLane*skyGlass);
        }
        float amount=fresnel*mix(.94,mix(2.85,1.4,layer.y),glazing)*(1.-smoothstep(.21,.67,roughnessFactor));
        outgoingLight=mix(outgoingLight,probe*vec3(.86,.94,1.),min(.63,amount));
      }
      #include <opaque_fragment>
    `);
    // Keep the varnish on painted panels. Local coordinates keep the very
    // fine grain attached to the car as it moves. Fade it out before aliasing.
    if(coated)shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`
      float bodyCoat = max(layer.x,float(surface.z==1. || surface.z==8.));
      float dust = (1.-smoothstep(.1,.53,pointOnCar.y))*.17;
      float detailFade = 1.-smoothstep(.001,.006,max(length(dFdx(pointOnCar)),length(dFdy(pointOnCar))));
      vec3 fleck = fract(floor(pointOnCar*250.)*vec3(.1031,.103,.0973));
      fleck += dot(fleck,fleck.yzx+33.33);
      float grain = (fract((fleck.x+fleck.y)*fleck.z)-.5)*detailFade;
      if (bodyCoat>0. && !scorched) {
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.071,.064),dust*(1.+.4*grain));
        roughnessFactor=clamp(roughnessFactor+dust*.64+grain*.064,.08,1.);
        metalnessFactor*=1.-dust;
      }
      #include <lights_physical_fragment>
      material.clearcoat*=scorched?0.:bodyCoat*(1.-dust)*(1.-smoothstep(.37,.68,roughnessFactor));
    `);
  };
  return m;
}

function buildGear(o,source,t,index,color,probe,mobile,phase){
  const model=prepareModel(source,t),parts=new T.Group(),body=new T.Group();
  const wheels=[],panels=[],materials=new Map();
  const control={portSol:{value:probe},paint:{value:color},brakeGlow:{value:.31},tagMap:{value:tags()},tag:{value:1+index%15},
    lampKind:{value:t},brake:{value:0},
    portSky:phase??{value:0},cab:{value:t===2},scorched:{value:false}};
  if(t<9)Object.assign(control,cityTrim(t));
  function add(group,section){
    const key=(group===body?'body':'hub')+(section.glass?'glass':section.texture?.uuid||'');
    if(!materials.has(key))materials.set(key,finish(section,control,(t>=9||!mobile)&&group===body&&!section.glass));
    const child=new T.Mesh(section.geo,materials.get(key));
    child.receiveShadow=true;child.castShadow=!section.glass;
    group.add(child);return child;
  }
  for(const panel of model.panels)panels.push(add(body,panel));
  parts.add(body);
  for(const {axle,centre,radius,ratio,groups} of model.wheels.values()){
    const hub=new T.Group(),spin=new T.Group();
    hub.add(spin);parts.add(hub);
    for(const group of groups)add(spin,group);
    wheels.push({hub,spin,centre,radius,ratio,axle});
  }
  parts.rotation.y=Math.PI;
  o.add(parts);
  const gear={parts,panels,wheels,body,control,wear:null,
    dispose(){
      gear.wear?.dispose();
      for(const m of materials.values())m.dispose();
    }
  };
  return gear;
}

const lowMaterials=new WeakMap();
const wreckMetal=new T.MeshStandardMaterial({color:0x221d1b,roughness:.88,metalness:.18});
function lowFinish(original,color,t){
  if(original.name!=='MAT_Traffic')return original;
  if(!lowMaterials.has(original))lowMaterials.set(original,new Map());
  const palette=lowMaterials.get(original);
  if(palette.has(color))return palette.get(color);
  const m=original.clone();
  m.roughness=.43;
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,cityTrim(t),{carColor:{value:color}});
    shader.vertexShader='varying vec3 vehiclePos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvehiclePos=position;');
    shader.fragmentShader=trafficShader+'varying vec3 vehiclePos; uniform vec3 carColor;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        TrafficFinish skin=streetFinish(vehiclePos,diffuseColor.rgb,carColor);
        diffuseColor.rgb=skin.colour;
        vec4 layer=skin.layer;
        totalEmissiveRadiance+=vec3(.56,.7,.85)*layer.w+vec3(.24,.002,.001)*layer.z;`);
  };
  palette.set(color,m);return m;
}
const colors=paintColors.map(list=>list?.map(hex=>new T.Color(hex)));
const black=new T.Color(0x151515),zero=[0,0,0,0];
// The first crash can otherwise block WebGL for hundreds of milliseconds.
// Use the actual fleet finishes so changes to textures, clear coat and damage
// also apply at load time. The separate vehicle textures, wheels and glass
// can select different programs even on models with the same clear coat.
export async function trafficPreview(models,templates,pause=()=>new Promise(requestAnimationFrame)){
  const preview=new T.Group();
  motorEffects(preview,0,0);
  // A shared program does not prepare a different model's textures,
  // merged panels or registration recess. Do this once per loaded asset
  // before play, in small batches so the join screen can still repaint.
  let batch=performance.now();
  for(let t=0;t<fleet.length;t++){
    if(t&&performance.now()-batch>10){
      await pause();
      batch=performance.now();
    }
    const source=t===3?models.vector:models['motor'+t];
    const gear=buildGear(preview,source,t,0,black,models.probe,models.mobile,models.phase);
    const wear=createWear(t,{marks:Array.from({length:6},()=>new T.Vector4(0,0,0,0))});
    for(const panel of gear.panels){
      const damaged=new T.Mesh(panel.geometry,panel.material);
      damaged.castShadow=panel.castShadow;
      damaged.receiveShadow=panel.receiveShadow;
      wear.coat(damaged);
      // Compile the deformed shadow caster too. Compiling the surface
      // alone leaves the depth shader cold until the first collision.
      preview.add(damaged);
      if(panel.castShadow){
        // Shadow rendering inherits the surface map and reverses the
        // shadow side for single-sided panels. Keep the deformation hook.
        const depth=damaged.customDepthMaterial.clone();
        depth.onBeforeCompile=damaged.customDepthMaterial.onBeforeCompile;
        depth.side=panel.material.side===T.DoubleSide?T.DoubleSide:T.BackSide;
        depth.map=panel.material.map;
        preview.add(new T.Mesh(panel.geometry,depth))
      }
    }
    const low=templates[t].children[0];
    preview.add(new T.Mesh(low.geometry,lowFinish(low.material,black,t)));
  }
  return preview
}
function rollWheels(gear,state,dt,bike){
  const damage=state.dmg||zero;
  for(const {hub,spin,centre,radius,ratio,axle} of gear.wheels){
    const front=axle.startsWith('F'),side=Math.sign(centre.x);
    const panel=damage[front?0:1],door=bike?0:damage[side>0?2:3];
    const bias=bike?1:1+side*(state.buckle?.[front?0:1]||0)*.007;
    const bend=(front?state.frontWear:state.rearWear)||0;
    const flat=state.down?1:T.MathUtils.smoothstep((.76*panel+.30*bend)*bias+.44*door,35,94);
    const steering=front&&!state.down?-(state.steer??state.lean*.24):0;
    hub.position.copy(centre);
    hub.position.y=radius*(1-.21*flat);
    if(state.driver&&Number.isFinite(state.a)){
      // The body follows damped suspension. Unsprung contact points follow
      // the road directly so the wheels stay planted through a kerb crossing.
      const s=Math.sin(state.a),q=Math.cos(state.a);
      const patch=road(state.x-q*centre.x+s*centre.z,state.z-s*centre.x-q*centre.z);
      hub.position.y+=patch.height-(state.heave||0)
    }
    hub.position.z-=(front?1:-1)*flat*.088;
    hub.scale.set(1+.055*flat,1-.21*flat,ratio);
    const wobble=.052*Math.sin(spin.rotation.x*2.);
    const bank=bike?state.lean*.39:0;
    if(bike)hub.position.x-=hub.position.y*Math.sin(bank);
    hub.rotation.set(0,steering,bank+side*flat*(.21+wobble),'YXZ');
    const powered=front?chassis[state.t].drive:1-chassis[state.t].drive;
    const roadSpeed=state.s*(front?1:1-(state.eBrake||0))+(state.wheelspin||0)*powered*14;
    if(!state.down)spin.rotation.x=(spin.rotation.x+roadSpeed*dt/radius)%(Math.PI*2);
  }
}

export function rollVehicle(o,state,dt,distance,models,index){
  const t=state.t,data=o.userData,low=o.children[0],stage=damageStage(state);
  const color=colors[t]?.[index%colors[t].length]||black;
  const source=t===3?models.vector:models['motor'+t];
  const limit=models.mobile?22:t===3?84:t>=9?(isBike(t)?60:77):isBike(t)?48:t===0?55:65;
  const near=!!source&&distance<limit+(data.gear?8:0);
  if(!data.lowMaterial)data.lowMaterial=lowFinish(low.material,color,t);
  low.material=stage===3?wreckMetal:data.lowMaterial;
  low.visible=!near;
  // Rotate the chassis and both wheels together about the bike's centre.
  const tip=1.41*T.MathUtils.smootherstep(Math.abs(state.tip||0),0,18)*Math.sign(state.tip||0);
  const offset=-.48*Math.sin(tip),raise=.27*Math.abs(Math.sin(tip));
  low.position.x=offset;
  if(tip){low.rotation.z=tip;low.position.y=raise}
  // Preserve panel-local marks and smoke trails through an LOD transition.
  // A replacement vehicle always starts with a clean shell.
  if(data.gear&&!near)releaseDetail(o);
  if(data.scars&&!stage&&state.hp===fleet[t][8])releaseVehicle(o);
  const hits=data.impacts;
  if(near){
    const gear=data.gear??=buildGear(o,source,t,index,color,models.probe,models.mobile,models.phase);
    const {body,panels,control}=gear;
    const rock=state.skid?Math.sin(state.skid*.24)*Math.min(1,state.skid/18):0;
    const bike=isBike(t),seat=bike?bikePose(state):null;
    gear.parts.rotation.set(-(state.lift||0),Math.PI,tip,'YXZ');
    gear.parts.position.set(offset,(seat?.height??(state.heave||0))+raise,-(seat?.offset||0));
    const pitch=state.pitch??.027*state.braking;
    const roll=bike?state.lean*.39:-state.lean*.043+(state.spin||0)*.024+rock*.013;
    body.rotation.set(pitch+(bike?0:.027*rock),0,roll,'YXZ');
    body.position.y=stage===3?-.077:0;
    control.brakeGlow.value=stage===3?0:control.portSky.value?(state.braking>.08?5.4:1.87):(state.braking>.08?2.3:.27);
    control.brake.value=state.braking>.08?1:0;
    control.scorched.value=stage===3;
    rollWheels(gear,state,dt,isBike(t));
    if((state.hp<fleet[t][8]||stage)&&!gear.wear){
      data.scars??={cursor:0,marks:Array.from({length:6},()=>new T.Vector4(0,0,0,0))};
      gear.wear=createWear(t,data.scars);
      for(const panel of panels)gear.wear.coat(panel);
    }
    if(gear.wear){
      gear.wear.update(state);
      if(hits?.length){
        body.updateWorldMatrix(true,true);
        for(const hit of hits)gear.wear.impact(body,panels,hit);
      }
    }
  }
  if(distance<110&&(stage||hits?.some(hit=>hit.crash)||state.tip&&state.skid))data.effects??=motorEffects(o,t,index);
  if(data.effects){
    if(hits)for(const hit of hits)if(hit.crash)data.effects.spark(hit.point);
    if(distance>=110||state.hp===fleet[t][8]||!data.effects.update(state,dt)){
      data.effects.dispose();data.effects=null;
    }
  }
  if(hits)hits.length=0;
}
