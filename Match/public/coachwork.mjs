import * as T from './lib/three.js';
import {fleet} from './city.mjs';

// One shared sheet for the city fleet. Project onto panel space so door
// splits and panel damage travel with the artwork on both detail levels.
let badges;
function sheet(){
  if(badges)return badges;
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=2048;
  const a=canvas.getContext('2d'),ink='#122133',ivory='#f1ecdf',orange='#fc5523';
  const box=(x,y,w,h,c)=>{a.fillStyle=c;a.fillRect(x,y,w,h)};
  function letters(str,x,y,font,c){
    a.fillStyle=c;a.font=font;a.fillText(str,x,y)
  }
  function stroke(x,w,c){
    a.beginPath();a.moveTo(x,0);a.lineTo(x+w,0);
    a.lineTo(x+w-114,256);a.lineTo(x-114,256);a.closePath();a.fillStyle=c;a.fill()
  }
  function next(){a.translate(0,256)}
  box(0,124,760,45,ink);box(0,91,740,10,ivory);
  letters('GT',797,184,'italic 900 148px Arial',ivory);
  next();
  box(0,30,1024,10,ivory);
  for(let i=0;i<4;i++)stroke(89+54*i,37,['#a74726','#ef6c21','#ffb840',ivory][i]);
  letters('M E S A',378,184,'900 144px Arial',ivory);
  next();
  box(0,8,1024,240,ink);box(9,16,1006,224,'#ffba17');box(19,26,986,204,ink);
  letters('PORT SOL',49,171,'900 134px Arial','#ffcd39');
  letters('CAB',804,115,'900 82px Arial',ivory);
  letters('042',805,191,'bold 80px monospace',ivory);
  next();
  stroke(234,57,'#cbff48');stroke(329,57,'#cbff48');
  letters('VECTOR',317,177,'900 italic 131px Arial',ivory);
  next();
  box(0,65,475,26,ivory);box(0,108,441,52,orange);
  letters('4×4',481,198,'italic 900 204px Arial',ivory);
  next();
  stroke(153,165,orange);stroke(338,65,'#ffb516');
  letters('PortPost',356,156,'italic 900 145px Arial',ink);
  letters('C O A S T A L    E X P R E S S',383,217,'bold 34px Arial',ink);
  next();
  box(0,109,717,39,ink);box(0,162,710,16,ivory);
  box(713,0,300,256,ivory);box(724,11,278,234,ink);
  letters('07',735,208,'italic 900 196px Arial',ivory);
  next();
  letters('VELO',42,201,'italic 900 220px Arial',ivory);
  letters('900',701,184,'italic 900 143px Arial','#ffc627');
  badges=new T.CanvasTexture(canvas);badges.colorSpace=T.SRGBColorSpace;
  badges.anisotropy=4;return badges
}

export function cityTrim(t){
  const badge=[[.054,.379,1.585],[-1.565,1.125,.708],[.295,.66,.762],[.282,.514,.59],
    [-1.786,1.274,.919],[-.824,1.561,2.42],[-.147,.579,1.57]][t]||[0,0,1];
  return {badge:{value:new T.Vector3(...badge)},fleetSlot:{value:t},livery:{value:sheet()},bodyDims:{value:new T.Vector3(fleet[t][5],fleet[t][7],fleet[t][6])}}
}

// Identify the lacquer using the source hue and the position on the car.
// Preserve seam shading in the original image. Glass, trim and lamps keep
// their own finishes, even when the traffic palette changes from car to car.
// Shared with UnrealMaterials.py. xy is paint and glass coverage. zw is
// the rear and front lamp mask. Work in the undeformed vehicle frame.
export const trafficZones=`
    float x=abs(p.x),y=p.y,z=p.z;
    float peak=max(src.r,max(src.g,src.b));
    float neutral=min(src.r,min(src.g,src.b));
    float height=y/bodyDims.y;
    vec3 q=vec3(x,y,z)/bodyDims;
    float shade=1.,mask=0.,rear=0.,front=0.;
    float isRed=smoothstep(.008,.05,src.r-max(src.g,src.b)*1.4);
    float white=smoothstep(.11,.42,neutral);
    vec3 colour=src;
    vec4 layer=vec4(0.,0.,0.,0.);
    if(fleetSlot==0||fleetSlot==6){
      bool coupe=fleetSlot==0;
      float tail=coupe?.94:1.01;
      float band=abs(y-tail-.112*(x-.56));
      float zone=float(z<-bodyDims.z*.418 && x>.366 && x<.83)*(1.-smoothstep(.066,.108,band));
      if(coupe){
        // The two guides follow the lip of the stamped lamp recess,
        // including where it wraps towards the sides of the Strada.
        float across=x-.53;
        float up=y-(.939+.055*across+.32*across*across);
        float lensSide=abs(across-.018);
        float bend=max(0.,lensSide-.142);
        float rail=length(vec2(bend,up));
        float width=.007+min(.027,.53*fwidth(rail));
        float guides=1.-smoothstep(.004,.004+width,abs(rail-.043));
        float surround=1.-smoothstep(.057,.071,rail);
        float housing=1.-smoothstep(-1.922,-1.862,z);
        rear=housing*surround*(.081+2.98*guides);
        mask=isRed*(1.-housing*surround);
      }else{
        rear=zone*(1.-smoothstep(.18,.52,src.r))*smoothstep(.002,.036,src.r+.16*src.g);
        mask=isRed*(1.-rear);
      }
      shade=src.r/(coupe?.68:.82);
      front=white*float(x>.42&&x<.88&&abs(y-(coupe?.71:.79))<.153);
    }else if(fleetSlot==1){
      mask=smoothstep(.002,.015,src.g-src.r)*smoothstep(.001,.013,src.b-src.r);
      shade=src.b/.113;
      rear=isRed;
      front=white*float(x>.48&&abs(y-1.025)<.14);
    }else if(fleetSlot==2){
      mask=smoothstep(.05,.24,src.g-src.b)*smoothstep(.06,.28,src.r-src.b);
      shade=src.r/.96;
      rear=isRed*(1.-mask);
      front=white*float(x>.46&&abs(y-.776)<.125);
    }else if(fleetSlot==3||fleetSlot==4){
      bool exotic=fleetSlot==3;
      mask=exotic?smoothstep(.036,.21,src.g-src.r)*smoothstep(.04,.29,src.b-src.r):
        smoothstep(.025,.14,src.b-max(src.r,src.g));
      shade=src.b/(exotic?.94:.47);
      rear=isRed;
      front=white*float(x>(exotic?.51:.628)&&abs(y-(exotic?.586:1.218))<(exotic?.141:.165));
    }else if(fleetSlot==5){
      mask=smoothstep(.13,.47,neutral);
      shade=src.r/.82;
      rear=isRed;
      front=white*float(x>.51&&x<.886&&abs(y-(.85+.44*(x-.53)))<.081);
      mask*=1.-front*float(q.z>.38);
    }else{
      // Machined forks, cases and pipes share an atlas with the fairings.
      float metal=smoothstep(.28,.78,neutral);
      bool velo=fleetSlot==7;
      rear=isRed;
      front=white*float(velo?(abs(y-.82)<.052&&z>.751&&x>.064):(abs(y-.85)<.084&&z>.563&&x<.071));
      colour=mix(src,src*vec3(.58,.63,.68),metal);
      float enamel=velo?smoothstep(.03,.21,src.b-src.r):float(y>.61&&x<.19);
      layer=vec4(enamel,0.,rear*float(z<-.8),front);
    }
    if(fleetSlot<7){
      rear*=float(q.z<-.38)*clamp(.54+src.r*.63,.4,1.);
      front*=float(q.z>.38)*clamp(.25+.8*neutral,.32,1.);
      float glass=float(height>(fleetSlot==5?.52:.56)&&height<.936)*(1.-smoothstep(.115,.235,peak))*(1.-mask);
      if(fleetSlot==4&&z<-.62)glass=0.;
      if(fleetSlot==5&&z<.56&&z>-2.32)glass=0.;
      glass*=1.-min(1.,max(rear,front));
      layer=vec4(mask,glass,rear,front);
    }
`;

export const trafficShader=`
  uniform int fleetSlot;
  uniform vec3 badge;
  uniform sampler2D livery;
  uniform vec3 bodyDims;
  vec3 panelMark(vec3 rgb,vec3 p,vec2 center,float width){
    vec2 q=vec2(-sign(p.x)*(p.z-center.x),4.*(p.y-center.y))/width+.5;
    if(abs(p.x)<bodyDims.x*.32||any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.))))return rgb;
    vec4 art=texture2D(livery,vec2(q.x,(7.-float(fleetSlot)+clamp(q.y,.012,.988))*.125));
    return mix(rgb,art.rgb,art.a);
  }
  struct TrafficFinish {vec3 colour; vec4 layer;};
  TrafficFinish streetFinish(vec3 p,vec3 src,vec3 tint){
    ${trafficZones}
    if(fleetSlot<7){
      vec3 paintColour=tint*clamp(.18+.83*shade,.18,1.32);
      if(fleetSlot==5){
        float band=y+.38*z;
        if(band<.405&&x>.64)paintColour=vec3(.007,.103,.145);
        if(abs(band-.475)<.026&&x>.64)paintColour=vec3(.97,.125,.019);
      }else if(fleetSlot==6){
        if(y>.78&&z>.56&&abs(p.x-.302)<.104)paintColour=vec3(.014,.019,.024);
        if(y>.78&&z>.56&&abs(p.x-.46)<.021)paintColour=vec3(.89,.852,.72);
      }
      paintColour=panelMark(paintColour,p,badge.xy,badge.z);
      colour=mix(colour,paintColour,mask);
      colour=mix(colour,src*vec3(.38,.55,.68)+vec3(.009,.018,.03),layer.y*.8);
    }
    return TrafficFinish(colour,layer);
  }
`;

// Project the upper storefronts onto the reflecting panel. The ray's
// intersection in metres determines the floor and room, so windows roll
// across the hood and roof as the car turns. Fade unresolved panes.
// Mild convexity on stamped doors between the wheel arches. The slope
// changes sign at the body crease and eases back towards the door jambs.
// Local metres keep the break in the reflection attached to the panel.
export const panelCurve=`
    float crown=1.-smoothstep(.81,1.53,abs(panelM.z));
    float door=crown*smoothstep(.42,.73,abs(panelM.x))*
               smoothstep(.13,.33,panelM.y)*(1.-smoothstep(.83,1.13,panelM.y));
    float fold=panelM.y-.515-.026*panelM.z+.016*panelM.z*panelM.z;
    float camber=.31*fold-.113*exp(-abs(fold)*11.8)+.096*exp(-abs(fold-.209)*17.);
    float seam=fract((panelM.z+.146)*.927+.014*panelM.y)-.5;
    float press=.027*seam+.004*cos(panelM.z*17.6+panelM.y*.69);
    float sideLift=.0041*sin(37.*panelM.y+3.72*panelM.z)+.012*sin(7.1*panelM.z-.7);
    bounceRay=normalize(bounceRay+vec3(press,camber+sideLift,-press)*door);
`;
export const reflectedRooms=`
    float storey=(elevation-5.98)*.264;
    float level=floor(storey);
    float pixelSpan=max(fwidth(storey),fwidth(bay));
    float soften=min(.32,.082+polish*.46+.41*pixelSpan);
    float clearPane=1.-smoothstep(.35-soften,.46+soften,abs(fract(storey)-.5));
    float suite=floor(bay*.51+level*.341);
    float room=fract(suite*.618+level*.361+floor(suite*.37)*.176);
    float occupied=smoothstep(.24,.54,room);
    float upper=smoothstep(5.87,6.47,elevation)*(1.-smoothstep(31.,54.,elevation));
    float resolve=1.-smoothstep(.17,.91,pixelSpan);
    float lamp=1.-smoothstep(.012,.077+soften,abs(fract(storey)-.74));
    vec3 warmth=mix(vec3(.36,.56,1.),vec3(1.,.57,.27),smoothstep(.29,.51,room));
    vec3 rooms=upper*mix(vec3(.047,.039,.058),warmth*occupied*pane*(.15*clearPane+.46*lamp),resolve);
    float fascia=min(abs(elevation-9.86),abs(elevation-15.4));
    rooms+=strip*exp(-fascia/(.095+polish*1.14))*(.51+.36*resolve);
    // Recessed shops, canopy supports and intersecting streets break up
    // the reflection. Angular filtering removes unresolved shop divisions.
    float portal=fract(floor(.32*bay)*.76234+.259);
    float transom=abs(fract(bay*.333)-.5);
    float underpass=1.-smoothstep(.39-.3*soften,.46+.1*soften,transom);
    float opening=mix(.64,(.41+.53*underpass)*(.53+.55*portal),resolve);
    strip*=opening;
    float paneTint=mix(.39,.76,resolve*underpass);
    float bandWidth=min(1.1,fwidth(elevation)*.42);
    float ribbon=.73*exp(-edge/(.104+polish*1.47+bandWidth))/(1.+bandWidth*1.6)
               +.19*exp(-edge*.44);

    // At the beach the arcade ends in two rounded bays. Intersect a
    // reflected ray with the leading edge, then follow the curved ends
    // back toward the building. The luminous bands are the two actual
    // tubes in esplanade.mjs, with an open gap between the two clubs.
    float clubX=max(.08,-bounceRay.x);
    float runM=max(0.,bodyP.x-106.048)/clubX;
    float streetZ=bodyP.z+runM*bounceRay.z;
    float overhang=max(0.,abs(abs(streetZ+62.5)-14.65)-8.4);
    float curveDepth=6.048-sqrt(max(0.,36.578304-overhang*overhang));
    runM+=curveDepth/clubX;
    float fasciaZ=bodyP.z+runM*bounceRay.z;
    float edgeDistance=abs(abs(fasciaZ+62.5)-14.65);
    float clubRange=smoothstep(105.9,107.2,bodyP.x)*(1.-smoothstep(29.,42.,runM));
    float shopWeight=clubRange*smoothstep(.09,.27,-bounceRay.x)*
                     (1.-smoothstep(13.52,14.45,edgeDistance))*wetFilm;
    vec3 tubeColor=mix(vec3(.008,.78,1.),vec3(1.,.009,.334),step(-62.5,fasciaZ));
    float tubeHeight=bodyP.y+bounceRay.y*runM;
    float tubeSpread=min(1.2,.074+.85*polish+.39*fwidth(tubeHeight));
    float tubes=(exp(-abs(tubeHeight-5.025)/tubeSpread)+.7*exp(-abs(tubeHeight-5.339)/tubeSpread))
               *(.17/tubeSpread);
    strip=mix(strip,tubeColor,shopWeight);
    ribbon=mix(ribbon,1.56*tubes+.22*exp(-abs(tubeHeight-5.16)*.81),shopWeight);

    // Below the horizon the reflected ray meets wet pavement before
    // it reaches an opposite shop. Gather the broad local canopy light
    // there, then break the streaks with shallow waves in the road film.
    float groundRange=min(28.,max(.08,bodyP.y)/max(.018,-bounceRay.y));
    vec2 poolAt=bodyP.xz+bounceRay.xz*groundRange;
    vec2 waves=poolAt*vec2(6.7,8.4);
    float blurRoad=1.-smoothstep(.32,3.4,max(fwidth(waves.x),fwidth(waves.y)));
    float crests=sin(waves.x+sin(waves.y*1.43))*.73+.27*cos(waves.y*2.08-waves.x*1.47);
    vec2 streetM=fract(bodyP.xz/125.+.5)*125.-62.5;
    float inLane=1.-smoothstep(13.,28.,min(abs(streetM.x),abs(streetM.y)));
    float sweep=sin(poolAt.x*.86+poolAt.y*.48+.36*crests*blurRoad);
    float rose=.5+.5*sin(.19*poolAt.x-.09*poolAt.y+.33*crests*blurRoad);
    float spill=wetFilm*inLane*(1.-smoothstep(-.28,.12,bounceRay.y));
    float band=smoothstep(.37,.98,sweep)*(.82+.18*crests*blurRoad);
    vec3 scattered=mix(vec3(.008,.18,.36),vec3(.85,.021,.122),smoothstep(.06,.66,rose));
    vec3 wetRoad=spill*(vec3(.147,.064,.084)+scattered*(.24+.68*band));
    // Broken second bounce off the water film in the traffic lane.
    // Trace from the panel to the road and back up to the cornice on
    // the opposite block. Broaden the source with the projected footprint.
    float distFront=clamp((16.8-sign(bounceRay.x)*streetM.x)/max(.19,abs(bounceRay.x)),3.,43.);
    float reachY=distFront*abs(bounceRay.y)-bodyP.y;
    float bend=sin(3.2*poolAt.x+1.31*poolAt.y+.73*crests*blurRoad);
    float crownY=reachY+.28*bend+.62*crests*blurRoad;
    float widthY=.146+.38*polish+min(1.8,.39*fwidth(crownY));
    float stripeY=min(abs(crownY-4.42),abs(crownY-5.53));
    float tubeY=exp(-stripeY/widthY)*.31/widthY;
    float breakup=.36+.64*smoothstep(-.71,.43,cos(poolAt.y*2.91+poolAt.x*.93)+.6*crests*blurRoad);
    vec3 opposite=mix(vec3(.006,.48,.86),vec3(1.,.009,.273),smoothstep(-.62,.23,bounceRay.x));
    float panelWet=wetFilm*inLane*door;
    wetRoad+=opposite*(spill*tubeY*breakup*3.8+panelWet*(.14+.43*breakup)*exp(-abs(fold)*5.8));
    wetRoad+=panelWet*vec3(1.,.276,.128)*(.03+.24*band)*exp(-abs(fold+.145)*37.);

    // The two rolled edges of the door catch long, interrupted strips
    // of the opposite storefront. Integrate each strip over the pixel.
    float dent=.014*sin(panelM.z*7.4+3.*bounceRay.z)+.004*cos(panelM.z*19.);
    float viewShift=.068*bounceRay.y-.034*bounceRay.z;
    float curl=fold+dent-viewShift;
    float spreadY=.009+.021*polish+min(.115,.52*fwidth(curl));
    float rib=.016/spreadY*exp(-abs(curl+.081)/spreadY);
    float kick=.012/spreadY*exp(-abs(curl-.037+.022*seam)/spreadY);
    float posts=.27+.73*smoothstep(.08,.49,abs(fract(bodyP.z*.72+.24*bounceRay.z+bodyP.x*.22)-.5));
    float rolloff=1.-smoothstep(.006,.067,fwidth(panelM.y));
    // Glazing posts interrupt the returned image of the nearest tubes.
    // Keep the bright core on the raised lip and leave the groove dark.
    float gapLine=1.-smoothstep(.002,.014+fwidth(curl),abs(curl+.048));
    wetRoad*=1.-panelWet*gapLine*.59;
    wetRoad+=panelWet*posts*rolloff*(opposite*4.7*rib+vec3(.56,.38,.64)*kick*2.72);

    // A projected water bead should lose energy in proportion to its
    // subpixel area, even as its filtered footprint gets wider. Reflect
    // the local illumination instead of adding white points in shadow.
    // A body-space sphere cuts a circle in any tangent plane. A single
    // planar projection used to stretch into lines on the rear quarter.
    // Bound each radius and jitter so the drops cannot meet across cells.
    vec3 drops=panelM*46.;
    vec3 footprint=fwidth(drops);
    float aa=max(footprint.x,max(footprint.y,footprint.z));
    float closeFilm=wetFilm*(1.-smoothstep(.38,1.13,aa));
    vec3 grid=floor(drops);
    vec3 speck=fract(grid*vec3(.1031,.103,.0973));
    speck+=dot(speck,speck.yzx+33.33);
    speck=fract((speck.xxy+speck.yzz)*speck.zyx);
    vec3 bead=fract(drops)-.5-(speck-.5)*.54;
    float radius=.081+.142*fract(dot(speck,vec3(8.83,4.57,2.91)));
    float dBead=length(bead);
    float filtered=radius+.009+.39*aa;
    float coverage=min(1.,2.15*radius*radius/(filtered*filtered));
    float film=closeFilm*coverage*
               (1.-smoothstep(max(.0,radius-.37*aa),filtered,dBead));
    float sparkle=smoothstep(-.048,.085,bead.x*.73-bead.y+.49*bead.z);
    // Small facets of a drop see a wider arc of the sky than the
    // underlying paint. Keep the strongest catchlights on the lip.
    vec3 glints=film*(.14+1.39*sparkle)*(vec3(.034,.041,.055)+
                 strip*(.094+1.63*ribbon)+.65*rooms+wetRoad*.94);
    float forecourt=wetFilm*(1.-smoothstep(9.,21.,abs(bodyP.x-108.)))*
                    (1.-smoothstep(11.8,18.2,abs(abs(bodyP.z+62.5)-14.65)));
    vec3 canopyLight=mix(vec3(.014,.56,.93),vec3(1.,.018,.39),smoothstep(-68.,-57.,bodyP.z));
    glints+=forecourt*film*sparkle*(canopyLight*.57+vec3(.18,.12,.19));
    wetRoad*=1.-.52*forecourt;
    wetRoad+=forecourt*canopyLight*(.033+.12*smoothstep(.27,.85,bounceRay.y));
    wetRoad+=glints*(.9+6.82*door)*(1.-.53*forecourt);
    rooms+=glints*2.44;
    strip*=1.-.32*film;
    // A second reflection in the laminated glass. Only droplets large
    // enough to resolve can catch an individual lamp. Keep the soft
    // blue-pink reflection of the wet sky behind the seat silhouettes.
    float sideLight=1.-smoothstep(.02,.55,abs(bounceRay.y-.105));
    vec3 skyGlass=mix(vec3(.058,.048,.125),vec3(.097,.073,.128),sideLight);
    vec3 rainGlass=wetFilm*inLane*(skyGlass+rooms*.31+
        glints*4.8+film*sparkle*(vec3(.34,.24,.43)+strip*1.38));
`;
