import * as T from './lib/three.js';
import {rng} from './city.mjs';

// Fitted details follow the existing cover volumes. Keep doorways, lanes,
// collectible positions, jump surfaces and the authoritative map intact.
function rosette(){
  const rand=rng(8312),pos=[],colors=[],indices=[];
  for(let i=0;i<33;i++){
    const angle=i*2.4,t=i/32,a=Math.cos(angle),b=Math.sin(angle);
    const l=(.56+rand()*.18)*(1.-t*.91),height=.22+t*.62;
    const base=new T.Color(0x3b6657).lerp(new T.Color(0x94af50),rand()*.75);
    for(let j=0;j<=5;j++){
      const u=j/5;
      const r=l*(.025+u*u*.56+u*.43),w=.102*Math.pow(Math.sin((u+.015)*3.086),.63);
      const y=height*u+Math.sin(u*3.1)*.17;
      for(let k=-1;k<=1;k++){
        const n=pos.length/3;
        pos.push(a*r-b*w*k,y+(k?.02:0),b*r+a*w*k);
        const tint=base.clone().multiplyScalar((.23+u*1.08)*(k?1.1:.7));
        colors.push(tint.r,tint.g,tint.b);
        if(j&&k!==-1)indices.push(n-4,n-1,n,n-4,n,n-3)
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  return g
}
export function plaza(scene,w,maps,painted){
  const amber=0xb87743,dark=0x242c31,bronze=0x986743,copper=0x975037,cream=0xf3e7d4;
  const banner=painted((c,u,v)=>{
    c.fillStyle='#142933';c.fillRect(0,0,u,v);c.translate(181,v/2);
    for(let i=0;i<28;i++){
      c.rotate(Math.PI/14);c.fillStyle=i%2?'#d0985c':'#f5d794';
      c.fillRect(39,-3,i%2?42:58,6)
    }
    c.fillStyle='#f7e4bd';c.beginPath();c.arc(0,0,30,0,Math.PI*2);c.fill();
    c.font='bold 136px Arial';c.textBaseline='middle';c.textAlign='center';
    [...'PORT SOL'].forEach((v,i)=>c.fillText(v,319+149*i,8));
  },1700,256);
  const scratch=new T.Object3D(),blocks=[],plants=[],labels=[],rand=rng(83);
  function place(list,x,y,z,l,h,d,c,r=0){
    scratch.position.set(x,y,z);scratch.scale.set(l,h,d);scratch.rotation.y=r;scratch.updateMatrix();
    list.push({x,z,m:scratch.matrix.clone(),c:new T.Color(c)})
  }
  const block=(...p)=>place(blocks,...p);
  function plant(x,y,z,r){place(plants,x,y,z,r,r,r,0xffffff,rand()*6.28)}
  for(const [x,y,z,l,h,d,,m] of w.boxes){
    if(m===0&&l===5.4&&h===.93){
      block(x,.931,z,5.22,.03,1.272,0x37291e);
      for(let i=-3;i<=3;i++)plant(x+.735*i,.941,z+rand()*.2-.1,.59+rand()*.244);
      block(x,.272,z,5.431,.114,1.431,bronze)
    }
    if(m!==0)continue;
    if(l===19&&h===.4){
      block(x,12.3,z,14.06,1.64,2.18,copper);
      for(const sign of [-1,1]){
        const a=x+6*sign;
        block(a,6.08,z,1.745,11.05,2.14,dark);
        block(a,.84,z,1.85,.58,2.21,bronze);
        for(let j=0;j<11;j++)block(a+sign*.89,6.25,z-1+j*.2,.079,10.5,.119,j%3?amber:copper);
        for(const s of [-1,1]){
          block(a,6.24,z+1.087*s,1.726,10.55,.064,dark);
          for(let i=0;i<10;i++){
            if(i===4||i===5)continue;
            block(a+(i-4.5)*.17,6.34,z+s*1.17,.1,10.3,.109,i%2?bronze:amber)
          }
          block(a,6.27,z+s*1.15,.26,10.36,.075,cream);
          if(s>0)for(const k of [1.08,11.41,11.6,11.72])block(a,k,z,1.9,.072,2.51,bronze)
        }
        for(const k of [11.54,11.71,12.95,13.08])block(x,k,z+sign*1.13,14.25,.11,.26,amber);
        place(labels,x,12.32,z+sign*1.128,8.12,1.21,1,0xffffff,sign>0?0:Math.PI);
        if(sign>0)for(let k=0;k<3;k++)block(x,13.18+k*.132,z,14.37-.56*k,.119,2.62-.23*k,k===1?bronze:dark);
        block(x,11.493,z+sign*.61,10.26,.047,.16,cream);
        // Brass inlay around the raised public artwork.
        block(x,.574,z+sign*6.44,16,.022,.09,amber);
        block(x+sign*7.94,.574,z,.095,.022,12.88,amber)
      }
    }
    if(l===11&&h===1.03){
      block(x,1.144,z,10.78,.052,3.43,0x483527);
      for(let j=-5;j<=5;j++){
        plant(x+j*.915,1.148,z+.82,.52+rand()*.32);
        plant(x+j*.915,1.148,z-.82,.45+rand()*.27)
      }
      for(const s of [-1,1]){
        block(x,1.074,z+1.77*s,11.04,.128,.21,cream);
        if(s>0)block(x,1.074,z,11.04,.123,3.62,cream);
        block(x,.232,z+s*1.81,10.97,.136,.065,bronze)
      }
    }
    if(l===5&&h===1.5||l===1&&d===9){
      const wide=l===5,face=wide?l:d;
      block(x,h*.5,z,l+.036,h+.009,d+.036,dark);
      for(const s of [-1,1]){
        for(let j=0;j<8;j++){
          const tint=[copper,bronze,amber,bronze][(rand()*4)|0],level=.207+j*(h-.3)/8;
          block(x+(wide?0:s*(l/2+.061)),level,z+(wide?s*(d/2+.061):0),wide?face-.09:.066,(h-.39)/8,wide?.066:face-.09,tint)
        }
        for(let k=-1;k<2;k++)block(x+(wide?1.5*k:.56*s),h*.51,z+(wide?1.15*s:3*k),.096,h-.032,.11,dark)
      }
      block(x,h+.04,z,l+.18,.1,d+.18,cream);
      if(wide){
        block(x,h+.102,z,l-.26,.057,d-.29,0x3f3122);
        for(let k=-2;k<=2;k++)for(const s of [-1,1])plant(x+k*.92,h+.112,z+s*.46,.42+rand()*.19)
      }
    }
  }
  const slats=new T.MeshStandardMaterial({roughness:.52,metalness:.235});
  slats.onBeforeCompile=s=>{
    s.uniforms.detail={value:maps.cement};
    s.vertexShader='varying vec3 slat;\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      slat=(instanceMatrix*vec4(transformed,1.)).xyz;`);
    s.fragmentShader='uniform sampler2D detail; varying vec3 slat;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 variation=texture2D(detail,vec2((slat.x+slat.z)*.234,slat.y*1.12)).rgb;
      diffuseColor.rgb*=(.77+variation*.75)*(.66+.34*smoothstep(0.,.39,slat.y));`);
  };
  const groups=[];
  function batch(rows,geo,material,far){
    const mesh=new T.InstancedMesh(geo,material,rows.length);mesh.frustumCulled=false;
    mesh.castShadow=mesh.receiveShadow=true;
    scene.add(mesh);groups.push({mesh,rows,far})
  }
  batch(blocks,new T.BoxGeometry(),slats,180);
  batch(plants,rosette(),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x0c160b}),106);
  batch(labels,new T.PlaneGeometry(),new T.MeshStandardMaterial({map:banner,roughness:.48,emissiveMap:banner,emissive:0xfbeed6,emissiveIntensity:.4}),175);
  let px=Infinity,pz=Infinity,level='';
  return function update({x,z},profile){
    if(level===profile&&(px-x)**2+(pz-z)**2<25)return;
    px=x;pz=z;level=profile;
    for(const {mesh,rows,far} of groups){
      const range=far*(profile==='fast'?.66:profile==='ultra'?1.3:1);
      let i=0;
      for(const row of rows)if((row.x-x)**2+(row.z-z)**2<range**2){
        mesh.setMatrixAt(i,row.m);mesh.setColorAt(i++,row.c)
      }
      mesh.count=i;mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  }
}

