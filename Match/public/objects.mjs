import * as T from './lib/three.js';
import {mergeGeometries} from './lib/BufferGeometryUtils.js';
import {gear} from './sim.mjs';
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
// The compact props face down negative Z relative to the camera and are
// anchored at the same socket in both perspectives.
export const lengths=[.328,.735,.527,.765,.95,.79,.62,.79,1.025,.38,.637];
export function blaster(index,model){
  const root=new T.Group(),length=lengths[index],accent=gear[index][9];
  model.rotation.y=Math.PI/2;
  let bounds=new T.Box3().setFromObject(model);
  model.scale.multiplyScalar(length/bounds.getSize(new V()).z);
  bounds.setFromObject(model);const center=bounds.getCenter(new V());
  model.position.set(-center.x,.061-bounds.max.y,(index===0||index===9?.084:.196)-bounds.max.z);
  model.traverse(o=>{
    if(!o.isMesh)return;
    o.castShadow=o.receiveShadow=true;
    const m=o.material=o.material.clone();
    m.color.set('#'+({Black:'21262a',Grey:'434e57',White:'606b70',Main:accent}[m.name]||'55606a'));
    m.metalness=m.name==='Main'?.31:.63;m.roughness=m.name==='Black'?.47:.285;
    m.onBeforeCompile=s=>{
      s.vertexShader='varying vec3 shellPt;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nshellPt=position;');
      s.fragmentShader='varying vec3 shellPt;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        vec3 grain=floor(shellPt*570.);
        float patina=fract(614.342*fract(dot(fract(grain*.1283),vec3(.31,2.29,8.27))));
        float fade=1.-smoothstep(.0003,.005,length(fwidth(shellPt)));
        roughnessFactor+=fade*.17*(patina-.45);
        diffuseColor.rgb*=1.+fade*.22*(patina-.5);`);
    };
  });
  root.add(model);
  // Open sight with a clean centre for the HUD aim point.
  if(index!==8&&index!==4){
    const frame=piece(root,'242931',0,.098,.047,1,1,1,new T.TorusGeometry(.039,.005,8,40));
    frame.material.metalness=.79;
    piece(root,'282e36',0,.055,.047,.076,.021,.046);
    const bezel=piece(root,'6a747a',0,.098,.0512,1,1,1,new T.TorusGeometry(.04,.0011,5,40));
    bezel.material.metalness=.89;
    piece(root,'555e62',0,.055,.072,.062,.011,.004);
    if([1,2,3,7,10].includes(index)){
      const parts=[new T.BoxGeometry(.049,.015,.136).translate(0,.0405,.129)];
      for(let j=0;j<6;j++)parts.push(new T.BoxGeometry(.044,.009,.011).translate(0,.049,.089+j*.019));
      piece(root,'353f45',0,0,0,1,1,1,mergeGeometries(parts));
    }
    if([1,2,3].includes(index)){
      const parts=[new T.BoxGeometry(.036,.013,.157).translate(0,.058,-.13)];
      for(let j=0;j<8;j++)parts.push(new T.BoxGeometry(.045,.008,.011).translate(0,.0655,-.061-j*.019));
      piece(root,'29323b',0,0,0,1,1,1,mergeGeometries(parts))
    }
    for(let s of [-1,1]){
      const dash=piece(root,accent,s*.033,.098,.054,.009,.003,.003);
      dash.material.emissive.set('#'+accent);dash.material.emissiveIntensity=1.75;
    }
  }
  return root
}

