import {makeVenue} from './venues.mjs';
// Port Sol. Metres, right handed. +x east, -z north. Render batches and gameplay
// collision originate here. The Unreal bake uses exactly this generator.
export const HALF_X=750, HALF_Z=1000, BLOCK=125;
// Only competitors are confined to the central four blocks and perimeter
// streets. Scenery and through traffic still use the entire 3 km² city.
export const ARENA_HALF=BLOCK+15;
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
  const prop=(key,x,z,angle=0,scale=1,y=.055)=>props.push([key,x,y,z,angle,scale]);
  const pick=a=>a[Math.floor(rand()*a.length)], cell=(x,z)=>Math.floor(x/25)+Math.floor(z/25)*200;
  function solid(x,z,w,d,h,b=0){
    let s={l:x-w/2,r:x+w/2,t:z-d/2,f:z+d/2,h,b};solids.push(s);
    for(let i=Math.floor(s.l/25);i<=Math.floor(s.r/25);i++)for(let j=Math.floor(s.t/25);j<=Math.floor(s.f/25);j++){
      let k=i+j*200;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(s)
    }
    return s
  }
  function street(key,x,z,r,h,modelX=x,modelZ=z){
    const b=solid(x,z,r,r,h);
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
  function wall(x,z,w,h,d,c,m=0){box(x,h/2,z,w,h,d,c,m);solid(x,z,w,d,h)}
  const white='eee7d6', charcoal='293540', coral='f45d49',aqua='16d9ba', gold='ffb83e';
  function palm(x,z){palms.push([x,z,7+rand()*5,rand()*6.28]);solid(x,z,.43,.43,6)}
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
  box(0,-.25,0,1500,.5,2000,'6a6870',1);
  box(0,-2.6,0,6600,1,6600,'2398ad',8);
  box(0,-.54,1030,1620,.5,60,'e4c897');
  const brands=['SOL  /  24','FIERO','MAR AZUL','HELIOS','CINEMA','RÍO CLUB','LOOP','MIRAGE','TIDELINE','OASIS'];
  for(let i=-6;i<6;i++)for(let j=-8;j<8;j++){
    const u=i*125,v=j*125,x=u+62.5,z=v+62.5,core=Math.abs(x)<70&&Math.abs(z)<70;
    const yard=x< -320, beach=z>660,green=rand()<.095||(i===0&&j===-1);
    box(x,0,z,104,.11,104,'c4bcaf',2);
    if(green)plaza(x,z,core);
    else{
      for(let sx of [-1,1])for(let sz of [-1,1]){
        let w=30+rand()*9,d=28+rand()*10;
        let h=5+3.4*Math.floor(2+rand()*(beach?5:yard?3:Math.max(4,25-Math.hypot(x,z)*.031)));
        if(core)h=sx===1&&sz===1?76:10+Math.round(rand()*10);
        building(x+sx*23,z+sz*23,w,d,h,Math.floor(rand()*3),pick(brands));
      }
      wall(x-2,z-12,3.6,1.1,3,'ce7851');wall(x+3,z+11,3,1.45,2.2,'506876');
      if(i%2===0&&j%2===0)pads.push([x,z,0]);
    }
    // Dropped kerbs, street props and curbside palms leave the streets navigable.
    for(let s of [-1,1]){
      palm(x+s*44,z-43);palm(x+s*44,z+43);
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
        if(green)solid(x+s*36,z+t*34,.57,.57,5);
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
          prop('oak',x+s*36,z+j*34,6*decoration(),1.34);
          prop('pink',x+s*21,z+j*24,6*decoration(),1.3,1.03)
        }
        for(let t of [-1,1]){
          const a=x+s*50.62,b=z+t*50.62;
          box(a,2.58,b,.127,5.1,.127,'384047',7);
          prop('signal',a+s*.194,b,s*Math.PI/2,1,4.07);
          prop('signal',a,b+t*.194,t<0?Math.PI:0,1,4.07);
          if(s===1)box(x, .071,z+t*51.87,103,.105,.24,'d3cfc4',7);
          if(t===1)box(x+s*51.87,.071,z,.24,.105,103,'d3cfc4',7);
        }
      }
    }
    if(render){
      prop('cover',u+3.8,v+4.8,0,1,-.022);
      prop('cover',u+65,v-2.72,0,1,-.022);
      for(let axis of [0,1]){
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
  cars.push([7.8,9,-.1,10],[-7.8,9,.1,9],[-7.8,15,.09,11],[7.8,15,-.09,12],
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
  refills.push([5.1,11.8,0],[-5.1,-12,0],[28,5.6,0],[-28,-5.6,0],
    [-5.2,47,0],[5.2,-47,0],[5,88,0],[-5,-88,0]);
  for(const v of venues)items.push([v.x,v.z,.07,v.loot]);
  const world={venues,roomBoxes,boxes,solids,palms,props,signs,cars,items,refills,spawns,pads,covers:[],
    furniture,streetKeys,knocked:new Map(),
    near(x,z,r=3){
      let list=near(x,z,r);
      if(world.knocked.size)list=[...list].filter(b=>b.street===undefined||!world.knocked.has(b.street));
      if(!world.covers.length)return list;
      return [...list,...world.covers.filter(s=>s.r>=x-r&&s.l<=x+r&&s.f>=z-r&&s.t<=z+r)]
    }
  };
  return world
}
