import {sunCourt} from './diner-finish.mjs';
import {shoreBounce} from './east-bay.mjs';
import * as T from './lib/three.js';
import {avenueGlints,lanternSpread} from './avenue-light.mjs';

// One sky state drives atmosphere, architecture, lamps and road materials.
// Presets are local graphics choices and do not alter the simulation.
export const skies={day:0,dusk:1,night:2};
// Local detail reflected by the polished floor extends beyond all four
// walls and includes the adjacent traffic lanes. Keep the larger city shell
// and lights at all distances. The normal and street views have no cutoff.
export function nearRio(x,z){
  const dx=Math.max(0,Math.abs(x+39.5)-17.5),dz=Math.max(0,Math.abs(z-39.5)-17.5);
  return dx*dx+dz*dz<=16*16
}
export function atmosphere(){
  return {phase:{value:0},mirror:{value:null},floorLive:{value:0},mirrorVP:{value:new T.Matrix4()},mirrorEnabled:{value:0}}
}
export function streetLighting(scene,renderer,maps,sun,hemi,bounce,mobile){
  const {phase,mirror,floorLive,mirrorVP,mirrorEnabled}=maps.air;
  let mode=0,target;
  const muted=[],shortened=[],counts=[];
  function restrictFloor(){
    // Scene roots only. Avoid a hierarchy walk for every guest and vehicle.
    for(const o of scene.children){
      if(!o.visible)continue;
      const d=o.userData;
      if(d.floorCount!==undefined&&d.floorCount<o.count){
        shortened.push(o);counts.push(o.count);o.count=d.floorCount;
      }else if((d.floorActor||o.isSkinnedMesh)&&!nearRio(o.position.x,o.position.z)){
        muted.push(o);o.visible=false
      }else if(d.otherVenue){
        for(const furniture of o.children)if(furniture.visible&&furniture.userData.indoorFitout){
          muted.push(furniture);furniture.visible=false
        }
      }
    }
  }
  function restoreFloor(){
    for(let i=0;i<shortened.length;i++)shortened[i].count=counts[i];
    for(const o of muted)o.visible=true;
    muted.length=shortened.length=counts.length=0
  }
  const sunDay=sun.color.clone(),dayFog=scene.fog.color.clone();
  const reflected=new T.PerspectiveCamera(),look=new T.Vector3(),clip=new T.Plane(),q=new T.Vector4(),plane=new T.Vector4();
  const skyFill=[new T.Color(0xadc1ff),new T.Color(0x87a6ff)];
  const pavement=[new T.Color(0xc6899b),new T.Color(0x926684)];
  const cityMist=new T.Color(0x997fad);
  function select(value){
    mode=Object.hasOwn(skies,value)?skies[value]:0;
    if(mode!==2&&target){mirror.value=null;target.dispose();target=null}
  }
  function apply(live,z=0,altitude=0){
    const seaBreeze=T.MathUtils.smoothstep(z,545,1020);
    const n=phase.value=live?mode:0;
    mirrorEnabled.value=floorLive.value=0;
    sun.color.copy(sunDay);sun.intensity=5.17;
    // Haze concentrates near the pavement. A roof view looks through
    // less of this layer, without changing the tint of the clear sky.
    const aboveStreet=T.MathUtils.smoothstep(altitude,5,64);
    scene.fog.color.copy(dayFog);
    scene.fog.density=.00226-.00152*seaBreeze-.00105*aboveStreet*(1-seaBreeze);
    if(!n){
      hemi.intensity*=1-.23*seaBreeze;
      bounce.intensity*=1-.35*seaBreeze;
      scene.environmentIntensity*=1-.28*seaBreeze;
      return
    }
    const night=n===2;
    sun.color.setHex(night?0xa1c0ff:0xff9366);sun.intensity=night?.24:.96;
    scene.fog.color.setHex(night?0x33334c:0x5c4a79);
    if(!night)scene.fog.color.lerp(cityMist,1-seaBreeze);
    scene.fog.density=night?.00234:.00186-.00092*seaBreeze;
    hemi.color.lerp(skyFill[n-1],.88);hemi.groundColor.lerp(pavement[n-1],.78);
    hemi.intensity*=night?.43:.99-.46*seaBreeze;
    bounce.intensity*=night?.26:1.15-.66*seaBreeze;
    scene.environmentIntensity*=night?.16:.65-.35*seaBreeze;
  }
  // Desktop Ultra uses a second clipped view of the actual street. No HUD,
  // arms, below-ground surfaces or second shadow-map pass in the mirror.
  function reflect(cam,profile,inRoom,viewLight){
    mirrorEnabled.value=floorLive.value=0;
    if(mobile||profile!=='ultra'||cam.position.y>20||cam.position.y<.12)return;
    // One clipped pass for the current surface. In Río the polished stone
    // runs above the pavement. Keep the reflected rays inside that room.
    const x=Math.abs(cam.position.x+39.5),z=cam.position.z;
    const dining=inRoom&&x>6.1&&x<17.5&&z>22.5&&z<56.5&&cam.position.y<4.38;
    if(!dining&&(phase.value!==2||inRoom))return;
    if(!target)target=new T.WebGLRenderTarget(1,1,{type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType});
    const w=Math.min(dining?672:896,Math.ceil(renderer.domElement.width*(dining?.4:.5)));
    target.setSize(w,Math.max(1,Math.round(w/cam.aspect)));
    reflected.position.copy(cam.position);reflected.position.y=(dining?.166:.05)-cam.position.y;
    cam.getWorldDirection(look);look.y*=-1;
    reflected.up.set(0,1,0).applyQuaternion(cam.quaternion);reflected.up.y*=-1;
    reflected.lookAt(look.add(reflected.position));reflected.updateMatrixWorld();
    const proj=reflected.projectionMatrix.copy(cam.projectionMatrix),m=proj.elements;
    clip.normal.set(0,1,0);clip.constant=dining?-.105:-.062;clip.applyMatrix4(reflected.matrixWorldInverse);
    plane.set(clip.normal.x,clip.normal.y,clip.normal.z,clip.constant);
    q.set((Math.sign(plane.x)+m[8])/m[0],(Math.sign(plane.y)+m[9])/m[5],-1,(1+m[10])/m[14]);
    const dot=plane.dot(q);if(dot<.001)return;
    plane.multiplyScalar(2/dot);m[2]=plane.x;m[6]=plane.y;m[10]=plane.z+1;m[14]=plane.w;
    reflected.projectionMatrixInverse.copy(proj).invert();
    mirrorVP.value.multiplyMatrices(proj,reflected.matrixWorldInverse);
    const old=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate,needs=renderer.shadowMap.needsUpdate;
    renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;
    const visible=cam.visible,intensity=viewLight?.intensity;
    // Keep the same light count and shader variants in both passes. Muting
    // the view light leaves the player's hands out of the road reflection.
    if(viewLight)viewLight.intensity=0;
    cam.visible=false;
    mirror.value=null;
    try{
      if(dining)restrictFloor();
      renderer.setRenderTarget(target);renderer.render(scene,reflected)
    }finally{
      if(dining)restoreFloor();
      cam.visible=visible;
      if(viewLight)viewLight.intensity=intensity;
      renderer.setRenderTarget(old);renderer.shadowMap.autoUpdate=auto;renderer.shadowMap.needsUpdate=needs;
    }
    mirror.value=target.texture;
    if(dining)floorLive.value=1;
    else mirrorEnabled.value=1
  }
  return {select,apply,reflect}
}

// The light masks follow the same floor and glazing coordinates as the
// daylight materials. Neighbouring rooms have independent shade and occupancy.
export const officeGlow=`
  if(portSky>.5){
    // Correlate rooms on a floor and wings on the same city lot. Use
    // the 62.5 m half-block grid shared by the native material.
    float address=fract(dot(floor(wp.xz/62.5),vec2(.75487766,.56984029))+.351);
    float mint=1.-smoothstep(.036,.086,abs(address-.083));
    float nightShift=smoothstep(.37,.86,address);
    float availability=.14*nightShift+.18*mint;
    float occupied=smoothstep(.426,.657,.57*choice+.25*row+.18*sheet+availability);
    float shade=mix(.19,1.,smoothstep(.12,.38,local.y));
    vec3 kelvin=mix(vec3(1.,.534,.244),vec3(.565,.789,1.),smoothstep(.35,.69,row*.43+sheet*.22+address*.35));
    kelvin=mix(kelvin,vec3(.54,1.,.779),mint*(.55+.38*row));
    float glow=(.36+.79*nightShift+.93*mint)*(.51+.98*row);
    if(portSky<1.5){
      // Short runs of adjoining bays share a fitout. Floor lights at the
      // top and occupied corner suites stand out against the dusk haze.
      float suite=fract(floor((wp.x+wp.z)/10.2)*.618+floor((wp.y-4.6)/3.4)*.331+address*4.287);
      float warm=smoothstep(.64,.9,suite);
      glow*=.52+.79*smoothstep(.13,.83,suite)+.64*warm;
      kelvin=mix(kelvin,vec3(1.,.659,.341),warm*.58);
      if(wp.z>1056.&&wp.z<1106.&&wp.x>144.&&wp.x<222.){
        occupied=max(occupied,.31+.46*row);
        glow*=1.52;
        kelvin=mix(kelvin,vec3(.53,1.,.787),wp.x<184.?.69:.18);
      }
    }
    if(portSky>1.5){
      float bayIndex=floor((wp.x+wp.z)/9.);
      float suite=fract((bayIndex+address*5.39)*.75487766+floor((wp.y-4.6)/3.4)*.391);
      glow*=.39+.53*smoothstep(.18,.57,suite);
      kelvin=mix(kelvin,vec3(1.,.603,.32),.51*smoothstep(.63,.94,suite));
    }
    float louvre=.36+.64*clamp(2.3*dot(room,vec3(.33)),0.,1.);
    paneLight=paneLight*.092+kelvin*polished*(1.-band)*occupied*shade*reveals*louvre*(.19+1.47*sheet)*glow;
    paneLight*=mix(1.,bayShade*bayRecess,.9);
    paneLight+=polished*(vec3(.012,.015,.029)+bayStrip*(.36+occupied*1.26))*(1.-band);
  }`;
export const rainUniforms=`
  uniform sampler2D roadMirror;
  uniform mat4 roadVP;
  uniform float hasMirror;

  // Small stones stay fixed to the pavement as the camera moves. Average
  // back to neutral as the projected footprint grows past one stone.
  float wetAggregate(vec2 location){
    vec2 stone=mat2(.792,-.61,.61,.792)*location*vec2(23.7,35.1);
    vec2 size=fwidth(stone);
    float resolution=1.-smoothstep(.48,1.75,max(size.x,size.y));
    vec2 base=floor(stone),u=fract(stone);
    u=u*u*(3.-2.*u);
    float a=mix(rand2(base),rand2(base+vec2(1.,0.)),u.x);
    float b=mix(rand2(base+vec2(0.,1.)),rand2(base+vec2(1.)),u.x);
    return mix(.5,mix(a,b,u.y),resolution);
  }

  // Broad specular lobe of the two long neon channels on the plaza
  // canopy. The real mirror resolves the fine shape where available.
  // Inputs are a ground point in metres, the direction to the viewer
  // and two samples of the aggregate under the film of water.
  vec3 galleryLight(vec2 p,vec3 eye,vec2 grain){
    vec3 shine=vec3(0.);
    float spanPower=.94;
    ${avenueGlints}
    return shine;
  }
  vec3 plazaLight(vec2 p,vec3 eye,vec2 grain){
    if(abs(p.x-8.)>34.||abs(p.y+32.88)>51.)return vec3(0.);
    vec2 edge=vec2(p.x-17.38,max(0.,abs(p.y+32.88)-5.09));
    float rim=length(edge);
    vec3 rose=vec3(1.,.013,.235);
    vec3 bounce=rose*.095*exp(-.54*abs(rim-4.98));
    float fixtures=length(vec2(abs(p.x-17.72)-3.18,mod(p.y+34.715,3.67)-1.835));
    bounce+=vec3(.19,.088,.034)*exp(-.37*fixtures*fixtures)*(1.-smoothstep(3.9,5.39,rim));
    if(eye.x>=-.015||eye.y<=0.||p.x>=12.40)return bounce;
    vec2 dir=-eye.xz/max(.01,length(eye.xz));
    vec2 lamp=vec2(12.40,clamp(p.y+dir.y*(12.40-p.x)/dir.x,-37.97,-27.79));
    vec2 gap=lamp-p;
    float range=max(0.,dot(gap,dir));
    float skew=dot(gap,vec2(dir.y,-dir.x));
    float miss=range*eye.y-5.24*length(eye.xz);
    float alignment=smoothstep(.05,.31,dir.x)*smoothstep(2.,12.,range)*(1.-smoothstep(54.,94.,range));
    float crossSlope=skew/(.18+.025*range)+grain.x*.66;
    float spread=miss/(.28+.044*range)+grain.y*.79;
    float glow=exp(-abs(crossSlope)*1.48-abs(spread)*1.22);
    vec3 shine=vec3(0.);
    ${lanternSpread}
    return bounce+rose*glow*alignment*mix(1.21,.81,hasMirror)+shine*mix(1.19,.27,hasMirror);
  }
`;
// Wet pavers use the same reflected scene as the road. For the direct path,
// intersect the reflected sight line with a row of lit awnings and shops.
// Locations of the original fixtures on each 125 m block, measured in
// city coordinates. Both road axes have an asymmetric pair. The broad
// static ground contribution is separate from the movable pole props.
export const eveningStreet=`
    vec2 junctionCell=(fract(streetPoint/125.+.5)-.5)*125.;
    bool avenue=abs(junctionCell.x)<abs(junctionCell.y);
    vec2 verge=avenue?junctionCell:junctionCell.yx;
    vec2 fixture=vec2(10.77,avenue?34.5:-40.5);
    // The seven landings bring the matching lamps 22.5 m from a junction.
    if(streetPoint.x>231. && streetPoint.y<113.){
      vec2 strip=floor(streetPoint/125.+(avenue?vec2(.5,0.):vec2(0.,.5)));
      if(avenue && strip.x==2. && strip.y>=-2. && strip.y<=0.)fixture.y=22.5;
      if(!avenue && strip.x>=2. && strip.x<=5. && strip.y==(strip.x==2.?-3.:strip.x==3.?-2.:-strip.x))fixture.y=-22.5;
    }
    vec2 warmDelta=(verge-fixture)*vec2(.156,.115);
    vec2 coolDelta=(verge+fixture)*vec2(.156,.115);
    float eastBeam=exp(-dot(warmDelta,warmDelta));
    float westBeam=exp(-dot(coolDelta,coolDelta));
    float bayCell=fract((streetPoint.x+streetPoint.y)/8.25+.29);
    float edgeBeam=exp(-.38*abs(abs(verge.x)-16.7))
      *smoothstep(15.,27.,abs(verge.y))*(.27+.73*bayCell*(1.-bayCell)*4.);
    vec3 tungsten=vec3(1.,.554,.232);
    vec3 pearly=vec3(.74,.836,1.);
    vec3 entrance=mix(tungsten,pearly,smoothstep(-.45,.52,sin(verge.y*.091+verge.x*.12)));
    // Opaque dry ground reflects the nearby fixture through a broad,
    // rough lobe. Fade it with incident light at the receiving point
    // so a distant pole cannot draw a sharp disk on a plaza or roof.
    float rowSign=verge.y*fixture.y>0.?1.:-1.;
    vec2 headOffset=vec2(9.05,fixture.y)*rowSign-verge;
    vec2 worldOffset=avenue?headOffset:headOffset.yx;
    vec3 towardHead=normalize(vec3(worldOffset.x,6.47,worldOffset.y));
    vec3 midway=normalize(towardHead+streetEye);
    float surface=clamp(dot(pavement,vec3(.2126,.7152,.0722)),0.,1.);
    float facet=clamp(.108+surface*.37,.108,.42);
    float denom=1.-(1.-facet)*midway.y*midway.y;
    float gloss=facet*facet/(denom*denom);
    float veil=1.-smoothstep(9.,16.5,abs(verge.x));
    float reach=veil*(eastBeam+westBeam);
    float fleck=.32+.68*smoothstep(.014,.094,surface);
    vec3 bulbColor=rowSign>0.?vec3(1.,.794,.53):vec3(.723,.865,1.);
    vec3 lampCatch=bulbColor*gloss*reach*fleck*.36;
    vec2 crossingCorner=(abs(junctionCell)-vec2(11.91,11.91))*.286;
    float crossingGlow=exp(-dot(crossingCorner,crossingCorner));
    vec3 fillLamp=(tungsten*eastBeam+pearly*westBeam*.96)*.71+entrance*edgeBeam*.51;
    fillLamp+=mix(vec3(.99,.67,.35),pearly,step(0.,junctionCell.x*junctionCell.y))*crossingGlow*.84;
    // Each lantern has a warm or cool pool, a smaller bright inner
    // footprint and a diffuse shoulder reaching the inner traffic lane.
    vec2 shoulder=(verge-vec2(6.28,fixture.y)*rowSign)*vec2(.175,.11);
    float spillToLane=exp(-dot(shoulder,shoulder));
    vec3 hood=mix(bulbColor,pearly,.35);
    vec3 lampPool=hood*(reach*reach*.38+spillToLane*.155)*(.38+.62*fleck);
    bouncedLamp=fillLamp*(.117+min(vec3(1.,1.,1.),pavement)*2.56)+lampPool+lampCatch;
    if(abs(streetPoint.x-62.5)<43.&&abs(streetPoint.y+62.5)<43.){
      vec2 garden=abs(streetPoint-vec2(62.5,-62.5));
      vec2 archLeg=garden-vec2(6.,.98);
      float archFall=exp(-dot(archLeg,archLeg)*.115);
      float poolEdge=length(max(vec2(0.,0.),garden-vec2(9.46,7.94)));
      float rimGlow=exp(-1.07*poolEdge);
      vec2 potGap=abs(garden-vec2(24.,24.))-vec2(4.85,1.23);
      float downLamp=exp(-dot(potGap,potGap)*.24);
      vec2 hedge=max(vec2(0.,0.),abs(garden-vec2(24.,24.))-vec2(5.38,1.76));
      float bronzeLine=exp(-length(hedge)*.91);
      float wallGlow=exp(-abs(garden.x-12.)*1.3-max(0.,abs(garden.y-33.)-4.)*.9);
      bouncedLamp+=(tungsten*(1.57*archFall+.92*downLamp+.39*bronzeLine)
        +vec3(.22,.62,1.)*(rimGlow*.51+wallGlow*.51))*(.28+min(pavement,vec3(.55,.55,.55))*2.1);
    }
`;

export const pavingLight=`
  if(axis.y>.8){
    if(portSky>.5&&wp.x>132.&&wp.x<143.){
      vec3 shoreP=wp,shoreTone=diffuseColor.rgb,bounceGlow=vec3(0.);
      ${shoreBounce}
      outgoingLight+=bounceGlow;
    }
    if(portSky<.5){
      vec3 P=wp,Eye=cameraPosition,Albedo=diffuseColor.rgb;
      ${sunCourt.replace('return ','outgoingLight+=')}
    }else if(portSky<1.5&&(dims.x>96.&&seam<14.||dims.x>83.&&abs(wp.x-62.5)<43.&&abs(wp.z+62.5)<43.)){
      vec3 streetEye=normalize(cameraPosition-wp);
      vec2 streetPoint=wp.xz;
      vec3 pavement=diffuseColor.rgb,bouncedLamp;
      ${eveningStreet}
      outgoingLight+=bouncedLamp;
    }else if(portSky>1.5&&dims.x>96.&&seam<14.){
      float film=(.25+.75*smoothstep(.08,.29,dirt+.22*stone.g))*(.46+.54*gap);
      vec3 eye=normalize(cameraPosition-wp);
      float fresnel=.19+.81*pow(1.-max(0.,eye.y),3.);
      vec2 grain=texture2D(tileMap,wp.zx*vec2(.75,1.33)).rb-.23;
      vec2 wobble=grain*.061+vec2(stone.r-dirt,dirt-stone.g)*.028;
      vec2 point=wp.xz-(eye.xz+wobble)*3.45/max(.04,eye.y);
      vec2 wall=mod(point+62.5,125.)-62.5;
      vec2 line=abs(wall.x)<abs(wall.y)?wall:wall.yx;
      float beam=exp(-abs(abs(line.x)-17.8)*.63)*smoothstep(15.,22.,abs(line.y));
      vec3 tint=mix(vec3(.013,.74,1.),vec3(1.,.008,.228),smoothstep(-.4,.4,sin(line.y*.122+sign(line.x))));
      // Diffuse spill follows a nearby fixture. Only a specular image
      // should slide down the pavement as the player turns their head.
      vec2 here=mod(wp.xz+62.5,125.)-62.5;
      float side=smoothstep(-2.,2.,abs(here.y)-abs(here.x));
      float along=mix(here.x,here.y,side),across=mix(here.y,here.x,side);
      vec3 spill=mix(vec3(.029,.43,.72),vec3(.76,.049,.217),.5+.5*sin(along*.28+across*.07));
      vec3 bounce=spill*(.031+.15*exp(-abs(seam-6.)*.48))*(.45+.55*dirt);
      float arcade=(1.-smoothstep(3.5,6.,abs(wp.x-17.38)))*(1.-smoothstep(7.,11.,abs(wp.z+32.88)));
      beam*=1.-.92*arcade;
      bounce+=arcade*vec3(.056,.027,.016);
      vec3 reflected=vec3(.056,.077,.12)+tint*beam*(1.7+stone.g);
      if(hasMirror>.5){
        vec4 hit=roadVP*vec4(wp.x,.025,wp.z,1.);
        vec2 uv=.5+.5*hit.xy/max(.001,hit.w)+wobble*vec2(.33,.9);
        vec2 delta=vec2(.0016,.006)*(1.4-.75*film);
        reflected=texture2D(roadMirror,uv).rgb*.48+
             (texture2D(roadMirror,uv+delta).rgb+texture2D(roadMirror,uv-delta).rgb)*.21;
      }
      outgoingLight=outgoingLight*(1.-.38*film)+film*(bounce+fresnel*reflected)
        +plazaLight(wp.xz,eye,grain*4.)*(.34+.66*film)
        +galleryLight(wp.xz,eye,grain*4.)*(.26+.74*film);
    }
  }`;
// Shared with the Unreal road mirror. Combine two scales of surface
// relief with the shallow depressions left by both sets of tyres.
// Footprint filtering blends subpixel wet and dry areas at grazing angles.
export const roadWater=`
  vec2 roadBlock=fract(asphaltXZ/125.+.5)*125.-62.5;
  float roadSide=min(abs(roadBlock.x),abs(roadBlock.y));
  float roadLong=max(abs(roadBlock.x),abs(roadBlock.y));
  float rutCenter=abs(roadSide-(roadSide<4.9?2.65:7.27));
  float ruts=1.-smoothstep(.08,.49,abs(rutCenter-.82));
  float crown=1.-smoothstep(.14,1.82,roadSide);
  float gutterPool=smoothstep(8.96,10.12,roadSide);
  float drainDist=abs(fract((roadLong-18.)/32.+.5)-.5)*32.;
  float channel=gutterPool*(1.-smoothstep(.41,1.54,drainDist));
  float runoff=.017*ruts-.012*crown+.026*gutterPool-.069*channel;
  float surfaceDepth=(relief-.123)+.63*(stoneGrain-.124)+runoff;
  vec2 footprintM=fwidth(asphaltXZ);
  float farFilm=smoothstep(.07,.79,max(footprintM.x,footprintM.y));
  float basin=smoothstep(-.023,.027,surfaceDepth);
  float coverage=mix(.12+.88*basin,.61+.13*ruts,farFilm);
`;
export const nightRoad=`
  if(portSky>.5&&axis.y>.8){
    float wet=step(1.5,portSky);
    vec2 laneCell=mod(wp.xz+62.5,125.)-62.5;
    vec2 streetUV=abs(laneCell.x)<abs(laneCell.y)?laneCell:laneCell.yx;
    float left=sign(streetUV.x);
    vec2 lampDistance=vec2(abs(streetUV.x)-9.7,mod(streetUV.y+11.,22.)-11.);
    float pool=exp(-dot(lampDistance,lampDistance)*.027);
    float sideWash=pow(clamp(abs(streetUV.x)*.088,0.,1.),2.);
    vec3 neon=mix(vec3(.06,.55,1.),vec3(1.,.033,.28),smoothstep(-.36,.36,sin(streetUV.y*.079+left*2.)));
    if(wet<.5){
      vec3 streetEye=normalize(cameraPosition-wp);
      vec2 streetPoint=wp.xz;
      vec3 pavement=diffuseColor.rgb,bouncedLamp;
      ${eveningStreet}
      outgoingLight+=bouncedLamp;
    }else{
      outgoingLight+=diffuseColor.rgb*(vec3(1.,.62,.32)*pool*1.95+neon*sideWash*1.05);
      vec2 slope=texture2D(asphaltMap,wp.zx*vec2(.78,.33)).rg-.19;
      vec2 asphaltXZ=wp.xz;
      float relief=tar,stoneGrain=fines;
      ${roadWater}
      float film=coverage*(.68+.32*smoothstep(.33,.79,pores));
      vec3 viewer=normalize(cameraPosition-wp);
      float fresnel=.128+.87*pow(1.-max(0.,viewer.y),2.45);
      vec3 mirrored=vec3(.023,.027,.043);
      if(hasMirror>.5){
        vec4 clipPoint=roadVP*vec4(wp.x,.025,wp.z,1.);
        vec2 pos=.5+.5*clipPoint.xy/max(.001,clipPoint.w);
        vec2 wobble=vec2(fines-.125,grit-.078)*vec2(.061,.279)+(slope+.1)*vec2(.034,.139);
        vec2 pixel=pos+wobble*(1.46-.68*film);
        vec2 delta=vec2(.0011,.012)*(1.56-film*.85);
        mirrored=texture2D(roadMirror,pixel).rgb*.38;
        mirrored+=.20*(texture2D(roadMirror,pixel+delta).rgb+texture2D(roadMirror,pixel-delta).rgb);
        mirrored+=.11*(texture2D(roadMirror,pixel+delta*3.35).rgb+texture2D(roadMirror,pixel-delta*3.35).rgb);
      }else{
        // Mobile traces against the street grid rather than drawing the city
        // twice. Intersect the reflected ray with each side of a city block.
        vec2 ray=-viewer.xz+(vec2(grit,fines)-vec2(.078,.124))*.39;
        // Trace to the outer retail walls, with space for the wider hotel
        // setback. Leave an open view through the near street crossing.
        vec2 gap=(18.6-laneCell*sign(ray))/max(abs(ray),vec2(.003));
        float wall=max(0.,max(gap.x,gap.y));
        vec2 crossAt=laneCell.yx+ray.yx*gap;
        if(gap.x>0.&&abs(crossAt.x)>18.6)wall=min(wall,gap.x);
        if(gap.y>0.&&abs(crossAt.y)>18.6)wall=min(wall,gap.y);
        vec2 hit=wp.xz+ray*wall;
        float span=abs(wall-gap.x)<.01?hit.y:hit.x;
        float elevation=wall*max(.01,viewer.y+(grit-.078)*.78+(fines-.123)*.18);
        vec2 bays=vec2(span*.32,elevation*.29);
        vec2 seam=abs(fract(bays)-.5);
        float lit=rand2(floor(bays));
        float pane=(1.-smoothstep(.24,.47,max(seam.x,seam.y)))*smoothstep(.39,.82,lit);
        vec3 tint=mix(vec3(.8,.22,.052),vec3(.27,.44,.69),lit);
        float cornice=exp(-abs(elevation-4.3)*1.43)+.58*exp(-abs(elevation-5.48)*2.3);
        vec3 strip=mix(vec3(.013,.61,.98),vec3(1.,.013,.19),rand2(floor(hit/25.)));
        float bright=(1.-smoothstep(36.,96.,wall))*smoothstep(.05,3.,wall);
        float windowLight=rand2(vec2(floor(span*.41),floor(elevation*.36)));
        float bayLight=.05+.95*smoothstep(.28,.89,windowLight);
        vec2 district=mod(hit+62.5,125.)-62.5;
        bright*=smoothstep(15.8,18.53,min(abs(district.x),abs(district.y)));
        float streetTree=abs(fract(span/13.+.3)-.5);
        bright*=.16+.84*smoothstep(.058,.18,streetTree);
        bright*=.47+.53*smoothstep(.078,.19,tar);
        float lobby=(1.-smoothstep(2.5,3.9,elevation))*smoothstep(.05,.45,elevation);
        mirrored+=bright*(tint*pane*.86+strip*cornice*2.15+
          vec3(1.,.47,.21)*lobby*.38*(1.-smoothstep(.34,.46,seam.x)))*(.15+pores)*bayLight;
      }
      // Vary glints with the broken surface without repeating the full
      // patch photograph across the lane every half metre.
      float pits=wetAggregate(wp.xz)-.5;
      float chips=smoothstep(-.38,.38,pits+.54*(pores-.57));
      float broken=smoothstep(.15,.61,pores*.58+grit+fines*.41);
      if(hasMirror<.5){
        float wear=mix(.52,1.48,chips);
        mirrored*=wear;
        film*=mix(.67,1.09,chips);
        broken=clamp(.71*broken+.45*chips,0.,1.);
      }
      // Preserve dark aggregate between puddles. Let the brighter reflected
      // sources carry through the wet lane without lifting the whole sky.
      vec3 highlights=max(mirrored-.09,vec3(0.));
      mirrored+=highlights*(.55+broken*.69);
      float peak=max(mirrored.r,max(mirrored.g,mirrored.b));
      mirrored/=1.+max(0.,peak-2.8)*.115;
      float coat=film*(1.34-.34*film)*mix(.76,1.08,chips);
      outgoingLight=outgoingLight*(1.-.31*film)+max(mirrored,vec3(0.))*coat*fresnel*1.32;
      vec2 ripple=clamp((vec2(fines,grit)-vec2(.125,.078))*9.+pits*vec2(.39,-.87),-1.,1.);
      outgoingLight+=plazaLight(wp.xz,viewer,ripple)
        *(.24+.76*coat)*(.53+.68*broken)*mix(.66,1.32,chips);
      outgoingLight+=galleryLight(wp.xz,viewer,clamp((vec2(fines,grit)-vec2(.125,.078))*9.,-1.,1.))
        *(.22+.78*coat)*(.42+.75*broken);
    }
  }`;
