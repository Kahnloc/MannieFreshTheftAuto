import * as T from './lib/three.js';

// Use one multisampled color/depth pass. No duplicate geometry submission.
// The performance profile and devices without renderable half floats keep
// the direct path. The HUD is a separate DOM layer and stays pixel sharp.
export function optics(renderer){
  const gl=renderer.getContext();
  const supported=renderer.extensions.has('EXT_color_buffer_float')&&
    gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES).includes(4);
  let buffer;
  const size=new T.Vector2(),projection=new T.Vector4();
  const values={showroom:{value:0},imageHDR:{value:null},eyeDepth:{value:null},viewSize:{value:size},lens:{value:projection}};
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:values,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      uniform sampler2D imageHDR,eyeDepth;
      uniform float showroom;
      uniform vec2 viewSize;
      uniform vec4 lens;
      varying vec2 st;
      float depthAt(vec2 p){
        float d=textureLod(eyeDepth,p,0.).r;
        return lens.z*lens.w/(lens.w*(1.-d)+lens.z*d);
      }
      vec3 positionAt(vec2 p){
        return vec3((2.*p-1.)*lens.xy,-1.)*depthAt(p);
      }
      // Reconstruct the local surface from whichever neighbour lies on
      // the same side of a silhouette. Avoid dark outlines against the sky.
      vec3 tangentAt(vec3 p,vec2 off){
        vec3 a=positionAt(st+off)-p,b=p-positionAt(st-off);
        return abs(a.z)<abs(b.z)?a:b;
      }
      float contact(vec3 p){
        float z=-p.z;
        if(z<.115||z>108.)return 1.;
        vec3 dx=tangentAt(p,vec2(1./viewSize.x,0.));
        vec3 dy=tangentAt(p,vec2(0.,1./viewSize.y));
        vec3 n=normalize(cross(dx,dy));
        float radius=min(1.69,.21+.051*z);
        float reach=clamp(.46*radius*viewSize.y/(z*lens.y),3.,37.);
        float blockage=0.;
        vec2 stepDir=vec2(.44,.898);
        const mat2 turn=mat2(-.7374,.6755,-.6755,-.7374);
        for(int i=0;i<12;i++){
          float f=(float(i)+.48)/12.;
          vec2 offset=round(stepDir*(1.45+f*f*reach))/viewSize;
          vec3 d=positionAt(st+offset)-p;
          float d2=dot(d,d);
          float access=max(0.,dot(n,d)-.003-.00023*z)*inversesqrt(d2+.000012);
          blockage+=access*max(0.,1.-d2/(radius*radius));
          stepDir=turn*stepDir;
        }
        return 1.-min(.47,.13*blockage)*(1.-smoothstep(53.,106.,z));
      }
      void main(){
        vec3 col=texture2D(imageHDR,st).rgb;
        vec3 at=positionAt(st);
        // Wide-aperture lobby lens only. Keep the full match, including
        // aiming, free of any focus effect.
        if(showroom>0.&&-at.z>showroom){
          float blur=clamp(1.-showroom/max(-at.z,.001),0.,1.)*.0087*viewSize.y;
          vec2 radial=vec2(1.,0.);
          float total=1.;
          for(int i=0;i<24;i++){
            vec2 uv=st+radial*sqrt((float(i)+.5)/24.)*blur/viewSize;
            float keep=smoothstep(showroom,showroom+1.15,depthAt(uv));
            col+=textureLod(imageHDR,uv,0.).rgb*keep;total+=keep;
            radial=mat2(-.7374,.6755,-.6755,-.7374)*radial;
          }
          col/=total;
        }
        float ao=contact(at);
        col*=mix(vec3(ao),vec3(1.),vec3(.0,.045,.092));
        // Restrict diffusion to specular highlights and emissive surfaces.
        vec3 glare=vec3(0.);
        vec2 dir=vec2(.952,.306);
        for(int i=0;i<8;i++){
          vec2 tap=dir*(1.83+float(i)*1.46)/viewSize;
          vec3 hi=textureLod(imageHDR,st+tap,0.).rgb;
          glare+=clamp(hi-1.66,0.,3.);
          dir=mat2(-.7374,.6755,-.6755,-.7374)*dir;
        }
        col+=glare*.005;
        float y=dot(col,vec3(.2126,.7152,.0722));
        col=mix(vec3(y),col,1.055);
        col+=vec3(.0027,.0042,.0062)*(1.-smoothstep(.01,.15,y));
        vec2 edge=st-.5;
        col*=1.-.21*dot(edge,edge);
        gl_FragColor=vec4(max(col,vec3(0.)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  quad.frustumCulled=false;
  const eye=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const present=(scene,camera,profile,showroom=0)=>{
    values.showroom.value=showroom;
    if(!supported||profile==='fast'){
      if(buffer){buffer.dispose();buffer=null;values.eyeDepth.value=values.imageHDR.value=null}
      renderer.render(scene,camera);
      return
    }
    renderer.getDrawingBufferSize(size);
    if(!buffer){
      buffer=new T.WebGLRenderTarget(size.x,size.y,{type:T.HalfFloatType,samples:4,
        depthTexture:new T.DepthTexture(size.x,size.y,T.UnsignedIntType)});
      values.eyeDepth.value=buffer.depthTexture;values.imageHDR.value=buffer.texture
    }
    if(size.x!==buffer.width||size.y!==buffer.height)buffer.setSize(size.x,size.y);
    const m=camera.projectionMatrix.elements;
    projection.set(1/m[0],1/m[5],camera.near,camera.far);
    renderer.setRenderTarget(buffer);
    renderer.render(scene,camera);
    renderer.setRenderTarget(null);
    renderer.render(quad,eye);
  }
  // Match the render pass during compilation. Output colour space and tone
  // mapping change the shader cache key, even on otherwise identical meshes.
  present.hdr=supported;
  present.prepare=async(group,camera,scene,profile)=>{
    if(!supported||profile==='fast')return renderer.compileAsync(group,camera,scene);
    const previous=renderer.getRenderTarget();
    const linear=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType});
    try{
      renderer.setRenderTarget(linear);
      await renderer.compileAsync(group,camera,scene)
    }finally{
      renderer.setRenderTarget(previous);linear.dispose()
    }
  };
  return present
}

