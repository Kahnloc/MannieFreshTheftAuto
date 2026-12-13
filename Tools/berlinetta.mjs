// Port Sol 348 TB adaptation. Reuse the axles, brakes, mirrors and cabin
// from Tevy's CC0 Mid-Engine Supercar, with period body panels and finishes.
// Save https://tevy.dev/models/supercar/v2/lod0.glb as .work/v3/supercar.glb
// Decode with node Tools/tevy.cjs .work/v3 --supercar before running this file.
import * as T from '../Match/public/lib/three.js';
import {readModel,saveCar,vector as V} from './motor-asset.mjs';
const model=await readModel(process.argv[2]||'.work/v3/supercar-p.glb');
const colors={
  paint:[0xe51a0d,.36,.19],seal:[0x131416,.16,.58],trim:[0x29292b,.22,.4],
  slot:[0x08090a,.09,.72],glass:[0x344654,.48,.13],mirror:[0xb8c5cf,.95,.085],
  hide:[0x98502c,.05,.61],tire:[0x1e1f20,.02,.79],alloy:[0xd3d3d1,.56,.31],
  hub:[0xedbc19,.44,.21],brakes:[0x636569,.67,.37],bolts:[0xa8a9aa,.84,.23],
  light_front:[0xdfeefa,.15,.25],light_rear:[0xab0811,.32,.27],lamp_amber:[0xfe8111,.24,.21],
  registration:[0xebe6d3,.08,.49],pipe:[0xd6d3d1,.92,.165],caliper:[0x303236,.61,.29],
  leather:[0xc78d55,.04,.55],rim_machined:[0xdcdad8,.71,.21],enamel:[0x260e08,.4,.2],
  fluted:[0x99a8b4,.44,.225],satin:[0x383d41,.48,.32],lamp_red:[0x920a0a,.23,.23],
  panel_gap:[0x271614,.13,.55],reflector:[0xe28422,.38,.184],stitch:[0x613815,.06,.53],
  grille:[0x636468,.4,.31]
};
const parts=new Map();
function part(name,g,axle='shell'){
  const key=axle+':'+name;
  if(!parts.has(key))parts.set(key,[]);
  parts.get(key).push(g);
}
const pi=Math.PI,blend=(a,b,t)=>a+(b-a)*t;
const box=(m,x,y,z,w,h,d,axle,tilt=0)=>part(m,new T.BoxGeometry(w,h,d,Math.abs(z)>1.85?Math.ceil(w*18):1).rotateX(tilt).translate(x,y,z),axle);
function disk(m,x,y,z,r,length,axle){
  part(m,new T.CylinderGeometry(r,r,length,r<.016?10:32).rotateZ(pi*.5).translate(x,y,z),axle)
}
function grid(m,n,k,fn,reverse=false,axle){
  const xyz=[],idx=[];
  for(let y=0;y<=k;y++)for(let x=0;x<=n;x++){
    xyz.push(...fn(x/n,y/k));
    if(x<n&&y<k){
      const a=y*(n+1)+x,b=a+1,c=b+n,d=c+1;
      if(reverse)idx.push(a,c,b,b,c,d);else idx.push(a,b,c,b,d,c)
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setIndex(idx);part(m,g,axle)
}
function trim(m,p,r=.005){
  const curve=new T.CatmullRomCurve3(p.map(a=>V(...a)));
  part(m,new T.TubeGeometry(curve,Math.max(5,p.length),r,r>.01?6:4,false))
}
// Ferrari 348 manual, General A6 fig. 1. World +Z faces the nose.
// The front/rear overhangs of 1020/760 mm locate the axles accurately.
const front=1.095,back=-1.355,centers=[front,back];
const wheel=z=>z===front?{r:.323,x:.751,w:.215}:{r:.330,x:.789,w:.255};
const smooth=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u)};
const sequence=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
function oval(m,x,y,z,w,h,d){
  part(m,new T.SphereGeometry(1,18,10).scale(w,h,d).translate(x,y,z))
}
function chamfer(m,x,y,z,w,h,d,r=.012){
  if(Math.abs(z)>1.85&&w>.36)return box(m,x,y,z,w,h,d);
  const shape=new T.Shape(),a=w*.5-r,b=h*.5-r;
  shape.moveTo(-a,-b);shape.lineTo(a,-b);shape.lineTo(a,b);shape.lineTo(-a,b);shape.closePath();
  const bevel=Math.min(.006,d*.36);
  part(m,new T.ExtrudeGeometry(shape,{depth:d-2*bevel,bevelSegments:3,bevelSize:r,bevelThickness:bevel})
    .translate(x,y,z-d/2+bevel))
}
model.updateWorldMatrix(true,true);
model.traverse(node=>{
  if(!node.isMesh)return;
  const key=node.name,ax=key.match(/^(?:wheel|caliper)_([FR][LR])/),m=node.material.name;
  const cabin=key.startsWith('steering')||key.startsWith('body_')&&/^leather|suede|screen/.test(m);
  const mirror=key.startsWith('mirror');
  if(!ax&&!cabin&&!mirror||ax&&/rim_paint|bolt/.test(m))return;
  const pos=node.geometry.attributes.position,v=V(),g=new T.BufferGeometry(),xyz=[];
  const forward=ax?.[1][0]==='F',sign=ax?.[1][1]==='L'?1:-1;
  const z0=forward?1.31:-1.39,z=forward?front:back,R=forward?.331:.355;
  const {r,x,w}=wheel(z);
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i).applyMatrix4(node.matrixWorld);
    if(ax){
      // Reshape the donor sidewalls around the smaller period 17-inch rim.
      const rad=Math.hypot(v.z-z0,v.y-R),scale=m==='tire'?
        blend(.209,r,(rad-(forward?.249:.263))/(R-(forward?.249:.263)))/rad:.775;
      v.z=z+(v.z-z0)*scale;v.y=r+(v.y-R)*scale;
      v.x=(v.x-sign*(forward?.86:.85))*w/(forward?.272:.350)+sign*x
    }else if(cabin){
      v.multiply(V(.9,.9,.87));v.z-=.105;v.y+=.037;
      // Compress the original bulkhead behind the seats. Keep the leather
      // clear of the inset rear screen and the louvres on the engine lid.
      if(v.z<-.58)v.z=-.58+(v.z+.58)*.194
    }else{
      v.x=Math.sign(v.x)*(.762+(Math.abs(v.x)-.92)*.763);
      v.y=.813+(v.y-.78)*.79;v.z=.392+(v.z-.5)*.66
    }
    xyz.push(...v.toArray())
  }
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setIndex(Array.from(node.geometry.index.array));
  const mat=ax?(m==='caliper'?'caliper':m==='tire'?'tire':'brakes'):
    mirror?(m==='paint'?'paint':m==='mirror_glass'?'mirror':'trim'):
      key.startsWith('body')&&m.startsWith('leather')?'hide':'trim';
  part(mat,g,ax&&m!=='caliper'?'wheel_'+ax[1]:'shell')
});
for(const s of [-1,1])for(const z of centers){
  const ax='wheel_'+(z===front?'F':'R')+(s===1?'L':'R'),spec=wheel(z);
  const x=s*(spec.x+spec.w*.5-.031),r=spec.r;
  disk('slot',s*(spec.x-.079),r,z,.209,.016,ax);
  for(const [radius,b,offset,m] of [[.215,.009,0,'rim_machined'],[.204,.008,-.006,'alloy'],
    [.223,.002,.004,'trim'],[.242,.002,.017,'trim'],[.070,.006,.003,'alloy'],[.028,.003,.024,'seal']]){
    part(m,new T.TorusGeometry(radius,b,6,44).rotateY(pi*.5).translate(x+s*offset,r,z),ax)
  }
  // Recessed well, ventilated rotors and sculpted directional spokes.
  grid('brakes',48,1,(u,v)=>[x-s*(.13*v+.004),r+.206*Math.sin(u*2*pi),z+.206*Math.cos(u*2*pi)],s===1,ax);
  disk('alloy',x,r,z,.067,.033,ax);disk('hub',x+s*.024,r,z,.026,.007,ax);
  for(let i=0;i<5;i++){
    const a=2*pi*i/5;
    const spoke=new T.Shape();
    spoke.moveTo(.04,-.041);spoke.lineTo(.083,-.032);spoke.lineTo(.154,-.014);
    spoke.lineTo(.197,-.006);spoke.lineTo(.214,-.023);spoke.lineTo(.214,.052);
    spoke.lineTo(.191,.042);spoke.lineTo(.10,.033);spoke.lineTo(.046,.04);spoke.closePath();
    const g=new T.ExtrudeGeometry(spoke,{depth:.017,bevelSize:.004,bevelThickness:.005,bevelSegments:2});
    const pos=g.attributes.position;
    for(let j=0;j<pos.count;j++)pos.setZ(j,pos.getZ(j)+.012*Math.cos((pos.getX(j)-.05)*18));
    g.computeVertexNormals();
    g.rotateZ(pi/2+a).rotateY(s*pi/2).translate(x-s*.011,r,z);part('alloy',g,ax);
    const y=r+.049*Math.cos(a+pi/5),zz=z+.049*Math.sin(a+pi/5);
    disk('seal',x+s*.018,y,zz,.011,.006,ax);
    part('bolts',new T.CylinderGeometry(.008,.008,.013,6).rotateZ(pi/2).translate(x+s*.023,y,zz),ax)
  }
}
// Hermite stations blend the front crown into the haunches continuously.
// A station is longitudinal position, half breadth, deck and shoulder height.
const tail=-2.061,nose=2.069;
const stations=[[tail,.817,.813,.748],[-1.995,.893,.838,.785],[-1.8,.921,.844,.805],
  [-1.39,.929,.829,.818],[-1.03,.914,.808,.794],[-.7,.901,.8,.769],
  [-.27,.87,.784,.744],[.38,.862,.769,.735],[.8,.889,.728,.722],
  [1.12,.899,.687,.693],[1.34,.893,.652,.66],[1.65,.877,.594,.59],
  [1.895,.857,.545,.524],[2.02,.823,.513,.472],[nose,.776,.477,.444]];
function curve(z,k){
  let i=1;while(i<stations.length-1&&stations[i][0]<z)i++;
  const a=stations[i-1],b=stations[i],p=stations[i-2]||a,q=stations[i+1]||b;
  const span=b[0]-a[0],t=Math.min(1,Math.max(0,(z-a[0])/span));
  return blend(a[k],b[k],t*t*(3-2*t))+span*t*(1-t)*((1-t)*(b[k]-p[k])/(b[0]-p[0])-t*(q[k]-a[k])/(q[0]-a[0]))
}
const width=z=>curve(z,1),top=z=>curve(z,2),shoulder=z=>curve(z,3);
const hull=(x,z)=>{
  const u=Math.abs(x)/width(z);
  const ridge=.018+.033*smooth(.32,1,z)*(1-smooth(1.33,2,z));
  return blend(top(z),shoulder(z),u**9)+ridge*smooth(.43,.86,u)*(1-smooth(.86,1,u))
};
const radius=z=>z===front?.355:.363;
function road(z){
  for(const center of centers){
    const d=Math.abs(center-z),r=radius(center);
    if(d<r)return wheel(center).r+Math.sqrt(r*r-d*d);
    if(d<r+.011)return blend(wheel(center).r,.203,(d-r)/.011)
  }
  return .203
}
const bladeU=z=>(z+.946)/1.449;
const inlet=(z,k)=>blend(.276+.124*bladeU(z),.678-.162*bladeU(z),k);
function skin(z,y){
  const q=Math.max(0,Math.min(1,(shoulder(z)-y)/(shoulder(z)-.203)));
  const hollow=smooth(-.968,-.901,z)*(1-smooth(.29,.555,z))*smooth(inlet(z,0)-.035,inlet(z,0)+.019,y)*
    (1-smooth(inlet(z,1)-.018,inlet(z,1)+.04,y));
  return width(z)+.008*Math.sin(q*pi)-.041*q**4-.073*hollow
}
function deck(u,z){
  const x=(2*u-1)*width(z);
  return [x,hull(x,z),z]
}
grid('paint',56,44,(u,v)=>deck(u,blend(tail,-.671,v)),true);
grid('paint',56,51,(u,v)=>deck(u,blend(.704,nose,v)),true);
for(let s of [-1,1]){
  grid('paint',9,28,(u,v)=>{
    const z=blend(-.671,.704,v),x=s*blend(.748,width(z),u);return [x,hull(x,z),z]
  },s===1);
  box('trim',s*.748,.565,0,.028,.399,1.4)
}
box('seal',0,.680,.551,1.5,.148,.33);
box('seal',0,.756,-.642,1.515,.076,.111);
box('trim',0,.296,0,1.556,.047,1.39);
box('slot',0,.179,0,1.225,.127,4.047);
for(const z of centers)box('slot',0,.369,z,1.24,.468,.646);
for(const s of [-1,1]){
  const side=(u,v)=>{
    const z=blend(tail,nose,u),y=blend(shoulder(z),road(z),v);
    return [s*skin(z,y),y,z]
  };
  grid('paint',241,15,side,s<0);
  for(const [a,b] of [[tail,back-.366],[back+.366,front-.359],[front+.359,nose]]){
    grid('trim',24,6,(u,v)=>{
      const z=blend(a,b,u),y=blend(.211,.112,v);
      return [s*(width(z)-.033-.026*v*v+.012*Math.sin(v*pi)),y,z]
    },s<0);
    trim('seal',sequence(16,t=>{const z=blend(a,b,t);return [s*(width(z)-.041),.129,z]}),.014)
  }
  for(const center of centers){
    const r=radius(center),cy=wheel(center).r;
    const arch=(u,v)=>{
      const z=center+r*Math.cos(u*pi),y=cy+r*Math.sin(u*pi);
      return [s*(skin(z,y)+.003-.31*v),y,z]
    };
    grid('slot',44,1,arch,s===1);
    box('slot',s*.614,.373,center,.041,.498,.736);
    for(const a of [-1,1])box('slot',s*.719,.249,center+a*(r+.004),.258,.252,.015);
    trim('paint',sequence(38,t=>arch(t,0)),.009);
    trim('seal',sequence(38,t=>arch(t,.042)),.008)
  }
  // The side ducts are actual recesses with curved rolled edges and
  // black radiator faces. The vanes widen and stand off at the rear.
  const depth=(z,y)=>skin(z,y)+.005;
  grid('slot',38,9,(u,v)=>{
    const z=blend(-.948,.482,u),y=inlet(z,v);
    return [s*depth(z,y),y,z]
  },s>0);
  for(let i=0;i<5;i++){
    const k=i/4;
    const blade=(u,v)=>{
      const z=blend(-.942,.485,u),y=inlet(z,k);
      const depth=(.032-.023*u)*Math.cos(v*2*pi);
      const thickness=(.019-.009*u)*Math.sin(v*2*pi);
      return [s*(width(z)-.025+.027*u+depth+.006*Math.sin(k*pi)),y+thickness,z]
    };
    grid('paint',29,10,blade,s===1);
    for(const u of [0,1]){
      const [x,y,z]=blade(u,.25);
      box('paint',x,inlet(z,k),z,u?.018:.06,u?.019:.037,.004)
    }
  }
  const edge=(z,y)=>[s*(skin(z,y)+.003),y,z];
  trim('panel_gap',sequence(16,u=>edge(.608+.027*Math.sin(u*pi),blend(.737,.218,u))),.0037);
  trim('panel_gap',sequence(18,u=>edge(-.683-.096*u,blend(.765,.218,u))),.0037);
  trim('panel_gap',sequence(22,u=>edge(blend(-.778,.608,u),.215)),.003);
  for(const [a,b] of [[tail,back-.344],[back+.344,-.942],[.485,front-.344],[front+.344,nose]]){
    trim('seal',sequence(22,t=>{const z=blend(a,b,t);return edge(z,.454-.017*z)}),.008)
  }
  for(const z of [tail,nose]){
    const y=.454-.017*z,f=Math.sign(z);
    trim('seal',[edge(z-f*.038,y),edge(z,y),[s*(width(z)-.013),y,z+f*.017],
      [s*(width(z)-.035),y,z+f*.024]],.011)
  }
  for(let j=0;j<9;j++){
    const z=-.917+.014*j;
    trim('satin',sequence(9,t=>{
      const y=inlet(z,.04+.92*t);return [s*(depth(z,y)+.008),y,z]
    }),.0036)
  }
  box('slot',s*.894,.714,-.483,.023,.033,.155);
  box('satin',s*.908,.723,-.481,.009,.012,.136);
  oval('reflector',s*skin(.683,.502),.502,.683,.015,.018,.045);
  for(let n=0;n<4;n++)trim('panel_gap',sequence(4,t=>{
    const z=blend(.473,.59,t);return edge(z,.243+.006*n)
  }),.0018)
}

// A compact hardtop with curved screen edges, quarter windows, recessed
// backlight and open channels between the deck and flying buttresses.
const roof=(u,v)=>{
  const z=blend(-.66,.143,v),q=2*u-1;
  return [q*(.615+.031*Math.sin(v*pi)),1.17-.049*q**3*q-.031*(2*v-1)**2,z]
};
const row=(fn,t)=>sequence(23,u=>fn(u,t)),column=(fn,t)=>sequence(15,v=>fn(t,v));
grid('paint',32,18,roof,true);
const screen=(u,v)=>{
  const q=2*u-1,z=.913-.205*q*q;
  const [x,y,az]=roof(u,1),bx=.781*q;
  return [blend(x,bx,v),blend(y,hull(bx,z)+.003,v)+.032*Math.sin(pi*v),blend(az,z,v)]
};
grid('glass',44,19,screen,true);
trim('seal',row(screen,.994),.016);trim('seal',row(screen,.018),.009);
trim('paint',row(roof,.998),.011);
for(const s of [-1,1]){
  const side=(1+s)/2;
  const window=(u,v)=>{
    const [x,y,z]=roof(side,u),end=blend(-.758,.708,u);
    const seat=hull(.781,end)-.002;
    return [blend(x,s*.781,v)+.015*s*Math.sin(pi*v),blend(y,seat,v)+.032*u*Math.sin(pi*v),blend(z,end,v)]
  };
  grid('glass',30,10,window,s<0);
  const r=column(screen,side);
  trim('seal',r,.025);trim('paint',r.map(([x,y,z])=>[x+s*.005,y+.009,z-.007]),.023);
  trim('paint',row(window,.004),.016);
  oval('paint',s*.616,1.091,.143,.027,.023,.029);
  trim('seal',row(window,.98),.014);
  trim('panel_gap',row(window,.043),.006);
  for(const k of [.015,.174,.871])trim('seal',column(window,k),k===.015?.018:.009);
  // Flying buttress, wrapped around a narrow ridge at the upper seam.
  const outer=(u,v)=>{
    const [x,y,z]=window(0,v),last=-1.683;
    const endX=s*(.673+.165*v);
    return [blend(x,endX,u)+s*.023*Math.sin(v*pi)*Math.sin(pi*u),
      blend(y,hull(endX,last),u)-.022*Math.sin(u*pi),blend(z,last,u)]
  };
  const inner=(u,v)=>{
    const [x,y,z]=outer(u,0);
    return [x-s*(.046-.028*u)*v,blend(y,top(z)-.012,v),z]
  };
  grid('paint',29,10,outer,s>0);grid('paint',27,5,inner,s<0);
  trim('paint',row(outer,0),.017);
  trim('paint',column(outer,.017),.011);
  trim('panel_gap',row(inner,.927),.004);
  trim('seal',sequence(14,t=>screen(side===1?.51+t*.36:.03+t*.39,.929-.051*t)),.007);
  trim('satin',sequence(7,t=>screen(side===1?.51+t*.23:.12+t*.25,.978-t*.074)),.006);
  const door=(u,v)=>[s*(.723+.045*v),.326+.447*v,blend(-.64,.641,u)];
  grid('hide',8,4,door,s>0);
  box('trim',s*.706,.557,-.066,.052,.063,.425);
  box('bolts',s*.682,.595,-.017,.024,.033,.137)
}
const backlight=(u,v)=>[blend(-.611,.611,u),blend(.794,1.139-.049*(2*u-1)**4,v),-.66-.018*(1-v)];
grid('glass',24,8,backlight,true);
trim('seal',row(backlight,.022),.012);trim('seal',row(backlight,.982),.01);
for(let j=0;j<7;j++)trim('satin',row(backlight,.154+.107*j),.00092);
box('trim',0,.523,-.654,1.26,.543,.025);
box('trim',0,.654,.46,1.365,.166,.237,'shell',.055);
oval('seal',.325,.71,.359,.218,.117,.135);
chamfer('seal',0,1.039,.205,.196,.061,.031);
box('trim',0,1.09,.184,.021,.058,.031);
box('trim',0,.392,-.112,.204,.168,1.147);
for(const s of [-1,1]){
  // Tan bolsters and adjustable headrests around the donor bucket seats.
  const x=s*.359;
  oval('hide',x,.759,-.461,.206,.215,.084);
  oval('leather',x,.953,-.487,.136,.086,.077);
  for(const a of [-1,1]){
    oval('leather',x+a*.172,.642,-.405,.052,.198,.081);
    trim('stitch',[[x+a*.147,.51,-.355],[x+a*.165,.671,-.337],[x+a*.122,.873,-.408]],.004)
  }
  for(let i=0;i<7;i++)box('slot',x+.011*i,.709,.334,.006,.065,.048);
}
for(let i=0;i<3;i++){
  const x=.213+i*.109;
  part('brakes',new T.CylinderGeometry(.049,.049,.011,22).rotateX(pi/2).translate(x,.73,.252));
  part('slot',new T.CylinderGeometry(.043,.043,.012,22).rotateX(pi/2).translate(x,.73,.248));
  trim('reflector',[[x,.73,.239],[x+.012,.76,.239]],.003)
}
box('alloy',0,.485,.021,.121,.012,.147);
for(let i=-1;i<=1;i++)box('seal',i*.028,.493,.021,.009,.005,.107);
box('seal',0,.493,.021,.064,.005,.011);
trim('pipe',[[0,.481,.021],[0,.58,.01]],.007);
oval('seal',0,.598,.009,.025,.025,.025);
for(let i=0;i<3;i++)box('satin',0,.535+i*.032,.298+i*.013,.188,.026,.075);
// Slotted engine lid, raised centre plenum and removable inspection panels.
for(const s of [-1,1]){
  const line=(x,a,b)=>sequence(22,t=>{const z=blend(a,b,t);return [s*x,hull(x,z)+.002,z]});
  trim('panel_gap',line(.428,.836,1.909),.0036);
  trim('panel_gap',line(.759,1.494,1.885),.0034);
  for(const z of [1.498,1.887])trim('panel_gap',sequence(13,t=>{
    const x=blend(.428,.759,t),zz=z+.034*Math.sin(t*pi);return [s*x,hull(x,zz)+.002,zz]
  }),.0036);
  trim('panel_gap',line(.558,-1.922,-.691),.004);
  for(let i=0;i<5;i++){
    const x=s*(.575+.012*i);
    trim('slot',line(Math.abs(x),-1.551,-.834),.003)
  }
}
for(let i=0;i<16;i++){
  const z=-.771-i*.068;
  for(const side of [-1,1]){
    const w=i<10?.307:.518,mid=.534-w*.5;
    box('slot',side*mid,top(z)+.006,z,w,.012,.055);
    box('paint',side*mid,top(z)+.019,z-.011,w+.006,.013,.038,'shell',.215)
  }
}
chamfer('paint',0,.825,-1.056,.464,.055,.657,.02);
for(let i=-5;i<=5;i++)box('slot',i*.031,.855,-1.112,.012,.007,.446);
trim('panel_gap',sequence(32,t=>{const x=blend(-.428,.428,t),z=1.909+.037*Math.sin(t*pi);return [x,hull(x,z)+.002,z]}),.0038);
box('hub',0,hull(0,1.998)+.006,1.998,.042,.009,.057,'shell',.273);
box('enamel',0,hull(0,1.998)+.011,1.998,.019,.004,.027,'shell',.273);

// Sculpted front and rear bumper bands, undertrays and rubber reveals.
for(const s of [1,-1]){
  const z=s===1?nose:tail,wide=width(z),mid=.454-.017*z;
  grid('paint',56,15,(u,v)=>{
    const x=(2*u-1)*wide,y=blend(hull(x,z),.203,v);
    return [x*skin(z,y)/wide,y,z+s*.011*Math.sin(v*pi)*(1-(x/wide)**4)]
  },s>0);
  grid('trim',36,6,(u,v)=>{
    const x=(2*u-1)*(wide-.033-.026*v*v+.012*Math.sin(v*pi));
    return [x,blend(.211,.112,v),z+s*(.006+.018*v)]
  },s>0);
  chamfer('seal',0,mid,z+s*.014,wide*2-.009,.028,.036,.008);
  const lip=wide-.032;
  trim('satin',sequence(23,t=>[blend(-lip,lip,t),.13,z+s*.023]),.017)
}
// Clear indicator prisms, fine horizontal reflectors and recessed grille.
chamfer('seal',0,.313,2.086,.883,.191,.031,.018);
for(let i=0;i<6;i++)box('grille',0,.236+.03*i,2.104,.847,.008,.013);
for(let i=-5;i<=5;i++)box('grille',.076*i,.313,2.102,.009,.172,.012);
box('alloy',0,.313,2.111,.045,.048,.008);
box('seal',0,.313,2.114,.033,.038,.002);
for(const s of [-1,1]){
  chamfer('slot',s*.601,.324,2.083,.333,.155,.033,.012);
  chamfer('fluted',s*.562,.326,2.099,.214,.122,.013,.01);
  chamfer('lamp_amber',s*.711,.326,2.096,.073,.122,.018,.009);
  for(let i=0;i<4;i++)box('light_front',s*.559,.289+i*.026,2.108,.184,.009,.006);
  for(let i=0;i<16;i++)box('fluted',s*(.462+.013*i),.326,2.111,.004,.112,.004);
  for(let i=0;i<4;i++)box('reflector',s*(.687+.015*i),.326,2.108,.004,.108,.004);
  for(let i=0;i<5;i++)box('slot',s*.582,.218-i*.011,2.093,.25,.006,.011);
  box('seal',s*.678,.45,2.073,.053,.015,.022);
  box('seal',s*.397,.143,2.097,.089,.031,.012)
}
// A blacked-out full-width rear panel conceals the brake-light assemblies.
chamfer('slot',0,.675,-2.073,1.583,.229,.035,.019);
for(const s of [-1,1]){
  chamfer('light_rear',s*.477,.673,-2.093,.243,.175,.012,.013);
  chamfer('lamp_amber',s*.687,.675,-2.093,.158,.175,.013,.008);
  box('fluted',s*.397,.649,-2.099,.072,.068,.004);
  for(let i=0;i<14;i++)box('lamp_red',s*(.37+.016*i),.673,-2.102,.004,.165,.005);
  for(let i=0;i<7;i++)box('reflector',s*(.621+.022*i),.675,-2.102,.005,.172,.005);
  // Twin rolled tailpipes on both sides with a recessed dark bore.
  chamfer('seal',s*.612,.183,-2.069,.268,.121,.036,.029);
  for(const q of [.553,.664]){
    part('pipe',new T.CylinderGeometry(.048,.046,.117,24,1,true).rotateX(pi/2).translate(q*s,.187,-2.053));
    part('pipe',new T.TorusGeometry(.045,.004,6,24).translate(q*s,.187,-2.111));
    part('slot',new T.CylinderGeometry(.043,.043,.006,28).rotateX(pi/2).translate(q*s,.187,-2.102))
  }
  box('lamp_red',s*.564,.282,-2.079,.204,.033,.022);
  box('seal',s*.174,.449,-2.094,.088,.02,.037);
  box('fluted',s*.174,.443,-2.111,.071,.008,.006)
}
for(let i=0;i<8;i++){
  box('trim',0,.578+i*.027,-2.106,1.556,.014,.009);
  box('satin',0,.584+i*.027,-2.11,1.551,.003,.005)
}
for(let i=-2;i<=2;i++)box('trim',i*.151,.666,-2.098,.011,.204,.016);
chamfer('trim',0,.354,-2.082,.556,.18,.042,.013);
part('registration',new T.PlaneGeometry(.466,.127).rotateY(pi).translate(0,.349,-2.107));
for(let i=-4;i<=4;i++)box('slot',i*.076,.162,-2.088,.065,.039,.008);
// Small raised numeric model script, laid out from individual metal strokes.
const numbers=['abgcd','fgbc','abcdefg'];
for(let i=0;i<3;i++){
  const x=-.052+i*.052,y=.675;
  const strokes={a:[0,.035,1],b:[.019,.018],c:[.019,-.018],d:[0,-.035,1],
    e:[-.019,-.018],f:[-.019,.018],g:[0,0,1]};
  for(const key of numbers[i]){
    const [dx,dy,horizontal]=strokes[key];
    part('rim_machined',new T.BoxGeometry(horizontal?.04:.007,horizontal?.007:.034,.003)
      .translate(-x-dx-dy*.14,y+dy,-2.1135))
  }
}
// Wrap the lenses, trim and valances around the nose and tail together.
// A shared continuous warp keeps the panel joins closed at both corners.
for(const [name,geometries] of parts)if(name.startsWith('shell:')){
  for(const g of geometries){
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const z=p.getZ(i),x=p.getX(i),end=smooth(1.734,2.19,Math.abs(z));
      p.setZ(i,z-Math.sign(z)*(z>0?.142:.081)*end*(x/.84)**4)
    }
    if(!name.endsWith(':registration'))g.computeVertexNormals()
  }
}
// Sphere poles and coincident donor vertices can have zero accumulated
// face area. glTF requires unit normals, including on unused vertices.
for(const geometries of parts.values())for(const g of geometries){
  if(!g.attributes.normal)g.computeVertexNormals();
  const n=g.attributes.normal;
  for(let i=0;i<n.count;i++){
    if(n.getX(i)**2+n.getY(i)**2+n.getZ(i)**2<1e-12)n.setXYZ(i,0,1,0)
  }
}
saveCar('Match/public/art/motor10.glb',parts,colors,
  'Breakline 348 TB study. Adapted from Tevy Mid-Engine Supercar (CC0). See CREDITS.md.');

