// Sol Avenue, metres. The hotel and gallery share a line of inset lights.
// The offsets clear street furniture, marked spawns and the two walking loops.
export const avenuePalms=[
  [-13.55,-25.3,11.42,1.26],[-13.53,-34.1,13.11,3.21],
  [-13.51,-55.8,10.66,4.42],[-14.1,-70.2,12.58,1.96],
  [-13.36,-93.4,11.23,.06],[15.04,-56.22,13.32,2.36],
  [14.18,-69.91,10.38,4.1],[13.56,-97.18,11.5,3.76],
  [-17.16,-12.4,12.25,3.82],[15.34,-14.86,10.38,2.68],[27.93,-12.5,13.78,5.61]
];

// Quarter circles round both ends of the elevated street front. Its
// existing rear wall is the shop on the next block north of the hotel.
export const gallery={wall:-22.1369,z:-85.5,half:13.89,radius:3.19,bottom:4.63,top:15.08};
export function avenueLayout(render,solid,palms,props){
  for(const [x,z,h,angle] of avenuePalms){
    // Match the taper and the lean of the instanced stem at shoulder height.
    const scale=h/9,lean=.172*Math.sin(1.45*.458/scale)*scale;
    solid(x+lean*Math.cos(angle),z-lean*Math.sin(angle),.44*scale,.44*scale,h*.79);
    palms.push([x,z,h,angle]);
  }
  const {wall:x,z,half:h,radius:r,bottom,top}=gallery;
  solid(x+r/2,z,r,2*h,top,bottom);
  for(let i=0;i<8;i++){
    const d=(i+.5)*r/8,w=Math.sqrt(r*r-d*d);
    for(const sign of [-1,1])solid(x+w/2,z+sign*(h+d),w,r/8,top,bottom)
  }
  if(!render)return;
  // Preserve the original trunk locations and all random streams. Replace
  // selected crowns in the tree instance buffers, without a second trunk.
  for(let i=props.length-1;i>=0;i--){
    const [kind,x,,z,a,s]=props[i];
    if(kind!=='oak'||Math.abs(x)>28||Math.abs(z)>252)continue;
    if(Math.abs(x)>18&&Math.abs(z)>22)continue;
    palms.push([x,z,9.24+2.57*s,a]);
    props.splice(i,1);
  }
}
