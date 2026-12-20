import * as T from './lib/three.js';
import {fleet,clamp,rng,isBike} from './city.mjs';

// The source shells face +Z before the scene's half turn, so +X is left.
// Dents live on the GPU in model space. Shared positions, UVs, normals and
// maps stay immutable. Shadow casting uses the same vertex displacement.
const panelVertex=`
uniform vec3 boxSize;
uniform vec4 panelDamage;
uniform vec4 crushOffset;
uniform float wreck;
uniform vec4 contactMarks[6];
varying vec3 shellPoint;
varying float fold;
void buckle(inout vec3 p){
  shellPoint=p;
  vec3 q=p/boxSize;
  float end=q.z>0.?panelDamage.x:panelDamage.y;
  float door=q.x>0.?panelDamage.z:panelDamage.w;
  float bias=q.z>0.?crushOffset.x:crushOffset.y;
  float post=q.x>0.?crushOffset.z:crushOffset.w;
  end*=clamp(1.+.85*bias*q.x-.28*abs(bias),.14,1.48);
  door*=clamp(1.+1.12*post*q.z-.21*abs(post),.15,1.52);
  float nose=end*smoothstep(.46,1.,abs(q.z));
  float side=door*smoothstep(.51,.98,abs(q.x))*(1.-smoothstep(.54,.98,abs(q.z)));
  float wave=cos(7.2*p.y+3.9*p.x+2.8*p.z)+.34*sin(17.*p.x+7.*p.z);
  float pinch=0.;
  for(int i=0;i<6;i++){
    vec4 mark=contactMarks[i];
    vec3 delta=p-mark.xyz;
    float r=mark.w;
    float d=dot(delta,delta);
    pinch+=max(0.,1.-d/(r*r+.00001))*r*.39;
  }
  pinch=min(pinch,.18);
  float crown=smoothstep(.42,1.,q.y);
  float crease=max(0.,1.-7.*abs(abs(q.z)-.738-.092*q.x));
  fold=max(nose,side)+pinch*2.+crease*end*.22;
  p.z-=q.z*(nose*(.36+.054*wave)+pinch);
  p.x-=q.x*(side*(.178+.044*wave)+.13*pinch+pinch*(1.-abs(q.z)));
  p.y+=smoothstep(.12,.46,q.y)*(.063*wave*nose+.022*wave*side-.32*pinch+crease*end*.13);
  p.y-=crown*(.13*max(side,nose)+wreck*(.27+.034*wave));
}
`;
const panelFragment=`
uniform vec3 boxSize;
uniform vec4 panelDamage;
uniform float wreck;
uniform vec4 contactMarks[6];
varying vec3 shellPoint;
varying float fold;
float chipNoise(vec2 p){
  vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float crackWeb(vec2 uv,float amount){
  float d=length(uv),angle=atan(uv.y,uv.x+.00001)*2.1;
  float k=floor(angle+.5);
  float ray=abs(fract(angle+.5+.084*sin(d*37.+k)+.06*sin(d*80.))-.5)*d;
  float ring=abs(fract(d*12.+.31*sin(angle*2.4)+.12*cos(angle*9.))-.5);
  float rad=.022+.41*amount+.16*chipNoise(vec2(k,2.));
  float bar=1.-smoothstep(.002,.011,ray);
  bar=max(bar,.66*(1.-smoothstep(.01,.056,ring))*(1.-smoothstep(.05,.24,d)));
  return max(bar,1.-smoothstep(.012,.037,d))*(1.-smoothstep(rad*.45,rad,d));
}
`;
const battered=`
  vec3 q=shellPoint/boxSize;
  bool towardEnd=abs(q.x)<.62;
  float glassDamage=towardEnd?(q.z>0.?panelDamage.x:panelDamage.y):(q.x>0.?panelDamage.z:panelDamage.w);
  float cabinHeight=boxSize.y>2.27?.63:.79;
  vec2 uv=towardEnd?vec2(shellPoint.x,(shellPoint.y-cabinHeight*boxSize.y)*1.6):
                     vec2(shellPoint.z-.14,shellPoint.y-.78*boxSize.y);
  float fracture=0.;
  if(glazing>.1&&glassDamage>.12){
    vec2 centre=vec2(.11,0.);
    for(int i=0;i<6;i++){
      vec4 mark=contactMarks[i];
      if(mark.w==0.)continue;
      vec3 local=mark.xyz/boxSize;
      bool end=abs(local.z)>abs(local.x);
      bool same=end?q.z*local.z>0.:q.x*local.x>0.;
      if(end!=towardEnd||!same)continue;
      centre.x=clamp(end?mark.x:mark.z-.14,-.41,.41);
      centre.y=clamp(mark.y-cabinHeight*boxSize.y,-.11,.11);
      break;
    }
    fracture=crackWeb(uv-centre,glassDamage);
    if(glassDamage>.57)fracture=max(fracture,crackWeb(uv+vec2(.36,.024),glassDamage*.85));
    fracture*=glazing;
  }
  float polish=0.,soot=0.;
  for(int i=0;i<6;i++){
    vec4 mark=contactMarks[i];
    if(mark.w<=0.)continue;
    float d=distance(shellPoint,mark.xyz)/mark.w;
    if(d>=1.23)continue;
    float k=d+.1*sin(shellPoint.x*134.+shellPoint.z*173.+shellPoint.y*79.);
    polish=max(polish,(1.-smoothstep(.04,.28,abs(k-.48)))*.91);
    soot=max(soot,1.-smoothstep(.36,.92,k));
  }
  vec2 scrape=vec2(shellPoint.z+shellPoint.x,.86*shellPoint.y+.095*shellPoint.x);
  float grit=chipNoise(floor(scrape*vec2(14.,135.)));
  float scratch=smoothstep(.86,.99,grit)*smoothstep(.22,.79,fold);
  scratch*=.2+.57*(1.-smoothstep(.22,.32,abs(q.y-.39)));
  float hot=chipNoise(floor(scrape*23.));
  float bruise=clamp(fold*(.6+hot*.41),0.,1.);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.018,.019),max(.76*bruise,soot));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.413,.395),max(scratch,polish));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.78,.84),fracture);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.016,.014,.013)*(.36+hot*1.37+grit*.49),wreck*.991);
  roughnessFactor=mix(roughnessFactor,.84,max(wreck,max(bruise,soot)));
  metalnessFactor=mix(metalnessFactor,.22,max(wreck,bruise));
  totalEmissiveRadiance*=1.-max(wreck,smoothstep(.32,.57,fold));
`;

function damagedFinish(source,uniforms){
  const m=source.clone();
  const hook=source.onBeforeCompile;
  m.customProgramCacheKey=()=>source.customProgramCacheKey()+'-fold';
  m.onBeforeCompile=shader=>{
    hook.call(source,shader);
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=panelVertex+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nbuckle(transformed);');
    shader.fragmentShader=panelFragment+shader.fragmentShader.replace('#include <lights_physical_fragment>',
      battered+'\n#include <lights_physical_fragment>');
  };
  return m;
}

function damagedDepth(uniforms){
  const material=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=panelVertex+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nbuckle(transformed);');
  };
  return material;
}

// Panels are baked into the chassis frame and shared by all cars of a type.
// Horizontal rays only need triangles crossing the impact height. Keep the
// immutable source indices and build the height bands once during loading.
const bands=new WeakMap();
const band=y=>Math.floor(y*20);
export function preparePanelContacts(geometry){
  if(bands.has(geometry))return bands.get(geometry);
  const {position}=geometry.attributes,index=geometry.index?.array,rows=new Map();
  const count=index?.length??position.count;
  for(let i=0;i<count;i+=3){
    const a=position.getY(index?.[i]??i),b=position.getY(index?.[i+1]??i+1),c=position.getY(index?.[i+2]??i+2);
    const last=band(Math.max(a,b,c));
    for(let j=band(Math.min(a,b,c));j<=last;j++){
      let row=rows.get(j);
      if(!row)rows.set(j,row=[]);
      row.push(i)
    }
  }
  for(const [j,row] of rows)rows.set(j,new Uint32Array(row));
  bands.set(geometry,rows);
  return rows
}

function tracePanel(meshes,ray){
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit=new T.Vector3();
  let nearest=4,point=null;
  for(const {geometry,material} of meshes){
    const row=preparePanelContacts(geometry).get(band(ray.origin.y));
    if(!row)continue;
    const {position}=geometry.attributes,index=geometry.index?.array;
    const back=material.side===T.BackSide,cull=material.side!==T.DoubleSide;
    for(const i of row){
      a.fromBufferAttribute(position,index?.[i]??i);
      b.fromBufferAttribute(position,index?.[i+1]??i+1);
      c.fromBufferAttribute(position,index?.[i+2]??i+2);
      if(!ray.intersectTriangle(back?c:a,b,back?a:c,cull,hit))continue;
      const distance=ray.origin.distanceTo(hit);
      if(distance<=nearest){
        nearest=distance;
        (point??=new T.Vector3()).copy(hit)
      }
    }
  }
  return point
}

const outward=[[0,0,1],[0,0,-1],[1,0,0],[-1,0,0]];
// A server hit can be on the collision box, several centimetres away from
// the actual car. Trace towards the cabin from the requested panel.
function projectContact(root,meshes,point,zone,box,allowInset){
  const dir=new T.Vector3(...outward[zone]);
  const local=root.worldToLocal(point.clone());
  local.x=clamp(local.x,-box.x*.91,box.x*.91);
  local.y=clamp(local.y,box.y*.16,box.y*.88);
  local.z=clamp(local.z,-box.z*.91,box.z*.91);
  local.addScaledVector(dir,4-local.dot(dir));
  const ray=new T.Ray(local,dir.negate());
  const direct=tracePanel(meshes,ray);
  if(direct||!allowInset)return direct;
  // A box corner can overhang tapered glazing. Move toward the centre
  // on the same face by at most 16 cm. Keep height and depth limits.
  const across=zone<2?'x':'z',edge=local[across];
  for(let i=1;i<=4;i++){
    local[across]=Math.sign(edge)*Math.max(0,Math.abs(edge)-i*.04);
    const hit=tracePanel(meshes,ray);
    if(hit)return hit;
    if(!local[across])break
  }
  return null;
}

export function createWear(t,scars){
  const f=fleet[t];
  const contactMarks=scars.marks;
  const uniforms={
    boxSize:{value:new T.Vector3(f[5]*.5,f[7],f[6]*.5)},
    panelDamage:{value:new T.Vector4(0,0,0,0)},crushOffset:{value:new T.Vector4(0,0,0,0)},
    wreck:{value:0},contactMarks:{value:contactMarks}
  };
  const materials=new Map(),depth=damagedDepth(uniforms);
  function coat(mesh){
    const original=mesh.material;
    if(!materials.has(original))materials.set(original,damagedFinish(original,uniforms));
    mesh.material=materials.get(original);
    mesh.customDepthMaterial=depth;
  }
  function update(state){
    const v=uniforms.panelDamage.value;
    if(state.dmg)v.fromArray(state.dmg).multiplyScalar(.01);
    if(state.buckle)uniforms.crushOffset.value.fromArray(state.buckle).multiplyScalar(.01);
    if(state.down)v.max(wreckShape);
    uniforms.wreck.value=state.down?1:0;
  }
  function impact(anchor,meshes,e){
    const p=projectContact(anchor,meshes,e.point,e.zone,uniforms.boxSize.value,!isBike(t)&&!e.crash);
    if(p){
      contactMarks[scars.cursor].set(p.x,p.y,p.z,e.crash?.29:.088);
      scars.cursor=(scars.cursor+1)%contactMarks.length;
    }
  }
  function dispose(){
    for(const material of materials.values())material.dispose();
    materials.clear();depth.dispose();
  }
  return {coat,update,impact,dispose};
}
const wreckShape=new T.Vector4(.88,.67,.53,.53);

// One transparent, instanced billboard draw per active vehicle. A fixed
// pool recycles smoke, embers and impact sparks. Particle origins use world
// coordinates, so a plume trails behind a moving engine.
const quad=new T.PlaneGeometry();
const particleMaterial=new T.ShaderMaterial({
  depthWrite:false,transparent:true,toneMapped:false,
  vertexShader:`
    attribute vec4 centre;
    attribute vec4 style;
    varying vec2 st;
    varying float phase;
    varying float kind;
    void main(){
      st=uv*2.-1.;
      phase=centre.w;
      kind=style.w;
      vec4 p=viewMatrix*vec4(centre.xyz,1.);
      float c=cos(style.z),s=sin(style.z);
      p.xy+=mat2(c,s,-s,c)*(position.xy*style.xy);
      gl_Position=projectionMatrix*p;
    }
  `,
  fragmentShader:`
    varying vec2 st;
    varying float phase;
    varying float kind;
    float hash(vec2 v){
      vec3 a=fract(v.xyx*vec3(.1031,.103,.0973));
      a+=dot(a,a.yzx+33.33);
      return fract((a.x+a.y)*a.z);
    }
    float noise(vec2 v){
      vec2 p=floor(v),k=smoothstep(0.,1.,fract(v));
      return mix(mix(hash(p),hash(p+vec2(1.,0.)),k.x),
                 mix(hash(p+vec2(0.,1.)),hash(p+vec2(1.)),k.x),k.y);
    }
    void main(){
      vec2 p=st;
      float d=length(p),opacity=1.-phase;
      vec3 rgb;
      if(kind<.5){
        vec2 q=p*3.+vec2(0.,-phase*2.);
        float density=.64*noise(q)+.36*noise(q*2.7);
        rgb=mix(vec3(.019,.017,.018),vec3(.134,.123,.122),density);
        opacity*=(1.-smoothstep(.26,.95,d+.44*(density-.53)))*.85;
      }else if(kind<1.5){
        vec2 q=p*vec2(2.7,1.4)-vec2(0.,phase*5.);
        p.x=p.x*(1.15+.57*p.y)+.61*(noise(q)-.5);
        float edge=length(p)+.3*(noise(q*2.4)-.48);
        float heat=clamp(1.-edge-phase*.33+.39*(noise(q*3.)-.5),0.,1.);
        rgb=mix(vec3(.68,.031,.001),vec3(2.8,.4,.008),smoothstep(.06,.49,heat));
        rgb=mix(rgb,vec3(5.,2.3,.27),smoothstep(.46,.85,heat));
        opacity*=(1.-smoothstep(.34,.89,edge))*(1.-smoothstep(.66,1.,d));
      }else{
        rgb=mix(vec3(4.,2.,.41),vec3(1.,.16,.003),phase);
        opacity*=1.-smoothstep(.47,.96,d);
      }
      gl_FragColor=vec4(rgb,opacity);
      #include <colorspace_fragment>
    }
  `
});
export function motorEffects(o,t,index){
  const geo=new T.InstancedBufferGeometry();
  geo.setIndex(quad.index.clone());geo.setAttribute('position',quad.attributes.position.clone());geo.setAttribute('uv',quad.attributes.uv.clone());
  const pool=Array.from({length:84},()=>({position:new T.Vector3(),velocity:new T.Vector3(),life:0}));
  const attribute=key=>{
    const a=new T.InstancedBufferAttribute(new Float32Array(pool.length*4),4);
    a.setUsage(T.DynamicDrawUsage);geo.setAttribute(key,a);return a;
  };
  const centre=attribute('centre'),style=attribute('style');
  const draw=new T.Mesh(geo,particleMaterial);
  draw.name='Vehicle smoke and sparks';
  draw.frustumCulled=false;draw.renderOrder=2;geo.instanceCount=0;o.add(draw);
  const random=rng(index+599),jitter=()=>random()-.5,f=fleet[t],scale=isBike(t)?.61:1;
  const source=new T.Vector3(),secondary=new T.Vector3();
  let cursor=0,smokeTime=0,flameTime=0,scrapeTime=0;
  function emit(kind,point,spread,speed,size,life){
    const p=pool[cursor];
    cursor=(cursor+1)%pool.length;
    p.kind=kind;p.life=p.total=life;p.size=size;
    p.position.copy(point);
    p.position.x+=spread*jitter();p.position.z+=spread*jitter();
    p.angle=jitter()*(kind===1?.79:6.28);
    const spreadSpeed=kind===0?.43:1;
    p.velocity.set(speed*jitter()*spreadSpeed,speed*(.38+.44*random()),speed*jitter()*spreadSpeed);
  }
  function spark(point){
    for(let i=0;i<13;i++)emit(2,point,.12,6.3,.07+random()*.12,.19+random()*.24);
  }
  function update(s,dt){
    const burning=s.down?s.down>300:s.burn>0;
    const smoking=s.down||s.hp<=f[8]*.5||s.engine>=55;
    const wreck=s.down&&burning;
    const strength=wreck?Math.min(1,(s.down-300)/115):0;
    smokeTime-=dt;flameTime-=dt;
    scrapeTime-=dt;
    if(Math.abs(s.tip)>9&&!s.down&&Math.hypot(s.s,s.drift)>4&&scrapeTime<=0){
      secondary.set(s.x,.075,s.z);
      for(let i=0;i<4;i++)emit(2,secondary,.23,3.8,.085+random()*.06,.18+random()*.13);
      scrapeTime=.06
    }
    if(smoking){
      source.set(0,f[7]*(t===5?.55:t===3?.856:.64),-f[6]*(t===3||t===10?-.31:isBike(t)?.063:.32));
      o.localToWorld(source);
      if(smokeTime<=0){
        emit(0,source,scale*.58,2.53+strength,scale*((burning?1.6:.96)+strength*1.25),1.67+strength*.83);
        smokeTime=burning?.1:.16;
      }
      if(burning&&flameTime<=0){
        for(let i=0;i<2;i++)emit(1,source,scale*1.04,1.27,scale*(.76+random()*.58),.26+random()*.32);
        emit(2,source,.72,2.92,.059,.57);
        if(wreck){
          secondary.set(f[5]*jitter()*.71,f[7]*.68,f[6]*(.1+jitter()*.38));
          o.localToWorld(secondary);
          emit(1,secondary,scale*.57,1.97,scale*strength*(1.34+random()*1.16),.42+random()*.31);
          emit(1,source,scale*.82,2.14,scale*strength*(1.76+random()*.93),.64);
          emit(2,secondary,.84,4.22,.042,.67);
          if(random()<.47)emit(0,secondary,scale,3.73,scale*2.4,2.31)
        }
        flameTime=.054;
      }
    }
    let n=0;
    for(const p of pool){
      if(p.life<=0)continue;
      p.life-=dt;
      const phase=1-Math.max(0,p.life/p.total),pos=p.position;
      if(p.kind===2&&p.size>.06)p.velocity.y-=13*dt;
      pos.addScaledVector(p.velocity,dt);
      if(p.kind===0)pos.x+=dt*phase*.96;
      const sz=p.size*(p.kind?1-phase*.37:.45+phase*1.33);
      centre.setXYZW(n,pos.x,pos.y,pos.z,phase);
      style.setXYZW(n,sz*(p.kind===2?.17:p.kind===1?.67:1),sz,p.angle,p.kind);
      n++;
    }
    geo.instanceCount=n;centre.needsUpdate=style.needsUpdate=true;
    return n>0;
  }
  return {update,spark,dispose(){o.remove(draw);geo.dispose()}};
}
