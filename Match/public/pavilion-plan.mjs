// Sol Plaza east walk. The open sides carry the pedestrian route through
// the building. Positions are metres, independent of rendering quality.
export const pavilion={
  x:17.38,z:-32.88,radius:4.98,half:5.09,base:4.68,top:5.91,
  columns:[-26.84,-32.88,-38.92],support:18.91
};
// Shallow reflecting pool on the garden side of the café. Continuous
// coping and submerged stone bed can both be crossed with a normal jump.
export const poolCourt={x:25.88,z:-17.74,w:10.36,d:7.12,edge:.39,bed:.48,lip:.736};
export function courtFootprints(solid){
  const {x,z,w,d,edge:e,bed,lip}=poolCourt;
  solid(x,z,w,d,bed);
  for(const s of [-1,1]){
    solid(x+s*(w-e)/2,z,e,d,lip,bed);
    solid(x,z+s*(d-e)/2,w-2*e,e,lip,bed);
  }
}

// Keep the two thresholds open to the plaza. Seats, tables and counter are
// low cover. The rest of the bay between counter and shelves is walkable.
const center=pavilion.z;
export const cafe={
  counter:[19.84,center,.72,11.08,1.105],
  rear:[21.83,center,.38,11.38,pavilion.base],
  booths:[-1,1].map(side=>({x:19.21,z:center+side*7.97,side})),
  seats:[-.79,.79]
};
export function cafeSolids(solid){
  solid(...cafe.counter);
  solid(...cafe.rear);
  for(const {x,z} of cafe.booths){
    solid(x,z,1.86,.82,.856);
    for(const distance of cafe.seats){
      solid(x,z+distance,1.92,.61,.54);
      solid(x,z+distance+Math.sign(distance)*.24,1.92,.16,1.064);
    }
  }
}

export function pavilionSolids(solid){
  const {x,z,radius:r,half,columns,support,base,top}=pavilion;
  for(const at of columns)solid(support,at,1.07,1.07,base);
  // Slice the two semicircular ends so a jump past the curved corners
  // clears the eaves. The middle and the raised crown are walkable.
  solid(x,z,2*r,2*half,top,base);
  const strips=10,step=r/strips;
  for(let n=0;n<strips;n++){
    const d=(n+.5)*step,w=2*Math.sqrt(r*r-d*d);
    for(const side of [-1,1])solid(x,z+side*(half+d),w,step,top,base)
  }
  for(let i=-5;i<=5;i++){
    const offset=i*.70;
    solid(x,z+half+offset,2*Math.sqrt(3.89**2-offset**2),.70,8.27,top);
  }
  for(const side of [-1,1])solid(x+side*1.34,z+half,.41,2.48,10.44,8.27);
  cafeSolids(solid);
  courtFootprints(solid);
}
