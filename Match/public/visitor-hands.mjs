// Only for the promenade, café, court and restaurant rigs. Their source
// hands have one shared UV at the center of an unrelated clothing atlas.
// These sRGB swatches use exposed wrist and face samples from the six
// source textures. UnrealMaterials.py reads the same table when cooking.
export const handTones=[[166,122,96],[153,99,78],[106,74,56],[192,136,110],[99,60,34],[141,92,62]];

function ease(t){
  t=Math.min(1,Math.max(t,0));
  return t*t*(3-2*t);
}

// Both builds use this on a private copy, before skinning and LOD
// generation. Leave the source GLB, player rig and fingers alone.
export function fitGuestHands(position,uv,fabric,cavity){
  const n=position.length/3;
  const centres=[[0,0,0],[0,0,0]];
  for(let i=0;i<n;i++){
    const x=position[3*i];
    if(Math.abs(x)<=.601||Math.abs(x)>=.639)continue;
    const centre=centres[+(x>0)];
    centre[0]+=position[3*i+1];centre[1]+=position[3*i+2];centre[2]++;
  }
  for(const c of centres){
    if(!c[2])throw Error('Missing visitor forearm');
    c[0]/=c[2];c[1]/=c[2];
  }
  for(let i=0;i<n;i++){
    const j=3*i,x=position[j],u=Math.abs(x);
    if(u<.60||uv[2*i]!==.5||uv[2*i+1]!==.5)continue;
    // Seat the narrow end inside the actual forearm and blend into the
    // palm over four centimetres. Wrist bends still use the original rig.
    const [y,z]=centres[+(x>0)],t=ease((.704-u)/.040);
    position[j]=x-Math.sign(x)*.038*t;
    position[j+1]+=t*(y-1.407-.56*(position[j+1]-1.407));
    position[j+2]+=t*(z+.05-.56*(position[j+2]+.05));
    // The outfit mask occupies 0..143 in the baked byte. Reserve 160..255
    // for occlusion at the cuff, between fingers and below the knuckles.
    const shade=(.16+.84*cavity[i])*(1-.42*ease((.714-u)/.061));
    fabric[i]=(160+Math.round(95*shade))/255;
  }
}
