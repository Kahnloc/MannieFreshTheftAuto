import * as T from './lib/three.js';
import {rng} from './city.mjs';
// Cluster photo-textured twigs on branching forks instead of using a single
// canopy shell. Each repeated tree costs two instanced draws across the block.
export function shadeTree(bark,diffuse,alpha){
  const V=T.Vector3,rand=rng(1437),up=new V(0,1,0),trunk=[],barkUV=[],leaf=[],uv=[],normals=[],colors=[];
  const push=(list,p)=>list.push(p.x,p.y,p.z);
  function limb(a,b,r,t){
    const axis=b.clone().sub(a).normalize(),q=new T.Quaternion().setFromUnitVectors(up,axis);
    function radial(i){return new V(Math.cos(i*Math.PI/4),0,Math.sin(i*Math.PI/4)).applyQuaternion(q)}
    for(let i=0;i<8;i++){
      const n=radial(i),m=radial(i+1);
      const p=a.clone().addScaledVector(n,r),u=b.clone().addScaledVector(n,t),v=b.clone().addScaledVector(m,t),w=a.clone().addScaledVector(m,r);
      for(const pt of [p,u,v,p,v,w])push(trunk,pt);
      let j=i/8,k=(i+1)/8;barkUV.push(j,0,j,1,k,1,j,0,k,1,k,0);
    }
  }
  function tuft(c,dir){
    const count=28;
    const light=.64+.49*rand();
    for(let i=0;i<count;i++){
      let angle=rand()*6.283,tilt=rand()*2-1;
      const aim=new V(Math.cos(angle),tilt,Math.sin(angle)).addScaledVector(dir,.72).normalize();
      const lateral=new V().crossVectors(aim,up).normalize().applyAxisAngle(aim,rand()*3.14);
      const h=.64+rand()*.52,w=h*.214;
      const offset=c.clone().addScaledVector(aim,.11*rand());
      const end=offset.clone().addScaledVector(aim,h);
      const a=offset.clone().addScaledVector(lateral,-w),b=offset.clone().addScaledVector(lateral,w),
        d=end.clone().addScaledVector(lateral,-w),e=end.clone().addScaledVector(lateral,w);
      const normal=aim.clone().addScaledVector(up,.86).normalize();
      for(const pt of [a,b,e,a,e,d]){
        push(leaf,pt);push(normals,normal);
        let bright=pt===a||pt===b?.61:1.18;colors.push(light*bright,bright,.83*bright);
      }
      uv.push(.003,.006,.525,.006,.525,.994,.003,.006,.525,.994,.003,.994)
    }
  }
  const a=new V(.055,1.6,.14),b=new V(-.1,3.3,.05),c=new V(-.49,5.28,.19);
  limb(new V(0,-.06,0),a,.264,.172);limb(a,b,.18,.142);limb(b,c,.143,.085);
  for(let i=0;i<14;i++){
    const az=i*2.399,span=3.04-i*.115+rand()*.26;
    const base=i<6?a.clone().lerp(b,.58+i*.069):b.clone().lerp(c,(i-6)/8);
    const middle=base.clone().add(new V(Math.cos(az)*.93,.78+rand()*.59,Math.sin(az)*.93));
    const tip=new V(Math.cos(az)*span,3.74+i*.207+rand()*.43,Math.sin(az)*span);
    limb(base,middle,.106,.063);limb(middle,tip,.071,.036);
    for(let k=0;k<8;k++){
      const root=middle.clone().lerp(tip,(k+1)/8);
      const dir=new V(rand()-.5,rand()*.99-.12,rand()-.5).normalize();
      const crown=root.clone().addScaledVector(dir,.53+rand()*.42);
      limb(root,crown,.03,.012);tuft(crown,dir)
    }
  }
  const geo=(pts,uvs)=>{
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));return g
  };
  const woody=geo(trunk,barkUV),leaves=geo(leaf,uv);woody.computeVertexNormals();
  leaves.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  leaves.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const leafMat=new T.MeshLambertMaterial({map:diffuse,alphaMap:alpha,alphaTest:.32,side:T.DoubleSide,vertexColors:true,color:0xfff6b7});
  leafMat.emissive.setRGB(.029,.041,.012);
  leafMat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      diffuseColor.rgb*=vec3(2.43,1.81,1.43);`);
  };
  return [new T.Mesh(woody,new T.MeshLambertMaterial({map:bark,side:T.DoubleSide})),new T.Mesh(leaves,leafMat)]
}
