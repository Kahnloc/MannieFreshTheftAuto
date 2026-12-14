// All six looks use the match's 14 animation pivots. Geometry, weights,
// clothing, hair cards and occlusion are fitted offline in street-cast.mjs.
import * as T from './lib/three.js';
import {newBody} from './actors.mjs';
import {finish} from './finish.mjs';
import {equipment} from './style-runner.mjs';
import {castNames} from './sim.mjs';

// Close-up glove panels in the undeformed mesh's local coordinates.
// Keep the weave and stitching attached to the cloth through each pose.
const gloveFinish=`
  float u=x-.731;
  float palmZ=bind.z+.05;
  float glove=smoothstep(.632,.642,x);
  if(glove>0. && abs(coat)<.1){
    float aa=clamp(fwidth(x),.0002,.003);
    float grain=.5+.5*cos(x*2180.)*cos((bind.z+bind.y)*1770.);
    float ribs=.5+.5*cos(1290.*(x+bind.z*.23));
    float rim=1.-smoothstep(.001,.001+aa,abs(abs(u+.027)-.012));
    float band=1.-smoothstep(.010,.012,abs(u+.027));
    float cuff=1.-smoothstep(-.012,-.007,u);
    float stitch=.4+.6*smoothstep(-.22,.32,cos((bind.z-bind.y)*1340.));
    float seam=abs(u+.001-abs(palmZ)*.32);
    float piping=(1.-smoothstep(.0005,.001+aa,seam))*stitch;
    float cut=abs(palmZ+.005+u*.37);
    float pad=smoothstep(.012,.019,u)*(1.-smoothstep(.061,.072,u))*(1.-smoothstep(.016,.021,cut));
    float stripes=abs(abs(u+.36*palmZ-.038)-.004);
    float mark=pad*(1.-smoothstep(.001,.002+aa,stripes))*smoothstep(-.014,.005,bind.y-1.398);
    vec3 knit=vec3(.012,.015,.019)*(.77+.44*grain);
    vec3 panel=mix(knit,vec3(.029,.037,.042),pad*.92);
    panel=mix(panel,vec3(.010,.014,.018)*(.76+.58*ribs),cuff);
    float welt=abs(cut-.019);
    panel*=1.-.48*(1.-smoothstep(.0007,.0015+aa,welt))*smoothstep(.01,.024,u);
    panel=mix(panel,vec3(.037,.044,.050)*(.89+.11*cos(x*2130.)),band);
    panel+=vec3(.047,.041,.029)*(piping+.65*rim*stitch);
    panel=mix(panel,vec3(.44,.112,.016),max(mark,.85*rim*step(-.026,u)));
    float edgePad=abs(palmZ+.007-u*.24);
    float ridge=1.-smoothstep(.020,.027,edgePad);
    float knuckle=ridge*smoothstep(.039,.051,u)*(1.-smoothstep(.066,.084,u));
    panel*=1.+.46*knuckle;
    panel*=1.-.31*(1.-smoothstep(.002,.003+aa,abs(u-.068)))*ridge;
    ink=mix(ink,panel*(.73+.42*diffuseColor.r),glove);
  }`;

// Crop and remap just the visible arm triangles. The world avatar and its
// loaded buffers stay immutable. This pass runs once per look, never per frame.
export function cameraSleeves(geo){
  const src=geo.attributes,p=src.position,idx=geo.index.array;
  const arm=new T.BufferGeometry(),vertices=[],remap=new Map(),faces=[];
  for(let j=0;j<idx.length;j+=3){
    if(Math.min(Math.abs(p.getX(idx[j])),Math.abs(p.getX(idx[j+1])),Math.abs(p.getX(idx[j+2])))<=.36)continue;
    for(let n=j;n<j+3;n++){
      if(!remap.has(idx[n])){remap.set(idx[n],vertices.length);vertices.push(idx[n])}
      faces.push(remap.get(idx[n]))
    }
  }
  for(const [key,a] of Object.entries(src)){
    const size=a.itemSize,data=new a.array.constructor(vertices.length*size);
    vertices.forEach((id,j)=>data.set(a.array.subarray(id*size,id*size+size),j*size));
    arm.setAttribute(key,new T.BufferAttribute(data,size,a.normalized))
  }
  arm.setIndex(faces);
  const pos=arm.attributes.position;
  const ramp=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
  for(let j=0;j<pos.count;j++){
    const x=pos.getX(j),s=Math.sign(x),u=Math.abs(x)-.731;
    const h=pos.getY(j)-1.407,z=pos.getZ(j)+.050;
    // The source is cut above the elbows. Continue the hidden ends of
    // both sleeves past the widest phone frustum, including mid-reload.
    if(Math.abs(x)<.55){
      const t=(.55-Math.abs(x))/.19;
      pos.setX(j,x-s*.39*t*t);
      continue
    }
    const cloth=arm.attributes._fabric.getX(j)>.9;
    // Keep the collar rigid on the forearm. Blend into the palm over a
    // small area of soft fabric instead of twisting the whole sleeve.
    if(u>-.12){
      const wrist=s>0?10:4,t=cloth?0:ramp(-.036,.037,u);
      arm.attributes.skinIndex.setXYZW(j,wrist-1,wrist,0,0);
      arm.attributes.skinWeight.setXYZW(j,1-t,t,0,0)
    }
    if(cloth){
      const fold=ramp(-.19,-.065,u);
      const amount=1-fold*.025+.030*fold*Math.sin(u*237+z*28);
      pos.setXYZ(j,x,1.407+h*amount,-.05+z*amount);
      continue
    }
    if(u<-.070)continue;
    const thumb=ramp(.013,.033,z)*ramp(.018,.061,u);
    const tips=ramp(.058,.095,u)*ramp(.019,.066,-h)*(1-thumb);
    const heel=ramp(-.034,.026,u)*(1-ramp(.044,.094,u));
    const du=.012*thumb-.006*tips;
    const dh=s<0 ? -.011*heel+.018*tips+.008*thumb:.007*thumb+.004*tips;
    pos.setXYZ(j,x+s*du,1.407+h+dh,-.05+z-.009*thumb)
  }
  // Smooth the digit joints against the original, welded topology. Split
  // UV seams must move together or they open up in the close camera.
  const welded=new Map(),groups=[];
  for(let j=0;j<pos.count;j++){
    if(Math.abs(pos.getX(j))<.724)continue;
    const id=vertices[j],key=p.getX(id)+','+p.getY(id)+','+p.getZ(id);
    if(!welded.has(key))welded.set(key,{ids:[],ring:new Set()});
    groups[j]=welded.get(key);groups[j].ids.push(j)
  }
  for(let j=0;j<faces.length;j+=3){
    for(let k=0;k<3;k++){
      const a=groups[faces[j+k]],b=groups[faces[j+(k+1)%3]];
      if(a&&b){a.ring.add(b);b.ring.add(a)}
    }
  }
  for(const g of welded.values())g.point=new T.Vector3().fromBufferAttribute(pos,g.ids[0]);
  const mean=new T.Vector3();
  for(const g of welded.values()){
    if(!g.ring.size)continue;
    mean.set(0,0,0);
    for(const q of g.ring)mean.add(q.point);
    mean.divideScalar(g.ring.size).lerp(g.point,.52);
    for(const id of g.ids)pos.setXYZ(id,mean.x,mean.y,mean.z)
  }
  arm.computeVertexNormals();
  return arm
}

function print(ctx){
  ctx.translate(256,256);
  ctx.fillStyle='#162e35';ctx.beginPath();ctx.arc(0,-30,196,0,2*Math.PI);ctx.fill();
  ctx.save();ctx.beginPath();ctx.arc(0,-30,174,0,2*Math.PI);ctx.clip();
  const sky=ctx.createLinearGradient(0,-204,0,60);
  sky.addColorStop(0,'#da3f21');sky.addColorStop(1,'#ffbf55');ctx.fillStyle=sky;ctx.fillRect(-200,-220,400,300);
  ctx.fillStyle='#fff1bf';ctx.beginPath();ctx.arc(38,-67,75,0,2*Math.PI);ctx.fill();
  ctx.fillStyle='#162e35';
  for(let i=0;i<12;i++){
    const y=-32+Math.cos(i*14)*36;
    ctx.fillRect(-178+i*31,y,29,155)
  }
  ctx.fillStyle='#56c7c7';for(let i=0;i<7;i++)ctx.fillRect(-180,45+i*14,360,4+i);
  ctx.restore();
  ctx.fillStyle='#101e22';ctx.font='900 76px Arial';ctx.textAlign='center';ctx.fillText('PORT SOL',0,237)
}
export function wardrobe(models,maps,painted){
  const stamp=painted(print,512,512);
  const sources=castNames.map((name,i)=>{
    const mesh=models['cast'+i].children[0],geo=mesh.geometry,mat=mesh.material;
    mat.map.anisotropy=4;
    if(!geo.attributes._fabric||!geo.attributes.skinWeight||!geo.attributes._cavity)throw new Error('Incomplete rig for '+name);
    return {geo,material:mat}
  });
  function outfit(i,first=false){
    const source=sources[i];
    if(first&&!source.armGeo)source.armGeo=cameraSleeves(source.geo);
    const body=newBody(source,first),mat=body.material;
    mat.customProgramCacheKey=()=>first?'cast-view':'cast-player';
    mat.onBeforeCompile=shader=>{
      shader.uniforms.lookId={value:i};shader.uniforms.portPrint={value:stamp};
      shader.vertexShader='attribute float _fabric,_cavity;varying vec2 fabric; varying vec3 bind;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nfabric=vec2(_fabric,_cavity);bind=position;');
      shader.fragmentShader='uniform int lookId; uniform sampler2D portPrint;varying vec2 fabric; varying vec3 bind;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`#include <color_fragment>
          float ao=fabric.y;
          float x=abs(bind.x),y=bind.y;
          float coat=fabric.x;
          vec3 ink=diffuseColor.rgb;
          // Separate pigments and surface response for the layers of the atlas.
          if(coat>.9){
            float jeans=1.-smoothstep(.917,1.01,y);
            if(lookId==0){
              ink*=mix(vec3(.71,.77,.72),vec3(.26,.31,.39),jeans);
            }else if(lookId==1){
              float denim=dot(ink,vec3(.24,.55,.21));
              ink=mix(denim*vec3(2.95,.54,.28),ink*.72,jeans);
            }else if(lookId==2){
              vec2 uv=vec2((bind.z>0.?1.:-1.)*bind.x,(y-1.28))/.29+.5;
              vec4 art=texture2D(portPrint,clamp(uv,0.,1.));
              if(abs(bind.z)>.067&&x<.145)ink*=mix(vec3(.88,.83,.72),art.rgb,art.a);
            }else if(lookId==3){
              ink=mix(vec3(.17,1.47,1.16)*ink,ink*vec3(.26,.29,.34),jeans);
            }else if(lookId==5)ink*=mix(vec3(1.55,.93,.79),vec3(.58,.46,.35),jeans);
          }
          if(abs(coat)<.05){
            ink*=vec3(.88,.81,.76);
            float shade=1.-.25*exp(-150.*abs(y-1.653));
            ink*=mix(1.,shade,step(.012,bind.z));
            if(lookId==0&&y>1.52&&y<1.65){
              float edge=smoothstep(1.532,1.56,y)*(1.-smoothstep(1.576+x*.72,1.592+x*.74,y));
              float grit=fract(sin(dot(floor(bind.xy*657.),vec2(78.87,15.61)))*2111.);
              ink*=1.-(.52+.24*grit)*edge*smoothstep(-.07,-.025,bind.z);
            }
            if(y>1.18&&x>.688){
              float seam=1.-smoothstep(.001,.002,abs(x-.717));
              ink=vec3(.017,.021,.024)*(.75+.85*ink.r)+seam*vec3(.29,.17,.075);
            }
          }
          ${first?gloveFinish:''}
          diffuseColor.rgb=ink*mix(ao,ao*ao,.38);
        `)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=coat<-.8?.25:coat<0.?.61:coat<.1?.53:coat<.7?.46:.81;
          ${first?'if(x>.642 && abs(coat)<.1)roughnessFactor=.67;':''}`)
      // Soft sky fill on the silhouette as fabric detail becomes subpixel.
      // This still goes through depth testing, tone mapping and city fog.
      if(!first)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float farFill=smoothstep(15.,48.,length(vViewPosition));
        float clothEdge=1.-abs(dot(normal,normalize(vViewPosition)));
        outgoingLight+=vec3(.74,.87,1.)*farFill*(.026+.24*clothEdge*clothEdge);
        #include <opaque_fragment>`);
    };
    finish(body,maps,true,first);
    if(!first)equipment(body,models,i%2===1,0xf3ad24,i);
    return body
  }
  return {sources,outfit}
}
