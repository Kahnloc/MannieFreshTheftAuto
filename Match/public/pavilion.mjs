import * as T from './lib/three.js';
import {pavilion,poolCourt} from './pavilion-plan.mjs';
import {dressCafe} from './terrace-bar.mjs';
import {strandArcade} from './esplanade.mjs';
import {coordinates,albedo,highlights,cabinet} from './cafe-finish.mjs';

// Closed stadium section. Duplicate the edge for the caps so the carved
// horizontal reveals keep sharp shoulders without faceting the curved ends.
function oval(radius,half,height,steps){
  const vertices=[],normals=[],uv=[],faces=[],count=2*(steps+1);
  for(let side of [1,-1])for(let i=0;i<=steps;i++){
    const a=Math.PI*(i/steps-.5)+(side<0?Math.PI:0);
    const u=Math.sin(a),v=Math.cos(a),x=u*radius,z=v*radius+side*half;
    const j=vertices.length/3,k=(j+4)%(count*4);
    for(const sign of [-1,1]){
      vertices.push(x,sign*height*.5,z,x,sign*height*.5,z);
      normals.push(u,0,v,0,sign,0);
      uv.push((a*radius+(side<0?half*2:0)),sign*height*.5,x,z);
    }
    faces.push(j,k,j+2,j+2,k,k+2);
    if(j&&k)faces.push(1,k+1,j+1,3,j+3,k+3);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(faces);
  return g
}

export function pavilionMeshes(mobile=false,withCafe=true,withPool=false,arcade=null){
  const {x,z,columns,support,half,radius:r}=pavilion,cz=z+half;
  const ink=0x202931,ivory=0xf8e6cc,teal=0x12424d,brass=0xc8884b;
  const rose=0xff217e,aqua=0x00e5fa,amber=0xffbd6c;
  const box=new T.BoxGeometry(),drum=new T.CylinderGeometry(1,1,1,mobile?12:24);
  // Recess the opal diffuser into its shade, mesh only the exposed dome.
  const globe=new T.SphereGeometry(1,mobile?10:16,mobile?3:5,0,2*Math.PI,Math.PI/2,Math.PI/2);
  const stem=new T.CylinderGeometry(1,1,1,mobile?7:11,1,true);
  const column=new T.CylinderGeometry(1,1,1,mobile?12:24,1,true);
  const batches=new Map(),p=new T.Vector3(),n=new T.Vector3(),c=new T.Color();
  // Assign a physical finish once per solid. The two texture coordinates
  // store the finish index and height within the piece. Grain is projected
  // in metres, independent of tessellation and the size of the panel.
  function finish(color,y){
    if([brass,0xcb9457,0x88603f,0xebb680].includes(color))return 2;
    if([0x834632,0xb38a73,0x735141,0x884c38,0x103338].includes(color))return 1;
    if([0xd9be99,0xe3c9a8].includes(color))return 3;
    if(y<1.05&&(color===0x195558||color===0x802d46))return 4;
    return 0;
  }
  function part(g,lit,color,ox,y,oz,w=1,h=1,d=1,angle=0,kind=finish(color,y)){
    const key=lit==='glass'?'officeGlass':lit?'coralLight':'coralHall';
    if(!batches.has(key))batches.set(key,{position:[],normal:[],uv:[],color:[],index:[]});
    const b=batches.get(key),start=b.position.length/3;
    const {position,normal}=g.attributes,s=Math.sin(angle),cs=Math.cos(angle);
    if(!g.boundingBox)g.computeBoundingBox();
    const low=g.boundingBox.min.y,height=Math.max(.001,g.boundingBox.max.y-low);
    c.setHex(color);
    for(let j=0;j<position.count;j++){
      p.fromBufferAttribute(position,j);
      n.fromBufferAttribute(normal,j).set(n.x/w,n.y/h,n.z/d).normalize();
      b.position.push(ox+p.x*w*cs+p.z*d*s,y+p.y*h,oz-p.x*w*s+p.z*d*cs);
      b.normal.push(n.x*cs+n.z*s,n.y,n.z*cs-n.x*s);
      const dye=g.attributes.color;
      if(dye)b.color.push(c.r*dye.getX(j),c.g*dye.getY(j),c.b*dye.getZ(j));
      else b.color.push(c.r,c.g,c.b);
      b.uv.push(kind,(p.y-low)/height);
    }
    for(const i of g.index.array)b.index.push(start+i)
  }
  if(arcade){
    strandArcade({part,oval,box,drum,stem,globe,mobile,guests:arcade.guests});
    return finishBatches(batches)
  }
  // The canopy and column sections touch or overlap. Drop only caps
  // enclosed by the adjacent wider section. Keep exposed annular lips.
  function hiddenCaps(shape,top,bottom){
    const copy=shape.clone(),idx=copy.index.array,normal=copy.attributes.normal;
    const keep=[];
    for(let i=0;i<idx.length;i+=3){
      const up=normal.getY(idx[i]);
      if((top&&up>.999)||(bottom&&up<-.999))continue;
      keep.push(idx[i],idx[i+1],idx[i+2]);
    }
    return copy.setIndex(keep)
  }
  function rim(y,rad,h,tint,tube=false,top=false,bottom=false){
    part(hiddenCaps(oval(rad,half,h,mobile?14:28),top,bottom),tube,tint,x,y,z)
  }
  // Stepped eaves over the arcade. The rose channel faces the street
  // and wraps all the way around both ends. A dark slot separates each lens.
  rim(4.78,r-.24,.2,brass,false,true);
  rim(4.94,r,.16,ivory);
  rim(5.27,r-.08,.5,ink,false,true,true);
  rim(5.62,r-.02,.2,ivory);
  rim(5.815,r-.41,.19,teal,false,false,true);
  rim(5.09,r+.012,.086,rose,true);
  rim(5.39,r+.012,.136,rose,true);
  rim(5.695,r+.002,.041,amber,true);
  // A louvred round lantern at the south end, with ribbed alloy spandrels,
  // recessed illumination, two blade finials and dark bronze collars.
  const noTop=hiddenCaps(drum,true,false),noBottom=hiddenCaps(drum,false,true);
  const ring=(y,r,h,col,lit=false)=>part(r<3.68||y===7.84||y===8.006?noTop:drum,lit,col,x,y,cz,r,h,r);
  ring(7.02,3.67,2.26,teal);
  ring(6.79,3.685,1.25,0x96562f,true);
  for(const sign of [-1,1]){
    ring(6.79+sign*.62,3.82,.116,brass);
    ring(6.79+sign*.772,3.85,.116,aqua,true);
    const bx=x+sign*1.34;
    part(box,false,ivory,bx,9.31,cz,.4,2.26,2.42);
    for(const end of [-1,1]){
      part(box,false,brass,bx,9.33,cz+end*1.203,.34,2.19,.09);
      part(box,true,rose,bx,9.31,cz+end*1.26,.109,2.15,.034);
    }
    for(let k=-1;k<=1;k++)part(box,true,rose,bx+sign*.209,9.36,cz+k*.42,.04,2.04,.094)
  }
  const fin=hiddenCaps(box,true,true);
  for(let i=0;i<48;i++){
    const a=i*Math.PI/24,rad=3.715;
    part(fin,false,i%4?ink:brass,x+Math.sin(a)*rad,6.79,cz+Math.cos(a)*rad,i%4?.081:.165,1.21,.188,a)
  }
  ring(7.84,3.86,.214,ivory);
  ring(8.006,3.873,.156,aqua,true);
  ring(8.176,3.89,.188,ivory);
  for(const at of columns){
    const post=(y,r,h,color,lit=false)=>part(r===.428?column:drum,lit,color,support,y,at,r,h,r);
    post(2.375,.428,4.75,teal);
    const flute=hiddenCaps(box,true,true);
    for(let k=0;k<(mobile?10:18);k++){
      const a=k*Math.PI*2/(mobile?10:18);
      part(flute,false,brass,support+.432*Math.sin(a),2.27,at+.432*Math.cos(a),.064,3.54,.062,a)
    }
    post(.29,.535,.58,ink);
    part(noBottom,false,brass,support,.59,at,.525,.081,.525);
    post(.69,.485,.072,amber,true);
    for(let k=0;k<4;k++){
      part(noTop,false,k===2?ivory:brass,support,4.1+.164*k,at,.49+.115*k,k===3?.18:.173,.49+.115*k);
      if(k===1)post(4.164+.164*k,.63,.033,amber,true)
    }
  }
  // Recessed mahogany ceiling battens and pendant shades. Fixtures sit
  // above the player route and leave views into the public square open.
  for(let i=-10;i<=10;i++){
    const dx=i*.437,len=2*(half+Math.sqrt((r-.42)**2-dx*dx));
    part(box,false,i%3?0xb38a73:0x735141,x+dx,4.632,z,.302,.106,len);
  }
  for(const dx of [-2.84,3.52])for(let k=-2;k<=2;k++){
    const at=z+k*3.67,px=x+dx;
    part(stem,false,ink,px,4.35,at,.039,.722,.039);
    part(drum,false,brass,px,4.05,at,.405,.155,.405);
    part(globe,true,0xf6b666,px,3.981,at,.341,.187,.341)
  }
  if(withCafe)dressCafe({part,box,mobile});
  if(withPool){
    const {x:cx,z:cz,w,d,edge:e,bed,lip}=poolCourt;
    const limestone=0xe9c9a1,patina=0x614c42;
    // Stone bed, shallow flooded surface and stepped reveals. Keep the
    // glazing and all lighting within the existing two material batches.
    part(box,false,0x197872,cx,bed*.5,cz,w-.09,bed,d-.09,0,3);
    part(box,false,0x168894,cx,.54,cz,w-2*e+.004,.118,d-2*e+.004,0,7);
    for(let side=0;side<4;side++){
      const ang=side*Math.PI*.5,dx=Math.sin(ang),dz=Math.cos(ang);
      const length=side%2?d:w-2*e,reach=(side%2?w:d)*.5;
      function course(along,y,inset,l,h,thick,col,mat,lit=false){
        part(box,lit,col,cx+along*dz+dx*(reach-inset),y,
          cz-along*dx+dz*(reach-inset),l,h,thick,ang,mat);
      }
      course(0,.35,e/2,length,.57,e-.043,0x755c50,3);
      course(0,.602,e/2,length,.082,e-.012,patina,2);
      course(0,.566,e-.019,length,.019,.023,0x5affe5,0,true);
      const units=side%2?7:10;
      for(let k=0;k<units;k++){
        const step=length/units,at=step*(k+.5-units*.5);
        course(at,lip-.046,e/2,step-.006,.092,e,k%3?limestone:0xddbd9a,3);
        course(at,.33,.029,step-.012,.449,.044,k%2?0xc69d78:0xb78c72,3);
        if((k+1)%3!==1)continue;
        course(at,.386,.001,.228,.299,.034,0x784a29,2);
        course(at,.39,-.021,.161,.222,.014,0xffbf6b,0,true);
        for(let l=-1;l<2;l++)course(at,.39+.065*l,-.033,.185,.012,.022,0x5f3822,2);
      }
    }
  }
  return finishBatches(batches)
}
function finishBatches(batches){
  return [...batches].map(([key,attrs])=>{
    const g=new T.BufferGeometry();
    for(const name of ['position','normal','color','uv'])g.setAttribute(name,new T.Float32BufferAttribute(attrs[name],name==='uv'?2:3));
    g.setIndex(attrs.index);g.computeBoundingSphere();
    return [key,g]
  })
}

export const seafrontMeshes=(mobile,guests)=>pavilionMeshes(mobile,false,false,{guests});
export function addPavilion(scene,maps,mobile,guests){
  const group=new T.Group(),east=new T.Group();
  const batches=pavilionMeshes(mobile,true,true),shore=seafrontMeshes(mobile,guests);
  for(const [key,g] of [...batches,...shore]){
    if(key==='officeGlass'){
      const glass=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.14,metalness:.22,
        transparent:true,opacity:.19,depthWrite:false,envMapIntensity:1.42});
      const pane=new T.Mesh(g,glass);
      pane.userData.venueSurface=true;
      east.add(pane);continue
    }
    const lit=key==='coralLight';
    const mat=lit?new T.MeshBasicMaterial({vertexColors:true}):
      new T.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.32});
    mat.onBeforeCompile=s=>{
      s.uniforms.portSky=maps.air.phase;
      s.uniforms.basinSeconds=maps.seconds??{value:0};
      s.vertexShader='varying vec3 arcadeP; varying vec2 timberUV;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\narcadeP=position;timberUV=uv;');
      s.uniforms.wood={value:maps.timber};
      s.uniforms.breccia={value:maps.marble};
      s.uniforms.velvet={value:maps.weave[0]};
      s.fragmentShader=`
        uniform float portSky,basinSeconds;
        uniform sampler2D wood,breccia,velvet;
        varying vec3 arcadeP;
        varying vec2 timberUV;
        vec2 portPlanar(vec3 P,vec3 N){${coordinates}}
        vec3 portDye(vec3 Dye,vec2 Tag,vec3 P,vec3 Wood,vec3 Stone,vec3 Cloth){${albedo}}
        vec3 portSheen(vec3 Dye,vec2 Tag,vec3 P,vec3 N,vec3 V,float Seconds){${highlights}}
        vec3 portCabinet(vec3 Dye,vec3 P){${cabinet}}
      `+s.fragmentShader;
      if(!lit){
        s.fragmentShader=s.fragmentShader
          .replace('#include <color_fragment>',`
            #include <color_fragment>
            vec3 outward=inverseTransformDirection(normalize(vNormal),viewMatrix);
            vec2 coord=portPlanar(arcadeP,outward);
            diffuseColor.rgb=portDye(diffuseColor.rgb,timberUV,arcadeP,
              texture2D(wood,coord).rgb,texture2D(breccia,coord).rgb,texture2D(velvet,coord).rgb);
          `)
          .replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            float style=floor(timberUV.x+.5);
            roughnessFactor=style==2.? .245:style==3.? .23:style==4.? .74:style>=5.? .115:.51;
          `)
          .replace('#include <metalnessmap_fragment>',`
            #include <metalnessmap_fragment>
            metalnessFactor=abs(timberUV.x-2.)<.5? .66:.042;
          `);
      }
      s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',lit?`
        float drum=(1.-step(90.,arcadeP.x))*(1.-smoothstep(.50,.61,abs(arcadeP.y-6.79)));
        float bay=floor(atan(arcadeP.x-17.38,arcadeP.z+27.79)*7.63944);
        float shade=.46+.29*cos(bay*1.87)+.17*sin(bay*.63);
        float brightness=arcadeP.y<3.4?1.62:arcadeP.y<4.69?3.04:4.88;
        if(arcadeP.x>21.91&&arcadeP.x<21.97&&arcadeP.y<3.06)
          outgoingLight=portCabinet(outgoingLight,arcadeP);
        outgoingLight*=mix(.82,brightness,step(.5,portSky))*mix(1.,max(.07,shade),drum);
        #include <opaque_fragment>`:`
        vec3 hall=arcadeP;
        float pinkBand=exp(-abs(hall.y-5.28)*1.88);
        float blueBand=exp(-abs(hall.y-7.72)*2.30);
        vec3 wash=vec3(.98,.009,.16)*pinkBand+vec3(.006,.62,.97)*blueBand;
        float ceiling=1.-smoothstep(.048,.06,abs(hall.y-4.632));
        float distanceXZ=length(vec2(abs(hall.x-17.72)-3.18,mod(hall.z+34.715,3.67)-1.835));
        float pool=exp(-1.1*distanceXZ*distanceXZ);
        float edge=smoothstep(2.7,5.,abs(hall.x-17.38));
        float dark=step(.5,portSky);
        vec3 bounce=mix(vec3(.09)+dark*(.061+wash*.96),vec3(.12)+dark*(
          vec3(1.,.57,.29)*(.23+1.94*pool)+vec3(.53,.021,.18)*edge),ceiling);
        float counter=smoothstep(17.8,19.15,hall.x)*(1.-smoothstep(3.9,4.46,hall.y));
        float key=exp(-.56*pow(abs(abs(hall.z+32.88)-3.),2.));
        float falloff=smoothstep(-.64,1.,dot(outward,normalize(vec3(-.58,.67,.39))));
        bounce+=dark*counter*vec3(1.,.64,.38)*(.16+.41*key+.38*pool)*(.37+.88*falloff);
        // Hotel and beach club use the same programme. Their ceilings
        // are 12 mm apart in height, but the buildings are 83 m apart.
        outgoingLight+=diffuseColor.rgb*mix(bounce,vec3(.067),step(90.,hall.x));
        outgoingLight+=max(dark,.54*step(6.5,timberUV.x))*portSheen(diffuseColor.rgb,timberUV,hall,outward,normalize(cameraPosition-hall),basinSeconds);
        #include <opaque_fragment>`);
    };
    const mesh=new T.Mesh(g,mat);
    // Join the lobby's venue shader preview even if the player enters the
    // district from outside the pavilion's visibility radius. Both the
    // timber and the lamps use custom programs on their first visible draw.
    mesh.userData.venueSurface=true;
    mesh.receiveShadow=mesh.castShadow=!lit;
    (shore.some(([,geo])=>geo===g)?east:group).add(mesh)
  }
  scene.add(group,east);
  return eye=>{
    group.visible=(eye.x-pavilion.x)**2+(eye.z-pavilion.z)**2<(mobile?138:194)**2;
    east.visible=(eye.x-100)**2+(eye.z+62.5)**2<(mobile?161:222)**2
  }
}
