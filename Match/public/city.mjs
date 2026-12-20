import {makeVenue,tidelineRoof} from './venues.mjs';
import {pavilionSolids} from './pavilion-plan.mjs';
import {avenueLayout} from './avenue-plan.mjs';
import {arcadePlan} from './esplanade-plan.mjs';
import {quayPalms} from './quay-plan.mjs';
import {isInlet,roadDeck,causeways} from './east-bay.mjs';
import {cutDeck,quayEnds,quayPosition,estuaryRoutes,overWater} from './estuary.mjs';
import {court,parkingCourt} from './parking-court.mjs';
// Port Sol. Metres, right handed. +x east, -z north. Render batches and gameplay
// collision originate here. The Unreal bake uses exactly this generator.
export const HALF_X=750, HALF_Z=1000, BLOCK=125;
// Only competitors are confined to the central four blocks and perimeter
// streets. Scenery and through traffic still use the entire 3 km² city.
export const ARENA_HALF=BLOCK+15;
// Distribute real through traffic along the entire avenue. Filling just
// the four playable blocks would empty the street after one green light.
// Add to the end of the fleet to preserve existing IDs and paint variants.
function avenueTraffic(cars,spawns){
  const rand=rng(78151),types=[0,1,2,4,6,9,6,0,2,5,1,10,3,7,9,0,6,12];
  function place(east,dir,along,t,speed){
    const across=dir*2.65;
    const [x,z,a]=east?[along,across,dir*Math.PI/2]:[across,along,dir>0?0:Math.PI];
    if(cars.some(c=>Math.abs(c[east?1:0]-across)<4.5&&Math.abs(c[east?0:1]-along)<13))return;
    if(spawns.some(p=>(p[0]-x)**2+(p[1]-z)**2<5**2))return;
    cars.push([x,z,a,t,speed]);
  }
  // Alternating queues on the two approaches. Leave the center crossing
  // and the guaranteed vehicle bays clear when a room starts.
  place(false,-1,-18.5,1,10.1);
  place(false,1,-25,9,11.7);
  place(false,-1,-40.5,2,11.3);
  place(false,1,28,0,11.1);
  for(const east of [false,true])for(const dir of [-1,1]){
    const blocks=(east?HALF_X:HALF_Z)/BLOCK;
    for(let block=-blocks;block<blocks;block++){
      const count=east?2:3+(rand()<.39?1:0);
      for(let i=0;i<count;i++){
        const along=block*BLOCK+16+(i+.16+.68*rand())*(BLOCK-32)/count;
        place(east,dir,along,types[Math.floor(rand()*types.length)],9.7+rand()*3.3);
      }
    }
  }
}
// Carry traffic through the four perimeter streets. Seed the whole route,
// including the approach beyond the playable area, so the avenue refills
// after each green. Leave the parking bays, crosswalks and spawn lanes free.
function perimeterTraffic(cars,spawns){
  const random=rng(831920),mix=[6,1,0,9,2,4,0,6,10,5,6,1,3,0,2,9,7,12];
  for(const east of [false,true])for(const line of [-BLOCK,BLOCK]){
    const limit=east?HALF_X:HALF_Z;
    for(const dir of [-1,1])for(let start=-limit;start<limit;start+=BLOCK){
      const across=line+dir*2.65;
      const flow=!east&&line===-BLOCK?3:2;
      const count=flow+Number(random()<.35);
      for(let i=0;i<count;i++){
        const along=start+17+(i+.12+.76*random())*(BLOCK-34)/count;
        const [x,z,a]=east?[along,across,dir*Math.PI/2]:[across,along,dir>0?0:Math.PI];
        if(cars.some(c=>Math.abs(c[east?1:0]-across)<4.6&&Math.abs(c[east?0:1]-along)<14))continue;
        if(spawns.some(p=>(p[0]-x)**2+(p[1]-z)**2<36))continue;
        cars.push([x,z,a,mix[Math.floor(random()*mix.length)],9.6+random()*3.4]);
      }
    }
  }
}
// Short stays outside the beach clubs and opposite the rescue station.
// These are ordinary, unoccupied cars in the outside lanes. Keep the
// building entrances, pedestrian crossing and inner traffic lanes open.
export const beachParking=[
  [132.91,-58.45,.045,9],[117.65,-40.65,.055,0],
  [117.24,-53.83,2.64,12],[117.40,-57.25,2.76,11],
  [117.54,-82.26,Math.PI-.037,6],[132.68,-88.61,-.028,3],
  [117.84,-98.23,Math.PI+.014,1],[132.54,-22.68,.031,7]
];

function beachTraffic(cars,spawns){
  for(const spot of beachParking)cars.push([...spot]);
  // Fill the longest headways first. Seed the entire north-south loop
  // so the line does not disappear when the first wave reaches the lights.
  // Draw from a local stream so old vehicle IDs and the city never shift.
  const random=rng(584273),types=[1,6,9,3,0,2,5,10,0,9,12,4,6,1];
  for(const dir of [-1,1]){
    const x=BLOCK+dir*2.65;
    for(let z0=-HALF_Z;z0<HALF_Z;z0+=BLOCK){
      let at=0,gap=0;
      for(let j=19;j<=BLOCK-19;j+=2){
        const z=z0+j;
        if(spawns.some(p=>(p[0]-x)**2+(p[1]-z)**2<36))continue;
        let room=BLOCK;
        for(const c of cars)if(Math.abs(c[0]-x)<4.6)room=Math.min(room,Math.abs(c[1]-z));
        if(room>gap){gap=room;at=z}
      }
      if(gap<15)continue;
      const t=types[Math.floor(random()*types.length)];
      cars.push([x,at,dir>0?0:Math.PI,t,10.1+2.55*random()]);
    }
  }
}

export const inArena=(x,z,rx=0,rz=rx)=>Math.abs(x)<=ARENA_HALF-rx&&Math.abs(z)<=ARENA_HALF-rz;
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function district(x,z){
  if(z>660)return 'South Strand';
  if(z< -610)return 'North Heights';
  if(x< -320)return 'Cobalt Yard';
  if(x>320)return 'Palm Keys';
  return Math.abs(z)<150 && Math.abs(x)<150?'Sol Plaza':'Glass Mile';
}
export function rng(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
export const fleet=[
  // brand, art, top speed, acceleration, turn, width, length, height, durability
  ['Strada GT','v0',55,13,1.8,1.92,4.55,1.44,540],
  ['Mesa 4x4','v1',42,10,1.56,2.12,4.9,1.94,780],
  ['City Cab','v2',45,11,1.8,1.9,4.6,1.66,600],
  ['Vector R','v3',64,16,2,1.96,4.55,1.28,450],
  ['Outrider','v4',39,9,1.43,2.2,5.3,2.1,900],
  ['Relay','v5',36,8,1.54,2.14,5.2,2.36,930],
  ['Zip Sport','v6',49,12,2.08,1.82,4.1,1.52,495],
  ['Velo 900','bike',61,17,2.35,.78,2.12,1.18,300],
  ['Drifter','bike',49,14,2.65,.86,2.35,1.11,375],
  ['Mercedes-Benz 190 E Evo II','v9',61,12.8,1.93,1.72,4.55,1.34,615],
  ['Ferrari 348 TB','v10',69,15.9,1.91,1.894,4.23,1.17,486],
  ['Aprilia SXV 550','bike',49,17.7,2.83,.82,2.22,1.395,300],
  ['Ducati 748','bike',66,18,2.27,.78,2.05,1.10,330]
];
// The mirrors on the SXV extend above its previous gameplay envelope.
export const collisionHeight=t=>t===11?1.25:fleet[t][7];
export const isBike=t=>fleet[t][1]==='bike';
export function city(render=false){
  const venues=[],roomBoxes=new Set(),boxes=[],solids=[],palms=[],signs=[],cars=[],items=[],spawns=[],pads=[],props=[],grid=new Map(),rand=rng(202608);
  const decoration=rng(72),furniture=[],streetKeys=new Map(),refills=[];
  function prop(key,x,z,angle=0,scale=1,y=.055){
    [x,z]=quayPosition(x,z);
    props.push([key,x,y,z,angle,scale])
  }
  const pick=a=>a[Math.floor(rand()*a.length)], cell=(x,z)=>Math.floor(x/25)+Math.floor(z/25)*200;
  function solid(x,z,w,d,h,b=0){
    [x,z]=quayPosition(x,z);
    let s={l:x-w/2,r:x+w/2,t:z-d/2,f:z+d/2,h,b};solids.push(s);
    for(let i=Math.floor(s.l/25);i<=Math.floor(s.r/25);i++)for(let j=Math.floor(s.t/25);j<=Math.floor(s.f/25);j++){
      let k=i+j*200;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(s)
    }
    return s
  }
  function street(key,x,z,r,h,modelX=x,modelZ=z){
    const b=solid(x,z,r,r,h);
    [x,z]=quayPosition(x,z);
    [modelX,modelZ]=quayPosition(modelX,modelZ);
    b.street=furniture.length;
    if(render)streetKeys.set(key+'/'+modelX+'/'+modelZ,b.street);
    furniture.push({key,x,z,threshold:{bin:2,meter:4,hydrant:9,light:12}[key]})
  }
  function near(x,z,r=3){
    const k=cell(x-r,z-r);
    if(k===cell(x+r,z+r))return grid.get(k)||[];
    const a=new Set();
    for(let i=Math.floor((x-r)/25);i<=Math.floor((x+r)/25);i++)
      for(let j=Math.floor((z-r)/25);j<=Math.floor((z+r)/25);j++)
        for(let s of grid.get(i+j*200)||[])a.add(s);
    return a;
  }
  // x, y at centre, z, width, height, depth, sRGB, material, heading (radians)
  function box(x,y,z,w,h,d,c,m=0,a=0){if(render)boxes.push([x,y,z,w,h,d,c,m,a])}
  function wall(x,z,w,h,d,c,m=0){
    solid(x,z,w,d,h);
    [x,z]=quayPosition(x,z);
    box(x,h/2,z,w,h,d,c,m)
  }
  const white='eee7d6', charcoal='293540', coral='f45d49',aqua='16d9ba', gold='ffb83e';
  function palm(x,z){palms.push([...quayPosition(x,z),7+rand()*5,rand()*6.28]);solid(x,z,.43,.43,6)}
  function plaza(x,z,core){
    box(x,.038,z,84,.064,84,core?'d7cbbb':'83a958',2);
    for(const s of [-1,1]){
      for(const t of [-1,1]){
        let u=x+s*24,v=z+t*24;
        wall(u,v,11,1.03,3.6,white);box(u,1.05,v,10.7,.15,3.3,'739444');
        palm(u,v);
        wall(x+s*12,z+t*33,1,1.12,9,charcoal);
        wall(x+s*36,z+t*8,5,1.5,2.2,coral);
      }
    }
    // Stepped plinth and illuminated gateway. The centre lane stays open.
    wall(x,z,19,.4,16,'aaa499');box(x,.48,z,16,.17,13,'466477');
    for(let s of [-1,1]){
      wall(x+s*6,z,1.7,13,2.1,'f25b38');
      box(x+s*6,6,z+1.08,.35,11,.09,'ffdd86',3);
    }
    box(x,12.3,z,14,1.6,2.13,'f25b38');solid(x,z,14,2.13,13.1,11.5);
    items.push([x,z+4,.48,core?6:8]);pads.push([x,z-5,.52]);
  }
  function building(x,z,w,d,h,style,sign){
    if(x===-39.5&&z===-39.5)h=tidelineRoof;
    // Two mid-rise blocks beyond the north perimeter. Keep the footprint,
    // storefront and random stream intact. Roof, walls and collision all
    // use the same elevation, including when generating the native map.
    if(z===-164.5&&x===-85.5)h=5+5*3.4;
    if(z===-164.5&&x===-39.5)h=5+6*3.4;
    // Only move the cinema's east wall. All four fronts, roof, sign anchors
    // and collision are derived from the same footprint below.
    if(x===-85.5&&z===39.5){x-=court.setback*.5;w-=court.setback}
    const trim=pick([white,'c8beaa','adbcbd','d68d72','e2d1c2','b8c5c6']);
    const glass=pick(['38647b','387383','3c5869','407e91','485868','496e7c']);
    const accent=pick([coral,aqua,gold,'2785a5','f18b93']);
    const venue=Math.abs(x)===39.5&&Math.abs(z)===39.5;
    if(venue){
      const room=makeVenue(x,z,w,d);
      venues.push(room);
      for(const part of room.parts){
        const {x:u,z:v,w:l,d:r,h:top,b,type}=part;
        solid(u,v,l,r,top,b);
        if(render){
          const color=({sofa:'295663',desk:'b2855b',feature:'846142',planter:'617355',screen:'645545',stack:'272734',bar:'593855',stage:'343146'})[type]||trim;
          box(u,(top+b)/2,v,l,top-b,r,color);
          roomBoxes.add(boxes.at(-1))
        }
      }
      // Keep the podium / tower pair intact for the skyline detail pass.
      box(x,4.5,z,w,.2,d,charcoal,5);
      solid(x,z,w,d,h,4.4)
    }else{
      wall(x,z,w,4.6,d,charcoal,5);
      solid(x,z,w,d,h,4.6)
    }
    box(x,(h+4.6)/2,z,w-.12,h-4.6,d-.12,style===2?trim:glass,style===2?6:4);
    box(x,4.7,z,w+.8,.36,d+.8,trim);
    box(x,h,z,w+.4,.4,d+.4,trim);
    box(x,h+.96,z,w*.42,1.8,d*.35,charcoal);
    if(h>65){
      box(x,h+3,z,w*.28,5,d*.3,glass,4);box(x,h+8,z,.22,12,.22,white);
      box(x,h+14,z,.5,.5,.5,coral,3)
    }
    // Vertical fins and continuous balcony or spandrel bands.
    if(render){
      for(let y=7.9;y<h-.2;y+=style===1?6.8:3.4){
        box(x,y,z,w+.24,style===0?.14:.32,d+.24,style===2?trim:style===1?charcoal:glass,7);
        if(style===2)for(let s of [-1,1]){
          box(x,y,z+s*(d/2+.51),w*.65,.19,1.22,trim,7);
          box(x,y+.64,z+s*(d/2+1.04),w*.65,1,.09,glass,7);
          box(x,y+1.15,z+s*(d/2+1.04),w*.65,.052,.11,'bac3bd',7)
        }
      }
      if(h>28&&style!==2){
        box(x-w*.11,h+1,z,w*.71,2,d*.68,trim);
        box(x-w*.11,h+2.7,z,w*.61,1.6,d*.53,glass,4);
        for(let k=-2;k<3;k++)box(x+k*2.5,h+1,z+d*.39,1.98,1.4,2,'899092',7)
      }
      for(let side of [-1,1]){
        for(let s of [-1,1])box(x+side*(w*.5-.18),h/2,z+s*(d*.5-.18),.66,h,.66,style===1?charcoal:trim);
        if(venue)continue;
        if(style===1){
          box(x+w*.21*side,h/2,z,.43,h,d+.41,trim);
          box(x,h/2,z+d*.21*side,w+.41,h,.43,trim)
        }
        box(x,2.25,z+side*(d*.5-1),w+.3,4.5,.52,trim);
        box(x,3.28,z+side*(d*.5+.6),w*.74,.15,1.55,accent,7);
        box(x,3.28,z+side*(d*.5+1.37),w*.74,.24,.09,charcoal,7);
        box(x+side*(w*.5+.32),3.56,z,.85,.14,d*.9,trim,7);
        for(let j=-2;j<=2;j++){
          box(x+j*w/6,1.72,z+side*(d*.5+.04),.18,3.43,.22,trim,7);
          box(x+side*(w*.5+.04),1.72,z+j*d/6,.23,3.45,.19,trim,7)
        }
      }
      if(sign&&!venue){
        // Reserve the three entrance names for accessible buildings downtown.
        if(Math.abs(x)<200&&Math.abs(z)<200)sign=({'TIDELINE':'LOOP','RÍO CLUB':'FIERO','HELIOS':'OASIS'})[sign]||sign;
        signs.push([x,3.94,z+Math.sign(z%125-62.5*Math.sign(z))* (d/2+.16),Math.min(w*.69,14),1.15,
          z%125>62.5*Math.sign(z)?0:Math.PI,sign,accent]);
        const side=x%125>62.5*Math.sign(x)?1:-1;
        signs.push([x+side*(w/2+.12),4.1,z,10,.88,side*Math.PI/2,sign,accent])
      }
    }
  }
  const deck=cutDeck(box);
  if(render){roadDeck(deck);quayEnds(box)}
  box(0,-2.6,0,6600,1,6600,'2398ad',8);
  box(0,-.54,1030,1620,.5,60,'e4c897');
  const brands=['SOL  /  24','FIERO','MAR AZUL','HELIOS','CINEMA','RÍO CLUB','LOOP','MIRAGE','TIDELINE','OASIS'];
  for(let i=-6;i<6;i++)for(let j=-8;j<8;j++){
    const u=i*125,v=j*125,x=u+62.5,z=v+62.5,core=Math.abs(x)<70&&Math.abs(z)<70;
    const yard=x< -320, beach=z>660,green=rand()<.095||(i===0&&j===-1);
    const inlet=isInlet(x,z);
    if(inlet){if(render)causeways(deck,x,z)}
    else box(x,0,z,104,.11,104,'c4bcaf',2);
    if(green){
      if(!inlet)plaza(x,z,core);
      else{
        // Preserve the four former planter palms' draws, so no downstream
        // lot, live car or supply changes with the shoreline.
        for(let n=0;n<8;n++)rand();
        items.push([x,z+48,.08,8]);pads.push([x-13,z+48,.06]);
      }
    }
    else{
      for(let sx of [-1,1])for(let sz of [-1,1]){
        let w=30+rand()*9,d=28+rand()*10;
        let h=5+3.4*Math.floor(2+rand()*(beach?5:yard?3:Math.max(4,25-Math.hypot(x,z)*.031)));
        if(core)h=sx===1&&sz===1?76:10+Math.round(rand()*10);
        const style=Math.floor(rand()*3),sign=pick(brands);
        if(inlet){rand();rand();rand()}
        else building(x+sx*23,z+sz*23,w,d,h,style,sign);
      }
      const bed=x===-62.5&&z===62.5?court.bed:[x-2,z-12];
      if(!inlet){
        wall(...bed,3.6,1.1,3,'ce7851');wall(x+3,z+11,3,1.45,2.2,'506876');
      }
      if(i%2===0&&j%2===0)pads.push(inlet?[x-13,z+48,.06]:[x,z,0]);
    }
    // Dropped kerbs, street props and curbside palms leave the streets navigable.
    for(let s of [-1,1]){
      const verge=inlet?46:44;
      palm(x+s*verge,z-43);palm(x+s*verge,z+43);
      if(core||beach)palm(x+s*45,z);
      for(let k of [-28,24]){
        wall(x+k,z+s*47,5.4,.93,1.4,'ebe2cf');
        if(render){
          for(let off of [-1.25,1.25])prop('hedge',x+k+off,z+s*47,0,.98,.87);
          prop('pink',x+k+.27,z+s*47,decoration()*6,.82,1.08)
        }
      }
      // Major street furniture provides real cover. Keep the same spatial
      // index on the server, the predicting browser and the native bake.
      street('light',x+s*50.58,z+s*28,.23,6.9,x+s*51.73,z+s*28);
      street('light',x+s*22,z-s*50.58,.23,6.9,x+s*22,z-s*51.73);
      street('bin',x+s*48,z+s*31,.53,1.04);
      street('hydrant',x+s*49,z-s*41,.32,.81);
      for(const j of [-30,-11,10,29])street('meter',x+s*51.18,z-j,.22,1.34);
      solid(x-s*10,z+s*49,4.49,1.57,2.93);
      for(let j of [-17,16])solid(x+s*47.55,z+j,.44,.44,4.2);
      solid(x+s*36,z+s*47,.43,.43,4.2);
      for(let t of [-1,1]){
        solid(x+s*50.62,z+t*50.62,.135,.135,5.1);
        if(green&&!inlet)solid(x+s*36,z+t*34,.57,.57,5);
      }
      if(render){
        prop('light',x+s*51.73,z+s*28,s*Math.PI/2);
        prop('light',x+s*22,z-s*51.73,s>0?Math.PI:0);
        prop('bin',x+s*48,z+s*31);
        prop('hydrant',x+s*49,z-s*41);
        prop('shelter',x-s*10,z+s*49,s>0?0:Math.PI);
        for(let j of [-30,-11,10,29])prop('meter',x+s*51.18,z-j,s*Math.PI/2);
        for(let j of [-17,16])prop('oak',x+s*47.55,z+j,6*decoration(),.86+.35*decoration());
        prop('oak',x+s*36,z+s*47,6*decoration(),.85+.28*decoration());
        if(green)for(let j of [-1,1]){
          const angle=6*decoration();
          if(!inlet){
            prop('oak',x+s*36,z+j*34,angle,1.34);
            prop('pink',x+s*21,z+j*24,6*decoration(),1.3,1.03)
          }else decoration()
        }
        for(let t of [-1,1]){
          const a=x+s*50.62,b=z+t*50.62;
          box(a,2.58,b,.127,5.1,.127,'384047',7);
          prop('signal',a+s*.194,b,s*Math.PI/2,1,4.07);
          prop('signal',a,b+t*.194,t<0?Math.PI:0,1,4.07);
          if(s===1)deck(x, .071,z+t*51.87,103,.105,.24,'d3cfc4',7);
          if(t===1)deck(x+s*51.87,.071,z,.24,.105,103,'d3cfc4',7);
        }
      }
    }
    if(render){
      prop('cover',u+3.8,v+4.8,0,1,-.022);
      prop('cover',u+65,v-2.72,0,1,-.022);
      for(let axis of [0,1]){
        if(axis?overWater(u,z):overWater(x,v))continue;
        const mark=(a,b,w,d,c)=>box(u+(axis?b:a),.023,v+(axis?a:b),axis?d:w,.025,axis?w:d,c,7);
        for(let sign of [-1,1]){
          mark(62.5,sign*.19,98,.115,'f3b138');
          mark(62.5,sign*9.94,99,.17,white);
          for(let n=0;n<10;n++)mark(17+10*n,sign*4.9,4,.12,white);
        }
        for(let n=-6;n<=6;n++)mark(11.8,1.43*n,3.1,.65,white);
        for(let n=-6;n<=6;n++)mark(113.2,1.43*n,3.1,.65,white);
      }
    }
    if(core||rand()<.55){
      cars.push([u+8.1,v+30,0,Math.floor(rand()*fleet.length)]);
      if(core||rand()<.31)cars.push([u+75,v+(j===-8?7.9:-7.9),Math.PI/2,Math.floor(rand()*fleet.length)]);
    }
    items.push([x,v+13,.08,Math.floor(rand()*11)]);
    if(core||rand()<.45)items.push([u+13,z,.08,Math.floor(rand()*11)]);
    if(core)items.push([x,v+111,.08,Math.floor(rand()*11)]);
    // One per block, by the sidewalk. No extra calls to the city RNG.
    refills.push([x+49,z+((i+j)%2?22:-22),.06]);
    if(core)refills.push([x-49,z-23,.06],[x-19,z+49,.06]);
  }
  for(const s of [-1,1]){
    wall(s*749.65,0,.65,1.5,2000,white);wall(0,s*999.65,1500,1.5,.65,white);
  }
  // Central concourse. These guaranteed spawns make small parties viable.
  // Show both profiles in the first approach and leave the centre lane clear.
  cars.push([7.8,9,-.1,10],[-6.68,7.85,.17,9],[-7.8,15,.09,11],[7.8,15,-.09,12],
    [7.8,-22,0,3],[-7.9,-19,Math.PI,7],[17,8,-Math.PI/2,0],[-19,-8,Math.PI/2,8],[8,-43,0,1]);
  // Right-hand lanes, away from parking strips. The fourth field after type
  // carries the traffic cruise speed. The seed also drives both client maps.
  for(let axis of [0,1]){
    const rows=axis?7:5,len=axis?750:1000;
    for(let line=-rows;line<=rows;line++)for(let dir of [-1,1]){
      const count=Math.abs(line)<=1?6:3;
      for(let slot=0;slot<count;slot++){
        let along=-len+(slot+.25+rand()*.5)*2*len/count;
        if(line===0&&slot===count/2)along=axis?53+dir*9:41-dir*11;
        if(line===0&&slot===count/2-1)along=axis?-34+dir*10:-61-dir*7;
        const across=line*125+dir*2.65;
        const [x,z,a]=axis?[along,across,dir>0?Math.PI/2:-Math.PI/2]:[across,along,dir>0?0:Math.PI];
        if(Math.abs(x)<9&&Math.abs(z)<22)continue;
        if(cars.some(c=>Math.hypot(c[0]-x,c[1]-z)<6))continue;
        cars.push([x,z,a,Math.floor(rand()*fleet.length),9+rand()*5]);
      }
    }
  }
  items.push([2,5,0,1],[-4,-6,0,3],[10,-11,0,5],[-10,12,0,8],[5,-29,0,2],[-23,4,0,9],[23,-4,0,10],[-1.8,13.35,0,6]);
  for(let [x,z] of [[0,15],[-3,-35],[45,2],[-54,-3],[1,65],[0,-94],[90,-4],[-96,4],[14,40],[-15,70],[75,-14],[-64,14],[13,-62],[-14,-87],[6,105],[99,14]])
    spawns.push([x,z]);
  avenueTraffic(cars,spawns);
  parkingCourt(cars,palms,solid);
  perimeterTraffic(cars,spawns);
  beachTraffic(cars,spawns);
  const detours=estuaryRoutes(cars);
  for(const list of [items,pads,refills])for(const p of list){
    const [x,z]=quayPosition(p[0],p[1],true);
    if(x!==p[0]||z!==p[1]){
      p[0]=Math.round(x*10000)/10000;p[1]=Math.round(z*10000)/10000;
    }
  }
  refills.push([5.1,11.8,0],[-5.1,-12,0],[28,5.6,0],[-28,-5.6,0],
    [-5.2,47,0],[5.2,-47,0],[5,88,0],[-5,-88,0]);
  for(const v of venues)items.push([v.x,v.z,.07,v.loot]);
  // South Strand breakwaters and quay. These trees are on the far side
  // of the beach, outside the match. Preserve traffic and gameplay seeds.
  if(render){
    const grove=rng(65711);
    const tree=(x,z)=>palms.push([x,z,8.8+grove()*5.4,grove()*6.28]);
    for(const side of [-1,1]){
      for(let i=0;i<52;i++){
        const a=i*2*Math.PI/52;
        const x=(36+grove()*12)*Math.cos(a),z=(85+grove()*14)*Math.sin(a);
        if(Math.abs(x)>11&&z<80)tree(side*267+x,1143+z);
      }
    }
    for(let i=0;i<16;i++){
      const a=(i-7.5)*.185;
      if(i>=3)tree(67+61*Math.sin(a),1144+42*Math.cos(a));
      else tree(-4.15+i*6.41,1168.22);
    }
    for(let i=0;i<57;i++)tree(i*11.6-326,1053+grove()*4);
    // New hotel forecourt. Keep trees off the launch channel and steps.
    for(let i=-3;i<=3;i++){
      tree(184+i*11.2,1118.48);
      if(Math.abs(i)>1)tree(187.06+i*11.2,1118.34)
    }
    for(let i=0;i<5;i++)tree(-4.14,1124+i*8.91);
    palms.push(...quayPalms(rng(89526)));
    // On the seaward side of the boundary. Keep a gap in the canopy at
    // each rescue station and avoid changing the city's random sequence.
    const coast=rng(228714);
    for(const z of [-207,-197,-185,-163,-155,-94,-86,-76.5,-48,-34,-28,
                     28,32,52,63,73,88,95]){
      palms.push([141.12+.73*coast(),z,8.65+coast()*4.26,coast()*6.28])
    }
  }
  avenueLayout(render,solid,palms,props);
  pavilionSolids(solid);
  arcadePlan(solid,props,palms,render);
  const world={venues,roomBoxes,boxes,solids,palms,props,signs,cars,items,refills,spawns,pads,covers:[],
    furniture,streetKeys,detours,knocked:new Map(),
    near(x,z,r=3){
      let list=near(x,z,r);
      if(world.knocked.size)list=[...list].filter(b=>b.street===undefined||!world.knocked.has(b.street));
      if(!world.covers.length)return list;
      return [...list,...world.covers.filter(s=>s.r>=x-r&&s.l<=x+r&&s.f>=z-r&&s.t<=z+r)]
    }
  };
  return world
}
