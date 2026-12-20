import {BufferGeometry,BufferAttribute,Group} from './lib/three.js';

// These ranges delimit one welded island of the project's Tempest. Verify
// the boundary before splitting. World models keep their original index.
const layout=new Map([
  // Positions, indices, first vertex, vertex count, first index, index count.
  [21462,[87825,12722,584,51423,2760]],
  [11897,[42156,7687,389,27807,1698]]
]);
export function separateMagazine(view){
  const model=view.children[0],mesh=model?.children[0],g=mesh?.geometry;
  const range=layout.get(g?.attributes.position.count);
  if(!range||g.index?.count!==range[0]||model.children.length!==1)return null;
  const [,v,n,start,count]=range,source=g.index.array,end=start+count;
  for(let k=0;k<source.length;k++){
    if((source[k]>=v&&source[k]<v+n)!==(k>=start&&k<end))return null
  }
  const fixed=new source.constructor(source.length-count);
  fixed.set(source.subarray(0,start));fixed.set(source.subarray(end),start);
  const section=index=>{
    const geo=new BufferGeometry();
    for(const [name,attribute] of Object.entries(g.attributes))geo.setAttribute(name,attribute);
    geo.setIndex(new BufferAttribute(index,1));
    return geo
  };
  const carriage=new Group(),part=model.clone();
  carriage.name='Tempest magazine';
  mesh.geometry=section(fixed);
  part.children[0].geometry=section(source.slice(start,end));
  carriage.add(part);view.add(carriage);
  return carriage
}

const smooth=(a,b,t)=>{
  const u=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return u*u*(3-2*u)
};
// Offsets in gun space. Pull clear of the well first, then tuck the spent
// magazine below frame. The returning magazine approaches along a wider arc.
export function magazinePose(t){
  const reach=smooth(.035,.215,t)*(1-smooth(.75,.94,t));
  const pull=smooth(.23,.35,t)*(1-smooth(.635,.734,t));
  const out=smooth(.335,.49,t),incoming=1-smooth(.505,.647,t);
  const low=out*incoming,arc=Math.sin(Math.PI*incoming)*out;
  const up=-.079*pull-.342*low+.004*Math.sin(Math.PI*smooth(.734,.775,t));
  const right=-.154*low-.053*arc;
  const forward=.012*pull-.196*low-.036*arc;
  return {reach,up,right,forward}
}
// Only emit a cue once. Reconciliation can rewind a few ticks or skip
// directly into a reload. Do not replay earlier cues on a late snapshot.
const markers=[.211,.318,.729];
// Interruption is cosmetic. Bring the part back into line before seating it,
// then move the wrist to the fore-end. Blend toward the live pose so another
// reload can start immediately without snapping to the bind pose.
function recover(from,to,time){
  if(time===0)return from;
  const align=smooth(0,.145,time),seat=smooth(0,.185,time);
  const wrist=smooth(.14,.235,time),lower=smooth(0,.155,time);
  const mix=(a,b,t)=>a+(b-a)*t;
  to.right=mix(from.right,to.right,align);
  to.forward=mix(from.forward,to.forward,align);
  to.up=mix(from.up,to.up,seat);
  to.reach=mix(from.reach,to.reach,wrist);
  to.tilt=mix(from.tilt,to.tilt,lower);
  if(from.clip&&lower<1){
    const clip={};
    for(const key of Object.keys(from.clip))clip[key]=mix(from.clip[key],to.clip?.[key]??0,lower);
    to.clip=clip
  }
  return to
}
export function magazineClock(){
  let phase=-1,lastLoad=0,span=0,last=null,from=null,time=0;
  return (p,dt,play,tilt=0,clip)=>{
    const held=p?.gun===1&&!p.down&&p.car<0&&!p.preparing&&!p.tumble;
    if(!held){
      phase=-1;lastLoad=span=0;from=last=null;
      return null
    }
    if(!p.load&&phase>.035&&phase<.94){
      from=last;time=0
    }else if(from){
      time+=dt;
      if(time>=.235)from=null
    }
    if(!p.load||!p.loadSpan){
      phase=-1;lastLoad=span=0;
      last=from?recover(from,{right:0,up:0,forward:0,reach:0,tilt:0},time):null;
      return last
    }
    const sample=1-p.load/p.loadSpan;
    if(phase<0||span!==p.loadSpan||p.load>lastLoad+6){
      phase=sample
    }else{
      const old=phase;
      phase=Math.max(old,Math.min(sample+1.5/span,Math.max(sample,phase+dt*60/span)));
      for(let i=0;i<markers.length;i++){
        const at=markers[i];
        if(old<at&&phase>=at&&phase-at<.08)play(i)
      }
    }
    lastLoad=p.load;span=p.loadSpan;
    const pose=magazinePose(phase);
    pose.tilt=tilt;
    if(clip)pose.clip=clip;
    last=from?recover(from,pose,time):pose;
    return last
  }
}
// The camera rig faces backward in bind space. Offset only the support
// chain. The firing wrist and eye never inherit the magazine travel.
export function carryMagazine(body,mount,pose){
  const {reach,up,right,forward}=pose;
  mount.position.set(right,up,-forward);
  const dx=.015*reach-right,dy=.036*reach+up,dz=.09*reach+forward;
  for(let j=8;j<=10;j++){
    const bone=body.skeleton.bones[j],weight=j===8?.48:1;
    bone.position.x+=dx*weight;bone.position.y+=dy*weight;bone.position.z+=dz*weight
  }
}

// Original 22.05 kHz Foley. Catch, sliding polymer rails and the heavier
// seating impulse each have a different filtered tail and secondary tap.
export function magazineSound(cue){
  const slide=cue===1,seat=cue===2;
  const hz=slide?740:seat?342:1380,delay=slide?.054:seat?.024:.014;
  const samples=new Float32Array(slide?3969:seat?3308:2426);
  let seed=1547+cue,low=0,mid=0;
  for(let i=0;i<samples.length;i++){
    const t=i/22050;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/2147483648-1;
    low+=(noise-low)*.093;mid+=(noise-mid)*.58;
    const attack=Math.min(1,t*3100)*Math.exp(-t*(slide?25:seat?59:88));
    const echo=t>delay?Math.min(1,(t-delay)*2300)*Math.exp(-(t-delay)*(slide?38:82)):0;
    const ring=Math.sin(2*Math.PI*hz*t/(1+1.8*t));
    const scrape=slide?1+.32*Math.sin(2*Math.PI*(99-188*t)*t):1;
    const body=(mid-low)*.64+low*.48+ring*(slide?.036:seat?.32:.16);
    samples[i]=Math.max(-1,Math.min(1,body*attack*scrape+((noise-mid)*.46+.15*ring)*echo))
  }
  return samples
}
