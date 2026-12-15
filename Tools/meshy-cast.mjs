// The supplied sculptures are single meshes in a fixed pose. Use only the
// unobstructed sections. The source-space stations here are measured on
// orthographic projections (380 pixels per unit, centre at 400,400).
import {createRequire} from 'node:module';
import {sourceFile,meshArrays,triangleMesh,reduce} from './meshy-fbx.mjs';
import * as T from '../Match/public/lib/three.js';
const sharp=createRequire(import.meta.url)('sharp');
const smooth=(a,b,v)=>T.MathUtils.smoothstep(v,a,b);
const profiles={
  0:{file:'Gta_6',head:[386,432,39,143,.00234,0],legs:[
    // source row, target height, centre X, half stance, depth, width ratio
    [399,.994,389,43,437,.00222],[450,.84,389,43,440,.00246],
    [545,.575,389,50,445,.00247],[575,.49,389,55,451,.00252],
    [705,.112,390,70,462,.00252],[762,.008,390,70,462,.00251]]},
  2:{file:'Grove_Street',head:[164,496,231,281,.0043,-.245],legs:[
    [388,.99,356,23,264,.00365],[440,.731,358,24,262,.00408],
    [485,.49,362,29,254,.00418],[555,.117,362,31,268,.00422],[580,.008,362,31,268,.00428]]},
  4:{file:'Grove_Street',head:[658,393,217,265,.00395,0],legs:[
    [425,1.001,657,29,389,.00341],[447,.805,657,32,379,.00356],
    [501,.49,657,32,373,.00368],[561,.109,656,32,391,.0038],[583,.008,656,32,391,.00393]]}
};

function station(legs,y){
  let j=1;while(j<legs.length-1&&y>legs[j][0])j++;
  const a=legs[j-1],b=legs[j],t=(y-a[0])/(b[0]-a[0]);
  return a.map((v,i)=>v+(b[i]-v)*t)
}

async function sections(row,id,head){
  const {head:[hx,hz,top,bottom,unit,angle],legs}=profiles[id];
  const {Vertices:p}=row;
  const inside=new Uint8Array(p.length/3);
  for(let i=0;i<inside.length;i++){
    const x=400+380*p[3*i],z=400+380*p[3*i+1],y=400-380*p[3*i+2];
    if(head){
      if(y<=bottom&&Math.abs(x-hx)<.174/unit)inside[i]=1
    }else if(y>legs[0][0]){
      // Exclude the other figures, hands and carried props.
      if(id===0)inside[i]=+(x<486&&z>367);
      if(id===2)inside[i]=+(x>295&&x<431&&z>190&&z<313);
      if(id===4)inside[i]=+(x>590&&x<720&&z>311);
    }
  }
  const mesh=triangleMesh(row,(a,b,c)=>inside[a]&&inside[b]&&inside[c]);
  // Preserve the contours of the eyelids, nostrils and lips. A geometry-only
  // pass spends much of the face budget on braids, caps and fabric folds.
  let locked=null;
  if(head&&id!==0){
    locked=new Uint8Array(mesh.p.length/3);
    for(let i=0;i<locked.length;i++){
      const x=(400+380*mesh.p[i*3]-hx)*unit,z=(hz-400-380*mesh.p[i*3+1])*unit;
      const u=Math.abs(x*Math.cos(angle)+z*Math.sin(angle));
      const v=(400-380*mesh.p[i*3+2]-top)/(bottom-top);
      if(z*Math.cos(angle)-x*Math.sin(angle)>.064&&
        ((v>.338&&v<.513&&u<.05)||(v>.51&&v<.716&&u<.029)))locked[i]=1
    }
  }
  const m=await reduce(mesh,head?6300:9400,false,locked);
  const pos=new T.Vector3(),normal=new T.Vector3(),axis=new T.Vector3(0,1,0),forward=new T.Vector3(0,0,1);
  const packed={pos:[],norm:[],uv:m.uv,joints:[],weights:[],fabric:[],indices:m.idx};
  for(let i=0;i<m.p.length;i+=3){
    const x=400+m.p[i]*380,y=400-m.p[i+2]*380,z=400+m.p[i+1]*380;
    normal.set(m.n[i],m.n[i+2],-m.n[i+1]).normalize();
    if(head){
      const down=(y-top)/(bottom-top);
      const chin=smooth(.88,1,down);
      const fit=unit*(1-.35*chin);
      pos.set((x-hx)*fit,0,(hz-z)*fit).applyAxisAngle(axis,angle);
      pos.y=(id===0?1.832:1.819)-.271*down;
      pos.z-=.053;
      normal.applyAxisAngle(axis,angle);
      // Remove the sideways tilt baked into Miles' original pose.
      // Fade the adjustment out above the neck fitting plane.
      if(id===2){
        const roll=.085*smooth(1.598,1.659,pos.y);
        pos.y-=1.682;
        pos.applyAxisAngle(forward,roll);
        pos.y+=1.682;
        normal.applyAxisAngle(forward,roll)
      }
      const neck=.42*chin;
      packed.joints.push(1,0,0,0);packed.weights.push(1-neck,neck,0,0);
      packed.fabric.push(-.19)
    }else{
      const [,height,cx,spread,depth,r]=station(legs,y);
      const s=x>=cx?1:-1;
      const ankle=1-smooth(.104,.49,height),hip=smooth(.49,.895,height);
      const target=.113+.002*ankle-.012*hip;
      const separate=smooth(0,Math.min(15,spread*.65),Math.abs(x-cx));
      const lateral=(x-cx)*r+s*(target-spread*r)*separate;
      const center=-.036-.043*ankle-.004*hip;
      pos.set(lateral,height,center+(depth-z)*r);
      // Fit the upper leg under the free-moving hem, hiding the cut surface.
      const tuck=smooth(.78,.95,height);
      pos.x*=1-.29*tuck;pos.z-=(pos.z+.05)*.51*tuck;
      const waist=smooth(.773,.94,height),thigh=smooth(.427,.554,height)-waist;
      const foot=1-smooth(.073,.147,height),calf=1-waist-thigh-foot;
      const j=s>0?11:5;
      packed.joints.push(0,j,j+1,j+2);
      packed.weights.push(waist,thigh,calf,foot);
      packed.fabric.push(.31)
    }
    packed.pos.push(pos.x,pos.y,pos.z);packed.norm.push(normal.x,normal.y,normal.z)
  }
  return packed
}

// Keep full source texels for faces wherever possible. Pack each connected
// UV chart once and leave gutters for bilinear filtering and mipmaps.
function islands({uv,indices}){
  const groups=[];
  for(let i=0;i<indices.length;i+=3){
    const group=groups[indices[i]]??new Set();
    for(let j=i;j<i+3;j++){
      const k=indices[j],old=groups[k];
      if(old&&old!==group)for(const v of old){groups[v]=group;group.add(v)}
      groups[k]=group;group.add(k)
    }
  }
  return [...new Set(groups)].map(ids=>{
    let x=1,y=1,right=0,bottom=0;
    for(const k of ids){
      x=Math.min(x,uv[2*k]);y=Math.min(y,uv[2*k+1]);
      right=Math.max(right,uv[2*k]);bottom=Math.max(bottom,uv[2*k+1])
    }
    return {ids,uv,x,y,right,bottom}
  })
}

const side=2048;
function layout(charts,resolution){
  const columns=new Uint16Array(side);
  for(const r of charts){
    const n=resolution[r.part];
    r.left=Math.max(0,Math.floor(r.x*n)-6);
    r.top=Math.max(0,Math.floor(r.y*n)-6);
    r.w=Math.min(n,Math.ceil(r.right*n)+6)-r.left;
    r.h=Math.min(n,Math.ceil(r.bottom*n)+6)-r.top
  }
  charts.sort((a,b)=>b.h-a.h||b.w-a.w);
  for(const r of charts){
    let best=Infinity;
    for(let x=0;x+r.w<=side;){
      let y=0,next=x+1;
      for(let u=x;u<x+r.w;u++){
        if(columns[u]>=y){y=columns[u];next=u+1}
      }
      if(y<best){r.tx=x;r.ty=y;best=y}
      x=next;
      if(y===0)break
    }
    if(best+r.h>side)return false;
    columns.fill(best+r.h,r.tx,r.tx+r.w)
  }
  return true
}

async function tile(file,pieces,id){
  const charts=pieces.flatMap((mesh,part)=>islands(mesh).map(r=>({...r,part})));
  const resolution=[4096,2048];
  while(!layout(charts,resolution)){
    resolution[0]-=128;
    if(resolution[0]<2048)throw new Error('Source charts exceed character atlas')
  }
  console.log('Head texture sampling',resolution[0]);
  const base=file.replace(/\.fbx$/,'.png');
  const atlas=Buffer.alloc(side*side*3);
  for(const [part,{uv,indices}] of pieces.entries()){
    const n=resolution[part],cell=8,span=n/cell;
    const used=new Uint8Array(span*span);
    // Avoid retaining other figures or props in empty corners of a chart.
    for(let i=0;i<indices.length;i+=3){
      const a=2*indices[i],b=2*indices[i+1],c=2*indices[i+2];
      const x=Math.floor(span*Math.min(uv[a],uv[b],uv[c])),end=Math.ceil(span*Math.max(uv[a],uv[b],uv[c]));
      const y=Math.floor(span*Math.min(uv[a+1],uv[b+1],uv[c+1])),bottom=Math.ceil(span*Math.max(uv[a+1],uv[b+1],uv[c+1]));
      for(let k=Math.max(0,y-1);k<Math.min(span,bottom+1);k++)
        used.fill(1,k*span+Math.max(x-1,0),k*span+Math.min(span,end+1))
    }
    const image=sharp(base).resize(n,n).removeAlpha();
    // Miles' source contains a fine crosshatch that shimmers in close-ups.
    if(!part&&id===2)image.blur(.78);
    else if(!part)image.sharpen({sigma:.8,m1:.5,m2:1.14});
    const data=await image.raw().toBuffer();
    for(const r of charts)if(r.part===part){
      for(const k of r.ids){
        uv[2*k]=(n*uv[2*k]-r.left+r.tx)/side;
        uv[2*k+1]=(n*uv[2*k+1]-r.top+r.ty)/side
      }
      for(let j=0;j<r.h;j++){
        const y=r.top+j;
        for(let x=r.left;x<r.left+r.w;){
          const i=Math.floor(x/cell);
          const end=Math.min(r.left+r.w,(i+1)*cell);
          if(used[Math.floor(y/cell)*span+i]){
            const target=(r.ty+j)*side+r.tx+x-r.left;
            data.copy(atlas,3*target,3*(n*y+x),3*(n*y+end))
          }
          x=end
        }
      }
    }
  }
  return sharp(atlas,{raw:{width:side,height:side,channels:3}}).png().toBuffer()
}

export async function dress(root,id,packed,layers){
  const file=sourceFile(root,profiles[id].file),[row]=meshArrays(file);
  const pieces=[await sections(row,id,true),await sections(row,id,false)];
  const input=await tile(file,pieces,id);
  const base=packed.pos.length/3;
  if(base+pieces.reduce((n,p)=>n+p.pos.length/3,0)>65535)throw Error('Too many vertices');
  for(const piece of pieces){
    const start=packed.pos.length/3;
    for(const key of ['pos','norm','joints','weights','fabric'])for(const value of piece[key])packed[key].push(value);
    for(const i of piece.indices)packed.indices.push(start+i);
    for(let i=0;i<piece.uv.length;i+=2)packed.uv.push((1+2*piece.uv[i])/3,piece.uv[i+1])
  }
  layers.push({input,left:1024,top:0})
}
