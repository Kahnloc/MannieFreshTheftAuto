// One indexed section for all the gardens outside the combat boundary.
// Work in the same local u (toward the water), v (along the quay) as keys.
import * as T from './lib/three.js';
import {canalLots,shoreLine,watersideTrees} from './keys.mjs';

// The mesh follows straight chords of the seawall, not its analytic curve.
function lawn(b,v){
  const i=Math.min(18,Math.floor((v+44.5)*19/89)),a=i*89/19-44.5;
  return T.MathUtils.lerp(shoreLine(b,a),shoreLine(b,a+89/19),(v-a)*19/89)-3
}

// In the broader lawns, connect the lobby walk to a gap in the row of
// palms. The first and last stations meet the paving at right angles.
function walk(b,trees,sign){
  for(const end of [22,17,25,14,19,11]){
    const exit=lawn(b,sign*end);
    const start=Math.min(exit-3,(lawn(b,0)-5)*.35);
    if(start< -1.35)continue;
    const row=[];
    for(let i=0;i<=10;i++){
      const t=i/10,k=1-t;
      const u=start+(exit-start)*t*t*(.39+.61*t);
      const v=sign*(1.42+(end-1.42)*(1-k*k*(1+.27*t)));
      row.push([u,v])
    }
    const path=row.map(([u,v],i)=>{
      const [x,z]=row[Math.max(0,i-1)],[X,Z]=row[Math.min(i+1,10)];
      const length=Math.hypot(X-x,Z-z);
      const du=i===10?0:i===0?1:Math.abs(Z-z)/length;
      const dv=i===10?-sign:i===0?0:-sign*(X-x)/length;
      return [-.97,-.75,.75,.97].map(s=>{
        const a=v+dv*s;
        return [i===10?lawn(b,a)+.07:u+du*s,a]
      })
    });
    if(path.some((station,j)=>station.some(([u,v])=>u< -2.4||
      j<10&&u>lawn(b,v)-.07)))continue;
    if(trees.some(({u,v})=>distance(row,u,v)<1.53))continue;
    return {path,row}
  }
}

function distance(row,u,v){
  let squared=Infinity;
  for(let i=1;i<row.length;i++){
    const [x,z]=row[i-1],dx=row[i][0]-x,dz=row[i][1]-z;
    const t=T.MathUtils.clamp(((u-x)*dx+(v-z)*dz)/(dx*dx+dz*dz),0,1);
    squared=Math.min(squared,(u-x-dx*t)**2+(v-z-dz*t)**2)
  }
  return Math.sqrt(squared)
}

export function quayGardens(){
  const p=[],uv=[],colors=[],index=[],shade=new T.Color(),trees=watersideTrees();
  for(const b of canalLots()){
    let seed=515+3021*b.i;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const stems=trees.filter(([,x,,z])=>Math.abs(x-b.x)<44.5&&Math.abs(z-b.z)<44.5)
      .map(([tag,x,,z])=>({tag,u:b.c*(x-b.x)-b.s*(z-b.z),v:b.c*(z-b.z)+b.s*(x-b.x)}));
    const blossoms=[0xb34a60,0xd88246,0xe2bc68,0xce5d80,0xb06091][b.i%5];
    const paths=[-1,1].map(side=>walk(b,stems,side)).filter(Boolean);
    function vertex(u,v,y,color,light=1,green=true){
      const n=p.length/3;
      p.push(b.x+b.c*u+b.s*v,y,b.z+b.c*v-b.s*u);
      shade.setHex(color).multiplyScalar(light);
      colors.push(shade.r,shade.g,shade.b);
      uv.push(green?-10:0,0);
      return n
    }
    function ribbon(rows){
      for(let i=1;i<rows.length;i++){
        const a=rows[i-1],z=rows[i];
        for(let j=1;j<a.length;j++){
          index.push(a[j-1],z[j-1],z[j],a[j-1],z[j],a[j])
        }
      }
    }
    for(const {path} of paths){
      if(path[0][0][1]<0)path.reverse();
      ribbon(path.map((station,i)=>station.map(([u,v],j)=>
        vertex(u,v,j===0||j===3?.532:.578,j===0||j===3?0x856d51:0xe3d7bc,
          .83+.07*Math.sin(i*.7+b.i),false))))
    }

    // Inward clearance from the quay walk, podium, entry and curved paths.
    function room(u,v){
      const face=Math.max(u+4.62,Math.abs(v-b.offset*.375)-26.6);
      const canopy=Math.max(u+2.4,Math.abs(v)-5.27);
      let gap=Math.min(44.38-Math.abs(v),u+44.38,(lawn(b,v)-u)*.59,face,canopy,Math.abs(v)-1.51);
      for(const path of paths)gap=Math.min(gap,distance(path.row,u,v)-1.08);
      return gap
    }

    // Staggered sword leaves break the contour of the darker plant masses.
    function tuft(u,v,r,flower){
      r=Math.min(r,room(u,v)*.85);
      if(r<.34)return;
      const y=.52;
      const n=7,angle=rand()*6.28,root=vertex(u,v,y,0x17281c);
      const tip=flower?blossoms:rand()<.6?0x839943:0x598762;
      for(let j=0;j<n;j++){
        const a=angle+2*Math.PI*j/n,dx=Math.cos(a),dz=Math.sin(a);
        const extent=r*(.42+.36*rand()),w=r*(.19+.1*rand());
        const h=Math.min(1.51,r)*(.51+.73*rand()),tint=.57+.4*rand();
        const upper=vertex(u+dx*extent,v+dz*extent,y+h,tip,tint);
        const low=vertex(u+dx*extent*.82-dz*w,v+dz*extent*.82+dx*w,y+h*.37,0x496933,.76);
        index.push(root,low,upper)
      }
    }

    for(const {tag,u,v} of stems){
      // A graded collar under the actual trunk gives a contact shadow even
      // beyond the distance at which the renderer draws individual fronds.
      const r=Math.min(room(u,v)*.95,tag==='oak'?2.52:1.72);
      if(r<.28)continue;
      const core=vertex(u,v,.69,0x17211a);
      for(let j=0;j<8;j++){
        const a=Math.PI*j/4,span=r*(.69+.29*rand());
        const x=u+Math.cos(a)*span,z=v+Math.sin(a)*span;
        vertex(x,z,.524,0x57603a,.58+.32*rand());
        index.push(core,core+1+(j+1)%8,core+j+1)
      }
      if(r>.7&&rand()<.76){
        const side=rand()<.5?-1:1;
        tuft(u-r*.46,v+r*.48*side,1.2,rand()<.14);
        tuft(u-r*.74,v-r*.17*side,.87,false)
      }
    }

    // Flowing beds against the plinth and across the deeper side lawns.
    // Ridges follow the slope of each bank. Darker root colours stay low.
    // Reduce subdivisions on the far bank where individual leaves are
    // smaller than a pixel from every player position.
    const far=b.x>450||b.z< -450;
    function border(start,end,at){
      const count=Math.ceil((end-start)/(far?2.61:1.77));
      let strip=[];
      const flush=()=>{ribbon(strip);strip=[]};
      const tone=rand()<.5?0x607f36:0x416342;
      const phase=6.28*rand();
      for(let j=0;j<=count;j++){
        const t=start+(end-start)*j/count;
        const [u,v,across]=at(t);
        const width=Math.min(room(u,v)*.85,1.36+.41*Math.sin(.47*t+phase)+rand()*.41);
        if(width<.38){flush();continue}
        const swell=Math.min(1,width*.9);
        const high=.52+swell*(.39+.69*rand());
        const wave=.26*Math.sin(phase+t*.63);
        const row=[-1,-.61,wave,.66,1].map((f,k)=>{
          const edge=k===0||k===4;
          const h=edge?.526:k===2?high:high-(high-.52)*(.18+rand()*.56);
          return vertex(u+(across?0:f*width),v+(across?-f*width:0),h,
            edge?0x1d321a:tone,k===2?.94+.32*rand():.54+.33*rand())
        });
        strip.push(row);
        if(rand()<(far?.28:.53))tuft(u,v,width*.88,rand()<.38);
      }
      flush()
    }
    const center=b.offset*.375;
    for(const side of [-1,1]){
      const a=side<0?center-24:5.7,z=side<0?-5.7:center+24;
      border(a,z,t=>[-2.76+.55*Math.sin(t*.31+b.i),t,false]);
      const v=center+side*29.4;
      border(-41,-7,t=>[t,v+side*(1.12*Math.sin(t*.24+b.i)+.62*Math.cos(t*.47)),true])
    }
  }
  const g=new T.BufferGeometry();
  for(const [name,array,n] of [['position',p,3],['color',colors,3],['uv',uv,2]])
    g.setAttribute(name,new T.Float32BufferAttribute(array,n));
  g.setIndex(index);
  g.computeVertexNormals();g.computeBoundingSphere();
  return [['strandClub',g]]
}
