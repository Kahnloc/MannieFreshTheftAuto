import * as T from './lib/three.js';
const block=new T.BoxGeometry(),V=T.Vector3;
export function piece(g,c,x,y,z,w,h,d,shape=block,rot=0){
  const o=new T.Mesh(shape,new T.MeshStandardMaterial({color:'#'+c,roughness:.49,metalness:.19}));
  o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.x=rot;
  o.castShadow=o.receiveShadow=true;g.add(o);return o
}
export const propSizes={
  light:[.88,7.12,3.11],signal:[.44,1.08,.39],hydrant:[.48,.85,.4],bin:[.57,1.04,.57],
  hedge:[2.62,.99,1.21],pink:[1.72,1.52,1.72],meter:[.23,1.34,.20],oak:[9.1,7.9,8.4],
  shelter:[4.6,2.93,1.74],cover:[.84,.029,.84],palm:[5.4,9,5.4]
};
export function fit(mesh,size){
  const geo=mesh.geometry.clone();geo.computeBoundingBox();
  const center=geo.boundingBox.getCenter(new V()),d=geo.boundingBox.getSize(new V());
  geo.translate(-center.x,-geo.boundingBox.min.y,-center.z);
  geo.scale(size[0]/d.x,size[1]/d.y,size[2]/d.z);geo.computeBoundingSphere();
  const o=new T.Mesh(geo,mesh.material);o.castShadow=o.receiveShadow=true;return o
}
// Display transforms for the eleven normalized art assets. The same socket
// positions are used for view models, world pickups and the Unreal bake.
export const lengths=[.265,.84,.73,.98,.86,.96,.69,.92,1.034,.35,.805];
export const rear=[.083,.264,.269,.279,.246,.327,.275,.269,.24,.081,.256];
export const top=[.064,.104,.098,.023,.061,.079,.113,.081,.094,.021,.095];
// Centre of the upper opening. The magazine tube projects slightly farther.
export const breakerRim=Object.freeze([0,.00542,-.69124]);
export function blaster(index,model){
  const root=new T.Group();
  root.userData.slot=index;
  model.scale.setScalar(lengths[index]);
  model.position.set(0,top[index],rear[index]);
  model.traverse(o=>{
    if(!o.isMesh)return;
    o.castShadow=o.receiveShadow=true;
    const m=o.material;
    for(const tex of [m.map,m.normalMap,m.roughnessMap,m.aoMap])if(tex)tex.anisotropy=4;
    m.envMapIntensity=1.12;
  });
  root.add(model);
  return root
}

// Add fine surface grain at arm's length. Distant copies only sample the
// baked material. Meshes retain their imported normals and indexed topology.
export function detailFinish(root,maps){
  root.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material=o.material.clone();
    m.customProgramCacheKey=()=>'port-collection-v17';
    m.onBeforeCompile=s=>{
      s.uniforms.finishScan={value:maps.alloy[0]};
      s.uniforms.finishGrain={value:maps.alloy[1]};
      s.uniforms.finishWear={value:maps.alloy[2]};
      s.vertexShader='varying vec3 artPos;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nartPos=position;');
      s.fragmentShader='varying vec3 artPos; uniform sampler2D finishScan,finishWear,finishGrain;\n'+s.fragmentShader.replace(
        '#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        vec2 microUv=vec2(artPos.z+artPos.y*.63,artPos.x+artPos.y*.87)*2.3;
        float oxide=texture2D(finishScan,microUv).g;
        float scuff=texture2D(finishWear,microUv).r;
        diffuseColor.rgb*=clamp(.91+oxide*.46,.86,1.17);
        float closeDetail=1.-smoothstep(.012,.085,length(fwidth(microUv)));
        float scratch=(scuff-.5)*closeDetail;
        roughnessFactor=clamp(roughnessFactor*.90+.06+scratch*.26,.21,.94);`)
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        // Derivative frame follows the displayed prop, independent of UV cuts.
        vec3 dpdx=dFdx(-vViewPosition),dpdy=dFdy(-vViewPosition);
        vec3 tx=cross(dpdy,normal),ty=cross(normal,dpdx);
        vec2 du=dFdx(microUv),dv=dFdy(microUv);
        vec3 grainT=tx*du.x+ty*dv.x,grainB=tx*du.y+ty*dv.y;
        float grainScale=inversesqrt(max(1.e-18,max(dot(grainT,grainT),dot(grainB,grainB))));
        vec2 grain=texture2D(finishGrain,microUv).rg*2.-1.;
        normal=normalize(normal+(grainT*grain.x+grainB*grain.y)*grainScale*.24*closeDetail);
        `);
    }
  });
  return root
}
