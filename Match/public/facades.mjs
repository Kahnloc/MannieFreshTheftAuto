import * as T from './lib/three.js';
import {rng} from './city.mjs';
import {tideline} from './venues.mjs';

export const STONE=0,ALLOY=1,CURTAIN=2,VENT=3,LIGHT=4,GLAZING=5,CANVAS=6,PLASTER=7,
  GARDEN=8,HOTEL=9,CLUB=10,ART=11,FAN=12,SHUTTER=13,OFFICE=14,RAIL=15,POOL=16;
const steel=0x8c989b,graphite=0x212c34,sand=0xe9dfc7,bronze=0xb48c59;

// Three original landmark panels and a row of hanging foliage. Keeping the
// atlas in the existing trim material avoids separate transparent meshes.
export function facadeAtlas(){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d'),rand=rng(231),tau=Math.PI*2;
  function box(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function circle(x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,tau);c.fill()}
  function label(value,y,font,color,x=512){
    c.font=font;c.fillStyle=color;c.textAlign='center';c.fillText(value,x,y,931);
  }
  box(0,0,1024,256,'#113132');
  for(let i=0;i<1024;i+=8)box(i,0,3,256,'#173b3c');
  const gold='#edc58b';
  for(let i=0;i<33;i++){
    c.save();c.translate(512,82);c.rotate(-i*Math.PI/32);
    box(31,0,25+i%2*12,2,gold);c.restore();
  }
  circle(512,82,24,gold);
  box(370,84,284,25,'#113132');
  for(const s of [-1,1])for(let k=0;k<3;k++)box(512+(k*21+304)*s-123,65+k*8,246,2,gold);
  label('T I D E L I N E',183,'96px Georgia, serif','#ffefd0');
  label('P O R T    S O L      •      H O T E L',228,'bold 24px Arial',gold);

  const night=c.createLinearGradient(0,256,0,512);
  night.addColorStop(0,'#111328');night.addColorStop(1,'#50243b');
  box(0,256,1024,256,night);
  c.save();c.shadowColor='#ff306a';c.shadowBlur=14;
  for(let i=0;i<5;i++){
    const w=135+i*14;
    for(const x of [20,1004-w])box(x,340+i*22,w,4,i%2?'#fd7857':'#f4437e');
  }
  c.strokeStyle='#ff4e7a';c.lineWidth=13;c.font='italic 900 142px Arial';c.textAlign='center';
  c.strokeText('RÍO',416,455);c.strokeStyle='#fff2ce';c.lineWidth=3;c.strokeText('RÍO',416,455);
  c.shadowColor='#17d5df';label('C   L   U   B',484,'bold 34px Arial','#69fffa');
  c.restore();

  box(0,512,1024,256,'#f4edda');
  circle(185,638,111,'#f57645');
  for(let i=0;i<6;i++)box(65,635+i*19,245,5+i*2,'#f4edda');
  for(let i=0;i<6;i++)box(355+i*11,544,5,191,'#1d494e');
  label('HELIOS',659,'bold 126px Arial','#122932',706);
  label('G A L L E R Y    /    P O R T   S O L',712,'bold 24px Arial','#ab533a',697);

  // Overlapping strands with different lengths on each pass. Draw the shaded
  // undergrowth first and let the newest leaves catch the afternoon light.
  c.beginPath();c.rect(0,768,1024,256);c.clip();
  for(let layer=0;layer<3;layer++){
    for(let i=0;i<74;i++){
      const u=rand()*1024,depth=(.35+rand()*.65)*(1-layer*.22);
      for(let k=0;k<15;k++){
        const x=u+Math.sin(k*.41+i)*12,y=781+211*depth*k/15;
        const green=21+layer*6+rand()*10-k*.4;
        c.fillStyle='hsl('+(72+rand()*32)+',42%,'+green+'%)';
        c.beginPath();c.ellipse(x,y,6+rand()*4,14+rand()*8,(k%2?1:-1)*(.46+rand()*.58),0,tau);c.fill();
      }
    }
  }
  const atlas=new T.CanvasTexture(canvas);atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=4;
  return atlas;
}

// Coordinates are relative to the outward face, in metres. All pieces feed
// the static city instance stream. No decorative geometry occupies a doorway.
function planter(part,u,y,width,out){
  part(u,y,out*.5-.06,width,.39,out+.18,sand,PLASTER);
  part(u,y-.185,out-.03,width+.04,.086,.172,graphite,ALLOY);
  part(u,y+.22,out-.104,width-.18,.16,.32,0x26392a,ALLOY);
  part(u,y-.12,out+.085,width-.19,.95,.105,0xebb989,GARDEN,.086);
  part(u,y+.51,out-.19,width-.38,.58,.22,0xbbebbb,GARDEN,Math.PI-.134);
}

function marquee(part,y,width,out,style,edge){
  const h=width*.25;
  part(0,y,out*.5-.085,width+.43,h+.4,out+.17,graphite,ALLOY);
  part(0,y,out+.015,width,h,.038,0xffffff,style);
  for(const s of [-1,1]){
    part(0,y+s*(h/2+.07),out,width+.37,.102,.178,edge,ALLOY);
    part(s*(width/2+.073),y,out,.108,h+.084,.18,edge,ALLOY);
  }
}

// Landmarks keep their silhouette at medium range, even on the fast profile.
// A continuous canopy wraps around the TideLine entrance. Its outside
// radius stays tangent to both street fronts. The inner sections overlap
// the fascia and the entire projection clears the playable ground floor.
function hotelCanopy(b,part,span,axis){
  const corner=b.frontX*b.frontZ*(axis?-1:1),inset=2.83,arc=13;
  const width=span-inset;
  function fascia(y,outer,depth,height,color,finish){
    const center=outer-depth*.5;
    if(axis){
      // Stop at the bronze uprights rather than sealing the east atrium
      // behind a continuous neon band. The corner radius is unchanged.
      for(const s of [-1,1]){
        const end=span/2-(s===corner?inset:0);
        part(s*(end+4.27)/2,y,center,end-4.27+.04,height,depth,color,finish);
      }
      return;
    }
    part(-corner*inset*.5,y,center,width+.04,height,depth,color,finish);
    const angle=Math.PI/(arc*2);
    const sectionWidth=2*(inset+outer)*Math.tan(angle*.5)+.009;
    for(let j=0;j<arc;j++){
      const a=(j+.5)*angle;
      const u=span*.5-inset+(inset+center)*Math.sin(a);
      const reach=(inset+center)*Math.cos(a)-inset;
      part(corner*u,y,reach,sectionWidth,height,depth,color,finish,0,0,corner*a);
    }
  }
  fascia(5.09,3.64,3.86,.77,0xc8b2a6,PLASTER);
  fascia(5.1,3.77,.18,.497,0x46273c,ALLOY);
  for(const y of [4.925,5.265])fascia(y,3.827,.099,.071,0xff3089,LIGHT);
  fascia(5.56,3.22,3.38,.246,sand,PLASTER);
  fascia(5.62,3.275,.087,.064,0xffb679,LIGHT);
  for(let j=-3;j<=3;j++){
    const u=-corner*inset*.5+j*width/7;
    if(axis&&Math.abs(u)<4.57)continue;
    part(u,4.694,2.29,.723,.044,.168,0xffd5a1,LIGHT);
  }
}

function hotelEntrance(part){
  const smoked=0x483e39,champagne=0xc89e69;
  // A double-height bronze reveal. Its ends line up with existing solid
  // jambs. At street height the jamb finishes belong to the lobby mesh.
  for(const s of [-1,1]){
    part(4.067*s,7.301,1.97,.791,5.353,4.11,smoked,ALLOY);
    part(3.663*s,7.314,2.143,.084,5.378,3.598,champagne,ALLOY);
    for(let i=0;i<5;i++)
      part(s*(3.746+i*.157),7.301,4.057,.075,5.353,.138,i%2?bronze:champagne,ALLOY);
    part(s*3.616,7.146,3.901,.034,4.97,.051,0xffd598,LIGHT);
    for(const u of [5.39,7.469]){
      part(s*u,7.742,1.299,2.067,4.607,2.64,0x374247,OFFICE);
      part(s*u,7.743,2.657,.073,4.593,.12,smoked,ALLOY);
    }
  }
  part(0,9.936,2.137,9.067,.684,4.24,smoked,ALLOY);
  part(0,10.209,4.284,9.108,.11,.16,champagne,ALLOY);
  part(0,9.695,4.267,9.063,.095,.12,bronze,ALLOY);
  for(let j=0;j<14;j++){
    part(0,9.553,.441+.27*j,7.305,.091,.136,j%3===1?champagne:bronze,ALLOY);
  }
  // Recess both diffusers into the undersides of their support slats.
  for(const j of [4,11])part(0,9.489,.441+.27*j,7.22,.056,.025,0xffc17b,LIGHT);
}

function landmark(b,part,span,axis){
  const {h,venue}=b;
  // A bevel bridges the two street elevations where the continuous marquee
  // turns the corner. Emit it from just one side to avoid coplanar faces.
  const side=b.frontX*b.frontZ;
  function bend(y,out,height,depth,tint,finish){
    if(!axis)part(side*(span+out)*.5,y,out*.5,out*Math.SQRT2+.027,height,depth,tint,finish,0,0,side*Math.PI/4);
  }
  if(venue==='hotel'){
    hotelCanopy(b,part,span,axis);
    if(axis){
      hotelEntrance(part);
      marquee(part,h-1.646,10.18,3.199,HOTEL,bronze);
    }else marquee(part,8.32,13.4,1.39,HOTEL,bronze);
    for(const side of [-1,1]){
      const u=side*(span*.357);
      part(u,13.27,.396,1.76,16.75,1.12,0x145458,VENT);
      for(const a of [-1,1])part(u+.732*a,13.34,1.15,.175,17.02,.91,bronze,ALLOY);
      for(let j=0;j<3;j++){
        const y=11.31+6.8*j;
        // Leave the central .572 of the elevation clear for the suites.
        part(u,y,.812,span*.114,.28,2.01,sand,PLASTER);
        planter(part,u,y+.307,span*.112,1.91);
      }
    }
    for(let y=24.9;y<h-2;y+=13.6){
      if(y<tideline.base+(axis?tideline.east:tideline.south)*tideline.step)continue;
      part(0,y,.43,span*.715,.52,1.31,graphite,VENT);
      part(0,y+.34,.5,span*.733,.166,1.52,bronze,ALLOY);
      planter(part,0,y+.678,span*.642,1.52);
    }
  }else if(venue==='rio'){
    const coral=0xf5527a,mint=0x58ebde;
    marquee(part,9.1,14.28,1.19,CLUB,0xdca76b);
    part(0,9.42,.132,span,9.14,.56,0x50233e,VENT);
    for(const s of [-1,1]){
      const u=s*span*.348;
      part(u,9.61,.277,span*.305,9.14,.724,0xb66460,PLASTER);
      for(let k=0;k<4;k++)part(s*(11.31+k*.98),9.01,.651,.215,6.18,.212,0xd07865,PLASTER);
      for(let k=0;k<4;k++){
        const length=9.69-k*.63;
        part(s*(8.26+k*.52),5.16+length*.5,.65,.413,length,.971,0xf2af83,PLASTER);
      }
      part(s*8.274,10.19,1.157,.089,9.45,.058,mint,LIGHT);
    }
    bend(9.61,.618,9.14,.145,0xb66460,PLASTER);
    for(let i=0;i<3;i++){
      const y=12.05+i*.575;
      part(0,y,.56,span,.233,1.59,sand,PLASTER);
      part(0,y-.049,1.354,span,.072,.084,coral,LIGHT);
      bend(y,1.283,.233,.123,sand,PLASTER);
      bend(y-.049,1.354,.072,.084,coral,LIGHT);
    }
    part(0,5.75,.69,span,.8,1.69,0x4d3645,VENT);
    bend(5.75,1.433,.796,.137,0x4d3645,VENT);
    for(const s of [-1,1]){
      part(0,5.75+s*.36,1.551,span,.092,.086,mint,LIGHT);
      bend(5.75+s*.36,1.551,.092,.086,mint,LIGHT);
    }
  }else{
    // A contemporary gallery inside a deep frame of offset ceramic blades.
    part(0,9.42,.543,span,9.14,1.394,0x2c4b4c,VENT);
    bend(9.42,1.16,9.136,.166,0x2c4b4c,VENT);
    marquee(part,9.51,15.15,1.795,ART,0xefe6cc);
    for(const s of [-1,1]){
      part(s*(span*.5-.642),9.56,.87,1.305,9.19,1.922,sand,STONE);
      part(s*span*.339,9.664,.699,span*.181,9.42,1.691,0x274842,VENT);
      for(let i=0;i<8;i++){
        const length=8.66+Math.cos(i*.74)*.51;
        part(s*(8.3+i*.736),5.42+length*.5,1.293,.24,length,1.405,0xf3e8cf,PLASTER,0,s*.046);
      }
    }
    bend(9.56,1.71,9.186,.17,sand,STONE);
    part(0,h+.26,.98,span,.548,2.31,0xe9e4d4,PLASTER);
    bend(h+.26,2.03,.544,.153,0xe9e4d4,PLASTER);
    part(0,5.44,.847,span-.42,.228,2.32,0x853d24,ALLOY);
    planter(part,0,5.719,span-.86,2.07);
  }
}

export function podium(b,part,span,axis){
  if(b.venue)return landmark(b,part,span,axis);
  const {h,kind,seed}=b;
  const height=Math.min(h-4.91,19.8),mid=4.84+height*.5;
  const side=(seed>>>axis)%2?1:-1,shade=[0xc87c55,0x689a9a,0xe5c69e,0xbf7768][(seed>>>4)%4];
  if(kind===0){
    // Cantilevered gardens with deep returns to the host facade.
    const width=span*.339,offset=span*.276;
    const start=!axis&&b.billboard?11.32:7.92;
    for(let y=start;y<h-.78&&y<24;y+=6.8){
      const u=offset*(Math.round((y-start)/6.8)%2?side:-side);
      planter(part,u,y,width,1.42);
      part(u+Math.sign(u)*(width*.5-.17),y-1.42,.591,.31,2.57,1.58,sand,PLASTER);
    }
  }else if(kind===1){
    // Diagonal shadow trusses on paired concrete piers.
    const width=span*(.119+.011*((seed>>>5)%4)),x=side*span*.291;
    for(const s of [-1,1])part(x+s*width*.5,mid,.36,.345,height,1.15,graphite,ALLOY);
    const count=Math.max(1,Math.round(height/(4.36+((seed>>>6)%4)*.73))),rise=height/count;
    part(x,4.84+height,.523,width+.49,.275,1.474,graphite,ALLOY);
    for(let i=0;i<count;i++){
      part(x,4.84+(i+.5)*rise,.815,Math.hypot(width,rise),.272,.42,sand,PLASTER,0,Math.atan2(i%2?-rise:rise,width));
    }
  }else if(kind===2){
    for(const s of [-1,1]){
      const x=s*span*.311,top=s===side?height:height*.718;
      part(x,4.84+top*.5,.496,2.21,top,1.259,shade,PLASTER);
      for(let i=0;i<3;i++){
        const rise=top+[.19,.867,.19][i];
        part(x+.62*(i-1),4.84+rise*.5,1.22,.227,rise,.623,sand,PLASTER);
      }
    }
  }else{
    const length=Math.min(12.58,height),x=side*.35*span;
    part(x,4.86+length*.5,.34,span*.183,length,1.084,0xbca489);
    for(let i=1;i<=3&&3.4*i<length;i++){
      const y=4.6+3.4*i;
      part(x,y-.36,.98,span*.148,2.312,.336,graphite,VENT);
      part(x,y-.47,1.16,span*.132,1.927,.078,0x617385,GLAZING);
      part(x,y-1.51,.88,span*.17,.202,1.17,sand,PLASTER);
    }
  }
}

function escape(part,u,levels){
  const run=4.14,rise=3.4,angle=Math.atan2(rise,run);
  const length=Math.hypot(run,rise);
  for(let i=0;i<levels;i++){
    const y=5.877+rise*i;
    part(u,y,.847,6.1,.173,1.99,graphite,ALLOY);
    for(const s of [-1,1]){
      part(u+s*2.95,y-.43,.773,.092,.111,2.037,graphite,ALLOY,-.518);
      part(u+s*2.95,y+.523,1.757,.066,1.09,.077,graphite,ALLOY);
      part(u+s*2.95,y+1.043,.833,.078,.087,1.942,graphite,ALLOY);
    }
    for(const dy of [.51,1.036])part(u,y+dy,1.782,5.97,.069,.079,graphite,ALLOY);
    if(i===levels-1)break;
    const slope=i%2?1:-1;
    for(const out of [.47,1.38])part(u,y+rise*.5,out,length,.218,.077,graphite,ALLOY,0,slope*angle);
    for(let j=1;j<13;j++){
      const x=u+run*(j/13-.5)*slope;
      part(x,y+rise*j/13,.914,.352,.071,.96,steel,ALLOY);
    }
    part(u,y+rise*.5+.804,1.41,length,.071,.065,graphite,ALLOY,0,slope*angle);
    part(u,y+rise*.5+.356,1.41,.062,.878,.076,graphite,ALLOY);
  }
}

// Narrow service alleys get fire stairs, conduit and condensers. The street
// side gets stone plinths, awning returns and illuminated wall sconces.
export function bays(b,part,span,axis,rear){
  const {h,seed,stone,metal,venue}=b;
  const side=(seed>>>axis)%2?1:-1;
  if(rear){
    if(!venue&&((seed>>>4)%2)===axis){
      const u=side*span*.25,width=span/6-.245;
      part(u,1.593,.071,width,3.018,.174,[0x48898b,0xb25237,0x456a8c,0x6a535d][seed%4],SHUTTER);
      part(u,3.092,.098,width+.21,.254,.423,metal,ALLOY);
      for(const s of [-1,1])part(u+s*width/2,1.55,.119,.148,3.048,.219,graphite,ALLOY);
    }
    if(axis&&seed%3===2)escape(part,side*span*.147,h>13.6?3:2);
    if(!axis&&seed%5===0)return;
    const u=-side*span*.37,rise=Math.min(10.6,h-5.1);
    part(u,5.016+rise*.5,.101,.108,rise,.377,steel,ALLOY);
    for(const y of [6.294,9.694,13.094]){
      if(y>h-.41)break;
      part(u+.72,y,.236,1.173,.787,.644,0xd8dbca,VENT);
      part(u+.72,y,.567,1.046,.743,.061,0xdddace,FAN);
      part(u+.72,y-.413,.291,1.31,.096,.773,graphite,ALLOY);
    }
    return;
  }
  if(venue)return;
  const x=span*.462;
  for(const s of [-1,1]){
    part(s*x,2.281,.082,1.108,4.501,.295,stone);
    part(s*x,.344,.125,1.201,.569,.386,metal,ALLOY);
    part(s*x,2.608,.245,.242,.971,.174,graphite,ALLOY);
    part(s*x,2.608,.342,.108,.747,.071,0xffd495,LIGHT);
  }
  if((seed+axis)%3===1){
    const u=-side*span*.32,y=3.016;
    for(let i=0;i<4;i++)part(u,y+i*.237,.464,span*.172,.061,1.054,bronze,ALLOY,.161);
    for(const s of [-1,1])part(u+s*span*.076,y+.35,.44,.115,.835,1.019,metal,ALLOY);
  }
}
