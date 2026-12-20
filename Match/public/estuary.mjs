// Remove isolated road links outside the arena where two inlets face
// one another. The axis is the OLD street direction. A short paved head
// remains at either end, leading to a flight of quay steps.
export const reaches=[
  [250,62.5,0,33],[250,-62.5,0,29],[250,-187.5,0,32],
  [312.5,-375,1,32],[437.5,-250,1,30],[562.5,-500,1,33],[687.5,-625,1,31]
].map(([x,z,east,r])=>({x,z,east,r,w:east?r:18,d:east?18:r}));
export const overWater=(x,z,margin=0)=>reaches.some(b=>Math.abs(b.x-x)<b.w+margin&&Math.abs(b.z-z)<b.d+margin);

// Subtract each channel once. A piece that runs along a bank may span
// several channels. Keep the original top elevation and surface material.
export function cutDeck(box){
  return function split(x,y,z,w,h,d,col,style=0,a=0){
    const left=x-.5*w,right=x+.5*w,back=z-.5*d,front=z+.5*d;
    // Remove projecting coping and mooring blocks down to the last face.
    const lip=style===1?0:1.25;
    const b=reaches.find(q=>right>q.x-q.w-(q.east?0:lip)+.0001&&left<q.x+q.w+(q.east?0:lip)-.0001&&
      front>q.z-q.d-(q.east?lip:0)+.0001&&back<q.z+q.d+(q.east?lip:0)-.0001);
    if(!b)return box(x,y,z,w,h,d,col,style,a);
    const dx=b.w+(b.east?0:lip),dz=b.d+(b.east?lip:0);
    const L=Math.max(left,b.x-dx),R=Math.min(right,b.x+dx);
    const N=Math.max(back,b.z-dz),S=Math.min(front,b.z+dz);
    function part(l,r,t,f){
      if(r-l>.0001&&f-t>.0001)split((l+r)/2,y,(t+f)/2,r-l,h,f-t,col,style,a)
    }
    part(left,L,back,front);part(R,right,back,front);
    part(L,R,back,N);part(L,R,S,front);
  }
}

// Distance into a channel, measured from its landing steps. Cover the
// adjacent faces too so the old, submerged lamp rows leave no glow.
export const tideGaps=`
  vec2 turn=abs(fract(qp/125.)*125.-62.5);
  float access=-12.;
  if(abs(qp.x-250.)<32. && qp.y> -232. && qp.y<107.)
    access=min(31.-abs(qp.x-250.),(qp.y>0.?33.:(qp.y< -125.?32.:29.))-turn.y);
  vec2 cove=qp.x<375.?vec2(312.5,-375.):qp.x<500.?vec2(437.5,-250.):qp.x<625.?vec2(562.5,-500.):vec2(687.5,-625.);
  vec2 sep=abs(cove-qp);
  float clearSpan=qp.x<375.?32.:qp.x<500.?30.:qp.x<625.?33.:31.;
  access=max(access,min(31.-sep.y,clearSpan-sep.x));
  float opening=smoothstep(-.8,3.4,access);
`;

export const quayGrass=`
  if(grassTag>=-10.1 && grassTag< -7.9){
    vec2 ql=clubPoint.xz;
    float stripe=sin(ql.x*.48+ql.y*.161+.4*sin(ql.y*.28));
    float patches=cos(ql.y*1.17+.74*sin(ql.x*.51))+sin(1.56*ql.x-.72*ql.y);
    float detail=fract(52.982*fract(dot(floor(ql*12.),vec2(.06711056,.00583715))));
    float weight=1.-smoothstep(.03,.16,length(fwidth(ql)));
    float moss=.77+.084*stripe+.045*patches+.34*(detail-.5)*weight;
    grassTint*=vec3(.93,1.,1.04)*moss;
  }
`;

// Reuse each light, meter, tree and breakaway id on the two new quays.
// Compress the old sidewalk distance, leaving the end intersections alone.
// The centre of the street is kept clear for a planted pedestrian terrace.
export function quayPosition(x,z,supply=false){
  if(x<232||z>107)return [x,z];
  for(const b of reaches){
    const lateral=b.east?z-b.z:x-b.x,along=b.east?x-b.x:z-b.z;
    if(Math.abs(lateral)>18||Math.abs(along)>=44.5)continue;
    const t=Math.abs(along),side=along<0?-1:1;
    if(supply){
      const p=Math.sign(lateral)*3.35,h=side*(b.r+5.8);
      return b.east?[b.x+h,b.z+p]:[b.x+p,b.z+h];
    }
    const pole=Math.abs(Math.abs(lateral)-10.77)<.0001||Math.abs(Math.abs(lateral)-11.92)<.0001;
    const mapped=side*(pole?40:b.r+1.45+(43.7-b.r-1.45)*t/44.5);
    return b.east?[b.x+mapped,z]:[x,b.z+mapped];
  }
  return [x,z]
}
export function quayEnds(box){
  for(const b of reaches)for(const s of [-1,1]){
    const base=62.5-b.r;
    const put=(u,v,y,w,d,h,t,mat=0)=>{
      const a=s*(b.r+v);
      box(b.x+(b.east?a:u),y,b.z+(b.east?u:a),b.east?d:w,h,b.east?w:d,t,mat)
    };
    // The carriageway now ends in a pedestrian belvedere. Inset cheeks
    // and progressively shorter treads carry the stone down to the tide.
    put(0,(base-10.5)/2,.031,20.94,base-10.5,.125,'d8c8ad',2);
    put(0,.16,-1.11,36,.38,2.36,'72655b');
    put(0,.07,.097,36,.44,.173,'e0d5bd');
    for(let j=0;j<5;j++)put(0,-.51-j*.59,-.78-.176*j,16-j*1.6,1.06,1.57,'c5b7a2',2);
    for(const sign of [-1,1]){
      put(sign*12.95,.26,.275,9.94,.42,.47,'cab59a');
      put(sign*12.95,.25,.534,10,.51,.095,'f5ead3');
      put(sign*8.24,.19,.557,.73,.73,1.17,'786655');
      put(sign*8.24,.19,.937,.76,.76,.274,'ffc377',3);
      put(sign*8.24,.19,1.11,.8,.8,.09,'413a36');
      // Bollards between the plaza and the through lanes.
      for(const step of [1,3,5,7,9])put(sign*step,base-11.16,.54,.19,.19,.97,'455058');
    }
  }
}

// Ambient cars run straight through each lane. Allocate the same fleet
// to unbroken routes before simulation starts. Keep ids, central traffic
// and parked vehicles everywhere else unchanged.
export function estuaryRoutes(cars){
  const west=[-250,-375,-500,-625],south=[250,375,500,625,750];
  const detours=[];
  for(const [id,c] of cars.entries()){
    const east=Math.abs(Math.sin(c[2]))>.8,axis=east?0:1,cross=1-axis;
    const line=Math.round(c[cross]/125)*125;
    if(!reaches.some(b=>!!b.east===east&&(east?b.z:b.x)===line))continue;
    if(!c[4]&&!overWater(c[0],c[1],6))continue;
    const lane=c[cross]-line;
    const routes=east?south:west;
    const limit=east?750:1000;
    const origin=c[axis];
    let found=false;
    for(let i=0;i<36&&!found;i++){
      const q=routes[(i+Math.abs(line/125))%routes.length]+lane;
      const p=((origin+limit+13*i)%(limit*2))-limit;
      if(Math.abs(p)>limit-12||Math.abs(p-125*Math.round(p/125))<17)continue;
      if(cars.some(a=>a!==c&&Math.abs(a[cross]-q)<4.7&&Math.abs(a[axis]-p)<14))continue;
      detours.push({id,from:c.slice(0,2)});
      c[cross]=q;c[axis]=p;found=true
    }
    if(!found)throw Error('No through route at '+c.slice(0,2))
  }
  return detours
}
