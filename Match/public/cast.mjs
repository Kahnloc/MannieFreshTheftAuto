// All six looks use the match's 14 animation pivots. Geometry, weights,
// clothing and occlusion are fitted offline in port-cast.mjs.
import * as T from './lib/three.js';
import {newBody} from './actors.mjs';
import {finish} from './finish.mjs';
import {equipment} from './style-runner.mjs';
import {drape} from './tailor.mjs';
import {houseFill} from './house-light.mjs';
import {castNames} from './sim.mjs';

// Close-up glove panels in the undeformed mesh's local coordinates.
// Keep the weave and stitching attached to the cloth through each pose.
export const gloveFinish=`
  float u=x-.731;
  float palmZ=bind.z+.05;
  float glove=smoothstep(.632,.642,x);
  if(glove>0. && abs(coat)<.1){
    float aa=clamp(fwidth(x),.0002,.003);
    float filterK=1.-smoothstep(.0007,.0018,max(aa,fwidth(bind.z+bind.y)));
    float grain=.5+.5*filterK*cos(x*2180.)*cos((bind.z+bind.y)*1770.);
    float ribs=.5+.5*(1.-smoothstep(.0012,.003,aa))*cos(1290.*(x+bind.z*.23));
    float rim=1.-smoothstep(.001,.001+aa,abs(abs(u+.027)-.012));
    float band=1.-smoothstep(.010,.012,abs(u+.027));
    float cuff=1.-smoothstep(-.012,-.007,u);
    float stitch=.4+.6*smoothstep(-.22,.32,cos((bind.z-bind.y)*1340.));
    float seam=abs(u+.001-abs(palmZ)*.32);
    float piping=(1.-smoothstep(.0005,.001+aa,seam))*stitch;
    float cut=abs(palmZ+.005+u*.37);
    float pad=smoothstep(.012,.019,u)*(1.-smoothstep(.061,.072,u))*(1.-smoothstep(.016,.021,cut));
    float stripes=abs(abs(u+.36*palmZ-.038)-.004);
    float mark=pad*(1.-smoothstep(.001,.002+aa,stripes))*smoothstep(-.014,.005,bind.y-1.398);
    vec3 knit=vec3(.012,.015,.019)*(.77+.44*grain);
    vec3 panel=mix(knit,vec3(.029,.037,.042),pad*.92);
    panel=mix(panel,vec3(.010,.014,.018)*(.76+.58*ribs),cuff);
    float welt=abs(cut-.019);
    panel*=1.-.48*(1.-smoothstep(.0007,.0015+aa,welt))*smoothstep(.01,.024,u);
    panel=mix(panel,vec3(.049,.055,.064)*(.89+.11*filterK*cos(x*2130.)),band);
    panel+=vec3(.047,.041,.029)*(piping+.65*rim*stitch);
    panel=mix(panel,vec3(.44,.112,.016),max(mark,.85*rim*step(-.026,u)));
    float edgePad=abs(palmZ+.007-u*.24);
    float ridge=1.-smoothstep(.020,.027,edgePad);
    float knuckle=ridge*smoothstep(.039,.051,u)*(1.-smoothstep(.066,.084,u));
    panel*=1.+.46*knuckle;
    panel*=1.-.31*(1.-smoothstep(.002,.003+aa,abs(u-.068)))*ridge;
    ink=mix(ink,panel*(.73+.42*diffuseColor.r),glove);
  }`;

// Use bind coordinates for skin mottling, cuff shadow and the two rows
// of topstitching. Keep the same detail scale for every cast member.
export const sleeveFinish=`
  float exposed=(1.-smoothstep(.06,.22,coat))*(1.-smoothstep(.61,.643,x));
  float seamX=x+.22*(bind.z+.05);
  float shiftZ=bind.z+.43*(bind.y-1.407);
  float threadAA=max(fwidth(seamX),fwidth(shiftZ));
  float stitchMask=1.-smoothstep(.0006,.0019,threadAA);
  float filament=cos(shiftZ*1580.)*.5+.5;
  float placket=abs(abs(seamX-.671)-.004);
  float stitchRow=1.-smoothstep(.00026,.00082+threadAA,placket);
  float edgeShadow=1.-smoothstep(.002,.011,abs(seamX-.666));
  float seamMask=stitchRow*mix(.43,filament,stitchMask)*glove*(1.-smoothstep(.08,.24,coat));
  float fade=1.-smoothstep(.001,.003,threadAA);
  float freckles=sin(x*347.+shiftZ*119.)*sin(shiftZ*407.-bind.y*51.);
  float scatter=cos(x*71.+bind.y*61.)*sin(shiftZ*79.-x*53.);
  float wristShadow=smoothstep(.568,.638,x);
  ink*=1.+exposed*(.055*scatter+.036*freckles*fade-.15*wristShadow);
  ink*=1.-.23*edgeShadow*glove*(1.-smoothstep(.08,.24,coat));
  ink+=vec3(.061,.054,.042)*seamMask;
  ink+=vec3(.006,.008,.012)*glove*(1.-smoothstep(.08,.24,coat));
`;

// Crop and remap just the visible arm triangles. The world avatar and its
// loaded buffers stay immutable. This pass runs once per look, never per frame.
export function cameraSleeves(geo){
  const src=geo.attributes,p=src.position,idx=geo.index.array;
  const arm=new T.BufferGeometry(),vertices=[],remap=new Map(),faces=[];
  for(let j=0;j<idx.length;j+=3){
    if(Math.min(Math.abs(p.getX(idx[j])),Math.abs(p.getX(idx[j+1])),Math.abs(p.getX(idx[j+2])))<=.36)continue;
    for(let n=j;n<j+3;n++){
      if(!remap.has(idx[n])){remap.set(idx[n],vertices.length);vertices.push(idx[n])}
      faces.push(remap.get(idx[n]))
    }
  }
  for(const [key,a] of Object.entries(src)){
    const size=a.itemSize,data=new a.array.constructor(vertices.length*size);
    vertices.forEach((id,j)=>data.set(a.array.subarray(id*size,id*size+size),j*size));
    arm.setAttribute(key,new T.BufferAttribute(data,size,a.normalized))
  }
  arm.setIndex(faces);
  const pos=arm.attributes.position;
  const ramp=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
  for(let j=0;j<pos.count;j++){
    const x=pos.getX(j),s=Math.sign(x),u=Math.abs(x)-.731;
    const h=pos.getY(j)-1.407,z=pos.getZ(j)+.050;
    // The source is cut above the elbows. Continue the hidden ends of
    // both sleeves past the widest phone frustum, including mid-reload.
    if(Math.abs(x)<.55){
      const t=(.55-Math.abs(x))/.19;
      pos.setX(j,x-s*.39*t*t);
      continue
    }
    const cloth=arm.attributes._fabric.getX(j)>.9;
    // Keep the collar rigid on the forearm. Blend into the palm over a
    // small area of soft fabric instead of twisting the whole sleeve.
    if(u>-.12){
      const wrist=s>0?10:4,t=cloth?0:ramp(-.036,.037,u);
      arm.attributes.skinIndex.setXYZW(j,wrist-1,wrist,0,0);
      arm.attributes.skinWeight.setXYZW(j,1-t,t,0,0)
    }
    if(cloth){
      const fold=ramp(-.19,-.065,u);
      const amount=1-fold*.025+.030*fold*Math.sin(u*237+z*28);
      pos.setXYZ(j,x,1.407+h*amount,-.05+z*amount);
      continue
    }
    if(u<-.070)continue;
    const thumb=ramp(.013,.033,z)*ramp(.018,.061,u);
    const tips=ramp(.058,.095,u)*ramp(.019,.066,-h)*(1-thumb);
    const heel=ramp(-.034,.026,u)*(1-ramp(.044,.094,u));
    const du=.012*thumb-.006*tips;
    const dh=s<0 ? -.011*heel+.018*tips+.008*thumb:.007*thumb+.004*tips;
    pos.setXYZ(j,x+s*du,1.407+h+dh,-.05+z-.009*thumb)
  }
  // Smooth the digit joints against the original, welded topology. Split
  // UV seams must move together or they open up in the close camera.
  const welded=new Map(),groups=[];
  for(let j=0;j<pos.count;j++){
    if(Math.abs(pos.getX(j))<.724)continue;
    const id=vertices[j],key=p.getX(id)+','+p.getY(id)+','+p.getZ(id);
    if(!welded.has(key))welded.set(key,{ids:[],ring:new Set()});
    groups[j]=welded.get(key);groups[j].ids.push(j)
  }
  for(let j=0;j<faces.length;j+=3){
    for(let k=0;k<3;k++){
      const a=groups[faces[j+k]],b=groups[faces[j+(k+1)%3]];
      if(a&&b){a.ring.add(b);b.ring.add(a)}
    }
  }
  for(const g of welded.values())g.point=new T.Vector3().fromBufferAttribute(pos,g.ids[0]);
  const mean=new T.Vector3();
  for(const g of welded.values()){
    if(!g.ring.size)continue;
    mean.set(0,0,0);
    for(const q of g.ring)mean.add(q.point);
    mean.divideScalar(g.ring.size).lerp(g.point,.52);
    for(const id of g.ids)pos.setXYZ(id,mean.x,mean.y,mean.z)
  }
  // Keep the two UVs at each atlas cut. Accumulate the triangle areas
  // across both sides before normalizing. Only identical skin bindings
  // can stay joined during the entire animation.
  const {skinIndex,skinWeight,_fabric}=arm.attributes;
  const roots=new Map(),parent=new Uint32Array(pos.count);
  for(let j=0;j<pos.count;j++){
    const x=pos.getX(j),candidates=roots.get(x);
    parent[j]=j;
    if(!candidates){roots.set(x,[j]);continue}
    for(const i of candidates){
      if(pos.getY(i)!==pos.getY(j)||pos.getZ(i)!==pos.getZ(j)||_fabric.getX(i)!==_fabric.getX(j))continue;
      let k=0;
      while(k<4&&skinIndex.array[i*4+k]===skinIndex.array[j*4+k]&&skinWeight.array[i*4+k]===skinWeight.array[j*4+k])k++;
      if(k===4){parent[j]=i;break}
    }
    if(parent[j]===j)candidates.push(j)
  }
  const renderIndex=arm.index;
  arm.setIndex(faces.map(i=>parent[i]));
  arm.computeVertexNormals();
  arm.setIndex(renderIndex);
  const normals=arm.attributes.normal;
  for(let j=0;j<pos.count;j++)if(parent[j]!==j)normals.copyAt(j,normals,parent[j]);
  return arm
}

// Keep the edge of a shoulder seam and two narrow rows at the hem
// coherent through motion. Filter the yarn before it becomes subpixel.
// Charcoal twill on Cruz. A six-panel seam follows the crown in the
// original bind pose. The cap brim and the skin below it meet at the
// back, so require the dyed red pigment there before changing the ink.
export const cruzDetail=`
  float dyeRed=smoothstep(.011,.061,ink.r-1.78*max(ink.g,ink.b));
  float headPanel=smoothstep(1.662,1.703,bind.y);
  float visor=(1.-smoothstep(-.124,-.111,bind.z))*smoothstep(1.634,1.655,bind.y);
  float capMask=max(headPanel,max(visor,dyeRed*smoothstep(1.637,1.662,bind.y)));
  if(capMask>.001){
    vec2 roundCap=vec2(bind.x,bind.z+.023);
    float radius=max(.002,length(roundCap));
    vec2 radial=roundCap/radius;
    float arc=abs(radial.x*(3.-4.*radial.x*radial.x))*radius*.33333;
    float roll=abs(bind.y-1.686-.114*bind.z);
    float seam=min(arc,roll);
    float ridge=1.-smoothstep(.0008,.0016+footprint,seam);
    float stitch=(1.-smoothstep(.0001,.00078+footprint,abs(seam-.0032)))*
      (.62+.38*cos(1230.*(bind.y+bind.z*.51+bind.x*.37)));
    float fuzzCap=sin(431.*bind.x+253.*bind.y)*sin(393.*bind.z-315.*bind.y);
    float cotton=clamp(.43+.96*ink.r+.18*ink.b,.39,1.16);
    vec3 cap=vec3(.036,.033,.03)*cotton;
    cap*=1.+seamFade*(.13*fuzzCap-.34*ridge+.24*stitch);
    cap+=seamFade*stitch*vec3(.012,.009,.006);
    // Rolled lower band and double topstitching around the crown.
    float bandHeight=bind.y-1.685-.126*bind.z;
    float band=1.-smoothstep(.006,.009+footprint,abs(bandHeight));
    float trimLine=1.-smoothstep(.00025,.0012+footprint,abs(abs(bandHeight)-.0048));
    float bindingEdge=1.-smoothstep(.001,.0025+footprint,abs(bandHeight-.009));
    cap*=1.+seamFade*(.34*band-.57*bindingEdge);
    cap+=vec3(.033,.026,.018)*seamFade*trimLine*(.67+.33*cos(891.*(bind.x+bind.z)));
    ink=mix(ink,cap,capMask);
  }
  // A worn two-colour sunrise print, slightly pulled by the rear folds.
  vec2 mark=vec2(bind.x+.0043*fold,bind.y-1.148+.0048*napBreak);
  float circle=length(mark);
  float printEdge=min(abs(circle-.075)-.0022,abs(circle-.087)-.0013);
  float rays=abs(sin(100.*mark.x+15.*mark.y));
  float raysBand=(1.-smoothstep(.076,.087,circle))*smoothstep(.051,.069,circle);
  float linework=(1.-smoothstep(.001,.003+footprint,printEdge))*(.26+.74*smoothstep(-.04,.008,mark.y));
  float worn=.76+.12*slub+.12*napBreak;
  float screenInk=(linework+.74*raysBand*smoothstep(.42,.73,rays))*worn;
  float sunDisc=(1.-smoothstep(.047,.049+footprint,circle))*smoothstep(-.011,.002,mark.y);
  screenInk+=.68*sunDisc*worn;
  ink*=1.-panel*seamFade*min(.78,screenInk)*vec3(.91,.89,.83);
`;

export const outfitDetail=`
  float textile=smoothstep(.21,.53,coat);
  float bodyX=abs(bind.x);
  float clothY=bind.y+.021*cos(bind.x*11.)+.052*bind.z;
  float shoulderSeam=abs(bodyX-.182-.34*(bind.y-1.32)-.14*bind.z);
  float shoulderEdge=smoothstep(1.21,1.33,bind.y)*(1.-smoothstep(1.48,1.54,bind.y));
  float upperSeam=mix(1.,shoulderSeam,shoulderEdge);
  float turnback=abs(abs(clothY-.936)-.004);
  float seamD=min(upperSeam,turnback+.35*smoothstep(.18,.25,bodyX));
  float footprint=max(fwidth(bind.x),max(fwidth(bind.y),fwidth(bind.z)));
  float yarnFade=1.-smoothstep(.001,.005,footprint);
  float seamFade=1.-smoothstep(.004,.014,footprint);
  float groove=(1.-smoothstep(.001,.003+footprint,seamD))*seamFade;
  float bevel=(1.-smoothstep(.0005,.0016+footprint,abs(seamD-.003)))*seamFade;
  float threadBreak=.61+.39*yarnFade*cos((bind.x+bind.y+.43*bind.z)*1090.);
  float fibre=sin(1350.*(bind.x+.7*bind.z))*sin(1210.*(bind.y+.15*bind.x));
  ink*=1.+textile*(.077*fibre*yarnFade-.23*groove+.16*bevel*threadBreak);
  ink+=vec3(.024,.020,.015)*textile*bevel*threadBreak;
  // Bias ambient occlusion toward the valleys between creases. The
  // deformed panel itself supplies the moving specular and key light.
  float panel=(1.-smoothstep(-.157,-.085,bind.z))*(1.-smoothstep(.134,.19,bodyX));
  panel*=smoothstep(.93,1.01,bind.y)*(1.-smoothstep(1.385,1.474,bind.y));
  float belt=1.-smoothstep(1.066,1.21,bind.y);
  float gathered=bind.y+.031*sin(11.*bind.x+.41)+bind.x*.21+.065*bind.x*sin(33.*bind.y);
  float stretched=bind.x*(1.22-.67*(bind.y-1.04))+.016*sin(bind.y*16.+.25)-.06*(bind.y-1.34);
  float fold=mix(.64*sin(72.*stretched)+.36*sin(113.*stretched+.76),
                 .66*sin(95.*gathered)+.34*cos(159.*gathered+1.45),.74*belt);
  float occlusion=pow(max(0.,.5-.5*fold),2.);
  float spine=1.-smoothstep(0.,.068,abs(bind.x+.009*sin(18.*bind.y)));
  float shoulderShade=smoothstep(1.307,1.434,bind.y)*(1.-smoothstep(.04,.13,bodyX));
  ink*=1.-panel*seamFade*(.39*occlusion+.13*spine+.17*shoulderShade);
  // Ribbed neck binding and an inset return seam. Keep the edge
  // attached to the neckline as the back twists under the shoulder.
  float collar=abs(bind.y-1.426-2.6*bind.x*bind.x);
  float neckEdge=(1.-smoothstep(.094,.129,bodyX))*(1.-smoothstep(-.16,-.114,bind.z));
  float rib=(1.-smoothstep(.004,.011+footprint,collar))*neckEdge;
  float seamShadow=1.-smoothstep(.001,.004+footprint,abs(collar-.011));
  float slub=sin(283.*bind.x+53.*bind.y)*sin(212.*bind.y-78.*bind.z);
  float napBreak=sin(69.*stretched+31.*bind.y)*sin(171.*gathered+11.*bind.x);
  ink*=1.+seamFade*(rib*(.21+.13*yarnFade*cos(820.*bind.x))-.38*neckEdge*seamShadow);
  ink*=1.+seamFade*panel*(.087*slub+.098*napBreak);
  float mottling=sin(237.*bind.z+131.*bind.x)*sin(324.*bind.y-159.*bind.z);
  ink*=1.+.036*mottling*(1.-textile)*seamFade;
`;

// Use the same world-space directions and local emitters as the Unreal
// material. Weight the projected solid angle of shop windows by distance.
// Coordinates in metres are east, up and south.
export const garmentLight=`
  float night=smoothstep(1.,2.,Phase);
  float dusk=smoothstep(0.,1.,Phase)-night;
  float day=1.-night-dusk;
  float edge=pow(1.-clamp(abs(dot(N,V)),0.,1.),2.4);
  float shopInterior=(1.-smoothstep(16.,18.,abs(P.x+39.5)))*
                     (1.-smoothstep(16.,18.,abs(P.z-39.5)))*(1.-smoothstep(3.,5.,P.y));
  vec3 sun=normalize(vec3(-85.,73.,68.));
  float key=max(0.,dot(N,sun)+.12);
  float halo=pow(max(0.,.5-.5*dot(sun,V)),2.);
  // Shallow light along fibres and a warm edge through thin skin.
  vec3 amber=vec3(1.,.651,.387);
  float wrap=smoothstep(-.46,.68,dot(N,sun));
  vec3 bounce=day*amber*(key*(.023+.72*halo*edge)+.049*wrap*edge);
  bounce+=day*Pigment*amber*wrap*wrap*.17;
  bounce+=day*amber*Pigment*key*key*(.14+.54*edge);
  // Under backlighting, cloth fibres catch a broad lobe above the
  // shoulder. The lobe rotates with the surface and the sun. Keep fabric
  // in the valleys shaded and let the rough weave break up the ridge.
  float facing=clamp(dot(N,V),0.,1.);
  float raised=smoothstep(-.14,.58,N.y);
  float backlight=smoothstep(.28,.91,halo);
  float nap=smoothstep(-.72,.21,dot(N,sun));
  float yarnMask=smoothstep(.095,.42,dot(Pigment,vec3(.21,.72,.07)));
  float sheen=nap*(.18+raised*.82)*(1.-.83*facing*facing);
  vec3 sunlight=vec3(1.,.735,.482);
  bounce+=day*backlight*sunlight*(.046+.49*yarnMask+Pigment*.38)*sheen;
  // Slender secondary folds run from the shoulder blades into the
  // gathers above the belt. Differentiate their height on the moving
  // surface so turning away from the sun exchanges light and shade.
  float grainX=restP.x*(1.22-.67*(restP.y-1.04))+
    .016*sin(restP.y*16.+.25)-.06*(restP.y-1.34);
  // Vary the rib width where the cloth is pulled toward the armhole.
  // Diagonal tension breaks up the straight ridge above the waist.
  float tension=sin(22.*restP.y+27.*restP.x+.73);
  float tuck=grainX+.008*tension-.069*(restP.y-1.31)+
             .0025*sin(57.*restP.y-31.*restP.x);
  float slack=1.-smoothstep(1.08,1.26,restP.y);
  float pleat=.0049*sin(72.*tuck)+.0038*sin(113.*tuck+.76)+
              .0015*sin(192.*tuck-5.*restP.y)+slack*.0021*sin(127.*restP.y+56.*tuck);
  vec3 du=dFdx(P),dv=dFdy(P);
  vec3 acrossU=cross(dv,N),acrossV=cross(N,du);
  float area=dot(du,acrossU);
  vec3 slope=(dFdx(pleat)*acrossU+dFdy(pleat)*acrossV)*sign(area)/max(abs(area),.0000001);
  vec3 fibreN=normalize(N-slope);
  // The fabric mask fades below the shoulder seam on scanned outfits.
  // Continue bright cloth across that join. Use the surface colour and
  // rear panel bounds to stop at dark straps, skin and the neck.
  float outside=abs(restP.x+.009*tension);
  float fan=smoothstep(1.194,1.433,restP.y);
  float seamArc=outside-(.034+.055*fan);
  float crest=1.-smoothstep(.003,.025+.049*fan,abs(seamArc));
  float yoke=smoothstep(1.236,1.412,restP.y+.017*tension+.021*crest);
  float bindingHeight=1.428+2.4*restP.x*restP.x;
  float binding=1.-smoothstep(.004,.015,abs(restP.y-bindingHeight));
  float brightYarn=smoothstep(.173,.47,dot(Pigment,vec3(.21,.72,.07)));
  float fabricTop=smoothstep(1.355,1.434,restP.y)*(1.-smoothstep(1.437,1.499,restP.y));
  float fibreMask=max(smoothstep(.04,.52,weaveMask),fabricTop*brightYarn);
  float drape=fibreMask*(1.-smoothstep(.118,.168,outside));
  drape*=smoothstep(.983,1.107,restP.y)*(1.-smoothstep(1.415,1.483,restP.y));
  drape*=(1.-smoothstep(-.155,-.084,restP.z))*(1.-smoothstep(.003,.011,fwidth(tuck)));
  float sunTilt=dot(sun,fibreN);
  float napLight=smoothstep(-.44,.192,sunTilt);
  float grazing=1.-.58*pow(clamp(dot(fibreN,V),0.,1.),2.);
  // Slender highlights survive on the lower ridges. Diffuse light
  // spreads across both blades where the panel curves over the back.
  float loose=napLight*grazing*(.19+.76*yoke);
  float softKey=smoothstep(-.98,.16,sunTilt+.23*crest);
  float gatherKey=smoothstep(.995,1.229,restP.y)*(1.-smoothstep(1.28,1.39,restP.y));
  float folded=smoothstep(.23,.78,.62*sin(72.*tuck+.68)+.38*sin(113.*tuck+1.09));
  float slant=.81+.19*sin(22.*restP.y+37.*restP.x);
  float ridgeCatch=gatherKey*folded*slant*(.29+.71*softKey)*(.61+.68*grazing);
  float pile=yoke*(.057+.79*crest)*softKey*(.55+.52*grazing)+1.24*ridgeCatch;
  // Compressed, fine vertical ridges break through the diagonal gathers.
  float narrow=smoothstep(.61,.987,sin(72.*tuck+.42*cos(33.*tuck)));
  pile+=slack*.61*narrow*(.24+.76*softKey)*(.61+.39*grazing);
  float edging=binding*softKey*.20;
  float fuzz=sin(354.*tuck+13.*restP.y)*cos(269.*restP.y-85.*restP.x);
  vec3 threadSun=vec3(1.,.64,.39)*(.055+.46*yarnMask+Pigment*.53);
  bounce+=day*backlight*drape*threadSun*(loose+pile+edging)*(1.+.17*fuzz);
  // Directional scatter in a dark brushed hat or hair. Mask the face,
  // keeping the gentle rim on the outside silhouette as the head turns.
  float crownShade=1.-smoothstep(.044,.161,dot(Pigment,vec3(.21,.72,.07)));
  float crown=smoothstep(1.672,1.714,restP.y)*crownShade;
  float grazingSun=smoothstep(-.47,.61,dot(N,sun));
  bounce+=day*backlight*crown*vec3(1.,.603,.321)*grazingSun*(.043+.64*edge);
  // Warm scatter at the rounded deltoid. Taper it before the elbow.
  // The skin mask keeps the soft edge out of the dyed jacket sleeves.
  float shoulderSkin=(1.-smoothstep(.04,.26,weaveMask))*smoothstep(.132,.207,abs(restP.x));
  shoulderSkin*=1.-smoothstep(.319,.422,abs(restP.x));
  shoulderSkin*=smoothstep(1.20,1.36,restP.y)*(1.-smoothstep(1.515,1.58,restP.y));
  float shoulderWrap=smoothstep(-.93,.09,dot(N,sun));
  bounce+=day*backlight*shoulderSkin*vec3(1.,.49,.26)*(.014+.24*Pigment)*
          shoulderWrap*(.36+edge);
  bounce+=day*backlight*amber*(.021+.065*yarnMask)*nap*nap;
  bounce+=dusk*vec3(.98,.31,.20)*key*(.035+.29*edge);
  bounce+=night*vec3(.23,.43,.96)*max(0.,N.y+.26)*(.015+.073*edge);
  if(Phase>.5&&abs(P.x)<32.&&abs(P.z)<83.&&P.y<10.){
    // Pink soffits on the hotel side, cooler light from the shop opposite.
    vec3 hotel=vec3(-19.8,4.25,clamp(P.z,-54.,-22.3))-P;
    vec3 arcade=vec3(19.4,3.18,clamp(P.z,-52.,-19.))-P;
    vec3 corner=vec3(23.,3.93,23.)-P;
    float west=clamp(.34+.66*dot(N,normalize(hotel)),0.,1.)/(1.+.006*dot(hotel,hotel));
    float east=clamp(.36+.64*dot(N,normalize(arcade)),0.,1.)/(1.+.009*dot(arcade,arcade));
    float south=clamp(.24+.76*dot(N,normalize(corner)),0.,1.)/(1.+.008*dot(corner,corner));
    vec3 reflected=vec3(1.,.062,.26)*west+vec3(.16,.63,1.)*east+vec3(1.,.28,.135)*south;
    // Wet road returns the sign colours at low angles to the lane.
    float ground=max(0.,.38-N.y)/(1.+.39*max(0.,P.y));
    // Preserve the dark tones of the hat, hair and pants under glass.
    // Only the thin grazing highlight is independent of the fabric dye.
    float reflectedLuma=dot(reflected,vec3(.21,.72,.07));
    vec3 neutral=vec3(reflectedLuma,reflectedLuma,reflectedLuma);
    vec3 returnLight=mix(reflected,neutral,.27);
    vec3 spill=returnLight*(Pigment*.205+edge*(.054+.095*Pigment));
    // Light from the soffit falls strongest on upward facing surfaces.
    float canopy=smoothstep(-.04,.7,N.y)*east;
    bounce+=night*vec3(.96,.083,.25)*canopy*(.049+.26*Pigment);
    bounce+=(night+.56*dusk)*(spill+
        night*ground*(vec3(.085,.016,.039)+vec3(.015,.025,.064)*N.z*N.z)*Pigment);
  }
  return bounce*(1.-shopInterior);
`;

export function wardrobe(models,maps){
  const sources=castNames.map((name,i)=>{
    const mesh=models['cast'+i].children[0],geo=mesh.geometry,mat=mesh.material;
    mat.map.anisotropy=4;
    if(!geo.attributes._fabric||!geo.attributes.skinWeight||!geo.attributes._cavity)throw new Error('Incomplete rig for '+name);
    return {geo,material:mat}
  });
  function outfit(i,first=false){
    const source=sources[i];
    if(first&&!source.armGeo)source.armGeo=cameraSleeves(source.geo);
    if(!first&&!source.playable)source.playable=drape(source.geo,i);
    const body=newBody(first?source:{geo:source.playable,material:source.material},first),mat=body.material;
    mat.customProgramCacheKey=()=>first?'street19-view':i===0?'street28-cruz':'street28-player';
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float _fabric,_cavity;varying vec2 fabric; varying vec3 bind;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nfabric=vec2(_fabric,_cavity);bind=position;');
      shader.fragmentShader='varying vec2 fabric; varying vec3 bind;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`#include <color_fragment>
          float ao=fabric.y;
          float x=abs(bind.x),y=bind.y;
          float coat=fabric.x;
          vec3 ink=diffuseColor.rgb;
          // The Pro scans are continuous from head to torso. Keep painted
          // fabric seams, skin and hair in the same lighting space.
          float glovePanel=step(.609,x)*(1.-smoothstep(.003,.012,coat));
          float skin=1.-smoothstep(.06,.22,coat);
          ink=pow(ink,vec3(.91))*.94;
          if(glovePanel>.5){
            ink=vec3(.019,.023,.029);
            ink+=vec3(.061,.056,.048)*(1.-smoothstep(.0009,.0025,abs(x-.684)));
          }
          ao=mix(1.,ao,.46+.24*coat);
          ${first?gloveFinish+sleeveFinish:outfitDetail+(i===0?cruzDetail:'')}
          diffuseColor.rgb=ink*mix(ao,ao*ao,.38);
        `)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=mix(.78,.61,skin);
          if(y>1.60)roughnessFactor=.65;
          ${first?'if(x>.642 && abs(coat)<.1)roughnessFactor=.67;':''}`)
      if(first)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        // Broad sky reflection across the curved glove. Preserve the
        // incoming light direction and local color of the street.
        float cuffEdge=1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
        // The close camera receives sky fill even in the hotel shadow.
        // Roll off only the brightest reflected skin. Keep dark fabric
        // responsive to lights from the street and the windows.
        float highKey=smoothstep(.10,.56,dot(outgoingLight,vec3(.213,.715,.072)));
        outgoingLight*=mix(vec3(1.),vec3(.63,.54,.50),highKey*exposed);
        vec3 bounce=diffuseColor.rgb*vec3(.94,.88,.82);
        outgoingLight+=bounce*(.08+.21*cuffEdge*cuffEdge);
        outgoingLight+=vec3(.017,.020,.028)*glove*(.36+cuffEdge*cuffEdge);
        outgoingLight+=vec3(.014,.006,.004)*coverMask*cuffEdge*cuffEdge;
        #include <opaque_fragment>`);
      if(!first){
        shader.uniforms.wardrobePhase=maps.air?.phase??{value:0};
        shader.fragmentShader=`uniform float wardrobePhase;
          vec3 localFill(vec3 P,vec3 N,vec3 V,vec3 Pigment,float Phase){${houseFill}}
          vec3 garmentBounce(vec3 P,vec3 N,vec3 V,vec3 Pigment,float Phase,vec3 restP,float weaveMask){${garmentLight}}
        `+shader.fragmentShader;
      }
      // Fade the close material into a readable silhouette across the road.
      // This still goes through depth testing, tone mapping and city fog.
      if(!first)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float farFill=smoothstep(15.,48.,length(vViewPosition));
        float clothEdge=1.-abs(dot(normal,normalize(vViewPosition)));
        float closeRim=(1.-smoothstep(3.,11.,length(vViewPosition)))*pow(max(0.,clothEdge),3.);
        vec3 clothNormal=inverseTransformDirection(normal,viewMatrix);
        vec3 clothView=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
        vec3 clothWorld=cameraPosition-clothView*length(vViewPosition);
        float garmentLightLevel=dot(diffuseColor.rgb,vec3(.213,.715,.072));
        float brightFabric=smoothstep(.14,.49,garmentLightLevel);
        float highSun=1.-smoothstep(.0,1.,wardrobePhase);
        outgoingLight*=mix(1.,.94-.52*brightFabric,highSun*(1.-farFill));
        outgoingLight+=localFill(clothWorld,clothNormal,clothView,diffuseColor.rgb,wardrobePhase)*.46;
        outgoingLight+=garmentBounce(clothWorld,clothNormal,clothView,diffuseColor.rgb,wardrobePhase,bind,coat)*(.91+.147*highSun*brightFabric);
        outgoingLight+=closeRim*vec3(.024,.016,.012);
        outgoingLight+=vec3(.74,.87,1.)*farFill*(.026+.24*clothEdge*clothEdge);
        #include <opaque_fragment>`);
    };
    finish(body,maps,true,first);
    if(!first)equipment(body,models,i%2===1,0xf3ad24,i);
    return body
  }
  return {sources,outfit}
}
