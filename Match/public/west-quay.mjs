import {promontories,seaEdge} from './quay-plan.mjs';
import {STONE,ALLOY,CURTAIN,VENT,LIGHT,GLAZING,GARDEN,OFFICE} from './facades.mjs';

const chalk=0xe1ded0,steel=0x839097,teal=0x345562,slate=0x25333b,
  sand=0xc9b19b,gold=0xffbc76,ice=0xbfefff,green=0x658458;
export const peninsulaLot=()=>({westQuay:true,x:-581,z:1086,w:500,d:220,h:154,plans:[]});

// Metres. Columns are centre, plan, storeys above the lobby, orientation
// and facade family. Break the main city grid along the water's curve.
export const residences=[
  [-776,1055,31,23,16,-.41,0],[-729,1034,21,26,27,.15,2],
  [-715,1094,41,19,7,.32,1],[-670,1057,32,29,31,.12,0],
  [-644,1103,30,21,13,-.27,2],[-607,1032,24,31,22,.37,1],
  [-583,1089,30,22,9,-.36,0],[-541,1048,24,23,38,-.16,2],
  [-506,1087,23,30,25,-.24,1],[-467,1043,34,23,14,.16,0],
  [-452,1105,39,25,5,.17,1],[-412,1035,21,24,29,.25,1],
  [-390,1080,22,20,16,-.54,2]
];

export function westQuay(lot,put,distant=false){
  const at=(x,y,z,...args)=>put(x-lot.x,y,z-lot.z,...args);
  for(const [i,[x,z,w,d]] of promontories.entries()){
    const ellipse=(y,h,inset,c,finish)=>at(x,y,z,2*(w-inset),h,2*(d-inset),c,finish,0,0,true);
    // Stagger heights slightly where two retaining walls overlap.
    ellipse(-.67,3.4+i*.02,0,steel,STONE);
    ellipse(1.09+i*.01,.24,.08,chalk,STONE);
    ellipse(1.35+i*.04,.52,6,green,GARDEN);
  }
  for(let j=0;j<residences.length;j++){
    const [x,z,w,d,levels,yaw,kind]=residences[j];
    const edge=j%4===2?sand:chalk,round=kind===2;
    const wing=(u,y,v,width,height,depth,color,style=STONE,oval=false)=>
      at(x+u*Math.cos(yaw)+v*Math.sin(yaw),y,z+v*Math.cos(yaw)-u*Math.sin(yaw),
        width,height,depth,color,style,yaw,0,oval);
    wing(0,4.1,0,w+7,5.8,d+6,teal,GLAZING);
    wing(0,7,0,w+8,.57,d+7,edge);
    wing(0,7.56,d*.5+2.56,w+6,.69,1.5,green,GARDEN);
    const rise=3.4*levels;
    const story=(y,a,h,b,tint,style)=>wing(0,y,0,a,h,b,tint,style,round);
    story(7+rise/2,w,rise,d,j%2?teal:0x43606b,round?CURTAIN:OFFICE);
    // Exposed lift cores, open balconies, recessed penthouses and sun fins.
    if(kind===1){
      wing(w*.33,8+rise*.5,0,w*.21,rise+2,d+1.19,edge);
      for(const u of [-.48,-.26,.21,.46])for(const side of [-1,1])
        wing(u*w,7+rise*.5,side*d*.5,1.01,rise,1.38,edge);
    }else if(!round){
      for(const side of [-1,1])wing(side*w*.46,7+rise*.5,0,w*.1,rise,d+2.6,edge);
    }
    for(let n=1;n<levels;n+=kind===1?4:1){
      const y=7+n*3.4;
      story(y,w+2.7,kind===1?.69:.38,d+3.84,edge,STONE);
      if(distant||kind===1)continue;
      if(round)story(y+.55,w+2.48,.75,d+3.57,steel,GLAZING);
      else wing(0,y+.62,d*.5+1.81,w+1.74,.87,.16,steel,GLAZING);
    }
    const roof=7+rise;
    story(roof,w+2,.76,d+2,edge,STONE);
    story(roof+.64,w+1,.51,d+1,j%2?gold:ice,LIGHT);
    story(roof+2.6,w*.74,4.45,d*.71,teal,GLAZING);
    story(roof+4.94,w*.79,.46,d*.78,edge,ALLOY);
    wing(-2,roof+6,0,w*.32,2.5,d*.42,slate,VENT);
    if(levels>25){
      wing(-2,roof+10,0,.33,6,.33,steel,ALLOY);
      wing(-2,roof+13,0,.77,.74,.77,0xff3984,LIGHT);
    }
  }
  if(distant)return;
  for(let j=0;j<112;j++){
    const x=-804+j*4,z=seaEdge(x);
    at(x,-.04,z,5+j%4,.98+j%3*.32,3+j%5,steel,STONE,j*.93,.18,false,.17*Math.sin(j));
    if(j%3===0){
      at(x,3.67,z-5,.18,5,.18,slate,ALLOY);
      at(x,6.2,z-5,.87,.56,.87,gold,LIGHT);
    }
  }
  for(const [x,len] of [[-680,19],[-588,28],[-462,18],[-428,23]]){
    const z=seaEdge(x)-4;
    at(x,.84,z+.5*len,3.8,.74,len,sand,STONE);
    at(x,.84,z+len,17.2,.71,4,sand,STONE);
    for(const side of [-1,1])for(let i=1;i<5;i++){
      const u=x+side*(i===4?7.8:1.48),v=z+len*i*.25;
      at(u,-.4,v,.58,4.7,.58,slate,ALLOY);
      if(i===4)at(u,2.16,v,.64,.46,.64,gold,LIGHT);
    }
  }
}
