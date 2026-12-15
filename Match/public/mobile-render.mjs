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
