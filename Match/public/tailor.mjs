// Relax the back panel in bind space. The shoulder blades pull fabric
// into diagonal ridges while a tucked waist gathers shorter folds.
// Positions are metres. Never change the rig, fit of the arms or atlas cuts.
import * as T from './lib/three.js';
const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
export function drape(source,look){
  const geo=source.clone(),{position:p,normal:n}=geo.attributes;
  const fullness=[1,.76,1.16,.67,1.08,.64][look];
  const old=p.clone();
  const point=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3();
  function offset(x,y,z){
    const k=Math.abs(x);
    const back=(1-smooth(-.156,-.081,z))*(1-smooth(.131,.193,k));
    const hem=smooth(.948,1.025,y)*(1-smooth(1.382,1.467,y));
    if(!hem||!back)return 0;
    const waist=1-smooth(1.065,1.22,y);
    const pinch=1-smooth(.99,1.29,y);
    const crest=y+.031*Math.sin(11*x+.41)+x*.21+.065*x*Math.sin(33*y);
    const ribs=x*(1.22-.67*(y-1.04))+.016*Math.sin(y*16+.25)-.06*(y-1.34);
    // The loose vest hangs in longer folds than the fitted shirts.
    // Let these ridges meet the belt instead of flattening at the ribs.
    const vest=look===0;
    const low=1-smooth(1.16,1.32,y);
    const hang=ribs+(vest?.006*low*Math.sin(22*y+27*x+.73):0);
    const fold=.0041*Math.sin(72*hang)+.0029*Math.sin(113*hang+.76);
    const gather=.0053*Math.sin(95*crest)+.0026*Math.cos(159*crest+1.45);
    const fall=vest?1-.32*pinch:1.-.8*pinch;
    return -fullness*back*hem*(.0042+fold*fall+gather*waist*(vest?.62:1))
  }
  for(let i=0;i<p.count;i++){
    point.fromBufferAttribute(old,i);
    const {x,y,z}=point;
    if(z>-.08||y<.94||y>1.47||Math.abs(x)>.2)continue;
    const dz=offset(x,y,z);
    if(!dz)continue;
    p.setZ(i,z+dz);
    // Inverse-transpose of this displacement keeps split UVs smooth.
    const eps=.002;
    u.fromBufferAttribute(n,i);
    v.set(offset(x+eps,y,z)-offset(x-eps,y,z),
          offset(x,y+eps,z)-offset(x,y-eps,z),
          offset(x,y,z+eps)-offset(x,y,z-eps)).multiplyScalar(.5/eps);
    u.addScaledVector(v,-u.z/Math.max(.55,1+v.z)).normalize();
    n.setXYZ(i,u.x,u.y,u.z)
  }
  geo.computeBoundingBox();geo.computeBoundingSphere();
  return geo
}
