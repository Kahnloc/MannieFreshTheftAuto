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
  // xy is paint and glass coverage. zw is the rear and front lamp mask.
  struct TrafficFinish {vec3 colour; vec4 layer;};
  TrafficFinish streetFinish(vec3 p,vec3 src,vec3 tint){
    float x=abs(p.x),y=p.y,z=p.z;
    float peak=max(src.r,max(src.g,src.b));
    float neutral=min(src.r,min(src.g,src.b));
    float height=y/bodyDims.y;
    vec3 q=vec3(x,y,z)/bodyDims;
    float shade=1.,mask=0.,rear=0.,front=0.;
    float isRed=smoothstep(.008,.05,src.r-max(src.g,src.b)*1.4);
    float white=smoothstep(.11,.42,neutral);
    vec3 colour=src;
    vec4 layer=vec4(0.);
    if(fleetSlot==0||fleetSlot==6){
      bool coupe=fleetSlot==0;
      float tail=coupe?.94:1.01;
      float band=abs(y-tail-.112*(x-.56));
      float zone=float(z<-bodyDims.z*.418 && x>.366 && x<.83)*(1.-smoothstep(.066,.108,band));
      rear=zone*(1.-smoothstep(.18,.52,src.r))*smoothstep(.002,.036,src.r+.16*src.g);
      mask=isRed*(1.-rear);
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
      glass*=1.-max(rear,front);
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
      colour=mix(colour,src*vec3(.38,.55,.68)+vec3(.009,.018,.03),glass*.8);
      layer=vec4(mask,glass,rear,front);
    }
    return TrafficFinish(colour,layer);
  }
`;
