// Ground floors in the three lots bordering the central crossing. Metres, Y up.
// Local furniture axes are in the same orientation as the city; +/- facing
// tells the artist which side of a divider, desk or sofa faces the public.
export function makeVenue(x,z,w,d){
  const id=z<0?'hotel':x<0?'rio':'gallery';
  const [name,tint,loot]={
    hotel:['Tideline Hotel','e9b368',4],
    rio:['Río Club','ff7591',2],
    gallery:['Helios Gallery','62e6e2',7]
  }[id];
  const parts=[],doors=[],goals=[],bays=[];
  const add=(type,u,v,W,D,h,b=0,face=1)=>parts.push({type,x:x+u,z:z+v,w:W,d:D,h,b,face});
  // Walk-through portal, flanked by a pair of deep open bays on vaultable sills.
  // The side piers continue right down to grade so the corners are safe cover.
  for(const axis of [0,1])for(const s of [-1,1]){
    const l=(axis?d:w)/2,r=(axis?w:d)/2;
    const rail=(type,u,len,h,b=0)=>add(type,axis?s*(r-.25):u,axis?u:s*(r-.25),axis?.5:len,axis?len:.5,h,b,s);
    const anchor=(u=0)=>({x:x+(axis?s*r:u),z:z+(axis?u:s*r),nx:axis?s:0,nz:axis?0:s});
    doors.push(anchor());
    rail('lintel',0,l*2-(axis?1:0),4.4,3.32);
    for(const t of [-1,1]){
      rail('jamb',3.48*t,1.96,3.32);
      rail('sill',7.25*t,5.58,1.03);
      bays.push(anchor(7.25*t));
      const end=l-(axis?.5:0);
      rail('return',(end+10.04)*.5*t,end-10.04,3.32);
    }
  }
  // Side suites have a street-side route via a window and two routes
  // connecting to the main room. Frames and the wall above are solid.
  const suite=(u,start,end,opening)=>{
    const sign=Math.sign(end-start),span=Math.abs(end-start);
    const fore=Math.abs(opening-start)-1.64,aft=span-fore-3.28;
    add('divider',u,start+sign*fore/2,.36,fore,4.4);
    add('divider',u,end-sign*aft/2,.36,aft,4.4);
    add('transom',u,opening,.36,3.28,4.4,2.92)
  };
  const goal=(u,v)=>goals.push({x:x+u,z:z+v});
  // Anchor points mark traversable lanes, never special spawn or aim locations.
  goal(0,0);
  for(const s of [-1,1]){
    goal(s*11.75,0);goal(0,s*10.9);
  }
  if(id==='hotel'){
    add('desk',0,-4.3,8,1.55,1.24);
    add('feature',0,-7.95,9.3,.58,4.4);
    add('lift',-11.9,-9,6.3,.75,4.4);
    add('lift',11.9,-9,6.3,.75,4.4);
    for(const s of [-1,1]){
      add('pier',s*7,-5.65,1.24,1.24,4.4);
      add('pier',s*7,5.65,1.24,1.24,4.4);
      add('screen',s*10,6,4.8,.43,3.52);
      add('sofa',s*10,4.96,4.44,1.28,1.12,0,-1);
      add('table',s*10,2.95,2.7,1.1,.59);
      add('planter',s*4.7,3.2,2.94,1.22,1.18);
      suite(s*7,6.25,d/2-2.36,9.99);
      add('divider',s*(w/2-1.29),6,1.58,.43,4.4);
      add('bench',s*13.22,12.23,4.05,1.25,.78);
      add('planter',s*11,-3.8,4.04,1.3,1.37);
      goal(s*11.7,-6.6);goal(s*12,10);
    }
  }else if(id==='rio'){
    add('bar',0,5.42,10.4,1.6,1.29,0,-1);
    add('feature',0,8.65,10.2,.68,4.4,0,-1);
    add('stage',0,-6.3,9.8,4.4,.36,0);
    add('booth',0,-6.1,4.35,1.55,1.59,0,1);
    for(const s of [-1,1]){
      add('stack',s*4,-6.4,1.44,1.32,2.77,.36);
      add('pier',s*7.4,3.8,1.23,1.23,4.4);
      add('screen',s*8.1,-4,1.17,5.9,3.48);
      add('sofa',s*11.95,8.1,5.5,1.35,1.46,0,-1);
      add('screen',s*11.95,9.1,6,.5,3.22);
      add('table',s*11.95,5.7,3.82,1.1,.76);
      add('sofa',s*11.95,-8.9,5.5,1.35,1.46);
      add('table',s*11.95,-6.45,3.82,1.1,.76);
      add('planter',s*6.1,.25,1.48,2.82,1.08);
      suite(s*5.84,8.68,d/2-.5,12.47);
      add('divider',s*6.57,9.1,1.2,.5,4.4);
      add('sofa',s*11.86,10.09,5.5,1.35,1.46);
      add('table',s*11.95,12.46,3.82,1.1,.76);
      goal(s*12,-3);goal(s*12,3.2);goal(s*9,13.7);
    }
  }else{
    add('feature',-4,-5.6,7.2,.54,4.4);
    add('feature',4,5.6,7.2,.54,4.4,0,-1);
    for(const s of [-1,1]){
      add('art',s*11,-s*4.05,7,.46,3.48,0,s);
      add('art',s*6.64,s*10.6,8,.46,3.48,0,-s);
      add('art',s*9.6,s*4.4,.45,5.38,3.83);
      add('pier',s*12.1,s*8.4,1.48,1.48,4.4);
      add('bench',s*12.3,-s*1.45,4.16,1.06,.69);
      add('plinth',-s*4.75,s*1.65,2.78,2.78,1.36);
      add('planter',s*13.5,s*4,2.86,1.12,1.24);
      suite(s*4.65,-s*4.05,-s*(d/2-.5),-s*9.25);
      add('divider',s*(w/2-1.07),-s*4.05,1.14,.46,4.4);
      add('plinth',s*12.7,-s*11.78,2,2,1.04);
      goal(s*11,-s*8);goal(s*6.2,s*8);
    }
  }
  return {id,name,tint,loot,x,z,w,d,doors,bays,parts,goals}
}

export function venueAt(venues,x,z,margin=0){
  return venues?.find(v=>Math.abs(v.x-x)<v.w*.5+margin&&Math.abs(v.z-z)<v.d*.5+margin)
}
