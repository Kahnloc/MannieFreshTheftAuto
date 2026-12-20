import {chargeSurface} from './charge.mjs';
import * as T from './lib/three.js';

// Distances are measured in object space. Mark the boundary and actual
// creases of each surface, ignoring triangles that split a planar panel.
function creases(src){
  const geo=src.index?src.toNonIndexed():src.clone();
  const p=geo.attributes.position,dst=new Float32Array(p.count*3).fill(2);
  const edges=new Map(),xyz=Array.from({length:3},()=>new T.Vector3()),norm=new T.Vector3();
  for(let i=0;i<p.count;i+=3){
    const keys=xyz.map((v,j)=>v.fromBufferAttribute(p,i+j).toArray().map(n=>Math.round(1e5*n)).join(','));
    T.Triangle.getNormal(...xyz,norm);
    const area=new T.Triangle(...xyz).getArea();
    for(let j=0;j<3;j++){
      const a=(j+1)%3,b=(j+2)%3,k=keys[a]<keys[b]?keys[a]+'/'+keys[b]:keys[b]+'/'+keys[a];
      const pair=edges.get(k),rec={i,j,h:2*area/Math.max(.000001,xyz[a].distanceTo(xyz[b])),n:norm.clone()};
      if(pair&&pair.n.dot(norm)>.90)edges.delete(k);
      else if(pair){save(pair);save(rec);edges.delete(k)}
      else edges.set(k,rec)
    }
  }
  function save({i,j,h}){
    for(let k=0;k<3;k++)dst[(i+k)*3+j]=j===k?h:0
  }
  for(const rec of edges.values())save(rec);
  geo.setAttribute('boundary',new T.BufferAttribute(dst,3));return geo
}
export function finish(object,maps,cloth=false,first=false){
  object.traverse(o=>{
    if(!o.isMesh)return;
    if(!cloth)o.geometry=creases(o.geometry);
    const mat=o.material,original=mat.onBeforeCompile,cache=mat.customProgramCacheKey(),outfit=cloth&&!!o.geometry.attributes._fabric;
    mat.customProgramCacheKey=()=>cache+(first?'|glove':cloth?'|denim':'|alloy');
    const images=cloth?maps.weave:maps.alloy;
    if(cloth)o.userData.ionClock={value:-1};
    mat.onBeforeCompile=s=>{
      original.call(mat,s);
      Object.assign(s.uniforms,{scan:{value:images[0]},micro:{value:images[1]},grainMap:{value:images[2]}});
      const vary='varying vec2 detailUV;varying vec3 edges;varying float coverMask;\n';
      s.vertexShader=vary+(cloth?'':'attribute vec3 boundary;\n')+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vec3 dom=abs(normal);
        detailUV=(dom.x>max(dom.y,dom.z)?position.zy:dom.y>dom.z?position.xz:position.xy)*${cloth?(first?'4.45':'2.15'):'2.7'};
        edges=${cloth?'vec3(1.)':'boundary'};
        coverMask=${outfit?`max(_fabric,${first?'smoothstep(.63,.68,abs(position.x))':'0.'})`:cloth?'(1.-smoothstep(1.495,1.56,position.y))':'1.'};`);
      s.fragmentShader=vary+'uniform sampler2D scan,micro,grainMap;\n'+s.fragmentShader
       .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        float scanned=texture2D(scan,detailUV).g;
        float wear=texture2D(grainMap,detailUV).r;
        float edge=min(min(edges.x,edges.y),edges.z);
        float aa=max(.000002,fwidth(edge)*.55);
        float rim=(1.-smoothstep(.001-aa,.003+aa,edge))*(1.-smoothstep(.002,.024,aa));
        ${cloth?`
        diffuseColor.rgb*=mix(1.,clamp(.74+scanned*1.55,.56,1.36),coverMask);
        roughnessFactor=mix(roughnessFactor,.49+.45*wear,coverMask*.75);
        `:`
        diffuseColor.rgb*=clamp(.59+1.66*scanned,.49,1.48);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.355,.378),rim*(.19+.6*scanned));
        roughnessFactor=clamp(roughnessFactor-.16+.45*wear-.17*rim,.19,.82);
        `}`)
       .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 fine=texture2D(micro,detailUV).rgb*2.-1.;
        vec2 d1=dFdx(detailUV),d2=dFdy(detailUV);
        vec3 axis1=cross(dFdy(-vViewPosition),normal),axis2=cross(normal,dFdx(-vViewPosition));
        vec3 U=axis1*d1.x+axis2*d2.x,V=axis1*d1.y+axis2*d2.y;
        float inv=inversesqrt(max(1.e-18,max(dot(U,U),dot(V,V))));
        vec3 bump=(U*fine.x+V*fine.y)*inv;
        normal=normalize(normal+bump*coverMask*${cloth?'.55':'.28'});`);
      if(cloth)chargeSurface(s,o.userData.ionClock,first);
    }
  });
  return object
}
