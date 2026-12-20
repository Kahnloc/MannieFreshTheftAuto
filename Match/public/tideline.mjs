import * as T from './lib/three.js';
import {rng} from './city.mjs';
import {avenueGallery} from './avenue-gallery.mjs';
import {tideline} from './venues.mjs';


export function lobbyLantern(v,{add},mobile){
  const glass=new T.PlaneGeometry(),bulb=new T.SphereGeometry(1,mobile?9:16,mobile?6:10);
  const chrome=new T.CylinderGeometry(1,1,1,mobile?10:18);
  const bar=new T.BoxGeometry();
  const brass='cf9350',graphite='211820',east=v.x+v.w*.5;
  // An inset, glazed lantern over the main doors. Keep its outer skin
  // behind the portal. The cluster is supported by individual slim drops.
  const above=(g,k,c,u,y,d,w,h,l)=>add(g,k,c,east+d,y,v.z-u,w,h,l,Math.PI/2);
  above(bar,'fitout','433125',0,7.102,.329,7.33,4.955,.14);
  above(bar,'metal','453b35',0,4.752,1.263,7.515,.201,2.58);
  above(panel(7),'joinery','cf9963',0,6.641,.58,7.215,3.596,1);
  for(let i=-13;i<=13;i++)above(bar,'fitout',i%2?'90623e':'a97c51',i*.266,9.014,.616,.062,1.129,.08);
  for(let j=-2;j<=2;j++){
    const u=1.443*j;
    above(glass,'officeGlass','607785',u,7.129,2.312,1.434,4.83,1);
    for(const y of [5.537,8.979])above(bar,'metal','524337',u,y,2.351,1.449,.047,.099);
    above(bar,'metal','443d39',u+.717,7.128,2.32,.05,4.86,.149);
  }
  for(let i=0;i<15;i++){
    const u=(i-7)*.42,y=6.18+1.215*(1-Math.cos(i*.761)),d=1.273+.567*Math.sin(i*2.4);
    above(chrome,'metal',graphite,u,(9.57+y)/2,d,.013,9.57-y,.013);
    above(chrome,'metal',brass,u,y+.247,d,.085,.28,.085);
    above(bulb,'lamp',i%2?'ffdfa2':'ffbb70',u,y,d,.163,.209,.163);
  }
}

// Shallow vitrine behind the panes on the two blank return walls. All the
// fittings stay within 41 cm of solid stone. Leave the adjacent vaults open.
export function lobbyWindows(v,{box,add},mobile){
  const glass=new T.PlaneGeometry(),bulb=new T.SphereGeometry(1,mobile?9:16,mobile?6:10);
  const chrome=new T.CylinderGeometry(1,1,1,mobile?10:18);
  const bar=new T.BoxGeometry();
  const amber='f1aa5b',bronze='ab6937',brass='cf9350',graphite='211820';
  // Turned decanters in a shallow mirrored cabinet. Model the shoulder,
  // raised lip, capsule and label at their actual depths behind the glass.
  const profile=rows=>new T.LatheGeometry(rows.map(([x,y])=>new T.Vector2(x,y)),mobile?6:10);
  const bottles=[
    profile([[.36,0],[.42,.047],[.42,.66],[.35,.73],[.146,.77],[.146,.97],[.19,.98],[.19,1]]),
    profile([[.43,0],[.47,.048],[.47,.53],[.435,.59],[.19,.72],[.156,.88],[.156,1]]),
    profile([[.39,0],[.39,.65],[.31,.731],[.147,.82],[.147,1]])
  ];
  const sleeve=profile([[1,0],[1,1]]);
  const palette=['4f8c83','bf6330','3e3028','b08865','30585a','7d3036','40553c','873e19'];
  const labels=['e8d2ad','f7d8c5','304652','efc67c','451e1c','f3e4c4'];
  const random=rng(82165);
  const east=v.x+v.w*.5,south=v.z+v.d*.5;
  for(const right of [true,false]){
    const span=(right?v.d:v.w)*.5-10.04-.74,panes=right?3:5;
    const yaw=right?Math.PI/2:0;
    const cx=right?east:east-.42-span*.5,cz=right?south-.42-span*.5:south;
    function put(g,kind,col,u,y,d,w,h,l,roll=0){
      add(g,kind,col,cx+(right?d:u),y,cz+(right?-u:d),w,h,l,yaw,0,roll)
    }
    const trim=(u,y,d,w,h,l,col=bronze)=>put(bar,'metal',col,u,y,d,w,h,l);
    const lit=(u,y,d,w,h,l,col)=>put(bar,'lamp',col,u,y,d,w,h,l);
    trim(0,1.996,.06,span+.16,3.54,.093,graphite);
    trim(0,.267,.208,span+.21,.36,.406,graphite);
    trim(0,.486,.212,span+.168,.078,.389,brass);
    trim(0,3.664,.225,span+.227,.212,.36,graphite);
    lit(0,3.555,.366,span+.17,.026,.021,'ffcc93');
    lit(0,.557,.303,span,.016,.019,'e67c55');
    const width=span/panes;
    for(let j=0;j<panes;j++){
      const x=(j-(panes-1)*.5)*width;
      const cabinet=right?j!==2:j!==0&&j!==4;
      put(bar,'fitout',cabinet?'392033':'5c252b',x,2,.12,width-.006,3.058,.018);
      for(let k=-4;k<=4;k++){
        trim(x+width*k/10,2,.143,.015,3.045,.019,'6a3f29');
        if(!cabinet&&k%3===0)lit(x+width*k/10,2.14,.16,.014,2.77,.017,'d28e49')
      }
      const middle=cabinet?3.044:2.72-.21*(j%2);
      trim(x,3.24,.241,.019,.68,.019);
      put(chrome,'metal',brass,x,middle+.181,.239,.084,.136,.084);
      put(bulb,'lamp',j%2?'ffda87':'ffb771',x,middle,.241,.127,.16,.127);
      if(cabinet){
        for(const [row,y] of [.84,1.285,1.73,2.175].entries()){
          trim(x,y-.029,.246,width-.04,.053,.199,graphite);
          trim(x,y-.006,.344,width-.064,.012,.009,brass);
          lit(x,y+.007,.177,width-.073,.013,.024,row===2?'f87b98':'ffc68c');
          const shift=random()*.037;
          for(let k=-4;k<=4;k++){
            const skip=random();
            if(skip<.14&&Math.abs(k)!==4)continue;
            const bx=x+width*.092*k+shift,depth=.239+random()*.044;
            const shape=Math.floor(random()*3),w=.086+.036*random();
            const h=.238+.12*random(),r=w*[.42,.47,.39][shape];
            const dye=palette[Math.floor(random()*palette.length)];
            const paper=labels[Math.floor(random()*labels.length)];
            put(bottles[shape],'fitout',dye,bx,y,depth,w,h,w);
            put(sleeve,'fitout',paper,bx,y+h*.196,depth,r+.0009,h*.289,r+.0009);
            put(chrome,'metal',k%3?brass:graphite,bx,y+h*.967,depth,w*.2,h*.11,w*.2);
            if(!mobile){
              put(sleeve,'metal',bronze,bx,y+h*.41,depth,r+.0015,h*.046,r+.0015);
              trim(bx,y+h*.314,depth+r+.001,.032,.011,.003,graphite)
            }
          }
        }
        for(const side of [-1,1])trim(x+side*.427*width,1.78,.187,.017,2.41,.069);
        trim(x,2.779,.22,width-.15,.039,.135,brass);
        lit(x,2.742,.205,width-.23,.019,.032,'fd7999');
      }else for(let k=-3;k<=3;k++){
        const angle=k*.144,len=1.47-.049*Math.abs(k);
        const h=Math.cos(angle)*len,d=Math.sin(angle)*len;
        put(bar,'fitout',k%2?'f5c06e':'b68251',x-d*.5,.63+h*.5,.212,.032,len,.042,angle);
        put(bulb,'fitout',amber,x-d,.63+h,.216,.044,.044,.042)
      }
      put(glass,'officeGlass','9d8d81',x,2.03,.371,width-.021,3.02,1)
    }
    for(let j=0;j<=panes;j++){
      const x=(j-panes*.5)*width;
      trim(x,2,.234,.066,3.16,.303,graphite);
      trim(x,2,.391,.024,3.16,.016,brass)
    }
    for(const y of [1.1,3.19,3.285])
      trim(0,y,.39,span,.029,.022)
  }
}

// Lighting and joinery for the innermost wall of the business floors.
// Eight panels share an atlas. Furniture, structure and the outer curtain
// wall sit at separate depths in front of it, in world metres.
export function joinery(mobile){
  const canvas=document.createElement('canvas'),side=mobile?1024:2048;
  canvas.width=canvas.height=side;
  const c=canvas.getContext('2d'),r=rng(21019);
  c.scale(side/2048,side/2048);
  function rect(col,x,y,w,h){c.fillStyle=col;c.fillRect(x,y,w,h)}
  function glow(x,y,rx,ry,colour){
    c.save();c.translate(x,y);c.scale(rx,ry);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,colour);g.addColorStop(1,'rgba(255,190,89,0)');
    rect(g,-1,-1,2,2);c.restore()
  }
  // Five commissioned prints in contrasting palettes and three book bays.
  // Paint the prints in the same atlas as the timber and shaded reveals.
  function print(i){
    const colours=[
      ['#203143','#c26437','#e2b375','#5a787c','#153141'],
      ['#363148','#ba8575','#ecd2a6','#65757e','#263645'],
      [],['#263641','#af865c','#d9bc7e','#347078','#183d47'],
      ['#203c4a','#407687','#acc4b2','#516266','#253640'],
      [],['#713026','#eb9552','#eedca7','#ae5842','#402031']
    ][i];
    const sky=c.createLinearGradient(0,0,0,163);
    sky.addColorStop(0,colours[0]);sky.addColorStop(.46,colours[1]);sky.addColorStop(1,colours[2]);
    rect(sky,0,0,423,163);
    if(i===1||i===6){
      // Arched colonnade and long diagonal patches of afternoon sunlight.
      const w=i===1?65:97;
      for(let j=-1;j<8;j++){
        const x=w*j-i*7,y=32+9*Math.cos(j);
        c.fillStyle=colours[3];c.beginPath();c.arc(x,y+.38*w,.38*w,Math.PI,2*Math.PI);
        c.lineTo(x+.38*w,163);c.lineTo(x-.38*w,163);c.fill();
        rect(colours[4],x+.22*w,y+.39*w,.15*w,163);
        rect(colours[2],x+.39*w,y+.37*w,.038*w,163);
        if(i===6)rect('#652233',x-.19*w,97,14,64)
      }
      c.fillStyle='#271d3260';c.beginPath();c.moveTo(0,0);c.lineTo(410,163);c.lineTo(0,163);c.fill()
    }else{
      const x=119+i*46,level=89-3*i;
      c.fillStyle='#ffe5b1';c.beginPath();c.arc(x,level-20,19+i*3,0,Math.PI*2);c.fill();
      rect(colours[3],0,level,423,163-level);
      for(let j=0;j<230;j++){
        const y=r()*75;
        rect(j%2?'#ffdab559':'#1f2a363b',r()*423,level+y,2+r()*26,.4+r()*1.7);
        rect('#ffe6a493',x+(r()-.52)*(.8*y+16),level+y,.6+11*r(),.6)
      }
      for(let j=0;j<44;j++){
        const x=j*10,h=(.2+r()*.8)*(i===3?47:21);
        rect(colours[4],x,level-h,7+r()*7,h+2);
        if(i===3)rect('#ffdeb4',x+2,level-h+2,1.6,h*.26)
      }
      for(const side of [0,1]){
        c.save();if(side){c.translate(423,0);c.scale(-1,1)}
        for(let j=0;j<3;j++){
          const x=13+j*26,y=15+r()*62;
          c.strokeStyle=colours[4];c.lineWidth=3;c.beginPath();c.moveTo(x-8,168);c.quadraticCurveTo(x-4,113,x+3,y);c.stroke();
          for(let k=0;k<13;k++){
            c.lineWidth=2;c.beginPath();c.moveTo(x+3,y);c.quadraticCurveTo(x+22*Math.cos(k*2.4),y-6-r()*16,x+44*Math.cos(k*2.4),y+r()*24);c.stroke()
          }
        }
        c.restore()
      }
    }
  }
  for(let i=0;i<8;i++){
    c.save();c.translate(i%2*1024,Math.floor(i/2)*512);
    c.beginPath();c.rect(0,0,1024,512);c.clip();
    const light=c.createLinearGradient(0,0,0,512);
    for(const [p,v] of [[0,'#433023'],[.18,'#c4a57d'],[.52,'#b29170'],[.91,'#594336'],[1,'#352621']])light.addColorStop(p,v);
    rect(light,0,0,1024,512);
    for(let j=0;j<12;j++){
      const u=85*j;
      rect('#33242149',u,0,1.6,512);rect('#f9dfc847',u+2,0,1,512)
    }
    rect('#362822',0,460,1024,30);
    const dx=i%2?710:65;
    rect('#4e382d',dx,86,212,415);rect('#251e1c',dx+4,90,204,397);
    rect('#675043',dx+11,94,189,385);
    for(let j=0;j<120;j++)rect('rgba(28,10,4,'+r()*.12+')',dx+11+r()*187,94,2,385);
    rect('#241a18',dx+53,122,85,179);rect('#b0b4b3',dx+55,124,81,175);
    rect('#d6c391',dx+147,303,37,5);rect('#b48d62',dx+175,291,7,36);
    const start=i%2?48:347;
    if(i===2||i===5||i===7){
      rect('#241d1a',start,57,598,383);
      for(let row=0;row<4;row++)for(let j=0;j<3;j++){
        const x=start+8+j*196,y=68+90*row;
        rect('#604b38',x,y,189,83);rect('#fce1ac',x,y,189,3);
        glow(x+94,y+8,120,72,'#ffd889d6');
        let w=0;
        while(w<157){
          const book=6+r()*13,h=35+r()*36;
          rect(['#78533d','#a1846c','#2e3431','#898779','#c09857','#412926'][Math.floor(r()*6)],x+w+4,y+81-h,book,h);
          rect('#ddc49e88',x+w+5,y+69,book-2,2);w+=book+1
        }
      }
    }else{
      rect('#120e0c59',start+64,116,465,207);rect('#382521',start+60,110,465,207);
      rect('#d0aa70',start+66,116,453,195);rect('#eee1bc',start+70,120,445,187);
      c.save();c.beginPath();c.rect(start+81,132,423,163);c.clip();
      c.translate(start+81,132);print(i);
      c.restore();
      rect('#46332b',start+17,358,547,108);rect('#ddd1b3',start+11,351,558,8);
      for(let j=0;j<6;j++)rect('#725341',start+21+90*j,365,86,85)
    }
    for(const x of (i%3===0?[180,792]:i%3===1?[326,876]:[94,576,925])){
      glow(x,28,186,394,'#ffe6aba6');glow(x,20,88,158,'#fff5c986')
    }
    const shade=c.createLinearGradient(0,0,1024,0);
    for(const [x,a] of [[0,.56],[.064,.16],[.2,0],[.74,0],[.965,.29],[1,.65]])shade.addColorStop(x,'rgba(19,11,21,'+a+')');
    rect(shade,0,0,1024,512);
    const skirt=c.createLinearGradient(0,307,0,504);
    skirt.addColorStop(0,'#1a152000');skirt.addColorStop(1,'#130c1ec5');rect(skirt,0,307,1024,205);
    rect('#382c22',0,0,1024,16);rect('#ffdda1',0,17,1024,4);
    for(let j=0;j<8200;j++)rect('#2f1a1212',r()*1024,r()*512,2,2);
    c.restore()
  }
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=mobile?2:8;return t
}

// This corner follows the radius of the existing marquee. Each floor has a
// glazed outer wall, an inset rear wall, tables and pendants at real depth.
// The whole assembly starts above the canopy and leaves street access alone.
export function cornerLounge(v,{add,box},mobile,guests){
  const inset=2.83,cx=v.x+v.w/2-inset,cz=v.z+v.d/2-inset;
  const arc=Math.PI/2,radius=6.04,base=5.79,levels=5,step=3.4;
  const glass=new T.PlaneGeometry(),boards=Array.from({length:8},(_,i)=>panel(i));
  const slab=new T.CylinderGeometry(1,1,1,mobile?18:32,1,false,0,arc);
  const drum=new T.CylinderGeometry(1,1,1,mobile?7:15);
  const globe=new T.SphereGeometry(1,mobile?7:13,mobile?5:9);
  const bronze='c38e57',ink='19222d',cream='edcfaf',aqua='27eee9',pink='ff3088';
  const polar=(angle,r)=>[cx+Math.sin(angle)*r,cz+Math.cos(angle)*r];
  function part(g,key,color,a,r,y,w,h,d,twist=0){
    const [x,z]=polar(a,r);
    add(g,key,color,x,y,z,w,h,d,a+twist)
  }
  function rib(key,color,a,r,y,w,h,d){
    const [x,z]=polar(a,r);
    box(key,color,x,y,z,w,h,d,a)
  }
  function lip(key,color,y,r,h){add(slab,key,color,cx,y,cz,r,h,r)}
  // The radius is continuous across the three rail profiles. Give the
  // luminous glass a dark reveal, an enamel reflector and a rounded front.
  // Keep the sleeve inside the existing outline of the hotel marquee.
  const curved=new T.CylinderGeometry(1,1,1,mobile?20:38,1,true,0,arc);
  const tube=new T.TorusGeometry(1,.0074,mobile?5:8,mobile?20:38,arc);
  const arcBand=(key,col,y,r,h)=>add(curved,key,col,cx,y,cz,r,h,r);
  function cove(y,col,paired){
    const wide=paired?.53:.32;
    const cyan=col===aqua;
    arcBand('metal',ink,y,6.292,wide);
    arcBand('lamp',cyan?'075264':'780d40',y,6.31,wide*.74);
    for(const s of [-1,1]){
      arcBand('metal',bronze,y+s*(wide/2-.009),6.334,.028);
      if(s===1&&!paired)continue;
      add(tube,'lamp',col,cx,y+(paired?s*.097:0),cz,6.383,6.383,6.383,0,Math.PI/2);
    }
    // Return into the fluted end piers. Conduits sit on the outside of
    // the joinery, so the termination is visible even along the street.
    for(const a of [0,arc]){
      rib('metal',ink,a,6.315,y,.17,wide+.048,.23);
      rib('metal',bronze,a,6.438,y,.082,wide+.011,.036)
    }
    for(let j=0;j<10;j++){
      const angle=(j+.5)*arc/10;
      rib('metal',ink,angle,6.339,y,.039,wide*.82,.063)
    }
  }
  // A fluted underside, recessed downlights and a polished ring at the
  // outer edge of the cantilever. All pieces share existing venue batches.
  const bezel=new T.TorusGeometry(.137,.012,5,mobile?10:16);
  for(let j=0;j<24;j++){
    const a=(j+.5)*arc/24;
    rib('metal','55333b',a,4.945,4.708,.017,.01,2.78);
    if(j%4===2){
      const [x,z]=polar(a,5.51);
      add(bezel,'metal',bronze,x,4.713,z,1,1,1,0,Math.PI/2);
      add(drum,'lamp','ffc79c',x,4.709,z,.123,.014,.123)
    }
  }
  arcBand('metal','cd7961',4.738,6.52,.07);
  const height=levels*step;
  for(let i=0;i<=10;i++){
    const a=i*arc/10;
    rib('metal',ink,a,radius,base+height/2,.078,height,.116);
    rib('metal',bronze,a,radius+.068,base+height/2,.031,height,.028)
  }
  // End walls return to the existing hotel structure, with three fluted
  // pilasters and recessed light lines stepping above the roof cove.
  for(const a of [0,arc]){
    const side=a===0?-1:1;
    rib('fitout','764f42',a,4.37,base+height/2,.17,height,3.55);
    for(let j=0;j<3;j++){
      const r=6.49-j*.17,h=height+1.41-j*.76;
      const [x,z]=polar(a,r);
      const fin=(key,color,offset,w,d)=>box(key,color,x+(a===0?side*j*.37:offset),
        base+h/2,z+(a===0?offset:-side*j*.37),w,h,d,a);
      fin('fitout','c59388',-.41,.34,1.01);
      fin('metal',bronze,.11,.284,.078);
      fin('lamp',j===1?'ff86ad':pink,.166,.078,.042)
    }
  }
  const parties=[
    [[.28,1,.91],[.52,4,-1.09],[1.06,2,1.16],[1.29,3,-1.38]],
    [[.67,5,1.1],[.92,0,-1.5]],
    [[.18,0,1.05],[.421,2,-1.18],[1.33,1,-.76]],
    [],[[.59,3,.95],[.835,4,-1.25]]
  ];
  for(let k=0;k<levels;k++){
    const floor=base+k*step;
    lip('metal',ink,floor+.049,6.193,.263);
    lip('fitout','614432',floor+.18,6.22,.086);
    // An oak floor with contact shading at the skirting boards, tables
    // and occupants. Match the standing level even at the front sill.
    const bar=k%2?[.3,1.28]:[.79];
    const occupied=guests&&(!mobile||k<2)?parties[k]:[];
    const contacts=bar.map(a=>[...polar(a,5.01),.38,.79]);
    for(const [a] of occupied)contacts.push([...polar(a,5.264),.32,.76]);
    const deck=new T.RingGeometry(4.14,6.23,mobile?44:80,mobile?12:22,0,arc);
    const colours=[],pos=deck.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getY(i),a=Math.atan2(x,z),r=Math.hypot(x,z);
      let l=.52+.38*Math.pow(Math.cos(6*a-1.58),4);
      l*=1-.78*Math.exp(-Math.abs(r-4.36)*6)-.26*Math.exp(-Math.abs(r-6.01)*11);
      for(const [u,v,w,amount] of contacts)l*=1-amount*Math.exp(-((x+cx-u)**2+(z+cz-v)**2)/(w*w));
      colours.push(l,l,l)
    }
    deck.setAttribute('color',new T.Float32BufferAttribute(colours,3));
    deck.deleteAttribute('uv');
    deck.scale(1,-1,1);deck.rotateX(-Math.PI/2);
    // Reverse after reflecting the local y axis to face up.
    for(let i=0;i<deck.index.count;i+=3){
      const a=deck.index.array;a.set([a[i+1],a[i]],i)
    }
    add(deck,'fitout',k===3?'462629':'b07751',cx,floor+.227,cz,1,1,1);
    cove(floor+.049,k===0||k===3?pink:aqua,k===1||k===4);
    lip('fitout',k===3?'73534a':'dfb388',floor+3.246,6.15,.119);
    lip('metal',bronze,floor+3.18,6.2,.044);
    for(let j=0;j<10;j++){
      const a=(j+.5)*arc/10;
      part(glass,'officeGlass','7fa0ad',a,radius-.022,floor+1.696,.957,2.932,1);
      rib('metal',bronze,a,radius-.154,floor+1.04,.946,.045,.049);
      rib('metal',ink,a,radius-.173,floor+.972,.946,.025,.05);
      if(j%2===0){
        const r=4.32,angle=a+arc/20;
        part(boards[(k*3+j/2)%8],'joinery',k===3?'513b35':['ebb98b','ffdab8','cf9679','ffca8e','cbaf9a'][(j/2+2*k)%5],angle,r,
          floor+1.703,2*r*Math.tan(arc/10)+.013,2.952,1);
        rib('fitout','523526',angle+arc/10,r+.068,floor+1.703,.082,2.94,.092)
      }
    }
    if(k!==3)for(const at of [.26,.79,1.31]){
      const y=floor+2.48+.119*Math.sin(at*19+k);
      part(drum,'metal',bronze,at,5.12,(y+floor+3.2)/2,.011,floor+3.2-y,.011);
      part(globe,'lamp',k%2?'ffc183':'ffe4af',at,5.12,y,.153,.151,.153);
      part(drum,'metal',bronze,at,5.12,y+.128,.097,.08,.097);
    }
    // Short pleated drapes open onto the lamps and guests. Vary the gaps
    // by suite, keeping the middle of each window bay clear.
    for(const a of [.148,1.423]){
      const folds=3+((k+(a>1?1:0))%3);
      for(let f=0;f<folds;f++){
        const angle=a+(f-1)*(a>1?-1:1)*.021;
        rib('fitout',f%2?'4c242c':k===3?'361e2a':'ae6a54',angle,5.782+.046*(f%2),
          floor+1.685,.138,2.846,.086)
      }
    }
    for(const a of bar){
      part(drum,'metal',ink,a,5.01,floor+.272,.29,.074,.29);
      part(drum,'metal',bronze,a,5.01,floor+.767,.061,.97,.061);
      part(drum,'fitout','8c5938',a,5.01,floor+1.246,.364,.068,.364);
      part(drum,'fitout','d8a274',a,5.01,floor+1.41,.069,.282,.069);
      for(let j=0;j<4;j++)part(globe,'fitout',j%2?'a74d52':'e39372',a+.02*Math.sin(j*3.5),5.013+.082*Math.cos(j*2),
        floor+1.579+j*.03,.063,.069,.063)
    }
    for(const [a,id,twist] of occupied){
      const g=guests.getObjectByName('guest'+id).geometry;
      if(!g.attributes.normal)g.computeVertexNormals();
      const scale=[1,.951,1.047,.92,1.02,.964][id];
      part(g,'fitout','ffe6da',a,5.264,floor+.227,scale,scale,scale,twist)
    }
  }
  const cap=base+height;
  lip('fitout',cream,cap+.62,6.377,1.33);
  lip('metal','124450',cap+.66,6.395,.91);
  for(const y of [.351,.664,.973])lip('lamp',aqua,cap+y,6.436,.073);
  lip('metal',bronze,cap+1.31,6.461,.108)
}

function panel(index){
  const g=new T.PlaneGeometry(),uv=g.attributes.uv;
  for(let i=0;i<uv.count;i++){
    const u=(index%2+.004+.992*uv.getX(i))*.5;
    const v=(3-Math.floor(index/2)+.009+.982*uv.getY(i))*.25;
    uv.setXY(i,u,v);
  }
  return g
}

export function galleryFront(kit,mobile,guests){
  avenueGallery(kit,mobile,Array.from({length:8},(_,i)=>panel(i)),guests)
}

// Preserve every original seam, finger and atlas coordinate at the low
// windows. The upper storeys use a compact vertex-coloured silhouette.
export function officeVisitor(source,mobile,near=false){
  if(near){
    const g=new T.BufferGeometry();
    for(const key of ['position','uv','color'])g.setAttribute(key,source.attributes[key]);
    g.setIndex(source.index);
    if(source.attributes.normal)g.setAttribute('normal',source.attributes.normal);
    else g.computeVertexNormals();
    g.userData.officeVisitor=true;
    return g
  }
  const cell=mobile?.071:.048;
  const {position:p,color:c}=source.attributes;
  const index=source.index.array,keys=new Map(),dest=new Uint32Array(p.count);
  const positions=[],colours=[],weights=[],faces=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const grid=Math.round(x/cell)+128*Math.round(z/cell)+16384*Math.round(y/cell);
    let slot=keys.get(grid);
    if(slot===undefined){
      slot=weights.length;keys.set(grid,slot);
      weights.push(0);positions.push(0,0,0);colours.push(0,0,0)
    }
    dest[i]=slot;weights[slot]++;
    const j=slot*3;
    positions[j]+=x;positions[j+1]+=y;positions[j+2]+=z;
    colours[j]+=c.getX(i);colours[j+1]+=c.getY(i);colours[j+2]+=c.getZ(i)
  }
  let toe=Infinity;
  for(let i=0;i<positions.length;i++){
    positions[i]/=weights[Math.floor(i/3)];
    colours[i]/=weights[Math.floor(i/3)];
    if(i%3===1)toe=Math.min(toe,positions[i])
  }
  for(let i=1;i<positions.length;i+=3)positions[i]-=toe;
  for(let i=0;i<index.length;i+=3){
    const a=dest[index[i]],b=dest[index[i+1]],c=dest[index[i+2]];
    if(a!==b&&b!==c&&a!==c)faces.push(a,b,c)
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  g.setIndex(faces);g.computeVertexNormals();g.userData.officeVisitor=true;
  return g
}

// A narrow stalk broadens into a folded blade and curls over the tip.
// Independent undersides retain the silhouette between a lamp and glass.
export function suiteLeaf(mobile,bend){
  const rows=mobile?5:8,points=[],faces=[];
  for(let side=0;side<2;side++){
    const first=points.length/3;
    for(let i=0;i<=rows;i++){
      const t=i/rows,w=.009+.991*Math.sin(Math.PI*Math.pow(t,1.42))**.86;
      const y=t-bend*t*t*t,z=.22*t*t;
      for(let j=-1;j<=1;j++)points.push(j*w,y-(j===0?0:.059*w),z+.075*j*w*t);
      if(i===0)continue;
      for(let j=0;j<2;j++){
        const k=first+3*(i-1)+j;
        if(side)faces.push(k,k+1,k+3,k+1,k+4,k+3);
        else faces.push(k,k+3,k+1,k+1,k+3,k+4)
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setIndex(faces);g.computeVertexNormals();g.userData.suiteLeaf=true;
  return g
}

// Both wings of the conference centre project over the existing entrance
// canopy. They are above the playable ground-floor lobby and below the roof.
export function businessFloors(v,kit,mobile,guests){
  const figures=[];
  const {add,box}=kit,r=rng(5611);
  const cards=Array.from({length:8},(_,i)=>panel(i));
  const plane=new T.PlaneGeometry(),leaves=[.13,.26,.44].map(b=>suiteLeaf(mobile,b));
  const bar=new T.BoxGeometry(),back=new T.CylinderGeometry(.47,.44,1,8,1,true,Math.PI-.675,1.35);
  const shell=new T.CylinderGeometry(.43,.42,1,8,1,true,Math.PI-.675,1.35);
  // A separate inward-facing upholstered surface for the seat back.
  const index=shell.index.array,normals=shell.attributes.normal.array;
  for(let i=0;i<index.length;i+=3)[index[i+1],index[i+2]]=[index[i+2],index[i+1]];
  for(let i=0;i<normals.length;i++)normals[i]*=-1;
  const drum=new T.CylinderGeometry(.87,1,1,mobile?7:11);
  const bronze='a78156',black='202931',glass='84a5b1',trim='42525d';
  for(const east of [true,false]){
    const reach=(east?v.w:v.d)/2,angle=east?Math.PI/2:0;
    const x=v.x+(east?reach:0),z=v.z+(east?0:reach);
    const width=(east?v.d:v.w)*.572;
    const put=(g,k,col,u,y,out,w,h,d,ry=0,rx=0)=>
      add(g,k,col,x+(east?out:u),y,z+(east?-u:out),w,h,d,angle+ry,rx);
    const part=(key,col,u,y,out,w,h,d)=>
      box(key,col,x+(east?out:u),y,z+(east?-u:out),w,h,d,angle);
    const metal=(...args)=>part('metal',...args);
    const suite=(...args)=>part('fitout',...args);
    const {step:height,base}=tideline,floors=east?tideline.east:tideline.south,top=base+height*floors;
    const bays=east?3:4,span=width/bays,front=3.03;
    const grid=bays*3;
    for(let i=0;i<=grid;i++){
      const u=(i/grid-.5)*width;
      metal(i%3?trim:black,u,(base+top)/2,front,i%3?.052:.108,top-base,.156);
      if(i%3===0)metal(bronze,u,(base+top)/2,front+.083,.039,top-base,.026)
    }
    for(const side of [-1,1]){
      const u=side*(width/2+.14);
      metal(black,u,(base+top)/2,1.49,.294,top-base+.3,3.13);
      for(let j=0;j<7;j++){
        const out=.47+j*.39;
        metal(j===5?bronze:trim,u+side*.165,(base+top)/2,out,.115,top-base,.122)
      }
      for(let j=0;j<=floors;j++)
        metal(bronze,u+side*.137,base+j*height,1.59,.123,.078,2.97);
      metal(bronze,u,(base+top)/2,front+.12,.27,top-base+.64,.23);
      part('lamp','daa365',u-side*.093,(base+top)/2,front+.247,.023,top-base+.27,.02)
    }
    for(let floor=0;floor<floors;floor++){
      const y=base+floor*height;
      // Lit ceiling, recessed cove, outer frame and the floor edge.
      metal(black,0,y+.031,1.63,width,.212,3.018);
      // Shallow ceramic cover in front of each slab. A narrow bronze lip
      // catches daylight above the recessed joint.
      suite('45434a',0,y+.064,front+.035,width,.203,.186);
      metal('a68d72',0,y+.157,front+.144,width,.031,.034);
      // Overlapping pressure plates hold the glass at each floor.
      // Keep the brushed cap proud of the charcoal gasket so its edge
      // catches a second line of sky when approached from below.
      metal('2a313b',0,y+.021,front+.137,width,.094,.028);
      if(!mobile){
        metal('83919c',0,y-.023,front+.158,width,.016,.023);
        for(let i=1;i<grid;i++){
          const at=(i/grid-.5)*width;
          metal('333f4a',at,y+1.47,front+.081,.098,2.666,.026);
          metal('87949b',at+.024,y+1.47,front+.099,.019,2.663,.016);
          metal('697780',at,y+.083,front+.158,.169,.169,.035);
          metal('3a4550',at,y+2.797,front+.092,.122,.105,.036);
        }
      }
      metal(black,0,y+2.8,front,width,.048,.158);
      suite('cca982',0,y+3.211,1.647,width,.098,2.7);
      suite('41332d',0,y+.152,1.672,width,.043,2.65);
      for(const out of [1.43,2.396,2.79]){
        suite('645748',0,y+3.156,out,width,.016,.032)
      }
      for(let j=0;j<bays;j++){
        const u=(j-(bays-1)/2)*span;
        const idx=(floor*3+j*5+(east?1:4))%8;
        const dark=(floor*7+j*3+(east?0:5))%11===3;
        const tint=dark?'536075':['ffedd7','d6c9b7','c9bdaf','fff5e6','f5c68f','f9ddaa','cab6a3','e2dece'][(floor*5+idx*3+j)%8];
        const rear=floor<4?.32:1.12;
        put(cards[idx],'joinery',tint,u,y+1.68,rear,span+.004,3.12,1);
        if(j&&idx%3){
          suite('846143',u-span*.5,y+1.68,1.58,.122,3.06,2.21);
          suite('392e24',u-span*.5,y+1.68,2.692,.14,3.06,.035)
        }
        for(let k=-1;k<=1;k++)suite('72604b',u+k*span/3,y+3.156,1.62,.023,.019,2.61);
        if(idx%2===0)for(let k=0;k<4;k++)suite('463832',u-.7,y+3.149,1.576+k*.046,.92,.019,.026);
        if(!dark){
          // Different tenants have suspended tubes, narrow spots or both.
          // Keep the sides of each bay in shadow between ceiling lights.
          const spots=(floor+j*2)%4;
          if(spots===1||spots===2){
            const n=spots===1?3:4;
            for(let k=0;k<n;k++){
              const lamp=u+((k+.5)/n-.5)*span*.89;
              put(drum,'fitout','403930',lamp,y+3.151,2.515,.137,.044,.137);
              put(drum,'lamp',idx%2?'ffca83':'ffe2ac',lamp,y+3.121,2.515,.096,.021,.096);
            }
          }else part('lamp',idx%3?'ffd491':'ffdfad',u,y+3.147,2.495,span*(spots?.59:.331),.028,.098);
          if(!mobile)for(const sign of [-1,1])
            part('lamp','ffd892',u+sign*1.57,y+3.149,1.956,.136,.033,.14)
        }
        // The glass is independent from the desks, lowered blinds and
        // structural frames, so sightlines change as the viewer walks by.
        put(plane,'officeGlass',dark?'5b748d':glass,u,y+1.73,front-.014,span-.03,3.08,1);
        if(idx===0||idx===4||dark){
          const drop=dark?2.06:idx===0?.85:.46;
          suite(dark?'656976':'b5a697',u,y+3.17-drop/2,2.851,span-.084,drop,.034);
          for(let k=1;k<drop/.094;k++)
            suite(dark?'484a51':'918474',u,y+3.17-k*.094,2.872,span-.085,.012,.013);
          metal(bronze,u,y+3.17-drop,2.852,span-.062,.033,.041)
        }
        if(dark)continue;
        const flip=floor%2?1:-1;
        // The shared meeting rooms have headroom below the suspended light.
        // Their occupants and the lounge use the same six atlas regions.
        const meeting=east?floor===1&&j===1||floor===3&&j===1||floor===6&&j===2:floor===2&&j===1;
        if(meeting){
          const q=east?floor:4;
          put(drum,'metal',bronze,u,y+.225,2.065,.32,.104,.32);
          put(drum,'metal',black,u,y+.742,2.065,.058,1.008,.058);
          put(drum,'fitout','63412c',u,y+1.236,2.065,.475,.09,.475);
          put(drum,'fitout','ccae89',u,y+1.284,2.065,.448,.013,.448);
          for(const side of [-1,1]){
            put(drum,'fitout','f1e6d0',u+side*.206,y+1.365,2.021,.05,.151,.05);
            if(guests&&(!mobile||east&&floor<=3)){
              const id=(q+(side<0?0:3))%6;
              const person=guests.getObjectByName('guest'+id).geometry;
              if(!person.attributes.normal)person.computeVertexNormals();
              const size=[.94,1.,.968,1.02,.912,.975][id];
              put(person,'fitout','ffe9d2',u+side*1.024,y+.1735,2.068+.058*side,size,size,size,-side*1.45+.13*Math.cos(q));
            }
            metal(bronze,u+side*.593,y+2.861,2.063,.015,.613,.015);
          }
          suite('42372e',u,y+2.57,2.063,1.685,.087,.181);
          part('lamp','ffdb91',u,y+2.514,2.063,1.616,.035,.122);
          const bush=u-span*.5+.49;
          put(drum,'fitout','624337',bush,y+.495,2.235,.253,.643,.253);
          suite('4a4935',bush,y+1.198,2.235,.042,.808,.048);
          for(let stem=0;stem<(mobile?9:16);stem++){
            const turn=stem*2.4+floor*.83,h=(stem%8)/7;
            put(leaves[stem%3],'fitout',['485f39','273b2a','78783e'][stem%3],
              bush,y+1.024+.57*h,2.235,.057+.024*h,.58+.18*h,.61,turn,1.39-1.086*h)
          }
          continue
        }
        // Winter gardens break up the grid of desks. The stepped planters
        // sit close to the outer wall so the branches read against the light.
        if((east&&[[2,2],[4,0],[5,1],[7,2],[9,0]].some(([f,b])=>floor===f&&j===b))||
           (!east&&((floor===3&&j===2)||(floor===6&&j===1)))){
          const center=u+.36*flip;
          suite('2e3935',center,y+.478,2.296,3.312,.606,.723);
          suite('af845b',center,y+.759,2.296,3.349,.063,.766);
          suite('27251d',center,y+.798,2.296,3.219,.031,.654);
          for(let k=0;k<4;k++){
            const px=center+flip*(k*.808-1.164);
            const h=[.86,1.4,.59,1.12][(k+floor)%4];
            put(drum,'fitout','53412d',px,y+.801+.44*h,2.296,.043,.9*h,.043);
            const n=mobile?8:15;
            for(let t=0;t<n;t++){
              const a=2.4*t+k*1.5+.69*floor,tip=t/(n-1),len=.52+.154*Math.sin(3.75*t+k)+.097*h;
              put(leaves[t%3],'fitout',['263b21','354832','758648','555429'][t%4],
                px,y+.805+h*(.34+.53*tip),2.296,.051+.024*(k%2),len,.66,a,1.57-1.422*tip)
            }
          }
          continue
        }
        // Divider shelves, binders and reading lights interrupt long rows
        // of identically furnished desks without extra material sections.
        if(idx===2||idx===6){
          const end=u+flip*(span*.5-.273);
          suite('4b3425',end,y+1.328,1.86,.372,2.31,1.29);
          for(let k=0;k<5;k++){
            const ty=y+.246+k*.453;
            suite('a77a4c',end,ty,2.61,.482,.041,.264);
            if(!mobile||k%2===0)for(let l=0;l<3;l++){
              const h=.274+.051*((k+l+idx)%3);
              suite(['2f4147','dfc699','924826','89927c'][(k+l+idx)%4],end+(l-1)*.103,ty+.02+h*.5,2.597,.093,h,.158)
            }
          }
        }
        // A few tenants use half of a bay for an informal meeting. The two
        // participants stand beside the desk in the free strip of floor.
        const studio=east?(floor===1&&j===0||floor===3&&j===2||floor===4&&j===2||
          floor===6&&j===0||floor===7&&j===1):(floor===1&&j===2||floor===5&&j===0);
        if(studio&&guests){
          const side=(floor+j)%2===0?1:-1;
          const count=mobile&&!east?1:2;
          for(let i=0;i<count;i++){
            const near=floor===1;
            // The speaker gestures while the other guest listens, arms down.
            const id=near&&east&&i?5:(floor+j*3+2*i+(east?0:1))%6;
            const slot=id+(near?6:0);
            if(!figures[slot])figures[slot]=officeVisitor(guests.getObjectByName('guest'+id).geometry,mobile,near);
            const scale=[1,.94,.986,.902,1.035,.961][id];
            const spot=i?1.41+.17*Math.cos(floor):.211+.117*Math.sin(j+.71*floor);
            const facing=(i?-1:1)*1.31+.41*Math.sin(floor*3+j+i);
            put(figures[slot],'fitout',i?'e0d1b7':'d7dfde',u+spot,y+.1735,2.109+side*(i?.218:-.188),
              scale,scale,scale,facing)
          }
        }
        // Desks, screens and swivel chairs.
        const centre=studio?u-1.344:u-flip*(.127+.065*((floor+j)%4));
        suite(['72462a','4a3320','835f3c','574531'][idx%4],centre,y+.906,2.21,studio?1.655:span*.666,.084,.778);
        for(const sign of [-1,1]){
          suite('372922',centre+sign*(studio?.67:span*.273),y+.539,2.21,.098,.711,.64);
          const desk=centre+(studio?0:sign*.797),chair=desk+(r()-.5)*.26,swivel=(r()-.5)*1.15;
          const depth=1.648+r()*.096;
          if(studio&&sign===1)continue;
          suite('34393c',chair,y+.421,depth,.077,.431,.077);
          for(let leg=0;leg<3;leg++)
            put(bar,'fitout','383738',chair,y+.21,depth,.627,.073,.059,swivel+leg*Math.PI/3);
          put(drum,'fitout','253239',chair,y+.672,depth,.319,.119,.267,swivel);
          put(back,'fitout','282629',chair,y+.948,depth,.966,.612,.625,swivel);
          put(shell,'fitout',idx%3?'725044':'2e4a4b',chair,y+.948,depth,.965,.57,.62,swivel);
          if(!mobile){
            suite('392a24',desk,y+.962,2.078,.425,.025,.153);
            if((idx+sign)%3===0)suite('dcd1af',desk+.36,y+.961,2.236,.224,.024,.297)
          }
          if(idx%3){
            suite(black,desk,y+1.306,2.253,.671,.382,.071);
            suite('383434',desk,y+1.087,2.253,.059,.239,.069);
            if(!mobile)suite('8da6ac',desk,y+1.306,2.297,.111,.055,.021)
          }else{
            part('lamp','f6b267',desk,y+1.14,2.155,.251,.169,.255);
            metal(bronze,desk,y+1.027,2.155,.053,.208,.053)
          }
        }
        if(studio)continue;
        if(idx%3===0){
          metal(black,u,y+2.92,2.16,.023,.518,.023);
          suite('463527',u,y+2.66,2.16,2.39,.082,.177);
          part('lamp','ffd6a0',u,y+2.611,2.16,2.335,.02,.11)
        }
        const pot=u+(idx===2||idx===6?-flip:flip)*(span/2-.537);
        if(idx===1||idx===5){
          suite('674733',pot,y+.577,2.21,.7,.81,.62);
          for(let k=0;k<3;k++){
            suite('493225',pot,y+.331+k*.248,2.539,.641,.223,.035);
            suite('be9e73',pot,y+.361+k*.248,2.571,.157,.028,.037)
          }
          suite('c2b7ac',pot,y+.997,2.215,.739,.037,.683);
          continue
        }
        const h=.68+r()*.49;
        put(drum,'fitout',idx%3?'87694e':'334948',pot,y+.48,2.291,.268,.61,.268);
        suite('483529',pot,y+.764+h*.289,2.291,.039,h*.63,.031);
        for(let k=0;k<(mobile?6:11);k++){
          const a=k*2.4+floor*.91,len=.29+(.21+r()*.21)*h,tip=(k%6)/5;
          put(leaves[k%3],'fitout',['263b24','50633e','67773c','465031'][k%4],pot,
            y+.77+h*(.22+.27*tip+.08*r()),2.291,.047+.023*tip,len,.55,a,1.35-1.161*tip)
        }
      }
    }
    metal(black,0,top,1.67,width+.65,.29,3.18);
    metal(bronze,0,top+.201,1.75,width+.74,.153,3.26);
    part('lamp','fcca83',0,top+.116,3.366,width+.54,.04,.038)
  }
}
