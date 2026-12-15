import * as T from './lib/three.js';
import {RGBELoader} from './lib/RGBELoader.js';
import {propSizes,fit} from './objects.mjs';
import {datePalm,treeCards} from './grove.mjs';
import {coast} from './coast.mjs';
import {retail as shopWindows} from './retail.mjs';
import {offices,utils} from './glazing.mjs';
import {shadeTree} from './canopy.mjs';
import {pavement,roadHeader,roadWear,roadFinish} from './pavement.mjs';
const repeat=t=>{t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t};
// A low-cost visibility map keeps high-rise shadows on the street past the
// dynamic shadow frustum. Red holds sun occlusion, green holds ambient access.
function visibility(w){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=2048;
  const c=canvas.getContext('2d');
  c.scale(2048/1500,2048/2000);c.translate(750,1000);
  c.fillStyle='white';c.fillRect(-750,-1000,1500,2000);
  c.fillStyle='#00ffff';
  for(const {l,r,t,f,h} of w.solids){
    if(h<4||r-l<4||f-t<4)continue;
    const u=h*85/73,v=-h*68/73;
    c.beginPath();c.moveTo(l,t);c.lineTo(l+u,t+v);c.lineTo(r+u,t+v);c.lineTo(r+u,f+v);
    c.lineTo(r,f);c.lineTo(l,f);c.closePath();c.fill()
  }
  c.fillStyle='rgba(255,0,255,.145)';c.globalCompositeOperation='multiply';
  for(const {l,r,t,f,h,b} of w.solids){
    if(b>.2||h<.32)continue;
    for(const pad of (r-l>3?[.45,1.2,2.6,4.9]:[.16,.54])){
      c.fillRect(l-pad,t-pad,r-l+2*pad,f-t+2*pad)
    }
  }
  const tex=new T.CanvasTexture(canvas);tex.flipY=false;
  return tex
}

export async function daylight(scene,renderer,w,mobile=false){
  const hdr=new RGBELoader(),loader=new T.TextureLoader();
  const envMap=hdr.loadAsync('art/env.hdr');
  const textures=mobile?'art/mobile/':'art/';
  const interior={};
  const finishes=Promise.all(['stone','marble','terrazzo','plaster','panel','timber'].map(async name=>{
    await Promise.all(['','_n','_r'].map(async (suffix,i)=>{
      const t=repeat(await loader.loadAsync(textures+name+suffix+'.jpg'));
      if(!i)t.colorSpace=T.SRGBColorSpace;
      interior[name+['','N','R'][i]]=t
    }))
  }));
  const [sky,env,asphalt,normals,paver,cement,facade,patch,branch,leaves,alpha,palmBark,shops,homes,paverN,cementN,facadeN,asphaltR,paverR,cementR,facadeR,...detail]=await Promise.all([
    mobile?envMap.then(t=>t.clone()):hdr.loadAsync('art/sky.hdr'),envMap,
    ...['asphalt','asphalt_n','paver','concrete','facade','patch','branch_diff','leaves_diff','leaves_alpha','palm_bark',
      'shops','homes','paver_n','concrete_n','facade_n','asphalt_r','paver_r','concrete_r','facade_r','alloy','alloy_n','alloy_r','weave','weave_n','weave_r','sand','sand_n','sand_r','lobbies','brick','brick_n','brick_r','port-reflection'].map(name=>loader.loadAsync(textures+name+'.jpg').then(repeat))
  ]);
  for(const t of [asphalt,paver,cement,facade,patch,branch,leaves,palmBark,shops,homes,detail[6],detail[9],detail[10],detail[13]])t.colorSpace=T.SRGBColorSpace;
  for(const t of [sky,env]){
    t.mapping=T.EquirectangularReflectionMapping;
    // The directional light supplies the direct sun. Keep its HDR counterpart
    // from making broad, blown out reflections on the whole street.
    const d=t.image.data,limit=T.DataUtils.toHalfFloat(t===sky?27:9);
    for(let i=0;i<d.length;i++)if(d[i]>limit)d[i]=limit;
  }
  await finishes;
  coast(scene,sky,cement,mobile);
  scene.environment=env;scene.environmentIntensity=.62;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06;
  return {...interior,asphalt,normals,paver,cement,facade,env,branch,leaves,alpha,patch,palmBark,shops,homes,
    paverN,cementN,facadeN,asphaltR,paverR,cementR,facadeR,occ:visibility(w),alloy:detail.slice(0,3),weave:detail.slice(3,6),sand:detail.slice(6,9),lobbies:detail[9],brick:detail.slice(10,13),probe:detail[13],seconds:{value:0}}
}

const common=`
  varying vec3 wp;
  flat varying vec3 axis;
  flat varying vec3 midpoint;
  flat varying vec3 dims;
`;
const surfaces={
  ...pavement,
  8:`
    vec2 sea=wp.xz;
    float off=max(abs(sea.x)-750.,abs(sea.y)-(sea.y>0.?1060.:1000.));
    // Keep the ocean out of the paved island even at steep viewing angles
    // where the depth buffer cannot resolve the two large, close surfaces.
    if(off<-.6)discard;
    vec2 wind=vec2(shoreTime*.032,shoreTime*.085);
    vec2 ripple=texture2D(asphaltMap,sea*vec2(.035,.23)+wind).rg;
    vec2 chop=texture2D(asphaltMap,sea.yx*vec2(.058,.014)-wind*.73).gr;
    float wave=sea.y*.86+shoreTime*1.53+sin(sea.x*.14+shoreTime*.51)*.93+chop.x*5.;
    float breaker=pow(.5+.5*sin(wave),7.);
    float shallow=1.-smoothstep(.0,97.,off);
    float froth=breaker*shallow*smoothstep(.23,.53,ripple.r+chop.g)*.77;
    float crest=sin(wave)*.054+sin(sea.x*1.23+sea.y*1.81+shoreTime)*.031;
    vec3 reflectedRay=reflect(normalize(wp-cameraPosition),normalize(vec3((ripple.x-chop.x)*.5,1.,crest+chop.y-ripple.y)));
    vec3 surf=mix(vec3(.012,.096,.18),vec3(.033,.382,.41),shallow)*(.56+ripple.r+chop.g);
    float fresnel=pow(1.-clamp(abs(reflectedRay.y),0.,1.),4.);
    vec3 skyReflection=mix(vec3(.48,.63,.81),vec3(.093,.219,.48),smoothstep(.0,.54,reflectedRay.y));
    float sparkle=pow(max(0.,dot(reflectedRay,normalize(vec3(-85.,73.,68.)))),330.);
    diffuseColor.rgb=mix(mix(surf,skyReflection,.52*fresnel),vec3(.91,.969,.97),froth)+sparkle*4.;
  `,
  9:`
    vec3 grains=texture2D(beachMap,wp.xz*.18).rgb;
    float trail=texture2D(beachMap,wp.zx*.049).r;
    float swash=wp.z+1.12*sin(wp.x*.27)+.64*sin(shoreTime*1.9+wp.x*.32)+trail*2.2;
    float edge=smoothstep(1055.,1058.,swash);
    diffuseColor.rgb=vec3(.91,.711,.43)*(.18+grains*.98+trail*.37);
    diffuseColor.rgb*=1.-.38*edge;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.894,.852),smoothstep(1058.,1061.,swash));
  `
};
// Map a whole number of units onto each face. Gradients are computed
// before fract() so the edge of each shop never samples the entire atlas.
function frontage(type){
  const retail=type===5;
  return `
    float seed=rand2(midpoint.xz);
    vec3 ray=normalize(wp-cameraPosition);
    float graze=clamp(1.-abs(dot(ray,axis)),0.,1.);
    vec2 dir=vec2(axis.z,-axis.x);
    float span=max(abs(dot(dir,dims.xz)),1.);
    float units=max(1.,floor(span/${retail?'7.9':'14.'}+.42));
    float horiz=(dot(wp.xz-midpoint.xz,dir)/span+.5)*units;
    float tile=floor(16.*rand2(midpoint.xz+axis.xz*61.${retail?'+floor(horiz)*19.':''}));
    float floors=(tile==3.||tile==4.||tile==9.)?9.:(tile==1.||tile==2.||tile==13.)?6.:(tile==0.||tile==5.||tile>=14.)?5.:3.;
    float vert=${retail?'clamp((wp.y-.052)/4.54,0.,.9999)':'(wp.y-4.6)/(3.4*floors)'};
    vec2 repeatUV=vec2(horiz,vert);
    vec2 tileUV=fract(repeatUV);
    vec2 atlas=(vec2(mod(tile,4.),3.-floor(tile*.25))+.006+.988*tileUV)*.25;
    vec3 albedo=textureGrad(frontageMap,atlas,dFdx(repeatUV)*.247,dFdy(repeatUV)*.247).rgb;
    vec2 border=min(tileUV,1.-tileUV);
    float lightness=dot(albedo,vec3(.21,.72,.07));
    float polished=(1.-smoothstep(.056,.18,lightness))*(1.-abs(axis.y));
    vec3 reflected=reflect(ray,axis);
    vec3 skyline=min(vec3(1.3),texture2D(urbanMap,pano(reflected)).rgb);
    float selfShadow=(.56+.44*smoothstep(.0,.06,border.x))*(1.-.27*smoothstep(.83,.995,tileUV.y));
    float grime=texture2D(concreteMap,face*vec2(.42,.21)).r;
    albedo*=clamp(.81+.45*grime,.83,1.13);
    float grade=${retail?'(.43+.53*smoothstep(.06,.88,wp.y))*(1.-.45*smoothstep(2.1,3.45,wp.y))':'1.'};
    vec3 tint=${retail?'vec3(1.)':'mix(vec3(.96),diffuseColor.rgb,.34)'};
    vec3 photo=albedo*tint*${retail?'1.26':'1.41'}*selfShadow;
    photo+=skyline*vec3(.59,.75,.86)*polished*(.12+.42*graze*graze);
    diffuseColor.rgb=mix(photo*grade,diffuseColor.rgb,abs(axis.y));
    ${retail?shopWindows:''}
  `
}
export function architecture(type,maps){
  if(type===3)return new T.MeshBasicMaterial({toneMapped:false});
  const glazing=type>=4&&type<=6;
  const material=new T.MeshStandardMaterial({roughness:.83});
  if(type===8)material.roughness=.29;
  const layer={
    9:[maps.sand[1],maps.sand[2],'.18',1.05],
    1:[maps.normals,maps.asphaltR,'.285',.78],
    0:[maps.plasterN,maps.plasterR,'.4',.52],2:[maps.paverN,maps.paverR,'.32',.72],
    5:[maps.brick[1],maps.brick[2],'.42',.19],6:[maps.facadeN,maps.facadeR,'.147',.34]
  }[type];
  if(layer){
    material.normalMap=layer[0];material.roughnessMap=layer[1];
    material.normalScale.setScalar(layer[3])
  }
  const wear=type===1?roadWear():null;
  material.onBeforeCompile=s=>{
    s.vertexShader=common+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      wp=(instanceMatrix*vec4(transformed,1.)).xyz;
      midpoint=instanceMatrix[3].xyz;
      axis=normalize(mat3(instanceMatrix)*normal);
      dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));`);
    if(layer)s.vertexShader=s.vertexShader.replace('dims=vec3(',`
      vec2 planeUV=abs(axis.y)>.5?wp.xz:vec2(abs(axis.x)>.5?wp.z:wp.x,wp.y);
      vNormalMapUv=planeUV*${layer[2]};
      vRoughnessMapUv=vNormalMapUv;
      dims=vec3(`);
    Object.assign(s.uniforms,{urbanMap:{value:maps.env},concreteMap:{value:maps.cement},tileMap:{value:maps.paver},
      asphaltMap:{value:maps.asphalt},cladMap:{value:maps.facade},patchMap:{value:maps.patch},
      frontageMap:{value:type===5?maps.shops:maps.homes},occlusionMap:{value:maps.occ}});
    s.uniforms.shoreTime=maps.seconds;
    if(type===0)s.uniforms.plasterMap={value:maps.plaster};
    if(type===5)Object.assign(s.uniforms,{lobbyMap:{value:maps.lobbies},masonryMap:{value:maps.brick[0]}});
    if(type===9)s.uniforms.beachMap={value:maps.sand[0]};
    if(wear)s.uniforms.wearMap={value:wear};
    s.fragmentShader=common+utils+(wear?roadHeader:'')+`
      uniform float shoreTime;
      uniform sampler2D plasterMap,beachMap,lobbyMap,masonryMap;
      uniform sampler2D urbanMap,concreteMap,tileMap,asphaltMap,cladMap,patchMap,frontageMap,occlusionMap;
      `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec2 face=vec2(abs(axis.x)>.5?wp.z:wp.x,wp.y);
        ${type===5||type===6?frontage(type):glazing?offices:surfaces[type]}
        ${[1,2,7].includes(type)?`
          vec2 shadow=texture2D(occlusionMap,wp.xz/vec2(1500.,2000.)+.5).rg;
          float sunReach=smoothstep(32.,57.,length(cameraPosition.xz-wp.xz))*(1.-shadow.r);
          diffuseColor.rgb*=mix(vec3(1.),mix(vec3(1.),vec3(.407,.518,.682),sunReach)*(.22+.78*shadow.g),1.-smoothstep(.14,.8,wp.y));
        `:''}`);
    if(type===5)s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=retailLight;');
    if(type===4)s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=paneLight;');
    const rough=glazing?'roughnessFactor=mix(clamp(roughnessFactor,.51,.87),.197,polished);':
      type===1?roadFinish:layer?'roughnessFactor=clamp(roughnessFactor,.48,.89);':'';
    s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+rough);
  };
  material.customProgramCacheKey=()=>String(type);
  return material
}
// Compact nearby props into one draw per material. The distant blocks are
// represented by the city batches, so trees do not cost a draw per street.
export function streetProps(scene,w,models,maps,renderer){
  const scratch=new T.Object3D(),patches=[];
  const all=[...w.props,...w.palms.map(([x,z,h,a])=>['palm',x,0,z,a,h/9])];
  for(const [key,size] of Object.entries(propSizes)){
    if(key==='hedge')continue;
    const sources=key==='palm'?datePalm(maps.palmBark):key==='oak'?shadeTree(maps.branch,maps.leaves,maps.alpha):[fit(models[key].children[0],size)];
    const tree=key==='palm'||key==='oak';
    const card=tree?treeCards(renderer,sources,key==='palm'?8.6:10.6,10.4):null;
    if(card)sources.push(card);
    const rows=all.filter(r=>r[0]===key).map(([,x,y,z,a,s])=>{
      scratch.position.set(x,y,z);scratch.rotation.set(0,a,0);scratch.scale.setScalar(s);scratch.updateMatrix();
      return {x,y,z,a,s,id:w.streetKeys.get(key+'/'+x+'/'+z),matrix:scratch.matrix.clone()}
    });
    for(const src of sources){
    const mesh=new T.InstancedMesh(src.geometry,src.material,rows.length);
    mesh.receiveShadow=src!==card;mesh.castShadow=src!==card&&key!=='cover'&&(!models.mobile||tree);mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    if(key==='pink'){
      mesh.material.side=T.DoubleSide;mesh.material.color.set(0xcdb681);
      mesh.material.roughness=1;
    }
    const cutoff={palm:105,oak:90,hedge:75,light:145,signal:114,shelter:103,cover:35}[key]||59;
    scene.add(mesh);patches.push({mesh,rows,near:src===card?cutoff*cutoff:0,range:src===card?410*410:cutoff*cutoff})
    }
  }
  let prevX=Infinity,prevZ=Infinity,prevQuality='',seen,clock=0;
  const moving=[],axis=new T.Vector3();
  return (p,quality,tick=0,dt=0)=>{
    clock=Math.max(tick,Math.min(tick+4,clock+dt*60));
    if(prevQuality!==quality||seen!==w.knocked||Math.hypot(p.x-prevX,p.z-prevZ)>=4){
      prevX=p.x;prevZ=p.z;prevQuality=quality;seen=w.knocked;moving.length=0;
      const factor=quality==='fast'?.49:quality==='ultra'?1.7:1;
      for(const {mesh,rows,near,range} of patches){
        let i=0;
        for(const r of rows){
          const d=(r.x-p.x)**2+(r.z-p.z)**2;
          if(d<near*factor||d>=range*factor)continue;
          const hit=seen.get(r.id);
          if(hit)moving.push({r,mesh,i,hit,base:w.furniture[r.id]});
          mesh.setMatrixAt(i++,r.matrix)
        }
        mesh.count=i;
        const matrices=mesh.instanceMatrix;
        matrices.clearUpdateRanges();
        if(i){matrices.addUpdateRange(0,i*16);matrices.needsUpdate=true}
      }
    }
    // Only update visible, unsettled instances. Match time also places a
    // fallen object correctly for a spectator arriving after the collision.
    for(let j=moving.length-1;j>=0;j--){
      const {r,mesh,i,hit,base}=moving[j],{dx,dz,travel}=hit;
      const pole=base.key==='light',bin=base.key==='bin';
      const t=Math.min(1,Math.max(0,clock-hit.tick)/(pole?52:42+travel*4));
      const u=1-(1-t)**2,bounce=Math.abs(Math.sin(3*Math.PI*t))*(1-t);
      const tilt=pole?Math.min(1,(t*1.38)**2)-.28*Math.max(0,Math.sin(Math.max(0,t-.725)*22))*(1-t):
        (bin?5:1)*u;
      scratch.quaternion.setFromAxisAngle(axis.set(dz,0,-dx),tilt*Math.PI/2);
      scratch.position.set(r.x-base.x,0,r.z-base.z).applyQuaternion(scratch.quaternion);
      scratch.position.x+=base.x+dx*travel*u;scratch.position.z+=base.z+dz*travel*u;
      scratch.position.y+=r.y+Math.abs(Math.sin(tilt*Math.PI/2))*propSizes[base.key][0]*.5+
        (pole?0:bounce*.43+Math.max(0,-Math.cos(tilt*Math.PI/2))*propSizes[base.key][1]);
      scratch.rotateY(r.a);scratch.scale.setScalar(r.s);scratch.updateMatrix();
      mesh.setMatrixAt(i,scratch.matrix);
      const matrices=mesh.instanceMatrix;
      matrices.clearUpdateRanges();matrices.addUpdateRange(0,mesh.count*16);matrices.needsUpdate=true;
      if(t===1)moving.splice(j,1)
    }
  }
}
