import {STONE,ALLOY,VENT,LIGHT,GLAZING,GARDEN,OFFICE,RAIL} from './facades.mjs';

// The tower sections and west roof club share a 3.4 m floor grid.
// The lots and roof elevations still come from the shared city generator.
// Render with the same instanced batches as the adjacent landmark buildings.
export const sites=[
  {name:'Pacific',x:39.5,z:85.5},
  {name:'Seabank',x:-85.5,z:39.5},
  {name:'Quay',x:-85.5,z:-39.5},
  {name:'Mirador',x:-85.5,z:-85.5},
  {name:'Roof club',x:-164.5,z:-85.5},
  {name:'Canopy',x:-85.5,z:85.5},
  {name:'Atrium',x:-164.5,z:-39.5},
  {name:'Exchange',x:164.5,z:85.5},
  {name:'Foundry',x:85.5,z:39.5},
  {name:'Vista',x:-39.5,z:-85.5},
  {name:'Jetty',x:39.5,z:-164.5},
  {name:'Arc',x:164.5,z:-85.5},
  // Dry podiums on opposite banks beyond the north end of the beach.
  // Keep the four crowns in the silhouette stream beyond the normal
  // fast profile radius. No new geometry on the water or bridges.
  {name:'Faro',x:85.5,z:-460.5,skylineRange:930},
  {name:'Rosario',x:164.5,z:-539.5,skylineRange:930},
  {name:'Reef',x:85.5,z:-664.5,skylineRange:930},
  {name:'Riva',x:164.5,z:-710.5,skylineRange:930}
];
const ivory=0xe7e1d1,silver=0xb8c6c7,limestone=0xd3bfa3,graphite=0x263744,
  deep=0x122630,brass=0xd59f63,bronze=0xa06c49,clay=0xb66550;
const signs=[-1,1],step=3.4;
// Keep the palm stems, planters and terraces on the same local grid.
export const gardens={
  Mirador:[[-14,-11.33,.94],[-13.76,-6.5,.78],[-14.12,-.66,1.02],
    [-13.74,4.81,.81],[-13.95,10.4,1.05],[11.95,12.32,.91]],
  Quay:[[-15.18,-13.62,1.05],[-11.83,-10.87,.81],[-14.83,-6.32,.75],
    [-14.71,6.38,1.21],[-14.37,11.13,.91],[2.54,13.69,.96],[9.55,13.76,.75],[14.27,10.8,.89]]
};
export function terracePalms(){
  return sites.flatMap(site=>(gardens[site.name]??[]).map(([x,z,s],i)=>
    ['palm',site.x+x,18.96,site.z+z,1.26+i*2.17,s]))
}

export function highrise({name},base,put){
  for(const [x,z] of gardens[name]??[]){
    put(x,base+.4,z,1.89,.72,1.86,ivory,STONE);
    put(x,base+.84,z,1.68,.27,1.71,0xbec98e,GARDEN)
  }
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
    case 'Faro':{
      // A recessed bank of rooms between two pale limestone piers.
      // The east wing continues up to the illuminated lift house.
      const west=wing(-6,0,16.8,23.8,0,29,0x2e4653);
      west.ledges(graphite,5,.43);
      west.fins('z',[-.444,.398],limestone,.71,.65,STONE);
      west.cap(silver,false);
      const east=wing(9.1,1.24,13.6,20.4,0,36,0x305874);
      east.corners(silver,.74);
      east.fins('x',[-.28,.28],graphite,.46,.49);
      east.ledges(graphite,6,.37);east.cap(silver);
      for(const side of signs){
        put(14.87,base+step*20,1.24+10.37*side,.42,step*32,.42,0x8edfff,LIGHT);
        put(9.1,base+step*35.94,1.24+10.51*side,13.71,.43,.47,0x8edfff,LIGHT);
      }
      break
    }
    case 'Rosario':{
      // Paired oval glass towers with inset service floors and a double
      // illuminated parapet. Offset the two overlapping sets of slabs so
      // the roof faces never occupy the same plane.
      for(const side of signs){
        const x=side*5.21-.83,z=side*1.17,lift=side*.16;
        const height=26*step+lift;
        function drum(y,w,h,d,color,style){
          put(x,base+y,z,w,h,d,color,style,0,0,true)
        }
        drum((height-.04)*.5,17.4,height+.04,21.7,side>0?0x344d5d:0x2e4653,OFFICE);
        for(let i=4;i<26;i+=5)drum(i*step+lift,18.31,.44,22.63,silver,ALLOY);
        drum(height+.84,16.9,1.78,21.21,graphite,VENT);
        drum(height+2.19,17.8,1.04,22.12,deep,ALLOY);
        for(const level of [height,height+2.69])
          drum(level,18.54,.52,22.86,0xff529a,LIGHT);
      }
      // The opaque core closes the gap between the two curved walls.
      put(-.83,base+step*13,0,3.4,step*26,19.73,graphite,VENT);
      break
    }
    case 'Reef':{
      const lower=wing(2.36,0,23.8,23.8,0,15,0x264868);
      lower.ledges(ivory,3,.57);lower.corners(limestone,.76);
      lower.cap(silver,false);
      const upper=wing(5.84,-1.2,17,17,15,4,0x344d5d);
      upper.corners(silver);upper.cap(limestone);
      for(const s of signs)put(5.84,base+19*step-.18,-1.2+s*8.82,17.3,.51,.76,0x8edfff,LIGHT);
      break
    }
    case 'Riva':{
      const low=wing(-2.17,0,23.8,20.4,0,10,0x2e4653);
      low.corners(limestone);low.ledges(limestone,2,.48);
      low.cap(silver,false);
      const lantern=wing(-7.26,0,13.6,17,10,4,0x305874);
      lantern.corners(brass);lantern.cap(brass);
      for(const s of signs)put(-7.26,base+14*step-.11,8.7*s,13.9,.58,.72,0xff529a,LIGHT);
      break
    }
    case 'Roof club':{
      // The equipment, planting and court share one vertex-coloured mesh.
      // A rim around the western mechanical storey carries the wind screens.
      for(const s of signs){
        put(0,base-.31,s*14.1,31.6,.73,.33,ivory,STONE);
        put(s*15.75,base-.31,0,.33,.73,28.2,ivory,STONE)
      }
      break
    }
    case 'Pacific':{
      // Sail-shaped profile on a five-storey white podium. The tall slab
      // steps in twice. Recesses between the piers face the plaza.
      const lobby=wing(0,0,26.6,24,0,5,0x305265);
      lobby.ledges(ivory,1,.98);
      lobby.corners(ivory,.74);lobby.terrace('z',2,2,ivory);
      lobby.cap(ivory,false);
      const sail=wing(5.1,-3.3,15.3,16.6,5,6,0x23576b);
      sail.fins('x',[-.49,-.439,.439,.49],ivory,.49,.92);
      sail.fins('z',[-.46,.27,.31,.35],silver,.32);
      sail.ledges(silver,3);sail.terrace('x',1,2,ivory,0,.66);sail.cap(ivory,false);
      const crown=wing(6.2,-3.5,12.6,15.3,11,2,0x245362);
      crown.corners(ivory,.91);crown.cap(ivory);
      // Put the service core at the back and use the exposed podium roof
      // as a planted terrace overlooking the avenue.
      put(7.53,base+20.31,7.11,7.49,40.68,4.62,limestone,STONE);
      for(let i=-2;i<=2;i++)put(7.53+1.46*i,base+20.31,9.5,.26,40.8,.72,bronze,ALLOY);
      for(const x of [-12.64,-7.9]){
        put(x,base+17.79,0,.62,.53,22.3,ivory,STONE);
        put(x,base+18.4,0,.39,.98,22.1,0x9cb372,GARDEN);
      }
      put(-14.203,base+17.13,0,.1,.113,23.5,0xffc980,LIGHT);
      // A timber pergola and louvres soften the exposed face of the lift core.
      for(const z of [-8.7,-2.9,2.9,8.7]){
        for(const x of [-7.15,-3.12])
          put(x,base+19.08,z,.144,3.065,.144,bronze,ALLOY);
        put(-5.135,base+20.64,z,4.42,.183,.184,brass,ALLOY);
      }
      for(let n=0;n<9;n++)put(-7.25+n*.535,base+20.78,0,.129,.162,18.6,bronze,ALLOY);
      for(let n=0;n<7;n++)
        put(3.72,base+28.8,5.18+.64*n,.36,23.51,.197,bronze,ALLOY);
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
      // Timber canopy over the west cafe with a deep blue fabric valance.
      for(const x of [-15.61,-11.88])for(const z of [-3.47,3.65])
        put(x,base+1.48,z,.154,2.91,.154,bronze,ALLOY);
      put(-13.75,base+3,0,4.72,.24,8.43,0x255579,STONE);
      for(const side of signs){
        put(-13.75+side*2.27,base+2.84,0,.17,.4,8.48,0x183e5c,STONE);
        put(-13.75,base+2.84,side*4.18,4.74,.4,.16,0x183e5c,STONE)
      }
      // The long low hotel wing leaves a view of the distant skyline.
      // Wrap dark recessed bedroom windows with white stucco spandrels.
      const plaster=0xfff5e8;
      const pier=wing(4,-1.7,13.6,20.4,0,5,0x254355);
      pier.fins('x',[-.42,.42],plaster,.83,.67,STONE);
      pier.fins('z',[-.28,-.21,.46],plaster,.62,.46,STONE);
      pier.ledges(plaster,1,.42);pier.cap(plaster);
      const quay=wing(-6.3,2.1,8.5,17,0,3,0x39474c);
      quay.corners(plaster,1.08);quay.cap(plaster,false);
      put(-7.24,base+5.11,11.52,10.62,10.22,1.64,plaster,STONE);
      // Lift tower, vertical accent and the external stair landings.
      put(-8.61,base+6.38,9.21,4.76,12.8,3.09,plaster,STONE);
      put(-10.99,base+6.16,9.62,.34,12.27,1.43,0xc78769,STONE);
      for(const side of signs)put(-11.17,base+6.17,9.6+side*.33,.141,11.87,.23,0x344758,GLAZING);
      put(-8.61,base+12.82,9.21,5.46,.28,3.74,plaster,STONE);
      for(let i=0;i<3;i++){
        const y=base+i*step;
        put(-10.69,y+.61,1.3,.68,1.41,15.54,plaster,STONE);
        put(-10.71,y+3.14,1.3,.68,.67,15.54,plaster,STONE);
        for(let j=0;j<=8;j++)put(-10.73,y+2.03,-6.04+j*1.77,.72,1.76,.684,plaster,STONE);
        for(let k=0;k<2;k++){
          const x=-11.53-k*1.09,dir=1-2*k;
          put(-12.01,y+k*1.7,5.82-dir*1.91,2.32,.26,1.26,plaster,STONE);
          for(let j=0;j<10;j++)
            put(x,y+k*1.7+(j+1)*.17,5.82+dir*(j-4.5)*.267,1.07,.22,.31,0xd7caba,STONE);
          put(x-.54,y+1.25+k*1.7,5.82,.16,1.14,3.22,plaster,STONE,0,-dir*.567);
        }
        put(-7.93,y+1.64,12.36,6.78,2.61,.14,0x243b40,GLAZING);
        put(-7.92,y+1.64,12.49,.19,2.61,.19,silver,ALLOY);
        put(-7.93,y+.08,12.93,7.22,.19,1.72,ivory,STONE);
        put(-7.93,y+.63,13.72,7.08,1.01,.126,0x376065,RAIL);
      }
      // A shaded roof bar with staggered cabanas and planted parapets.
      put(-10.33,base+10.92,.25,.39,1.02,12.96,plaster,STONE);
      put(-10.04,base+11.12,.26,.45,1.08,12.61,0x95b876,GARDEN);
      for(const z of [-4.17,.14,4.45]){
        for(const x of [-8.69,-5.94])for(const side of signs)
          put(x,base+11.91,z+side*1.53,.122,2.78,.122,silver,ALLOY);
        put(-7.32,base+13.27,z,3.59,.197,3.74,0x2d587e,STONE);
        put(-7.32,base+10.95,z,2.56,.63,1.69,0xe4cfab,STONE);
      }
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
      const tower=wing(0,0,23.8,20.4,0,7,0x264868);
      tower.ledges(silver,2,.72);tower.corners(ivory,.85);
      tower.terrace('z',2,4,ivory,-1.5,.52);
      tower.fins('x',[-.42,-.34,.34,.42],silver,.3,.56);
      tower.fins('z',[-.36,.21],ivory,.62,.58);
      tower.cap(silver,false);
      const crown=wing(-1.7,1,17,17,7,1,0x33576d);
      crown.corners(ivory);crown.ledges(silver);crown.cap(silver);
      break
    }
    case 'Mirador':{
      // Hotel rooms face the avenue behind individual balcony returns.
      // Solid bathroom cores and narrow paired windows break up the glass.
      const shell=0xfff8eb,smoke=0x2d4a54;
      const hotel=wing(-.2,-.34,18.7,23.8,0,10,smoke);
      hotel.corners(shell,.91);hotel.cap(shell,false);
      const annex=wing(11.2,1,5.1,20.4,0,8,0x344852);
      annex.fins('x',[-.44,-.19,.19,.44],shell,.76,1.03,STONE);
      annex.ledges(ivory);annex.cap(ivory,false);
      for(const z of [-10.41,2.98,10.27]){
        const depth=z===2.98?5.16:4.02;
        put(-10.12,base+17.29,z,1.66,34.62,depth,shell,STONE);
        for(const side of signs){
          put(-10.964,base+17.06,z+side*.48,.06,33.59,.564,smoke,GLAZING);
          for(let j=1;j<10;j++)
            put(-11.014,base+step*j,z+side*.48,.176,1.06,.628,ivory,STONE)
        }
      }
      for(const s of signs){
        put(-1.82,base+17.15,-.34+12*s,6.54,34.45,1.21,shell,STONE);
        for(const x of [-3.21,-2.36,-.12,.73]){
          put(x,base+17.02,-.34+12.629*s,.48,33.78,.084,smoke,GLAZING)
        }
      }
      for(let j=0;j<10;j++){
        const y=base+j*step;
        for(const [z,width] of [[-4.01,8.95],[6.95,2.81]]){
          put(-10.64,y+.05,z,2.58,.26,width,shell,STONE);
          put(-11.79,y+.657,z,.116,1.06,width-.18,0x496777,RAIL);
          put(-11.79,y+1.207,z,.149,.055,width-.16,silver,ALLOY);
          if(j%3!==1)put(-11.84,y+.43,z-.18*width,.18,.64,width*.48,0xbac88a,GARDEN)
        }
        put(-10.53,y+1.71,-5.25,2.11,3.3,.18,ivory,STONE);
        for(const s of signs){
          put(-1.82,y+.38,-.34+12.65*s,6.56,1.04,.23,shell,STONE);
          put(-7.3,y+.05,-.34+s*12.76,4.86,.245,2.04,shell,STONE);
          put(-7.3,y+.68,-.34+s*13.68,4.65,1.11,.104,smoke,RAIL)
        }
      }
      for(const z of [-4.01,6.95])put(-10.62,base+34.18,z,2.98,.35,z<0?9.42:3.27,shell,STONE);
      // Rooftop mechanical room, shaded pergola and planted parapets.
      put(2.52,base+35.67,-2.07,10.63,2.98,9.47,graphite,VENT);
      put(2.52,base+37.19,-2.07,11.02,.21,9.91,shell,STONE);
      for(const x of [-8.1,-3.43]){
        for(const z of [-7.5,6.3])put(x,base+35.67,z,.163,2.84,.163,bronze,ALLOY);
        put(x,base+36.94,-.58,.19,.21,15.54,bronze,ALLOY)
      }
      for(let j=0;j<18;j++)put(-5.76,base+37.11,-7.97+.87*j,5.73,.24,.52,ivory,STONE);
      for(const s of signs){
        put(s*9.38,base+34.91,0,.34,1.06,23.56,shell,STONE);
        put(s*9.1,base+35.04,-1.53,.64,1.29,16.45,0xb2c87f,GARDEN)
      }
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
      // Keep the north roof as a two-storey garden. Set the glazed top
      // floor away from the lane rather than walling off the west court.
      const loft=wing(0,1,20.4,20.4,0,2,0x32535c);
      loft.fins('x',[-.29,0,.29],ivory,.51,.79);
      loft.ledges(silver,1,.97);loft.corners(ivory,.98);
      loft.terrace('z',1,2,limestone);loft.cap(ivory,false);
      const suite=wing(-3,5,10.2,6.8,2,1,0x344852);
      suite.corners(silver,.32);suite.cap(ivory,false);
      for(let j=0;j<8;j++){
        const x=-8.75+j*2.5;
        put(x,base+7.83,-8.45,2.19,1.04,1.09,ivory,STONE);
        put(x,base+8.47,-8.45,1.99,.76,1.07,0xaabe82,GARDEN);
      }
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
