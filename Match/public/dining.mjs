// The two south alcoves share a counter-service kitchen. All seating,
// partitions and tabletops retain the room's existing cover footprints.
import * as T from './lib/three.js';
import {rng} from './city.mjs';
import {patrons} from './patrons.mjs';
import {court,cinemaFront} from './parking-court.mjs';

export function inlay(key,mobile){
  const canvas=document.createElement('canvas'),size=mobile?512:1024;
  canvas.width=canvas.height=size;
  const c=canvas.getContext('2d'),rand=rng(778);
  c.scale(size/1024,size/1024);
  if(key==='fan'){
    // Three water-cut stone fans across the 2.8 m runner. Stagger the
    // courses by half a fan, continuing across all four atlas edges.
    c.fillStyle='#23302f';c.fillRect(0,0,1024,1024);
    const bands=[
      [256,'#161e1c'],[253,'#968266'],[251,'#1d2927'],
      [235,'#b0c1be'],[210,'#1c2a28'],[197,'#a6b9b6'],
      [190,'#263534'],[164,'#a8b9b9'],[140,'#202d2c'],
      [128,'#889e9b'],[122,'#242e2c'],[109,'#83918a'],
      [106,'#1d2928'],[76,'#303e3a']
    ];
    for(let row=-2;row<7;row++)for(let col=-1;col<4;col++){
      const x=col*512+(row%2?256:0),y=row*256;
      for(const [r,stone] of bands){
        c.fillStyle=stone;
        c.beginPath();c.arc(x,y,r,Math.PI,2*Math.PI);c.fill()
      }
      // The radial ribs and small ferrule are part of each fan, with a
      // narrow joint at its base instead of a second row of ivory disks.
      c.fillStyle='#99aaa4';
      for(let k=-2;k<=2;k++){
        const angle=k*.48;
        c.beginPath();c.moveTo(x,y);
        c.arc(x,y,70,angle-Math.PI/2-.105,angle-Math.PI/2+.105);c.fill()
      }
      c.fillStyle='#937b5e';c.beginPath();c.arc(x,y,13,Math.PI,2*Math.PI);c.fill();
      c.fillStyle='#1b2423';c.fillRect(x-256,y-2,512,4)
    }
  }else{
    const floor=key==='quarry';
    c.fillStyle=floor?'#452a27':'#807c6f';c.fillRect(0,0,1024,1024);
    const tile=(x,y,w,h)=>{
      const tone=rand();
      c.fillStyle=floor?'hsl('+(9+tone*5)+',43%,'+(27+tone*12)+'%)':'hsl(47,21%,'+(75+tone*10)+'%)';
      c.fillRect(x+2,y+2,w-4,h-4);
      c.fillStyle='#ffffff32';c.fillRect(x+2,y+2,w-4,2);c.fillRect(x+2,y+2,2,h-4);
      c.fillStyle='#140a0547';c.fillRect(x+3,y+h-4,w-5,2);c.fillRect(x+w-4,y+2,2,h-4)
    };
    for(let i=0;i<8;i++)for(let j=0;j<8;j++){
      const x=i*128,y=j*128;
      if(!floor)tile(x,y,128,128);
      else if((i+j)%2){tile(x,y,64,128);tile(x+64,y,64,128)}
      else{tile(x,y,128,64);tile(x,y+64,128,64)}
    }
  }
  // Speckled glaze and fine wear across the entire repeat.
  const pixels=c.getImageData(0,0,size,size),bytes=pixels.data;
  for(let i=0;i<bytes.length;i+=4){
    let grain=(rand()-.5)*16-(rand()<.005?32:0);
    if(key==='fan'){
      // Periodic stone inclusions continue through the repeat at both resolutions.
      const x=2*Math.PI*((i/4)%size)/size,y=2*Math.PI*Math.floor(i/(4*size))/size;
      const fold=Math.sin(3*x+2*y)+.34*Math.sin(9*x-7*y)+.094*Math.sin(36*x-16*y);
      const seam=Math.abs(Math.sin(2*x-4*y+fold));
      const mineral=Math.sin(5*y-7*x+fold*3)+.52*Math.sin(13*x+18*y+fold*2.4);
      grain+=fold*4+mineral*4-19*Math.max(0,1-seam*15)+9*Math.max(0,1-seam*4)
    }
    for(let j=0;j<3;j++)bytes[i+j]+=grain
  }
  c.putImageData(pixels,0,0);
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;
  t.anisotropy=mobile?2:8;return t
}

// Rounded corners form a continuous highlight around each vinyl cushion.
function cushion(w,h,d,r,sx=3,sy=3,sz=3){
  const g=new T.BoxGeometry(w,h,d,sx,sy,sz),p=g.attributes.position,n=g.attributes.normal;
  const v=new T.Vector3(),inner=new T.Vector3(w/2-r,h/2-r,d/2-r),o=inner.clone().negate();
  // Place support loops one radius from the rim, including on shallow
  // surfaces where equally spaced subdivisions stretched the bevel.
  const rim=(u,width,count)=>Math.abs(u)>.49999*width?u:u*count/(count-2)*(1-2*r/width);
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);
    v.set(rim(v.x,w,sx),rim(v.y,h,sy),rim(v.z,d,sz));
    const center=v.clone().clamp(o,inner);
    v.sub(center).normalize();n.setXYZ(i,v.x,v.y,v.z);
    center.addScaledVector(v,r);p.setXYZ(i,center.x,center.y,center.z)
  }
  return g
}

export function dining(v,b,mobile){
  const {box:B,add}=b,{x:X,z:Z,w:W,d:D}=v;
  const gold='c29959',bronze='614234',ivory='f6e6c8',rail='1c252b',alloy='bfc4ba';
  const twopi=Math.PI*2,tube=new T.CylinderGeometry(1,1,1,mobile?10:18);
  const cone=new T.CylinderGeometry(.86,1,1,mobile?10:18);
  const lip=new T.CylinderGeometry(1,1,1,mobile?16:28);
  const roll=(k,c,x,y,z,r,h)=>add(tube,k,c,x,y,z,r,h,r);
  const shade=new T.SphereGeometry(1,mobile?16:28,9,0,twopi,0,Math.PI*.5);
  const wire=new T.TorusGeometry(1,.025,5,28);
  const windowGlass=new T.PlaneGeometry();
  function storefront(x,z,d,transom){
    const upright=(offset,y,h,w=.072,depth=.136,col=alloy)=>
      B('metal',col,x,y,z+offset,depth,h,w);
    const runner=(y,h,depth=.148,col=alloy)=>B('metal',col,x,y,z,depth,h,d);
    const glazing=(u,y,w,h,layer=0)=>add(windowGlass,'pane','b8d9e1',x+layer,y,z+u,w,h,1,Math.PI/2);
    runner(3.292,.063);
    runner(2.886,.095,.186);
    glazing(0,3.11,d-.075,.36);
    for(const side of [-1,1])upright(side*(d/2-.018),3.096,.398,.036);
    if(transom){
      // Recessed track above the clear opening, flush steel threshold below.
      runner(2.939,.036,.202,rail);runner(.085,.018,.414);
      B('metal',rail,x+.226,3.12,z,.139,.281,.97);
      b.poster(2,x+.298,3.12,z,.916,.229,Math.PI/2);
      B('metal','344246',x,2.786,z,.15,.112,.241);
      B('lamp','a1fbbb',x+.082,2.792,z,.012,.021,.052);
      return
    }
    B('ceramic','ffffff',x,.34,z,.393,.68,d);
    runner(.175,.155,.414,rail);runner(.697,.065,.445);
    runner(.745,.046,.164,rail);
    for(const offset of [0,-d/2+.04,d/2-.04]){
      upright(offset,1.791,2.126);
      upright(offset,1.79,2.076,.024,.14,'687379');
    }
    for(const s of [-1,1])glazing(s*d*.25,1.797,d*.5-.04,2.083);
    // Park the telescoping door panels outside the fixed panes, including
    // a rubber seal, a lower kick plate and a tubular pull at hand height.
    const dir=Math.sign(z-Z-13.05),edge=z-dir*d/2;
    glazing(edge-z+dir*.51,1.46,.95,2.58,-.146);
    for(const off of [.05,.977])B('metal',alloy,x-.146,1.466,edge+dir*off,.071,2.74,.077);
    for(const [y,h] of [[.173,.16],[.92,.077],[2.788,.076]])
      B('metal',alloy,x-.146,y,edge+dir*.51,.077,h,1.02);
    B('metal',rail,x-.146,1.45,edge+dir*.008,.047,2.71,.021);
    roll('metal',alloy,x-.265,1.18,edge+dir*.12,.022,.533);
    for(const y of [.973,1.4])B('metal',alloy,x-.21,y,edge+dir*.12,.113,.034,.032);
    if(dir<0){
      for(const t of [-1,1])B('metal',rail,x+.099,2.551,z+.45+t*.314,.008,.569,.008);
      B('metal',rail,x+.1,2.163,z+.45,.052,.284,.97);
      add(windowGlass,'hours','ffffff',x+.129,2.163,z+.45,.922,.24,1,Math.PI/2,0,0,0);
    }
  }
  const steps=mobile?7:13;
  const seat=cushion(1.248,.202,.79,.058,steps,3,mobile?5:8);
  const back=cushion(1.248,.344,.201,.06,steps,5,3);
  // Bake the soft contact at the hip and back separately for each occupied
  // cushion. Nearby booths use every occupied seat on both detail levels.
  function padded(shape,cx,occupants,face){
    const g=shape.clone(),p=g.attributes.position;
    const rgb=new Float32Array(p.count*3);
    const lower=shape===seat;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i)*face;
      let weight=0;
      for(const person of occupants){
        const dx=(cx+x-person.x)/(lower?.268:.306);
        const dz=lower?(z-.065)/.375:0;
        weight=Math.max(weight,Math.exp(-dx*dx-dz*dz))
      }
      const seam=T.MathUtils.smoothstep(Math.abs(x),.53,.629);
      let light=(1-.246*seam)*(1-(lower?.63:.43)*weight);
      if(lower){
        p.setY(i,p.getY(i)-.021*weight*T.MathUtils.smoothstep(p.getY(i),-.054,.096));
        light*=.56+.44*T.MathUtils.smoothstep(z,-.31,.14);
      }else{
        light*=.78+.22*T.MathUtils.smoothstep(p.getY(i),-.146,.07)
      }
      rgb.fill(light,i*3,i*3+3)
    }
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    return g
  }
  const bolster=cushion(.135,.424,.872,.048);
  // Blue vinyl channels sit in a grey laminate carcass. The central
  // return only occupies the solid seat and clears the seated elbows.
  const cheek=cushion(.202,1.093,1.31,.028),cheekCap=cushion(.209,.039,1.328,.016);
  const returnCap=cushion(.114,.037,.963,.016);
  const plinth=new T.LatheGeometry([[.001,0],[.291,0],[.316,.006],[.323,.014],
    [.323,.027],[.318,.033],[.158,.057],[.115,.068],[.1,.079],[.098,.129],[.078,.132]]
    .map(([r,y])=>new T.Vector2(r,y)),mobile?12:24);
  const cord=cushion(1.175,.014,.015,.006);
  const rimTop=cushion(1.826,.065,1.1,.027),laminate=cushion(1.79,.024,1.066,.011);
  const endCap=cushion(.204,.935,1.331,.037),capRail=cushion(.212,.047,1.343,.021);
  const tray=cushion(.448,.029,.323,.012),lid=cushion(.16,.027,.15,.012);
  const dinerTop=cushion(1.79,.024,1.066,.011,mobile?11:21,3,mobile?7:13);
  // Indoor tables have no overhead sun. Bake contact shading around
  // each actual setting into the laminate without another draw pass.
  function usedLaminate(settings){
    const g=dinerTop.clone(),p=g.attributes.position;
    const rgb=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i);
      let light=.93+.11*T.MathUtils.smoothstep(Math.abs(z),.22,.48);
      for(const [u,v,w,d] of settings){
        const a=(x-u)/w,b=(z-v)/d;
        light*=1-.59*Math.exp(-a*a-b*b);
      }
      rgb.fill(light,i*3,i*3+3);
    }
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    return g;
  }
  const foam=new T.SphereGeometry(1,12,8);
  const shoulder=new T.CylinderGeometry(.48,1,1,12);
  const cup=new T.CylinderGeometry(1,.74,1,14);
  // A dropped cup has an open lip and recessed paper lining. Tilt the
  // conical shell so the small base and large rim both touch the tiles.
  const fallenCup=new T.LatheGeometry([[.001,-.086],[.04,-.086],[.054,.083],[.055,.086],
    [.052,.086],[.038,-.081],[.001,-.081]].map(([r,y])=>new T.Vector2(r,y)),mobile?10:17);
  const cupRim=new T.TorusGeometry(.0535,.002,mobile?4:6,mobile?10:17).rotateX(Math.PI/2);
  function droppedOrder(x,z){
    const yaw=.64,tilt=Math.atan2(.172,.015),height=.0855+.086*Math.cos(tilt)+.04*Math.sin(tilt);
    const along=.086*Math.sin(tilt);
    add(fallenCup,'vinyl','b52621',x,height,z,1,1,1,yaw,0,tilt);
    add(cupRim,'flat',ivory,x-along*Math.cos(yaw),height+.086*Math.cos(tilt),z+along*Math.sin(yaw),1,1,1,yaw,0,tilt);
    B('flat','d8c8ac',x-.223,.089,z-.108,.11,.006,.146,-.37);
    B('flat','a89983',x-.218,.096,z-.117,.096,.005,.089,.31,.11);
    B('flat','b83420',x+.078,.089,z-.127,.071,.005,.046,-.76);
  }
  const randomness=rng(816),plantRand=rng(313);
  cinemaFront(B,roll);
  const [bedX,bedZ]=court.bed;
  B('stone','e4d7c7',bedX,.607,bedZ,3.622,1.015,3.022);
  B('marble','fff8e5',bedX,1.11,bedZ,3.681,.124,3.087);
  B('flat','493a2d',bedX,1.18,bedZ,3.353,.024,2.768);
  for(const sign of [-1,1])for(let j=0;j<18;j++)
    B('timber','bc855c',bedX+sign*1.822,.552,bedZ+(j-8.5)*.162,.032,.758,.126);
  // Curved strap leaves, tapered tip, darker centre vein and pale outer rim.
  const leaf=new T.PlaneGeometry(1,1,2,6),p=leaf.attributes.position;
  for(let j=0;j<p.count;j++){
    const u=p.getY(j)+.5,s=p.getX(j);
    p.setXYZ(j,s*.26*(.19+Math.sin(u*2.93))*(1.-u*u),u*(1.38-.88*u),u*u*.88+Math.abs(s)*.064);
  }
  leaf.computeVertexNormals();
  const underside=leaf.clone();
  for(let i=0;i<underside.index.count;i+=3){
    const ix=underside.index.array;
    [ix[i],ix[i+2]]=[ix[i+2],ix[i]]
  }
  underside.computeVertexNormals();
  function bromeliad(x,y,z,size){
    const palette=['286147','699047','749842','337559','89a35e'];
    for(let k=0;k<(mobile?9:15);k++){
      const len=size*(.55+plantRand()*.58),az=k*2.4,tilt=-(k%5)*.225;
      add(leaf,'flat',palette[k%5],x,y,z,len,len,len,az,tilt);
      add(underside,'flat','365631',x,y,z,len,len,len,az,tilt);
    }
    for(let j=0;j<4;j++)add(cone,'flat',j%2?'f76143':'c6372c',x,y+size*.59,z,
      size*.033,size*.244,size*.038,j*1.571,.37);
  }
  for(let i=-1;i<=1;i++)for(const j of [-1,1])
    bromeliad(bedX+i*1.017,1.18,bedZ+j*.63,.72+.22*plantRand());
  const dome=(x,z,y,r,bright)=>{
    roll('metal',rail,x,(4.3+y)/2,z,.012,4.3-y);
    roll('metal',bronze,x,4.29,z,.134,.062);
    roll('metal',gold,x,y+r*.85,z,.058,.165);
    add(shade,'metal',bright?'d4c7b2':'352922',x,y,z,r,r*.8,r);
    // Keep the bottom of the diffuser open to view under the rolled edge.
    add(lip,'lamp',bright?'d7c6ac':'d68d4b',x,y-.006,z,r*.947,.015,r*.947);
    add(lip,'metal',bronze,x,y-.012,z,r*.845,.009,r*.845);
    add(lip,'lamp',bright?'fff5df':'ffdeb0',x,y-.018,z,r*.817,.011,r*.817);
    add(lip,'metal',gold,x,y-.023,z,r*.119,.015,r*.119);
    add(lip,'metal',gold,x,y+.013,z,r*1.012,.024,r*1.012)
  };
  for(const s of [-1,1]){
    // Polished stone in the long side aisles with brass threshold lines.
    const axis=X+s*10.31;
    B('fan','f5f1d9',axis,.079,Z-1.35,2.8,.008,19.5);
    for(const f of [-1,1])for(const off of [1.427,1.535])
      B('metal',gold,axis+f*off,.079,Z-1.35,.034,.012,19.5);
    for(let i=0;i<5;i++){
      const z=Z-9+i*4.02;
      dome(X+s*11.94,z,2.73,.536,false);
      if(i===2||i===3)dome(X+s*6.75,z,2.65,.528,false);
      B('metal',bronze,X+s*9.11,4.24,z,.075,.138,3.95);
      B('lamp','ffddae',X+s*9.13,4.165,z,.035,.019,3.68)
    }
    const u=X+s*11.86;
    B('quarry','ffffff',X+s*(W/2+6.1)*.5,.081,Z+(D/2+9.37)*.5,W/2-6.1,.009,D/2-9.37);
    for(const f of [-1,1])dome(u+f*1.47,Z+(f<0?11.155:14.915),2.68,.284,true);
    const side=X+s*(W/2-.49);
    if(s>0)B('ceramic','ffffff',side,1.91,Z+13.18,.054,3.63,5.92);
    B('ceramic','ffffff',X+s*13.57,1.91,Z+D/2-.49,6.88,3.63,.054);
    for(const [y,h,c] of [[.19,.21,rail],[2.34,.16,'214669'],[2.5,.038,'233044'],[3.59,.21,'264773']]){
      if(s>0)B('vinyl',c,side-s*.04,y,Z+13.18,.04,h,5.92);
      B('vinyl',c,X+s*13.57,y,Z+D/2-.536,6.88,h,.033)
    }
    if(s<0){
      // Mirror the light from the storefront on the end wall.
      const px=X-16.05,pz=Z+D/2-.56;
      add(tube,'metal',rail,px,2.11,pz,.563,.096,.563,0,Math.PI/2);
      add(tube,'metal','abc9d6',px,2.11,pz-.055,.504,.024,.504,0,Math.PI/2);
      add(wire,'metal',alloy,px,2.11,pz-.084,.52,.52,.52);
    }else{
    // A round steel service window and a ribbed stainless counter.
    add(tube,'metal',rail,side-s*.071,2.39,Z+12.31,.62,.12,.62,0,0,Math.PI/2);
    add(tube,'metal','abc9d6',side-s*.143,2.39,Z+12.31,.553,.034,.553,0,0,Math.PI/2);
    add(wire,'metal',alloy,side-s*.17,2.39,Z+12.31,.594,.594,.594,Math.PI/2);
    B('metal',alloy,side-s*.175,1.11,Z+12.97,.405,.056,4.37);
    for(let j=0;j<6;j++)B('metal',rail,side-s*.064,2.02+j*.055,Z+14.4,.04,.025,1.16);
    // Shelves, takeaway cups and pinned receipts by the kitchen hatch.
    for(let i=0;i<6;i++){
      const z=Z+12.87+i*.137;
      for(let j=0;j<3+i%3;j++)roll('flat',i%2?'bc3428':'ffebc3',side-s*.259,1.194+.048*j,z,.059,.099)
    }
    for(let j=0;j<3;j++){
      const z=Z+11.08+j*.263;
      B('flat',ivory,side-s*.075,1.813+j*.06,z,.012,.327,.211,.0,.066*(j-1));
      for(let k=0;k<5;k++)B('flat',rail,side-s*.082,1.875+j*.06-.034*k,z,.007,.008,.135)
    }
    }
    for(const off of [11.08,14.44]){
      const tx=X+s*off,tz=Z+D/2-.54;
      B('metal',rail,tx,2.52,tz,1.398,1.15,.082);
      add(windowGlass,'hours','ffffff',tx,2.52,tz-.048,1.32,1.08,1,Math.PI,0,0,off<12?4:5);
    }
  }
  function setTable(x,z,h,side,index){
    const diner=z>Z+9;
    const top=h+(diner?.021:.023);
    const settings=[];
    for(const off of [-.46,.46]){
      const a=x+off+randomness()*.094,b=z+side*(.079+randomness()*.119);
      const spin=index*.057+(randomness()-.5)*.375;
      const used=randomness(),dx=a+.207,dz=b-side*(.217+.095*randomness());
      if(diner){
        if(used<.13&&off>0)continue;
        settings.push([a-x,b-z,.264,.181]);
        add(tray,'vinyl',used<.72?'2a2525':'8c2d22',a,top+.012,b,1,1,1,spin);
        add(windowGlass,'hours','ffffff',a,top+.027,b,.407,.288,1,spin+(side>0?0:Math.PI),-Math.PI/2,0,off>0?6:7);
        if(used>.44){
          roll('flat','f2e5ca',a,top+.038,b,.105,.016);
          if(used>.62){
            add(foam,'flat','bd732d',a,top+.057,b,.074,.026,.069);
            add(foam,'flat','6e351e',a,top+.083,b,.079,.018,.077);
            add(foam,'flat','7f9b3f',a,top+.098,b,.084,.009,.073);
            add(foam,'flat','df9946',a,top+.106,b,.076,.047,.072)
          }
        }
        B('flat',ivory,a-.135,top+.029,b-.024,.069,.009,.178,spin);
        if(used>.27||off<0){
          settings.push([dx-x,dz-z,.079,.079]);
          add(cup,'vinyl',used>.8?'f1dbb7':'b5271f',dx,top+.087,dz,.054,.172,.054);
          roll('flat',ivory,dx,top+.177,dz,.056,.014);
          roll('flat','dad5be',dx,top+.187,dz,.049,.008);
          add(tube,'flat','fff6da',dx+.004,top+.231,dz,.004,.091,.004,0,0,spin);
          add(cup,'flat',used>.8?'b32220':ivory,dx,top+.084,dz,.0488,.023,.0488);
          for(const y of [.04,.133])roll('flat',ivory,dx,top+y,dz,y>.1?.052:.044,.003)
        }
      }else{
        B('flat','76705b',a,top,b,.43,.009,.31,spin);
        roll('flat',ivory,a,top+.019,b,.137,.022);
        roll('vinyl','fff9e5',a,top+.03,b,.118,.008);
        B('metal',alloy,a+.168,top+.01,b,.013,.01,.2);
        B('metal',alloy,a-.168,top+.01,b,.012,.009,.203);
        roll('metal',gold,dx,top+.019,dz,.047,.012);
        roll('metal',gold,dx,top+.089,dz,.006,.147);
        add(cone,'vinyl','963c3e',dx,top+.189,dz,.047,.077,.047);
        roll('metal',gold,dx,top+.233,dz,.044,.008);
      }
    }
    if(diner){
      // Pleated paper carton, individual fries, a folded receipt and a
      // pair of paper condiment packets at the outside edge of the tray.
      const fx=x-.221*index,fz=z+side*.061;
      B('flat','ba291a',fx,top+.043,fz,.099,.085,.071,.14);
      B('flat','fff4d6',fx,top+.06,fz,.102,.015,.074,.14);
      for(let j=0;j<(mobile?5:9);j++){
        const n=j%5-2;
        B('flat',j%3?'f5b343':'da832a',fx+n*.018,top+.095+.009*(j%4),fz+(j<5?.012:-.011),
          .012,.095,.012,0,(j<5?1:-1)*.184,-n*.135)
      }
      for(const j of [-1,1]){
        B('flat','faefdf',x+j*.748,top+.005,z+j*.215,.091,.006,.168,j*.32);
        B('flat',j<0?'b93121':'826d49',x+j*.748,top+.009,z+j*.217,.056,.002,.043,j*.32)
      }
      const gutter=randomness()*.11-.055,offset=-side*(.25+randomness()*.097);
      settings.push([gutter,offset,.205,.124]);
      x+=gutter;z+=offset;
      B('metal','87918f',x,top+.083,z,.15,.166,.141);
      add(lid,'metal',rail,x,top+.168,z);
      // Recessed spring slot and a folded napkin visible from both sides.
      for(const f of [-1,1]){
        B('metal',rail,x,top+.099,z+f*.072,.12,.095,.005);
        B('flat','d6cbb8',x,top+.098,z+f*.075,.108,.079,.003);
        B('flat',ivory,x,top+.121,z+f*.081,.095,.037,.003,0,-f*.31);
      }
      // A few counters still have their breakfast cards up. They stand
      // in a narrow black clip on the far edge, beyond the hand sweep.
      if((index<0)===(side>0)){
        const u=x-index*.084,v=z-side*.116;
        B('metal',rail,u,top+.015,v,.196,.03,.044);
        B('flat','efe4cc',u,top+.16,v,.178,.268,.008);
        B('flat','b23624',u,top+.265,v+side*.005,.159,.034,.002);
        for(let n=0;n<4;n++){
          B('flat','6b4935',u-.021,top+.224-n*.024,v+side*.005,.075+(n%3)*.014,.007,.002);
          B('flat','a36039',u+.061,top+.224-n*.024,v+side*.005,.021,.007,.002);
        }
      }
      for(const f of [-1,1]){
        const a=x+.132*f;
        const col=f>0?'b72319':'eeaf1b';
        roll('vinyl',col,a,top+.069,z,.038,.138);
        add(shoulder,'vinyl',col,a,top+.151,z,.038,.026,.038);
        roll('flat',ivory,a,top+.17,z,.023,.016);
        add(cone,'flat',ivory,a,top+.192,z,.009,.031,.009)
      }
      return usedLaminate(settings);
    }else{
      roll('metal',gold,x,top+.073,z,.075,.145);
      roll('lamp','ffb45b',x,top+.161,z,.066,.052);
      const cx=x-index*.32,cz=z-side*.318;
      add(cone,'metal',bronze,cx,top+.098,cz,.061,.188,.061);
      roll('metal',gold,cx,top+.188,cz,.053,.021);
      bromeliad(cx,top+.184,cz,.219)
    }
  }
  const arch=[0,Math.PI/2].map(a=>{
    const g=new T.TorusGeometry(.478,.019,5,mobile?7:12,Math.PI/2);
    return g.rotateZ(a).rotateY(-Math.PI/2)
  });
  const chairSeat=cushion(.555,.127,.502,.056),chairBack=cushion(.553,.372,.123,.057);
  const roundTable=new T.CylinderGeometry(1,1,1,mobile?18:36);
  const cover=new T.CylinderGeometry(.6,.82,1,16);
  function bistro(x,z){
    roll('metal',bronze,x,.125,z,.315,.082);
    roll('metal',gold,x,.167,z,.289,.025);
    roll('metal',bronze,x,.471,z,.079,.637);
    roll('metal',gold,x,.698,z,.114,.087);
    add(roundTable,'metal',gold,x,.799,z,.56,.071,.56);
    add(roundTable,'marble','ede4ce',x,.834,z,.549,.035,.549);
    roll('metal',bronze,x,.872,z,.1,.033);
    roll('metal',gold,x,.997,z,.019,.251);
    add(cover,'lamp','ffc680',x,1.114,z,.151,.118,.151);
    roll('metal',bronze,x,1.177,z,.097,.014);
    for(const side of [-1,1]){
      const a=x+side*.323,u=x+side*.887;
      roll('vinyl','f2ecda',a,.869,z,.144,.027);
      roll('metal',gold,a,.887,z,.127,.008);
      roll('vinyl',ivory,a,.892,z,.122,.008);
      B('flat','64867b',a,.908,z,.188,.026,.077,.13);
      for(const sign of [-1,1]){
        B('metal',alloy,a,.862,z+sign*.173,.196,.013,.018);
        for(const f of [-1,1]){
          const dx=f*.187,dz=sign*.196;
          add(cone,'timber','6c4331',u+dx,.318,z+dz,.026,.451,.026,0,-dz*.47,dx*.48);
          roll('metal',gold,u+dx*1.11,.125,z+dz*1.11,.027,.074)
        }
        B('metal',gold,u+side*.203,.719,z+sign*.192,.033,.392,.032);
      }
      add(chairSeat,'vinyl','336659',u,.56,z,1,1,1,Math.PI/2);
      add(chairBack,'vinyl','244e42',u+side*.211,.851,z,1,1,1,Math.PI/2,side*.14);
      B('metal',gold,u+side*.264,.852,z,.019,.035,.531);
      roll('metal',gold,x+side*.152,.862,z+.231,.048,.012);
      roll('metal',gold,x+side*.152,.924,z+.231,.007,.121);
      add(cone,'vinyl','782640',x+side*.152,1.016,z+.231,.047,.08,.047)
    }
    dome(x,z,2.38,.34,false)
  }
  // The breakfast rail fits under the window returns, clear of the sliding
  // leaves. All stools are fixed to the floor through a common toe rail.
  const backBow=new T.TorusGeometry(.192,.016,6,mobile?11:19,Math.PI);
  backBow.rotateY(Math.PI/2);
  const stoolTop=new T.SphereGeometry(1,mobile?12:20,6);
  function windowSeats(x,z,d){
    const n=d>2?3:2;
    B('vinyl','1d2934',x-.305,.872,z,.493,.046,d);
    B('metal',alloy,x-.305,.899,z,.498,.019,d);
    B('vinyl','47413a',x-.305,.915,z,.485,.021,d-.012);
    for(const f of [-1,1]){
      B('metal',rail,x-.373,.471,z+f*(d/2-.118),.07,.742,.069);
      B('metal',rail,x-.275,.842,z+f*(d/2-.118),.36,.047,.063)
    }
    add(tube,'metal',alloy,x-.206,.264,z,.028,d-.188,.028,0,Math.PI/2);
    for(let i=0;i<n;i++){
      const at=z+(i-(n-1)/2)*.704,u=x+.213;
      roll('metal',rail,u,.113,at,.174,.052);
      roll('metal',alloy,u,.144,at,.126,.022);
      roll('metal',alloy,u,.373,at,.047,.448);
      roll('metal',rail,u,.575,at,.222,.055);
      add(stoolTop,'vinyl','325685',u,.614,at,.219,.061,.219);
      add(backBow,'metal',rail,u+.197,.943,at);
      for(const j of [-1,1]){
        roll('metal',rail,u+.197,.764,at+j*.192,.016,.362);
        roll('metal',rail,u+.202,.856,at+j*.067,.009,.503)
      }
      if((i===0)===(n===3)){
        add(cup,'vinyl','ac271c',x-.289,1.015,at,.058,.179,.058);
        roll('flat',ivory,x-.289,1.108,at,.061,.009);
        roll('flat',ivory,x-.289,1.16,at,.004,.107)
      }else{
        B('flat','f2e6ca',x-.294,.928,at,.138,.005,.206,-.243);
        B('flat','aa6352',x-.268,.932,at,.023,.003,.129,-.243)
      }
    }
  }
  const urnWall=new T.LatheGeometry([[.155,0],[.188,.018],[.187,.09],[.182,.099],
    [.183,.544],[.192,.552],[.195,.575],[.17,.593],[.114,.619],[.001,.626]]
    .map(([x,y])=>new T.Vector2(x,y)),mobile?22:38);
  function beverageStation(x,z){
    B('metal',rail,x,.152,z,1.006,.132,.95);
    B('ceramic','d9d6c6',x,.599,z,1.104,.821,1.014);
    B('vinyl',rail,x,1.019,z,1.14,.048,1.09);
    B('metal',alloy,x,1.051,z,1.14,.026,1.09);
    B('vinyl','53483f',x,1.066,z,1.128,.009,1.075);
    for(const f of [-1,1]){
      B('metal','67767a',x+.554,.622,z+f*.237,.027,.693,.452);
      B('metal',alloy,x+.574,.831,z+f*.071,.036,.138,.023)
    }
    // Receipt, a narrow drain rack and sleeves of tapered paper cups.
    B('flat',ivory,x+.252,1.074,z+.289,.186,.006,.254,.146);
    B('vinyl',rail,x+.052,1.08,z-.24,.24,.019,.298);
    for(let j=0;j<10;j++)B('metal',alloy,x+.052,1.093,z-.36+j*.027,.229,.008,.009);
    for(const f of [-1,1]){
      const u=x-.214+f*.128,v=z+.259;
      roll('metal',rail,u,1.085,v,.093,.031);
      for(let j=0;j<(f>0?7:4);j++){
        const y=1.18+j*.027;
        add(cup,'vinyl',f>0?'ad2216':'f1e3ba',u,y,v,.077,.162,.077);
        roll('flat',ivory,u,y+.082,v,.079,.009)
      }
      roll('flat','ad8d6c',u,1.266+(f>0?6:3)*.027,v,.069,.005)
    }
  }
  function dispenser(x,z){
    roll('vinyl',rail,x,1.095,z,.182,.049);
    add(urnWall,'metal','aeb6b8',x,1.119,z);
    for(const y of [1.217,1.663,1.68])roll('metal',rail,x,y,z,.192,.012);
    roll('vinyl',rail,x,1.754,z,.052,.02);
    B('metal','203443',x+.17,1.411,z+.065,.04,.215,.021);
    for(let j=0;j<6;j++)B('flat',ivory,x+.192,1.341+.026*j,z+.065,.008,.005,.014);
    add(tube,'metal',alloy,x+.241,1.292,z,.031,.173,.031,0,0,Math.PI/2);
    roll('metal',rail,x+.315,1.294,z,.031,.103);
    B('vinyl','b22e21',x+.346,1.361,z,.114,.038,.055,0,0,.22);
  }
  return part=>{
    const {type,x,z,w,h,d,face:s}=part;
    if(type==='windowRail'){windowSeats(x,z,d);return true}
    if(type==='beverage'){beverageStation(x,z);return true}
    if(type==='urn'){dispenser(x,z);return true}
    if(type==='storeWindow'||type==='storeTransom'){
      storefront(x,z,d,type==='storeTransom');
      return true
    }
    const diner=z>Z+9;
    if(type==='bistro'){
      bistro(x,z);
      return true
    }
    if(type==='planter'){
      B('timber','734736',x,h*.5,z,w,h,d);
      for(const level of [.14,h-.13,h-.04])B('metal',gold,x,level,z,w+.04,.033,d+.04);
      B('flat','252520',x,h+.022,z,w-.09,.056,d-.085);
      for(const offset of [-.82,0,.82])bromeliad(x,h+.046,z+offset,offset?.94:1.21);
      return true
    }
    if(type==='sofa'){
      const vinyl=diner?'385e96':'255750',edge=diner?'202f45':'12312e';
      const occupants=patrons.filter(p=>Math.abs(p.z-z)<.31&&Math.abs(p.x-x)<w/2);
      B('metal',rail,x,.146,z,w-.185,.137,d-.211);
      B('vinyl',diner?'a8aaa6':bronze,x,.298,z,w,.239,d);
      B('metal',edge,x,.35,z,w+.026,.039,d+.023);
      B('vinyl',diner?'b4b4ad':edge,x,h*.54,z-s*.53,w,h*.92,.265);
      for(let j=0;j<4;j++){
        const cx=x+(j-1.5)*1.263;
        add(padded(seat,cx,occupants,s),'vinyl',vinyl,cx,.483,z+s*.133);
        const trim=diner?'5878a1':'377167';
        add(cord,'vinyl',trim,cx,.523,z+s*.527);
        const lumbar=padded(back,cx,occupants,s);
        for(let k=0;k<2;k++){
          const rz=z-s*(.286+k*.048);
          add(lumbar,'vinyl',vinyl,cx,.761+k*.349,rz,1,1,1,0,-s*.13);
          add(cord,'vinyl',trim,cx,.858+k*.349,rz+s*.089);
          for(const dx of [-.314,.314])
            add(foam,'vinyl',edge,cx+dx,.762+k*.349,rz+s*.099,.021,.021,.008)
        }
      }
      // Break the long banquettes into small groups, leaving the front
      // edge, doorway and original playable aisle unchanged.
      if(diner){
        B('vinyl','b8b8af',x,.848,z+s*.087,.104,.88,.941);
        add(returnCap,'vinyl',rail,x,1.3,z+s*.087);
        B('metal','73787c',x,.867,z+s*.561,.076,.828,.009);
        B('vinyl',edge,x,.689,z+s*.566,.069,.417,.006);
      }else{
        B('vinyl',bronze,x,.669,z+s*.131,.11,.544,.903);
        add(bolster,'vinyl',vinyl,x,.822,z+s*.15);
        B('metal',gold,x,.872,z+s*.596,.113,.048,.022);
      }
      B('metal',edge,x,.406,z+s*.68,w-.238,.028,.017);
      for(const f of [-1,1]){
        const ax=x+f*2.635;
        if(diner){
          add(cheek,'vinyl','b9bab6',ax,.748,z);
          add(cheekCap,'vinyl',rail,ax,1.304,z);
          // Recessed panel and vertical aluminum edging on each aisle end.
          B('metal','767f82',ax,.814,z+s*.655,.176,.905,.011);
          B('vinyl','b5b4a9',ax,.812,z+s*.661,.15,.887,.005);
          for(const dz of [-.596,.596])
            B('metal','838985',ax+f*.102,.806,z+dz,.006,.957,.018);
          B('metal','828586',ax+f*.101,.332,z,.007,.027,1.215);
        }else{
          add(endCap,'vinyl',bronze,ax,.609,z);
          add(capRail,'metal',gold,ax,1.042,z);
        }
        B('metal',diner?alloy:gold,ax,.279,z+s*.668,.168,.044,.011);
        B('metal',edge,ax,.212,z+s*.668,.168,.058,.011)
      }
      B('metal',diner?rail:gold,x,h-.015,z-s*.534,w+.02,.035,.286);
      return true
    }
    if(type==='table'){
      const support=h-.021;
      for(const f of [-1,1]){
        const u=x+f*.994;
        if(diner){
          add(plinth,'metal','353e45',u,.086,z);
          roll('metal','9a9b94',u,.109,z,.324,.009);
          roll('metal','53636b',u,.467,z,.082,.56);
          roll('metal',rail,u,.738,z,.164,.064);
          roll('metal','827b6e',u,.709,z,.166,.008);
          B('vinyl',rail,u,support-.056,z,1.799,.023,d-.031);
        }else{
          roll('metal',rail,u,.119,z,.325,.08);
          roll('metal',gold,u,support*.51,z,.082,support-.18);
        }
        add(rimTop,'metal',diner?alloy:gold,u,support-.03,z,1,1,d/1.1);
        const surface=setTable(u,z,support,diner?Math.sign(z-Z-13.05):Math.sign(z-Z),f);
        add(surface??laminate,diner?'vinyl':'marble',diner?'322f2c':'ffe8c7',u,h-.012,z,1,1,(d-.034)/1.066);
        if(diner&&x<X&&z<Z+13&&f>0)droppedOrder(u-.627,z+.339);
      }
      return true
    }
    if(type==='upright'||type==='cornice'){
      if(type==='upright'){
        for(const off of [-1,1]){
          B('timber','9f6549',x+off*.49,2.25,z,.191,2.42,d);
          B('metal',gold,x+off*.382,2.27,z,.038,2.45,.169)
        }
      }else B('timber','9f6549',x,(part.b+h)/2,z,w,h-part.b,d);
      return true
    }
    if(type==='screen'&&d>w){
      B('timber','714634',x,h/2,z,w,h,d);
      for(const end of [-1,1]){
        const pz=z+end*(d/2-.496);
        B('metal',bronze,x,h+.09,pz,.7,.176,.82);
        B('metal',gold,x,h+.183,pz,.728,.023,.839);
        B('flat','261e1a',x,h+.199,pz,.651,.023,.774);
        for(const f of [-1,1])bromeliad(x,h+.207,pz+.216*f,.76+.17*f)
      }
      B('metal',bronze,x,3.712,z,w+.08,.43,d+.08);
      // Round the ends of the balustrade with reeded brass and a wall light.
      for(const end of [-1,1]){
        const cz=z+end*(d*.5+.032);
        for(let n=-3;n<=3;n++)B('metal',n%2?bronze:gold,x+n*.151,.555,cz,.034,.931,.051);
        for(const f of [-1,1]){
          B('metal',bronze,x+f*.475,2.36,cz,.206,1.32,.069);
          B('lamp','ffd693',x+f*.475,2.36,cz+end*.054,.081,1.137,.053)
          for(const y of [2.02,2.49,2.96]){
            const g=new T.TorusGeometry(.409,.022,5,mobile?7:12,Math.PI/2);
            g.rotateZ(f>0?0:Math.PI/2);
            add(g,'metal',gold,x,y,cz)
          }
        }
        B('metal',bronze,x,2.188,cz,.042,2.32,.041)
      }
      for(const f of [-1,1]){
        const u=x+f*(w/2+.024);
        for(let n=-2;n<=2;n++){
          const cz=z+n*1.148;
          B('metal',bronze,u,1.853,cz-.57,.087,3.56,.088);
          B('metal','203433',u+f*.049,1.853,cz-.57,.023,3.56,.064);
          B('metal',gold,u+f*.063,1.853,cz-.57,.013,3.56,.014);
          if(n%2===0){
            B('lamp','ffd499',u+f*.066,2.68,cz-.57,.016,.676,.023);
            for(const y of [2.32,3.04])B('metal',gold,u+f*.053,y,cz-.57,.083,.048,.119)
          }
          B('metal',bronze,u,2.25,cz,.065,2.45,.047);
          for(const sign of [-1,1])for(let j=0;j<3;j++){
            const y=1.87+j*.48;
            // Quarter circles in the vertical YZ plane.
            add(arch[sign>0?0:1],'metal',j===1?bronze:gold,u+f*.056,y,cz,1,1,1);
            B('metal',j===1?bronze:gold,u+f*.056,y*.5,cz+sign*.478,.038,y,.038)
          }
        }
      }
      for(const y of [.18,1.046,3.42,3.85])B('metal',gold,x,y,z,w+.181,.059,d+.099);
      return true
    }
    return false
  }
}
