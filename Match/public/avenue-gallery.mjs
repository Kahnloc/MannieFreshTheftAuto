import * as T from './lib/three.js';
import {gallery,avenuePalms} from './avenue-plan.mjs';

// The return windows face back toward the hotel. Real rear walls,
// partitions, suspended lights, furnishings and glazing share the hotel
// material batches. Dimensions match the stepped collision in avenue-plan.
export function avenueGallery({box,add},mobile,boards,guests){
  const {wall:x,z,half:h,radius:r,bottom:y,top}=gallery;
  const ink='182630',brass='be895b',pink='ff1870',cream='f5d3b8',aqua='0ce4ff';
  const pane=new T.PlaneGeometry(),cylinder=new T.CylinderGeometry(1,1,1,mobile?8:14);
  const shade=new T.SphereGeometry(1,mobile?7:12,mobile?4:7);
  const curve=new T.CylinderGeometry(1,1,1,mobile?10:18,1,false,0,Math.PI/2);
  function ledge(key,color,height,thick,radius){
    box(key,color,x+radius*.5,height,z,radius,thick,2*h);
    for(const end of [-1,1])add(curve,key,color,x,height,z+h*end,radius,thick,radius,end>0?0:Math.PI/2);
  }
  ledge('fitout','9e625a',y+.16,.32,r+.38);
  ledge('metal',brass,y+.05,.049,r+.42);
  ledge('lamp',pink,y+.116,.072,r+.43);
  ledge('lamp','ff5e9d',y+.277,.046,r+.425);
  ledge('metal',ink,y+.344,.049,r+.39);
  const step=3.13,bays=6,width=h*2/bays;
  const segments=[];
  for(let i=0;i<bays;i++)segments.push([z+h-(i+.5)*width,Math.PI/2,width,false]);
  const sections=mobile?4:7,arc=Math.PI/(2*sections);
  for(const sign of [1,-1])for(let i=0;i<sections;i++){
    const a=(i+.5)*arc+(sign>0?0:Math.PI/2);
    segments.push([z+h*sign,a,2*Math.tan(arc/2),true])
  }
  for(let k=0;k<3;k++){
    const floor=y+.36+k*step;
    ledge('metal',ink,floor+.035,.101,r+.023);
    ledge('fitout',k===2?'e6bfb5':cream,floor+3.001,.23,r+.09);
    ledge('metal',brass,floor+2.885,.043,r+.105);
    ledge('lamp',k===0?pink:aqua,floor+2.966,.046,r+.116);
    for(const [i,[along,a,span,corner]] of segments.entries()){
      const sin=Math.sin(a),cos=Math.cos(a);
      const at=(dist,u)=>[x+dist*sin+u*cos,along+dist*cos-u*sin];
      const put=(geo,key,c,u,d,b,w,l,t=1,angle=0)=>{
        const [px,pz]=at(d,u);
        add(geo,key,c,px,floor+b,pz,w,l,t,a+angle)
      };
      const trim=(key,c,u,d,b,w,l,t)=>{
        const [px,pz]=at(d,u);
        box(key,c,px,floor+b,pz,w,l,t,a);
      };
      const bay=corner?span*(r-.06):span;
      const open=corner||((i+2*k)%5!==3&&!(k===2&&i===4));
      const dist=corner?1.46:.64;
      put(boards[(i+3*k)%8],'joinery',open?(k===1?'ffdab0':'f9ae86'):'463941',
        0,dist,1.46,(corner?span*dist:span)+.018,2.82);
      put(pane,'officeGlass',open?'7899a5':'365066',0,r-.06,1.46,bay+.003,2.8);
      trim('metal',ink,bay*.5,r-.04,1.46,.061,2.83,.14);
      trim('metal',brass,0,r-.147,1.04,bay,.046,.039);
      if(corner)continue;
      trim('fitout','775039',span*.5-.04,1.68,1.48,.12,2.82,2.16);
      trim('metal',ink,0,r-.025,2.482,span,.041,.11);
      for(const side of [-1,1]){
        trim('metal',brass,side*span/6,r-.06,1.46,.042,2.82,.098);
        const w=side===1?.288:(i+k)%2?.638:.348;
        trim('fitout',k===1?'ab696e':'cd986c',side*(span-w)*.5,2.59,1.45,w,2.8,.121);
        for(let j=1;j<(mobile?3:6);j++)
          trim('fitout',j%2?'925457':'efb88d',side*(span/2-j*w/6),2.67,1.45,.029,2.8,.064);
      }
      if(!open)continue;
      const u=k%2?.624:-.33;
      trim('metal',brass,u,1.97,2.59,.019,.61,.019);
      put(shade,'lamp',k%2?'ff8e58':'ffde9a',u,1.97,2.247,.226,.198,.226);
      put(cylinder,'metal',brass,u,1.97,2.401,.127,.107,.127);
      trim('fitout','733c43',-.53,1.353,.388,2.08,.61,.782);
      trim('fitout','ab665e',-.53,1.047,.871,2.11,.66,.179);
      put(cylinder,'metal',brass,.747,2.014,.346,.067,.53,.067);
      put(cylinder,'fitout','ddaa78',.747,2.014,.63,.423,.056,.423);
      if(guests&&(!mobile||k===0)&&((i+k)%3===0)){
        for(const side of [-1,1]){
          const id=(i+2*k+(side>0?1:0))%6;
          const body=guests.getObjectByName('guest'+id).geometry;
          if(!body.attributes.normal)body.computeVertexNormals();
          put(body,'fitout','e8c4bb',-.32+side*.54,2.289,.088,.966,.966,.966,-side*1.22);
        }
      }
    }
  }
  ledge('fitout','edcab7',top-.351,.702,r+.021);
  ledge('metal','214955',top-.346,.522,r+.05);
  for(const b of [.22,.46])ledge('lamp',aqua,top-b,.065,r+.117);
  // Fluted portals frame the curved rooms on the ends. Taper the outer
  // courses and bed the light channels in a recessed bronze lining.
  for(const side of [-1,1])for(let j=-2;j<=2;j++){
    const height=top-y-.22*Math.abs(j),d=z+side*(h+j*.213),reach=r+.33-.062*Math.abs(j);
    box('fitout','e19481',x+reach-.303,y+height/2,d,.61,height,.197);
    box('metal',brass,x+reach+.014,y+height/2,d,.032,height,.117);
    box('lamp',j===0?'ff78a1':pink,x+reach+.041,y+height/2,d,.027,height-.139,.055);
  }

  // Recessed lights embedded in the grilles. Flush glass lenses sit
  // below the lowest vehicle clearance. No extra light or shadow passes.
  for(const [u,v] of avenuePalms)for(const side of [-1,1]){
    const dx=Math.sign(u)*.448;
    add(cylinder,'metal',ink,u+dx,.062,v+side*.28,.107,.015,.107);
    add(cylinder,'lamp',side>0?'ffc571':pink,u+dx,.071,v+side*.28,.074,.006,.074);
  }
}
