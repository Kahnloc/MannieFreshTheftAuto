import {courtLight} from './diner-finish.mjs';
import * as T from './lib/three.js';
import {poolTerrace} from './pool-terrace.mjs';
import {poolSlope,poolFinish} from './pool-finish.mjs';
import {highrise,sites} from './highrises.mjs';
import {canalLots,residences as canalResidences} from './keys.mjs';
import {officePanes,utils} from './glazing.mjs';
import {peninsulaLot,westQuay} from './west-quay.mjs';
import {officeGlow} from './coastal-light.mjs';
import {BLOCK} from './city.mjs';
import {plazaLot,squareCourt} from './square.mjs';
import {harborWash} from './harbor-light.mjs';
import {harborLot,shoreTower,residences,waterfront,crownAt,crown,links,gallery} from './harbor.mjs';
import {STONE,ALLOY,CURTAIN,VENT,LIGHT,GLAZING,CANVAS,PLASTER,GARDEN,HOTEL,CLUB,ART,FAN,SHUTTER,
  OFFICE,RAIL,POOL,facadeAtlas,podium,bays} from './facades.mjs';

// All dimensions are metres. The source building envelopes and their two
// street-facing elevations belong to city.mjs. Leave those envelopes intact.
const steel=0x839097,ink=0x25333b,reveal=0x14242b,pearl=0xe1ded0,brass=0xb48c59;
const limestone=[0xded8c9,0xe2d3c0,0xa8b1b1,0xc9b19b,0xe8e5dc];
const mullions=[0x3b4c54,0x41454a,0x4a514e,0x8b7961];
const azure=[0x43606b,0x3b5965,0x4d686e,0x304654,0x465866];
const fabric=[0x25585a,0xb96046,0x3b5c80,0x594443,0xb18044];
const pick=(a,seed)=>a[seed%a.length];
const tau=2*Math.PI;

// Pack linear tint and finish into one attribute. Face coordinates are in
// metres, keeping cylinder windows and shade cloth in scale across lots.
function finishes(maps){
  const material=new T.MeshStandardMaterial({roughness:.64,metalness:.1});
  const atlas=facadeAtlas();
  const shared='flat varying vec4 trimFinish; varying vec3 trimPoint,trimFace,trimNormal; varying vec2 trimUV;';
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shared+'\nattribute vec4 architectureData;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      trimPoint=(instanceMatrix*vec4(transformed,1.)).xyz;
      trimFinish=architectureData;
      vec3 span=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      trimNormal=normalize(mat3(instanceMatrix)*(normal/(span*span)));
      float across=abs(normal.x)>.5?span.z:span.x;
      if(trimFinish.w>=100.){across=(span.x+span.z)*1.5707963;trimFinish.w-=100.;}
      trimFace=vec3(uv.x*across,uv.y*span.y,abs(normal.y));
      trimUV=uv;
      if(trimFinish.w==2.)trimFace.xy=uv*max(vec2(1.),floor(vec2(across/1.77,span.y/3.4)+.5));
      if(trimFinish.w==${OFFICE}.){
        trimFace.xy=uv*max(vec2(1.),floor(vec2(across,span.y)/3.4+.5));
        trimUV=instanceMatrix[3].xz;
      }
    `);
    shader.uniforms.concreteMap={value:maps.stone??maps.cement};
    shader.uniforms.trimStoneN={value:maps.stoneN??maps.cementN};
    shader.uniforms.trimStoneR={value:maps.stoneR??maps.cementR};
    shader.uniforms.trimPlaster={value:maps.plaster??maps.cement};
    shader.uniforms.trimPlasterN={value:maps.plasterN??maps.cementN};
    shader.uniforms.trimPlasterR={value:maps.plasterR??maps.cementR};
    shader.uniforms.trimArtwork={value:atlas};
    shader.uniforms.urbanMap={value:maps.env};
    shader.uniforms.poolTime=maps.seconds;
    shader.uniforms.poolFlow={value:maps.swell};
    shader.uniforms.portSky=maps.air?.phase??{value:0};
    shader.fragmentShader=shared+utils+`
      uniform float portSky,poolTime;
      uniform sampler2D poolFlow;
      vec2 waterSlope(vec3 Current,vec3 Crosswind){${poolSlope}}
      vec3 poolLight(vec3 P,vec3 V,vec2 Slope,float Phase){${poolFinish}}
      vec3 quayFill(vec3 P,vec3 baseTint){${harborWash}}
      uniform sampler2D concreteMap,trimStoneN,trimStoneR,trimPlaster,trimPlasterN,trimPlasterR,trimArtwork,urbanMap;
      float trimGap(float p,float width){
        float footprint=fwidth(p);
        float delta=min(.49,footprint*.55+.001);
        float repeatEdge=abs(fract(p+.5)-.5);
        float gap=smoothstep(width-delta,width+delta,repeatEdge);
        return mix(gap,1.-2.*width,smoothstep(.13,.95,footprint));
      }
      vec3 trimReflection(float warp){
        vec3 direction=normalize(trimPoint-cameraPosition);
        vec3 normalWorld=normalize(trimNormal);
        vec3 ray=reflect(direction,normalWorld);
        ray.y=ray.y*.79+warp;
        ray=normalize(ray);
        vec2 uv=vec2(atan(ray.z,ray.x)*.15915494+.5,asin(clamp(ray.y,-1.,1.))*.31830989+.5);
        vec3 reflected=min(vec3(1.8),texture2D(urbanMap,uv).rgb);
        float angle=clamp(1.-abs(dot(direction,normalWorld)),0.,1.);
        return reflected*vec3(.57,.73,.87)*(.245+.53*angle*angle);
      }
    `+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float trimStyle=trimFinish.w;
        vec3 finishColor=trimFinish.rgb;
        float finishMetal=.06,finishRough=.75;
        vec3 trimLight=vec3(0.),trimBump=vec3(0.);
        if(trimStyle==${STONE}.||trimStyle==${PLASTER}.){
          bool stone=trimStyle==${STONE}.;
          vec3 tangent=abs(trimNormal.x)>.5?vec3(0.,0.,1.):vec3(1.,0.,0.);
          vec3 up=trimFace.z>.62?vec3(0.,0.,1.):vec3(0.,1.,0.);
          vec2 surface=vec2(dot(tangent,trimPoint),dot(up,trimPoint))*(stone?.212:.39);
          vec3 tile=stone?texture2D(concreteMap,surface).rgb:texture2D(trimPlaster,surface).rgb;
          vec2 relief=(stone?texture2D(trimStoneN,surface).xy:texture2D(trimPlasterN,surface).xy)*2.-1.;
          trimBump=(tangent*relief.x+up*relief.y)*(stone?.91:.54);
          finishColor*=stone?clamp(.37+tile*1.39,.36,1.31):clamp(.45+tile*.91,.56,1.23);
          finishColor*=.52+.48*smoothstep(.08,1.3,trimPoint.y);
          finishRough=clamp(stone?texture2D(trimStoneR,surface).g:texture2D(trimPlasterR,surface).g,.43,.95);
        }else if(trimStyle==${ALLOY}.){
          finishMetal=.57;finishRough=.36;
          float seam=trimGap(trimFace.x/2.65,.004);
          finishColor*=(.90+.10*trimFace.z)*(.58+.42*seam);
        }else if(trimStyle==${CURTAIN}.){
          vec2 bay=trimFace.xy;
          vec2 tile=floor(bay);
          vec3 q=fract(tile.xyx*vec3(.107,.097,.133));
          q+=dot(q,q.yzx+22.15);
          float room=fract((q.x+q.y)*q.z);
          float pane=trimGap(bay.x,.029)*trimGap(bay.y,.037)*(1.-trimFace.z);
          float spandrel=smoothstep(.69,.72,fract(bay.y));
          float blinds=smoothstep(.80,.82,room)*smoothstep(.2,.7,fract(bay.y));
          finishColor=mix(vec3(.065,.083,.087),finishColor*(.73+.42*room-.37*spandrel)+.11*blinds,pane);
          finishMetal=.22+.09*pane;finishRough=.42-.22*pane;
          trimLight=trimReflection((room-.5)*.012)*pane*(1.-.37*spandrel);
          if(portSky>.5){
            vec3 bulb=mix(vec3(.48,.66,.87),vec3(.99,.61,.27),smoothstep(.72,.85,room));
            trimLight=trimLight*.14+bulb*pane*(1.-spandrel)*smoothstep(.44,.88,room)*(.42+.58*blinds);
          }
        }else if(trimStyle==${OFFICE}.){
          // Use the same recessed offices as the surrounding city. The UVs
          // start at this wing's floor slab instead of at street level.
          vec3 wp=trimPoint,axis=normalize(trimNormal);
          // Snap away interpolation noise before hashing the wing centre.
          // Even a tiny error in the seed makes blinds sparkle in motion.
          vec2 origin=floor(trimUV*20.+.5)*.05;
          vec3 midpoint=vec3(origin.x,0.,origin.y);
          vec2 tangent=vec2(axis.z,-axis.x);
          vec2 face=vec2(dot(tangent,wp.xz),wp.y);
          vec2 grid=trimFace.xy,scale=vec2(3.4);
          float seed=rand2(midpoint.xz*.753);
          diffuseColor.rgb=finishColor;
          ${officePanes}
          ${officeGlow}
          finishColor=diffuseColor.rgb*(.66+finishColor*1.96);
          diffuseColor.rgb=vec3(1.);
          finishMetal=.24;finishRough=mix(.49,.197,polished);
          trimLight=paneLight*(.71+trimFinish.rgb*1.77);
        }else if(trimStyle==${VENT}.){
          float slat=trimGap(trimFace.y/.157,.19);
          finishColor*=mix(.35,1.,slat);
          finishMetal=.39;finishRough=.49;
        }else if(trimStyle==${RAIL}.){
          float post=trimGap(trimFace.x/1.41,.019);
          float glass=post*(1.-smoothstep(.91,.944,trimUV.y))*(1.-trimFace.z);
          finishColor=mix(vec3(.35,.404,.42),finishColor,glass);
          finishMetal=.6-.24*glass;finishRough=.31-.14*glass;
          trimLight=trimReflection(0.)*glass*.53;
        }else if(trimStyle==${POOL}.){
          vec2 coord=trimPoint.xz;
          vec3 drift=texture2D(poolFlow,coord*vec2(.21,.33)+poolTime*vec2(.017,.009)).rgb;
          vec3 swell=texture2D(poolFlow,coord.yx*vec2(.41,.27)-poolTime*vec2(.011,.014)).rgb;
          vec2 ripples=waterSlope(drift,swell);
          vec3 wet=poolLight(trimPoint,normalize(cameraPosition-trimPoint),ripples,portSky);
          trimBump=vec3(ripples.x,0.,ripples.y);
          finishColor=wet*.61;
          trimLight=wet*mix(.085,.43,clamp(portSky,0.,1.));
          finishMetal=.035;finishRough=.145;
        }else if(trimStyle==${GLAZING}.){
          finishColor*=.53+.47*smoothstep(.12,1.6,trimPoint.y);
          finishMetal=.43;finishRough=.134;
          trimLight=trimReflection(0.)*(.27+.33*smoothstep(.16,2.,trimPoint.y));
        }else if(trimStyle==${CANVAS}.){
          float stripe=trimGap(trimFace.x/.39,.123);
          finishColor=mix(vec3(.56,.47,.32),finishColor,stripe);
        }else if(trimStyle==${GARDEN}.){
          vec2 tile=vec2(fract(trimFace.x*.189),trimUV.y);
          vec4 leaves=textureGrad(trimArtwork,vec2(tile.x,.003+.244*tile.y),
            dFdx(vec2(trimFace.x*.189,trimUV.y*.244)),dFdy(vec2(trimFace.x*.189,trimUV.y*.244)));
          if(leaves.a<.34)discard;
          finishColor*=leaves.rgb*1.26;
          trimLight=finishColor*.185;
        }else if(trimStyle>=${HOTEL}.&&trimStyle<=${ART}.){
          vec2 location=trimUV*vec2(.995,.243)+vec2(.0025,.0035+.25*(${ART+1}.-trimStyle));
          vec3 printColor=texture2D(trimArtwork,location).rgb;
          finishColor*=printColor;
          finishRough=.47;
          trimLight=printColor*(trimStyle==${ART}.?.24:trimStyle==${CLUB}.?1.45:.81);
        }else if(trimStyle==${FAN}.){
          float r=length((trimUV-.5)*vec2(1.42,1.));
          float grill=trimGap(trimUV.y*24.,.18);
          float ring=trimGap(r*14.,.145);
          finishColor*=mix(.076+.18*grill*ring,1.,smoothstep(.39,.415,r)+1.-smoothstep(.065,.087,r));
          finishMetal=.45;finishRough=.49;
        }else if(trimStyle==${SHUTTER}.){
          // Painted roller doors share the district palette, with a
          // different horizon and sun offset on each service lane.
          float phase=finishColor.r+finishColor.b;
          float horizon=trimUV.y+.089*sin(trimUV.x*7.1+phase*8.);
          float sun=length((trimUV-vec2(.17+phase*.53,.646))*vec2(1.76,1.));
          vec3 paint=mix(finishColor,vec3(.82,.52,.18),1.-smoothstep(.196,.201,sun));
          paint=mix(paint,vec3(.66,.605,.46),1.-smoothstep(.397,.403,horizon));
          paint=mix(paint,vec3(.022,.112,.15),1.-smoothstep(.358,.366,horizon));
          float corrugation=trimGap(trimFace.y/.089,.107);
          float wear=texture2D(trimPlaster,trimFace.xy*.488).g;
          finishColor=paint*(.37+.53*wear)*(.716+.284*corrugation)*(.53+.47*smoothstep(.05,.33,trimUV.y));
          trimBump.y=.12*corrugation;
          finishMetal=.28;finishRough=.57;
        }
        if(portSky>.5&&trimPoint.y<19.&&trimPoint.z<1055.){
          float level=trimPoint.y;
          float edge=min(abs(level-4.36),abs(level-5.52));
          vec3 tint=mix(vec3(.009,.64,1.),vec3(1.,.01,.24),smoothstep(-.42,.23,sin(trimPoint.x*.043+trimPoint.z*.031)));
          float wash=.46*exp(-.82*edge)+.12*exp(-abs(level-1.6));
          if(trimStyle==${GLAZING}.){
            trimLight=trimLight*.27+vec3(.75,.32,.128)*smoothstep(0.,1.,level)*.64;
          }
          if(trimStyle==${ALLOY}.||trimStyle==${CANVAS}.||trimStyle==${PLASTER}.){
            float tube=1.-smoothstep(.027,.077+min(.09,fwidth(level)),edge);
            trimLight+=tint*(tube*2.49+wash*.38);
          }
          float canopy=exp(-2.4*abs(level-5.12))*(1.-smoothstep(27.,61.,max(abs(trimPoint.x+39.5),abs(trimPoint.z+39.5))));
          trimLight+=tint*finishColor*wash*1.67+vec3(1.,.018,.23)*canopy*.82;
        }
        if(portSky>.5&&trimPoint.z>1030.&&trimPoint.z<1260.&&trimPoint.y<25.){
          vec3 localSpill=quayFill(trimPoint,finishColor);
          // The amber lamps have tight bright centres. Keep the piers
          // and lower water reflections separate from the road response.
          if(trimPoint.z>1207.&&trimPoint.y>2.8&&localSpill.r>localSpill.b*2.){
            float centre=smoothstep(.21,.54,localSpill.r);
            localSpill*=mix(vec3(.87,.95,1.24),vec3(1.56,1.78,2.54),centre);
          }
          trimLight+=localSpill;
        }
        diffuseColor.rgb*=finishColor;
      `)
      .replace('#include <opaque_fragment>',courtLight('trimPoint','trimNormal','portSky')+'\n#include <opaque_fragment>')
      .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(normal+mat3(viewMatrix)*trimBump);')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=finishMetal;')
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=finishRough;')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=trimStyle==4.?finishColor*(portSky>.5?4.25:1.6):trimLight;');
  };
  material.customProgramCacheKey=()=> 'port-architecture';
  return material;
}

// Construction is lazy. A plan is a pair of packed arrays per primitive,
// copied directly to the active instance stream when the neighbourhood changes.
const temp=new T.Object3D(),color=new T.Color();
function plan(b,build){
  const parts=[];
  function piece(x,y,z,w,h,d,tint,style=STONE,heading=0,pitch=0,round=false,roll=0){
    const part=parts[round?1:0]??={matrix:[],surface:[]};
    temp.position.set(x+b.x,y,z+b.z);
    temp.rotation.set(pitch,heading,roll,'YXZ');
    temp.scale.set(w,h,d);temp.updateMatrix();
    part.matrix.push(...temp.matrix.elements);
    color.setHex(tint);
    part.surface.push(color.r,color.g,color.b,style+(round?100:0));
  }
  build(b,piece);
  for(const part of parts){
    if(!part)continue;
    part.matrix=Float32Array.from(part.matrix);part.surface=Float32Array.from(part.surface);
  }
  return parts;
}

function stream(scene,material,label,round){
  const geometry=round?new T.CylinderGeometry(.5,.5,1,28):new T.BoxGeometry();
  let mesh,data;
  return (buildings,tier)=>{
    let count=0;
    for(const b of buildings)count+=(b.plans[tier]?.[round]?.surface.length||0)/4;
    if(!count){if(mesh)mesh.count=0;return}
    if(!mesh||count>mesh.instanceMatrix.count){
      const capacity=Math.max(round?1024:tier===0?8192:4096,2**Math.ceil(Math.log2(count)));
      if(mesh){scene.remove(mesh);mesh.dispose();geometry.dispose()}
      data=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
      geometry.setAttribute('architectureData',data);
      mesh=new T.InstancedMesh(geometry,material,capacity);
      mesh.name='Port Sol / '+label+(round?' / round':'');
      mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);
    }
    let i=0;
    for(const b of buildings){
      const part=b.plans[tier]?.[round];if(!part)continue;
      mesh.instanceMatrix.array.set(part.matrix,i*16);
      data.array.set(part.surface,i*4);
      i+=part.surface.length/4;
    }
    for(const a of [mesh.instanceMatrix,data]){
      a.clearUpdateRanges();a.addUpdateRange(0,i*a.itemSize);a.needsUpdate=true;
    }
    mesh.count=i;
  }
}

// Elevation space: x runs along the frontage, positive z is outwards. The
// original awnings, signage, and balcony handrails occupy different depths on
// the two sides. Keep risers outside the width of the advertising boards.
function elevations(b,put,visit,back=false){
  for(const axis of [0,1]){
    const side=(axis?b.frontX:b.frontZ)*(back?-1:1),half=(axis?b.w:b.d)*.5;
    const heading=axis?side*Math.PI/2:side===1?0:Math.PI;
    function part(u,y,out,width,height,depth,c,finish,pitch=0,roll=0,turn=0){
      const a=(half+out)*side;
      put(axis?a:side*u,y,axis?-side*u:a,width,height,depth,c,finish,heading+turn,pitch,false,roll);
    }
    visit(part,axis?b.d:b.w,axis);
  }
}

// Three approach streets have distinct silhouettes. A recessed service floor
// encloses existing roof plant. All offsets are in lot space above retail.
function landmarkTower(b,put,style){
  const {w,d,h}=b,blue=style==='lagoon',gold=style==='copper';
  const trim=blue?0xeee9da:gold?0xc09251:0xd2c5aa;
  const glazing=blue?0x497e97:gold?0x795637:0x19434d;
  const seam=blue?0x1b3847:gold?0x44342e:0x102629;
  const step=3.4;
  function slab(y,width,depth,c,thick=.33,x=0,z=0){
    put(x,y,z,width,thick,depth,c,ALLOY)
  }
  if(blue){
    // Keep the service deck behind the parapet. The functioning office
    // curtain wall below is the landmark from the east pavement.
    slab(h+.13,w+.89,d+.89,seam,.42);
    slab(h+.41,w+.97,d+.97,0xbfa88c,.12);
    const plantX=-w*.11;
    put(plantX,h+1.87,0,.73*w,3.46,.704*d,0x35444b,VENT);
    slab(h+3.68,.75*w,.723*d,0x767672,.21,plantX);
    for(const side of [-1,1]){
      for(const t of [-1,1]){
        put(side*.474*w,h+.62,t*.47*d,.62,1.03,.62,seam,ALLOY);
      }
    }
  }else{
    // A storey-high recessed shadow line makes the occupied floors above
    // the terrace float behind the perimeter structure.
    put(0,h+2.2,0,w*.76,4.5,d*.72,seam,VENT);
    slab(h+.23,w+1.18,d+1.18,trim,.63);
    slab(h+4.46,w*.946,d*.942,trim,.51);
    for(const s of [-1,1])for(const t of [-1,1]){
      put(.42*s*w,h+2.25,.42*t*d,.86,4.54,.86,trim);
      put(.396*s*w,h+2.25,.42*t*d,.24,4.54,.9,seam,ALLOY);
    }
    const levels=gold?[4,3,2]:[4,2];
    let base=h+4.54;
    for(const [k,count] of levels.entries()){
      const x=0,z=0;
      const width=w*(.91-k*(gold?.185:.159)),depth=d*(.893-k*.162),rise=count*step;
      const end=base+rise;
      put(x,base+rise/2,z,width,rise,depth,glazing,CURTAIN);
      if(style==='harbor'){
        for(let i=1;i<=count;i++){
          slab(base+i*step-.41,width+.28,depth+.28,seam,.73,x,z);
          slab(base+i*step,width+1.15,depth+1.15,trim,.27,x,z);
        }
      }
      const fins=gold?9:4;
      for(const s of [-1,1])for(let j=0;j<fins;j++){
        const u=gold?(j/(fins-1)-.5)*.96:[-.48,-.427,.427,.48][j];
        const over=gold?.8+1.04*(1-Math.abs(u)*2):.52;
        const breadth=gold?.35:.27;
        put(x+u*width,base+rise*.5,z+s*depth*.5,breadth,rise+over,1.64,trim,ALLOY);
        put(x+s*width*.5,base+rise*.5,z+u*depth,1.64,rise+over,breadth,trim,ALLOY);
      }
      slab(end+.12,width+1.73,depth+1.73,trim,.6,x,z);
      slab(end+.57,width+.56,depth+.56,seam,.36,x,z);
      base=end+.62;
    }
    put(0,base+1.09,0,w*.39,2.25,d*.38,seam,VENT);
    slab(base+2.23,w*.412,d*.404,trim,.27);
    if(gold){
      put(0,base+5.2,0,.49,6.1,.49,steel,ALLOY);
      put(0,base+10,0,.119,4.4,.119,steel,ALLOY);
      put(0,base+12.1,0,.29,.26,.29,0xff5731,LIGHT);
    }
  }
  for(const back of [false,true])elevations(b,put,(part,span,axis)=>{
    const start=blue?24.9:8.1,length=h-start;
    if(blue||gold){
      const width=span*(blue?.81:.72);
      // These sheets sit in front of the main tower. Their rooms need
      // the same depth as the main glazing, including on mobile.
      part(0,start+length*.5,.147,width,length,.56,glazing,OFFICE);
      if(blue)for(let i=1;start+i*step<h-.2;i++){
        const y=start+i*step;
        part(0,y-.22,.4,width,.43,.28,seam,ALLOY);
        part(0,y+.036,.49,width+.54,.104,.74,0x897864,ALLOY);
      }
      if(blue&&!back&&axis){
        // Stepped, shaded side lights turn the curtain into the wall of
        // the tower. The lounge occupies the south corner below 24.9 m.
        for(const sign of [-1,1]){
          const sill=sign<0?start:10.12;
          const mid=(h+sill)*.5;
          for(let i=0;i<3;i++){
            const u=sign*(.286*span+.89+1.13*i);
            const front=2.637-.57*i;
            part(u,mid,front-.756,1.146,h-sill,1.496,0x2e414c,OFFICE);
            part(u+sign*.55,mid,front,.118,h-sill,.311,0x403c38,ALLOY);
            part(u+sign*.486,mid,front+.157,.031,h-sill,.052,0xb29065,ALLOY);
            for(let y=h-3.4;y>sill+.03;y-=3.4)
              part(u,y,front,1.152,.128,.104,0x232934,ALLOY);
          }
          part(sign*(span*.286+.124),mid,2.849,.33,h-sill+.31,.43,0x3e3937,ALLOY);
        }
        // Roof shadow box and deep reveal above the outer glazing.
        const brow=span*.572+.65;
        part(0,h-1.602,1.466,brow,3.386,3.06,0x293849,GLAZING);
        for(let i=-5;i<=5;i++)part(i*brow/11,h-1.61,3.064,.076,3.37,.128,seam,ALLOY);
        part(0,h+.164,1.427,brow+.33,.315,3.69,0x343133,ALLOY);
        part(0,h+.307,3.29,brow+.37,.066,.117,0xbda182,ALLOY);
        part(0,h-.01,3.117,brow,.051,.122,0xf7cca0,LIGHT);
      }
      if(gold)for(let i=-4;i<=4;i++){
        part(i*width*.104,start+length*.5,.47,.28,length,.87,trim,ALLOY,0,0,.38);
      }
    }
    for(const s of [-1,1]){
      const u=s*span*.429;
      part(u,(4.94+h)*.5,.18,span*.073,h-4.94,.71,seam,VENT);
      for(const sign of [-1,1])part(u+sign*.026*span,(4.94+h)*.5,.54,.53,h-4.94,1.34,trim,STONE);
    }
    // Recessed glass windscreen and planted edge of the sky deck.
    part(0,h+.89,.07,span-.56,.98,.18,glazing,GLAZING);
    part(0,h+1.42,.07,span-.41,.13,.22,trim,ALLOY);
    part(0,h+.75,.19,span*.77,1.39,.16,0xdfefa3,GARDEN);
    if(!blue&&!gold&&axis){
      for(let i=0;i<5;i++){
        const y=11.32+i*13.6;
        part(0,y,.57,span*.784,.42,1.58,trim);
        part(0,y+.55,1.23,span*.775,.96,.14,glazing,GLAZING);
        part(0,y+.48,1.32,span*.59,.92,.13,0xb4d28a,GARDEN);
      }
    }
  },back);
}

// The upper floors of the two low venues step back from the marquee. The
// glass restaurant and sun screens stay clear of playable doors and sightlines.
function roofTerrace(b,put){
  const {h,w,d,venue}=b,club=venue==='rio';
  const trim=club?0xdf996e:0xebe1d2,metal=club?0x572941:0x284854;
  const top=h+5.22;
  put(0,h+2.13,0,.714*w,4.47,.697*d,club?0x613d51:0x345562,CURTAIN);
  put(0,h+4.37,0,w*.795,.53,d*.786,trim,PLASTER);
  put(0,h+4.79,0,w*.73,.44,d*.704,metal,VENT);
  put(0,top,0,w*.753,.43,d*.735,trim,STONE);
  for(const s of [-1,1])for(const t of [-1,1]){
    put(s*w*.36,h+2.2,t*d*.351,.87,4.57,.84,metal,ALLOY);
  }
  elevations(b,put,(part,span,axis)=>{
    const depth=(axis?w:d)*.5;
    part(0,h+.27,.11,span+.45,.3,.91,trim);
    part(0,h+1.01,-.26,span-.62,1.19,.15,metal,GLAZING);
    part(0,h+1.64,-.26,span-.48,.114,.22,trim,ALLOY);
    for(const side of [-1,1]){
      const x=span*.303*side;
      part(x,h+.55,-.16,.283*span,.53,1.03,metal,ALLOY);
      part(x,h+.84,.346,.28*span,1.18,.203,0xf0eead,GARDEN);
      for(let j=0;j<6;j++){
        const u=x-side*(.63*j+.29);
        part(u,h+2.18,-depth*.284,.188,4.34,1.24,trim,ALLOY,0,0,side*.43);
      }
    }
    part(0,h+4.21,-depth*.225,span*.76,.115,.113,club?0xff9189:brass,club?LIGHT:ALLOY);
  });
}

// Towers keep their silhouettes beyond the street furniture fade. Stagger the
// roof decks in whole floors and carry a subset of the piers to the crown.
function skyline(b,put){
  if(b.canal)return canalResidences(b,put);
  if(b.link)return gallery(b,put);
  if(b.harbor)return waterfront(b,put);
  if(b.westQuay)return westQuay(b,put);
  if(b.crown)return crown(b,put);
  if(shoreTower(b))return residences(b,put);
  const {w,d,h,kind,seed,stone,glass,metal}=b;
  if(b.annex)return annexBase(b,put);
  if(h<29)return;
  if(b.venue==='hotel')return landmarkTower(b,put,'lagoon');
  if(b.x===-39.5&&b.z===85.5)return landmarkTower(b,put,'copper');
  if(b.x===85.5&&b.z===85.5)return landmarkTower(b,put,'harbor');
  const floors=Math.max(2,Math.round(h*(.053+(seed%5)*.019)));
  const lift=3.4*floors;
  const drum=(x,y,z,width,height,depth,c,finish)=>put(x,y,z,width,height,depth,c,finish,0,0,true);
  const edge=seed%3===0?brass:steel;
  let top=h+lift;
  if(kind===0){
    // Elliptical garden terraces, with a recessed lantern and radial fins.
    const x=w*.045*b.frontX,z=d*.05*b.frontZ;
    const width=w*.91,depth=d*.87;
    put(0,h+1.52,0,w*.966,3.13,d*.953,metal,VENT);
    put(0,h+3.08,0,w*.979,.28,d*.966,stone);
    drum(x,h+lift*.5,z,width,lift,depth,glass,CURTAIN);
    for(let j=1;j<=floors;j+=2)drum(x,h+j*3.4-.12,z,width+1,.25,depth+1,stone,STONE);
    for(let j=0;j<14;j++){
      const a=j*tau/14;
      put(x+Math.sin(a)*width*.5,h+lift*.5,z+Math.cos(a)*depth*.5,.2,lift+.38,.45,edge,ALLOY,a);
    }
    drum(x,top+.19,z,width+1.3,.48,depth+1.3,pearl,STONE);
    drum(x,top+2.4,z,width*.73,4.6,depth*.73,metal,VENT);
    drum(x,top+4.86,z,width*.81,.39,depth*.81,edge,ALLOY);
    top+=5;
  }else if(kind===1){
    // A pair of interlocking volumes, with a vertical service core.
    for(const s of [-1,1]){
      const rise=lift*(s===1?1:.63),x=s*.208*w,z=s*.052*d;
      put(x,h+rise/2,z,.45*w,rise,.71*d,glass,CURTAIN);
      put(x,h+rise+.25,z,.45*w+.42,.6,.71*d+.5,metal,VENT);
      for(const t of [-1,1])for(let j=0;j<3;j++)
        put(x+s*(.19*w-j*.71),h+rise*.5+.38,z+t*.355*d,.24,rise+1.45,.83,stone,STONE);
    }
    put(0,h+lift/2+1.4,0,w*.127,lift+2.93,d*.656,metal,VENT);
    put(0,top+3.06,0,w*.137,.4,d*.668,steel,ALLOY);
    top+=3.22;
  }else if(kind===2){
    // A stepped, fluted limestone crown around a central observation room.
    const steps=floors>=5?3:2;
    for(let j=0;j<steps;j++){
      const size=.87-j*.205,level=h+j*lift/steps,height=lift/steps;
      put(0,level+height*.5,0,w*size,height,d*size,glass,CURTAIN);
      put(0,level+height-.11,0,w*size+.9,.37,d*size+.9,stone,STONE);
      for(const s of [-1,1])for(const t of [-1,1]){
        put(s*(w*size/2-.81),level+height*.5+.25,t*d*size/2,.78,height+.48,1.04,pearl);
        put(s*w*size/2,level+height*.5+.25,t*(d*size/2-1.01),.87,height+.48,.37,edge,ALLOY);
      }
    }
    put(0,top+1.76,0,w*.26,3.6,d*.29,metal,VENT);
    put(0,top+3.59,0,w*.26+.6,.26,d*.29+.6,edge,ALLOY);
    top+=3.7;
  }else{
    // Cantilevered rectangular sunshade supported by an open colonnade.
    const z=-d*.032;
    put(0,h+lift*.4,z,w*.79,lift*.8,d*.82,glass,CURTAIN);
    put(0,h+lift*.8,z,w*.831,.35,d*.857,stone,STONE);
    put(0,h+lift*.9,z,w*.41,lift*.19,d*.47,ink,VENT);
    for(const t of [-1,1])for(let k=-2;k<=2;k++){
      put(t*w*.425,h+lift*.5,z+k*.19*d,.42,lift,.76,stone);
      put(k*w*.197,h+lift*.5,z+t*.446*d,.52,lift,.33,edge,ALLOY);
    }
    put(0,top,z,w*.921,.56,d*.932,stone);
    put(0,top+.43,z,w*.876,.36,d*.917,metal,ALLOY);
    top+=.59;
  }
  if(h>62||seed%7===3){
    const length=4+(seed%6)*1.68;
    put(0,top+length*.16,0,.56,length*.34,.56,metal,ALLOY);
    put(0,top+length*.6,0,.14,length*.8,.14,steel,ALLOY);
    put(0,top+length,0,.27,.27,.27,0xec6446,LIGHT);
  }
  elevations(b,put,(part,span,axis)=>{
    const flank=(kind===0?.413:.39)*span,extent=h-4.78;
    for(const s of [-1,1]){
      const z=kind===2?.315:.18;
      part(flank*s,4.8+extent*.5,z,1.18,extent,.69,metal,VENT);
      const n=kind===2?3:2;
      for(let j=0;j<n;j++){
        const height=extent+.69+(n-j)*.58;
        part(flank*s+(j-(n-1)*.5)*.52,4.73+height*.5,z+.44,.198,height,.41,j%2?edge:stone,ALLOY);
      }
    }
    if(b.residential&&!axis)return;
    if(h>43&&kind!==1){
      const band=h-3.4*(3+seed%3);
      part(0,band,.22,span-.64,1.47,.6,ink,VENT);
      for(const s of [-1,1])part(0,band+s*.81,.31,span-.52,.17,.79,steel,ALLOY);
    }
  });
}

function annexBase(b,put){
  const {w,d,h,metal,stone}=b;
  highrise(b.annex,h+2.37,put);
  if(b.annex.name==='Mirador')poolTerrace(b,put,!!b.compactDeck);
  put(0,h+1.08,0,w*.89,2.21,d*.9,metal,VENT);
  put(0,h+2.15,0,w*.92,.36,d*.932,stone);
  put(0,h+2.37,0,w*.90,.12,d*.913,0xac9e87,STONE);
  for(const back of [false,true])elevations(b,put,(part,span,axis)=>{
    if(b.annex.name==='Mirador'||b.annex.name==='Quay'){
      // The open west terrace connects the two old roof gardens. Return the
      // rail only at the remaining east end of the lane.
      if(axis&&!back)return;
      if(!axis&&back){
        const half=w*.445,begin=-75.45-b.x;
        part(-(begin+half)*.5*b.frontZ,h+2.85,-d*.055,half-begin,1.01,.23,ink,RAIL);
        return
      }
    }
    const out=-(axis?w:d)*.055;
    part(0,h+2.85,out,span*.894,1.01,.23,ink,RAIL);
    part((back?-1:1)*span*.15,h+2.49,out+.147,span*.49,.89,.122,0xdbe29c,GARDEN);
  },back)
}

// Commercial podiums and mid-rise apartments. Existing balcony slabs run
// only along Z-facing walls, starting 3.3 m above the retail level.
function frontage(b,put){
  if(b.square)return squareCourt(b,put);
  const {w,d,h,kind,seed,stone,glass,metal,residential}=b;
  if(b.venue&&h<29)roofTerrace(b,put);
  else if(!b.annex&&h<29){
    const deck=2.01+((seed>>>4)%4)*.59;
    const offset=(seed%3-1)*w*.072;
    const width=w*(.59+((seed>>>5)%3)*.087);
    put(offset,h+deck*.5,0,width,deck,d*.51,kind===0?steel:metal,VENT);
    put(offset,h+deck+.12,0,width+.47,.39,d*.51+.48,stone);
    if(kind===1){
      put(-w*.27,h+2.1,d*.07,w*.23,4.2,d*.73,glass,CURTAIN);
      put(-w*.27,h+4.24,d*.07,w*.23+.48,.34,d*.73+.5,stone);
    }
    if(kind===0||kind===3){
      for(const s of [-1,1])put(s*w*.42,h+.69,0,.29,1.13,d*.81,steel,VENT);
      put(0,h+1.07,d*.405,w*.84,1.85,.32,metal,VENT);
    }
    // Paired condensers on sleepers, with a service duct to the penthouse.
    for(let j=0;j<2;j++){
      const x=offset+3.08*j-1.54,z=-d*.36;
      put(x,h+.41,z,2.42,.44,2.72,ink,ALLOY);
      put(x,h+1.04,z,2.23,1.06,2.45,steel,VENT);
      put(x,h+1.635,z,2.35,.175,2.55,pearl,ALLOY);
      put(x,h+1.73,z,1.67,.053,1.73,ink,VENT);
      put(x,h+.81,-.302*d,.66,.69,.14*d,steel,ALLOY);
    }
  }
  elevations(b,put,(part,span,axis)=>{
    const t=h-4.83,mid=4.79+t/2;
    podium(b,part,span,axis);
    // The three landmarks have bespoke upper floors and no false shopfronts.
    if(b.venue)return;
    if(h<29){
      part(0,h+.46,-.07,span-.18,.76,.32,stone);
      part(0,h+.865,-.07,span+.05,.12,.53,metal,ALLOY);
      if(kind===0||kind===3)part(0,h-.65,.14,span+.71,.19,.87,stone);
      if(!residential)for(const s of [-1,1]){
        const x=s*span*.391;
        part(x,mid,.16,1.97,t+.12,.52,ink,VENT);
        for(const k of [-1,0,1])part(x+.74*k,mid+.41,.489,.14,t+.91,.31,stone,ALLOY);
      }
    }
    if(residential&&!axis){
      const extent=Math.floor((h-8.1)/3.4)*3.4+4.6;
      for(const s of [-1,1]){
        part(s*(span*.325-.094),4.74+extent*.5,.53,.23,extent,1.43,stone);
        part(s*span*.185,4.74+extent*.5,.96,.089,extent,.25,steel,ALLOY);
      }
    }else if(residential){
      const bands=Math.floor((h-5.42)/3.4);
      // Eyebrows have returns at both ends. Alternate between the two
      // end bays, so the photograph in the middle stays unobstructed.
      for(let i=0;i<Math.min(7,bands);i++){
        const y=h-.8-i*3.4,side=(i+seed)%2?1:-1,u=span*.285*side;
        part(u,y,.42,span*.29,.17,1.06,stone);
        part(u+side*span*.142,y-.61,.42,.14,1.34,1.06,stone);
      }
    }else{
      const spacing=3.4*(kind===0?2:3);
      for(let y=11.28;y<h-.6;y+=spacing){
        const length=(kind===3?.57:.32)*span;
        const u=kind===3?0:span*.13*(seed%2?1:-1);
        part(u,y,.288,length,.157,.748,stone);
        part(u,y-.131,.628,length,.189,.094,metal,ALLOY);
      }
    }
    const extent=span*(axis?.40:.34);
    // Physical housings for the projecting commercial panels in streets.mjs.
    // Their print planes sit 1.266 m in front of the Z-facing shop walls.
    if(!axis&&b.billboard){
      for(const side of [-1,1]){
        part(side*5.23,7.71,1.152,.108,5.33,.34,metal,ALLOY);
        part(0,7.71+side*2.632,1.152,10.39,.109,.34,metal,ALLOY);
        for(const y of [5.53,9.89]){
          part(side*4.54,y,.506,.133,.178,1.18,steel,ALLOY);
          part(side*4.54,y,1.059,1.417,.147,.115,ink,ALLOY);
        }
      }
    }
    // The front of the existing Z-side canopy reaches 1.415 m. Carry its
    // original lip into the new fascia. The X side has a much shorter cap.
    const top=axis?3.39:3.12,reach=axis?1.93:1.71;
    const shade=kind===3||kind===1;
    part(0,top,reach/2-.03,extent,.17,reach+.09,shade?metal:stone,shade?ALLOY:STONE);
    part(0,top-.046,reach,extent+.09,.226,.13,metal,ALLOY);
    part(0,top-.149,reach+.031,extent+.04,.045,.081,seed%2?brass:steel,ALLOY);
    for(const s of [-1,1]){
      part(extent*.466*s,top-.086,reach*.5,.153,.24,reach,ink,ALLOY);
      if(kind===2||kind===1){
        const width=span*.156,x=s*span*.328;
        const out=axis?.725:.97;
        part(x,top-.352,out,width,.111,out*2+.106,pick(fabric,seed),CANVAS,.248);
        part(x,top-.635,out*1.986,width,.22,.09,pick(fabric,seed),CANVAS);
      }
    }
  });
}

function street(b,put){
  const {seed,stone,metal,h,residential}=b;
  elevations(b,put,(part,span,axis)=>bays(b,part,span,axis,true),true);
  elevations(b,put,(part,span,axis)=>{
    bays(b,part,span,axis,false);
    if(b.venue)return;
    // Place the double door between the precast columns. Keep the jambs
    // shallower than the player's separation from the collision surface.
    const u=span/12,top=axis?3.39:3.12,reach=axis?1.93:1.71;
    const width=2.32,accent=seed%3===1?brass:steel;
    const signWidth=axis?10:Math.min(span*.69,14),signY=axis?4.1:3.94;
    const signDepth=axis?.116:.149;
    for(const s of [-1,1]){
      part(s*(signWidth/2+.022),signY,signDepth*.45,.089,axis?.94:1.21,signDepth*1.64,metal,ALLOY);
      part(0,signY+s*(axis?.45:.587),signDepth*.45,signWidth,.059,signDepth*1.64,metal,ALLOY);
    }
    part(u,1.474,.037,width+.31,2.86,.144,reveal,ALLOY);
    part(u,2.61,.134,width,.405,.057,0x394c55,GLAZING);
    part(u,2.342,.154,width,.087,.119,accent,ALLOY);
    for(const s of [-1,1]){
      part(u+s*(width*.5+.083),1.521,.12,.19,2.946,.26,stone);
      part(u+s*.577,1.191,.133,1.093,2.207,.055,0x2a3a43,GLAZING);
      part(u+s*.577,.225,.168,1.117,.187,.03,metal,ALLOY);
      part(u+s*.137,1.201,.221,.031,.78,.039,accent,ALLOY);
      for(const y of [.88,1.52])part(u+s*.137,y,.19,.033,.047,.063,accent,ALLOY);
      part(u+s*1.282,2.138,.259,.083,.483,.045,0xffda9a,LIGHT);
      const edge=span*(axis?.40:.34)*.466*s;
      // Short diagonal brace underneath a wall-mounted steel cantilever.
      part(edge,top-.38,.62,.101,.105,1.35,metal,ALLOY,-.382);
      part(edge,top-.43,.085,.199,.819,.17,metal,ALLOY);
    }
    part(u,1.202,.151,.072,2.292,.09,accent,ALLOY);
    part(u,2.919,.15,width+.42,.169,.28,stone);
    for(const sign of [-1,1]){
      const x=sign*span*.091;
      part(x,top-.101,reach*.865,span*.14,.046,.122,0xffe5be,LIGHT);
    }
    // Narrow louvred panel shading the end bay, outside all poster positions.
    const side=seed%2?1:-1;
    const slot=side*span*.427;
    part(slot,1.712,.07,1.355,3.26,.205,metal,VENT);
    for(const s of [-1,1])part(slot+s*.734,1.712,.104,.091,3.26,.243,steel,ALLOY);
    if(residential&&!axis){
      // Split long sheets of balcony glass with rail fixings and returns.
      for(let y=7.9;y<Math.min(h-.2,27);y+=3.4){
        for(let i=-2;i<=2;i++)part(i*span*.108,y+.627,1.081,.062,1.12,.089,metal,ALLOY);
        if((Math.round(y/3.4)+seed)%2)part(span*.235*side,y+1.338,.48,.083,2.563,1.163,metal,VENT);
      }
    }else{
      for(let i=0;i<4;i++)part(side*span*.296,5.812+i*.427,.373,span*.137,.066,.91,accent,ALLOY,.228);
      for(const s of [-1,1])part(side*span*.296+s*span*.061,6.436,.28,.081,1.849,.71,metal,ALLOY);
    }
  });
}

const streetSign=v=>v-BLOCK*Math.floor(v/BLOCK)<BLOCK/2?-1:1;
function towers(world){
  const buildings=[];
  const billboards=new Set();
  const address=(x,z)=>Math.round(x*1000)+','+Math.round(z*1000);
  for(const [x,,z,w] of world.signs){
    if(w>11&&((Math.abs(x)<48&&Math.abs(z)<48)||Math.round(Math.abs(x+z))%7===2))
      billboards.add(address(x,z));
  }
  for(let i=0;i<world.boxes.length;i++){
    const [x,,z,w,,d,,type]=world.boxes[i];
    if(type!==5)continue;
    const main=world.boxes[i+1];
    if(!main||main[0]!==x||main[2]!==z||![4,6].includes(main[7]))continue;
    const h=main[1]+main[4]*.5;
    // Stable lot identity, independent of which streets were visited first.
    let key=(Math.imul(x*2,73856093)^Math.imul(z*2,19349663))>>>0;
    key=Math.imul(key^(key>>>16),0x45d9f3b)>>>0;
    const seed=(key^(key>>>16))>>>0;
    // Give Sol Plaza's approach streets distinct landmarks.
    let kind=seed%4;
    if(x===-39.5&&z===-39.5)kind=0;
    if(x===-39.5&&z===-164.5)kind=1;
    if((x===85.5&&z===-164.5)||(x===-39.5&&z===85.5))kind=2;
    if(x===85.5&&z===85.5)kind=3;
    const frontZ=streetSign(z),billboard=billboards.has(address(x,z+frontZ*(d*.5+.16)));
    const venue=world.venues?.find(v=>v.x===x&&v.z===z)?.id;
    const annex=sites.find(site=>site.x===x&&site.z===z);
    buildings.push({x,z,w,d,h,kind,seed,venue,billboard,annex,crown:crownAt(x,z),stone:pick(limestone,seed>>>4),glass:pick(azure,seed>>>8),
      metal:pick(mullions,seed>>>6),frontX:streetSign(x),frontZ,residential:main[7]===6,plans:[]});
  }
  buildings.push(...links(buildings),harborLot(),peninsulaLot(),plazaLot(),...canalLots());
  return buildings;
}

// Unreal's offline bake consumes the same lot decisions and transforms as
// the live instance stream. Keep details off the collision layer.
export function* districtPlans(world){
  for(const lot of towers(world)){
    if(lot.link||lot.canal){yield [0,plan(lot,skyline)];continue}
    const edge=Math.max(Math.abs(lot.x)-lot.w*.5,Math.abs(lot.z)-lot.d*.5);
    if(lot.h>=29||lot.annex||lot.crown||shoreTower(lot))yield [0,plan(lot,skyline)];
    if(edge<520)yield [1,plan(lot,frontage)];
    if(edge<365&&!lot.square)yield [2,plan(lot,street)];
  }
}

// Keep the tower silhouette and illuminated crowns, but skip the narrow
// mullions, trim and alternating balcony edges once they become subpixel.
function distantRoof(b,put){
  if(b.canal)return canalResidences(b,put,true);
  if(b.westQuay)return westQuay(b,put,true);
  if(b.link)return gallery(b,put,true);
  if(b.crown)return crown(b,put,true);
  if(b.harbor){
    waterfront(b,(x,y,z,w,h,d,tint,finish,...rotation)=>{
      // Inland only. The quay and pier footings are behind the seawall,
      // and the low viewing angle hides the deck behind its north rail.
      if(y<8&&w<16&&d<15)return;
      if(z>58&&(h<.3||z>73&&h<6.8))return;
      // The low vents on top of the hall and the back row of bridge
      // posts are hidden from inland by the fascia and the deck.
      if(y>25&&y<26&&w<4&&d<3&&z<6)return;
      if(y<3&&w<4&&d<4)return;
      if(z<-96&&h<2)return;
      if(y<26&&w<.31&&d<.31)return;
      put(x,y,z,w,h,d,tint,finish,...rotation);
    },true,put);
    return;
  }
  const tower=shoreTower(b);
  skyline(b.annex?.name==='Mirador'?{...b,compactDeck:true}:b,(x,y,z,w,h,d,tint,finish,...rotation)=>{
    // Balcony rails, window reveals and pergola slats merge at this distance.
    if((b.annex?.name==='Mirador'||b.annex?.name==='Quay')&&(h<.25||Math.min(w,d)<.25))return;
    if(!tower&&y<b.h&&Math.min(w,d)<.96)return;
    if(!tower&&h>1&&Math.min(w,d)<.9&&Math.max(w,d)>.61)return;
    if(!tower&&rotation[2]&&h<.3&&finish===STONE)return;
    if(tower&&y>b.h&&finish===STONE&&h<.41)return;
    if(tower&&finish===ALLOY&&Math.min(w,d)<.89&&Math.max(w,d)>.5)return;
    put(x,y,z,w,h,d,tint,finish,...rotation);
  });
}

export function architecture(scene,w,maps){
  const buildings=towers(w),material=finishes(maps);
  const tiers=[
    {name:'Silhouettes',build:skyline,round:true},
    {name:'Elevations',build:frontage},
    {name:'Storefronts',build:street}
  ];
  for(const layer of tiers){
    layer.fill=[stream(scene,material,layer.name,0)];
    if(layer.round)layer.fill.push(stream(scene,material,layer.name,1));
  }
  let px=Infinity,pz=Infinity,previous;
  return function update(position,profile='high'){
    const {x,z}=position;
    if(profile===previous&&(x-px)**2+(z-pz)**2<3.5**2)return;
    px=x;pz=z;previous=profile;
    const range=profile==='fast'?[475,130,60]:profile==='ultra'?[760,236,105]:[610,175,84];
    for(let i=0;i<tiers.length;i++){
      const layer=tiers[i];
      let changed=false;
      for(const b of buildings){
        if(i===0&&b.h<29&&!b.annex&&!b.crown&&!b.link&&!b.canal&&!shoreTower(b))continue;
        if(i>0&&(b.harbor||b.link||b.westQuay||b.canal||i===2&&b.square))continue;
        // Test the footprint instead of the lot centre to keep wide
        // storefronts stable while running along the pavement.
        const dx=Math.max(0,Math.abs(x-b.x)-b.w*.5);
        const dz=Math.max(0,Math.abs(z-b.z)-b.d*.5);
        const coastal=i===0&&b.z>660&&(b.westQuay||b.link||b.crown||shoreTower(b));
        // Above the strand the coastline stays visible past the street grid.
        // Avoid streaming distant shop fittings through intervening blocks.
        const streetRange=i===0?range[0]:Math.min(range[i],z>990?(i===1?126:51):z>525?(i===1?178:82):range[i]);
        const waterfrontRange=b.harbor?480:z>600&&coastal?Math.max(range[0],930):streetRange;
        const skylineRange=i===0?b.annex?.skylineRange:0;
        const limit=(b.canal?Math.max(0,1030-Math.max(0,z-160)):Math.max(waterfrontRange,skylineRange||0))+(b.plans[i]?11:0);
        const distanceSq=dx*dx+dz*dz;
        const active=distanceSq<limit*limit;
        // The tower lots are hundreds of metres wide. Use the inhabited
        // frontage for small details, not the near corner of a bounding box.
        const detail=b.annex?.name==='Mirador'?(profile==='fast'?119:165):b.westQuay?(z>1140||x< -295&&z>1002?650:0):
          b.harbor?(z>1032&&x> -295||z>1140?480:0):
          coastal&&z>1000?930:profile==='ultra'?238:215;
        const distant=active&&i===0&&(!detail||distanceSq>detail*detail);
        if(active===!!b.plans[i]&&(!active||i!==0||b.distant===distant))continue;
        if(i===0)b.distant=distant;
        // Reuse packed arrays after a respawn or a return to a streamed lot.
        const cache=b.cache??=[];
        const key=distant?3:i;
        b.plans[i]=active?(cache[key]??=plan(b,distant?distantRoof:layer.build)):null;
        changed=true;
      }
      if(changed)for(const fill of layer.fill)fill(buildings,i);
    }
  }
}
