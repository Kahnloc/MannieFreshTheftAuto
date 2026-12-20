import * as T from './lib/three.js';
import {cafe,pavilion} from './pavilion-plan.mjs';

// The cabinet, brass, fabric and light sources share the pavilion's two
// batches. Distances along the counter run south from the middle column.
export function dressCafe({part,box,mobile}){
  const mid=pavilion.z;
  const aqua=0x2cccd8,rose=0xf14175,bone=0xffedd2,brass=0xcb9457,ink=0x1c2026;
  const palm=0x195558,plum=0x802d46,mahogany=0x834632,cream=0xf4ce91;
  const rect=(col,x,y,z,w,h,d,lit=false)=>part(box,lit,col,x,y,z,w,h,d);
  const cylinder=new T.CylinderGeometry(1,1,1,mobile?7:16);
  const tumbler=new T.CylinderGeometry(1,.816,1,mobile?7:16);
  // Narrow tubes disappear inside their sockets at both ends.
  const stem=new T.CylinderGeometry(1,1,1,mobile?6:10,1,true);
  const roll=cylinder.clone().rotateZ(Math.PI/2);
  const pipe=cylinder.clone().rotateX(Math.PI/2);
  const round=(col,x,y,z,r,h,lit=false)=>part(cylinder,lit,col,x,y,z,r,h,r);
  const line=(col,x,y,z,r,len,lit=false)=>part(pipe,lit,col,x,y,z,r,r,len);
  const spindle=(x,y,z,r,h)=>part(stem,false,ink,x,y,z,r,h,r);
  const [wall,z,bw,bd,bh]=cafe.rear;
  const [counter,,w,d,h]=cafe.counter;
  // Ribbed cabinetry with inset Art Deco light boxes and an overhanging
  // bullnose stone counter. The rear face can be seen from the public square.
  // Keep the face of every fitting inside the solid, even when the
  // shoulder camera is touching it. The cavity is 38 cm front to back.
  const face=wall-bw*.5;
  rect(mahogany,face+bw-.015,bh*.5,z,.03,bh,bd);
  rect(mahogany,face+.18,.537,z,.34,1.074,bd-.04);
  for(const side of [-1,1]){
    rect(mahogany,face+.19,2.32,z+side*5.182,.32,4.64,.994);
  }
  rect(palm,wall+.202,2.39,z,.036,4.39,bd-.14);
  for(let j=-4;j<=4;j++){
    rect(brass,22.08,2.38,mid+j*1.31,.106,4.46,.056);
    if(j%2===0)rect(0xbf763b,22.143,2.64,mid+j*1.31,.021,1.996,.032,true);
  }
  rect(ink,face+.337,2.36,mid,.044,4.56,11.29);
  rect(palm,counter,.527,z,w-.19,.998,d-.12);
  rect(ink,counter,.129,z,w-.13,.13,d);
  rect(brass,counter,.19,z,w-.11,.045,d);
  const step=mobile?2:1;
  for(let j=-48;j<=48;j+=step)
    rect(j%6?0x88603f:brass,19.56,.603,z+j*.112,.052,.8,.032*step);
  rect(cream,counter,h-.103,z,w-.024,.052,d);
  rect(0xd9be99,counter,h-.04,z,w,.08,d);
  line(0xebb680,19.482,h-.041,z,.039,d);
  line(0xe99046,19.507,.964,z,.018,d-.14,true);
  for(let i=-3;i<=3;i++){
    const at=mid+i*1.55;
    rect(brass,face+.182,2.068,at,.284,2.018,.076);
    rect(0xe79159,face+.025,2.07,at,.033,1.94,.018,true)
  }
  for(let i=-3;i<3;i++){
    const at=mid+(i+.5)*1.55;
    rect(i===-2||i===1?0x5b263c:0x512334,face+.302,2.014,at,.041,2.07,1.42,true);
    for(let j=0;j<4;j++){
      const level=1.118+j*.564;
      rect(mahogany,face+.174,level,at,.299,.055,1.47);
      rect(brass,face+.016,level,at,.024,.059,1.456);
      rect(j%2?0xf57466:0xe44982,face+.095,level-.036,at,.027,.018,1.412,true)
    }
  }
  // On the compact mesh only the half against the opaque cabinet is omitted.
  // Preserve the neck, shoulder and printed wrap along the visible arc.
  const profile=[[.055,0],[.055,.222],[.021,.265],[.021,.341]];
  if(!mobile){profile.unshift([.001,0]);profile.push([.001,.341])}
  const bottle=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),
    mobile?3:9,mobile?Math.PI:0,mobile?Math.PI:2*Math.PI);
  const tints=[0x175851,0xbd6e31,0x33595f,0x901f36,0x1c3b2a,0x6d381f];
  for(let bay=0;bay<6;bay++)for(let level=0;level<3;level++){
    const shelf=1.146+level*.564;
    for(let j=0;j<(mobile?3:6);j++){
      const k=bay*31+level*19+j*5;
      if(k%7===0)continue;
      const dz=(bay-2.5)*1.55+(mobile?j*.447-.469:j*.212-.528)+Math.cos(k*7)*.023;
      const scale=.79+.051*(k%9),tint=tints[k%6],at=mid+dz;
      part(bottle,false,tint,face+.132,shelf,at,mobile?1.26:1,scale,mobile?1.26:1,0,5);
    }
  }
  // Script inlaid in the valance, drawn as continuous round neon tubing.
  rect(mahogany,face+.234,3.757,z,.18,1.378,10.925);
  rect(0x103338,face+.128,3.753,z,.044,1.202,10.734);
  for(const side of [-1,1]){
    line(brass,face+.08,3.748+side*.589,z,.033,10.809);
    for(let i=-1;i<=1;i++)
      line(i?aqua:cream,face+.065,3.75+i*.106,z+side*3.4,.012,i?2.91:3.38,true);
  }
  function script(points,color,weight){
    const guide=new T.CatmullRomCurve3(points.map(([u,v])=>new T.Vector3(face+.048,3.666+v*.53,mid+u*.94)));
    part(new T.TubeGeometry(guide,points.length*(mobile?2:4),weight,mobile?4:7,false),true,color,0,0,0)
  }
  script([[-.55,.65],[-.46,1.02],[-.79,1.045],[-1.12,.62],[-.79,.092],[-.97,-.36],[-1.45,-.43],[-1.5,-.115],[-1.14,.084]],rose,.031);
  script([[-.74,-.13],[-.3,.32],[-.076,.507],[.083,.19],[-.106,-.38],[-.349,-.299],[-.32,.22],[-.1,.482],[.066,.3],[.41,.357],[.841,1.05],[.816,1.234],[.63,1.138],[.386,.27],[.339,-.297],[.53,-.336],[.941,.046]],rose,.028);
  script([[-1.19,-.706],[-.13,-.588],[.96,-.644],[1.45,-.546]],cream,.014);

  // Side booths use rounded upholstery, a tapered pedestal, brass piping
  // and individual table lights. The fixed seats face across the short axis.
  function cushion(x,y,z,w,h,d,color){
    if(mobile){rect(color,x,y,z,w,h,d);return}
    const g=new T.BoxGeometry(w,h,d,4,4,4),pos=g.attributes.position;
    const r=Math.min(.061,h*.44,d*.44);
    const q=new T.Vector3(),v=new T.Vector3(),bounds=new T.Vector3(w/2-r,h/2-r,d/2-r);
    for(let i=0;i<pos.count;i++){
      q.fromBufferAttribute(pos,i);
      v.copy(q).clamp(bounds.clone().negate(),bounds);
      q.sub(v).setLength(r).add(v);
      pos.setXYZ(i,q.x,q.y,q.z);
    }
    g.computeVertexNormals();
    part(g,false,color,x,y,z);
  }
  // Table surface at 856 mm. Revolved porcelain has a foot and a flared
  // lip. Inset the food into the plate, with a separate glaze and fruit.
  const lathe=(points,count)=>new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),count);
  const plate=lathe([[.078,0],[.139,.014],[.142,.023],[.101,.012],[.0001,.012]],mobile?13:24);
  const base=lathe([[.075,.011],[.081,.018],[.079,.071],[.072,.075]],mobile?12:22);
  const icing=lathe([[.08,.065],[.081,.079],[.075,.086],[.0001,.086]],mobile?12:22);
  const fruit=new T.SphereGeometry(1,mobile?6:9,mobile?4:6);
  const cup=lathe([[.036,0],[.043,.016],[.054,.141],[.05,.143],[.047,.126],[.0001,.125]],mobile?12:20);
  for(const {x,z:at,side} of cafe.booths){
    rect(mahogany,x,.067,at,1.97,.038,2.225);
    for(const offset of cafe.seats){
      const rear=at+offset+Math.sign(offset)*.24;
      rect(ink,x,.235,at+offset,1.828,.299,.55);
      rect(brass,x,.383,at+offset,1.895,.028,.592);
      cushion(x,.462,at+offset,1.92,.153,.613,palm);
      cushion(x,.732,rear,1.92,.662,.162,side>0?plum:palm);
      part(roll,false,brass,x,1.049,rear,1.92,.024,.024);
      if(!mobile)for(let j=-4;j<=4;j++)
        rect(0x884c38,x+j*.196,.766,rear,.013,.491,.164);
    }
    for(const sign of [-1,1]){
      const px=x+sign*.573;
      round(ink,px,.117,at,.22,.059);
      round(brass,px,.461,at,.068,.689);
      round(ink,px,.786,at,.184,.052);
      const chocolate=sign===side;
      part(plate,false,bone,px,.856,at);
      part(base,false,chocolate?0x612d20:0xc18040,px,.856,at);
      part(icing,false,chocolate?0x9a4b30:0xffe6ab,px,.856,at);
      for(const f of [-1,1])part(fruit,false,f<0?0xd02032:0x622536,px+f*.017,.953,at+.014*side,.017,.016,.016);
      part(cup,false,sign>0?0x738c88:0x637483,px-sign*.207,.856,at-sign*.164,1,1,1,0,6);
      // Linen and a narrow dessert fork beside the plate.
      rect(sign===side?0xb6b196:0x386f68,px+sign*.214,.86,at,.113,.008,.245);
      const u=px+sign*.214;
      rect(0xd7c9b0,u,.868,at+.029*sign,.013,.006,.119);
      rect(0xd7c9b0,u,.87,at-.046*sign,.026,.005,.032);
      for(let i=-1;i<=1;i++)rect(0xd7c9b0,u+i*.011,.872,at-.073*sign,.004,.004,.029);
    }
    rect(brass,x,.798,at,1.847,.032,.80);
    rect(0xe3c9a8,x,.834,at,1.859,.044,.82);
    round(brass,x,.899,at,.089,.084);
    round(cream,x,1.017,at,.071,.171,true);
    round(brass,x,1.12,at,.116,.036);
    const lampX=side>0?x-.3:x+.3;
    spindle(lampX,3.962,at,.019,1.398);
    round(brass,lampX,3.216,at,.29,.14);
    round(0xffcd8e,lampX,3.119,at,.242,.064,true)
  }
  for(const side of [-1,1]){
    for(let i=0;i<3;i++){
      const at=mid+side*(2.04+i*.9);
      part(tumbler,false,i===1?0x6c3017:bone,19.766,1.182,at,.059,.152,.059,0,6);
      round(0xdfac67,19.766,1.26,at,.072,.017);
      spindle(19.864,3.951,at,.013,1.4);
      round(brass,19.864,3.236,at,.164,.085);
      round(0xfdb067,19.864,3.094,at,.132,.202,true);
    }
    // Counter ends are visible in long views along the street.
    for(const x of [face+.128,19.84]){
      rect(ink,x,1.242,z+side*5.028,.215,.27,.36);
      rect(0x87c7bb,x-.108,1.274,z+side*5.028,.014,.147,.266,true);
    }
  }
}
