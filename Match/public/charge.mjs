import * as T from './lib/three.js';

// Project flowing filaments in bind space. Their surface follows the skin,
// even on the first-person gloves. No material changes during an activation.
export function chargeSurface(s,clock,firstPerson){
  s.uniforms.ionClock=clock;
  s.vertexShader='varying vec3 ionPoint;\n'+s.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nionPoint=position;');
  s.fragmentShader=`
    uniform float ionClock;
    varying vec3 ionPoint;
    float chargeNoise(vec3 p) {
      vec3 r=fract(p*.1031);
      r+=dot(r,r.yxz+33.33);
      return fract((r.x+r.y)*r.z);
    }
    float chargeField(vec3 p){
      vec3 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      vec2 b=vec2(0.,1.);
      return mix(mix(mix(chargeNoise(i),chargeNoise(i+b.yxx),f.x),
                     mix(chargeNoise(i+b.xyx),chargeNoise(i+b.yyx),f.x),f.y),
                 mix(mix(chargeNoise(i+b.xxy),chargeNoise(i+b.yxy),f.x),
                     mix(chargeNoise(i+b.xyy),chargeNoise(i+b.yyy),f.x),f.y),f.z);
    }
  `+s.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    if(ionClock>=0.){
      vec3 coord=ionPoint*${firstPerson?'11.':'5.4'}+vec3(.0,ionClock*1.67,.0);
      float noisy=chargeField(coord)+.33*chargeField(coord*3.6+vec3(.0,.0,ionClock*2.));
      float voltage=abs(noisy-.644);
      float edgeGlow=pow(1.-max(0.,dot(normalize(vViewPosition),normal)),2.4);
      float beam=1.-smoothstep(.002,.013+min(.027,.34*fwidth(voltage)),voltage);
      float aura=exp(-voltage*22.);
      float sweep=.65+.35*sin(ionClock*8.+ionPoint.y*8.);
      vec3 blue=vec3(.003,.21,1.)*(.088+edgeGlow*1.94+aura*.91);
      vec3 core=vec3(.38,1.54,2.6)*(beam*sweep);
      totalEmissiveRadiance+=(blue+core)*${firstPerson?'.74':'1.'};
    }`);
}

// One dynamic ribbon batch per active character. Anchor points are model-space
// joint positions after IK. Thin blue halos and bright cores share a draw.
const routes=[
  [2,3,-.13,.03,-.025],[3,4,-.105,-.035,.045],[8,9,.135,.02,.025],[9,10,.105,.03,.025],
  [5,6,-.155,0,.071],[6,7,-.126,0,-.017],[11,12,.151,0,.079],[12,13,.127,0,-.033],
  [2,8,0,.19,-.205],[8,0,.215,0,-.183],[2,0,-.23,0,-.175],[2,8,0,.115,.219],
  [1,2,-.15,.113,-.065],[1,8,.145,.093,.067]
];
const forearms=[[3,4,-.068,.032,.008],[9,10,.07,.015,.013],[9,10,-.031,.068,-.025],[3,4,.031,.055,-.044]];
const steps=16;
function lightning(first){
  const paths=first?forearms:routes,n=paths.length*(steps+1)*2;
  const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(n*3),3);
  pos.setUsage(T.DynamicDrawUsage);
  const tangent=new T.BufferAttribute(new Float32Array(n*3),3);
  tangent.setUsage(T.DynamicDrawUsage);
  const uv=[],idx=[];
  for(let i=0;i<paths.length;i++)for(let j=0;j<=steps;j++){
    const k=uv.length/2;
    uv.push(-1,j/steps,1,j/steps);
    if(j<steps)idx.push(k,k+1,k+2,k+2,k+1,k+3)
  }
  geo.setAttribute('position',pos);geo.setAttribute('direction',tangent);
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);
  const m=new T.ShaderMaterial({
    depthWrite:false,transparent:true,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec3 direction;
      varying vec2 arcUV;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        vec3 axis=mat3(modelViewMatrix)*direction;
        vec2 side=normalize(vec2(axis.y,-axis.x)+vec2(1.e-6));
        view.xy+=side*uv.x*${first?'.009':'.041'}*(.35+.65*sin(3.14159*uv.y));
        gl_Position=projectionMatrix*view;
        ${first?'gl_Position.z=mix(-gl_Position.w,gl_Position.z,.5);':''}
        arcUV=uv;
      }`,
    fragmentShader:`
      varying vec2 arcUV;
      void main(){
        float u=abs(arcUV.x);
        float beam=1.-smoothstep(.025,.095+min(.35,fwidth(arcUV.x)*.54),u);
        float haze=pow(1.-u,2.6);
        gl_FragColor=vec4(vec3(.41,.7,.98)*beam+vec3(.045,.38,.81)*haze,
                          smoothstep(.0,.12,min(arcUV.y,1.-arcUV.y)));
        #include <colorspace_fragment>
      }`
  });
  m.forceSinglePass=true;
  const mesh=new T.Mesh(geo,m);mesh.frustumCulled=false;mesh.renderOrder=4;
  const points=Array.from({length:steps+1},()=>new T.Vector3()),delta=new T.Vector3();
  const jitter=v=>Math.sin(v*137.22)*.62+Math.cos(v*69.317)*.38;
  function animate(bones,t){
    for(const [i,[a,b,x,y,z]] of paths.entries()){
      const u=bones[a].position,v=bones[b].position;
      const phase=Math.floor(t*16+i/3)+i*171,drift=t*6+i*41;
      for(let j=0;j<=steps;j++){
        const f=j/steps,k=phase+j*12,env=Math.sin(Math.PI*f),size=first?.019:.059;
        const p=points[j].lerpVectors(u,v,f);
        p.x+=env*(x+size*(jitter(k)+.5*Math.cos(drift)));
        p.y+=env*(y+size*jitter(k+13));
        p.z+=env*(z+size*(jitter(k+5)+Math.sin(drift)));
      }
      for(let j=0;j<=steps;j++){
        const p=points[j],k=(i*(steps+1)+j)*2;
        delta.subVectors(points[Math.min(steps,j+1)],points[Math.max(j-1,0)]);
        for(let col=0;col<2;col++){
          pos.setXYZ(k+col,p.x,p.y,p.z);tangent.setXYZ(k+col,delta.x,delta.y,delta.z)
        }
      }
    }
    pos.needsUpdate=tangent.needsUpdate=true
  }
  return {mesh,animate}
}
export function electrify(body,active,time,first=false){
  let fx=body.userData.electric;
  body.userData.ionClock.value=active?time%1024:-1;
  if(!active){if(fx)fx.mesh.visible=false;return}
  if(!fx){
    fx=body.userData.electric=lightning(first);body.add(fx.mesh)
  }
  fx.mesh.visible=true;fx.animate(body.skeleton.bones,time)
}
export function releaseCharge(body){
  const fx=body.userData.electric;
  if(fx){
    body.remove(fx.mesh);fx.mesh.geometry.dispose();fx.mesh.material.dispose();
    delete body.userData.electric
  }
}

