import * as T from './lib/three.js';
import {rng,clamp} from './city.mjs';
import {workshop} from './venue-surfaces.mjs';
import {dining} from './dining.mjs';
import {businessFloors,cornerLounge,lobbyWindows,lobbyLantern,galleryFront} from './tideline.mjs';

const brass='dba35f',iron='263139',milk='fff1d5',ink='16212b';
export function buildVenue(scene,v,maps,mobile,exhibits={}){
  const {id,x:X,z:Z,w:W,d:D}=v,hotel=id==='hotel',rio=id==='rio';
  const kit=workshop(scene,v,maps,mobile),{box:B,poster,add,finish}=kit,rand=rng(159);
  const furnished=rio?dining(v,kit,mobile):null;
  if(hotel){
    businessFloors(v,kit,mobile,maps.guests);
    lobbyLantern(v,kit,mobile);
    cornerLounge(v,kit,mobile,maps.guests);
    galleryFront(kit,mobile,maps.guests);
    lobbyWindows(v,kit,mobile)
  }
  const finishMetal=hotel?brass:rio?'ba778f':'a5adae',wall=hotel?'marble':'plaster';
  const base=rio?'9c7e94':hotel?'fffbeb':'ffffff',trim=rio?'49293e':hotel?'395555':'c4d1ce';
  const light=hotel?'ffce85':rio?'ff4676':'ddfeff',accent=rio?'7071ff':hotel?'ffe7b2':'63edeb';
  const cyl=new T.CylinderGeometry(1,1,1,mobile?10:18),disk=new T.TorusGeometry(1,.022,5,48);
  const round=(k,c,x,y,z,r,h,a=0)=>add(cyl,k,c,x,y,z,r,h,r,0,a);
  const ring=(c,x,y,z,r,a=Math.PI/2,rot=0)=>add(disk,'lamp',c,x,y,z,r,r,r,rot,a);
  const puff=new T.SphereGeometry(1,10,7);
  function flora(x,y,z,size){
    const leaf=new T.SphereGeometry(1,6,5);
    for(let i=0;i<(mobile?12:20);i++){
      const a=i*2.4,len=(.3+rand()*.41)*size,tilt=.18+rand()*1.02,o=len*Math.sin(tilt);
      add(leaf,'flat',['689355','36674e','a0ba61','559574'][i%4],x+Math.sin(a)*o,y+len*Math.cos(tilt)-.04,z+Math.cos(a)*o,.09*size,len,.032*size,a,tilt)
    }
  }
  // Floor patterns, a suspended ceiling and a set of fixtures in every room.
  B(rio?'timber':hotel?'marble':'terrazzo',rio?'ab8c6a':hotel?'e0e1dc':'e7edfa',X,.063,Z,W,.022,D);
  B('plaster',rio?'dfcb9d':'f9f5e7',X,4.361,Z,W,.074,D);
  for(let i=-3;i<=3;i++){
    B('metal',trim,X+i*4.9,4.303,Z,.04,.043,D);
    B('metal',trim,X,4.302,Z+i*4.6,W,.04,.043);
  }
  for(const s of [-1,1]){
    for(const a of [3.94,4.11,13.24]){
      B('metal',finishMetal,X+s*a,.076,Z,.041,.003,D-.8);
      B('metal',finishMetal,X,.076,Z+s*a,W-.8,.003,.041)
    }
    if(rio)for(let i=0;i<9;i++)B('lamp',i%3?accent:light,X,4.2,Z+s*(3.2+i*.17),14,.03,.034);
    else for(let i=0;i<17;i++)B('timber',hotel?'edb181':'c5c6c2',X+s*(4.3+i*.171),4.227,Z,.097,.17,D-.96)
  }
  for(const u of [-10,0,10])for(const a of [-10,0,10]){
    const x=X+u,z=Z+a;
    if(!u&&!a){
      if(hotel){
        for(let i=0;i<39;i++){
          const ang=i*2.4,r=.46+i*.065,h=.28+rand()*.91,px=x+r*Math.cos(ang),pz=z+r*Math.sin(ang);
          round('metal',brass,px,4.3-h/2,pz,.013,h);
          round('lamp',i%3?light:milk,px,4.2-h,pz,.063,.31);
          round('metal',brass,px,4.37-h,pz,.076,.094)
        }
      }else if(rio)for(let i=0;i<5;i++)ring(i%2?accent:light,x,3.57+i*.14,z,1+i*.57);
      else{
        B('metal',iron,x,4.11,z,7.35,.22,5.48);
        for(let i=-2;i<=2;i++)B('lamp',milk,x+i*1.43,3.98,z,1.31,.06,5.21)
      }
    }else if(rio&&u){
      B('metal','73573b',x,4.24,z,.116,.12,3.28);
      B('lamp',milk,x,4.168,z,.058,.021,3.07)
    }else if(hotel||rio){
      round('metal',iron,x,4.27,z,1.33,.09);
      const c=rio&&u*a<=0?accent:light;
      ring(c,x,4.163,z,1.25);ring(c,x,4.172,z,1.17);
      round('lamp',c,x,4.16,z,.28,.052)
    }else{
      B('metal',iron,x,4.13,z,6.04,.08,.07);
      for(let i=-2;i<=2;i++){
        round('metal',ink,x+i*1.3,3.98,z,.11,.29,i*.21);
        round('lamp',light,x+i*1.3,3.835,z-i*.03,.091,.035,i*.21)
      }
    }
  }
  function face({x,z,nx,nz}){
    const a=Math.atan2(nx,nz);
    return {
      strip:(k,c,u,y,out,w,h,d)=>B(k,c,x+nz*u+nx*out,y,z-nx*u+nz*out,w,h,d,a),
      sign:(i,y,out,w,h,back=false)=>poster(i,x+nx*out,y,z+nz*out,w,h,a+(back?Math.PI:0))
    }
  }
  for(const door of v.doors){
    if(door.diner)continue;
    const {strip,sign}=face(door);
    strip('metal',ink,0,3.29,.86,9.24,.175,2.04);
    strip('metal',finishMetal,0,3.37,1.89,9.32,.16,.09);
    strip('lamp',light,0,3.24,1.93,9.13,.05,.054);
    strip('lamp',milk,0,3.194,.92,6.1,.026,.13);
    if(door.nx*X+door.nz*Z<0){
      strip('metal',finishMetal,0,3.91,1.79,4.3,1.05,.19);
      sign(3,3.91,1.895,4.19,.948)
    }else{
      strip('metal',finishMetal,0,4.01,1.79,5.98,1.39,.19);
      sign(0,4.01,1.895,5.87,1.29)
    }
    strip('metal',ink,0,3.69,-.53,1.56,.47,.1);
    sign(2,3.69,-.595,1.46,.365,true);
    for(const s of [-1,1]){
      strip('metal',finishMetal,s*2.54,1.64,-.22,.123,3.28,.72);
      strip('lamp',light,s*2.62,1.7,.13,.055,2.96,.048);
      strip('metal',ink,s*3.57,1.72,.1,.22,1.58,.21);
      strip('lamp',light,s*3.57,1.72,.22,.116,1.32,.071);
      for(let i=0;i<7;i++)strip('timber',hotel?'e5b484':rio?'773d4f':'ceb998',s*(2.87+i*.196),1.69,.042,.088,3.13,.119);
      if(hotel&&door.nx===1){
        // Clad the jamb inside its existing footprint. No new obstruction
        // through the doorway or across the pavement.
        strip('metal','55443a',s*4.064,2.342,.145,.775,4.62,.207);
        for(let i=0;i<5;i++)strip('metal',i%2?'af7d48':'ddbc91',s*(3.746+i*.157),2.342,.266,.076,4.62,.067);
      }
      strip('metal',iron,s*2.69,3.14,.77,.039,.057,1.6)
    }
    strip('weave',trim,0,.082,-1.24,4.83,.015,2.18);
    for(let i=0;i<3;i++)strip('metal',finishMetal,0,.094,-.45-i*.09,4.61,.013,.029)
  }
  for(const bay of v.bays){
    const {strip}=face(bay);
    strip('metal',finishMetal,0,1.023,-.244,5.68,.09,.68);
    strip('metal',ink,0,3.31,-.244,5.68,.13,.6);
    strip('lamp',rio?milk:accent,0,3.232,-.37,5.41,.025,.034);
    for(const s of [-1,1])strip('metal',iron,s*2.741,2.13,-.226,.096,2.21,.55);
    for(let i=0;i<4;i++)strip('metal',trim,0,3.04+i*.076,.048,5.46,.043,.113)
  }
  let art=0;
  for(const part of v.parts){
    if(furnished?.(part))continue;
    const {type,x,z,w,d,h,b,face:s}=part,y=(h+b)/2,t=h-b;
    const body=(k,c)=>B(k,c,x,y,z,w,t,d);
    const band=(k,c,at,H,r=.04)=>B(k,c,x,at,z,w+r,H,d+r);
    switch(type){
      case 'divider':{
        body(hotel?'timber':rio?'panel':'plaster',rio?'deafbd':'ffeedf');
        band('metal',iron,.13,.19);
        band('metal',finishMetal,3.4,.114);
        band('lamp',accent,3.49,.037,.05);
        if(d>2.8){
          for(const sign of [-1,1]){
            const u=x+sign*(w/2+.06);
            B('metal',ink,u,1.96,z,.105,2.08,2.32);
            poster(4+(art++%4),u+sign*.073,1.96,z,2.19,1.92,sign*Math.PI/2);
          }
        }
        break
      }
      case 'transom':{
        body('plaster',base);band('metal',iron,2.94,.146,.18);
        for(const a of [-1,1]){
          B('metal',finishMetal,x,1.5,z+a*1.621,w+.115,2.95,.1);
          B('lamp',light,x+a*.24,3.36,z,.04,.088,d-.26)
        }
        break
      }
      case 'jamb':case 'sill':case 'return':case 'lintel':case 'pier':{
        const column=type==='pier';
        body(column?'timber':type==='return'&&!rio?'stone':wall,column?hotel?'d1a688':rio?'834b2c':'efebe7':rio?'cab391':base);
        if(b===0){
          band('metal',trim,.18,.26);
          band('metal',finishMetal,.328,.045,.06)
        }
        if(type==='lintel'){
          band('metal',trim,4.308,.2,.082);band('lamp',rio?milk:accent,4.19,.04,.09)
        }
        if(column){
          for(const f of [-1,1]){
            B('lamp',light,x+f*w*.29,2.24,z,.037,3.34,d+.033);
            B('metal',finishMetal,x,2.24,z+f*d*.49,w+.044,4.14,.076)
          }
          band('metal',trim,3.98,.43,.13);band('lamp',light,3.72,.049,.15)
        }
        if(type==='return'&&!(rio&&z>Z+8)){
          const nx=w<d?Math.sign(X-x):0,nz=w>d?Math.sign(Z-z):0;
          const rot=Math.atan2(nx,nz),size=Math.min(3.55,Math.max(w,d)*.64);
          B('metal',iron,x+nx*.29,2.056,z+nz*.29,size+.18,2.38,.094,rot);
          poster(4+art++%4,x+nx*.35,2.056,z+nz*.35,size,2.21,rot);
          B('lamp',light,x+nx*.49,3.33,z+nz*.49,size*.89,.045,.184,rot)
        }
        break
      }
      case 'lift':{
        body('marble',base);
        for(const sign of [-1,1]){
          const cx=x+sign*1.41;
          B('metal',iron,cx,1.49,z+.4,2.37,3,.12);
          for(const j of [-1,1])B('metal','aaa497',cx+j*.54,1.412,z+.48,1.052,2.72,.08);
          B('lamp',accent,cx,3.08,z+.532,.41,.051,.04);
        }
        for(const f of [-1,1]){
          B('lamp',milk,x+f*1.41,3.54,z+.46,.089,.44,.058);
          for(const a of [-1,1])B('lamp',milk,x+f*1.41+a*.097,3.54+f*.108,z+.46,.265,.067,.058,0,0,-a*f*.738)
        }break
      }
      case 'feature':{
        body(hotel?'panel':rio?'metal':'plaster',rio?ink:'ffffff');
        for(const a of [-1,1]){
          const signZ=z+a*(d*.5+.087);
          B('metal',trim,x,2.486,signZ,w*.785,1.835,.12);
          poster(a===s?0:1,x,2.486,signZ+a*.068,w*.76,1.73,a>0?0:Math.PI);
          B('lamp',light,x,3.56,signZ,w*.88,.06,.129);
          for(const f of [-1,1])for(let j=0;j<4;j++)
            B('metal',finishMetal,x+f*(w*.425+j*.155),2.19,signZ,.058,4.28,.11)
        }
        if(rio){
          for(let i=0;i<2;i++){
            const y=.65+i*.48;
            B('metal',iron,x,y,z-.555,9.32,.058,.52);
            B('lamp',light,x,y+.04,z-.39,9.18,.038,.09);
            for(let j=0;j<28;j++){
              const u=x-4.4+j*.32,h=.18+rand()*.14;
              round('metal',['2d907e','b37d3a','819699','983c5c'][j%4],u,y+h/2+.03,z-.61,.067,h);
              round('metal',brass,u,y+h+.091,z-.61,.032,.122);
              round('flat',milk,u,y+h*.54,z-.61,.069,.073)
            }
          }
        }
        break
      }
      case 'art':{
        body('plaster','f9f6ec');
        for(const f of [-1,1]){
          const nx=w<d?f:0,nz=w>d?f:0;
          const {strip,sign}=face({x,z,nx,nz}),r=Math.min(w,d)*.5;
          strip('metal',iron,0,1.92,r+.052,3.64,2.28,.094);
          strip('flat',milk,0,1.92,r+.107,3.59,2.22,.027);
          sign(4+art++%4,1.92,r+.129,3.34,2);
          strip('flat','80817e',2.11,1.53,r+.047,.37,.19,.036);
          strip('lamp',light,0,3.225,r+.17,3.33,.049,.276)
        }
        band('metal',iron,.13,.19);break
      }
      case 'plinth':{
        body('marble','e2e1de');band('metal',iron,.123,.2);
        band('metal',finishMetal,h-.06,.12);
        const small=w<2.5;
        const exhibit=small?(x<X?exhibits.works:null):x<X?exhibits.district:exhibits.block;
        if(exhibit){
          const width=w-.28,depth=d-.28;
          B('metal',iron,x,h+.042,z,width,.087,depth);
          B('lamp',light,x,h+.094,z,width-.06,.026,depth-.06);
          const size=exhibit.geometry.boundingBox.getSize(new T.Vector3());
          exhibit.scale.setScalar(Math.min((width-.1)/size.x,(depth-.1)/size.z,2.22/size.y));
          exhibit.position.set(x,h+.107,z);
          exhibit.rotation.y=x<X?Math.PI:0;
          exhibit.receiveShadow=true;
          scene.add(exhibit);
          break
        }
        const knot=new T.TorusKnotGeometry(.755,.132,mobile?58:116,mobile?6:12,small?2:x<X?2:3,small?5:x<X?3:4);
        add(knot,'metal',x<X?'e79748':'278fa7',x,h+1.21,z,small?.69:.86,.98,small?.69:.9,x*.41,.46,.2);
        round('metal',iron,x,h+.09,z,.488,.186);break
      }
      case 'desk':case 'bar':case 'booth':{
        const dj=type==='booth';
        body(dj?'panel':'timber',dj?'df9bac':rio?'ed93b9':'f5e0ca');
        band('metal',ink,b+.146,.234);
        band('lamp',light,b+.31,.06);
        band('metal',finishMetal,h-.22,.06,.19);
        band(rio?'metal':'marble',rio?iron:'fbeed3',h-.092,.184,.29);
        const n=Math.floor(w/.152);
        for(let i=0;i<n;i++)B('metal',rio?trim:brass,x-w/2+(i+.5)*w/n,(h+b)/2,z+s*(d/2+.027),.038,t-.53,.041);
        if(rio&&!dj){
          for(let i=-3;i<=3;i++){
            const u=x+i*1.29;
            round('metal',iron,u,3.86,z,.021,.92);
            round('metal',brass,u,3.39,z,.223,.19);
            add(puff,'lamp',i%2?accent:light,u,3.25,z,.168,.18,.168);
          }
        }else for(const f of [-1,1]){
          const u=x+f*w*.28;
          B('metal',ink,u,h+.15,z,.056,.31,.076);
          B('metal',iron,u,h+.408,z,.677,.39,.087,f*.24);
          B('metal',ink,u,h+.022,z,.319,.05,.24);
          if(dj)round('metal','748a96',u,h+.035,z-.44,.26,.059);
          else{
            round('metal',brass,u+f*.86,h+.248,z,.037,.5);
            round('lamp',milk,u+f*.86,h+.552,z,.21,.27)
          }
        }
        break
      }
      case 'stage':{
        body('metal',iron);band('lamp',accent,.254,.045);
        for(let i=-3;i<=3;i++){
          const u=x+i*1.23;
          round('metal',ink,u,4.06,z,.12,.43);
          round('lamp',i%2?light:accent,u,3.83,z,.107,.061);
          B('metal',iron,u,4.11,z,.08,.115,3.9)
        }
        break
      }
      case 'stack':{
        body('flat','34324a');
        for(const f of [-1,1])for(let i=0;i<2;i++){
          const a=.99+i*1.14;
          round('metal',trim,x,a,z+f*.651,.515,.111,Math.PI/2);
          round('metal',iron,x,a,z+f*.713,.411,.093,Math.PI/2);
          round('flat',ink,x,a,z+f*.777,.201,.09,Math.PI/2);
          ring(i?light:accent,x,a,z+f*.733,.533,0)
        }
        break
      }
      case 'sofa':{
        band('metal',iron,.209,.248);
        const leather=rio?'aa4c70':'38777a';
        B('weave',leather,x,h*.56,z-s*.49,w,h*.86,.37);
        for(const f of [-1,1])B('weave',leather,x+w*.467*f,h*.41,z,.29,h*.66,d);
        const n=5,a=(w-.61)/n;
        for(let j=0;j<n;j++){
          const u=x+(j-2)*a;
          B('weave',rio?'ba657f':'6b9492',u,.48,z+s*.15,a-.018,.31,.941);
          B('weave',leather,u,.356+h*.46,z-s*.381,a-.015,h*.52,.226,-0,-s*.142)
        }
        for(const f of [-1,1])B('weave',f>0?'f3b066':'aed0d3',x+w*.354*f,.901,z,.525,.522,.192,0,-s*.3,.182*f);
        B('weave',rio?'42335c':'36626c',x,.083,z+s*1.3,w+.91,.013,4.33);break
      }
      case 'bench':case 'table':{
        B('metal',iron,x,h*.41,z,w*.78,h*.82,d*.66);
        band(type==='table'?'marble':'timber','f0dcc6',h-.106,.211);
        if(type==='table'){
          round('metal',finishMetal,x-.58,h+.174,z,.087,.348);flora(x-.58,h+.3,z,.26);
          for(let i=0;i<3;i++)B('flat',i===1?trim:milk,x+.47,h+.023+i*.045,z,.54,.039,.32,i*.146)
        }
        break
      }
      case 'screen':{
        body('timber',rio?'9e7048':'9b8167');
        const n=Math.floor(Math.max(w,d)/.19);
        for(let j=0;j<n;j++){
          const f=(j+.5)/n-.5;
          B('metal',j%5===0?finishMetal:trim,x+(w>d?w*f:0),y,z+(d>w?d*f:0),w>d?.061:w+.115,h,w>d?d+.115:.061)
        }
        band('lamp',rio?milk:accent,h-.109,.039,.16);break
      }
      case 'planter':{
        body('stone',rio?'835879':'eae3cf');
        band('metal',finishMetal,h-.13,.115);
        band('flat','31291f',h+.008,.033,-.086);
        const n=Math.round(w*d*1.17);
        for(let i=0;i<n;i++)flora(x+(w-.72)*((i+.5)/n-.5),h,z+(rand()-.5)*(d-.48),.58+rand()*.38);
        break
      }
      default:throw Error('Unknown venue part '+type)
    }
  }
  return finish()
}

// Keep a single light slot across thresholds. Smooth changes in bounced light
// on characters and vehicles without a shader rebuild on the first entry.
export function interiors(scene,w,maps,mobile,hemi,models={}){
  const exhibits={};
  maps.guests=models['terrace-guests'];
  for(const key of ['district','block','works']){
    const model=models[key]?.getObjectByName(key+'-exhibit');
    if(!model)continue;
    model.material.map.anisotropy=mobile?2:8;
    exhibits[key]=model;
  }
  const rooms=w.venues.map(v=>({v,model:buildVenue(scene,v,maps,mobile,exhibits)}));
  const displays=Object.values(exhibits);
  const fill=new T.PointLight(0xffe6ad,0,12,2);scene.add(fill);
  const sky=new T.Color(0xbedcff),interior=new T.Color(),ground=new T.Color(0xf3be94);
  const warmDining=new T.Color(0xffca8d),windowLight=new T.Color(0xe7f3ff);
  return (p,profile,live)=>{
    for(const prop of displays)prop.visible=prop.position.distanceToSquared(p)<(mobile?13:19)**2;
    let strength=0;
    for(const {v,model} of rooms){
      const dx=p.x-v.x,dz=p.z-v.z;
      model.visible=dx*dx+dz*dz<(profile==='fast'?115:188)**2;
      const depth=Math.min(v.w*.5-Math.abs(dx),v.d*.5-Math.abs(dz));
      // Fill the depth buffer with the occupied room before shading far streets.
      model.renderOrder=depth>=0&&p.y<4.7?-1:0;
      if(!live||depth<=-2||p.y>4.7)continue;
      strength=clamp((depth+2)/5,0,1)*clamp((4.7-p.y)/.48,0,1);
      const color=v.id==='rio'?0xff6bb9:v.id==='hotel'?0xffca81:0xf6faff;
      interior.setHex(color);
      if(v.id==='rio'){
        const side=clamp((Math.abs(dx)-5)/3,0,1);
        interior.lerp(warmDining,side).lerp(windowLight,side*clamp((dz-7)/4,0,1))
      }
      fill.position.set(v.x+10*Math.sin(dx*.117),3.97,v.z+10*Math.sin(dz*.117));
      fill.color.copy(interior)
    }
    fill.intensity=strength*12;
    hemi.color.copy(sky).lerp(interior,strength*.32);
    hemi.groundColor.copy(ground).lerp(interior,strength*.29);
    hemi.intensity=(live?.926:1.085)-strength*.33;
    scene.environmentIntensity=(live?.64:.77)-strength*.29
  }
}
