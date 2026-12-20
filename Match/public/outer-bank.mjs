// Outer bank, seen across the sound beyond the eastern edge of the city.
// Rendered at full scale with irregular setbacks. It carries no collision
// and ends below the water surface along the visible west face.
import * as T from './lib/three.js';
export function outerBank(){
  const p=[],uv=[],rgb=[],idx=[],shade=new T.Color();
  let seed=64181;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function quad(c,a,b,d,e,tint=1,glass=false){
    const n=p.length/3;
    shade.setHex(c).multiplyScalar(tint);
    for(const q of [a,b,d,e]){
      p.push(...q);rgb.push(shade.r,shade.g,shade.b);
      uv.push(glass?-22:0,0)
    }
    idx.push(n,n+1,n+2,n,n+2,n+3)
  }
  function rise(x,z,foot,w,d,h,col,rot,glass=false){
    const c=Math.cos(rot),s=Math.sin(rot);
    const rim=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([i,j])=>[x+.5*(w*i*c+d*j*s),foot+h,z+.5*(d*j*c-w*i*s)]);
    quad(col,...rim);
    for(let k=0;k<4;k++){
      const a=rim[k],b=rim[(k+1)%4];
      quad(col,[a[0],foot,a[2]],[b[0],foot,b[2]],b,a,k%2?.66:.85,glass)
    }
  }
  const coast=z=>939+39*Math.sin(.009*z)+21*Math.sin(.029*z);
  const tints=[0x879ba4,0x778f9e,0x9aadaa,0xabb6bc,0xb4afa8,0x7892a0];
  for(let n=0;n<51;n++){
    const z=-1500+n*38,x=coast(z),x2=coast(z+38);
    quad(0x61736f,[x,-2.5,z],[x2,-2.5,z+38],[x2,3,z+38],[x,3,z]);
    quad(0x647b72,[x,3,z],[x2,3,z+38],[1280,3,z+38],[1280,3,z]);
    for(let k=0;k<3;k++){
      const v=z+6+k*13;
      rise(coast(v)+17,v,2.8,17,12+rand()*6,3+rand()*7,k%2?0x596f67:0x4b6667,0)
    }
    const s=z+19,x0=coast(s);
    for(let layer=0;layer<2;layer++){
      if(layer===0&&n%5===0)continue;
      const u=layer?1168+rand()*51:x0+56+rand()*32;
      const rot=.12*Math.cos(n*.63)+rand()*.12;
      const group=.5+.5*Math.cos(s*.017+layer);
      const height=13+group*32+rand()*28+(layer?35:0);
      const w=20+rand()*16,d=20+rand()*10;
      const tone=tints[Math.floor(rand()*tints.length)];
      rise(u,s,2.8,w+8,d+3,8,0x91a09d,rot);
      rise(u,s,10,w,d,height,tone,rot,true);
      if((n+layer)%4===0){
        const upper=height*.32;
        rise(u,s,10+height,w*.86,d*.8,upper,tone,rot,true);
        rise(u,s,10+height+upper,w*.5,d*.56,6,0x758583,rot)
      }else{
        rise(u,s,10+height,w+.8,d+.8,1.85,0xb9c2c9,rot);
        rise(u+1,s+3,11+height,w*.54,d*.47,2+5*rand(),0x738b95,rot)
      }
    }
  }
  const geo=new T.BufferGeometry();
  for(const [name,values,n] of [['position',p,3],['uv',uv,2],['color',rgb,3]])
    geo.setAttribute(name,new T.Float32BufferAttribute(values,n));
  geo.setIndex(idx);geo.computeVertexNormals();
  return [['strandClub',geo]]
}

// The facade pattern is filtered by projected pixel width. Dissolve into
// a blue-grey atmospheric layer where a single floor is smaller than a pixel.
export const outerRooms=`
    if(grassTag< -21.5){
      vec2 floorGrid=vec2((clubPoint.x+clubPoint.z)*.16,clubPoint.y*.295);
      vec2 screenStep=fwidth(floorGrid);
      float focus=1.-smoothstep(.24,.83,max(screenStep.x,screenStep.y));
      float band=smoothstep(.29,.39,abs(fract(floorGrid.y)-.5));
      float post=smoothstep(.35,.47,abs(fract(floorGrid.x)-.5));
      float face=.76+.19*post+.3*band;
      grassTint*=mix(.91,face,focus);
    }
`;
