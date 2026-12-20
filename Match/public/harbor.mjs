import {spanY,spanZ} from './harbor-light.mjs';
import {rng} from './city.mjs';
import {STONE,ALLOY,CURTAIN,VENT,LIGHT,GLAZING,GARDEN,OFFICE} from './facades.mjs';

// South Strand is outside the arena. Keep its offshore structures out of
// the traffic graph and collision grid. One plan drives both renderers.
const chalk=0xe1ded0,slate=0x25333b,steel=0x839097,teal=0x345562,
  gold=0xffbc76,ice=0xbfefff,rose=0xff3984,orchid=0xbb82ff;
const tau=2*Math.PI;
export const harborLot=()=>({harbor:true,x:0,z:1160,w:692,d:302,h:62,plans:[]});

// Link two podiums with a glazed gallery. Keep the whole span in one
// streaming unit so neither end can disappear when crossing a tile boundary.
export function links(buildings){
  return [914.5,-335.5].map(z=>{
    const pair=[-39.5,39.5].map(x=>buildings.find(l=>l.x===x&&l.z===z));
    if(!pair.every(Boolean))return null;
    return {link:pair,x:0,z,w:114,d:36,h:z>0?128:21,plans:[]};
  }).filter(Boolean);
}

export function gallery(lot,put,far=false){
  const [west,east]=lot.link;
  const hotel=lot.z>0,base=hotel?66.2:12.2,rise=hotel?17:6.8;
  const bronze=0xb48c59,indigo=0x304654;
  // The off-centre upper floors carry the stair core through the west
  // wing. The east wing ends in a planted roof above the gallery.
  if(hotel){
    for(const b of [west,east]){
      const s=Math.sign(b.x),y=b.h;
      put(b.x,y,0,b.w+.18,.4,b.d+.18,chalk);
      put(b.x,y+(base-y)/2,0,30,base-y+.04,26.7,indigo,OFFICE);
      put(b.x+s*13.5,(y+base)/2,0,3.42,base-y+.04,29,steel,ALLOY);
      put(b.x-s*14.1,(y+base)/2,0,1.96,base-y+.04,27.7,chalk);
      if(!far){
        for(let f=base-3.4;f>y;f-=3.4){
          put(b.x,f,13.72,29.75,.31,2.04,chalk);
          put(b.x,f+.56,14.64,29.61,.94,.093,teal,GLAZING);
        }
        for(let i=-2;i<=2;i++)put(b.x+i*5.2,(base+y)/2,14.72,.31,base-y+.05,.45,bronze,ALLOY);
      }
    }
    put(0,29.02,0,50,6.85,10.2,teal,OFFICE);
    for(const y of [25.6,32.42])put(0,y,0,51,.68,11.65,steel,ALLOY);
    const penthouse=base+rise;
    put(-27,penthouse+15.28,0,38,30.62,22.4,teal,OFFICE);
    put(-47,penthouse+17.04,0,8.6,34.14,25.6,slate,VENT);
    put(-43,penthouse+17,12.83,.78,34.05,.45,rose,LIGHT);
    put(-32,penthouse+35.66,0,26,10.26,18.1,indigo,CURTAIN);
    put(-32,penthouse+40.85,0,28,.68,20,steel,ALLOY);
    put(-32,penthouse+40.38,10,26,.46,.27,ice,LIGHT);
    put(-33,penthouse+42.12,0,12,2.31,9,slate,VENT);
    if(!far){
      for(let j=1;j<=9;j++)put(-27,penthouse+j*3.4,0,39.7,.43,24.4,steel,ALLOY);
      for(let j=-2;j<=2;j++)put(-32+j*5,penthouse+35.68,9.13,.71,10.34,.78,bronze,ALLOY);
      for(let j=0;j<4;j++){
        put(j*14+1,penthouse+.67,4.9,12,1.34,7,slate,STONE);
        put(j*14+1,penthouse+1.69,4.9,11.8,1.47,6.84,0x658458,GARDEN);
      }
    }
  }
  const w=hotel?110:53,d=hotel?27:9.7,top=base+rise;
  put(0,base+rise*.5,0,w,rise+.02,d,indigo,OFFICE);
  for(const y of [base,top])put(0,y,0,w+.8,.77,d+1.55,slate,ALLOY);
  for(const front of [-1,1]){
    const z=front*(d*.5+.82);
    put(0,top,z,w,.39,.21,hotel?gold:ice,LIGHT);
    put(0,base,z,w,.34,.21,hotel?ice:gold,LIGHT);
    if(!far){
      for(let i=-6;i<=6;i++)put(i*w/12,base+rise*.5,z,w*.006,rise,.54,bronze,ALLOY);
      // Alternating struts meet at the two edges of the transfer truss.
      for(let j=0;j<6;j++){
        const length=w/6,angle=Math.atan2(rise,length)*(j%2?1:-1);
        put((j-2.5)*length,base+rise*.5,z,Math.hypot(length,rise),.48,.65,chalk,ALLOY,0,0,false,angle);
      }
    }
  }
}

// Floor counts above the existing podium. Compose the skyline in depth:
// the tall lanterns sit behind the shorter hotels on the water's edge.
const crowns=[
  [-210.5,914.5,'sail',16,orchid],[-164.5,835.5,'lantern',31,gold],
  [-85.5,960.5,'steps',12,rose],[-85.5,710.5,'ring',27,ice],
  [-39.5,789.5,'sail',29,rose],[39.5,664.5,'lantern',40,gold],
  [39.5,835.5,'steps',19,ice],[85.5,914.5,'sail',25,0x74ffd4],
  [164.5,789.5,'ring',33,orchid],[164.5,960.5,'steps',13,gold],
  [210.5,914.5,'lantern',23,ice],
  // The stepped skyline rises behind the low northern blocks. The new
  // podium is three floors shorter, so carry those floors into the steps.
  [-164.5,-210.5,'steps',17,gold],[85.5,-164.5,'sail',16,ice],
  [-39.5,-210.5,'ring',15,rose],[39.5,-335.5,'lantern',30,orchid],
  [85.5,-335.5,'steps',22,ice]
];
export const crownAt=(x,z)=>crowns.find(site=>site[0]===x&&site[1]===z);

export function crown(b,put,far=false){
  const {h,w,d}=b,[x,,shape,floors,accent]=b.crown;
  const side=Math.sign(x),lift=3.4*floors,top=h+lift;
  const glass=side<0?0x304654:0x3b5965;
  // Seat glazed volumes a centimetre into the slab on either side so
  // independently rounded float transforms cannot split adjoining levels.
  const band=(y,width,rise,depth,color,finish,dx=0,dz=0)=>
    put(dx,y,dz,width,rise+(rise>2?.02:0),depth,color,finish,0,0,shape==='ring');
  if(!far)put(0,h,0,w+.34,.5,d+.34,chalk);
  // Hide the luminous core between solid cap and soffit. Only the fascia
  // should emit when seen from a taller roof or from the pavement below.
  function cornice(y,a,c,dx=0){
    band(y,a,.54,c,accent,LIGHT,dx);
    band(y+.39,a+.19,.27,c+.19,steel,ALLOY,dx);
    if(!far)band(y-.38,a+.08,.26,c+.08,slate,ALLOY,dx);
  }
  if(shape==='ring'){
    // Elliptical balcony slabs wrap the trunk. A smaller revolving lounge
    // is set back behind two separated rings visible above the tree line.
    const a=w*.9,c=d*.88;
    band(h+lift/2,a,lift,c,glass,CURTAIN);
    if(!far)for(let i=2;i<floors;i+=2)
      band(h+i*3.4,a+2,.55,c+2,steel,ALLOY);
    cornice(top,a+2,c+2);
    band(top+3.6,a*.73,7,c*.73,teal,GLAZING);
    cornice(top+7,a*.82,c*.82);
    if(!far){
      band(top+8.08,a*.45,1.26,c*.45,slate,VENT);
      for(let i=0;i<12;i++){
        const angle=tau*i/12;
        put(.365*a*Math.sin(angle),top+3.5,.365*c*Math.cos(angle),.42,7,.48,steel,ALLOY,angle);
      }
    }
    return;
  }
  if(shape==='steps'){
    // One service wall, three asymmetric apartment stacks and projecting
    // terrace lips. Maintain a single datum on the service side.
    let base=h;
    for(let j=0;j<3;j++){
      const a=w*(.94-.175*j),c=d*(.9-.09*j),dx=side*w*j*.0875;
      const rise=(j===0?floors-6:3)*3.4;
      band(base+rise*.5,a,rise,c,glass,OFFICE,dx);
      if(!far)for(let f=3.4;f<rise-.1;f+=3.4){
        band(base+f,a+.84,.39,c+1.85,chalk,STONE,dx);
      }
      base+=rise;
      cornice(base,a+1.28,c+1.87,dx);
    }
    band(h+lift*.5,w*.12,lift+.04,d*.93,steel,ALLOY,side*w*.365);
    band(top+1.47,w*.39,3,d*.43,slate,VENT,side*w*.195);
    return;
  }
  if(shape==='sail'){
    // Offset glazed wings around a deep, uninterrupted concrete spine.
    band(h+lift*.5,.62*w,lift,.88*d,glass,OFFICE,-side*w*.146);
    band(h+lift*.415,.34*w,lift*.83,.71*d,teal,CURTAIN,side*w*.305);
    band(h+lift*.5,.096*w,lift+.08,d*.96,slate,ALLOY,side*w*.108);
    for(const sign of [-1,1]){
      const z=sign*d;
      band(h+lift*.5,.96,lift,.76,accent,LIGHT,side*w*.118,z*.48);
      band(h+lift*.64,.76,lift*.72,.64,accent,LIGHT,-side*w*.416,z*.44);
      if(!far)for(let j=0;j<4;j++)
        band(h+lift*.415,.48,lift*.83,1.2,steel,ALLOY,side*w*(.205+.079*j),z*.355);
    }
    for(const [k,width,depth,cx] of [[1,.65,.93,-.146],[.83,.382,.76,.305]]){
      const y=h+lift*k;
      cornice(y,width*w,depth*d,side*w*cx);
    }
    band(top+2.4,.41*w,4.84,.51*d,slate,VENT,-side*w*.146);
    return;
  }
  // Paired setbacks carry the spire and aviation lights. The taller
  // building has a much smaller window-lit cap above its last office floor.
  band(h+lift*.5,w*.89,lift,d*.8,glass,OFFICE);
  for(const s of [-1,1]){
    band(h+lift*.44,w*.13,lift*.88,d*.9,slate,ALLOY,s*w*.376);
    if(!far)for(const t of [-1,1]){
      band(h+lift*.44,1.1,lift*.88,.78,steel,ALLOY,s*w*.323,t*d*.45);
      band(top-lift*.2,.71,lift*.16,.67,accent,LIGHT,s*w*.421,t*d*.45);
    }
  }
  for(let j=0;j<2;j++){
    const y=top+j*6.8,a=w*(.71-.23*j),c=d*(.73-.28*j);
    band(y+3.4,a,6.8,c,teal,GLAZING);
    cornice(y+6.8,a+.83,c+.83);
  }
  const mast=8+floors*.32;
  band(top+13.6+mast/2,.58,mast,.58,steel,ALLOY);
  band(top+13.6+mast,1.35,1.46,1.35,rose,LIGHT);
}

export function shoreTower({x,z,seed}){
  return z>660&&z<981&&Math.abs(x)<612&&seed%13<(z<810?7:z<920?5:2);
}

export function residences(b,put){
  const {w,d,h,seed}=b,round=seed%7===0;
  const floors=8+(seed>>>8)%(b.z<810?35:b.z<920?26:16);
  const tint=[0x3b5965,0x43606b,0x465866,teal][seed%4];
  const edge=[chalk,steel,0xc9b19b][(seed>>>4)%3];
  const tiers=1+(seed>>>5)%(floors>=18?3:2);
  let base=h+.18;
  put(0,h,0,w+.2,.46,d+.2,edge);
  for(let i=0;i<tiers;i++){
    const levels=i===0?floors-3*(tiers-1):3;
    const rise=levels*3.4,a=w*(.944-(seed%5===0?.18:.099)*i),c=d*(.923-.105*i);
    const slab=(y,width,height,depth,color,style)=>put(0,y,0,width,height,depth,color,style,0,0,round);
    slab(base+rise*.5,a,rise,c,tint,round?CURTAIN:OFFICE);
    if(seed%3===0||round){
      for(let j=1;j<levels;j+=2)slab(base+j*3.4,a+1.18,.39,c+1.18,edge,STONE);
    }else{
      for(const side of [-1,1])for(const u of [-.471,-.38,.38,.471]){
        put(a*u,base+rise*.5,c*side*.5,.66,rise,.83,edge,ALLOY);
      }
    }
    base+=rise;
    slab(base,a+.98,.56,c+.98,edge,ALLOY);
    if(i===tiers-1&&seed%4===0)slab(base-.44,a+.6,.29,c+.6,seed%8?ice:gold,LIGHT);
    if(!round&&seed%4===2){
      for(const s of [-1,1])put(s*a*.449,base-rise*.5,c*.5+.55,.36,rise,.36,seed%8===2?ice:rose,LIGHT);
    }
  }
  put(0,base+1.98,0,w*.38,3.88,d*.47,slate,VENT);
  if(floors>21){
    const m=10+seed%11;
    put(0,base+m*.5,0,.39,m,.39,steel,ALLOY);
    put(0,base+m,0,.89,.91,.89,rose,LIGHT);
  }
}

export function waterfront(lot,place,inland=false,distantHull=null){
  const rand=rng(80212);
  const put=(x,y,z,...args)=>place(x,y,z-lot.z,...args);
  const disc=(x,y,z,w,h,d,c,s=STONE)=>put(x,y,z,w,h,d,c,s,0,0,true);
  // A rectangular chord follows the line joining its two end points.
  function beam(a,b,r,c,f=ALLOY){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
    put(a[0]+dx*.5,a[1]+dy*.5,a[2]+dz*.5,Math.hypot(dx,dy,dz)+.035,r,r,c,f,
      Math.atan2(-dz,dx),0,false,Math.atan2(dy,Math.hypot(dx,dz)));
  }
  function lamp(x,y,z,h=5){
    put(x,y+h*.5,z,.16,h,.16,slate,ALLOY);
    put(x,y+h,z,.89,.58,.89,gold,LIGHT);
  }
  // Ferry terminal and hotel on the sand behind the marina. The boardwalk
  // passes between the two wings under a glazed, two-storey link.
  put(-4,-.17,1034,151,.8,32,steel);
  put(-4,.27,1034,149,.18,31,chalk);
  for(const s of [-1,1]){
    const x=s*37;
    put(x,4.78,1031,50,9,21,teal,GLAZING);
    put(x,9.56,1032,54,.68,26,slate,ALLOY);
    put(x,9.07,1045,54,.34,.42,gold,LIGHT);
    for(let j=-6;j<=6;j++){
      const u=x+4*j;
      put(u,4.78,1044,.51,9.08,.74,chalk);
      put(u,7.98,1044.4,.51,1.69,.22,gold,LIGHT);
      if(j%2===0)lamp(u,.32,1049,3.3);
    }
    const levels=s<0?6:3;
    for(let j=0;j<levels;j++){
      const y=9.82+j*3.4,w=46-1.65*j;
      put(x+s*j*.72,y+1.7,1030,w,3.4,18,0x43606b,OFFICE);
      put(x+s*j*.72,y+3.38,1030,w+1.59,.43,21,chalk);
      if(j===levels-1){
        const u=x+s*j*.72;
        put(u,y+3.74,1030,w+1.12,.31,20.74,s<0?ice:gold,LIGHT);
        put(u,y+4,1030,w+1.36,.25,20.86,steel,ALLOY);
      }
    }
    put(x,11.9+levels*3.4,1030,16,4.12,8,slate,VENT);
  }
  put(0,13.11,1030,28,6.52,14,teal,GLAZING);
  for(const y of [9.66,16.63])put(0,y,1030,28,.69,16,steel,ALLOY);
  for(const x of [-10,-6,-2,2,6,10])put(x,13.13,1037,.44,6.71,.53,chalk);
  // Low, staggered concessions and sunshades along each quay.
  for(const [x,z,n] of [[-145,1034,5],[157,1038,4],[-185,1131,2]]){
    const floor=z<1050?0:1;
    for(let j=0;j<n;j++){
      const u=x+(j-(n-1)*.5)*19,v=z+(j%2)*3;
      put(u,floor+2.06,v,15,5.02,9,teal,GLAZING);
      put(u,floor+4.74,v,16.94,.57,10.97,chalk);
      put(u,floor+5.27,v,6.9,.59,4.2,slate,VENT);
      put(u,floor+3.79,v+5.89,16,.28,3.18,j%2?0xb96046:teal,ALLOY,0,.18);
      put(u,floor+3.46,v+7.4,16,.26,.28,j%2?gold:ice,LIGHT);
      for(const s of [-1,1])put(u+s*7,floor+1.68,v+7,.25,3.73,.25,steel,ALLOY);
    }
  }
  // A low viaduct connects a pair of curved breakwaters. The carriageway
  // follows a shallow parabolic crown over the central navigation passage.
  const deck=spanY;
  for(const s of [-1,1]){
    const x=s*267;
    disc(x,-1.09,1143,119,3.34,228,steel);
    disc(x,.61,1143,116,.26,225,chalk);
    // A cutout hedge atlas reads as a row of vertical stripes on the
    // long horizontal bank. Give the lawn solid, textured ground cover.
    disc(x,.87,1144,104,.39,212,0x557346,STONE);
    put(x,.84,1142,18,.57,168,slate);
    put(x,1.28,1233,57,1.36,21,steel);
    for(let j=0;j<13;j++)lamp(x+s*10,1,1065+j*13);
  }
  for(let i=-10;i<10;i++){
    const a=i*24,b=a+24,x=a+12,y=(deck(a)+deck(b))*.5,z=(spanZ(a)+spanZ(b))*.5;
    const dz=spanZ(b)-spanZ(a);
    const yaw=Math.atan2(-dz,24),incline=Math.atan2(deck(b)-deck(a),Math.hypot(24,dz));
    const run=Math.hypot(24,dz,deck(b)-deck(a));
    const sidePoint=(offset,h=0,u=0)=>[x+u+offset*Math.sin(yaw),y+h+u*(deck(b)-deck(a))/24,
      z+u*dz/24+offset*Math.cos(yaw)];
    // Extend the edges into the adjoining chord to close the outer joints.
    const strip=(offset,dy,h,d,tone,style)=>put(...sidePoint(offset,dy),run+.59,h,d,tone,style,yaw,0,false,incline);
    strip(0,-.83,1.61,18.6,steel,STONE);
    strip(0,.02,.12,17.8,0x575966,STONE);
    for(const side of [-1,1]){
      strip(side*9.33,-.24,.17,.15,0xb36f4c,LIGHT);
      strip(side*9.04,.51,.98,.42,chalk,STONE);
      strip(side*7.97,.07,.064,.14,chalk,ALLOY);
      strip(side*9.32,-1.15,.64,.27,slate,ALLOY);
      if(side===1||i%2===0){
        const p=sidePoint(side*8.62);
        lamp(...p,6.1);
        beam(sidePoint(side*8.62,5.7),sidePoint(side*6.17,6.9),.22,steel);
        put(...sidePoint(side*6.12,6.83),1.07,.41,1.98,gold,LIGHT,yaw);
        put(...sidePoint(side*9.28,.63),3.62,.28,.3,gold,LIGHT,yaw,0,false,incline);
      }
      if(i!==-10){
        const py=deck(a)-1.96,v=spanZ(a)+side*5.4;
        put(a,(py-3)*.5,v,2.35,py+3,2.55,steel);
        put(a,-.3,v,3.26,1.18,3.49,slate);
        put(a,py-1,v,3.62,.63,3.36,i%3?rose:orchid,LIGHT);
      }
      if(!inland)for(const k of [-1,0,1])
        put(...sidePoint(side*3.91,.105,k*8),3,.03,.135,chalk,ALLOY,yaw,0,false,incline);
    }
    // Amber centre markers carry along the curve in both detail tiers.
    for(let k=-1;k<2;k++)put(...sidePoint(0,.11,k*8),4,.045,.17,gold,ALLOY,yaw,0,false,incline);
    if(i!==-10)put(a,deck(a)-2,spanZ(a),3.43,1.28,17,steel,STONE,yaw);
  }
  // North basin hotel. Two wings sit on a common retail podium, behind a
  // planted quay. The glazed shoulder, inset terraces and service core have
  // different heights, breaking the inland rhythm of square rooftop caps.
  const jade=0x8bf5cb;
  put(184,-.72,1084,92,3.66,72,steel);
  put(184,1.18,1084,91.5,.34,71.5,chalk);
  put(184,4.83,1083,82,7.14,53.6,teal,GLAZING);
  put(184,8.51,1083,84,.62,56,slate,ALLOY);
  put(184,8.17,1111,83,.27,.47,gold,LIGHT);
  put(184,15.94,1081,78,14.4,49,teal,OFFICE);
  put(184,23.39,1081,79,.53,50,chalk);
  put(181,23.88,1095,42,.54,19,0x658458,GARDEN);
  for(const [x,z,w,d,n,accent] of [[165,1077,32,35,31,jade],[204,1082,31,37,24,ice]]){
    const h=n*3.4,top=23.65+h;
    put(x,23.65+h*.5,z,w,h,d,0x3b5965,OFFICE);
    // Keep a narrow service core behind the rooms. The exposed returns
    // continue the interrupted run of terraces around the water corner.
    const west=x-w*.5;
    put(west+1.13,24+h*.5,z-d*.395,4.15,h+1.7,d*.273,steel,ALLOY);
    put(west-.21,23.79+h*.5,z-d*.222,1.31,h+.29,3.44,0x536774,CURTAIN);
    put(west-.51,23.74+h*.5,z+d*.449,1.14,h+.26,1.05,chalk);
    if(!inland){
      for(let j=2;j<n;j+=3){
        const y=23.65+j*3.4,reach=j%2?1.5:2.24;
        put(west-reach*.46,y,z+d*.236,reach+.33,.38,d*.57,steel,ALLOY);
        if(j%2===0)put(west-reach+.12,y-.24,z+d*.226,.16,.13,d*.46,accent,LIGHT);
      }
    }
    put(x-.2,top+.25,z,w+1.3,.5,d+1.36,chalk);
    put(x+2.5,top+2.14,z-3,w-9,3.4,d-10,teal,CURTAIN);
    put(x+2.5,top+3.89,z-3,w-8,.44,d-9,steel,ALLOY);
    put(x+2.5,top+3.5,z+d*.5-7.93,w-9,.57,.42,accent,LIGHT);
    for(const s of [-1,1]){
      put(x+s*(w*.5-.54),23.8+h*.5,z+d*.5,1.08,h+.29,2.12,chalk);
      put(x+s*(w*.5-.54),top-9.8,z+d*.5+1.1,.35,19,.31,accent,LIGHT);
    }
    if(x<180){
      // A lit garden cut into the crest and a narrow lift tower behind it.
      put(x-7,top+5.6,z-8,7.94,11.6,13.4,slate,VENT);
      put(x-7,top+11.49,z-8,8.63,.4,14,ice,LIGHT);
      put(x-6,top+15.52,z-6,.22,8.33,.22,steel,ALLOY);
      put(x-6,top+19.82,z-6,.51,.53,.51,rose,LIGHT);
      for(const s of [-1,1]){
        put(x+s*7.36,top-11.36,z+d*.5+.14,2.03,22.61,.79,steel,ALLOY);
        put(x+s*7.36,top-7.57,z+d*.5+.61,.93,14.88,.53,jade,LIGHT)
      }
    }
    if(!inland){
      for(let j=1;j<n;j++){
        const y=23.65+3.4*j;
        const setback=j%7===0?1.45:0;
        const width=w-2.34-(j%4===0?4:0);
        put(x,y,z+d*.5+.71,width,.29,2.07+setback,steel,ALLOY);
        if(x>180||j%3===0)put(x,y+.53,z+d*.5+1.67+setback*.5,width,.91,.15,teal,GLAZING);
      }
      for(const s of [-1,1])for(let k=0;k<2;k++)
        put(x+w*s*.5,23.65+h*.5,z-10+k*16,.73,h,.87,chalk);
    }
  }
  // Broad podium steps and a sheltered waterfront entrance. Its columns
  // line up with the seams in the lit lower glazing.
  if(!inland){
    put(182,6.63,1111.4,31,.69,5.73,chalk);
    put(182,6.39,1114.25,30.5,.15,.28,ice,LIGHT);
    for(let i=-8;i<=8;i++){
      put(1.5+(i+37)*4.83,4.77,1109.87,.42,6.97,.63,slate,ALLOY);
      if(i%2===0)lamp(184+i*4.75,1.33,1116,4.64);
    }
    for(let i=-3;i<=3;i++)put(184+i*11.2,1.57,1118.48,8.6,.58,1.86,0x658458,GARDEN);
  }

  // A low ferry shed on the south arm of the breakwater. Leave the launch
  // turning circle south of 1300 clear. Clerestory lights split the roofs.
  put(74,-.38,1284,106,3.13,26,steel);
  put(74,1.25,1284,105,.27,25,chalk);
  // Split the luggage hall into two lit concourses with an open
  // boarding arcade. Set office glazing back from the columns so the
  // short-range street probe cannot project a road sign on this wall.
  for(const s of [-1,1]){
    const u=74+s*26.2;
    put(u,7.72,1284,40,12.76,18,teal,OFFICE);
    put(u,9.93,1284,41.82,.54,20.16,steel,ALLOY);
    put(u,5.57,1284,41.69,.78,20.05,chalk);
    if(!inland){
      put(u,5.09,1273.95,41.3,.17,.32,gold,LIGHT);
      put(u,5.09,1294.05,41.3,.17,.32,gold,LIGHT);
      for(const j of [-1,0,1]){
        put(u+s*20.42,7.72,1284+j*7.89,.81,12.79,.83,steel,ALLOY);
      }
    }
  }
  put(74,11.75,1284,12.72,4.52,15.32,0x354858,CURTAIN);
  put(74,9.59,1284,12.91,.19,15.88,ice,LIGHT);
  put(74,14.29,1284,96,.68,22.6,slate,ALLOY);
  put(187,1.08,1276,124,1.14,6,steel);
  put(246,1.08,1257,6,1.14,37,steel);
  put(187,1.97,1278.81,124,.82,.19,chalk);
  for(let i=0;i<5;i++)put(139+i*22,-.79,1276,2.79,3,4.7,steel);
  for(const s of [-1,1]){
    put(74+s*31,15.31,1284,29.7,1.47,21.8,teal,CURTAIN);
    put(74+s*31,16.14,1284,30.8,.36,22.67,slate,ALLOY);
    if(!inland){
      for(let j=-3;j<=3;j++)put(74+s*31+j*4.61,16.41,1284,.31,.26,22.63,steel,ALLOY);
      for(let j=-1;j<=1;j++)put(74+s*31,16.39,1284+j*6.23,30.7,.23,.34,steel,ALLOY);
    }
  }
  put(74,15.86,1284,24.48,2.58,12.5,steel,ALLOY);
  put(74,17.16,1284,25.1,.37,13.2,slate,ALLOY);
  if(!inland){
    for(let i=-2;i<=2;i++)put(74+i*4.58,17.96,1284,3.61,1.31,5.38,steel,VENT);
    for(let i=-5;i<=5;i++)put(74+i*8.69,7.76,1294.45,.71,12.91,1.12,chalk);
  }
  // Twin rims, spoke fans, gondolas and A-frame piers.
  const cx=-170,cy=35,cz=1120;
  disc(cx,-1.36,cz,83,4.73,67,steel);
  put(cx,-1.44,1088,46,4.76,64,chalk);
  disc(cx,1.12,cz,80,.31,64,chalk);
  const point=(a,r,z)=>[cx+Math.cos(a)*r,cy+Math.sin(a)*r,cz+z];
  for(const s of [-1,1]){
    for(const t of [-1,1])beam([cx+15*t,1,cz+s*10],[cx,cy,cz+s*4],1.12,chalk);
    for(let i=0;i<48;i++){
      const a=i*tau/48,b=(i+1)*tau/48;
      // At inland draw distances the two rims overlap, so draw the
      // near ring and retain all of the gondolas.
      if(!inland||s<0){
        beam(point(a,29,s*2.68),point(b,29,s*2.68),.48,ice,LIGHT);
        beam(point(a,27,s*2.68),point(b,27,s*2.68),.25,chalk);
        if(i%2)beam(point(a,2,s*3),point(a+.15,29,s*2.68),.23,chalk);
      }
      if(i%2===0&&s===1){
        const [u,v]=point(a,30,0);
        put(u,v-.7,cz,2.65,2.57,4.48,teal,GLAZING);
        put(u,v-1.84,cz,2.83,.61,4.65,gold,LIGHT);
        beam(point(a,29,-2.65),point(a,29,2.65),.35,steel);
      }
    }
  }
  put(cx,cy,cz,4.71,8.6,4.71,gold,LIGHT,0,Math.PI/2,true);

  // Concert hall, ring lighting and triangulated exterior fins.
  put(67,-1.16,1108,132,4.27,108,steel);
  disc(67,-1.16,1144,132,4.3,94,steel);
  disc(67,1.02,1144,130,.26,92,chalk);
  disc(67,5.23,1134,98,8.43,76,teal,GLAZING);
  disc(67,16.69,1134,108,15,80,0x48405d,ALLOY);
  disc(67,24.55,1134,110,.89,82,steel,ALLOY);
  disc(67,25.22,1134,99,.65,72,slate,VENT);
  disc(67,25.78,1134,67,.72,47,steel,ALLOY);
  disc(67,26.24,1134,46,.51,33,slate,VENT);
  for(const s of [-1,1]){
    put(67+s*25,25.98,1156,3.4,1.72,3.4,slate,ALLOY);
    put(67+s*25,26.99,1156,1.29,.42,1.29,s<0?ice:orchid,LIGHT);
  }
  for(let j=0;j<20;j++){
    const a=j*tau/20;
    put(67+41*Math.sin(a),25.77,1134+30*Math.cos(a),3.4,.92,2.5,steel,VENT,a);
    put(67+49*Math.sin(a),8.58,1134+38*Math.cos(a),1.9,.42,.7,gold,LIGHT,a);
  }
  const rim=(i,y)=>[67+54.58*Math.sin(i*tau/30),y,1134+40.59*Math.cos(i*tau/30)];
  // Split the skin into offset facets instead of a continuous sawtooth.
  // Alternate the two apex heights and branch toward a mullion. Each
  // brace stays near the drum surface and projects above the ground lobby.
  const pattern=[10.1,22.89,16.15,23.44,10.27,18.46,12.12,22.2,10.61,19.81];
  for(let i=0;i<30;i++){
    const y=pattern[i%10],end=pattern[(i+1)%10];
    beam(rim(i,y),rim(i+1,end),.32,i%3?gold:orchid,LIGHT);
    beam(rim(i,23.98),rim(i+1,23.98),.19,ice,LIGHT);
    if(i%5===2||i%5===0)beam(rim(i,y),rim(i-.72,y>16?9.42:23.71),.24,ice,LIGHT);
    if(i%2===0)beam(rim(i,1),rim(i,9.22),.94,chalk);
    if(!inland){
      beam(rim(i,8.74),rim(i+1,8.74),.37,steel);
      const p=rim(i,9.5),q=rim(i,23.67);
      beam(p,q,.092,steel);
    }
  }
  // Box office, entrance canopy and enclosed arcade at the foot of the drum.
  put(67,4.43,1170.15,45,6.72,7.92,teal,GLAZING);
  put(67,7.9,1172.74,47,.52,11.84,slate,ALLOY);
  put(67,7.63,1178.65,46,.24,.29,gold,LIGHT);
  for(let i=-4;i<=4;i++){
    put(67+i*5.48,4.42,1177.7,.46,6.65,.51,steel,ALLOY);
    if(!inland){
      put(67+i*5.48,4.32,1174.17,.51,6.53,.55,slate,ALLOY);
      put(67+i*5.48,6.44,1174.47,.49,1.31,.31,ice,LIGHT);
    }
  }
  // West terrace faces the last arm of the marina. The lower volume
  // projects from the podium with a public stair facing the channel.
  put(7,-1.22,1142,25,4.81,55,steel);
  put(7,1.24,1142,25.25,.44,55.22,chalk);
  put(8,5.42,1141,20.2,8.3,41,teal,CURTAIN);
  put(8,9.72,1141,21.31,.64,42,slate,ALLOY);
  put(8,9.31,1162,21,.32,.45,ice,LIGHT);
  put(-2.54,9.23,1141,.35,.31,41,gold,LIGHT);
  put(8,13.1,1134,14,6.19,16,teal,GLAZING);
  put(8,16.23,1134,14.81,.39,16.9,chalk);
  put(8,16.51,1134,14.35,.34,16.37,rose,LIGHT);
  if(!inland){
    for(let j=-2;j<=2;j++){
      put(8+j*3.71,5.31,1161.6,.43,8,.44,chalk);
      put(8+j*3.71,10.67,1153,1.83,1.54,6.5,steel,VENT);
      put(8,1.59+(j+2)*.18,1165-j*.61,16,.21,.71,chalk)
    }
  }
  for(let i=0;i<14;i++){
    lamp(9+i*9,1,1081);
    lamp(130,1,1066+i*5.14,3.1);
  }
  // The wheel forecourt slopes into the planted edge. Keep the gondola
  // sweep clear and the planting line outside the two A-frames.
  for(const side of [-1,1])for(let i=0;i<6;i++){
    const a=.29+i*.246,u=cx+side*35*Math.cos(a),v=cz+27*Math.sin(a);
    disc(u,1.45,v,5.3,.64,4.9,chalk);
    disc(u,1.84,v,4.89,.32,4.5,0x658458,GARDEN);
    if(i%2)lamp(cx+side*30*Math.cos(a),1.25,cz+22*Math.sin(a),3.8);
  }
  // Floating slips and moored craft. Local X runs from the swim step
  // towards the bow. Draft extends below the tide line.
  const fleet=rng(41931);
  function boat(x,z,size,heading,sail){
    const cos=Math.cos(heading),sin=Math.sin(heading);
    const p=(u,y,v)=>[x+size*(u*cos+v*sin),y*size-.32,z+size*(v*cos-u*sin)];
    const body=(u,y,v,w,h,d,c,f=ALLOY,oval=false,rake=0)=>
      put(...p(u,y,v),w*size,h*size,d*size,c,f,heading,0,oval,rake);
    const paint=[slate,teal,0x43606b,steel,chalk][Math.floor(fleet()*5)];
    const fly=!sail&&size>1.01,top=sail?1.33:2.17;
    if(distantHull){
      // Keep every berth occupied at distance, with the same yaw, hull
      // length and mast height. Omit fittings smaller than a few pixels.
      distantHull(x,.36*size-.32,z-lot.z,11.72*size,.98*size,3.31*size,paint,ALLOY,heading);
      distantHull(x-cos*size,top*.69*size-.32,z-lot.z+sin*size,5.74*size,(fly?2.36:1.18)*size,2.82*size,chalk,ALLOY,heading);
      if(sail){
        const h=(10+fleet()*4)*size;
        distantHull(x+.27*cos*size,h*.5-.32,z-lot.z-.27*sin*size,.119*size,h,.119*size,steel,ALLOY,heading);
      }
      return;
    }
    body(.28,.05,0,11.62,1.59,3.46,paint,ALLOY,true);
    body(-2.23,.12,0,5.95,1.27,3.2,paint);
    body(-5.49,.27,0,1.11,.23,2.95,0xb48c59);
    body(.33,.79,0,11.72,.26,3.59,chalk,ALLOY,true);
    body(-2.22,.79,0,6.22,.26,3.35,chalk);
    body(-4.2,.94,0,1.92,.15,2.92,0xb48c59);
    body(-.4,(.95+top)*.5,0,5.8,top-.91,2.74,teal,GLAZING);
    body(-.71,top,0,5.43,.18,2.99,chalk);
    body(2.38,(.94+top)*.5,0,.91,top-.83,2.74,teal,GLAZING,false,.55);
    for(const side of [-1,1]){
      body(-2.39,.42,1.611*side,5.56,.136,.05,chalk);
      body(-1.61,(top+.92)*.5,side*1.38,.24,top-.88,.12,chalk,ALLOY,false,.23);
      beam(p(.47,.99,side*1.68),p(5.86,1.22,side*.19),.059*size,steel);
    }
    body(5.73,1,0,.27,.22,.34,gold,LIGHT);
    if(sail){
      const mast=10+fleet()*4;
      body(.27,(1+mast)/2,0,.119,mast-1,.119,steel);
      body(-1.89,2.21,0,4.33,.24,.3,chalk);
      beam(p(-4.7,.92,0),p(.27,mast,0),.048*size,steel);
      beam(p(5.69,.94,0),p(.27,mast,0),.048*size,steel);
      body(.27,mast,0,.21,.21,.21,ice,LIGHT);
    }else{
      if(fly){
        body(-1,2.6,0,3.7,.75,2.39,chalk);
        body(-.21,3,0,2.31,.39,2.12,teal,GLAZING,false,.13);
        body(-1,3.3,0,3.36,.21,2.39,chalk);
      }
      const y=fly?3.49:2.32;
      body(-1.55,y+.3,0,.22,.99,.26,steel,ALLOY,false,.39);
      body(-1.79,y+.73,0,.72,.4,.72,chalk);
      for(const side of [-1,1]){
        const lit=paint===steel||paint===teal;
        body(-.45,1.61,side*1.38,1.87,.36,.075,lit?gold:steel,lit?LIGHT:ALLOY);
      }
      body(-1.79,y+.98,0,.23,.21,.23,gold,LIGHT);
    }
  }
  // Three different timber canopies mark the landward edge of the marina.
  // The open edges preserve the palm line and sightlines down the gangways.
  for(const [u,width,color] of [[-102,15,teal],[-61,12,0xb96046],[-40,14,slate]]){
    put(u,.96,1060,width,1.16,5.2,0xb48c59);
    put(u,2.03,1061,width-3,1.19,.83,slate,ALLOY);
    put(u,2.57,1061,width-2,.18,.97,chalk);
    for(let i=-1;i<=1;i++)for(const side of [-1,1])
      put(u+i*(width*.5-.5),3.07,1060+side*2,.19,3.5,.19,steel,ALLOY);
    for(const side of [-1,1]){
      put(u,5.11,1060+side*1.55,width+1,.23,3.34,color,ALLOY,0,side*.31);
      put(u,4.53,1060+side*2.9,width+.82,.22,.24,gold,LIGHT);
    }
    for(let i=-2;i<=2;i++){
      put(u+i*2.1,4.25,1060,.08,2,.08,slate,ALLOY);
      put(u+i*2.1,3.41,1060,.53,.61,.53,gold,LIGHT);
    }
  }
  put(-62,-.7,1061,135,2.3,7,chalk);
  for(let i=0;i<3;i++){
    const x=-114+43*i,end=[1149,1172,1134][i];
    put(x,-.24,(1061+end)*.5,3,1.52,end-1061,0xb48c59);
    for(let j=0;j<10;j++){
      const z=1069+9*j;
      if(z+5<end){
        put(x,-.44,z,24,1.8,1.18,steel);
        lamp(x,.56,z,2.1);
      }
      // Consume the same seeded draws even if a slip has been shortened,
      // so changing the marina doesn't relocate the navigation buoys.
      for(const s of [-1,1])if(rand()>.21){
        const scale=.7+rand()*.55,sail=rand()>.62;
        if((i*5+j*3+s+1)%11===4)continue;
        const reversed=(j+2*i+s)%4===0;
        const yaw=((s<0)!==reversed?Math.PI:0)+(fleet()-.5)*.13;
        if(z+5<end)boat(x+s*9.6,z+4.38,i===0&&s<0?Math.min(scale,.8):scale,yaw,sail);
      }
    }
    put(x,-.23,end,31,1.49,2.15,chalk);
    for(const side of [-1,1]){
      lamp(x+side*15,.5,end,3.1);
      boat(x+side*7.58,end+4.49,1.07+fleet()*.14,side>0?0:Math.PI,i===1);
    }
  }
  for(const [x,z,f,a] of [[-122,1196,1.8,.14],[-38,1179,1.2,-.52],[-86,1203,1.33,.27],[163,1172,1.84,2.31],[153,1199,1.58,.38],[184,1132,1.56,2.1]])boat(x,z,f,a,false);
  for(let i=0;i<19;i++){
    const x=-215+23*i,z=1252+rand()*37;
    if(x< -90||x>=16&&x<252&&z>1266||z-spanZ(x)<15)continue;
    disc(x,-.29,z,1.51,1.41,1.51,slate,ALLOY);
    disc(x,.98,z,.45,1.47,.45,chalk,ALLOY);
    disc(x,1.92,z,.78,.74,.78,i%3?rose:ice,LIGHT);
  }
}
