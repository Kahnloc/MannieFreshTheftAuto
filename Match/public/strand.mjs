import * as T from './lib/three.js';
import {mergeGeometries} from './lib/BufferGeometryUtils.js';
import {rng} from './city.mjs';
import {headland} from './headland.mjs';

// South Strand is scenery beyond the seawall. All measurements start on the
// sand, with +Z facing the water. Nothing here enters the gameplay index.
const V=T.Vector3,PI=Math.PI;
const PAINT=0,CANVAS=1,STEEL=2,GLASS=3,SIGN=4,FLAG=5;
const ACCENT=-1,SHELL=0xf3e8d1,IVORY=0xfff5dd,IRON=0x56676a,TEAK=0x966a46;

function panel(cols,rows,point){
  const positions=[],indices=[],uv=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const u=i/cols,v=j/rows;
    positions.push(...point(u,v));uv.push(u,v);
    if(i<cols&&j<rows){
      const a=j*(cols+1)+i,b=a+cols+1;
      indices.push(a,b,a+1,a+1,b,b+1)
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo
}

// Static parts are merged once per furnishing. The accent colour, finish
// and station number are independent of the instance transform.
function kit(){
  const parts=[],up=new V(0,1,0),quat=new T.Quaternion();
  function add(tone,style,geo){
    const color=tone===ACCENT?[-1,0,0]:new T.Color(tone).toArray();
    const pigment=new T.BufferAttribute(new Float32Array(geo.attributes.position.count*4),4);
    for(let i=0;i<pigment.count;i++)pigment.setXYZW(i,...color,style);
    geo.setAttribute('pigment',pigment);parts.push(geo);
  }
  function box(tone,x,y,z,w,h,d,tilt=0,style=PAINT){
    add(tone,style,new T.BoxGeometry(w,h,d).rotateX(tilt).translate(x,y,z))
  }
  function beam(tone,start,end,size,round=false){
    const a=new V(...start),b=new V(...end),axis=b.clone().sub(a),mid=a.lerp(b,.5);
    const length=axis.length();
    const g=round?new T.CylinderGeometry(size*.5,size*.5,length,7):new T.BoxGeometry(size,length,size);
    g.applyQuaternion(quat.setFromUnitVectors(up,axis.normalize())).translate(...mid.toArray());
    add(tone,round?STEEL:PAINT,g)
  }
  return {add,box,beam,build:()=>mergeGeometries(parts)}
}

function parasol(){
  const {add,beam,build}=kit();
  beam(TEAK,[0,-.06,0],[0,2.81,0],.064,true);
  beam(IVORY,[0,1.69,0],[0,1.84,0],.105,true);
  const count=10;
  for(let i=0;i<count;i++){
    const tint=i%2?ACCENT:IVORY;
    const scallop=(u,r,drop=0)=>{
      const a=(i+u)*2*PI/count,sag=Math.sin(PI*u);
      const radius=r*(1.53-.06*sag);
      const y=2.73-.19*r-.48*r*r-.047*sag*r-drop*(.139+.088*sag);
      return [Math.sin(a)*radius,y,Math.cos(a)*radius]
    };
    add(tint,CANVAS,panel(5,4,(u,v)=>scallop(u,.012+.988*v)));
    add(tint,CANVAS,panel(6,1,(u,v)=>scallop(u,1,v)));
    add(SHELL,CANVAS,panel(5,1,(u,v)=>scallop(u,1,1+v*.127)));
    const mid=scallop(0,.53),tip=scallop(0,1);
    mid[1]-=.028;
    beam(TEAK,[0,1.78,0],mid,.024);
    beam(IVORY,mid,tip,.018);
    beam(IVORY,[0,2.7,0],mid,.022)
  }
  add(SHELL,CANVAS,new T.CylinderGeometry(.058,.263,.097,10).translate(0,2.756,0));
  add(TEAK,PAINT,new T.SphereGeometry(.064,8,5).translate(0,2.858,0));
  return build()
}

function recliner(){
  const {beam,box,add,build}=kit();
  // Slung canvas follows the two folding frames, with piping at the edges.
  for(const s of [-1,1]){
    const x=.354*s;
    beam(SHELL,[x,.352,-.32],[x,.352,.898],.047,true);
    beam(SHELL,[x,.352,-.32],[x,.954,-.827],.047,true);
    beam(IRON,[x,-.024,-.506],[x,.36,.242],.04,true);
    beam(IRON,[x,-.024,.64],[x,.36,-.231],.04,true);
    beam(TEAK,[x,.554,-.42],[x,.554,.256],.047);
    beam(TEAK,[x,.35,.236],[x,.568,.236],.036)
  }
  for(const [y,z] of [[.352,-.32],[.352,.898],[.954,-.827]])
    beam(TEAK,[-.354,y,z],[.354,y,z],.046,true);
  for(let i=0;i<7;i++){
    const point=(u,v,back)=>{
      const x=(i+u)/7-.5,sag=(1.-x*x*4)*.047;
      return [x*.681,.36+(back?.6*v:0)-sag*Math.sin(PI*v),-.32+(back?-.507:1.216)*v]
    };
    for(const back of [true,false])
      add(i%2?IVORY:ACCENT,CANVAS,panel(1,4,(u,v)=>point(u,v,back)))
  }
  box(IVORY,0,.858,-.652,.512,.093,.194,.851,CANVAS);
  return build()
}

function beachTowel(){
  const {add,build}=kit();
  const stripes=[0,.04,.061,.081,.099,.9,.917,.94,.959,1];
  for(let i=1;i<stripes.length;i++){
    add(i%2?ACCENT:IVORY,CANVAS,panel(8,i===5?6:1,(u,v)=>{
      const t=stripes[i-1]+(stripes[i]-stripes[i-1])*v;
      return [(u-.5)*.93,.024+.009*Math.cos(t*14.+u*32.)+.01*Math.sin(t*8.-u*16.),(t-.5)*1.92]
    }))
  }
  return build()
}

function tower(){
  const {add,box,beam,build}=kit();
  const navy=0x19374a,slate=0x436571,red=0xe74829;
  // Braced pilings, planked deck and steps on the landward side.
  for(const x of [-1.61,1.61])for(const z of [-1.54,1.54]){
    beam(TEAK,[x,-.14,z],[x,2.24,z],.217);
    beam(0x825d42,[x,.29,z],[-x,2.05,z],.108);
    beam(0xa37c5a,[x,.29,z],[x,2.05,-z],.111);
    box(IRON,x,.17,z,.232,.112,.232)
  }
  box(navy,0,2.12,0,4.78,.25,4.61);
  for(let i=0;i<23;i++)box(i%3?0xb59472:0xc2a586,0,2.274,(i-11)*.2,4.74,.062,.193);
  for(let i=0;i<12;i++)box(0xbe9261,-.92,.171+i*.192,-6.059+i*.326,1.39,.087,.331);
  for(const x of [-1.535,-.305]){
    beam(TEAK,[x,-.04,-6.1],[x,2.13,-2.35],.138);
    beam(SHELL,[x,1.15,-6.1],[x,3.28,-2.35],.073);
    for(const t of [0,.5,1]){
      const z=-6.1+3.75*t,y=2.13*t;
      beam(SHELL,[x,y,z],[x,y+1.16,z],.074)
    }
  }
  for(const s of [-1,1]){
    for(const y of [2.64,3.215]){
      box(SHELL,s*2.292,y,0,.078,.071,4.5);
      if(s===1)box(SHELL,0,y,2.225,4.59,.077,.076);
      else{
        box(SHELL,-1.947,y,-2.225,.771,.077,.076);
        box(SHELL,1.014,y,-2.225,2.59,.077,.076)
      }
    }
    for(let k=-2;k<=2;k++){
      box(SHELL,s*2.292,2.766,k*1.112,.079,.985,.079);
      if(Math.abs(k)<2&&!(s<0&&k<1))box(SHELL,k*1.14,2.766,s*2.225,.067,.973,.067)
    }
  }
  // Salt-painted siding, wraparound glazing and projecting sun visor.
  box(ACCENT,0,3.512,0,3.08,2.42,2.605);
  for(let i=0;i<7;i++){
    const tone=i===5?IVORY:ACCENT,y=2.389+i*.165;
    for(const s of [-1,1]){
      box(tone,0,y,s*1.317,3.12,.159,.043,-s*.084);
      box(tone,s*1.557,y,0,.046,.159,2.63);
    }
  }
  for(const s of [-1,1]){
    box(slate,s*1.55,3.994,0,.054,1.024,2.561,0,GLASS);
    box(slate,0,3.994,s*1.322,3.049,1.024,.055,0,GLASS);
    for(const v of [-1.5,-.49,.49,1.5])box(SHELL,v,3.994,s*1.362,.08,1.145,.061);
    for(const v of [-1.326,-.44,.44,1.326])box(SHELL,s*1.58,3.994,v,.078,1.145,.067)
  }
  box(IVORY,0,3.469,0,3.35,.089,2.824);
  box(IVORY,-.92,3.394,-1.385,1.084,2.204,.118);
  box(navy,-.92,3.387,-1.456,.926,2.118,.063);
  box(IRON,-.573,3.196,-1.517,.054,.208,.082,0,STEEL);
  add(IVORY,STEEL,new T.TorusGeometry(.24,.04,6,22).translate(-.92,3.91,-1.502));
  add(slate,GLASS,new T.CircleGeometry(.219,24).translate(-.92,3.91,-1.492));
  box(navy,0,4.602,0,3.71,.185,3.182);
  box(SHELL,0,4.816,0,4.237,.185,3.916);
  box(ACCENT,0,4.928,0,4.352,.123,4.018);
  for(let k=-5;k<=5;k++)box(ACCENT,k*.407,5.011,0,.047,.046,3.98);
  // Enamel station plates, a rescue float and a wind-driven safety flag.
  for(const s of [-1,1]){
    box(SHELL,1.014,2.872,s*2.29,2.21,.603,.064);
    add(IVORY,SIGN,new T.PlaneGeometry(2.154,.549).rotateY(s===1?0:PI).translate(1.014,2.872,s*2.325))
  }
  add(red,PAINT,new T.TorusGeometry(.291,.091,8,28).translate(.66,2.962,-1.445));
  for(let i=0;i<4;i++)add(SHELL,PAINT,new T.TorusGeometry(.291,.096,8,4,.33).rotateZ(i*PI/2-.165).translate(.66,2.962,-1.445));
  // A tapered rescue board leans against the outside of the landing.
  const board=new T.SphereGeometry(1,12,18).scale(.305,1.44,.076);
  const pos=board.attributes.position;
  for(let i=0;i<pos.count;i++){
    const y=pos.getY(i);
    pos.setX(i,pos.getX(i)*(1.08+.28*(y/1.44)**2-.086*y));
    pos.setZ(i,pos.getZ(i)-.06*y**2)
  }
  board.computeVertexNormals();
  add(0xffbd25,PAINT,board.rotateX(.391).translate(2.13,1.271,-3.19));
  for(const y of [.3,.49,2.18]){
    const z=-3.19+(y-1.271)*.412;
    add(y===.49?IVORY:red,PAINT,new T.TorusGeometry(.285,.056,6,18).scale(1,.41,1)
      .rotateX(PI/2+.391).translate(2.13,y,z-.06))
  }
  beam(IRON,[-1.295,4.94,.93],[-1.295,6.46,.93],.041,true);
  beam(IVORY,[1.443,4.94,-.841],[1.443,6.96,-.841],.063,true);
  for(let i=0;i<2;i++){
    add(i?red:0xffc031,FLAG,panel(14,2,(u,v)=>[
      1.477+1.627*u,5.884+(i+v)*.453-.114*u,-.841+.12*Math.sin(5.3*u)
    ]))
  }
  return build()
}

function plates(){
  const atlas=document.createElement('canvas');atlas.width=atlas.height=1024;
  const c=atlas.getContext('2d');
  for(let n=0;n<11;n++){
    c.save();c.translate(n%2*512,Math.floor(n/2)*128);
    c.fillStyle='#10354b';c.fillRect(0,0,512,128);
    c.fillStyle='#e95436';c.fillRect(375,0,137,128);
    c.fillStyle='#fff9ea';c.font='bold 29px Arial';c.fillText('P O R T   S O L',23,42);
    c.font='bold 58px Arial';c.fillText('LIFEGUARD',19,105);
    c.font='bold 95px Arial';c.fillText(String(n+1).padStart(2,'0'),390,98);
    c.restore()
  }
  const map=new T.CanvasTexture(atlas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map
}

function paint(maps,enamel){
  const m=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.74});
  m.onBeforeCompile=s=>{
    s.uniforms.breeze=maps.seconds;s.uniforms.canvasMap={value:maps.weave[0]};
    s.uniforms.enamel=enamel;s.uniforms.salt={value:maps.cement};s.uniforms.seaSky={value:maps.env};
    const vary='varying vec4 coating;varying vec3 accent;\n';
    s.vertexShader=vary+'uniform float breeze;attribute vec4 beachColor,pigment;\n'+s.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        coating=vec4(uv,pigment.w,beachColor.w);
        accent=pigment.x<0.?beachColor.rgb:pigment.rgb;
        if(pigment.w>4.5){
          float wind=breeze*3.8+instanceMatrix[3].x;
          transformed.z+=.156*uv.x*sin(uv.x*7.-wind);
          transformed.y+=.074*uv.x*sin(uv.x*4.2-wind);
        }`);
    s.fragmentShader=vary+'uniform sampler2D enamel,canvasMap,salt,seaSky;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float finish=coating.z;
        float cloth=texture2D(canvasMap,coating.xy).g;
        float timber=texture2D(salt,coating.xy*vec2(.68,.058)).g;
        diffuseColor.rgb=accent;
        if(finish<.5)diffuseColor.rgb*=.46+2.24*timber;
        if(abs(finish-1.)<.5||finish>4.5)diffuseColor.rgb*=.53+1.17*cloth;
        if(abs(finish-4.)<.5){
          vec2 index=vec2(mod(coating.w,2.),7.-floor(coating.w*.5));
          diffuseColor.rgb=texture2D(enamel,(index+.012+.976*coating.xy)/vec2(2.,8.)).rgb;
        }`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        if(abs(finish-2.)<.5)roughnessFactor=.315;
        if(abs(finish-3.)<.5)roughnessFactor=.13;`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        if(abs(finish-2.)<.5)metalnessFactor=.66;
        if(abs(finish-3.)<.5)metalnessFactor=.43;`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        if(abs(finish-3.)<.5){
          vec3 reflection=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          vec2 dir=vec2(atan(reflection.z,reflection.x)*.159155+.5,asin(clamp(reflection.y,-1.,1.))*.31831+.5);
          totalEmissiveRadiance+=vec3(.112,.178,.222)*min(vec3(.94),texture2D(seaSky,dir).rgb);
        }`)
  };
  return m
}

function contactShade(rows){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const c=canvas.getContext('2d'),fade=c.createRadialGradient(32,32,0,32,32,32);
  fade.addColorStop(0,'rgba(0,0,0,.34)');fade.addColorStop(.47,'rgba(0,0,0,.2)');
  fade.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=fade;c.fillRect(0,0,64,64);
  const mat=new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  return new T.InstancedMesh(new T.PlaneGeometry().rotateX(-PI*.5),mat,rows.length)
}

// The two rooftop lights sweep through the marine haze. Thin, transparent
// conical surfaces use the eye angle to approximate the path through mist.
// One unlit draw, depth tested against the harbor and skyline.
function searchlights(maps){
  const positions=[],uv=[],indices=[];
  for(const side of [-1,1]){
    const first=positions.length/3;
    for(let i=0;i<=24;i++){
      const a=i*PI/12;
      for(let end=0;end<2;end++){
        const r=.54+end*8.6;
        positions.push(67+25*side+r*Math.cos(a),27+end*146,1156+r*Math.sin(a));
        uv.push(i/24+(side>0?2:0),end);
      }
      const j=first+2*i;
      if(i<24)indices.push(j,j+1,j+2,j+2,j+1,j+3);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
  const material=new T.ShaderMaterial({
    uniforms:{clock:maps.seconds},transparent:true,blending:T.AdditiveBlending,
    depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      uniform float clock;
      varying vec3 radial,eye;
      varying vec2 coord;
      void main(){
        float side=uv.x>1.5?1.:-1.;
        vec2 slope=vec2(-side*(.39+.14*sin(clock*.52+side*.56)),.08*cos(clock*.42+side));
        vec3 p=position;
        p.xz+=slope*uv.y*146.;
        vec2 axis=vec2(cos(uv.x*6.2831853),sin(uv.x*6.2831853));
        radial=vec3(axis.x,-dot(axis,slope)-8.6/146.,axis.y);
        eye=cameraPosition-p;coord=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 radial,eye;
      varying vec2 coord;
      void main(){
        float path=abs(dot(normalize(radial),normalize(eye)));
        float fog=pow(path,3.)*pow(1.-coord.y,1.54);
        vec3 tint=coord.x>1.5?vec3(.14,.055,1.):vec3(.046,.68,1.);
        gl_FragColor=vec4(tint,.38*fog);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  material.forceSinglePass=true;
  const mesh=new T.Mesh(g,material);
  mesh.name='Concert hall light shafts';
  mesh.frustumCulled=false;mesh.visible=false;
  return mesh;
}

export function strand(scene,w,maps){
  let lights;
  const enamel={value:null},material=paint(maps,enamel);
  const base=w.boxes.find(b=>b[2]===1030&&b[5]===60);
  const ground=base?base[1]+base[4]*.5:-.29;
  const batches=[];
  let sail;
  function furnish(){
    sail=headland(scene,maps);
    enamel.value=plates();
    const rand=rng(1086),temp=new T.Object3D();
    const colors=[0x138684,0xe45839,0x1f547e,0xf3ad29,0x69b6ae,0xaf4235];
    const pick=()=>colors[Math.floor(rand()*colors.length)];
    const towers=[],shades=[],seats=[],towels=[],shadows=[];
    function place(list,x,z,yaw,tone,scale=1,index=0){
      temp.position.set(x,ground,z);temp.scale.setScalar(scale);temp.rotation.y=yaw;temp.updateMatrix();
      list.push({x,z,transform:temp.matrix.clone(),tone:new T.Color(tone),index})
    }
    for(let i=-5;i<=5;i++){
      place(towers,i===0?4.1:i*132+(rand()-.5)*27,i===0?1021:1017+rand()*13,
        (rand()-.5)*.27,[0x138b91,0xe66c43,0x399b98,0xe4a12b][(i+5)%4],1,i+5)
    }
    for(let row=0;row<3;row++){
      for(let x=-741;x<742;x+=6.8+rand()*5.3){
        const z=1005.4+row*16.21+rand()*7.2;
        if(rand()<.38||towers.some(t=>Math.abs(t.x-x)<6.2&&Math.abs(t.z-z)<9.8))continue;
        const yaw=(rand()-.5)*.89,tone=pick();
        if(rand()<.22)place(towels,x,z,yaw,tone);
        else{
          place(shades,x,z,yaw,tone,.934+rand()*.153);
          for(const side of [-1,1]){
            const dx=.87*side;
            if(side===1&&rand()<.22)place(towels,x+dx,z+.32,yaw-.22,tone);
            else place(seats,x+dx,z+.29,yaw*.56+side*.12,tone)
          }
        }
      }
    }
    for(const [source,rows,range] of [[tower,towers,331],[parasol,shades,190],[recliner,seats,108],[beachTowel,towels,78]]){
      const geometry=source();
      const palette=new T.InstancedBufferAttribute(new Float32Array(rows.length*4),4);
      geometry.setAttribute('beachColor',palette);
      const mesh=new T.InstancedMesh(geometry,material,rows.length);
      mesh.name='South Strand '+source.name;
      mesh.frustumCulled=false;mesh.castShadow=source!==beachTowel;mesh.receiveShadow=true;
      mesh.count=0;scene.add(mesh);batches.push({rows,mesh,palette,range});
      if(source===beachTowel)continue;
      const [width,length]=source===tower?[7.6,7.43]:source===parasol?[2.4,2.4]:[1.25,2.58];
      for(const {x,z,transform} of rows){
        const shade=transform.clone().scale(new V(width,1,length));
        shade.elements[13]+=.006;
        shadows.push({x,z,transform:shade})
      }
    }
    const shade=contactShade(shadows);
    shade.name='South Strand contact shadows';
    shade.frustumCulled=false;scene.add(shade);
    batches.push({rows:shadows,mesh:shade,range:123})
  }
  let lastX=Infinity,lastZ=Infinity,quality;
  function update(position,profile){
    const lit=maps.air.phase.value>.5&&(position.z-1156)**2+(position.x-67)**2<580**2;
    if(lit&&!lights){lights=searchlights(maps);scene.add(lights)}
    if(lights)lights.visible=lit;
    if(position.z<553){
      if(lastZ!==Infinity){
        for(const {mesh} of batches){mesh.visible=false;mesh.count=0}
        lastZ=Infinity
      }
      return
    }
    if(!batches.length)furnish();
    sail();
    if(quality===profile&&Math.hypot(lastX-position.x,lastZ-position.z)<6)return;
    quality=profile;lastX=position.x;lastZ=position.z;
    const factor=profile==='ultra'?1.33:profile==='fast'?.72:1;
    for(const {mesh,rows,palette,range} of batches){
      let count=0;
      const limit=(factor*range)**2;
      for(const row of rows){
        if((row.x-lastX)**2+(row.z-lastZ)**2>limit)continue;
        mesh.setMatrixAt(count,row.transform);
        if(palette)palette.setXYZW(count,row.tone.r,row.tone.g,row.tone.b,row.index);
        count++
      }
      mesh.visible=count>0;mesh.count=count;
      if(count){
        mesh.instanceMatrix.needsUpdate=true;
        if(palette)palette.needsUpdate=true
      }
    }
  }
  // Compile the instanced paint shader in the loading preview using one
  // patch. Keep the sign atlas and the actual shore geometry lazy.
  update.preview=()=>{
    const patch=new T.PlaneGeometry();
    patch.setAttribute('pigment',new T.Float32BufferAttribute(new Float32Array(16),4));
    patch.setAttribute('beachColor',new T.InstancedBufferAttribute(new Float32Array(4),4));
    return new T.InstancedMesh(patch,material,1)
  };
  return update
}
