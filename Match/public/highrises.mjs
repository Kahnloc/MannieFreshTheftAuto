import {STONE,ALLOY,VENT,LIGHT,GLAZING,GARDEN,OFFICE,RAIL} from './facades.mjs';

// Trace the massing of the eleven Meshy sections on a 3.4 m floor grid.
// The lots and roof elevations still come from the shared city generator.
// Render with the same instanced batches as the adjacent landmark buildings.
export const sites=[
  {name:'Pacific',x:39.5,z:85.5},
  {name:'Seabank',x:-85.5,z:39.5},
  {name:'Quay',x:-85.5,z:-39.5},
  {name:'Mirador',x:-85.5,z:-85.5},
  {name:'Canopy',x:-85.5,z:85.5},
  {name:'Atrium',x:-164.5,z:-39.5},
  {name:'Exchange',x:164.5,z:85.5},
  {name:'Foundry',x:85.5,z:39.5},
  {name:'Vista',x:-39.5,z:-85.5},
  {name:'Jetty',x:39.5,z:-164.5},
  {name:'Arc',x:164.5,z:-85.5}
];
const ivory=0xe7e1d1,silver=0xb8c6c7,limestone=0xd3bfa3,graphite=0x263744,
  deep=0x122630,brass=0xd59f63,bronze=0xa06c49,clay=0xb66550;
const signs=[-1,1],step=3.4;

export function highrise({name},base,put){
  // All offsets from the podium are in metres. Extend the structural core
  // into the slab and cover the joint with a shadow line at each setback.
  function wing(x,z,w,d,first,count,glass){
    const bottom=base+first*step,h=count*step,y=bottom+h/2,top=bottom+h;
    put(x,y,z,w,h,d,glass,OFFICE);
    function plate(i,tint,reach,depth,lift=0){
      put(x,bottom+i*step+lift,z,w+reach*2,depth,d+reach*2,tint,ALLOY)
    }
    function ledges(color,interval=1,reach=.68){
      for(let i=interval;i<count;i+=interval){
        plate(i,color,reach,.31);
      }
    }
    // Put a blade on each elevation. u is a fraction of that wall's span.
    function fins(axis,slots,tint,width=.26,reach=.68,material=ALLOY){
      for(const s of signs)for(const u of slots){
        const depth=reach+.14;
        if(axis==='x')put(x+s*(w*.5+reach*.5-.07),y,z+d*u,depth,h+.23,width,tint,material);
        else put(x+w*u,y,z+s*(d*.5+reach*.5-.07),width,h+.23,depth,tint,material)
      }
    }
    function corners(tint,size=.64){
      for(const s of signs)for(const t of signs)put(x+s*w*.5,y,z+t*d*.5,size,h+.51,size,tint,STONE)
    }
    // Open loggias. The rail and foliage sit on projecting slabs.
    function terrace(axis,from,every,color,offset=0,span=.74){
      for(let i=from;i<count;i+=every){
        const level=bottom+i*step;
        for(const s of signs){
          const edge=(at,lift,width,height,depth,tint,style)=>{
            if(axis==='x')put(x+s*(w*.5+at),level+lift,z+offset,depth,height,d*width,tint,style);
            else put(x+offset,level+lift,z+s*(d*.5+at),w*width,height,depth,tint,style)
          };
          edge(.67,.008,span,.29,1.79,color,STONE);
          edge(1.41,.669,span-.014,1.123,.108,0x365562,RAIL);
          const garden=(Math.floor(i/every)+count)%3;
          edge(1.501,.51,span*(.56+.13*garden),1.09,.12,[0xaabe82,0xd1cd87,0xd1e7ae][garden],GARDEN);
        }
      }
    }
    function cap(tint,plant=true){
      plate(count,deep,.22,.61,-.265);
      plate(count,tint,.89,.346,.126);
      plate(count,graphite,.19,.38,.397);
      if(plant){
        put(x,top+1.48,z,w*.555,2.04,d*.503,graphite,VENT);
        put(x,top+2.54,z,w*.59,.19,d*.532,tint,ALLOY);
        for(const s of signs)put(x+w*.166*s,top+2.96,z,w*.185,.74,d*.237,0x798586,VENT)
      }
    }
    return {ledges,fins,corners,terrace,cap}
  }

  switch(name){
    case 'Pacific':{
      // Sail-shaped profile on a five-storey white podium. The tall slab
      // steps in twice. Recesses between the piers face the plaza.
      const lobby=wing(0,0,26.6,24,0,5,0x305265);
      lobby.ledges(ivory,1,.98);
      lobby.corners(ivory,.74);lobby.terrace('z',2,2,ivory);
      lobby.cap(ivory,false);
      const sail=wing(3.4,-1.9,18.7,18.7,5,6,0x23576b);
      sail.fins('x',[-.49,-.439,.439,.49],ivory,.49,.92);
      sail.fins('z',[-.46,.27,.31,.35],silver,.32);
      sail.ledges(silver,3);sail.cap(ivory,false);
      const crown=wing(4.75,-2.3,15.3,17,11,2,0x245362);
      crown.corners(ivory,.91);crown.cap(ivory);
      // Continuous limestone lift tower, clad in bronze sun screens.
      put(-7.6,base+20.31,1.1,4.49,40.68,9,limestone,STONE);
      for(let i=-2;i<=2;i++)put(-9.83,base+20.31,1.1+1.66*i,.72,40.8,.26,bronze,ALLOY);
      break
    }
    case 'Seabank':{
      const bank=wing(0,-5.95,17,11.9,0,11,0x704e3c);
      bank.corners(brass);
      bank.fins('x',[-.428,-.142,.142,.428],brass,.245,.61);
      bank.fins('z',[-.4,-.2,0,.2,.4],bronze,.33,.61);
      bank.ledges(brass,2,.45);bank.cap(brass);
      const club=wing(0,5.95,15.3,11.9,0,5,0x584339);
      club.ledges(limestone);club.corners(limestone);club.cap(limestone,false);
      club.terrace('x',2,2,limestone);
      break
    }
    case 'Quay':{
      const pier=wing(4,-1.7,13.6,20.4,0,10,0x163d47);
      pier.fins('x',[-.42,.42],silver,.43,.91);
      pier.fins('z',[-.28,-.21,.46],silver,.38,.5);
      pier.ledges(graphite,2,.42);pier.cap(silver);
      const quay=wing(-6.3,2.1,8.5,17,0,6,0x425252);
      quay.corners(limestone,1.08);
      quay.ledges(limestone);quay.fins('x',[-.3,-.1,.1,.3],bronze,.65,.51);
      quay.cap(limestone);
      break
    }
    case 'Foundry':{
      const factory=wing(1.7,2,23.8,23.8,0,10,0x344d5d);
      factory.corners(limestone,1.18);
      factory.ledges(0xc6bcb1,1,.58);
      // Matte oxide steel perimeter frame with paired dark returns.
      for(const axis of ['x','z']){
        factory.fins(axis,[-.437,-.215,.215,.437],clay,.54,.84);
        factory.fins(axis,[-.409,.409],graphite,.15,.93);
      }
      factory.terrace('x',3,3,limestone,0,.41);factory.cap(clay);
      crane(base,put);
      break
    }
    case 'Vista':{
      const tower=wing(0,0,23.8,20.4,0,16,0x264868);
      tower.ledges(silver,2,.72);tower.corners(ivory,.85);
      tower.terrace('z',2,4,ivory,-1.5,.52);
      tower.fins('x',[-.42,-.34,.34,.42],silver,.3,.56);
      tower.fins('z',[-.36,.21],ivory,.62,.58);
      tower.cap(silver,false);
      const crown=wing(-1.7,1,17,17,16,3,0x33576d);
      crown.corners(ivory);crown.ledges(silver);crown.cap(silver);
      break
    }
    case 'Mirador':{
      const hotel=wing(-2.4,0,18.7,23.8,0,13,0x365562);
      hotel.corners(ivory);hotel.ledges(ivory,2,.56);
      hotel.terrace('x',1,2,ivory,0,.61);hotel.cap(ivory);
      const annex=wing(9.5,1,6.8,17,0,10,0x36434b);
      annex.fins('x',[-.4,-.2,0,.2,.4],ivory,.72,.89);
      annex.ledges(bronze,2);annex.cap(ivory,false);
      break
    }
    case 'Canopy':{
      const court=wing(0,0,23.8,22.1,0,8,0x3e505d);
      court.corners(ivory,1.15);court.ledges(ivory,2);
      court.fins('x',[-.31,.31],limestone,.79,.92);
      court.terrace('z',1,2,ivory);
      court.cap(ivory,false);
      const upper=wing(-1.3,1.4,18.7,17,8,4,0x2e4653);
      upper.corners(ivory);upper.ledges(limestone);
      upper.terrace('x',1,2,ivory);upper.cap(ivory);
      break
    }
    case 'Atrium':{
      const loft=wing(0,0,20.4,23.8,0,6,0x3c454a);
      loft.fins('x',[-.29,0,.29],graphite,.51,.79);
      loft.ledges(bronze,1,.97);loft.corners(clay,.98);
      loft.terrace('z',2,2,limestone);loft.cap(bronze);
      break
    }
    case 'Exchange':{
      const hall=wing(0,0,18.7,17,0,5,0x3d4143);
      hall.ledges(limestone);hall.corners(limestone,1.46);
      for(const axis of ['x','z'])hall.fins(axis,[-.3,-.1,.1,.3],limestone,.95,1.19,STONE);
      hall.cap(limestone);
      break
    }
    case 'Jetty':{
      const glass=wing(0,0,22.1,22.1,0,11,0x305874);
      glass.fins('z',[-.46,-.385,-.31,.31,.385,.46],silver,.27,.57);
      glass.fins('x',[-.423,.423],silver,.48,.56);
      glass.corners(silver);glass.ledges(silver,3,.37);glass.cap(ivory);
      break
    }
    case 'Arc':{
      const court=wing(0,0,18.7,25.5,0,8,0x274658);
      court.fins('x',[-.46,-.33,-.20,-.067,.067,.20,.33,.46],silver,.31,.79);
      court.ledges(graphite,4);court.corners(silver);court.cap(silver,false);
      const suite=wing(.6,0,15.3,20.4,8,5,0x284857);
      suite.fins('x',[-.4,-.2,0,.2,.4],silver,.34,.74);
      suite.fins('z',[-.4,-.2,0,.2,.4],silver,.34,.74);
      suite.cap(silver);
      break
    }
  }
}

// Match Rising Skyline's diagonal jib and counterweight. Put the entire
// lattice into the existing silhouette batch, including the hoist and cab.
function crane(base,put){
  const gold=0xfab025,orange=0xdb7520,dark=0x333a43,angle=-.805;
  const c=Math.cos(angle),s=Math.sin(angle);
  function beam(x,y,z,w,h,d,tint,roll=0,turn=0,finish=ALLOY){
    put(-12.73+c*x+s*z,base+y,-12.66-s*x+c*z,w,h,d,tint,finish,angle+turn,0,false,roll)
  }
  function link(x,y,X,Y,z,r,tint){
    beam((x+X)/2,(y+Y)/2,z,Math.hypot(X-x,Y-y)+r,r,r,tint,Math.atan2(Y-y,X-x))
  }
  beam(0,.5,0,3.5,1.14,3.5,0x999183,0,0,STONE);
  const bay=3.6,height=bay*14;
  for(const f of signs){
    for(const t of signs)beam(f*1.09,height/2,t*1.09,.272,height,.272,gold);
    for(let i=0;i<14;i++){
      const slope=(i%2?-1:1)*Math.atan2(bay,2.19);
      beam(0,(i+.5)*bay,f*1.09,4.265,.158,.158,orange,slope);
      beam(f*1.09,(i+.5)*bay,0,4.265,.158,.158,gold,slope,Math.PI/2)
    }
  }
  for(let i=3;i<14;i+=3)beam(0,i*bay,0,2.59,.25,2.59,orange);
  beam(0,height,0,3.83,.76,3.83,dark);
  beam(0,height+.47,0,4.17,.36,4.17,gold);
  beam(1.17,height+1.95,1.56,2.1,2.74,1.55,deep,0,0,GLAZING);
  beam(1.17,height+3.35,1.56,2.34,.27,1.76,gold);
  beam(0,height+3.3,0,1.83,5.62,1.67,orange);
  const y=height+3.8;
  beam(-5.64,y,0,11.45,.84,2.67,gold);
  for(let i=0;i<4;i++)beam(-10.83+i*1.076,y-.71,0,1.039,3.51,2.58,0x777571,0,0,STONE);
  beam(-9.2,y+1.07,0,4.81,.47,2.82,orange);
  for(const f of signs){
    beam(21,y,f*.73,42,.245,.24,gold);
    beam(21,y+1.68,f*.73,42,.184,.195,gold);
    for(let i=0;i<20;i++){
      const x=i*2.1;
      link(x,y+(i%2)*1.68,x+2.1,y+((i+1)%2)*1.68,f*.73,.149,orange)
    }
    link(f*1.96,y,0,y+7.29,f*.59,.26,gold);
    link(-9.11,y+1.22,0,y+7.29,f*.59,.082,dark);
    link(0,y+7.29,36.78,y+1.68,f*.59,.087,dark);
  }
  for(let i=0;i<=10;i++)beam(i*4.2,y+.83,0,.167,1.85,1.55,gold);
  beam(0,y+7.29,0,.88,.61,1.59,orange);
  for(const x of [0,42])beam(x,y+(x?1.96:7.77),0,.322,.43,.328,0xff3825,0,0,LIGHT);
  beam(28,y-.29,0,2.2,.64,1.89,dark);
  for(const f of signs)beam(28+f*.334,y-6.33,0,.075,12.31,.075,dark);
  beam(28,y-12.76,0,1.19,1.086,.63,gold);
  beam(28,y-13.54,0,.26,.77,.28,dark);
}
