// Ratios are relative to CSS pixels. The second limit keeps a large
// unfolded screen or a tablet from allocating an unbounded render buffer.
const levels=[
  [1.14,820000],[1.32,1040000],[1.52,1330000],[1.75,1760000],[2,2180000]
];
const presets={fast:[1.12,720000],high:[2,2180000],ultra:[2.65,3250000]};

export function mobileRatio(mode,width,height,dpr,level=3){
  const [ratio,pixels]=presets[mode]??levels[level];
  return Math.min(dpr,ratio,Math.sqrt(pixels/Math.max(1,width*height)))
}

// A resized WebGL canvas can disappear from the WebKit compositor even
// while the game continues rendering. Allocate once on Apple touch devices,
// then draw only the requested viewport. Both rotations share the storage.
export function webkitViewport(renderer,canvas){
  let longEdge=0,shortEdge=0;
  return (width,height,ratio,dpr)=>{
    const portrait=height>width;
    const longest=Math.max(width,height),shortest=Math.min(width,height);
    if(!longEdge){
      const gl=renderer.getContext();
      const limit=Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
      // Include space hidden by mobile browser bars at startup. Both
      // orientations share the same landscape buffer, including portrait.
      const display=globalThis.screen;
      const fullW=display?Math.max(longest,display.width,display.height):longest;
      const fullH=display?Math.max(shortest,Math.min(display.width,display.height)):shortest;
      const upper=mobileRatio('ultra',fullW,fullH,dpr);
      const initial=mobileRatio('ultra',longest,shortest,dpr);
      longEdge=Math.min(limit,Math.ceil(Math.max(fullW*upper,longest*initial)));
      shortEdge=Math.min(limit,Math.ceil(Math.max(fullH*upper,shortest*initial)));
      renderer.setDrawingBufferSize(longEdge,shortEdge,1);
      canvas.style.top='auto';canvas.style.right='auto';
      canvas.style.left='0';canvas.style.bottom='0';
      canvas.style.transformOrigin='bottom left';
    }
    const scale=Math.min(ratio,longEdge/longest,shortEdge/shortest);
    const w=Math.max(1,Math.floor(longest*scale)),h=Math.max(1,Math.floor(shortest*scale));
    renderer.setViewport(0,0,w,h);
    renderer.setScissor(0,0,w,h);
    renderer.setScissorTest(true);
    // The WebGL origin is bottom left. The page clips the unused portion.
    canvas.style.width=longest*longEdge/w+'px';
    canvas.style.height=shortest*shortEdge/h+'px';
    canvas.style.transform=portrait?'translateX('+width+'px) rotate(-90deg)':'none';
    canvas.dataset.renderWidth=String(portrait?h:w);canvas.dataset.renderHeight=String(portrait?w:h);
    return portrait
  }
}

// Time rendered frames, not simulation ticks or incoming network packets.
// Require several good windows before going up. Ignore the first frames
// after a fold, mode change or buffer reallocation while the GPU settles.
export class MobileResolution{
  constructor(){this.level=3;this.reset()}
  reset(){
    this.wait=1;this.samples=0;this.elapsed=0;this.slow=0;this.fast=0
  }
  sample(dt){
    if(!(dt>0)||dt>.25){this.reset();return false}
    if(this.wait>0){this.wait-=dt;return false}
    this.elapsed+=dt;this.samples++;
    if(this.elapsed<1)return false;
    const fps=this.samples/this.elapsed;
    this.elapsed=this.samples=0;
    this.slow=fps<42?this.slow+1:0;
    this.fast=fps>=56?this.fast+1:0;
    const prev=this.level;
    if(this.slow>=2)this.level=Math.max(0,prev-1);
    else if(this.fast>=5)this.level=Math.min(levels.length-1,prev+1);
    if(this.level===prev)return false;
    this.reset();
    return true
  }
}
