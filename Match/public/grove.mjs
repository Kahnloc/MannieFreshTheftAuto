import * as T from './lib/three.js';
import {rng} from './city.mjs';

// Reuse the scanned bark at full resolution on a tapered, slightly leaning
// stem. Varying the base of each ring gives the trunk a widened root collar.
export function datePalm(bark){
  const rand=rng(5293);
  const rings=[[.374,-.02],[.327,.15],[.252,.54],[.221,2.4],[.188,4.41],[.194,6.5],[.239,6.82],[.37,7.22],[.27,7.54],[.019,7.64]];
  const stem=new T.LatheGeometry(rings.map(r=>new T.Vector2(...r)),14);
  const p=stem.attributes.position,tex=stem.attributes.uv;
  for(let i=0;i<p.count;i++){
    const y=p.getY(i);
    p.setX(i,p.getX(i)+Math.sin(y*.458)*.172);
    tex.setXY(i,tex.getX(i),y*.386)
  }
  stem.computeVertexNormals();
  const trunk=new T.Mesh(stem,new T.MeshStandardMaterial({map:bark,roughness:.92,color:0xd4b590}));
  // Separate arching leaflets form silhouettes even when looking up from
  // underneath. Each frond has a stiff central spine, drooping end and dry tips.
  const pos=[],tint=[],idx=[],V=T.Vector3;
  function point(v,c,k=1){
    pos.push(v.x,v.y,v.z);tint.push(c.r*k,c.g*k,c.b*k);return pos.length/3-1
  }
  for(let i=0;i<34;i++){
    const u=i/33,angle=i*2.39996+rand()*.21;
    const dir=new V(Math.cos(angle),0,Math.sin(angle)),side=new V(-dir.z,0,dir.x);
    const color=new T.Color(i<3?0xbe8539:0x627726).lerp(new T.Color(0xa2b83b),u*.89);
    color.multiplyScalar(.56+rand()*.59);
    const span=(1.1+2.57*Math.sin(.061+u*3.22))*(.91+.13*rand());
    const rise=.19+u*3.48,drop=(3.07-1.68*u)*(.93+.28*rand());
    const path=t=>new V(0,7.17+u*.32+rise*t-drop*t*t,0).addScaledVector(dir,t*span).addScaledVector(side,.24*t*t);
    const spine=new T.Color(0x9a8c43);
    const pairs=34;
    for(let j=0;j<=pairs;j++){
      const t=j/pairs,radius=.048-.041*t,at=path(t);
      const s=point(at.clone().addScaledVector(side,-radius),spine,.64);
      point(at.clone().addScaledVector(side,radius),spine);
      if(j)idx.push(s-2,s-1,s,s,s-1,s+1)
    }
    for(let j=4;j<pairs;j++)for(const sign of [-1,1]){
      const t=(j+.42*rand())/pairs,at=path(t);
      const len=(.18+.55*Math.sin(Math.pow(t,.84)*Math.PI))*(.71+.33*rand());
      const delta=dir.clone().multiplyScalar(.19+.49*t).addScaledVector(side,sign*(.93-.48*t)).multiplyScalar(len);
      const bend=(.09+rand()*.33)*len,fall=(rise-2*drop*t)/Math.max(1.37,span);
      const end=at.clone().add(delta);end.y+=fall*delta.dot(dir)-bend;
      const elbow=at.clone().lerp(end,.53);elbow.y+=bend*.57+.036;
      const w=dir.clone().multiplyScalar(.044*span/3.2);w.y=w.length()*fall;
      const scale=(.65+rand()*.61)*(.68+u*.55);
      const start=point(at.clone().sub(w),color,scale*.49);
      point(at.clone().add(w),color,scale*.7);
      point(elbow.clone().sub(w),color,scale);
      point(elbow.clone().add(w),color,scale*.8);
      point(end,color,scale*1.36);
      idx.push(start,start+1,start+2,start+1,start+3,start+2,start+2,start+3,start+4);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(tint,3));
  geo.setIndex(idx);geo.computeVertexNormals();
  const leaf=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x171c0b});
  return [trunk,new T.Mesh(geo,leaf)]
}

// Bake a front-lit silhouette once, from the exact near tree. A single
// cutout draw keeps each species on the skyline without thousands of draws.
export function treeCards(renderer,sources,width,height,phase){
  const target=new T.WebGLRenderTarget(256,256,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,samples:4});
  const stage=new T.Scene();
  for(const mesh of sources)stage.add(mesh.clone());
  const key=new T.DirectionalLight(0xffd3a0,3.98);key.position.set(-85,73,68);
  stage.add(key,new T.HemisphereLight(0xe4efff,0xf4c999,1.94));
  const eye=new T.OrthographicCamera(-width/2,width/2,height,0,.01,50);
  eye.position.set(0,0,18);
  const old=renderer.getRenderTarget(),alpha=renderer.getClearAlpha();
  renderer.setRenderTarget(target);renderer.setClearAlpha(0);renderer.render(stage,eye);
  renderer.setRenderTarget(old);renderer.setClearAlpha(alpha);
  const geo=new T.PlaneGeometry(width,height).translate(0,height/2,0);
  const material=new T.MeshBasicMaterial({map:target.texture,color:0xc2d0c8,alphaTest:.36,side:T.DoubleSide});
  material.onBeforeCompile=s=>{
    s.uniforms.treeSky=phase;
    s.vertexShader='varying vec3 treePosition;\n'+s.vertexShader;
    s.fragmentShader='varying vec3 treePosition;\nuniform float treeSky;\n'+s.fragmentShader;
    // Render-target texels at leaf edges contain premultiplied coverage.
    // Recover the unassociated color before applying the cutout.
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      diffuseColor.rgb/=max(.26,diffuseColor.a);
      if(treeSky>.5){
        // The cutout is baked at noon. Reconstruct a softer night fill
        // from its luminance. Keep the warmer pavement light low on the
        // stems and the cool sky at the tops of the leaves.
        float night=step(1.5,treeSky);
        float high=smoothstep(.38,.91,vMapUv.y);
        float value=dot(diffuseColor.rgb,vec3(.27,.63,.10));
        vec3 dusk=diffuseColor.rgb*vec3(.37,.26,.4)+value*vec3(.11,.052,.096);
        vec3 sky=mix(vec3(.19,.106,.086),vec3(.066,.102,.143),high);
        vec3 moon=value*sky+diffuseColor.rgb*vec3(.036,.028,.079);
        float street=(1.-smoothstep(16.,23.,abs(treePosition.x)))*
          (1.-smoothstep(64.,84.,abs(treePosition.z+53.)));
        vec3 accent=mix(vec3(1.,.032,.181),vec3(.014,.51,1.),smoothstep(55.,76.,-treePosition.z));
        float side=smoothstep(.305,.71,vMapUv.x);
        vec3 lamps=mix(accent,vec3(1.,.45,.15),side);
          float rim=smoothstep(.10,.39,abs(vMapUv.x-.5));
          moon+=street*lamps*(value+.025)*mix(.64,.148+.30*rim,high);
        diffuseColor.rgb=mix(dusk,moon,night);
      }`);
    s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`
      vec3 toEye=cameraPosition-instanceMatrix[3].xyz;
      vec3 across=normalize(vec3(toEye.z,0.,-toEye.x));
      vec3 transformed=vec3(position.x,position.y,0.);
    `).replace('#include <project_vertex>',`
      vec3 local=across*transformed.x+vec3(0.,transformed.y,0.);
      vec3 cardPosition=instanceMatrix[3].xyz+local*length(instanceMatrix[1].xyz);
      treePosition=cardPosition;
      vec4 mvPosition=viewMatrix*vec4(cardPosition,1.);
      gl_Position=projectionMatrix*mvPosition;
    `);
  };
  return new T.Mesh(geo,material)
}

