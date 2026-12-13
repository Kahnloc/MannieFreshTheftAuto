// Offline conversion from wallon's Mercedes Benz 190, CC BY 4.0.
// Source GLB, via Objaverse (unchanged source metadata retained below):
// https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-017/f379fc4d8efb4754abbab933b4c94e3d.glb
// node Tools/mercedes.mjs [path/to/source.glb]
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from '../Match/public/lib/three.js';
import {GLTFLoader} from '../Match/public/lib/GLTFLoader.js';
import {fleet} from '../Match/public/city.mjs';

const bytes=fs.readFileSync(process.argv[2]||'.work/mercedes/wallon-190.glb');
// Face assignments are specific to the topology in this release.
if(createHash('sha256').update(bytes).digest('hex')!=='ebd2b8a69c2e6b2062dec3f9e40d4c6f1e61ac4a21baecc7cdead82c31327689')
  throw Error('Expected the wallon W201 GLB identified above');
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
const {scene,asset}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
scene.updateMatrixWorld(true);
const V=(...args)=>new T.Vector3(...args),vec=a=>V(...a);
const box=new T.Box3().setFromObject(scene,true),origin=box.getCenter(V()),spec=fleet[9];
origin.y=box.min.y;
const fit=new T.Matrix4().makeScale(...V(spec[5],spec[7],spec[6]).divide(box.getSize(V())).toArray())
  .multiply(new T.Matrix4().makeTranslation(...origin.negate().toArray()));
// Material names double as runtime paint, glass and light selectors.
const finishes={
  paint_body:['29323f',.52,.23],glass:['34465b',.52,.115],rubber:['191c22',.06,.76],
  trim_gloss:['171d25',.28,.29],trim_satin:['37404a',.15,.47],chrome:['c2cdd4',.84,.2],
  interior:['29272a',.035,.86],fabric:['4a494c',.08,.69],tire:['181b20',.03,.73],
  rim_machined:['cacdd1',.8,.22],disc:['656666',.71,.37],brake:['635f56',.59,.39],
  alloy:['b6babe',.46,.305],lug:['464a4c',.84,.33],polished:['dae2e7',.63,.165],
  tread:['101012',.026,.87],sidewall:['242627',.028,.59],
  red_lens:['8f1312',.41,.163],amber_lens:['cf590c',.37,.164],disc_highlight:['a5a7a2',.7,.22],prism:['6a7781',.5,.151],
  light_front:['d8e7f3',.45,.16],light_rear:['b72313',.16,.22],lamp_amber:['f88014',.19,.25],
  reflector:['b0b9bd',.6,.22],registration:['d6ddd9',.08,.58],lamp_red:['7d1813',.2,.22]
};
const sections=new Map(),tau=2*Math.PI;
let group='body';
function section(mat){
  const name=group+'_'+mat;
  if(!sections.has(name))sections.set(name,{mat,pos:[],normal:[],uv:[],index:[],keys:new Map()});
  return sections.get(name);
}

function vertex(s,p,n,uv){
  const key=[...p,...n,...uv].map(x=>Math.round(x*1e5)).join(',');
  if(s.keys.has(key))return s.keys.get(key);
  const i=s.keys.size;s.keys.set(key,i);s.pos.push(...p);s.normal.push(...n);s.uv.push(...uv);
  return i;
}
function triangle(mat,a,b,c,normal,uv){
  const s=section(mat);
  for(const [i,p] of [a,b,c].entries())s.index.push(vertex(s,p,normal[i],uv?.[i]||[0,0]));
}
function quad(mat,a,b,c,d,out){
  const n=vec(b).sub(vec(a)).cross(vec(c).sub(vec(a))).normalize();
  if(n.dot(vec(out))<0){[b,d]=[d,b];n.negate()}
  const normals=[n,n,n],t=p=>[.5-p[0]/.462,.5+(p[1]-.629)/.126];
  triangle(mat,a,b,c,normals,mat==='registration'?[t(a),t(b),t(c)]:null);
  triangle(mat,a,c,d,normals,mat==='registration'?[t(a),t(c),t(d)]:null);
}
function add(mat,geometry){
  const ix=geometry.index?.array,n=geometry.attributes.normal,p=geometry.attributes.position;
  const get=(a,i)=>V().fromBufferAttribute(a,ix?ix[i]:i);
  for(let j=0;j<(ix?.length||p.count);j+=3)
    triangle(mat,get(p,j),get(p,j+1),get(p,j+2),[get(n,j),get(n,j+1),get(n,j+2)]);
}
function bar(mat,a,b,r,sides=6){
  const delta=vec(b).sub(vec(a)),mid=vec(b).lerp(vec(a),.5);
  add(mat,new T.CylinderGeometry(r,r,delta.length(),sides,1,true)
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),delta.normalize())).translate(...mid));
}
function line(mat,path,r){for(let i=1;i<path.length;i++)bar(mat,path[i-1],path[i],r)}
function block(mat,xyz,w,h,d,angle=0){
  add(mat,new T.BoxGeometry(w,h,d).rotateX(angle).translate(...xyz));
}

// The series II has a 2665 mm wheelbase and asymmetric front / rear track.
// https://w201-16v-club.de/clubinfo/typenatlas
// https://media.mercedes-benz.com/en/article/25dd00e4-5ef9-4c2f-b12c-55169f795d4d
const tyreRadius=.2159+.245*.4;
const axles=[['F',1.444,.7365,.150],['R',-1.221,.7275,.139]];

// Raised three-spoke inlays on the centre caps, boot lock and bonnet stalk.
function badge(x,y,z,r,face,hub=false){
  const position=(u,v,d)=>hub?[x+d*face,y+v,z+u]:[x+u,y+v,z+d*face];
  const hoop=new T.TorusGeometry(r,.061*r,5,28);
  if(hub)hoop.rotateY(Math.PI/2);
  add('polished',hoop.translate(x,y,z));
  for(let k=0;k<3;k++){
    const pt=(a,b,depth)=>{
      const angle=k*tau/3;
      return position(r*(a*Math.sin(angle)+b*Math.cos(angle)),r*(a*Math.cos(angle)-b*Math.sin(angle)),r*depth);
    };
    const tip=pt(1,0,0),core=pt(0,0,.126),side=pt(.057,.119,0);
    const n=hub?[face,0,0]:[0,0,face];
    quad('polished',core,side,tip,pt(.057,-.119,0),n);
    if(!hub)quad('chrome',core,side,tip,pt(.057,-.119,0),[0,0,-face]);
  }
}

// Remove the draft wing and pixel atlas. Ease the shell into the new wheel
// centres without moving the grille, sill endpoints or either bumper.
const panels=[];
scene.traverse(o=>{if(o.isMesh)panels.push(o)});
function shell(i){
  const node=panels[i],g=node.geometry.clone().applyMatrix4(fit.clone().multiply(node.matrixWorld));
  const ix=g.index.array,p=g.attributes.position,normal=g.attributes.normal;
  const points=Array.from({length:p.count},(_,j)=>{
    const v=V().fromBufferAttribute(p,j),x=Math.abs(v.x);
    const dz=Math.min(Math.abs(v.z-1.48),Math.abs(v.z+1.238));
    const edge=1-T.MathUtils.smoothstep(Math.hypot(dz,v.y-.321),.361,.503);
    v.z+=edge*(v.z>0?-.036:.017);
    v.x+=Math.sign(v.x)*.012*edge*T.MathUtils.smoothstep(x,.745,.796);
    return v;
  });
  const adjacent=new Map(),faces=[];
  const key=v=>v.toArray().map(a=>Math.round(a*5000)).join(',');
  for(let j=0;j<ix.length;j+=3){
    const tri=[points[ix[j]],points[ix[j+1]],points[ix[j+2]]];
    const [a,b,c]=tri,m=a.clone().add(b).add(c).divideScalar(3);
    const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if(!n.lengthSq()||tri.some(p=>p.z<-1.94&&p.y>1.09))continue;
    const x=Math.abs(m.x),t=j/3;
    let mat='paint_body';
    if(i===0){
      if(t>=3090&&t<=4073)mat='fabric';
      else if((t>=2658&&t<=2961)||(x<.64&&m.y<.878&&m.z>-.99&&m.z<.84))mat='interior';
      else if(m.y<.205&&x<.73)mat='rubber';
    }else{
      const front=i===2||i===6;
      if(t>=(front?202:191)&&t<=(front?211:200))mat='trim_gloss';
      else if(front&&t>=218&&t<=237)mat=n.z<-.6?'chrome':'trim_gloss';
      else if(n.x*m.x<-.1||x<.504)mat='interior';
      else if(m.y>.86&&m.z>-.305&&m.z<-.135)mat='trim_gloss';
    }
    for(const p of tri){
      const k=key(p);if(!adjacent.has(k))adjacent.set(k,[]);
      adjacent.get(k).push(n);
    }
    faces.push({tri,mat,n,j});
  }
  for(const {tri,mat,n,j} of faces){
    const normals=tri.map((pt,k)=>{
      if(mat==='fabric'||mat==='interior')return V().fromBufferAttribute(normal,ix[j+k]).normalize();
      const smooth=V();
      for(const v of adjacent.get(key(pt)))if(v.dot(n)>.75)smooth.add(v);
      return smooth.normalize();
    });
    triangle(mat,...tri,normals);
  }
}
for(const i of [0,1,2,6,7])shell(i);

// Fit curved panes to the roof and beltline, with visible weather seals.
for(const s of [1,-1]){
  const wind=s===1;
  const lower=wind?[[0,.919,1.069],[.257,.911,1.047],[.463,.881,1.006],[.65,.846,.934]]:
    [[0,.956,-1.673],[.2,.944,-1.653],[.392,.932,-1.619],[.606,.918,-1.551]];
  const upper=wind?[[0,1.3,.389],[.196,1.296,.378],[.386,1.29,.352],[.522,1.282,.325]]:
    [[0,1.287,-1.12],[.182,1.287,-1.115],[.357,1.287,-1.097],[.514,1.282,-1.06]];
  for(const side of [-1,1]){
    const mirror=([x,y,z])=>[x*side,y,z],lo=lower.map(mirror),hi=upper.map(mirror);
    const normals=lo.map((p,k)=>{
      const tangent=vec(lo[Math.min(3,k+1)]).sub(vec(lo[Math.max(0,k-1)]));
      const normal=tangent.cross(vec(hi[k]).sub(vec(p))).normalize().multiplyScalar(s*side);
      if(k===0){normal.x=0;normal.normalize()}
      return normal;
    });
    for(let k=0;k<3;k++){
      const a=normals[k],b=normals[k+1];
      if(side*s>0){
        triangle('glass',lo[k],lo[k+1],hi[k+1],[a,b,b]);
        triangle('glass',lo[k],hi[k+1],hi[k],[a,b,a]);
      }else{
        triangle('glass',lo[k],hi[k+1],lo[k+1],[a,b,b]);
        triangle('glass',lo[k],hi[k],hi[k+1],[a,a,b]);
      }
    }
    line('rubber',[...lo,...hi.reverse()],.014);
    if(!wind)continue;
    line('trim_gloss',[[.045*side,.93,1.07],[.27*side,.934,1.011],[.566*side,.908,.947]],.009);
  }
  const side=([x,y,z])=>[x*s,y,z],out=[s,.2,0];
  const f=[[.699,.858,-.148],[.704,.838,.807],[.634,1.016,.596],[.549,1.268,.292],[.553,1.27,-.176]].map(side);
  const r=[[.69,.884,-1.187],[.698,.86,-.285],[.552,1.268,-.281],[.552,1.27,-.784],[.63,1.05,-1.034]].map(side);
  quad('trim_gloss',...[ [.707,.827,.58],[.713,.824,.823],[.68,.924,.742],[.639,1.022,.595] ].map(side),out);
  quad('paint_body',...[ [.711,.825,.819],[.657,.837,.947],[.518,1.286,.324],[.544,1.27,.286] ].map(side),out);
  for(const path of [f,r]){
    const mid=path.reduce((a,b)=>a.add(vec(b)),V()).divideScalar(path.length).toArray();
    for(let i=0;i<path.length;i++){
      const a=path[i],b=path[(i+1)%path.length],n=vec(a).sub(vec(mid)).cross(vec(b).sub(vec(mid))).normalize();
      if(n.dot(vec(out))<0)triangle('glass',mid,b,a,[n.negate(),n,n]);
      else triangle('glass',mid,a,b,[n,n,n]);
    }
    line('rubber',[...path,path[0]],.014);
  }
  line('trim_gloss',[[.695,.878,-.778],[.552,1.267,-.781]].map(side),.014);
  line('chrome',[[.74,.876,-1.194],[.74,.858,-.22],[.74,.837,.815]].map(side),.006);
  line('trim_gloss',[[.776,.636,.879],[.776,.641,-.884]].map(side),.013);
  line('trim_satin',[[.78,.242,1.087],[.78,.242,-.864]].map(side),.012);
  block('paint_body',[s*.771,.185,.108],.069,.087,1.96);
  block('trim_gloss',[s*.791,.146,.108],.039,.026,1.96);
  line('trim_gloss',[[.774,.742,-.21],[.778,.488,-.222],[.755,.263,-.222]].map(side),.004);
  // Door seals sit flush to the folded skins. A satin rub strip, a narrow
  // bright insert and returned ends on the rocker distinguish the W201.
  for(const [z,y] of [[-.046,.796],[-.98,.811]]){
    block('trim_gloss',[s*.773,y,z],.019,.043,.175);
    block('trim_satin',[s*.783,y+.009,z],.014,.016,.145);
    block('polished',[s*.79,y+.015,z],.004,.004,.145);
    block('chrome',[s*.786,y,z-.081],.005,.014,.015);
  }
  line('rubber',[[.738,.844,.837],[.774,.707,.88],[.78,.51,.88],[.757,.26,.844]].map(side),.0041);
  line('trim_gloss',[[.734,.86,-1.187],[.762,.752,-1.174],[.791,.686,-1.116]].map(side),.0049);
  line('trim_satin',[[.784,.489,.977],[.789,.489,-.85]].map(side),.022);
  line('polished',[[.786,.509,.971],[.792,.509,-.853]].map(side),.003);
  line('trim_gloss',[[.799,.155,1.1],[.801,.155,-.879]].map(side),.009);
  block('paint_body',[s*.785,.213,.111],.037,.073,1.986);
  for(const z of [-.89,1.11])block('rubber',[s*.778,.192,z],.048,.118,.031);
  quad('chrome',...[ [.698,.865,.69],[.832,.865,.587],[.832,.954,.587],[.698,.954,.699] ].map(side),[0,0,-1]);
  line('rubber',[[.697,.866,.704],[.837,.866,.581],[.837,.955,.581],[.697,.955,.702]].map(side),.0085);
  block('rubber',[s*.775,.696,.981],.016,.039,.096);
  block('lamp_amber',[s*.781,.696,.981],.014,.029,.088);
  // Airfoil endplates taper towards the trailing edge. Broad radiused
  // stanchions attach to both the deep boot plinth and upper aluminium wing.
  const rings=[
    [.903,.536,1.86,2.161,.064],
    [.942,.554,1.894,2.192,.058],
    [.99,.579,1.942,2.204,.037],
    [1.219,.633,2.006,2.241,.025],
    [1.267,.645,2.015,2.253,.027],
    [1.302,.648,2.029,2.257,.021]
  ].map(([y,c,front,rear,t])=>[
    [c-t*.56,y,-front],[c+t*.6,y,-front],[c+t,y,-front-.026],
    [c+t,y,-rear+.02],[c+t*.55,y,-rear],[c-t*.5,y,-rear],[c-t,y,-rear+.017],[c-t,y,-front-.024]
  ].map(side));
  for(let j=1;j<rings.length;j++)for(let k=0;k<8;k++){
    const lo=rings[j-1],hi=rings[j],n=(k+1)%8;
    const outward=[[0,0,1],[s,0,1],[s,0,0],[s,0,-1],[0,0,-1],[-s,0,-1],[-s,0,0],[-s,0,1]][k];
    quad('paint_body',lo[k],lo[n],hi[n],hi[k],outward);
  }
  const cap=rings.at(-1);
  for(let i=1;i<4;i++)quad('paint_body',cap[i-1],cap[i],cap[7-i],cap[8-i],[0,1,0]);
  for(const z of [-2.061,-2.191])add('lug',new T.CylinderGeometry(.008,.008,.006,10).rotateZ(Math.PI/2).translate(s*.672,1.277,z));
  // The rear window visor extends the roof line over the top of the glass.
  const a=[0,1.305,-1.105],b=[.535*s,1.29,-1.072],c=[.553*s,1.191,-1.252],d=[0,1.211,-1.297];
  quad('trim_gloss',a,b,c,d,[0,1,-1]);
  bar('rubber',d,c,.012);
  const shelf=[[.688,.259,2.064],[.76,.249,1.991],[.796,.238,1.782],[.778,.154,1.773],[.766,.146,1.983],[.7,.149,2.08]].map(side);
  quad('paint_body',shelf[0],shelf[1],shelf[4],shelf[5],[s,0,1]);
  quad('paint_body',shelf[1],shelf[2],shelf[3],shelf[4],out);
  line('trim_gloss',[shelf[5],shelf[4],shelf[3]],.016);
  quad('paint_body',...[[.757,.256,-1.552],[.709,.262,-2.054],[.706,.196,-2.061],[.745,.184,-1.543]].map(side),out);
  line('trim_gloss',[[.758,.196,-1.548],[.705,.212,-2.078],[.671,.222,-2.224]].map(side),.012);
}
block('paint_body',[0,1.278,-2.095],1.29,.038,.151,.062);
block('trim_gloss',[0,1.278,-2.205],1.27,.022,.086,-.105);
block('paint_body',[0,1.289,-2.243],1.271,.013,.023,-.25);
block('paint_body',[0,.936,-2.042],1.134,.069,.241,-.04);
block('trim_gloss',[0,.965,-2.173],1.13,.038,.072,.049);
block('lamp_red',[0,.969,-2.212],.347,.013,.012);
bar('polished',[0,.768,2.123],[0,.82,2.099],.009,10);
badge(0,.856,2.099,.041,1);
add('chrome',new T.CylinderGeometry(.023,.029,.009,24).translate(0,.784,2.12));
add('lug',new T.CylinderGeometry(.02,.02,.003,24).translate(0,.789,2.12));
badge(0,.814,-2.205,.048,-1);
add('polished',new T.CylinderGeometry(.011,.011,.036,16).rotateX(Math.PI/2).translate(0,.814,-2.204));
block('tread',[0,.814,-2.223],.003,.009,.003);

// Thin raised chrome type, drawn in the rear panel plane without a decal.
const glyphs={
  '1':[[0,3,1,4,1,0]],'9':[[0,0,1.6,0,2,.4,2,3.6,1.6,4,.4,4,0,3.6,0,2.5,.4,2,2,2]],
  '0':[[.5,0,1.5,0,2,.5,2,3.5,1.5,4,.5,4,0,3.5,0,.5,.5,0]],
  'E':[[2,4,0,4,0,0,2,0],[0,2,1.8,2]],'2':[[0,3.6,.4,4,1.6,4,2,3.6,2,2.9,0,.4,0,0,2,0]],
  '5':[[2,4,0,4,0,2,1.6,2,2,1.6,2,.4,1.6,0,0,0]],
  '6':[[2,4,.5,4,0,3.5,0,.5,.5,0,1.6,0,2,.4,2,1.6,1.6,2,0,2]],
  '-':[[0,1.7,1.6,1.7]],'.':[[0,0,.26,0]],' ':[]
};
function textBadge(label,start){
  for(const char of label){
    for(const path of glyphs[char]){
      const pts=[];
      for(let i=0;i<path.length;i+=2)pts.push([start-path[i]*.009,.794+path[i+1]*.009,-2.195+path[i+1]*.0011]);
      line('polished',pts,.0021);
    }
    start-=char==='.'||char===' '? .012:.028;
  }
}
textBadge('190 E',.541);textBadge('2.5-16',-.406);

// Profile the radiator, light housings and lower valance against the
// sloping nose. Lighting mode selectors remain separate from the chrome.
const grille=(x,y,d=0)=>[x,y,2.224-.305*(y-.51)-.274*x*x+d];
const head=(x,y,d=0)=>[x,y,2.193-.274*(y-.51)-.301*(Math.abs(x)-.346)+d];
const bumper=(x,y,d=0)=>[x,y,2.176+.485*(y-.26)-.191*x*x+d];
function panel(mat,surface,x1,x2,y1,y2,d=0){
  quad(mat,surface(x1,y1,d),surface(x2,y1,d),surface(x2,y2,d),surface(x1,y2,d),[0,0,1]);
}
for(const s of [1,-1]){
  const X=x=>s*x;
  panel('trim_gloss',grille,0,X(.338),.514,.75,.013);
  line('chrome',[grille(0,.515,.018),grille(X(.338),.515,.018),grille(X(.341),.755,.018),grille(0,.775,.018)],.012);
  for(let j=1;j<=8;j++){
    const y=.516+j*.026;
    line(j%2?'trim_satin':'chrome',[grille(0,y,.017),grille(X(.163),y,.017),grille(X(.338),y,.017)],j%2?.005:.003);
  }
  for(let i=1;i<8;i++)bar('trim_satin',grille(X(i*.041),.521,.01),grille(X(i*.041),.744,.01),.0035,4);
  // Fluted rectangular glass surrounds paired bright reflector bowls.
  panel('rubber',head,X(.339),X(.69),.51,.714,.003);
  panel('prism',head,X(.352),X(.622),.528,.697,.007);
  for(const [centre,width] of [[.412,.05],[.547,.068]]){
    for(let i=0;i<20;i++){
      const point=(a,r)=>head(X(centre+width*r*Math.cos(a)),.613+.073*r*Math.sin(a),.012+.003*(1-r));
      const a=i*tau/20,b=(i+1)*tau/20;
      quad(i%2?'reflector':'chrome',point(a,1),point(b,1),point(b,.64),point(a,.64),[0,0,1]);
      quad('light_front',point(a,.645),point(b,.645),point(b,.017),point(a,.017),[0,0,1]);
    }
  }
  for(let j=0;j<26;j++){
    const x=X(.354+.0104*j);
    bar(j%3?'reflector':'prism',head(x,.529,.0167),head(x,.697,.0167),.00136,5);
  }
  panel('lamp_amber',head,X(.622),X(.691),.524,.702,.012);
  line('chrome',[head(X(.349),.515,.012),head(X(.689),.515,.012),head(X(.689),.709,.012),head(X(.349),.709,.012)],.006);
  const corner=(x,y)=>[X(x),y,(x>.738?1.928:2.005)+(.71-y)*.24];
  for(let i=0;i<12;i++){
    const bottom=.522+i*.015,top=bottom+.015;
    let prev=y=>head(X(.689),y,.012);
    const mat=i%3===0?'amber_lens':'lamp_amber';
    for(const x of [.726,.756]){
      quad(mat,prev(bottom),corner(x,bottom),corner(x,top),prev(top),[s,0,.6]);
      prev=y=>corner(x,y);
    }
    bar('amber_lens',head(X(.624),bottom,.015),head(X(.688),bottom,.015),.0023,5);
  }
  line('trim_gloss',[corner(.756,.521),corner(.756,.704),corner(.726,.704),head(X(.692),.706,.015)],.006);
  // Wiper pivot, blade and arm sit forward of the prismatic lens.
  line('trim_gloss',[head(X(.57),.491,.019),head(X(.537),.555,.026),head(X(.406),.543,.026)],.005);
  bar('rubber',head(X(.37),.54,.026),head(X(.562),.54,.026),.0064);
  panel('rubber',bumper,0,X(.36),.266,.377,.019);
  for(const y of [.292,.319,.346])bar('trim_satin',bumper(0,y,.018),bumper(X(.36),y,.018),.006);
  panel('trim_gloss',bumper,X(.432),X(.644),.264,.378,.012);
  panel('reflector',bumper,X(.451),X(.62),.28,.362,.017);
  panel('light_front',bumper,X(.46),X(.608),.295,.35,.02);
  const skirt=[[0,2.175],[.35,2.14],[.718,2.045],[.786,1.91]];
  for(let i=1;i<skirt.length;i++){
    const [x0,z0]=skirt[i-1],[x1,z1]=skirt[i];
    quad('paint_body',[X(x0),.17,z0+.034],[X(x1),.17,z1+.034],[X(x1),.253,z1],[X(x0),.253,z0],[s*.3,0,1]);
  }
  line('trim_gloss',skirt.map(([x,z])=>[X(x),.173,z+.034]),.018);
  line('trim_gloss',[[0,.45,2.259],[X(.326),.45,2.24],[X(.71),.45,2.129],[X(.767),.45,2.049]],.014);
  line('trim_gloss',[[X(.348),.75,2.1],[X(.434),.82,1.554],[X(.448),.88,1.047]],.004);
  // The ribbed lens wraps around the quarter panel. Running lights and
  // stop lamps remain separate channels for the live brake shader.
  block('rubber',[X(.498),.637,-2.195],.334,.242,.03);
  const cornerTail=(u,v,y)=>[X(u),y,-v];
  for(let k=0;k<8;k++){
    const y=.528+.0276*k;
    const base=k<3?'light_rear':'lamp_red';
    const segments=[[.334,2.219],[.398,2.219],[.561,2.219],[.647,2.215],[.679,2.202],[.694,2.173],[.706,2.004]];
    const pt=(i,t,lip)=>cornerTail(segments[i][0]+Math.max(0,i-3)*lip*.28,segments[i][1]+lip,y+t);
    for(let i=1;i<segments.length;i++){
      const amber=k>4&&i>=3,reverse=k>2&&k<5&&i===1;
      const bright=amber?'lamp_amber':reverse?'reflector':i>=4?'lamp_red':base;
      const dark=amber?'amber_lens':reverse?'prism':'red_lens';
      const facing=[s*.7,0,-1];
      quad(dark,pt(i-1,0,0),pt(i,0,0),pt(i,.008,.007),pt(i-1,.008,.007),facing);
      quad(bright,pt(i-1,.008,.007),pt(i,.008,.007),pt(i,.023,.006),pt(i-1,.023,.006),facing);
      quad(dark,pt(i-1,.023,.006),pt(i,.023,.006),pt(i,.0275,0),pt(i-1,.0275,0),facing);
    }
  }
  line('rubber',[[X(.702),.75,-2.007],[X(.688),.75,-2.182],[X(.667),.75,-2.207],[X(.329),.75,-2.217]],.005);
  line('trim_gloss',[[0,.44,-2.259],[X(.68),.44,-2.259],[X(.717),.44,-2.209],[X(.724),.44,-1.954]],.016);
  line('trim_satin',[[0,.485,-2.269],[X(.676),.485,-2.269],[X(.72),.485,-2.206],[X(.725),.485,-1.952]],.005);
  const apron=[[0,-2.24],[.645,-2.24],[.699,-2.217],[.724,-2.125],[.758,-1.565]];
  const point=(i,h,d)=>[X(apron[i][0]+(i>.5?d:0)),h,apron[i][1]-d];
  for(let i=1;i<apron.length;i++)for(const [a,b,m,n,mat] of [
    [.194,.218,.004,.014,'trim_gloss'],[.218,.261,.014,.007,'paint_body'],[.261,.345,.007,-.011,'paint_body']
  ]){
    quad(mat,point(i-1,a,m),point(i,a,m),point(i,b,n),point(i-1,b,n),[s*.7,0,-1]);
  }
  line('rubber',[ [X(.319),.53,-2.205],[X(.319),.76,-2.205],[X(.524),.77,-2.193],[X(.649),.78,-2.184] ],.0037);
}
bar('chrome',grille(0,.517,.021),grille(0,.775,.021),.009);
quad('registration',[.231,.566,-2.2],[-.231,.566,-2.2],[-.231,.692,-2.188],[.231,.692,-2.188],[0,0,-1]);
block('trim_gloss',[0,.752,-2.201],.612,.015,.023);
for(const x of [.41,.499]){
  add('chrome',new T.CylinderGeometry(.041,.041,.145,16,1,true).rotateX(Math.PI/2).translate(x,.247,-2.199));
  add('rubber',new T.CircleGeometry(.037,16).rotateY(Math.PI).translate(x,.247,-2.261));
  add('chrome',new T.TorusGeometry(.038,.004,5,16).translate(x,.247,-2.271));
}

// Profile the flared arch in radial sections so the highlights follow the
// curved shoulder. The inner black return hides the cut edge at full lock.
function fender(side,z,front){
  const radial=(a,r,d)=>[side*d,tyreRadius+r*Math.cos(a),z+Math.sin(a)*r];
  const lip=[[.324,.789],[.326,.846],[.332,.856],[.349,.853],[.382,.815],[.391,.793],[.402,.751],[.408,.708]];
  for(let j=1;j<lip.length;j++){
    const band=(angle,index)=>{
      const [r,d]=lip[index],s=Math.sin(angle),c=Math.cos(angle);
      const taper=(front?.003:.012)+Math.max(0,-c)*.065;
      const p=radial(angle,r,d-taper);
      // Back arch meets the rear bumper at the return.
      if(!front&&s<0&&c<0)p[1]=Math.max(.236,p[1]);
      return p;
    };
    const segment=36;
    for(let i=0;i<segment;i++){
      const a=(i/segment-.5)*4.01,b=((i+1)/segment-.5)*4.01,mid=(a+b)/2;
      const outward=[side,(j<2?-1:1)*Math.cos(mid),(j<2?-1:1)*Math.sin(mid)];
      const x=band(a,j-1),y=band(a,j),u=band(b,j),v=band(b,j-1);
      const A=vec(y).sub(vec(x)).cross(vec(u).sub(vec(x))).normalize();
      if(!A.lengthSq())continue;

      const radialSign=Math.cos(mid)*A.y+Math.sin(mid)*A.z<0?-1:1;
      const n=t=>V(A.x,radialSign*Math.cos(t)*Math.hypot(A.y,A.z),radialSign*Math.sin(t)*Math.hypot(A.y,A.z));
      const mat=j===1?'trim_gloss':'paint_body';
      if(A.dot(vec(outward))<0){
        const l=n(a).negate(),r=n(b).negate();
        triangle(mat,x,u,y,[l,r,l]);triangle(mat,x,v,u,[l,r,r]);
      }else{
        triangle(mat,x,y,u,[n(a),n(a),n(b)]);triangle(mat,x,u,v,[n(a),n(b),n(b)]);
      }
    }
  }
}

for(const side of [1,-1])for(const [axle,z,halfTrack,discRadius] of axles){
  const x=halfTrack*side,y=tyreRadius,front=axle==='F';
  group='body';fender(side,z,front);
  // The calliper stays stationary. Smaller rear discs and front vent
  // recesses follow https://www.projectbenz.com/en/w201/technical/
  const dz=front?-1:1;
  for(let j=-2;j<=2;j++){
    const t=j*.18;
    add('brake',new T.BoxGeometry(.034,.039,.047).rotateX(-t*dz)
      .translate(x+.064*side,y+Math.sin(t)*discRadius,z+dz*Math.cos(t)*(discRadius-.008)));
  }
  block('lug',[x+.084*side,y,z+dz*(discRadius-.009)],.009,.085,.025);
  group='wheel_'+axle+(side>0?'L':'R');
  const profile=(mat,path,segments=48)=>{
    const g=new T.LatheGeometry(path.map(([depth,r])=>new T.Vector2(r,depth)),segments);
    add(mat,g.rotateZ(-side*Math.PI/2).translate(x,y,z));
  };
  const tread=[[-.105,.213],[-.117,.235],[-.1225,.258],[-.117,.291],[-.11,.305],[-.098,.312],[-.087,y]];
  for(const centre of [-.061,-.021,.021,.061]){
    tread.push([centre-.005,y],[centre-.003,y-.006],[centre+.003,y-.006],[centre+.005,y]);
  }
  tread.push(...tread.slice(0,7).reverse().map(([d,r])=>[-d,r]));
  profile('tire',tread);
  profile('sidewall',[[.1185,.239],[.1224,.244],[.1214,.249]]);
  profile('sidewall',[[.120,.27],[.122,.273],[.12,.277]]);
  profile('rim_machined',[[-.111,.215],[.091,.217],[.112,.226],[.116,.221],[.116,.215],[.11,.207],[.093,.202],[.074,.191]]);
  profile('disc',[[.022,.002],[.023,discRadius],[.045,discRadius],[.046,.002]],36);
  profile('lug',[[.047,.085],[.057,.079],[.057,.043]],32);
  for(const r of [.097,.112,discRadius-.008])profile('disc_highlight',[[.0465,r+.002],[.0466,r]],40);
  if(front)for(let j=0;j<24;j++){
    const t=j*tau/24;
    add('lug',new T.BoxGeometry(.012,.008,.006).rotateX(t)
      .translate(x+side*.033,y-Math.sin(t)*discRadius,z+Math.cos(t)*discRadius));
  }
  // Broad, gently dished six-spoke monoblocks. Their flared outer ends and
  // rolled faces meet both the rim lip and the recessed wheel centre.
  profile('alloy',[[.054,.078],[.092,.082],[.096,.075],[.092,.067],[.092,.036],[.09,.034],[.09,.001]],36);
  for(let i=0;i<6;i++){
    const a=i*tau/6,point=(r,w,d)=>[x+side*d,y+Math.cos(a)*r-Math.sin(a)*w,z+Math.sin(a)*r+Math.cos(a)*w];
    const rows=[[.064,.04,.094],[.093,.039,.104],[.128,.037,.112],[.164,.04,.116],[.186,.05,.114],[.201,.066,.107]];
    const row=([r,w,d])=>[point(r,-w,.073),point(r,-w,d-.012),point(r,-w+.004,d-.004),
      point(r,-w+.011,d),point(r,w-.011,d),point(r,w-.004,d-.004),point(r,w,d-.012),point(r,w,.073)];
    for(let j=1;j<rows.length;j++){
      const lo=row(rows[j-1]),hi=row(rows[j]);
      for(let k=1;k<lo.length;k++){
        const direction=(k-4)*.5;
        quad('alloy',lo[k-1],lo[k],hi[k],hi[k-1],[side*.5,-Math.sin(a)*direction,Math.cos(a)*direction]);
      }
    }
  }
  for(let i=0;i<5;i++){
    const a=i*tau/5,Y=y+.056*Math.sin(a),Z=z+.056*Math.cos(a);
    add('tread',new T.CylinderGeometry(.012,.012,.012,12).rotateZ(Math.PI/2).translate(x+.092*side,Y,Z));
    add('disc_highlight',new T.CylinderGeometry(.007,.007,.014,6).rotateZ(Math.PI/2).translate(x+.095*side,Y,Z));
  }
  profile('trim_gloss',[[.088,.037],[.097,.032],[.097,.001]],28);
  profile('polished',[[.091,.038],[.098,.036],[.097,.033]],28);
  badge(x+side*.0985,y,z,.0285,side,true);
}

// Keep the author and license attached to the asset when it is copied.
const doc={asset:{version:'2.0',extras:{...asset.extras,changes:'Breakline: revised shell, airfoils, arches, badge details, PBR materials, glazing, wheels, brakes, trim, lighting and grille.'}},
  scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],buffers:[{byteLength:0}],bufferViews:[],accessors:[]};
const bin=[];
const align=(b,pad=0)=>Buffer.concat([b,Buffer.alloc((-b.length)&3,pad)]);
function write(a,type,extra={}){
  const b=Buffer.from(a.buffer),block=align(b),entry=doc.buffers[0],index=type==='SCALAR';
  const view=doc.bufferViews.push({buffer:0,byteOffset:entry.byteLength,byteLength:b.length,target:index?34963:34962})-1;
  bin.push(block);entry.byteLength+=block.length;
  return doc.accessors.push({bufferView:view,componentType:index?5123:5126,count:a.length/(index?1:type==='VEC2'?2:3),type,...extra})-1;
}
for(const [name,[rgb,metallicFactor,roughnessFactor]] of Object.entries(finishes))
  doc.materials.push({name,pbrMetallicRoughness:{baseColorFactor:[...new T.Color('#'+rgb).toArray(),1],metallicFactor,roughnessFactor}});
let total=0;
for(const [name,s] of sections){
  const material=Object.keys(finishes).indexOf(s.mat);
  if(material<0||s.keys.size>=65536||!s.pos.every(Number.isFinite)||!s.normal.every(Number.isFinite))
    throw Error('Invalid part '+name);
  const positions=Float32Array.from(s.pos),bounds=new T.Box3().setFromArray(positions);
  const attributes={POSITION:write(positions,'VEC3',{min:bounds.min.toArray(),max:bounds.max.toArray()}),
    NORMAL:write(Float32Array.from(s.normal),'VEC3')};
  if(s.mat==='registration')attributes.TEXCOORD_0=write(Float32Array.from(s.uv),'VEC2');
  const mesh=doc.meshes.push({name,primitives:[{attributes,material,indices:write(Uint16Array.from(s.index),'SCALAR')}]})-1;
  doc.scenes[0].nodes.push(doc.nodes.push({mesh,name})-1);
  total+=s.index.length/3;
}
const json=align(Buffer.from(JSON.stringify(doc)),32),data=Buffer.concat(bin);
const ints=(...v)=>Buffer.from(new Uint32Array(v).buffer);
const output=Buffer.concat([ints(0x46546c67,2,28+json.length+data.length,json.length,0x4e4f534a),json,ints(data.length,0x004e4942),data]);
fs.writeFileSync('Match/public/art/motor9.glb',output);
console.log('190 E:',total,'triangles,',doc.meshes.length,'sections,',output.length,'bytes');



