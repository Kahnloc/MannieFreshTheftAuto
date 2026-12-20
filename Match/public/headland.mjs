import * as T from './lib/three.js';
import {mergeGeometries} from './lib/BufferGeometryUtils.js';
import {rng} from './city.mjs';
import {crossingMesh,crossingMaterial} from './causeway.mjs';
import {launchMesh,course} from './launch.mjs';
import {shoreBounce} from './east-bay.mjs';
import {quayGrass} from './estuary.mjs';
import {outerRooms} from './outer-bank.mjs';

// A sheltered bathing beach on the seaward side of the western causeway.
// Metres in the shared city frame. The same two overlapping shoals control
// the seabed, planting setbacks and water colour in both clients.
export function shoreDistance(x,z){
  const u=x+238,v=z-1270;
  const a=34*(Math.hypot((u*.8+v*.6)/79,(v*.8-u*.6)/34)-1);
  const b=47*(Math.hypot((x+164)/88,(z-1304)/47)-1);
  return Math.min(a,b)-Math.max(0,16-Math.abs(a-b))**2/64
}
function edge(x,z){
  return shoreDistance(x,z)+1.25*Math.sin(x*.14+z*.13)+.66*Math.sin(x*.39-z*.15)+.42*Math.cos(z*.75)
}
export function bank(x,z){
  const d=edge(x,z);
  // Continue the same gentle grade below the water. Hold the sand above
  // the tide at the club, with no steep lip along the exposed edge.
  const run=T.MathUtils.clamp(-d/21,-1,1);
  return -.32+1.62*run*(1.29-.29*run*run)+
    (.091*Math.sin(x*.14+z*.36)+.056*Math.sin(z*.16-x*.42))*T.MathUtils.smoothstep(-d,7,21)
}

// Keep the crown line broken on either side of the bar. A gap behind the
// ridge allows a glimpse of water from underneath the eaves.
function thicket(x){
  const opening=1-T.MathUtils.smoothstep(Math.abs(x+142),5,22);
  return 1299+12*(1-T.MathUtils.smoothstep(x,-211,-186))+
    3.8*Math.sin(x*.213)+2.12*Math.cos(x*.47)-10*opening
}
export function strandTrees(){
  const rand=rng(9103),rows=[];
  function plant(x,z,palm,s,y=bank(x,z)){
    rows.push([palm?'palm':'oak',x,y-.14,z,rand()*6.28,s]);
  }
  // Leave the deck, boardwalk, sun beds and paths unobstructed.
  for(let i=0;i<3500&&rows.length<219;i++){
    const x=-294+rand()*213,z=1246+rand()*90;
    if(edge(x,z)>-7||x<-243&&z<1255)continue;
    if(z>thicket(x)||x>-160&&x<-124&&z>1300)continue;
    if(Math.abs(z-1296)<2.3&&x<-121)continue;
    const patch=.5+.29*Math.cos(x*.25+z*.07)+.21*Math.sin(z*.31-x*.09);
    if(rows.some(([,u,,v])=>(x-u)**2+(z-v)**2<(5.76-patch*2.3)**2))continue;
    const palm=rand()<.17+.3*patch;
    const scale=palm?.77+rand()*.72+.38*patch:.52+patch**2*.77+rand()*.44;
    plant(x,z,palm,scale)
  }
  for(const [x,z] of [[-191,1310],[-187,1308],[-177,1310],[-166,1303],[-158,1305],[-126,1309],[-119,1307],[-111,1311],[-188,1333],[-185,1337],[-128,1332],[-115,1328],[-200,1317]]){
    plant(x,z,true,.82+rand()*.98)
  }
  // A mixed grove landward of the marina breaks up the long sand strip.
  for(let i=0;i<29;i++){
    const x=-490+i*34.6+rand()*7;
    for(let j=0;j<7;j++)plant(x+rand()*21,1003+rand()*8,j%3===1,.63+rand()*.57,-.29)
  }
  return rows
}

// Loose groups beside the grove with a clear path down from the steps.
// One layout drives the furniture, its bearings and baked ground shade.
export function beachStations(){
  const rand=rng(7241),seats=[];
  const trees=strandTrees().filter(t=>t[3]>1307);
  for(const [u,v,w,d,bearing] of [[-178,1328,18,10,-.4],[-157,1332,9,9,-.09],
      [-123,1326,11,12,.29],[-207,1321,11,7,-.53],[-108,1320,6,8,.56]]){
    for(let i=0;i<106;i++){
      const x=u+(rand()-.5)*w*2,z=v+(rand()-.5)*d*2;
      if(edge(x,z)>-11||Math.abs(x+142)<5.5||Math.abs(x+142)<16&&z<1322)continue;
      if(trees.some(([,a,,b])=>(x-a)**2+(z-b)**2<11))continue;
      if(seats.some(s=>(x-s.x)**2+(z-s.z)**2<25))continue;
      const cabana=z<1326&&seats.length%3===0;
      seats.push({x,z,yaw:bearing+(rand()-.5)*.79,open:rand()>.19||cabana,cabana,
        tone:[0xc69a62,0x397a80,0xe1c6a2,0xc97e63,0x577993][Math.floor(rand()*5)]});
      if(seats.length>=34)return seats
    }
  }
  return seats
}
function bankGeometry(seats){
  const points=[],colors=[],uv=[],idx=[];
  const cells=168,rows=112,pitch=1.55;
  const dry=new T.Color(0xe2d6c0),wet=new T.Color(0xb1a48b),grass=new T.Color(0x364c21);
  const canopy=strandTrees().filter(t=>t[3]>1200);
  for(let j=0;j<=rows;j++)for(let i=0;i<=cells;i++){
    const x=-320+i*pitch,z=1196+j*pitch,y=bank(x,z);
    points.push(x,y,z);uv.push(x*.18,z*.18);
    const patch=2*Math.sin(x*.21)+Math.sin(z*.42);
    const cover=T.MathUtils.smoothstep(-edge(x,z)+patch,6,13)*
      (1-T.MathUtils.smoothstep(z+patch-thicket(x),-3,6));
    const tone=wet.clone().lerp(dry,T.MathUtils.smoothstep(y,-.27,.43)).lerp(grass,cover)
      .multiplyScalar(.89+.07*Math.sin(x*.15+z*.18)+.04*Math.cos(z*.24));
    // Bake diffuse sky occlusion into the shared terrain, including where
    // the camera is too far away for the real-time shadow map.
    let shade=0;
    for(const [tag,u,,v,,s] of canopy){
      const r=(tag==='oak'?6.5:4.6)*s;
      const d=(x-u)**2+(z-v)**2;
      if(d<r*r)shade+=(1-d/(r*r))**2*(tag==='oak'?.93:.52)
    }
    shade+=1.8*(1-T.MathUtils.smoothstep(Math.max(Math.abs(x+142)-14,Math.abs(z-1310)-7),0,3.7));
    for(const s of seats){
      const r=(x-s.x)**2+(z-s.z-.57)**2;
      if(r<12)shade+=(s.cabana?4.5:s.open?2.1:.82)*(1-r/12)**2
    }
    tone.multiplyScalar(.16+.84/(1+shade));
    colors.push(...tone.toArray());
    if(i<cells&&j<rows&&edge(x,z)<6){
      const a=j*(cells+1)+i,b=a+cells+1;
      idx.push(a,b,a+1,a+1,b,b+1)
    }
  }
  const g=new T.BufferGeometry();
  for(const [name,a,k] of [['position',points,3],['uv',uv,2],['color',colors,3]])
    g.setAttribute(name,new T.Float32BufferAttribute(a,k));
  g.setIndex(idx);g.computeVertexNormals();return g
}

// One merged section for the timber deck, canvas, rockwork and sun beds.
// All palette entries are authored in sRGB and sent to both renderers in linear space.
function beachClub(seats){
  const parts=[],rand=rng(7241);
  const ivory=0xf0e4cd,wood=0x543e32,slate=0x344447,reed=0x91745a;
  function add(g,tone,x,y,z,yaw=0,pitch=0,roll=0){
    const n=g.attributes.position.count,a=new Float32Array(n*3),c=new T.Color(tone);
    for(let i=0;i<n;i++){
      c.toArray(a,3*i);
      if(g.userData.tint)for(let j=0;j<3;j++)a[3*i+j]*=g.userData.tint[i]
    }
    g.setAttribute('color',new T.BufferAttribute(a,3));
    if(!g.index)g.setIndex(Array.from({length:n},(_,i)=>i));
    parts.push(g.rotateZ(roll).rotateX(pitch).rotateY(yaw).translate(x,y,z))
  }
  // Two-sided surfaces share a draw call. Mark only timber with a reserved
  // UV range. Grain follows each piece in local metres, even on the rafters.
  function board(g,offset){
    const {position:p,normal:n,uv}=g.attributes;
    for(let i=0;i<p.count;i++){
      const side=Math.abs(n.getX(i))>.8,top=Math.abs(n.getY(i))>.8;
      const u=side?p.getZ(i):p.getX(i),v=top?p.getZ(i):p.getY(i);
      uv.setXY(i,40+u*.36+offset,v*.61+offset)
    }
    return g
  }
  function box(x,y,z,w,h,d,tone,yaw=0,pitch=0,roll=0){
    const g=new T.BoxGeometry(w,h,d);
    if(tone===wood||tone===reed)board(g,Math.sin(x+z));
    add(g,tone,x,y,z,yaw,pitch,roll)
  }
  // Thin reeds and stretch canvas use folded open sheets. The lower edge
  // gets a darker tint where the cloth turns away from the sky.
  function sheet(rows,tone,x,y,z,yaw=0,pitch=0){
    const g=new T.PlaneGeometry(1,1,1,rows.length-1);
    const tint=g.userData.tint=[];
    rows.forEach(([u,v,w,half,k],i)=>{
      g.attributes.position.setXYZ(2*i,u-half,v,w);
      g.attributes.position.setXYZ(2*i+1,u+half,v,w);
      tint.push(k,k)
    });
    g.computeVertexNormals();add(g,tone,x,y,z,yaw,pitch)
  }
  const cx=-142,cz=1310;
  const decor=rng(1274);
  box(cx,1.48,cz,29,.53,16,wood);
  for(let s of [-1,1]){
    box(cx,4.98,cz+s*6.8,29,.4,.34,wood);
    box(cx,5.93,cz+s*4.3,31,.36,9.35,reed,0,s*.285);
    box(cx,4.52,cz+s*8.74,31,.41,.2,wood);
    box(cx,4.41,cz+s*8.86,31,.095,.07,0x9a744d);
    for(let i=-3;i<=3;i++){
      const x=cx+i*4.53;
      box(x,3.42,cz+s*6.8,.37,3.55,.37,wood);
      if(s>0)box(x,4.97,cz,.32,.27,13.86,wood);
      for(const t of [-1,1])if(Math.abs(i+t)<=3)
        box(x+t*.57,4.41,cz+s*6.8,.17,1.34,.17,wood,0,0,-t*.78);
      box(x,2.16,cz+s*6.8,.43,.74,.43,0x342a24);
      box(x,2.57,cz+s*6.8,.418,.061,.418,0xb49257)
    }
    // Fluted thatch courses with an irregular drip edge.
    for(let i=-61;i<=61;i++){
      const tint=.74+.31*decor(),length=4.61+.15*decor();
      sheet([[0,0,-4.65,.124,tint],[0,.012,length-.27,.124,tint],[0,-.055,length,.124,tint*.59]],
        i%5?0x9c7e5d:0x826348,cx+i*.251,6.13,cz+s*4.3,s>0?0:Math.PI,.285)
    }
    for(const i of [-2,-1,1,2]){
      const x=cx+i*4.96,z=cz+s*3.77;
      box(x,2.47,z,1.87,.104,1.12,reed);
      box(x,2.1,z,.25,.72,.25,slate);
      box(x,1.8,z,.86,.093,.58,slate);
      for(const side of [-1,1]){
        const u=x+side*1.16;
        for(const foot of [-1,1])box(u,1.96,z+foot*.25,.43,.44,.066,wood);
        box(u,2.19,z,.58,.11,.59,0x50766b);
        box(u+side*.268,2.48,z,.083,.52,.59,0x41605a,0,0,-side*.17);
        box(x+side*.55,2.531,z,.48,.012,.37,ivory)
      }
      add(new T.CylinderGeometry(.073,.098,.2,7),0x51857c,x,2.62,z);
      add(new T.CylinderGeometry(.016,.016,1.18,5,1,true),wood,x,4.72,z);
      add(new T.CylinderGeometry(.14,.39,.39,10,1,true),0xc48b4a,x,3.96,z);
      const lamp=new T.CylinderGeometry(.28,.21,.116,8);
      lamp.attributes.uv.array.forEach((v,i,a)=>{if(!(i%2))a[i]=80+v});
      add(lamp,0xffe7b0,x,3.78,z)
    }
  }
  box(cx,7.43,cz,31,.36,.61,wood);
  // Back bar, recessed shelving and a brass foot rail, visible from shore.
  box(cx,2.3,cz,20,1.12,1.43,wood);
  box(cx,2.94,cz,20.39,.14,1.86,ivory);
  box(cx,2.03,cz+1,20,.055,.055,0xc39d57);
  for(let i=-1;i<=1;i++){
    const x=cx+6.27*i;
    box(x,3.81,cz-.66,5.9,1.67,.18,0x193937);
    for(const t of [-1,1])box(x+t*2.9,3.79,cz-.51,.16,1.69,.49,reed);
    for(let j=0;j<3;j++){
      const y=3.09+j*.51;
      box(x,y,cz-.44,5.8,.089,.54,reed);
      for(let k=-1;k<=1;k++){
        const start=x+k*1.73+.48*(decor()-.5);
        const count=decor()<.36?1:2;
        for(let l=0;l<count;l++){
          const h=.23+.183*decor(),r=.053+.031*decor();
          const bottle=new T.LatheGeometry([[r,0],[r,h*.65],[r*.35,h*.8],[r*.35,h]]
            .map(([w,t])=>new T.Vector2(w,t)),4);
          const {uv}=bottle.attributes;
          for(let n=0;n<uv.count;n++)uv.setX(n,88+uv.getX(n));
          add(bottle,[0x76ae74,0xd19855,0x55a4b6,0xbd562d][Math.floor(decor()*4)],
            start+l*.22,y+.044,cz-.343,decor()*2)
        }
      }
    }
    for(const side of [-1,1]){
      const u=x+side*1.46;
      add(new T.CylinderGeometry(.246,.25,.125,8),0x966137,u,2.48,cz+1.49);
      box(u,2.07,cz+1.49,.093,.692,.093,slate);
      box(u,1.781,cz+1.49,.42,.069,.42,slate)
    }
  }
  for(let j=0;j<3;j++)box(cx,1.63-j*.145,cz+8.4+j*.49,8,.21,.64,reed);
  // A timber walk fades into the sand. Match the local grade at every end.
  for(let j=0;j<24;j++){
    const z=cz+9.91+j*.37,y=bank(cx,z);
    box(cx,y+.057,z,3.54+decor()*.06,.159,.349,reed);
    if(j%6===0)for(const side of [-1,1])box(cx+1.86*side,y+.46,z,.16,1.03,.16,wood)
  }
  box(-185,1.43,1296,128,.33,3.32,reed);
  box(cx,1.5,1300,4,.4,8,reed);
  for(let i=0;i<22;i++)for(const s of [-1,1])box(-247+i*5.95,1.98,1296+s*1.56,.19,1.4,.19,wood);
  for(const {x,z,yaw,open,tone,cabana} of seats){
    const y=bank(x,z),rise=2.57+.34*rand();
    if(cabana){
      const post=(u,v)=>[x+u*Math.cos(yaw)+v*Math.sin(yaw),z-u*Math.sin(yaw)+v*Math.cos(yaw)];
      for(const s of [-1,1])for(const t of [-1,1]){
        const [a,b]=post(s*1.61,t*1.36+.45);
        box(a,y+1.06,b,.096,2.86,.096,wood,yaw);
        sheet([[0,2.44,0,.49,.78],[s*.04,1.72,.055,.29,.94],[s*.082,.96,.11,.096,.52],
          [s*.05,.31,.09,.31,.86],[s*.025,.13,.16,.36,.64]],ivory,a,y,b,yaw+t*.4);
        box(a,y+.96,b,.385,.109,.31,tone,yaw)
      }
      sheet([[0,2.29,-1.1,1.82,.46],[0,2.56,-1.09,1.82,.94],[0,2.78,.45,1.82,1],
        [0,2.56,1.99,1.82,.91],[0,2.29,2,1.82,.54]],ivory,x,y,z,yaw);
      const [a,b]=post(0,2.015);
      box(a,y+2.36,b,3.64,.087,.027,tone,yaw)
    }else{
      add(new T.CylinderGeometry(.051,.065,rise+.26,6,1,true),wood,x,y+rise*.5-.13,z);
      if(open){
        const shade=rand()>.47?tone:0xe4dac9;
        for(let i=0;i<10;i++){
          const a=i*Math.PI/5+yaw;
          const panel=new T.LatheGeometry([[.05,.39],[1.16,.16],[1.95,-.23],[1.96,-.43]]
            .map(([r,h])=>new T.Vector2(r,h)),2,a,Math.PI/5);
          const p=panel.attributes.position;
          for(let j=5;j<=7;j++)p.setY(j,p.getY(j)-(j===7?.11:.047));
          panel.computeVertexNormals();
          add(panel,i%2?ivory:shade,x,y+rise-.39,z)
        }
      }else add(new T.CylinderGeometry(.09,.29,1.71,8),tone,x,y+rise-.81,z);
    }
    for(const s of [-1,1]){
      const turn=yaw+(rand()-.5)*.47,offset=.68+rand()*.47;
      const u=x+s*Math.cos(yaw)+offset*Math.sin(yaw),v=z-s*Math.sin(yaw)+offset*Math.cos(yaw);
      const h=bank(u,v),lean=.14+rand()*.68;
      const bed=(dz,dy,w,thick,length,col,tilt=0)=>box(u+Math.sin(turn)*dz,h+dy,v+Math.cos(turn)*dz,
        w,thick,length,col,turn,tilt);
      for(const t of [-.71,.71])sheet([[0,.33,t,.384,.74],[0,-.18,t,.384,.39]],wood,u,h,v,turn);
      bed(0,.34,.9,.125,2.14,reed);
      bed(.4,.47,.86,.15,1.31,ivory);
      bed(-.25-.41*Math.cos(lean),.47+.41*Math.sin(lean),.86,.16,.82,ivory,lean);
      if(rand()>.33){
        const t=.4+rand()*.37;
        sheet([[0,.556,t-.26,.402,1],[0,.556,t+.26,.402,1]],rand()>.28?tone:0xbf6643,u,h,v,turn)
      }
    }
  }
  // Fan palms at the steps. Arc each blade down toward a narrow tip.
  for(const dx of [-12.8,-4.8,4.8,12.8]){
    const x=cx+dx,z=cz+8.87,y=bank(x,z);
    add(new T.CylinderGeometry(.59,.4,.79,9),0x905134,x,y+.34,z);
    add(new T.CylinderGeometry(.61,.61,.123,9,1,true),0xaf7955,x,y+.71,z);
    for(let i=0;i<18;i++){
      const h=.84+.76*decor(),r=.4+decor()*.73;
      sheet([[0,.64,0,.018,.29],[0,.55+h*.76,r*.4,.12,.65],[0,.57+h*.92,r*.72,.086,1],
        [0,.47+h*.78,r,.004,.79]],i%3?0x607735:0x94a143,x,y,z,i*2.4)
    }
  }
  // Exposed limestone along the western breakwater and the eastern point.
  for(let i=0;i<900;i++){
    const x=-305+rand()*235,z=1230+rand()*127;
    if(Math.abs(edge(x,z))>3.8||z>1308&&x>-217&&x<-106||z<1245)continue;
    const s=.54+rand()*1.98,g=new T.DodecahedronGeometry(1);
    const p=g.attributes.position,tint=g.userData.tint=[];
    for(let j=0;j<p.count;j++){
      const u=p.getX(j),v=p.getY(j),w=p.getZ(j);
      const erosion=.83+.2*Math.cos(7*u+4*w+v*3+i);
      p.setXYZ(j,u*erosion+.24*v,v*erosion,w*erosion);
      tint.push(.38+.54*(v*.5+.5)+.12*Math.sin(7*w+3*u))
    }
    g.computeVertexNormals();
    add(g.scale(s,.42*s,s*.72),[0x797567,0xb4a687,0x605f55,0x888274][i%4],
      x,bank(x,z)-.12,z,rand()*6,.29*rand(),.31*rand())
  }
  return mergeGeometries(parts)
}
export function strandMeshes(){
  const seats=beachStations();
  return [['shoal',bankGeometry(seats)],['strandClub',beachClub(seats)],['spanCars',crossingMesh()],['launch',launchMesh()]]
}
export function headland(scene,maps,parts=strandMeshes()){
  let boat;
  for(const [name,g] of parts){
    const props=name==='shoal'?{map:maps.sand[0],normalMap:maps.sand[1],roughnessMap:maps.sand[2]}:{side:T.DoubleSide};
    const m=name==='spanCars'?crossingMaterial(maps):
      new T.MeshStandardMaterial({vertexColors:true,roughness:.89,...props});
    if(name==='shoal')m.onBeforeCompile=s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',
        'diffuseColor.rgb*=clamp(.55+1.25*texture2D(map,vMapUv).rgb,.57,1.38);')
    };
    if(name==='strandClub')m.onBeforeCompile=s=>{
      s.uniforms.wood={value:maps.timber};
      s.vertexShader='varying vec2 clubUv; varying vec3 clubPoint;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nclubUv=uv;clubPoint=position;');
      s.fragmentShader='uniform sampler2D wood; varying vec2 clubUv; varying vec3 clubPoint;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float grain=clamp(.91+(texture2D(wood,clubUv).r-.24)*2.44,.43,1.51);
        diffuseColor.rgb*=mix(1.,grain,step(8.,clubUv.x)*(1.-step(76.,clubUv.x)));
        float grassTag=clubUv.x;
        vec3 grassTint=diffuseColor.rgb;
        ${quayGrass}
        ${outerRooms}
        diffuseColor.rgb=grassTint;
        float glass=step(86.,clubUv.x);
        if(glass>.5&&clubUv.y>.067&&clubUv.y<.22)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,.84,.64),.73);
        vec3 span=abs(clubPoint-vec3(-142.,0.,1310.));
        float eave=(1.-smoothstep(5.6,9.2,span.z))*(1.-smoothstep(12.6,16.2,span.x));
        float deck=(1.-smoothstep(1.75,4.61,clubPoint.y));
        diffuseColor.rgb*=1.-.17*eave*deck;
      `).replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        vec2 tableDelta=abs(span.xz-vec2(4.96,3.77));
        tableDelta.x=min(tableDelta.x,abs(span.x-9.92));
        float lamp=step(76.,clubUv.x)*(1.-glass);
        float pool=exp(-dot(tableDelta,tableDelta)*.48)*step(clubPoint.y,3.92);
        float shelf=(1.-smoothstep(.1,1.22,span.z))*smoothstep(2.6,3.17,clubPoint.y);
        totalEmissiveRadiance+=vec3(1.,.69,.37)*(lamp*2.3+
          diffuseColor.rgb*eave*(.24+shelf*.55+pool*.68));
      `)
    };
    if(name==='strandClub'||name==='shoal'){
      const surface=m.onBeforeCompile;
      m.customProgramCacheKey=()=>'seafront-106-'+name;
      m.onBeforeCompile=s=>{
        surface(s);
        s.uniforms.shorePhase=maps.air.phase;
        s.vertexShader='varying vec3 shoreP;\n'+s.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nshoreP=(modelMatrix*vec4(position,1.)).xyz;');
        s.fragmentShader='varying vec3 shoreP; uniform float shorePhase;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
          if(shorePhase>.5){
            vec3 shoreTone=diffuseColor.rgb,bounceGlow=vec3(0.);
            ${shoreBounce}
            outgoingLight+=bounceGlow;
          }
          #include <opaque_fragment>`);
      }
    }
    const mesh=new T.Mesh(g,m);
    mesh.name='Strand '+name;mesh.castShadow=name==='strandClub';mesh.receiveShadow=true;
    if(name==='launch'){boat=mesh;m.roughness=.37;m.metalness=.17;mesh.castShadow=true}
    scene.add(mesh)
  }
  if(!boat)return;
  return ()=>{
    const {x,y,z,heading}=course(maps.seconds.value);
    boat.position.set(x,y,z);boat.rotation.y=heading
  }
}
