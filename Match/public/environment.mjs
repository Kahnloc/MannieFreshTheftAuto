import {harborGlints} from './harbor-light.mjs';
import {eastWater,eastGlints} from './east-bay.mjs';
import {tideGaps} from './estuary.mjs';
import {courtLight} from './diner-finish.mjs';
import * as T from './lib/three.js';
import {RGBELoader} from './lib/RGBELoader.js';
import {propSizes,fit} from './objects.mjs';
import {datePalm,treeCards} from './grove.mjs';
import {visiblePlants} from './plant-visibility.mjs';
import {lightAvenuePalms} from './avenue-light.mjs';
import {coast} from './coast.mjs';
import {nearRio,atmosphere,officeGlow,nightRoad,pavingLight,rainUniforms} from './coastal-light.mjs';
import {retail as shopWindows} from './retail.mjs';
import {offices,utils} from './glazing.mjs';
import {shadeTree} from './canopy.mjs';
import {strandTrees} from './headland.mjs';
import {watersideTrees} from './keys.mjs';
import {rooftopTrees} from './roof-club.mjs';
import {plantingCells,plantingPlan,borderPlants,shadeBorder} from './border.mjs';
import {deckTrees} from './pool-terrace.mjs';
import {gardenTrees} from './square.mjs';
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
  const swell=loader.loadAsync('art/surf.jpg').then(repeat);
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
      'shops','homes','paver_n','concrete_n','facade_n','asphalt_r','paver_r','concrete_r','facade_r','alloy','alloy_n','alloy_r','weave','weave_n','weave_r','sand','sand_n','sand_r','lobbies','brick','brick_n','brick_r','port-reflection','suite-probe','lounge-guests'].map(name=>loader.loadAsync(textures+name+'.jpg').then(repeat))
  ]);
  for(const t of [asphalt,paver,cement,facade,patch,branch,leaves,palmBark,shops,homes,detail[6],detail[9],detail[10],detail[13],detail[14],detail[15]])t.colorSpace=T.SRGBColorSpace;
  for(const t of [sky,env]){
    t.mapping=T.EquirectangularReflectionMapping;
    // The directional light supplies the direct sun. Keep its HDR counterpart
    // from making broad, blown out reflections on the whole street.
    const d=t.image.data,limit=T.DataUtils.toHalfFloat(t===sky?27:9);
    for(let i=0;i<d.length;i++)if(d[i]>limit)d[i]=limit;
  }
  await finishes;
  interior.swell=await swell;
  const air=atmosphere();
  coast(scene,sky,cement,mobile,air.phase);
  scene.environment=env;scene.environmentIntensity=.62;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06;
  return {...interior,air,asphalt,normals,paver,cement,facade,env,branch,leaves,alpha,patch,palmBark,shops,homes,
    paverN,cementN,facadeN,asphaltR,paverR,cementR,facadeR,occ:visibility(w),alloy:detail.slice(0,3),weave:detail.slice(3,6),sand:detail.slice(6,9),lobbies:detail[9],brick:detail.slice(10,13),probe:detail[13],suite:detail[14],loungeGuests:detail[15],seconds:{value:0}}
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
    vec2 qp=sea;
    ${tideGaps}
    // Expose the tide between the two banks as well as inside each old
    // bay. The road deck still occludes the water at the landing steps.
    off=max(off,access);
    if(sea.x>=125.&&sea.x<750.&&sea.y<125.&&sea.y> -750.){
      float column=floor(sea.x/125.);
      float row=floor(-sea.y/125.);
      vec2 inside=vec2(44.5,44.5)-abs(fract(sea/125.)-.5)*125.;
      if(row<=column+1.&&(sea.y< -125.||column<3.))off=max(off,min(inside.x,inside.y));
    }
    // Keep the ocean out of the paved island even at steep viewing angles
    // where the depth buffer cannot resolve the two large, close surfaces.
    if(off<-.6)discard;
    vec2 wind=vec2(shoreTime*.004,shoreTime*.012);
    vec2 ripple=texture2D(concreteMap,sea*vec2(.0054,.019)+wind).rg;
    vec2 chop=texture2D(concreteMap,sea.yx*vec2(.027,.0095)-wind*.73).gr;
    vec3 drift=texture2D(swellMap,sea*vec2(.024,.039)+wind*.19).rgb;
    vec3 choplet=texture2D(swellMap,sea.yx*vec2(.117,.079)-wind*.91).bgr;
    float wave=sea.y*.86+shoreTime*1.53+sin(sea.x*.14+shoreTime*.51)*1.93+chop.x*12.;
    float breaker=pow(.5+.5*sin(wave),7.);
    float shallow=1.-smoothstep(.0,97.,off+chop.x*8.);
    float froth=breaker*(1.-smoothstep(0.,12.,off))*smoothstep(.37,.71,ripple.r+chop.g)*.48;
    float crest=sin(wave)*.013+(ripple.r-chop.g)*.34+.097*(drift.r-choplet.g);
    vec3 reflectedRay=reflect(normalize(wp-cameraPosition),normalize(vec3((ripple.x-chop.x)*.5,1.,crest+chop.y-ripple.y)));
    vec3 surf=mix(vec3(.009,.082,.137),vec3(.021,.28,.36),shallow)*(.25+ripple.r+chop.g);
    surf*=.73+.39*drift.r+.16*choplet.b;
    {
      vec2 bayPoint=sea;
      float bayClock=shoreTime,foam=froth,surge=drift.r+choplet.b-1.;
      vec3 water=surf;
      ${eastWater}
      surf=water;froth=foam;
    }
    if(sea.y>1160.&&sea.x<10.&&sea.x>-390.&&sea.y<1450.){
      vec2 v=sea+vec2(238.,-1270.);
      float a=34.*(length(vec2(dot(v,vec2(.8,.6))/79.,dot(v,vec2(-.6,.8))/34.))-1.);
      float b=47.*(length((sea+vec2(164.,-1304.))/vec2(88.,47.))-1.);
      float bay=min(a,b)-pow(max(0.,16.-abs(a-b)),2.)/64.;
      float tide=bay+1.25*sin(sea.x*.14+sea.y*.13)+.66*sin(sea.x*.39-sea.y*.15)+.42*cos(sea.y*.75);
      float depth=tide+5.*sin(sea.x*.06+sea.y*.17)+3.*sin(sea.x*.16-sea.y*.04);
      float shelf=1.-smoothstep(-7.,42.,depth+chop.g*11.+ripple.r*9.);
      vec2 grain=texture2D(concreteMap,sea*.071+wind*.47).rg;
      float sandbar=clamp(.66+grain.g*1.28+.62*(ripple.r-chop.g),.53,1.46);
      surf=mix(surf,vec3(.013,.258,.246)*sandbar,shelf);
      float wash=.5+.5*cos(tide*2.13+drift.g*5.+choplet.g*1.7+shoreTime*1.78);
      froth+=.54*(1.-smoothstep(.2,4.,tide))*wash*smoothstep(.75,1.26,choplet.r+drift.b);
    }
    // Arc length behind the launch keeps the churn on its actual curved
    // path. A second diverging wave follows the bow on either side.
    if(abs(sea.x-12.)<105.&&abs(sea.y-1371.)<105.){
      float a=.115*(shoreTime-15.)-.59;
      vec2 p=sea-vec2(12.,1371.),axis=vec2(-cos(a),sin(a));
      float aft=67.*atan(dot(p,vec2(-axis.y,axis.x)),dot(p,axis)+.0001);
      float r=abs(length(p)-67.);
      float age=max(aft-5.,0.);
      float displacement=(drift.r-.5)*min(age*.16+1.,6.)+(choplet.g-.5)*1.31;
      float broken=smoothstep(.18,.85,drift.g*.49+choplet.g*.33+choplet.r*.18);
      float wake=(1.-smoothstep(.45,2.36+age*.073,abs(r+displacement*.51-.62)))*smoothstep(3.,8.,aft);
      float ridge=abs(r-1.47-.251*aft+displacement);
      float bow=(1.-smoothstep(.063,1.09+age*.041,ridge))*smoothstep(-6.,-1.,aft);
      float churn=clamp(wake*.84*exp(-age*.048)+bow*.74*exp(-age*.035),0.,1.);
      float wash=churn*(.14+.86*broken)*(1.-smoothstep(29.,64.,aft));
      froth+=wash;
      surf+=vec3(.018,.14,.163)*churn;
      surf*=.51+.49*smoothstep(1.,4.,length(vec2(r,aft*.36)));
    }
    float fresnel=pow(1.-clamp(abs(reflectedRay.y),0.,1.),4.);
    vec3 skyReflection=mix(vec3(.48,.63,.81),vec3(.093,.219,.48),smoothstep(.0,.54,reflectedRay.y));
    float sparkle=pow(max(0.,dot(reflectedRay,normalize(vec3(-85.,73.,68.)))),330.);
    diffuseColor.rgb=mix(mix(surf,skyReflection,.52*fresnel),vec3(.91,.969,.97),froth)+sparkle*4.;
    vec3 harborLight=vec3(0.);
    if(portSky>.5){
      vec3 horizon=mix(vec3(.063,.015,.062),vec3(.008,.013,.044),step(1.5,portSky));
      harborLight=horizon*(.31+chop.r);
      vec3 bayEye=normalize(cameraPosition-wp);
      float flicker=crest+(chop.r-ripple.g);
      float grains=smoothstep(.18,.86,.47*choplet.g+.53*drift.r+flicker);
      vec3 bayGlow=harborLight;
      ${eastGlints}
      harborLight=bayGlow;
      if(abs(sea.x)<335.&&sea.y>1010.&&sea.y<1435.){
        // Project the rows of lights onto a flat tide plane, then break the
        // reflected streaks apart with the same wave field as the surface.
        vec2 slope=clamp((cameraPosition.xz-sea)/max(cameraPosition.y-wp.y,1.),-6.,6.);
        vec2 jitter=vec2((chop.r-ripple.g)*17.+crest*6.,crest*80.);
        float glint=smoothstep(.22,.77,drift.r*.42+choplet.g*.58+crest);
        vec3 lights=quayReflection(sea,slope,jitter);
        vec2 hall=sea-15.*slope+jitter*1.4-vec2(67.,1134.);
        float rim=exp(-abs(length(hall*vec2(.75,1.))-40.)*.064);
        vec2 wheel=sea-32.*slope+jitter*1.8-vec2(-170.,1120.);
        float fair=exp(-.091*abs(abs(wheel.x)-22.)-.025*abs(wheel.y));
        float facet=.5+.5*sin(atan(hall.y,hall.x+.0001)*10.);
        lights+=mix(vec3(.25,.043,.27),vec3(.48,.17,.065),facet)*rim+vec3(.32,.42,.58)*fair;
        harborLight+=lights*(.05+glint*glint*.87);
      }
    }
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
    if(type===8)s.uniforms.swellMap={value:maps.swell};
    const air=maps.air??atmosphere();
    s.uniforms.portSky=air.phase;
    if(wear||type===2)Object.assign(s.uniforms,{roadMirror:air.mirror,roadVP:air.mirrorVP,hasMirror:air.mirrorEnabled});
    if(type===0)s.uniforms.plasterMap={value:maps.plaster};
    if(type===5)Object.assign(s.uniforms,{lobbyMap:{value:maps.lobbies},masonryMap:{value:maps.brick[0]}});
    if(type===9)s.uniforms.beachMap={value:maps.sand[0]};
    if(wear)s.uniforms.wearMap={value:wear};
    s.fragmentShader=common+utils+(type===8?'vec3 quayReflection(vec2 sea,vec2 slope,vec2 jitter){'+harborGlints+'}\n':'')+(wear?roadHeader+rainUniforms:type===2?rainUniforms:'')+`
      uniform float portSky;
      uniform float shoreTime;
      uniform sampler2D plasterMap,beachMap,lobbyMap,masonryMap,swellMap;
      uniform sampler2D urbanMap,concreteMap,tileMap,asphaltMap,cladMap,patchMap,frontageMap,occlusionMap;
      `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec2 face=vec2(abs(axis.x)>.5?wp.z:wp.x,wp.y);
        ${type===5||type===6?frontage(type):glazing?offices:surfaces[type]}
        ${[1,2,7].includes(type)?`
          vec2 shadow=texture2D(occlusionMap,wp.xz/vec2(1500.,2000.)+.5).rg;
          float sunReach=smoothstep(32.,57.,length(cameraPosition.xz-wp.xz))*(1.-shadow.r);
          diffuseColor.rgb*=mix(vec3(1.),mix(vec3(1.),vec3(.407,.518,.682),sunReach)*(.22+.78*shadow.g),1.-smoothstep(.14,.8,wp.y));
        `:''}`);
    if(type===8)s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=harborLight;');
    if(type===5)s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       totalEmissiveRadiance+=retailLight;
       if(portSky>.5){
         vec3 tube=mix(vec3(.016,.71,1.4),vec3(1.54,.027,.459),step(.53,rand2(floor(midpoint.xz))));
         float edgeLight=1.-smoothstep(.023,.096+fwidth(wp.y),abs(wp.y-3.22));
         totalEmissiveRadiance+=(tube*(3.2*edgeLight+.085*exp(-2.7*abs(wp.y-3.22)))+retailLight*vec3(1.25,.69,.48))*(1.-abs(axis.y));
       }`);
    if(type===4)s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n'+officeGlow+'\ntotalEmissiveRadiance+=paneLight;');
    if(type===6)s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       if(portSky>.5){
         vec2 office=floor(face/vec2(3.37,3.4));
         float occupied=rand2(office+midpoint.xz);
         totalEmissiveRadiance+=vec3(1.,.64,.39)*polished*smoothstep(.45,.93,occupied)*(.41+lightness);
       }`);
    if(wear)s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',nightRoad+'\n#include <opaque_fragment>');
    if(type===2)s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',pavingLight+'\n#include <opaque_fragment>');
    if([0,2,3,4,5,6].includes(type))s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',
      courtLight('wp','axis','portSky')+'\n#include <opaque_fragment>');
    const rough=glazing?'roughnessFactor=mix(clamp(roughnessFactor,.51,.87),.197,polished);':
      type===2?'roughnessFactor=mix(clamp(roughnessFactor,.48,.89),.128,step(1.5,portSky)*smoothstep(.08,.29,dirt+.22*stone.g)*gap);':
      type===1?roadFinish:layer?'roughnessFactor=clamp(roughnessFactor,.48,.89);':'';
    s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+rough);
  };
  material.customProgramCacheKey=()=>String(type);
  return material
}
// Compact nearby props into one draw per material. The distant blocks are
// represented by the city batches, so trees do not cost a draw per street.
export function streetProps(scene,w,models,maps,renderer){
  const scratch=new T.Object3D(),patches=[],beds=[],plants=[],street=[];
  const all=[...w.props,...w.palms.map(([x,z,h,a])=>['palm',x,0,z,a,h/9]),...strandTrees(),...rooftopTrees(),...gardenTrees(),...deckTrees(),...watersideTrees(),...plantingPlan(w)];
  for(const [key,size] of Object.entries({...propSizes,border:null})){
    if(key==='hedge')continue;
    const flowers=key==='pink',border=flowers||key==='border';
    const sources=border?[...borderPlants(maps.leaves,maps.alpha,false,flowers),...borderPlants(maps.leaves,maps.alpha,true,flowers)]:
      key==='palm'?datePalm(maps.palmBark):key==='oak'?shadeTree(maps.branch,maps.leaves,maps.alpha):[fit(models[key].children[0],size)];
    const tree=key==='palm'||key==='oak';
    const card=tree?treeCards(renderer,sources,key==='palm'?8.6:10.6,10.4,maps.air.phase):null;
    if(key==='palm')lightAvenuePalms(sources,maps.air.phase);
    if(border)for(const src of sources)shadeBorder(src.material,maps.air.phase);
    if(card)sources.push(card);
    const rows=all.filter(r=>r[0]===key).map(([,x,y,z,a,s])=>{
      scratch.position.set(x,y,z);scratch.rotation.set(0,a,0);scratch.scale.setScalar(s);scratch.updateMatrix();
      return {x,y,z,a,s,id:w.streetKeys.get(key+'/'+x+'/'+z),matrix:scratch.matrix.clone()}
    });
    // A stable partition gives the room reflection a contiguous prefix of
    // the regular instance buffer. Keep the same transforms for collisions,
    // including a pole or seat that has moved away from its base.
    if(!models.mobile){
      for(const r of rows)r.local=nearRio(r.x,r.z);
      rows.sort((a,b)=>Number(b.local)-Number(a.local))
    }
    const selected=border?[]:rows;
    if(border)beds.push({selected,query:plantingCells(rows)});
    for(const src of sources){
    const mesh=new T.InstancedMesh(src.geometry,src.material,rows.length);
    mesh.receiveShadow=src!==card;mesh.castShadow=src!==card&&key!=='cover'&&(!models.mobile||tree);mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const cutoff=border?(models.mobile?22:42):{palm:105,oak:90,light:145,signal:114,shelter:103,cover:35}[key]||59;
    const distant=src===card||border&&sources.indexOf(src)>=2;
    if(border&&distant)mesh.castShadow=false;
    // Billboard cards turn in the shader and don't have fixed bounds.
    const fixed=models.mobile&&(border||tree&&src!==card)&&rows.every(r=>r.id===undefined);
    const furniture=models.mobile&&!tree&&!border;
    const selection=fixed||furniture?visiblePlants(mesh):null;
    if(selection){
      mesh.name=(furniture?'Street / ':'Planting / ')+key+' / '+sources.indexOf(src);
      (furniture?street:plants).push(selection);
    }
    scene.add(mesh);patches.push({mesh,selection,rows:selected,near:distant?cutoff*cutoff:0,range:distant?(border?132**2:410**2):cutoff*cutoff})
    }
  }
  let prevX=Infinity,prevZ=Infinity,prevQuality='',seen,clock=0;
  const moving=[],axis=new T.Vector3();
  function populate(p,quality,tick=0,dt=0){
    clock=Math.max(tick,Math.min(tick+4,clock+dt*60));
    if(prevQuality!==quality||seen!==w.knocked||Math.hypot(p.x-prevX,p.z-prevZ)>=4){
      prevX=p.x;prevZ=p.z;prevQuality=quality;seen=w.knocked;moving.length=0;
      const factor=quality==='fast'?.49:quality==='ultra'?1.7:1;
      for(const {selected,query} of beds){
        selected.length=0;
        for(const r of query(p,132*Math.sqrt(factor)))selected.push(r);
      }
      for(const {mesh,rows,near,range,selection} of patches){
        selection?.reset();
        let i=0,local=0;
        for(const r of rows){
          const d=(r.x-p.x)**2+(r.z-p.z)**2;
          // Small silhouettes along the water still frame the concert hall
          // from the opposite bank. Extend only the distant tree cards.
          const shore=near&&(r.z>1000&&p.z>1000||r.y===.43&&r.x>143&&r.z<110);
          if(d<near*factor||d>=(shore?Math.max(range*factor,505**2):range*factor))continue;
          const hit=seen.get(r.id);
          if(hit)moving.push({r,mesh,i,selection,hit,base:w.furniture[r.id]});
          if(selection){selection.add(r.matrix);i++;continue}
          if(r.local)local++;
          mesh.setMatrixAt(i++,r.matrix)
        }
        if(selection)continue;
        mesh.count=i;
        if(!models.mobile)mesh.userData.floorCount=local;
        const matrices=mesh.instanceMatrix;
        matrices.clearUpdateRanges();
        if(i){matrices.addUpdateRange(0,i*16);matrices.needsUpdate=true}
      }
    }
    // Only update visible, unsettled instances. Match time also places a
    // fallen object correctly for a spectator arriving after the collision.
    for(let j=moving.length-1;j>=0;j--){
      const {r,mesh,i,selection,hit,base}=moving[j],{dx,dz,travel}=hit;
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
      if(selection)selection.move(i,scratch.matrix);
      else{
        mesh.setMatrixAt(i,scratch.matrix);
        const matrices=mesh.instanceMatrix;
        matrices.clearUpdateRanges();matrices.addUpdateRange(0,mesh.count*16);matrices.needsUpdate=true;
      }
      if(t===1)moving.splice(j,1)
    }
  }
  populate.selectPlants=(frustum,refreshShadow)=>{
    for(const patch of plants)patch.draw(frustum,refreshShadow);
  };
  populate.selectStreet=(frustum,refreshShadow)=>{
    for(const patch of street)patch.draw(frustum,refreshShadow);
  };
  return populate
}
