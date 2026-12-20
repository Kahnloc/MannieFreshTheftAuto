// East edge of the plaza. The street runs along +X, the two nearest
// original low walls are centred on z = -54.5 and -70.5. Keep the full
// east-west crossing and the space between the bar and the colonnade.
export const salons=[
  {x:100,z:-47.85,half:8.4,r:4.92,tiers:3,bar:-54.5},
  {x:100,z:-77.15,half:8.4,r:4.92,tiers:4,bar:-70.5}
];
export const floorPitch=3.62,first=5.61,canopy=6.02;
// The two recessed display windows flank a walk-through passage. Keep
// the rear approach between the central pier and the shorter return.
export function clubWindows({x,z,bar}){
  const side=Math.sign(bar-z);
  return [[.34,5.54,side],[2.18,7.99,-side]].map(([from,to,s])=>({
    x:x-3.38,z:z+s*(from+to)*.5,width:1.48,length:to-from
  }))
}
export function arcadePlan(solid,props,palms,render){
  function slab(x,z,half,r,b,t){
    solid(x,z,2*r,2*half,t,b);
    // Short bands at both ends allow players to take the rounded corner
    // in flight. Use the same metre coordinates as the mesh generator.
    for(let i=0;i<16;i++){
      const q=r*(i+.5)/16,w=2*Math.sqrt(r*r-q*q);
      for(const sign of [-1,1])solid(x,z+sign*(half+q),w,r/16,t,b);
    }
  }
  for(const {x,z,r,half,tiers,bar} of salons){
    slab(x,z,half,canopy,4.62,first);
    slab(x,z,half,r+.16,first,first+tiers*floorPitch+.69);
    for(const dz of [-half,0,half]){
      solid(x+3.38,z+dz,.78,.78,4.62);
      if(Math.abs(z+dz-bar)>3)solid(x-3.38,z+dz,.78,.78,4.62);
    }
    // The service cabinets rise from the back of the existing low walls.
    solid(97.08,bar,1.02,2.2,4.62,1.5);
    for(const w of clubWindows({x,z,bar}))solid(w.x,w.z,w.width,w.length,4.62,0);
  }
  if(!render)return;
  // Retain occupied ground and the map generator's RNG sequence.
  for(let i=props.length-1;i>=0;i--){
    const [kind,x,,z,a,s]=props[i];
    if(kind!=='oak'||(x!==110.05&&x!==139.95)||(z!==-46.5&&z!==-79.5))continue;
    palms.push([x,z,10.28+2.24*s,a]);
    props.splice(i,1);
  }
}
