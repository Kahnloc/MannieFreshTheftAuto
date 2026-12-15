import * as T from '../Match/public/lib/three.js';
import {rest} from '../Match/public/actors.mjs';
const clamp=x=>Math.max(0,Math.min(1,x));
// Orthographic visibility bake on the clothed mesh. Weight visibility by
// the local surface normal so folds, collars and eye sockets retain depth.
export function occlusion(p){
  const n=p.pos.length/3,visible=new Float32Array(n),sum=new Float32Array(n);
  const res=640,depth=new Float32Array(res*res),x=new Float32Array(n),y=new Float32Array(n),z=new Float32Array(n);
  for(let sample=0;sample<52;sample++){
    const dy=(sample+.5)/26-1,t=sample*2.399963,side=Math.sqrt(1-dy*dy);
    const c=Math.cos(t),s=Math.sin(t),dx=side*c,dz=side*s;
    depth.fill(-10);
    for(let i=0;i<n;i++){
      const u=p.pos[3*i],v=p.pos[3*i+1]-.89,w=p.pos[3*i+2];
      x[i]=320+296*(s*u-c*w);
      y[i]=320+296*(v*side-(u*c+w*s)*dy);
      z[i]=u*dx+v*dy+w*dz;
    }
    for(let j=0;j<p.indices.length;j+=3){
      const a=p.indices[j],b=p.indices[j+1],d=p.indices[j+2];
      if(p.fabric[a]<0)continue;
      const l=Math.max(0,Math.ceil(Math.min(x[a],x[b],x[d]))),r=Math.min(res-1,Math.max(x[a],x[b],x[d]));
      const top=Math.max(0,Math.ceil(Math.min(y[a],y[b],y[d]))),low=Math.min(res-1,Math.max(y[a],y[b],y[d]));
      const ax=x[b]-x[a],ay=y[b]-y[a],bx=x[d]-x[a],by=y[d]-y[a],det=ax*by-bx*ay;
      if(Math.abs(det)<.00001)continue;
      for(let row=top;row<=low;row++)for(let col=l;col<=r;col++){
        const u=col-x[a],v=row-y[a],m=(u*by-v*bx)/det,q=(v*ax-u*ay)/det;
        if(m<0||q<0||m+q>1)continue;
        const k=row*res+col;
        depth[k]=Math.max(depth[k],z[a]+m*(z[b]-z[a])+q*(z[d]-z[a]))
      }
    }
    for(let i=0;i<n;i++){
      const dot=p.norm[i*3]*dx+p.norm[i*3+1]*dy+p.norm[i*3+2]*dz;
      if(dot<=0)continue;
      const k=Math.round(y[i])*res+Math.round(x[i]),delta=depth[k]-z[i];
      const weight=dot*(1+.29*dy);
      sum[i]+=weight;
      if(delta<.004/dot||delta>.35)visible[i]+=weight
    }
  }
  return Array.from(visible,(v,i)=>clamp(.31+.69*v/Math.max(.01,sum[i])))
}

export function glb(p,map,name,generator="Port Sol - fitted CC0 street cast"){
  const bufferViews=[],accessors=[],chunks=[];let bytes=0;
  function add(buffer){
    const index=bufferViews.length,pad=(-buffer.length)&3;
    bufferViews.push({buffer:0,byteLength:buffer.length,byteOffset:bytes});
    chunks.push(buffer,Buffer.alloc(pad));bytes+=buffer.length+pad;return index
  }
  function attribute(src,type,ArrayType=Float32Array,componentType=5126){
    if(!src.every(Number.isFinite))throw new Error('Invalid '+type+' in '+name);
    const width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type];
    const bufferView=add(Buffer.from(new ArrayType(src).buffer));
    accessors.push({bufferView,componentType,count:src.length/width,type});
    return accessors.length-1
  }
  const box=new T.Box3().setFromArray(p.pos);
  const attributes={POSITION:attribute(p.pos,'VEC3'),NORMAL:attribute(p.norm,'VEC3'),TEXCOORD_0:attribute(p.uv,'VEC2'),
    JOINTS_0:attribute(p.joints,'VEC4',Uint8Array,5121),WEIGHTS_0:attribute(p.weights,'VEC4'),_FABRIC:attribute(p.fabric,'SCALAR'),_CAVITY:attribute(p.ao,'SCALAR')};
  accessors[0].min=box.min.toArray();accessors[0].max=box.max.toArray();
  if(p.fabric.length>65535)throw Error("Too many vertices");
  const indices=attribute(p.indices,'SCALAR',Uint16Array,5123);
  const matrices=rest.flatMap(b=>new T.Matrix4().makeTranslation(-b.x,-b.y,-b.z).toArray());
  const inverseBindMatrices=attribute(matrices,'MAT4'),image=add(map),joints=rest.map((_,i)=>i+2);
  const doc={asset:{version:'2.0',generator},scene:0,
    scenes:[{nodes:[0]}],nodes:[{name,mesh:0,skin:0,children:[1]},{name:'Root',children:joints},
      ...rest.map((b,i)=>({name:'Pivot'+i,translation:b.toArray()}))],skins:[{skeleton:1,joints,inverseBindMatrices}],
    meshes:[{primitives:[{attributes,indices,material:0}]}],
    materials:[{name:'Street',alphaMode:'MASK',alphaCutoff:.36,doubleSided:true,pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.68}}],
    extensionsUsed:['EXT_texture_webp'],extensionsRequired:['EXT_texture_webp'],
    textures:[{extensions:{EXT_texture_webp:{source:0}}}],images:[{mimeType:'image/webp',bufferView:image}],
    accessors,bufferViews,buffers:[{byteLength:bytes}]};
  const json=Buffer.from(JSON.stringify(doc));
  const words=(...fields)=>Buffer.from(new Uint32Array(fields).buffer);
  const pad=(-json.length)&3;
  return Buffer.concat([words(0x46546c67,2,28+json.length+pad+bytes,json.length+pad,0x4e4f534a),
    json,Buffer.alloc(pad,32),words(bytes,0x004e4942),...chunks])
}
