import * as T from './lib/three.js';
import {rng} from './city.mjs';

// The sky and distant ridgelines sit outside the game district. Use the
// ordinary scene depth buffer so foreground silhouettes stay perfectly sharp.
export function coast(scene,sky,rock,mobile=false){
  const sun=new T.Vector3(-85,73,68).normalize();
  sky.wrapS=T.RepeatWrapping;
  const dome=new T.Mesh(new T.SphereGeometry(1,48,28),new T.ShaderMaterial({
    uniforms:{clearSky:{value:sky},sunDir:{value:sun}},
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
      uniform vec3 sunDir;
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
        const y=ridge*(layer?547:293)*edge*(1-f*f)-f*145-25;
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
    uniforms:{sunDir:{value:sun},strata:{value:rock}},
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
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  terrain.frustumCulled=false;terrain.renderOrder=900;scene.add(terrain);
}

