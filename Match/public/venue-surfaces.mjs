import * as T from './lib/three.js';
import {rng} from './city.mjs';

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
  c.fillStyle=rio?'#524269':hotel?'#60544c':'#787e85';c.fillRect(0,0,512,512);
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
    glow(v.x+u,v.z+a,6.8,6.8,rio?u*a>0?'#eb468f':'#5d71dc':hotel?'#f1b164':'#cde4ee')
  }
  for(const p of v.parts)if(['desk','bar','feature','art','sofa','stack','booth','lift'].includes(p.type)){
    glow(p.x,p.z+p.face*1.05,p.w*.62+2,3.6,rio?'#fa4091':hotel?'#cb753b':'#ffffe4')
  }
  if(rio){
    for(const s of [-1,1]){
      glow(v.x+s*4,v.z-5.8,4.96,4.45,'#f23266');
      glow(v.x+s*6,v.z+1,4,4,'#214ce9');
      glow(v.x+s*9,v.z+7.8,3.92,5,'#ff2574')
    }
  }
  c.globalCompositeOperation='source-over';
  for(const p of v.parts)if(p.b<.5){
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
  const repeats={stone:3.55,marble:2.45,terrazzo:3.8,plaster:2.9,panel:3,timber:3.05,weave:1.75};
  function add(g,key,color,x,y,z,w=1,h=1,d=1,ry=0,rx=0,rz=0,print=-1){
    let b=layers.get(key);
    if(!b)layers.set(key,b={position:[],normal:[],color:[],uv:[],index:[]});
    const start=b.position.length/3,{position,normal,uv}=g.attributes;
    tint.set('#'+color);
    q.setFromEuler(new T.Euler(rx,ry,rz,'YXZ'));
    m.compose(new T.Vector3(x,y,z),q,new T.Vector3(w,h,d));
    normalM.getNormalMatrix(m);
    const tile=repeats[key]||1;
    for(let i=0;i<position.count;i++){
      xyz.fromBufferAttribute(position,i).applyMatrix4(m);
      n.fromBufferAttribute(normal,i).applyNormalMatrix(normalM);
      b.position.push(xyz.x,xyz.y,xyz.z);b.normal.push(n.x,n.y,n.z);
      b.color.push(tint.r,tint.g,tint.b);
      let u=uv.getX(i),t=uv.getY(i);
      if(print>=0){
        u=.009+u*.982;t=.022+t*.956;
        if(print<4){t=1-(print+1-t)/8}
        else{u=((print%2)+u)/2;t=(1-Math.floor((print-4)/2)+t)/4}
      }else if(g===cube){
        const flat=Math.abs(n.y)>.7,side=Math.abs(n.x)>.7;
        u=(flat?xyz.x:side?-xyz.z*Math.sign(n.x):xyz.x*Math.sign(n.z))/tile;
        t=(flat?-xyz.z:xyz.y)/tile;
      }
      b.uv.push(u,t)
    }
    if(g.index)for(const i of g.index.array)b.index.push(i+start);
    else for(let i=0;i<position.count;i++)b.index.push(start+i)
  }
  const box=(key,color,...args)=>add(cube,key,color,...args);
  const poster=(id,x,y,z,w,h,a=0)=>add(plane,id<4?'print':'painting','ffffff',x,y,z,w,h,1,a,0,0,id);
  function finish(){
    const group=new T.Group();scene.add(group);
    for(const [key,b] of layers){
      const g=new T.BufferGeometry();
      for(const k of ['position','normal','color','uv'])g.setAttribute(k,new T.Float32BufferAttribute(b[k],k==='uv'?2:3));
      g.setIndex(b.index);g.computeBoundingSphere();
      const metal=key==='metal',basic=key==='lamp'||key==='print';
      let material;
      if(basic){
        material=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color().setScalar(key==='lamp'?3.65:1.28),map:key==='print'?sheet:null})
      }else{
        const tex=key==='weave'?maps.weave:[maps[key],maps[key+'N'],maps[key+'R']];
        const glossy=key==='marble'||key==='terrazzo'||key==='timber';
        material=new T.MeshStandardMaterial({vertexColors:true,metalness:metal?.63:.025,
          roughness:metal?.29:glossy?.71:.91,envMapIntensity:metal?.7:.38});
        if(repeats[key]){
          material.map=tex[0];material.normalMap=tex[1];material.roughnessMap=tex[2];
          material.normalScale.setScalar(glossy?.37:.65)
        }
        if(key==='painting')material.map=sheet;
        material.onBeforeCompile=s=>{
          s.uniforms.roomLight={value:light};s.uniforms.roomCenter={value:new T.Vector2(v.x,v.z)};
          s.uniforms.roomTint={value:new T.Color('#'+v.tint)};
          s.vertexShader='varying vec3 venueP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvenueP=position;');
          s.fragmentShader=`uniform sampler2D roomLight;
            uniform vec2 roomCenter;
            uniform vec3 roomTint;
            varying vec3 venueP;
          `+s.fragmentShader.replace('#include <opaque_fragment>',`
            vec2 local=venueP.xz-roomCenter;
            vec3 lightField=texture2D(roomLight,local*.025+.5).rgb;
            float club=1.-smoothstep(-35.,-32.,roomCenter.x);
            club*=step(0.,roomCenter.y);
            float heightReach=smoothstep(.16,1.9,venueP.y);
            vec3 bounce=texture2D(roomLight,local*.025+.5,3.5).rgb;
            lightField=mix(lightField,bounce,.77*heightReach);
            float low=1.-smoothstep(.13,1.78,venueP.y);
            float sky=1.-smoothstep(3.8,4.52,venueP.y);
            vec3 warm=lightField*(.83+.27*low);
            outgoingLight*=mix(vec3(.43)+warm*.73,vec3(.21)+warm*.92,low);
            outgoingLight+=diffuseColor.rgb*warm*.54*(.65+.35*sky);
            vec3 wash=mix(vec3(.07,.16,.85),vec3(1.,.07,.26),.5+.5*sin(local.x*.64+local.y*.17));
            float nearWall=smoothstep(13.,16.6,max(abs(local.x),abs(local.y)));
            outgoingLight+=club*(.45+1.28*nearWall)*(.052+diffuseColor.rgb*1.25)*bounce*(wash+.48)*(.45+.55*heightReach);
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
              outgoingLight+=blur*falloff*(.14*roomTint+.057)*warm*(1.-roughnessFactor);
            }
            #include <opaque_fragment>`);
        }
      }
      const mesh=new T.Mesh(g,material);mesh.receiveShadow=!basic;mesh.castShadow=!basic&&key!=='painting';
      mesh.name=v.id+' / '+key;group.add(mesh)
    }
    layers.clear();return group
  }
  return {box,poster,add,finish}
}
