import * as T from './lib/three.js';
import {mergeGeometries} from './lib/BufferGeometryUtils.js';
import {rng,fleet} from './city.mjs';
import {spanOffset} from './harbor-light.mjs';
import {spanModels} from './bridge-fleet.mjs';

// Decorative traffic on the four-lane span beyond South Strand. Every lane
// has a constant speed and a safe repeating gap. No network or collision actors.
export function crossing(){
  const random=rng(75211),cars=[];
  for(const sign of [-1,1])for(let lane=0;lane<2;lane++){
    const count=lane?15:12,step=472/count;
    for(let i=0;i<count;i++){
      const x=-236+(i+.21+random()*.58)*step;
      const choices=lane?[0,1,2,3,6]:[1,2,4,5,5,6];
      const model=choices[Math.floor(random()*choices.length)];
      cars.push({x,z:1233+sign*(lane?1.95:5.86),speed:sign*(lane?16.5:12),
        model,length:fleet[model][6],shade:.78+.23*random()})
    }
  }
  return cars
}

// Fitted fleet vertices retain silhouettes, tyres and sampled paint. Decode
// once when reaching the bay. The real arena never needs these GPU buffers.
function decode(input){
  const bytes=Uint8Array.from(atob(input),s=>s.charCodeAt(0)),view=new DataView(bytes.buffer);
  const n=view.getUint16(0,true),at=2+9*n,g=new T.BufferGeometry();
  const p=new T.BufferAttribute(new Float32Array(n*3),3),c=p.clone();
  const color=new T.Color();
  for(let i=0;i<n;i++){
    const j=2+9*i;
    p.setXYZ(i,view.getInt16(j,true)*.001,.096+view.getInt16(j+2,true)*.001,view.getInt16(j+4,true)*.001);
    color.setRGB(bytes[j+6]/255,bytes[j+7]/255,bytes[j+8]/255,T.SRGBColorSpace);
    c.setXYZ(i,color.r,color.g,color.b)
  }
  const faces=new Uint16Array((bytes.length-at)/2);
  for(let j=0;j<faces.length;j++)faces[j]=view.getUint16(at+2*j,true);
  g.setAttribute('position',p);g.setAttribute('color',c);
  g.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));
  g.setIndex(new T.BufferAttribute(faces,1));g.computeVertexNormals();
  return g
}

// Each vehicle is attached to the same shallow parabolic crown as the deck.
// UV.x stores its starting abscissa, UV.y the signed speed and lamp flag.
// The native bake inverts V. Keep coordinates exactly representable at half
// precision to avoid windscreen and lamp drift in Unreal.
export function crossingMesh(){
  const parts=[],bodies=spanModels.map(decode);
  for(const car of crossing()){
    const x=Math.round(car.x*4)*.25,z=car.z,speed=car.speed,sign=Math.sign(speed);
    const half=car.length*.5,r=fleet[car.model][5]*.5,h=fleet[car.model][7];
    function add(g,tone,lit=false){
      const {position,uv}=g.attributes,c=new T.Color(tone);
      const a=g.attributes.color??new T.BufferAttribute(new Float32Array(position.count*3),3);
      for(let i=0;i<a.count;i++){
        if(tone!=null)a.setXYZ(i,c.r,c.g,c.b);
        else for(let j=0;j<3;j++)a.array[i*3+j]*=car.shade;
        uv.setXY(i,x,speed+(lit?32*sign:0))
      }
      g.setAttribute('color',a);
      if(!g.index)g.setIndex(Array.from({length:a.count},(_,i)=>i));
      parts.push(g.rotateY(sign<0?Math.PI:0).translate(x,0,z))
    }
    const slab=(u,y,v,w,b,d,tone,lit)=>add(new T.BoxGeometry(w,b,d).translate(u,y,v),tone,lit);
    add(bodies[car.model].clone(),null);
    slab(0,.115,0,car.length-.27,.014,2*r-.04,0x211f26);
    for(const side of [-1,1])for(const end of [-1,1]){
      const lightHeight=T.MathUtils.clamp(h*(end>0?.38:.46),.48,.92);
      slab(end*(half-.092),lightHeight+.09,side*r*.608,.17,.137,r*.394,
        end>0?0xffedc6:0xff2c16,true)
    }
  }
  const g=mergeGeometries(parts);
  g.boundingSphere=new T.Sphere(new T.Vector3(0,6,1233),247);
  return g
}

export function crossingMaterial(maps){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.23,side:T.DoubleSide});
  m.onBeforeCompile=s=>{
    s.uniforms.strandTime=maps.seconds;s.uniforms.sunset=maps.air.phase;
    s.vertexShader='uniform float strandTime; varying float litTrim;\n'+
      'vec3 roadOffset(vec3 P,float along,float origin,float rate){'+spanOffset+'}\n'+s.vertexShader.replace('#include <begin_vertex>',`
      float rate=sign(uv.y)*mod(abs(uv.y),32.);
      float center=mod(uv.x+strandTime*rate+236.,472.)-236.;
      vec3 transformed=position+roadOffset(position,center,uv.x,rate);
      litTrim=step(32.,abs(uv.y));`);
    s.fragmentShader='uniform float sunset; varying float litTrim;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',
      'totalEmissiveRadiance+=litTrim*diffuseColor.rgb*mix(.21,6.8,step(.5,sunset));')
  };
  return m
}
