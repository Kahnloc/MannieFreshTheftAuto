// Port Sol, world metres. The shared podium of the two hotels bridges an
// open, navigable lane. Keep all supports out of the street-level footpaths.
// Repeated slabs, balcony screens, balusters and deck furniture use the same
// box/cylinder instance streams as the rest of the neighbourhood.
import {STONE,ALLOY,VENT,LIGHT,GLAZING,GARDEN,RAIL,CANVAS,POOL} from './facades.mjs';

export const deckLevel=18.48;
const chalk=0xeee6d9,shell=0xfff8eb,steel=0x839097,teal=0x275463,
  slate=0x25333b,timber=0x996447,gold=0xffc980,navy=0x255579,leaf=0xb2c87f;
const beds=[
  [-108.61,-89.9,'palm',.84],[-108.27,-81.85,'oak',.71],
  [-109.12,-76.04,'palm',1.25],[-108.42,-50.76,'palm',.82],
  [-109.02,-42.64,'oak',.76],[-108.77,-35.23,'palm',1.15],
  [-106.48,-26.47,'palm',.83],[-99.24,-24.8,'palm',1.04],
  [-90.1,-57.48,'palm',.92],[-82.15,-58.2,'oak',.77],
  [-81.1,-69.03,'palm',1.21],[-93.92,-69.54,'palm',.76]
];
export const deckTrees=()=>beds.map(([x,z,kind,s],i)=>[kind,x,deckLevel+.53,z,1.68*i%6.28,s]);
const people=[
  [-100.1,-61.7,2.57,1,0xffda84],[-99.53,-62.76,-.49,4,0x69babb],
  [-105.12,-49.15,-1.17,3,0xde876a],[-106.29,-48.46,1.92,5,0x74c8cf],
  [-106.56,-29.72,.48,2,0x6c82b9],[-107.58,-30.24,-1.52,0,0xf5dfb5],
  [-106.81,-77.98,2.04,1,0xd8a3ca],[-105.72,-78.68,-.66,3,0xc7dfe2],
  [-89.1,-65.77,-2.25,2,0x488c77]
];
// Idle guests use their usual breathing and gesture clips.
export const deckGuests=people.map(([x,z,a,look,tint],i)=>({path:-1,x,z,a,look,tint,y:deckLevel,
  compact:true,offset:0,scale:.936+.031*(i%4),period:3.6+.29*(i%6),phase:i*.418%1}));

export function poolTerrace(site,put,far=false){
  const part=(x,y,z,w,h,d,c,m=STONE,...rest)=>put(x-site.x,deckLevel+y,z-site.z,w,h,d,c,m,...rest);
  const disc=(x,y,z,w,h,d,c,m=STONE)=>part(x,y,z,w,h,d,c,m,0,0,true);
  // Exposed beam ends, dark reveals, ribbed soffit and a sheltered walk
  // suspended above the lane. The floor returns onto both concrete roofs.
  part(-92.04,-.99,-63,32.02,1.57,19.61,slate,VENT);
  part(-91.57,-.178,-63,32.86,.366,20.52,chalk);
  for(const z of [-71,-55]){
    part(-91.29,-2.08,z,30.14,1.28,1.14,steel,ALLOY);
    part(-91.29,-2.77,z,30.28,.135,1.26,slate,ALLOY)
  }
  if(!far)for(let i=0;i<9;i++){
    const x=-105+i*3.5;
    part(x,-2.12,-63,.47,.85,17.74,chalk);
    part(x,-2.58,-63,.51,.16,17.85,slate,ALLOY);
    part(x,-2.676,-63,.134,.066,10.46,gold,LIGHT)
  }
  // A long belvedere with a radiused south end. Small height offsets
  // separate adjoining slabs without leaving a gap at their tangent.
  const cx=-100.29,cz=-32.6,r=10;
  for(const [level,h,inset,c,m] of [[-1.205,1.6,.52,slate,VENT],[-1.91,.28,.27,steel,ALLOY],
      [-.66,.79,.14,shell,STONE],[-.323,.154,.03,navy,ALLOY],[-.13,.26,0,chalk,STONE]]){
    part(cx-4.1,level,-63.4,2*(r-inset)-8.2,h,61.6,c,m);
    part(cx+5.36,level-.017,-27.94,10.89,h,10.68-inset*2,c,m);
    if(!far)disc(cx,level+.009,cz,2*(r-inset),h,2*(r-inset),c,m)
  }
  // Taper the west facade with deep transverse braces. They are fixed to
  // existing building walls, well above the pedestrian and vehicle lanes.
  if(!far)for(const z of [-92,-86,-80,-74,-52,-46,-40,-34,-28]){
    part(-105.24,-2.18,z,8.93,.54,.78,shell);
    part(-105.27,-3.68,z,8.12,.62,.52,steel,ALLOY,0,0,false,-.36);
    part(-102.73,-3.96,z,2.61,4.46,.88,chalk)
  }
  // Continuous balustrade. Space stanchions along the actual curve.
  function bay(ax,az,bx,bz,box){
    const x=(ax+bx)/2,z=(az+bz)/2,len=Math.hypot(bx-ax,bz-az),yaw=Math.atan2(az-bz,bx-ax);
    for(const [y,h,d,c,m] of [[.28,.59,.39,shell,STONE],[.81,.54,.079,teal,RAIL],[1.116,.076,.132,steel,ALLOY]])
      part(x,y,z,len+.037,h,d,c,m,yaw);
    part(ax,.791,az,.095,.66,.095,steel,ALLOY);
    if(box)part(x+.269,.62,z,len*.91,.49,.71,leaf,GARDEN,yaw);
  }
  if(far){
    // At skyline distance the fascia reads as one curved concrete return.
    disc(cx,-.992,cz,r*2,2,r*2,shell);
    part(-110.04,.49,-63.4,.31,.99,61.6,chalk);
    part(-93.29,1.58,-63,8.21,3.16,13.14,teal,GLAZING);
    part(-93.29,3.33,-63,9.48,.243,13.49,shell);
    part(-104.7,.227,-63,6.2,.045,18.6,teal,POOL);
    for(const [x,z] of beds)part(x,.34,z,1.74,.74,1.74,chalk);
    return;
  }
  for(let i=0;i<22;i++)bay(-110.04,-94.2+i*2.8,-110.04,-94.2+(i+1)*2.8,i<7||i>15);
  const end=i=>[cx-9.75*Math.cos(i*Math.PI/24),cz+9.75*Math.sin(i*Math.PI/24)];
  for(let i=0;i<12;i++)bay(...end(i),...end(i+1),false);
  for(let i=0;i<4;i++)bay(cx+2.63*i,-22.85,cx+2.63*(i+1),-22.85,false);
  bay(-110.04,-94.02,-101.4,-94.02,false);
  for(let i=0;i<6;i++)bay(-75.45,-71.48+i*2.94,-75.45,-71.48+(i+1)*2.94,false);

  // The 21 m pool, cream coping and narrow blue mosaic waterline. The
  // rounded returns use the same world UVs as the rectangular centre.
  for(const [radius,y,h,c,m] of [[3.47,.092,.216,shell,STONE],[3.19,.201,.048,navy,ALLOY],[3.1,.227,.045,teal,POOL]]){
    part(-104.7,y,-63,radius*2,h,15,c,m);
    for(const z of [-70.5,-55.5])disc(-104.7,y+.008,z,radius*2,h,radius*2,c,m)
  }
  for(const z of [-69.55,-56.67]){
    for(const dz of [-.35,.35]){
      part(-101.39,.533,z+dz,.065,.947,.065,steel,ALLOY);
      part(-102.11,.556,z+dz,.063,.84,.063,steel,ALLOY);
      part(-101.75,.962,z+dz,.787,.073,.068,steel,ALLOY)
    }
    for(let i=0;i<2;i++)part(-102.1,.37+.275*i,z,.117,.054,.75,steel,ALLOY);
  }
  // Recessed refreshment kiosk. The slats and uprights follow a 2 m bay.
  part(-92.74,1.54,-63,6.52,3.07,11.98,teal,GLAZING);
  part(-93.29,3.14,-63,9.17,.247,13.14,slate,ALLOY);
  part(-93.29,3.33,-63,9.48,.243,13.49,shell);
  part(-97.888,3.14,-63,.1,.079,13.12,gold,LIGHT);
  for(let j=0;j<=6;j++){
    part(-96.08,1.55,-69+j*2,.19,3.11,.15,timber,ALLOY);
    if(j%2===0)part(-97.39,1.52,-69+j*2,.185,3.1,.185,shell)
  }
  for(let j=0;j<26;j++)part(-93.3,3.57,-69.17+j*.494,8.91,.26,.26,navy,ALLOY);
  part(-96.39,.53,-63,.74,1.056,6.58,timber);
  part(-96.39,1.12,-63,.978,.113,6.86,chalk);

  for(const [x,z,kind] of beds){
    const size=kind==='oak'?2.25:1.74;
    part(x,.33,z,size,.708,size,chalk);
    part(x,.69,z,size-.15,.049,size-.15,0x453822);
    for(const s of [-1,1])part(x+s*(size*.5-.14),.766,z,.39,.44,size*.98,leaf,GARDEN);
  }
  // Twin loungers with tilted backrests, canvas shade and a drinks table.
  for(const [i,[x,z,turn]] of [[-104.2,-89,.13],[-104.5,-82.73,-.21],[-105.11,-44.14,.17],
      [-105.17,-37.93,-.12],[-102.17,-29.63,.58],[-85.6,-60.59,1.65],[-85.6,-66.75,1.38]].entries()){
    const tone=[navy,0x208983,0xc87550][i%3],c=Math.cos(turn),s=Math.sin(turn);
    const unit=(u,y,v,w,h,d,tint,style,roll=0)=>part(x+c*u+s*v,y,z-s*u+c*v,w,h,d,tint,style,turn,0,false,roll);
    for(const side of [-1,1]){
      const v=side*1.01;
      unit(0,.292,v,2.27,.118,.75,timber,ALLOY);
      for(const u of [-.92,.92])unit(u,.134,v,.092,.365,.692,steel,ALLOY);
      unit(-.425,.418,v,1.36,.168,.69,shell,STONE);
      unit(.628,.653,v,.947,.152,.693,shell,STONE,.606);
      unit(-.74,.517,v,.496,.05,.72,tone,CANVAS)
    }
    part(x,.246,z,.18,.555,.18,timber,ALLOY);
    part(x,.51,z,.715,.075,.715,shell,STONE,turn);
    if(i===1||i===3||i===6)continue;
    part(x,1.41,z,.069,2.91,.069,steel,ALLOY);
    for(let k=0;k<4;k++)disc(x,2.37+.106*k,z,3.54-.81*k,.139,3.54-.81*k,tone,CANVAS);
    part(x,2.84,z,.27,.22,.27,chalk)
  }
}
