import {Group,Scene,Mesh,PerspectiveCamera,WebGLRenderTarget,HalfFloatType} from './lib/three.js';

// During join, prepare textures used in both the street and its reflection.
// Compile alone leaves a synchronous texture upload on the first visible draw.
// Yield between upload batches so the loading screen can still repaint.
export async function prepareSurfaces(renderer,preview,mobile,pause=()=>new Promise(requestAnimationFrame)){
  const textures=new Set();
  preview.traverse(o=>{
    if(!o.isMesh&&!o.isSprite)return;
    // Smoke and its ground mark share one procedural tile. Prepare it
    // with the other static textures, never a framebuffer or video.
    if(o.material?.isShaderMaterial){
      for(const key of ['noiseMap','tile']){
        const t=o.material.uniforms?.[key]?.value;
        if(t?.isDataTexture&&t.image?.data)textures.add(t)
      }
    }
    for(const key of ['map','normalMap','metalnessMap','roughnessMap','aoMap']){
      const t=o.material?.[key];
      if(!t?.isTexture||!t.image||t.isRenderTargetTexture)continue;
      // Large special vehicle maps can stay lazy on memory-limited devices.
      if(mobile&&Math.max(t.image.width,t.image.height)>1024)continue;
      textures.add(t)
    }
  });
  let batch=performance.now();
  for(const t of textures){
    renderer.initTexture(t);
    if(performance.now()-batch>=12){
      await pause();
      batch=performance.now()
    }
  }
}

// Shadow passes draw into depth targets without scene fog, even on foggy
// streets. Compile the preview casters with that same program configuration.
// Keep the real light count and shadow flags. Restore the scene synchronously
// after starting compilation, before the renderer polls for completion.
export async function preparePasses(prepare,preview,camera,scene,profile){
  const casters=[];
  preview.traverse(o=>{if(o.isMesh&&o.material?.isMeshDepthMaterial)casters.push(o)});
  if(!casters.length||!scene.fog)return prepare(preview,camera,scene,profile);
  const depth=new Group();
  depth.add(...casters);
  await prepare(preview,camera,scene,profile);
  const fog=scene.fog;
  try{
    scene.fog=null;
    return prepare(depth,camera,scene,profile)
  }finally{scene.fog=fog}
}

// Program compilation alone can leave the first multisampled draw and
// deformed shadow until the first bullet hits a vehicle. Submit both while
// loading. Keep preview geometry and materials, isolate the shadow maps
// and never write to the scene, HUD or presentation buffer.
export function prepareDamageDraw(renderer,traffic,scene){
  const stage=new Scene(),camera=new PerspectiveCamera(55,1,.1,30);
  stage.fog=scene.fog;
  stage.environment=scene.environment;
  stage.environmentIntensity=scene.environmentIntensity;
  camera.position.set(0,1,7);
  for(const panel of traffic.children){
    if(!panel.customDepthMaterial?.isMeshDepthMaterial)continue;
    const sample=new Mesh(panel.geometry,panel.material);
    sample.castShadow=panel.castShadow;
    sample.receiveShadow=panel.receiveShadow;
    sample.customDepthMaterial=panel.customDepthMaterial;
    stage.add(sample)
  }
  if(!stage.children.length)return;
  scene.traverseVisible(o=>{
    if(!o.isLight)return;
    const light=o.clone(false);
    if(light.castShadow){
      light.shadow.mapSize.set(32,32);
      light.position.set(2,5,4)
    }
    stage.add(light)
  });
  const previous=renderer.getRenderTarget();
  const target=new WebGLRenderTarget(32,32,{type:HalfFloatType,samples:4});
  try{
    renderer.setRenderTarget(target);
    renderer.render(stage,camera)
  }finally{
    renderer.setRenderTarget(previous);
    target.dispose();
    for(const o of stage.children)if(o.isLight&&o.castShadow)o.shadow.dispose();
    stage.clear()
  }
}

// The bundled renderer defers uniform/attribute discovery to the first draw
// even after compilation reports ready. Collect it while the lobby loads.
// Older renderers without that interface can still use their normal lazy path.
export async function prepareBindings(renderer,pause=()=>new Promise(requestAnimationFrame)){
  let start=performance.now();
  for(const program of [...(renderer.info?.programs??[])]){
    program.getUniforms?.();
    program.getAttributes?.();
    if(performance.now()-start>=12){
      await pause();start=performance.now()
    }
  }
}

// CSS radial-gradient(ellipse, transparent 30%, #ff3226be) is sized to
// the farthest corner. In normalized coordinates it stays circular even
// through a phone rotation. Keep premultiplication in the canvas upload.
export function damageTint(image,side){
  const {data}=image;
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const u=(x+.5)/side-.5,v=(y+.5)/side-.5;
    const d=Math.sqrt(2*(u*u+v*v));
    const i=4*(y*side+x);
    data[i]=255;data[i+1]=50;data[i+2]=38;
    data[i+3]=Math.max(0,d-.3)*190/.7;
  }
  return image
}

// First paint of the screen-size CSS gradient and clipped shadow can
// interrupt play. Prepare both during city loading. The real marker keeps
// its CSS, including the edge, clip, transform and fade. Never reveal the HUD.
export async function prepareFeedback(tint,marker){
  if(!tint||!marker||tint.firstElementChild)return;
  const side=768,canvas=document.createElement('canvas');
  canvas.width=canvas.height=side;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  ctx.putImageData(damageTint(ctx.createImageData(side,side),side),0,0);
  canvas.setAttribute('aria-hidden','true');
  canvas.style.cssText='display:block;width:100%;height:100%;pointer-events:none';
  tint.append(canvas);
  tint.style.background='none';
  const sample=document.createElement('div'),arc=document.createElement('div');
  sample.setAttribute('aria-hidden','true');
  sample.style.cssText='position:fixed;inset:0;pointer-events:none;opacity:.01;contain:strict;will-change:opacity';
  arc.style.cssText='position:absolute;left:50%;top:50%;height:min(28vh,225px);aspect-ratio:1;transform:translate(-50%, -50%) rotate(1.35rad)';
  const style=getComputedStyle(marker);
  for(const key of ['border','borderRadius','boxShadow','clipPath'])arc.style[key]=style[key];
  sample.append(arc);
  document.body.append(sample);
  try{
    for(let i=0;i<4;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  }finally{sample.remove()}
}
