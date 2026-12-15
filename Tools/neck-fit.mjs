// Offline fit of an open Meshy head to the animated MakeHuman torso.
// Slice both meshes, preserving texture splits. A closed strip of skin
// joins the two contours, with identical weights on either side of a UV cut.
import * as T from '../Match/public/lib/three.js';
const tau=Math.PI*2;
const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
const fields={pos:3,norm:3,uv:2,fabric:1,joints:4,weights:4};
const parts=()=>({pos:[],norm:[],uv:[],fabric:[],joints:[],weights:[],indices:[]});
const point=(p,i)=>new T.Vector3().fromArray(p.pos,i*3);
const key=v=>v.toArray().map(x=>Math.round(x*1e7)).join(',');
const weight=(p,i)=>{
  const w=smooth(1.487,1.596,p.pos[3*i+1]);
  p.joints.splice(4*i,4,1,0,0,0);
  p.weights.splice(4*i,4,w,1-w,0,0)
};

function clip(source,out,lo,hi){
  const sourceIds=new Map(),cuts=new Map();
  function add(a,b=a,t=0){
    const i=out.fabric.length;
    for(const [attr,n] of Object.entries(fields)){
      const values=source[attr];
      for(let j=0;j<n;j++)out[attr].push(values[n*a+j]+(values[n*b+j]-values[n*a+j])*t)
    }
    return i
  }
  function original(i){
    if(!sourceIds.has(i))sourceIds.set(i,add(i));
    return sourceIds.get(i)
  }
  function cut(a,b,y){
    if(a>b)[a,b]=[b,a];
    const k=a*65536+b;
    if(!cuts.has(k)){
      const start=source.pos[a*3+1],end=source.pos[b*3+1];
      const i=add(a,b,(y-start)/(end-start));
      out.pos[i*3+1]=y;
      cuts.set(k,i)
    }
    return cuts.get(k)
  }
  for(let k=0;k<source.indices.length;k+=3){
    const tri=source.indices.slice(k,k+3);
    const tag=source.fabric[tri[0]],head=tag===-.19;
    if(!head&&tag!==0){out.indices.push(...tri.map(original));continue}
    const limit=head?hi:lo;
    const kept=tri.map(i=>head?source.pos[3*i+1]>limit:source.pos[3*i+1]<limit);
    const polygon=[];
    for(let j=0;j<3;j++){
      const next=(j+1)%3;
      if(kept[j])polygon.push(original(tri[j]));
      if(kept[j]!==kept[next])polygon.push(cut(tri[j],tri[next],limit))
    }
    for(let j=2;j<polygon.length;j++)out.indices.push(polygon[0],polygon[j-1],polygon[j])
  }
}

// Follow real boundary edges rather than angularly sorting them, since
// the underside of a jaw can cross the same radial line several times.
function contour(p,y){
  const nodes=new Map(),lookup=new Map();
  for(let i=0;i<p.fabric.length;i++)if(p.pos[3*i+1]===y){
    const pt=point(p,i),name=key(pt);
    if(!nodes.has(name))nodes.set(name,{pt,ids:[],links:new Set()});
    const node=nodes.get(name);
    node.ids.push(i);lookup.set(i,node)
  }
  for(let i=0;i<p.indices.length;i+=3)for(let j=0;j<3;j++){
    const a=lookup.get(p.indices[i+j]),b=lookup.get(p.indices[i+(j+1)%3]);
    if(a&&b&&a!==b){a.links.add(b);b.links.add(a)}
  }
  const ring=[];
  let current=[...nodes.values()].sort((a,b)=>b.pt.z-a.pt.z)[0],prev=null;
  do{
    if(current.links.size!==2||ring.length>=nodes.size)throw Error('Open neck section at '+y+' '+key(current.pt)+' '+current.links.size);
    ring.push(current);
    const next=[...current.links].find(v=>v!==prev);
    prev=current;current=next
  }while(current!==ring[0]);
  if(ring.length!==nodes.size)throw Error('Extra contours at '+y+' ('+ring.length+' of '+nodes.size+')');
  const area=ring.reduce((a,n,j)=>{
    const b=ring[(j+1)%ring.length].pt;
    return a+n.pt.z*b.x-n.pt.x*b.z
  },0);
  if(area<0)ring.reverse();
  // Uniform arc length regularizes tiny slivers left by decimation. Retain
  // the average rotation of the source so the strip never spirals.
  let length=0,sin=0,cos=0;
  for(let j=0;j<ring.length;j++){
    ring[j].t=length;
    length+=ring[j].pt.distanceTo(ring[(j+1)%ring.length].pt)
  }
  for(let i=0;i<ring.length;i++){
    const n=ring[i];
    n.t=tau*(.76*n.t/length+.24*i/ring.length);
    const diff=Math.atan2(n.pt.x,n.pt.z+.065)-n.t;
    sin+=Math.sin(diff);cos+=Math.cos(diff)
  }
  const phase=Math.atan2(sin,cos);
  for(const n of ring)n.t=(n.t+phase+tau)%tau;
  return ring.sort((a,b)=>a.t-b.t)
}

function strip(p,lower,upper){
  let i=0,j=0;
  while(i<lower.length||j<upper.length){
    const a=lower[i%lower.length],b=upper[j%upper.length];
    const u=lower[(i+1)%lower.length],v=upper[(j+1)%upper.length];
    const l=i>=lower.length?Infinity:u.t+(i+1===lower.length?tau:0);
    const h=j>=upper.length?Infinity:v.t+(j+1===upper.length?tau:0);
    if(l<h){p.indices.push(a.index,u.index,b.index);i++}
    else{p.indices.push(a.index,v.index,b.index);j++}
  }
}

// Relax the triangles adjacent to the join on the welded topology. A UV
// seam must move as a unit or it opens under rotation. Anchor the cheeks,
// jaw tip, shirt and shoulders and smooth only the narrow band in between.
function relax(p,lo,hi){
  const groups=new Map(),lookup=[];
  for(let i=0;i<p.fabric.length;i++){
    if(![0,-.12,-.19].includes(p.fabric[i]))continue;
    const pt=point(p,i);
    if(pt.y<1.406||pt.y>1.644||Math.abs(pt.x)>.207)continue;
    const name=key(pt);
    if(!groups.has(name)){
      const amount=smooth(1.474,lo,pt.y)*(1-smooth(hi,hi+.032,pt.y))*
        (1-smooth(.014,.043,pt.z))*(1-smooth(.088,.126,Math.abs(pt.x)));
      groups.set(name,{pt,ids:[],near:new Set(),amount})
    }
    const n=groups.get(name);
    lookup[i]=n;
    n.ids.push(i)
  }
  for(let i=0;i<p.indices.length;i+=3)for(let j=0;j<3;j++){
    const a=lookup[p.indices[i+j]],b=lookup[p.indices[i+(j+1)%3]];
    if(!a||!b||a===b)continue;
    a.near.add(b);b.near.add(a)
  }
  const live=[...groups.values()].filter(n=>n.near.size&&n.amount>0);
  for(let pass=0;pass<14;pass++){
    for(const n of live){
      const avg=new T.Vector3();
      for(const peer of n.near)avg.add(peer.pt);
      n.next=n.pt.clone().lerp(avg.divideScalar(n.near.size),.53*n.amount)
    }
    for(const n of live)n.pt=n.next
  }
  for(const n of live)for(const i of n.ids){
    n.pt.toArray(p.pos,3*i);weight(p,i)
  }
}

// Share the smooth surface across duplicate texture vertices. Do this
// after reshaping the lower jaw and before baking ambient occlusion.
function normals(p){
  const points=new Map(),at=[];
  for(let i=0;i<p.fabric.length;i++){
    const y=p.pos[3*i+1],tag=p.fabric[i];
    if(y<1.466||y>1.628||![0,-.19,-.12].includes(tag))continue;
    const name=key(point(p,i));
    if(!points.has(name))points.set(name,new T.Vector3());
    at[i]=points.get(name)
  }
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  for(let i=0;i<p.indices.length;i+=3){
    const j=p.indices[i],k=p.indices[i+1],l=p.indices[i+2];
    if(!at[j]&&!at[k]&&!at[l])continue;
    a.fromArray(p.pos,3*j);b.fromArray(p.pos,3*k);c.fromArray(p.pos,3*l);
    const n=b.sub(a).cross(c.sub(a));
    for(const id of [j,k,l])at[id]?.add(n)
  }
  at.forEach((n,i)=>{
    const y=p.pos[3*i+1],mix=smooth(1.466,1.514,y)*(1-smooth(1.604,1.628,y));
    if(n.lengthSq()>1e-20)new T.Vector3().fromArray(p.norm,i*3).lerp(n.normalize(),mix).normalize().toArray(p.norm,i*3)
  })
}

export function joinNeck(source,id){
  const lo=1.5351,hi={0:1.5701,2:1.5781,4:1.5631}[id];
  const p=parts();
  clip(source,p,lo,hi);
  const lower=contour(p,lo),upper=contour(p,hi);
  // The neck flares into the trapezius and meets the head behind the chin.
  const scale=id===4?1.09:id===2?1.055:1.047;
  function profile(t,f){
    const side=Math.sin(t),front=Math.cos(t);
    return new T.Vector3(side*(.059-.016*f+.011*f*f)*scale,
      lo+(hi-lo)*f,-.066+(.053-.01*f+.007*f*f)*front*scale+.003*f)
  }
  for(let i=0;i<p.fabric.length;i++){
    const tag=p.fabric[i],y=p.pos[3*i+1];
    if(tag===0&&y>1.484&&Math.abs(p.pos[3*i])<.16){
      const v=point(p,i),t=Math.atan2(v.x,v.z+.066);
      const f=smooth(1.486,lo,y)*(1-smooth(.102,.155,Math.abs(v.x)));
      const ideal=profile(t,0);
      ideal.y=y;
      v.lerp(ideal,.97*f).toArray(p.pos,3*i);
      weight(p,i)
    }else if(tag===-.19){
      const v=point(p,i),t=Math.atan2(v.x,v.z+.064);
      const f=1-smooth(hi,hi+.021,y);
      const shape=profile(t,1);
      shape.y=y;
      v.lerp(shape,f).toArray(p.pos,3*i);
      weight(p,i)
    }
  }
  function row(ring,f){
    for(const n of ring){
      const v=profile(n.t,f);
      for(const i of n.ids)v.toArray(p.pos,i*3);
      const i=n.index=p.fabric.length;
      p.pos.push(...v.toArray());p.norm.push(Math.sin(n.t),0,Math.cos(n.t));
      p.uv.push(.5,.5);p.fabric.push(-.12);
      p.joints.push(1,0,0,0);p.weights.push(1,0,0,0);weight(p,i)
    }
    return ring
  }
  const mid=row(Array.from({length:64},(_,i)=>({t:tau*i/64,ids:[]})),.5);
  strip(p,row(lower,0),mid);
  strip(p,mid,row(upper,1));
  relax(p,lo,hi);
  normals(p);
  Object.assign(source,p)
}
