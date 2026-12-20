import {sunCourt,courtLight,contact,metalwork,diffuser,dinerSun,dinerTile} from './diner-finish.mjs';
import * as T from './lib/three.js';
import {rng} from './city.mjs';
import {brassFill} from './house-light.mjs';
import {inlay} from './dining.mjs';
import {inlayLight,aisleMetal,aisleLamp,screenBounce} from './rio-material.mjs';
import {parallax,coating,fixture,conferenceWall,suiteFrame,officePose,officeAnchor,cabinetLight} from './suite-finish.mjs';
import {joinery} from './tideline.mjs';
import {roomVisibility} from './room-visibility.mjs';

// Counter signage and printed paper share a sheet. Only the top eighth
// is used for the door decal. The lower half contains two framed menus.
function cafePrint(mobile){
  const canvas=document.createElement('canvas');
  const k=mobile?1:2;canvas.width=512*k;canvas.height=1024*k;
  const c=canvas.getContext('2d');
  c.scale(k,k);
  c.fillStyle='#153652';c.fillRect(0,0,512,128);
  c.strokeStyle='#fff0d2';c.lineWidth=3;c.strokeRect(6,6,500,116);
  c.fillStyle='#ffa588';c.font='bold 75px Arial';c.fillText('OPEN',22,89);
  c.fillStyle='#fff0d2';c.font='bold 30px Arial';c.fillText('EVERY DAY',276,57);
  c.font='bold 24px Arial';c.fillText('6 AM  –  2 AM',276,93);
  const menu=[
    ['BREAKFAST',['Guava toast','5'],['Café con leche','4'],['Eggs & plantain','9'],['Sunrise hash','12'],['Lime pancakes','10']],
    ['LUNCH',['Cuban sandwich','11'],['Citrus chicken','14'],['Street corn','6'],['Shrimp roll','13'],['Catch of the day','16']]
  ];
  for(let i=0;i<2;i++){
    c.save();c.translate(i*256,512);c.fillStyle='#f6e7c5';c.fillRect(0,0,256,256);
    c.lineWidth=2;c.strokeStyle='#833c26';c.strokeRect(6,6,244,244);
    c.fillStyle='#ac3726';c.textAlign='center';c.font='italic bold 21px Georgia';c.fillText('Río Café',128,31);
    c.fillStyle='#173440';c.font='bold 17px Arial';c.fillText(menu[i][0],128,55);
    for(let j=1;j<6;j++){
      const y=52+j*31;
      c.fillStyle='#263736';c.textAlign='left';c.font='bold 15px Arial';c.fillText(menu[i][j][0],20,y);
      c.fillStyle='#913923';c.textAlign='right';c.fillText('$'+menu[i][j][1],234,y);
      c.fillRect(20,y+7,215,.65);
    }
    c.textAlign='center';c.font='bold 9px Arial';c.fillText('PORT  SOL    •    SINCE  1987',128,235);c.restore()
  }
  c.fillStyle='#f6e7ce';c.fillRect(0,768,512,256);
  c.fillStyle='#b54329';
  for(let i=0;i<32;i++)for(const y of [768,992])c.fillRect(i*16,y+(i%2)*16,16,16);
  for(let q=0;q<2;q++){
    c.save();c.translate(128+q*256,896);c.rotate(-.12);
    c.font='italic bold 41px Georgia';c.textAlign='center';c.fillText('Río Café',0,0);
    c.font='bold 13px Arial';c.fillText(q?'PORT SOL   /   TO GO':'GOOD MORNING',0,29);c.restore();
  }
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
}
// Four illuminated sign panels and four original prints share one atlas per
// venue. Inset the UVs so the mips won't bleed text onto the frames.
function graphics(v,mobile){
  const canvas=document.createElement('canvas'),dim=mobile?512:1024;
  canvas.width=dim;canvas.height=dim*2;
  const c=canvas.getContext('2d'),hotel=v.id==='hotel',rio=v.id==='rio';
  c.scale(dim/1024,dim/1024);
  const accent='#'+v.tint,ink=hotel?'#132e32':rio?'#24152f':'#173544';
  const text=(s,x,y,font,fill='#fffbe9')=>{
    c.fillStyle=fill;c.font=font;c.textAlign='center';c.fillText(s,x,y,966)
  };
  function mark(){
    c.lineWidth=7;c.strokeStyle=accent;
    for(let i=0;i<5;i++){
      c.beginPath();
      if(hotel)c.arc(0,26,32+i*11,Math.PI,2*Math.PI);
      else if(rio)c.ellipse(0,0,63,29,i*.61,0,Math.PI*2);
      else c.rect(-65+i*18,-59+i*11,65,75);
      c.stroke()
    }
  }
  for(let row=0;row<4;row++){
    c.save();c.translate(0,row*256);c.fillStyle=ink;c.fillRect(0,0,1024,256);
    if(row===0){
      c.save();c.translate(132,124);mark();c.restore();
      text(hotel?'T I D E L I N E':rio?'R Í O   C L U B':'H E L I O S',596,146,hotel?'99px Georgia':'bold 96px Arial');
      text(hotel?'H O T E L     /     P O R T   S O L':rio?'S O U N D     S Y S T E M':'C O N T E M P O R A R Y     A R T',593,203,'bold 26px Arial',accent);
    }else if(row===1){
      text(hotel?'01    /    RECEPTION':rio?'S T E R E O     B A R':'TIDAL    /    FORMS',512,143,'bold 86px Arial',accent);
      text(hotel?'S U I T E S     •     S P A     •     S K Y  D E C K':rio?'P O R T    S O L    •    E S T    1 9 8 7':'C O L L E C T I O N     N °   0 7',512,202,'28px Arial');
    }else if(row===2){
      c.fillStyle='#106951';c.fillRect(0,0,1024,256);
      text('←     E X I T     →',512,174,'bold 129px Arial');
    }else{
      text(hotel?'H O T E L    L O B B Y':rio?'L I V E    M U S I C':'E X H I B I T I O N S',512,159,'bold 76px Arial');
    }
    c.restore()
  }
  const palette=['#d35b3a','#edaf45','#1c6171','#0f3042','#ead5ac','#92b8af','#b22447'];
  for(let n=0;n<4;n++){
    const x=n%2*512,y=1024+(n>>1)*512,rand=rng(220+n*142);
    c.save();c.translate(x,y);c.beginPath();c.rect(0,0,512,512);c.clip();
    c.fillStyle=n%2?'#182d40':'#f2e0c8';c.fillRect(0,0,512,512);
    c.translate(256,256);
    c.rotate([-.5,.12,-.18,.4][n]);
    for(let i=0;i<8;i++){
      c.fillStyle=palette[(i+n)%7];
      c.beginPath();
      if(i%3===1)c.rect(rand()*480-290,rand()*480-280,rand()*140+36,rand()*450);
      else c.arc(rand()*450-225,rand()*460-230,rand()*160+32,0,Math.PI*2);
      c.fill()
    }
    c.lineWidth=4;c.strokeStyle='#ffe3b8';
    for(let i=0;i<17;i++){
      c.beginPath();c.arc(-48,135,84+i*8,2.3,6.85);c.stroke()
    }
    c.restore()
  }
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
}

// Bake stationary fixture spill, contact shade and daylight through each bay.
// The dynamic sun, moving actors and flash lights remain in the PBR pass.
function irradiance(v){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const c=canvas.getContext('2d'),rio=v.id==='rio',hotel=v.id==='hotel';
  c.fillStyle=rio?'#514439':hotel?'#60544c':'#787e85';c.fillRect(0,0,512,512);
  c.translate(256,256);c.scale(12.8,12.8);c.translate(-v.x,-v.z);
  function glow(x,z,w,d,color){
    c.save();c.translate(x,z);c.scale(w,d);
    const grad=c.createRadialGradient(0,0,0,0,0,1);
    grad.addColorStop(0,color);grad.addColorStop(1,'#00000000');
    c.fillStyle=grad;c.fillRect(-1,-1,2,2);c.restore()
  }
  c.globalCompositeOperation='lighter';
  for(const {x,z,nx,nz} of [...v.doors,...v.bays]){
    glow(x-nx,z-nz,nx?8.2:5,nz?8.2:5,'#88afe1');
  }
  for(const u of [-10,0,10])for(const a of [-10,0,10]){
    glow(v.x+u,v.z+a,6.8,6.8,rio?u?'#664434':'#5d71dc':hotel?'#f1b164':'#cde4ee')
  }
  for(const p of v.parts)if(['desk','bar','feature','art','sofa','stack','booth','lift'].includes(p.type)){
    glow(p.x,p.z+p.face*1.05,p.w*.62+2,3.6,rio?p.type==='sofa'?'#b5875a':'#fa4091':hotel?'#cb753b':'#ffffe4')
  }
  if(rio){
    for(const s of [-1,1]){
      glow(v.x+s*4,v.z-5.8,4.96,4.45,'#f23266');
      glow(v.x+s*6,v.z+1,4,4,'#214ce9');
      for(let j=0;j<5;j++)glow(v.x+s*11.94,v.z-9+j*4.02,3.55,3.28,'#ca884c');
      for(const edge of [-1,1])glow(v.x+s*14.42,v.z+edge*3.32,3.2,2.72,'#fea353');
      glow(v.x+s*12,v.z+13,6.9,5.45,'#d5dbea');
      glow(v.x+s*10,v.z+16.8,5.6,5.6,'#b7e2ff')
    }
  }
  c.globalCompositeOperation='source-over';
  for(const p of v.parts)if(p.b<.5){
    if(rio&&p.type==='table'){
      for(const s of [-1,1])glow(p.x+s*.994,p.z,.72,.61,'#050405ee');
      continue
    }
    for(let j=1;j<=10;j++){
      const a=.012+j*j*.011*Math.min(1,p.h*.8);
      c.fillStyle='rgba(0,0,0,'+(.156-j*.013)+')';
      c.fillRect(p.x-p.w/2-a,p.z-p.d/2-a,p.w+2*a,p.d+2*a)
    }
  }
  const t=new T.CanvasTexture(canvas);t.flipY=false;return t
}

// One draw per surface family for the entire room, including non-box props.
// Coordinates are baked once; measured UVs don't stretch with the furniture.
export function workshop(scene,v,maps,mobile){
  const cube=new T.BoxGeometry(),plane=new T.PlaneGeometry(),m=new T.Matrix4(),q=new T.Quaternion();
  const normalM=new T.Matrix3(),xyz=new T.Vector3(),n=new T.Vector3(),tint=new T.Color();
  const layers=new Map(),light=irradiance(v),sheet=graphics(v,mobile);
  const repeats={stone:3.55,marble:2.45,terrazzo:3.8,plaster:2.9,panel:3,timber:3.05,weave:1.75,fan:5.6/3,quarry:2.1,ceramic:1.72};
  function add(g,key,color,x,y,z,w=1,h=1,d=1,ry=0,rx=0,rz=0,print=-1){
    // Keep every glazed balcony guest in one indexed, textured section.
    // The court keeps the matching baked vertex pigments for distant shots.
    if(key==='fitout'&&g.attributes.uv&&g.attributes.color)key='loungeGuests';
    let b=layers.get(key);
    if(!b)layers.set(key,b={position:[],normal:[],color:[],uv:[],index:[],ends:[]});
    const start=b.position.length/3,{position,normal,uv}=g.attributes;
    tint.set('#'+color);
    if(key==='loungeGuests'&&g.userData.officeVisitor){
      // The colour is supplied by the atlas. Keep the stance constant
      // across the mesh, including duplicated vertices on UV seams.
      const byte=v=>((Math.round(v*100)%200+200)%200)/255;
      tint.setRGB(byte(x),byte(z),0)
    }
    q.setFromEuler(new T.Euler(rx,ry,rz,'YXZ'));
    m.compose(new T.Vector3(x,y,z),q,new T.Vector3(w,h,d));
    normalM.getNormalMatrix(m);
    const tile=repeats[key]||1;
    for(let i=0;i<position.count;i++){
      xyz.fromBufferAttribute(position,i).applyMatrix4(m);
      n.fromBufferAttribute(normal,i).applyNormalMatrix(normalM);
      b.position.push(xyz.x,xyz.y,xyz.z);b.normal.push(n.x,n.y,n.z);
      const pigment=key==='loungeGuests'?null:g.attributes.color;
      if(pigment)b.color.push(tint.r*pigment.getX(i),tint.g*pigment.getY(i),tint.b*pigment.getZ(i));
      else b.color.push(tint.r,tint.g,tint.b);
      let u=uv?.getX(i)??0,t=uv?.getY(i)??0;
      if(key==='fitout'&&g.userData.officeVisitor){
        // Untextured office guests carry local metre coordinates in UV0.
        // Keep X well outside every furniture UV, also at half precision.
        u=256+128*(xyz.x-x);t=xyz.z-z
      }else if(print>=0){
        u=.009+u*.982;t=.022+t*.956;
        if(print<4){t=1-(print+1-t)/8}
        else{u=((print%2)+u)/2;t=(1-Math.floor((print-4)/2)+t)/4}
      }else if(g===cube){
        const flat=Math.abs(n.y)>.7,side=Math.abs(n.x)>.7;
        u=(flat?xyz.x:side?-xyz.z*Math.sign(n.x):xyz.x*Math.sign(n.z))/tile;
        t=(flat?-xyz.z:xyz.y)/tile;
        if(key==='fan'&&flat){
          // The same cut at both brass edges on the two parallel aisles.
          u=(xyz.x-x)/tile;
          t=(z-xyz.z)/tile;
        }
      }
      b.uv.push(u,t)
    }
    if(g.index)for(const i of g.index.array)b.index.push(i+start);
    else for(let i=0;i<position.count;i++)b.index.push(start+i)
    if(mobile&&v.id==='hotel'&&(key==='loungeGuests'||key==='fitout')){
      const last=b.ends.at(-1)??0;
      if(key==='loungeGuests'||b.index.length-last>=720)b.ends.push(b.index.length)
    }
  }
  const box=(key,color,...args)=>add(cube,key,color,...args);
  const poster=(id,x,y,z,w,h,a=0)=>add(plane,id<4?'print':'painting','ffffff',x,y,z,w,h,1,a,0,0,id);
  function finish(){
    const group=new T.Group();scene.add(group);
    group.userData.otherVenue=v.id!=='rio';
    for(const [key,b] of layers){
      const g=new T.BufferGeometry();
      for(const k of ['position','normal','color','uv'])g.setAttribute(k,new T.Float32BufferAttribute(b[k],k==='uv'?2:3));
      g.setIndex(b.index);g.computeBoundingSphere();
      const metal=key==='metal',basic=key==='lamp'||key==='print';
      let material;
      if(key==='joinery'){
        material=new T.MeshBasicMaterial({vertexColors:true,map:joinery(mobile),color:new T.Color().setScalar(1.27)});
        material.onBeforeCompile=s=>{
          s.vertexShader='varying vec3 RoomPoint;\n'+s.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\nRoomPoint=(modelMatrix*vec4(position,1.)).xyz;');
          s.fragmentShader='varying vec3 RoomPoint;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
            ${conferenceWall}
            outgoingLight*=wingLight;
            if(conferenceBay)outgoingLight*=vec3(.891,1.085,1.49);
            #include <opaque_fragment>`);
        }
      }else if(key==='fitout'||key==='loungeGuests'){
        material=new T.MeshStandardMaterial({vertexColors:true,roughness:key==='fitout'?.56:.74,metalness:key==='fitout'?.09:0,envMapIntensity:.35,map:key==='loungeGuests'?(maps.loungeGuests??null):null});
        material.customProgramCacheKey=()=>key==='fitout'?'suite-occupants':'suite-lounge';
        material.onBeforeCompile=s=>{
          {
            s.uniforms.officeClock=maps.seconds??{value:0};
            s.vertexShader='uniform float officeClock;\n'+s.vertexShader.replace('#include <begin_vertex>',`
              #include <begin_vertex>
              vec3 RoomPoint=position;
              ${key==='fitout'?'vec2 Stance=uv;':`
              vec3 Dye=color.rgb;
              ${officeAnchor}
              if(Dye.b<.002)vColor.rgb=vec3(.94,.89,.828);`}
              float Clock=officeClock;
              ${officePose}
              transformed+=officeShift;`);
          }
          s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
            vec3 face=normalize(inverseTransformDirection(normal,viewMatrix));
            vec3 roomPos=cameraPosition-inverseTransformDirection(vViewPosition,viewMatrix)*length(vViewPosition);
            float level=mod(roomPos.y-10.12,3.4);
            float pool=.65+.35*smoothstep(.2,1.8,level);
            float beam=.82+.18*dot(face,vec3(.56,.66,.49));
            vec3 RoomPoint=roomPos;
            ${conferenceWall}
            vec3 bounceTint=conferenceBay?vec3(.793,.889,1.018):vec3(.94,.79,.63);
            outgoingLight+=diffuseColor.rgb*bounceTint*beam*pool*wingLight;
            vec3 shelfBase=diffuseColor.rgb;
            ${cabinetLight}
            outgoingLight+=shelfGlow;
            #include <opaque_fragment>`);
        }
      }else if(key==='officeGlass'){
        // Directional reflections on the glass itself. The furnishings behind
        // each pane stay visible through it, even without screen reflections.
        material=new T.MeshBasicMaterial({transparent:true,depthWrite:false,vertexColors:true});
        material.onBeforeCompile=s=>{
          s.uniforms.officeView={value:maps.suite};
          s.uniforms.officePhase=maps.air?.phase??{value:0};
          const vars='varying vec3 glassPoint,glassFace;varying vec2 suiteUV;\n';
          s.vertexShader=vars+s.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            glassPoint=(modelMatrix*vec4(position,1.)).xyz;
            glassFace=mat3(modelMatrix)*normal;suiteUV=uv;`);
          s.fragmentShader=vars+'uniform sampler2D officeView; uniform float officePhase;\n'+
            s.fragmentShader.replace('#include <opaque_fragment>',`
              vec3 toEye=normalize(cameraPosition-glassPoint);
              vec3 face=normalize(glassFace);
              vec3 Ray=reflect(-toEye,face),RoomPoint=glassPoint;
              float Phase=officePhase;
              vec2 Pane=suiteUV;
              ${parallax}
              vec2 lookup=vec2(.5+.15915494*atan(suiteRay.z,suiteRay.x),.75+.15915494*asin(clamp(suiteRay.y,-1.,1.))-.5*step(.5,Phase));
              vec3 Exterior=texture2D(officeView,lookup).rgb;
              float Grazing=pow(1.-clamp(abs(dot(toEye,face)),0.,1.),3.);
              ${coating}
              outgoingLight=film+.033*diffuseColor.rgb;
              diffuseColor.a=paneAmount;
              #include <opaque_fragment>`);
        }
      }else if(key==='pane'){
        material=new T.MeshStandardMaterial({transparent:true,opacity:.185,depthWrite:false,
          vertexColors:true,roughness:.112,metalness:.29,side:T.DoubleSide});
        material.forceSinglePass=true
      }else if(basic){
        material=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color().setScalar(key==='lamp'?3.65:1.28),map:key==='print'?sheet:null});
        if(key==='lamp')material.customProgramCacheKey=()=>v.id==='rio'?'rio-diffusers':'premises-lamps';
        if(key==='lamp')material.onBeforeCompile=s=>{
          s.uniforms.venuePhase=maps.air?.phase??{value:0};
          s.vertexShader='uniform float venuePhase;\n'+s.vertexShader.replace('#include <color_vertex>',`
            #include <color_vertex>
            vec3 RoomPoint=(modelMatrix*vec4(position,1.)).xyz;
            float Phase=venuePhase;
            vec3 Surface=color.rgb;
            ${fixture}
            vColor.rgb*=drive;`);
          if(v.id==='rio'){
            // Cloth-backed diffusers have a darker rolled edge. Keep the
            // sign, door and table lights at their authored intensities.
            s.vertexShader='varying vec3 fixturePoint;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfixturePoint=position;');
            s.fragmentShader=`varying vec3 fixturePoint;
              float softLamp(vec3 RoomPoint){${diffuser}}
              float shadeLamp(vec3 P){${aisleLamp}}
            `+s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight*=softLamp(fixturePoint)*shadeLamp(fixturePoint);\n#include <opaque_fragment>');
          }
        }
      }else{
        const tex=key==='weave'?maps.weave:[maps[key],maps[key+'N'],maps[key+'R']];
        const tile=['fan','quarry','ceramic'].includes(key);
        const glossy=tile||key==='marble'||key==='terrazzo'||key==='timber';
        material=new T.MeshStandardMaterial({vertexColors:true,metalness:metal?.63:.025,
          roughness:metal?.29:key==='fan'?.19:tile?.31:key==='vinyl'?.42:glossy?.71:.91,envMapIntensity:metal?.7:.38});
        if(tile){
          material.map=inlay(key,mobile);
          material.bumpMap=material.map;material.bumpScale=key==='fan'?.00082:.0028
        }else if(repeats[key]){
          material.map=tex[0];material.normalMap=tex[1];material.roughnessMap=tex[2];
          material.normalScale.setScalar(glossy?.37:.65)
        }
        if(key==='painting')material.map=sheet;
        if(key==='hours')material.map=cafePrint(mobile);
        const polished=v.id==='rio'&&['timber','fan','quarry'].includes(key)&&!mobile;
        // Include the sampler only on the three floor materials. The renderer
        // binds a null map while drawing the reflection to avoid feedback.
        material.customProgramCacheKey=()=>polished?'rio-floor-'+key:'room-'+key;
        material.onBeforeCompile=s=>{
          s.uniforms.roomLight={value:light};
          if(polished){
            Object.assign(s.uniforms,{floorVP:maps.air.mirrorVP,floorMap:maps.air.mirror,liveFloor:maps.air.floorLive});
            s.fragmentShader='uniform sampler2D floorMap; uniform mat4 floorVP; uniform float liveFloor;\n'+s.fragmentShader;
          }
          s.uniforms.roomCenter={value:new T.Vector2(v.x,v.z)};
          s.uniforms.roomTint={value:new T.Color('#'+v.tint)};
          s.uniforms.roomPhase=maps.air?.phase??{value:0};
          s.vertexShader='varying vec3 venueP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvenueP=position;');
          s.fragmentShader=`uniform sampler2D roomLight;
            uniform vec2 roomCenter;
            uniform vec3 roomTint;
            uniform float roomPhase;
            varying vec3 venueP;
            ${key==='quarry'?`float tableShade(vec3 P){${contact}}
            vec3 windowLight(vec3 P,vec3 V,vec3 Stone,float Phase,float SunScale){${dinerSun}}`:''}
            ${metal||key==='timber'?`vec3 opalLight(vec3 P){${screenBounce}}`:''}
            ${key==='ceramic'?`vec3 tileLight(vec3 P){${dinerTile}}`:''}
            ${metal?`vec3 steelLight(vec3 P,vec3 V,vec3 N,vec3 Pigment,float Phase){${suiteFrame}${metalwork}}`:''}
            ${metal?`vec3 brassLight(vec3 P,vec3 V,vec3 N,vec3 Pigment){${brassFill}}`:''}
            ${metal?`float patina(vec3 P,vec3 V,vec3 N){${aisleMetal}}`:''}
            ${key==='fan'?`vec3 floorLight(vec2 aisleP,vec3 aisleEye,vec3 stone){${inlayLight}}`:''}
          `+s.fragmentShader.replace('#include <opaque_fragment>',`
            vec2 local=venueP.xz-roomCenter;
            vec3 lightField=texture2D(roomLight,local*.025+.5).rgb;
            float club=1.-smoothstep(-35.,-32.,roomCenter.x);
            club*=step(0.,roomCenter.y);
            float diningRoom=club*smoothstep(6.0,9.0,abs(local.x));
            float heightReach=smoothstep(.16,1.9,venueP.y);
            vec3 bounce=texture2D(roomLight,local*.025+.5,3.5).rgb;
            lightField=mix(lightField,bounce,.77*heightReach);
            float low=1.-smoothstep(.13,1.78,venueP.y);
            float sky=1.-smoothstep(3.8,4.52,venueP.y);
            float cafe=diningRoom*smoothstep(9.,10.3,local.y);
            float gallery=diningRoom-cafe;
            vec3 warm=lightField*(.83+.27*low);
            outgoingLight*=mix(vec3(.43)+warm*.73,vec3(.21)+warm*.92,low);
            outgoingLight+=diffuseColor.rgb*warm*.54*(.65+.35*sky);
            outgoingLight+=cafe*diffuseColor.rgb*lightField*vec3(.12,.21,.32);
            // Warm reflected fill below the pendant line, with occlusion
            // from the same light field as the tables and fretwork.
            outgoingLight+=gallery*(diffuseColor.rgb+.027)*vec3(.32,.256,.17)*
                (.23+.77*lightField.r)*(1.-smoothstep(2.2,4.3,venueP.y));
            ${metal?'outgoingLight+=brassLight(venueP,normalize(cameraPosition-venueP),inverseTransformDirection(normal,viewMatrix),diffuseColor.rgb);':''}
            ${key==='fan'?`
            outgoingLight*=vec3(.82,.89,.96);
            outgoingLight+=floorLight(local,normalize(cameraPosition-venueP),diffuseColor.rgb);
            `:''}
            ${metal?'outgoingLight+=steelLight(venueP,normalize(cameraPosition-venueP),inverseTransformDirection(normal,viewMatrix),diffuseColor.rgb,roomPhase);':''}
            ${metal?'outgoingLight*=patina(venueP,normalize(cameraPosition-venueP),inverseTransformDirection(normal,viewMatrix));':''}
            ${metal||key==='timber'?'outgoingLight+=opalLight(venueP);':''}
            ${courtLight('venueP','inverseTransformDirection(normal,viewMatrix)','roomPhase')}
            ${key==='stone'?`
            if(roomPhase<.5&&venueP.y<.21&&venueP.x< -57.){
              vec3 P=venueP,Eye=cameraPosition,Albedo=diffuseColor.rgb;
              ${sunCourt.replace('return ','outgoingLight+=')}
            }`:''}
            // Project the west transom onto the tile and furniture. Keep the
            // cool bounce broad and the direct component inside the aperture.
            ${key==='quarry'?`
            outgoingLight*=mix(vec3(1.),vec3(.39,.414,.496),cafe);
            outgoingLight+=windowLight(venueP,normalize(cameraPosition-venueP),diffuseColor.rgb,roomPhase,21.);
            `:`
            if(cafe>.0&&roomPhase<.5&&local.x< -10.0&&venueP.x> -57.12){
              float run=max(0.,venueP.x+56.864);
              float side=venueP.z-52.55+run*.34;
              float y=venueP.y+run*1.04;
              float edge=.024+run*.016;
              float nearDoor=1.-smoothstep(1.-edge,1.+edge,abs(side));
              float top=1.-smoothstep(3.26-edge,3.26+edge,y);
              float beam=top*nearDoor*smoothstep(.038,.038+edge,abs(y-2.887));
              float spill=(1.-smoothstep(0.,8.2,run))*(1.-smoothstep(2.67,4.12,abs(venueP.z-52.55)));
              // Side glazing transmits light above the tiled kick plate.
              // Retain shadows under the frame, mullions and entrance track.
              float pane=smoothstep(.78,.86,y)*smoothstep(1.08,1.18,abs(side))*
                (1.-smoothstep(2.76,2.95,abs(side)))*top;
              float bars=smoothstep(.018,.049+edge,abs(abs(side)-2.01))*smoothstep(.038,.038+edge,abs(y-2.887));
              outgoingLight+=cafe*(diffuseColor.rgb+.03)*(vec3(.55,.7,.89)*spill+
                vec3(8.82,8.42,7.69)*(beam+.24*pane*bars)*smoothstep(.55,1.,lightField.g+.36));
            }
            `}
            vec3 wash=mix(vec3(.07,.16,.85),vec3(1.,.07,.26),.5+.5*sin(local.x*.64+local.y*.17));
            float nearWall=smoothstep(13.,16.6,max(abs(local.x),abs(local.y)));
            outgoingLight+=(club-diningRoom)*(.45+1.28*nearWall)*(.052+diffuseColor.rgb*1.25)*bounce*(wash+.48)*(.45+.55*heightReach);
            // A softened specular image of the overhead coffers in the polished floor.
            if(venueP.y<.10){
              vec3 ray=normalize(venueP-cameraPosition);
              vec2 lamp=local+ray.xz*4.0/max(.12,-ray.y);
              vec2 cell=abs(mod(lamp+5.,10.)-5.);
              float soft=.51+roughnessFactor*.96;
              float blur=1.-smoothstep(.0,soft,abs(length(cell)-1.24));
              float falloff=1.-smoothstep(10.,16.,max(abs(lamp.x),abs(lamp.y)));
              if(roomCenter.x>0.){
                blur=.46*(1.-smoothstep(.15,soft+1.,length(vec2(cell.x*.38,cell.y))));
              }
              float center=1.-smoothstep(4.,4.6,max(abs(lamp.x),abs(lamp.y)));
              if(center>.0){
                if(club>.5){
                  float radius=length(lamp);
                  blur=mix(blur,(.68+.22*cos(11.*radius))*(1.-smoothstep(3.25,4.2,radius)),center);
                }else if(roomCenter.x>0.){
                  blur=mix(blur,1.-smoothstep(2.05,3.68,max(abs(lamp.x)*.78,abs(lamp.y))),center);
                }else{
                  blur=mix(blur,.78*(1.-smoothstep(.5,3.05,length(lamp))),center);
                }
              }
              outgoingLight+=(1.-diningRoom)*blur*falloff*(.14*roomTint+.057)*warm*(1.-roughnessFactor);
              if(diningRoom>.0){
                ${key==='fan'||key==='quarry'?'':`
                vec2 pendant=local+ray.xz*2.65/max(.02,-ray.y);
                vec2 pt=vec2(abs(pendant.x)-11.94,mod(pendant.y+11.01,4.02)-2.01);
                float reach=1.-smoothstep(8.,10.,abs(pendant.y));
                float spot=1.-smoothstep(.28,.76+roughnessFactor,length(pt));
                outgoingLight+=gallery*spot*reach*vec3(1.,.65,.31)*.37*(1.-roughnessFactor);
                `}
                // Ground the brass feet and the central pedestal in the
                // diffuse and reflected contributions of each table bay.
                vec2 table=abs(local)-vec2(14.42,3.32);
                vec2 chair=vec2(abs(table.x)-.887,table.y);
                vec2 foot=abs(chair)-vec2(.208,.218);
                float shade=.7*(1.-smoothstep(.26,.72,length(table)))+
                  .34*(1.-smoothstep(.09,.58,length(chair)))+
                  .47*(1.-smoothstep(.029,.138,length(foot)));
                outgoingLight*=1.-gallery*min(.85,shade);
                vec2 reflected=local+ray.xz*2.60/max(.02,-ray.y);
                // The coffee shop has two staggered pendants on each
                // side. Reflect just the two real lamps on rough clay.
                vec2 offset=vec2(reflected.x-sign(local.x)*11.86,reflected.y-13.035);
                vec2 lampPair=vec2(1.47,1.88);
                offset-=lampPair*(2.*step(0.,dot(offset,lampPair))-1.);
                outgoingLight+=cafe*vec3(1.,.89,.72)*.033*exp(-dot(offset,offset)*1.34);
                ${polished?`
                if(liveFloor>.5){
                  vec4 screen=floorVP*vec4(venueP.x,.083,venueP.z,1.);
                  vec2 st=.5+.5*screen.xy/max(.001,screen.w);
                  vec2 border=smoothstep(vec2(0.),vec2(.052),min(st,1.-st));
                  float graze=pow(1.-clamp(-ray.y,0.,1.),3.);
                  float grit=dot(diffuseColor.rgb,vec3(.31,.59,.10));
                  vec2 tap=vec2(.0016,.0038)*(.78+.36*grit+roughnessFactor);
                  st+=normal.xy*.0007;
                  vec3 imageLight=texture2D(floorMap,st).rgb*.31;
                  imageLight+=.185*(texture2D(floorMap,st+tap).rgb+texture2D(floorMap,st-tap).rgb);
                  tap.x*=-1.6;tap.y*=2.4;
                  imageLight+=.16*(texture2D(floorMap,st+tap).rgb+texture2D(floorMap,st-tap).rgb);
                  imageLight/=1.+.315*max(imageLight.r,max(imageLight.g,imageLight.b));
                  float polish=${key==='fan'?'.91':key==='timber'?'.59':'.16'};
                  float amount=border.x*border.y*diningRoom*polish*(.167+.63*graze)*(.94-.23*grit);
                  outgoingLight=mix(outgoingLight,imageLight,amount);
                }`:''}
              }
            }
            ${key==='quarry'?'outgoingLight*=tableShade(venueP);':''}
            ${key==='ceramic'?'outgoingLight*=tileLight(venueP);':''}
            #include <opaque_fragment>`);
        }
      }
      const mesh=new T.Mesh(g,material);mesh.receiveShadow=!basic;mesh.castShadow=!basic&&key!=='painting'&&key!=='pane'&&key!=='officeGlass';
      mesh.userData.venueSurface=true;
      mesh.userData.indoorFitout=key==='loungeGuests'||key==='fitout';
      if(mobile&&v.id==='hotel'&&mesh.userData.indoorFitout){
        if(b.ends.at(-1)!==b.index.length)b.ends.push(b.index.length);
        // Enclose the maximum turn, nod, forearm gesture and stance shift
        // of the suite vertex shader as well as the undeformed geometry.
        const select=roomVisibility(g,b.ends,.96);
        (maps.roomBatches??=[]).push({key,mesh,select});
      }
      mesh.name=v.id+' / '+key;group.add(mesh)
    }
    layers.clear();return group
  }
  return {box,poster,add,finish}
}
