function smooth(lo,hi,x){
  const u=Math.min(1,Math.max(0,(x-lo)/(hi-lo)));
  return u*u*(3-2*u)
}
// Rebind only the visitor meshes. The scans' height mask cut through the
// rounded sleeve tops, pulling the crest up with the chest while adjacent
// vertices dropped with the arm. Ease across the acromion in bind metres.
// Keep the source neck, armpit and elbow influences outside this patch.
export function fitGuestShoulders(position,joints,weights,normals,look){
  const begin=look===5?.075:.098,end=.315;
  // Give tall sleeve caps the full correction. A tight tee already moves
  // closely with the arm, so retain part of its original paint.
  let top=0;
  for(let k=0;k<position.length;k+=3){
    const x=Math.abs(position[k]),y=position[k+1];
    if(x>.201&&x<end&&y<1.585&&y>top)top=y
  }
  const amount=look===5?1:.48+.52*smooth(1.515,1.528,top);
  // Nominal upper arm direction when lowered, expressed in outward/up axes.
  const cosine=.236,sine=-Math.sqrt(1-cosine*cosine);
  for(let k=0,j=0;k<position.length;k+=3,j+=4){
    const x=Math.abs(position[k]),y=position[k+1];
    if(x<=.114||x>=.416||y<=1.325||y>=1.58)continue;
    if(joints[j]!==0||(joints[j+1]!==2&&joints[j+1]!==8))continue;
    const blend=amount*smooth(.114,.164,x)*smooth(1.325,1.407,y)*
      (1-smooth(.316,.416,x))*(1-smooth(1.556,1.58,y));
    const arm=weights[j+1]+blend*(smooth(begin,end,x)-weights[j+1]);
    weights[j]=1-arm;weights[j+1]=arm;
    if(look===0||look===5)shapeCap(look,position,normals,k);
    if(!normals||x>=end||y<1.385)continue;

    // Linear skinning rotates a normal as if the weights were constant.
    // Compensate for their gradient on the shoulder cap once, when loading
    // the mesh. The browser and the UE bake can then use ordinary skinning.
    // M is the weighted rotation, J its spatial derivative applied to the
    // surface. Store M^-1 J^-T n, blended out near the edge of the patch.
    const u=(x-begin)/(end-begin),slope=6*u*(1-u)/(end-begin);
    const a=1+arm*(cosine-1),b=arm*sine,dx=x-.18,dy=position[k+1]-1.447;
    const c=a+slope*((cosine-1)*dx-sine*dy);
    const d=b+slope*(sine*dx+(cosine-1)*dy);
    const det=a*c+b*d;
    if(det<.25)continue;
    const sign=Math.sign(position[k]);
    const nx=sign*normals[k],ny=normals[k+1],nz=normals[k+2];
    const tx=(a*nx-d*ny)/det,ty=(b*nx+c*ny)/det;
    const strength=.78*blend*smooth(1.385,1.425,y)*smooth(.25,.52,det);
    const ix=nx+strength*((a*tx+b*ty)/(a*a+b*b)-nx);
    const iy=ny+strength*((a*ty-b*tx)/(a*a+b*b)-ny);
    const length=Math.hypot(ix,iy,nz);
    if(length<1e-6)continue;
    normals[k]=sign*ix/length;normals[k+1]=iy/length;normals[k+2]=nz/length
  }
}
// Redistribute the raised outer deltoid into the abrupt dip directly below
// it on the two sleeveless scans. Y in the T pose points outwards when the
// arm is lowered. Preserve the inside of the arm and the torso under it.
function contour(look,x,y){
  const tank=look===0;
  const outer=smooth(1.42,1.50,y);
  const crown=smooth(.147,.233,x)*(1-smooth(.246,.322,x));
  const dip=smooth(.255,.334,x)*(1-smooth(.335,.416,x));
  return outer*((tank?.010:.0065)*dip-(tank?.012:.007)*crown)
}
function shapeCap(look,position,normals,k){
  const x=Math.abs(position[k]),y=position[k+1];
  const delta=contour(look,x,y);
  if(!delta)return;
  position[k+1]+=delta;
  if(!normals)return;
  // Transfer the normal by the inverse transpose of the local displacement.
  const h=.001;
  const slope=(contour(look,x+h,y)-contour(look,x-h,y))/(2*h);
  const gain=1+(contour(look,x,y+h)-contour(look,x,y-h))/(2*h);
  const ny=normals[k+1]/gain,nx=normals[k]-Math.sign(position[k])*slope*ny,nz=normals[k+2];
  const len=Math.hypot(nx,ny,nz);
  if(len>1e-6){normals[k]=nx/len;normals[k+1]=ny/len;normals[k+2]=nz/len}
}

