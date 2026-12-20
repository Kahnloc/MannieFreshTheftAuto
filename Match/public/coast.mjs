import * as T from './lib/three.js';
import {rng} from './city.mjs';

// Same sky directions on the native and WebGL domes. Work in a local
// tangent frame so the high-frequency cloud edge stays fixed when turning.
export const moonlight=`
  vec3 pole=normalize(vec3(.611,.431,-.837));
  vec3 east=normalize(cross(pole,vec3(0.,1.,0.)));
  vec3 high=cross(east,pole);
  vec2 skyXY=vec2(dot(nightRay,east),dot(nightRay,high));
  float gap=length(nightRay-pole);
  vec3 midnight=mix(vec3(.061,.052,.083),vec3(.004,.007,.015),smoothstep(0.,.34,ht));
  midnight+=vapor*vec3(.012,.016,.026);
  if(gap<.49){
      // Distinct puffs within a high bank. Moderate elongation at cloud
      // scale, then isotropic erosion and silver lining on the lit side.
      vec2 xy=vec2(19.3*skyXY.x,24.6*skyXY.y-1.4*skyXY.x)+vec2(4.2,-8.3);
        xy+=.14*sin(xy.yx*2.43+.63*cos(xy*3.27));
    float stratus=0.;
    float ripple=0.;
      float fineMist=0.;
    float amp=.49;
    for(int octave=0;octave<5;octave++){
      vec2 cell=floor(xy);
      vec2 f=fract(xy);
      f=f*f*f*(f*(f*6.-15.)+10.);
      vec4 h=fract((cell.x+vec4(0.,1.,0.,1.))*.1637+(cell.y+vec4(0.,0.,1.,1.))*.3581);
      h*=h+17.31;
      h=fract(h*(h+4.73));
      float a=mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
        stratus+=amp*a;
        if(octave>1)fineMist+=amp*(a-.5);
      ripple+=amp*(.49-abs(a-.49));
      xy=vec2(xy.x*1.62-xy.y*1.31,xy.x*1.31+xy.y*1.62)+
         vec2(3.4,7.1)+vec2(.71,-1.05)*(a-.5);
      amp*=.559;
    }
        float mass=stratus+.153*ripple+.048*vapor+.61*fineMist;
      float haze=.37+.63*smoothstep(.011,.052,gap+fineMist*.092);
      float cover=smoothstep(.55,.767,mass)*haze;
      float fringe=cover*(1.-smoothstep(.648,.877,mass));
    float beam=exp(-gap*11.3);
      float falloff=1.-smoothstep(.126,.42,gap);
    midnight+=vec3(.59,.79,1.)*falloff*(.019*exp(-gap*5.)+.057*beam+
                 (.0035+.12*beam)*cover+(.007+.245*beam)*fringe*max(0.,ripple*4.-.6+fineMist));
    if(gap<.017){
      // Dark basaltic regions and brighter crater rims across the disc.
      vec2 uv=skyXY/.014;
      float r=length(uv);
      vec2 basinA=(uv-vec2(-.32,.16))*vec2(1.7,2.55);
      vec2 basinB=(uv-vec2(.45,.28))*vec2(2.65,2.03);
      vec2 basinC=(uv-vec2(.06,-.39))*vec2(3.4,4.2);
        float m=min(length(basinA),min(length(basinB),length(basinC)));
        // Fixed angular coordinates on the moon. The two pitches still
        // resolve at a projected diameter of 20-28 pixels.
        vec2 crust=uv*4.8+vec2(2.47,7.93);
        float craters=0.;
        for(int passIndex=0;passIndex<2;passIndex++){
          vec2 cell=floor(crust),t=fract(crust);
          t*=t*(3.-2.*t);
          vec4 h=fract((cell.x+vec4(0.,1.,0.,1.))*.2633+(cell.y+vec4(0.,0.,1.,1.))*.3617);
          h=fract((h*19.83+8.65)*h);
          craters+=(mix(mix(h.x,h.y,t.x),mix(h.z,h.w,t.x),t.y)-.5)*(passIndex==0?1.:.56);
          crust=vec2(1.64*crust.x+1.25*crust.y,1.64*crust.y-1.25*crust.x);
        }
        float maria=1.-smoothstep(.48,1.14,m+.82*craters);
        float terrain=1.17+.91*craters-.893*maria;
      float limb=.78+.22*sqrt(max(0.,1.-r*r));
      float shine=1.-smoothstep(.0127,.0151,gap);
        midnight+=vec3(2.83,3.56,4.48)*shine*max(.087,terrain)*limb*(1.-.24*cover);
    }
  }
`;

// Daylight over the exposed bay. Keep a low bank of marine haze above
// the horizon, with less diffusion and smaller wisps over open water.
export const bayDaylight=`
  float offshore=smoothstep(545.,1020.,shoreZ);
  vec3 seaward=mix(vec3(.436,.598,.781),highBay,smoothstep(.014,.256,ht));
  float wisp=coverage*(.028+.127*smoothstep(.04,.26,depth));
  seaward=mix(seaward,white,wisp)+max(directSky-1.,vec3(0.,0.,0.));
  daylight=mix(daylight,seaward,offshore);
`;

// The sky and distant ridgelines sit outside the game district. Use the
// ordinary scene depth buffer so foreground silhouettes stay perfectly sharp.
export function coast(scene,sky,rock,mobile=false,phase={value:0}){
  const sun=new T.Vector3(-85,73,68).normalize();
  sky.wrapS=T.RepeatWrapping;
  const dome=new T.Mesh(new T.SphereGeometry(1,48,28),new T.ShaderMaterial({
    uniforms:{clearSky:{value:sky},sunDir:{value:sun},portSky:phase},
    side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 line;
      void main(){
        line=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      varying vec3 line;
      uniform sampler2D clearSky;
      uniform float portSky;
      uniform vec3 sunDir;
      float hashCloud(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
        q+=dot(q,q.yzx+19.19);
        return fract((q.x+q.y)*q.z);
      }
      float cloudLayer(vec2 x){
        vec2 p=floor(x),f=fract(x);
        f=f*f*(3.-2.*f);
        return mix(mix(hashCloud(p),hashCloud(p+vec2(1.,0.)),f.x),
                   mix(hashCloud(p+vec2(0.,1.)),hashCloud(p+1.),f.x),f.y);
      }
      void main(){
        vec3 ray=normalize(line);
        float ht=clamp(ray.y,0.,1.);
        float day=max(0.,dot(ray,sunDir));
        float u=atan(ray.z,ray.x)*.15915494+.5;
        float elevation=asin(ht);
        // The captured sky has a low sun. Align its disc to our direct
        // light around that azimuth, preserving clouds overhead.
        float sector=smoothstep(.56,1.,dot(normalize(ray.xz+vec2(.0001)),normalize(sunDir.xz)));
        float stretch=mix(elevation*.219,.129+(elevation-.590)*1.47,smoothstep(.54,.65,elevation));
        float v=mix(elevation,stretch,sector);
        vec3 cloud=texture2D(clearSky,vec2(u-.2555,.5+v*.31830989)).rgb;
        vec3 blue=mix(vec3(.38,.62,1.02),vec3(.038,.183,.51),smoothstep(.04,.76,ht));
        vec3 sky=mix(blue,cloud*vec3(.69,.92,1.05),.61);
        vec3 light=vec3(1.,.771,.469);
        sky+=light*(.056*pow(day,4.)+.64*pow(day,48.)+10.*pow(day,3650.));
        vec3 coastHaze=mix(vec3(.78,.89,1.09),vec3(1.28,.994,.745),pow(day,4.));
        sky=mix(coastHaze,sky,smoothstep(.0,.30,ht));
        if(portSky<.5){
          // Tangent-plane cumulus. Derive the light-facing slope from each
          // noise cell analytically so its shading is independent of resolution.
          vec2 q=vec2(-ray.z,ray.x)*1.76/(ht+.137)+vec2(3.47,1.76);
          vec2 towardLight=normalize(vec2(-.68,-.85));
          float weight=.405;
          float billow=0.;
          float relief=0.;
          float textureDetail=0.;
          for(int i=0;i<7;i++){
              vec2 ij=floor(q);
              vec2 f=fract(q);
              vec2 t=f*f*(3.-2.*f);
              vec4 cx=ij.x+vec4(0.,1.,0.,1.);
              vec4 cy=ij.y+vec4(0.,0.,1.,1.);
              vec4 v=fract(cx*.1031+cy*.2137);
              v*=v+19.19;
              v=fract(v*(v+3.24));
              float a=mix(v.x,v.y,t.x);
              float b=mix(v.z,v.w,t.x);
              float h=mix(a,b,t.y);
              vec2 slope=6.*f*(1.-f)*vec2(mix(v.y-v.x,v.w-v.z,t.y),b-a);
              billow+=weight*h;
              relief-=sqrt(weight)*dot(slope,towardLight);
              if(i>=2)textureDetail+=weight*(.53-abs(2.*h-1.));
              q=vec2(q.x*1.86-q.y*.92,q.x*.92+q.y*1.86);
              towardLight=vec2(towardLight.x*.896-towardLight.y*.443,
                                 towardLight.x*.443+towardLight.y*.896);
              weight*=.61;
          }
          float coast=smoothstep(.015,.09,ht)*(1.-smoothstep(.34,.68,ht));
          float depth=billow+.62*textureDetail-.542-.091*smoothstep(.17,.38,ht);
          float coverage=smoothstep(-.061,.071,depth)*coast;
          float edge=1.-smoothstep(.018,.075,depth);
          float brightness=clamp(.105+.68*ht+.29*relief+.184*edge+
                                    1.46*textureDetail-.36*smoothstep(.07,.25,depth),0.,1.);
          vec3 white=mix(vec3(.424,.508,.657),vec3(1.47,1.475,1.512),brightness);
          float clear=smoothstep(.032,.29,ht)*(1.-.76*pow(day,5.));
          vec3 azure=mix(vec3(.26,.465,.772),vec3(.016,.084,.264),smoothstep(.024,.265,ht));
          // The marine layer lightens low sky without grading the street
          // or the sunset and night environments.
          float marine=1.-smoothstep(.09,.52,ht);
          vec3 base=mix(sky*vec3(.78,.89,1.03),azure,.86*clear);
          base=mix(base,vec3(.545,.707,.904),marine*.62);
          float shoreZ=cameraPosition.z;
          vec3 highBay=vec3(.081,.158,.303);
          vec3 directSky=base;
          vec3 daylight=mix(base,white,.965*coverage);
          ${bayDaylight}
          sky=daylight;
        }
        if(portSky>.5){
          float luminance=dot(cloud,vec3(.21,.72,.07));
          vec2 layer=ray.xz/(ht+.072);
          float belt=.55*cloudLayer(layer*1.18)+.28*cloudLayer(layer*2.9)+.12*cloudLayer(layer*8.51)+.05*cloudLayer(layer*19.);
          float vapor=smoothstep(.392,.693,belt+.112*luminance)*smoothstep(0.,.056,ht);
          float sunset=pow(max(0.,dot(ray,normalize(vec3(.45,.061,-.87)))),5.);
          // The coast cools in the earth's shadow. A low bank of clouds
          // catches orange light along its upper edge, with darker bases.
          float altitude=ht+.042*(belt-.48);
          float bank=cloudLayer(ray.xz*4.7+vec2(1.8,-2.1));
          float shelf=.029+.057*bank+.027*(belt-.5);
          float shade=1.-smoothstep(shelf-.023,shelf+.012,ht);
          float edge=exp(-abs(ht-shelf)*81.)*(.25+.75*sunset);
          vec3 ember=mix(vec3(1.13,.185,.29),vec3(2.49,.825,.32),sunset);
          vec3 zenith=mix(vec3(.146,.049,.224),vec3(.58,.264,.314),sunset);
          vec3 evening=mix(ember,zenith,smoothstep(.088,.37,altitude));
          evening*=mix(vec3(.77,.29,.71),vec3(1.),smoothstep(.021,.142,altitude));
          vec3 backlit=mix(vec3(.126,.053,.224),vec3(.368,.08,.195),sunset);
          evening=mix(evening,backlit,.70*vapor);
          evening=mix(evening,vec3(.094,.041,.154)+vec3(.14,.04,.072)*belt,.93*shade);
          evening+=vec3(.42,.075,.063)*edge*(1.-vapor*.69);
          float inland=1.-smoothstep(545.,1020.,cameraPosition.z);
          vec3 afterglow=mix(vec3(1.86,.808,1.97),vec3(.659,.394,1.38),smoothstep(.05,.48,ht));
          afterglow=mix(afterglow,vec3(.566,.209,.762),vapor*.81);
          afterglow+=vec3(.21,.103,.25)*edge-.12*shade;
          // Peach light through gaps above the low purple cloud bank.
          float halo=smoothstep(.05,.136,altitude)*(1.-smoothstep(.165,.34,altitude));
          evening+=vec3(1.45,.95,.51)*halo*(.76+.24*sunset)*(1.-.71*vapor)*(1.-inland);
          evening=mix(evening,afterglow,.85*inland);
          sky=evening;
          if(portSky>1.5){
            vec3 nightRay=ray;
            ${moonlight}
            sky=midnight;
          }
        }
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  dome.frustumCulled=false;dome.renderOrder=901;scene.add(dome);

  // Two independent layers, with separate foothills, folded slopes and
  // atmospheric scattering. The southern opening faces the sea.
  const rand=rng(62972),table=Array.from({length:1024},()=>rand());
  const noise=t=>{
    const i=Math.floor(t),v=t-i;
    return T.MathUtils.lerp(table[i&1023],table[(i+1)&1023],v*v*(3-2*v))
  };
  const points=[],uv=[],indices=[],n=mobile?360:720,rows=mobile?9:18;
  for(let layer=0;layer<2;layer++){
    const base=points.length/3;
    for(let j=0;j<=rows;j++){
      const f=j/rows;
      for(let i=0;i<=n;i++){
        const a=(i/n-.5)*Math.PI*1.59,theta=51+layer*270+a*3.92;
        const h=theta+.38*f+.105*noise(theta*15+f);
        const ridge=.32+.63*noise(h)+.27*noise(h*3.6)+.14*noise(h*9.8)+.055*noise(h*31.9)+.018*noise(h*96.);
        const r=(layer?2780:1840)-f*540+125*noise(h*2.3);
        const edge=T.MathUtils.smoothstep(Math.min(i,n-i),0,n/8);
        const y=ridge*(layer?124:76)*edge*(1-f*f)-f*145-25;
        points.push(r*Math.sin(a),y,-r*Math.cos(a));uv.push(i/n*117+f*1.2,f*3.4);
        if(i<n&&j<rows){
          const k=base+j*(n+1)+i;
          indices.push(k,k+1,k+n+1,k+n+1,k+1,k+n+2)
        }
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
  const terrain=new T.Mesh(geo,new T.ShaderMaterial({
    uniforms:{sunDir:{value:sun},strata:{value:rock},portSky:phase,cityMist:{value:scene.fog?.color??new T.Color(0xb58bcd)}},
    side:T.DoubleSide,
    vertexShader:`
      varying vec3 norm,loc;
      varying vec2 rockUV;
      void main(){
        norm=normal;loc=position;rockUV=uv;
        vec4 clip=projectionMatrix*viewMatrix*vec4(position,1.);
        gl_Position=clip;
      }`,
    fragmentShader:`
      uniform sampler2D strata;
      uniform vec3 cityMist;
      uniform float portSky;
      uniform vec3 sunDir;
      varying vec3 norm,loc;
      varying vec2 rockUV;
      void main(){
        vec3 view=loc-cameraPosition;
        float distanceHaze=smoothstep(700.,3100.,length(view));
        float falloff=smoothstep(.0,.128,normalize(view).y);
        float light=clamp(.52+.55*dot(normalize(norm),sunDir)+.44*(texture2D(strata,rockUV).r-.31),0.,1.);
        vec3 slope=mix(vec3(.09,.149,.225),vec3(.397,.371,.313),light);
        float heat=pow(max(0.,dot(sunDir,normalize(view))),4.);
        vec3 haze=mix(vec3(.53,.713,.916),vec3(1.13,.85,.651),heat);
        gl_FragColor=vec4(mix(haze,slope,falloff*(.91-.64*distanceHaze)),1.);
        if(portSky>.5)gl_FragColor.rgb*=portSky>1.5?vec3(.034,.031,.074):vec3(.48,.166,.325);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // The distant buildings use Three's output-space fog. Bring the
        // ridge to the same horizon colour without losing the crest.
        if(portSky>.5&&portSky<1.5){
          float inland=1.-smoothstep(545.,1020.,cameraPosition.z);
          vec3 dusk=vec3(.094,.047,.149)*(.52+.23*light+.19*distanceHaze);
          gl_FragColor.rgb=mix(linearToOutputTexel(vec4(dusk,1.)).rgb,gl_FragColor.rgb,inland);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(cityMist,1.)).rgb,
                               (.93-.25*falloff)*inland);
        }
      }`
  }));
  terrain.frustumCulled=false;terrain.renderOrder=900;scene.add(terrain);
}

