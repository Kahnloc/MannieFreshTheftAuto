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
export const lengths=[.265,.84,.52,.92,.86,.96,.69,.92,1.034,.381,.81];
export const rear=[.083,.264,.087,.295,.246,.327,.275,.269,.24,.09,.26];
export const top=[.064,.104,.074,.037,.061,.079,.113,.081,.094,.04,.072];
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
    m.customProgramCacheKey=()=>'port-collection-v1';
    m.onBeforeCompile=s=>{
      s.uniforms.finishScan={value:maps.alloy[0]};
      s.uniforms.finishWear={value:maps.alloy[2]};
      s.vertexShader='varying vec3 artPos;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nartPos=position;');
      s.fragmentShader='varying vec3 artPos; uniform sampler2D finishScan,finishWear;\n'+s.fragmentShader.replace(
        '#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        vec2 microUv=vec2(artPos.z+artPos.y*.63,artPos.x+artPos.y*.87)*2.3;
        float oxide=texture2D(finishScan,microUv).g;
        float scuff=texture2D(finishWear,microUv).r;
        diffuseColor.rgb*=clamp(.91+oxide*.46,.86,1.17);
        roughnessFactor=clamp(roughnessFactor*.91+scuff*.13,.21,.94);`);
    }
  });
  return root
}
