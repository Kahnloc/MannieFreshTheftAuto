import * as T from './lib/three.js';
import {makeLanes,clearPaths,passPlayer} from './walking-space.mjs';
import {newBody,rest} from './actors.mjs';
import {patrons,seatedPose} from './patrons.mjs';
import {deckGuests} from './pool-terrace.mjs';
import {wardrobe} from './guest-wardrobe.mjs';
import {houseFill} from './house-light.mjs';
import {arcadeCrowd} from './avenue-light.mjs';
import {cafeGuests} from './cafe-guests.mjs';
import {fitGuestHands,handTones} from './visitor-hands.mjs';
import {fitGuestShoulders} from './visitor-shoulders.mjs';
import {athletes,basketball,ballPosition,practicePose} from './court-game.mjs';

// The first two loops follow the hotel pavement. On the plaza side a
// narrower lane clears the meters, oak, hydrant and the northern spawn.
const tau=Math.PI*2;
export const routes=[
  {vertical:true,centre:-17.02,start:-54,end:-22,radius:.97,speed:1.26},
  {vertical:false,centre:-17.78,start:-56,end:-22,radius:.91,speed:1.14},
  {vertical:true,centre:13.08,start:-58,end:-24,radius:.762,speed:1.32},
  // Leave the center of the inlaid aisle open for the player. These
  // loops stay between the outer edge of the inlay and the small tables.
  ...[-1,1].map(side=>({vertical:true,centre:-39.5+side*11.72,
    start:34.38,end:43.77,radius:.76,speed:side<0?1.15:1.21})),
  {vertical:false,centre:52.535,start:-54.79,end:-47.91,radius:.659,speed:1.04},
  {vertical:true,centre:-59.93,start:35.84,end:55.82,radius:.833,speed:1.32},
  {vertical:true,centre:106.94,start:-59,end:-36,radius:.78,speed:1.08},
  {vertical:true,centre:138.08,start:-68,end:-29,radius:.84,speed:1.22}
];
export const circumference=r=>2*(r.end-r.start)+tau*r.radius;
export function routePoint(r,metres){
  const span=r.end-r.start,bend=Math.PI*r.radius;
  const u=metres%circumference(r);
  const a=u<span?0:u<span+bend?(u-span)/r.radius:u<2*span+bend?Math.PI:Math.PI+(u-2*span-bend)/r.radius;
  const z=u<span?r.start+u:u<span+bend?r.end:u<2*span+bend?r.end-(u-span-bend):r.start;
  const side=r.centre+r.radius*Math.cos(a),along=z+r.radius*Math.sin(a);
  return r.vertical?[side,along,-a]:[along,side,Math.PI/2+a]
}

// angle measured from local +Z. Companions face one another. The coat
// palette uses the existing fabric mask and never recolours skin or hair.
const visitors=[
  [1,-20.05,-23.23,1.96],[4,-18.96,-23.55,-1.12],[3,-19.28,-22.52,-2.67],
  [0,-20.33,-28.80,.76],[5,-19.43,-28.08,-2.40],
  [3,-20.07,-33.55,1.24],[2,-19.47,-32.64,-2.66],[1,-19.03,-33.66,-1.14],
  [2,-20.10,-47.52,1.23],[4,-19.21,-46.84,-2.30],
  [5,-24.09,-22.97,.46],[2,-23.47,-22.09,-2.54],[0,-24.65,-21.86,2.56],
  [1,-30.85,-21.27,2.84],[3,-30.33,-22.26,-.52],
  [4,-45.38,-22.41,1.21],[0,-44.24,-22.04,-1.84],
  [0,-13.68,-19.71,.82],[3,-12.69,-19.25,-1.85]
];
const fabric=[0xe49b78,0xe5c195,0x819a92,0xca5662,0x769bd9,0xf8eee1,0x545d83,0xe9bb58,0x71adae,0x9d647e];
export const guests=visitors.map(([look,x,z,a],i)=>({look,x,z,a,path:-1,offset:0,
  compact:![2,5,6,7,8,9,14,13,15,16].includes(i)}));
for(const [path,group] of [
  [[0,1.1],[3,3.3],[2,11.8],[4,22.9],[5,24.4],[1,37.2],[0,46],[2,58.3],[5,60]],
  [[1,5],[2,14.3],[0,27],[3,28.4],[5,41],[4,50.1],[3,63]],
  [[1,2],[4,9.1],[2,11.83],[0,27.5],[5,28.84],[3,41],[2,58.17],[1,65.1]]
].entries()){
  for(const [i,[look,offset]] of group.entries())
    guests.push({look,path,offset,compact:i%3!==1})
}
for(const [look,x,z,a,compact] of [
  [2,12.49,-16.27,1.15,true],[5,13.52,-15.93,-1.75,true],
  [0,15.74,-20.65,-.25,true],[1,15.22,-19.55,2.63,false],
  [3,15.91,-34.71,-2.05,true],[4,15.14,-35.65,.56,true],
  [1,16.35,-51.35,1.4,false],[0,17.49,-51.42,-1.53,false],
  // Hotel arrivals leave the middle of the pavement and lobby axis open.
  [5,-14.73,-24.48,-1.11,true],[2,-15.19,-25.39,1.99,false],[0,-14.7,-26.23,.06,true],
  [4,-19.55,-36.17,-1.22,true],[0,-20.44,-35.74,1.99,false],
  [3,-19.26,-42.68,-.97,true],[5,-20.22,-42.27,1.86,true],[1,-20.37,-43.41,.64,false],
  [0,-14.43,-43.17,-.83,true],[4,-15.18,-42.58,2.16,false],
  [2,-20.25,-51.28,.97,true],[1,-19.32,-50.93,-2.33,true],
  [5,-19.36,-52.18,-.41,false],[4,-17.54,-69.58,-1.1,true],
  [2,-18.55,-69.25,1.94,false],[3,-18.42,-70.44,.23,true],
  [1,-17.14,-75.57,-.57,false],[0,-17.83,-74.51,2.62,true]
])guests.push({look,x,z,a,path:-1,offset:0,compact});
guests.forEach((p,i)=>{
  p.tint=fabric[(i*7+p.look*3)%fabric.length];
  p.phase=(i*.61803399)%1;
  p.scale=.918+.018*((i*5+1)%7);
  p.period=3.2+.23*((i*7+4)%9);
});
for(const [path,look,offset,tint] of [[3,3,.24,0xe2ac85],[3,0,12.11,0x784153],
  [4,4,1.96,0x845b83],[4,1,13.65,0xe1c094],
  [3,5,4.86,0xe1b6a1],[3,2,7.16,0x629c85],[3,4,17.96,0xede6cc],
  [4,2,6.28,0xe95982],[4,5,9.05,0x43a689],[4,0,18.94,0xe8dec3],
  [5,0,2.26,0x893a36],[5,5,13.26,0x34304c],
  [6,2,42.11,0xe67742],[6,3,9.21,0xa25c46],[6,4,17.32,0xffd276],
  [6,1,26.7,0x6076a3],[6,0,34.74,0xe6c785]]){
  guests.push({path,look,offset,tint,y:path===6?.056:.086,phase:offset*.83%1,scale:.97,period:4,compact:true})
}
// Two companions wait at the side of the glass, clear of the centre door.
guests.push(
  {look:5,x:-58.18,z:49.96,a:-.28,tint:0x6e7f7c,path:-1,phase:.31,scale:1,period:4.71,offset:0,compact:true},
  {look:0,x:-58.17,z:50.94,a:-2.91,tint:0x806338,path:-1,phase:.63,scale:.932,period:3.92,offset:0,compact:true}
);
guests.push(...deckGuests);
// Pairs and single walkers move between the two pools of light. The
// second route faces the water on one leg and the shops on the return.
for(const [path,offsets] of [[7,[1,2.33,9.1,13.2,14.57,22,26.2,28,37,42.1]],
                            [8,[7,8.42,23,29,30.33,46,53,61,62.29,74]]]){
  for(const [i,offset] of offsets.entries()){
    const look=[0,3,2,1,4,5,2,3,1,5][(i+path)%10];
    guests.push({look,path,offset,phase:(.37*i+.17*path)%1,period:4,
      tint:fabric[(i*7+path)%fabric.length],y:.056,scale:.932+.019*((3*i+path)%6),compact:true})
  }
}
for(const [look,x,z,a] of [[0,104.78,-44.1,-.82],[3,104.02,-43.29,2.47],
  [5,103.51,-73.88,-.52],[2,102.87,-72.98,2.45]]){
  guests.push({look,x,z,a,path:-1,y:x<104.5?.071:.056,phase:look*.15,scale:.98,
    offset:0,tint:fabric[(look+2)%10],period:3.12+look*.237,compact:true})
}
// A group outside the bar, friends meeting below the awning and a pair
// waiting on the street side. Leave both walking lanes and the entrance free.
for(const [i,[look,x,z,a,tint]] of [
  [1,104.88,-39.56,.21,0xddd4bd],[4,105.15,-38.48,-2.64,0xc05458],
  [5,104.18,-38.24,2.24,0x856b8c],
  [2,109.16,-42.21,.94,0xa9a27f],[3,110.04,-41.59,-2.16,0x5f6373],
  [5,105.05,-47.37,-2.86,0x508779],[0,104.70,-48.51,.42,0xf9ad6c]
].entries())guests.push({look,x,z,a,tint,path:-1,y:.056,phase:(.67+i*.386)%1,
  scale:.925+.017*((i*3+1)%7),offset:0,period:3.3+.129*((i*7)%12),compact:i!==2});
// Guests linger in pairs at the windows and look in from the counter.
// Leave the end of each bar and the middle of the rear passage clear.
for(const [i,[look,x,z,a,colour]] of [
  [5,98.64,-44.16,.994,0xff9e76],[2,99.66,-43.65,-2.20,0x7cbeda],
  [0,99.62,-49.16,-2.02,0x6c353d],[1,98.61,-49.61,1.18,0xddab72],
  [4,100.03,-52.49,-2.97,0xe877a4],[3,99.94,-56.58,-.69,0x749485],
  [1,98.72,-81.91,1.65,0xdf6263],[3,99.89,-82.02,-1.29,0x3f7298],
  [2,98.63,-73.55,1.48,0xe98354],[4,99.75,-73.61,-1.39,0xb3bedd]
].entries())guests.push({look,x,z,a,path:-1,y:.056,phase:(.17+.381*i)%1,
  scale:.939+.017*((3*i)%6),offset:0,tint:colour,period:3.16+(i*7%11)*.124,compact:true});
export function promenadeAt(p,time){
  if(p.path<0)return [p.x,p.z,p.a,p.phase+time/p.period];
  const r=routes[p.path],distance=time*r.speed;
  return [...routePoint(r,p.offset+distance),p.phase+distance/(1.25*p.scale)]
}

const vec=(...v)=>new T.Vector3(...v);
const axis=vec(0,-1,0),pi=Math.PI;
// A full stride is 1.25 m. During stance, the foot travels backwards at
// exactly the root speed. The swing starts and ends with the same slope.
export function footfall(t){
  const u=t-Math.floor(t);
  if(u<=.54)return [-1.25*(u-.27),0,0];
  const f=(u-.54)/.46,arc=Math.sin(pi*f);
  return [-1.25*(u-.27)+1.25*f*f*(3-2*f),.113*arc*arc,.43*arc*Math.cos(pi*f)]
}
export function pedestrianPose(body,look,walk,phase,kneeBend=0){
  const b=body.skeleton.bones,t=phase*tau;
  const gesture=walk?0:Math.max(0,Math.sin(t))**2;
  // Preserve the planted-foot trajectory. Vary the upper body's carriage,
  // gaze, shoulder lead and elbow flexion for each walking silhouette.
  const pace=look%3,carry=look===0||look===3,glance=Math.sin(t+.92*look);
  const sway=walk?Math.sin(t-.27):Math.sin(t+.83);
  const hip=b[0],head=b[1];
  // Rise over the planted leg. The opposite shoulder leads as each foot
  // lands and the hip on the landing side rotates forward with the step.
  hip.position.set((walk?-.031:.027)*sway,walk?.877-.027*Math.cos(t*2):.902+.003*Math.sin(t*2),-.045);
  hip.position.y-=kneeBend;
  hip.rotation.set(walk?.024+.023*pace:.018+.023*gesture,walk?(.096+.032*pace)*Math.cos(t):.074*sway,walk?(.021+.009*pace)*sway:-.027*sway,'YXZ');
  const spine=i=>rest[i].clone().sub(rest[0]).applyQuaternion(hip.quaternion).add(hip.position);
  head.position.copy(spine(1));
  head.rotation.set(.029+(walk?.018*Math.sin(t*2):.072*gesture),walk?.054*sway+.062*glance+(look%2?1:-1)*(.046+.063*pace):.187*Math.sin(t-.28),.019*sway);
  for(const side of [-1,1]){
    const i=side<0?2:8;
    const wave=!walk&&side===(look%2?1:-1);
    const tucked=carry&&side===(look%2?-1:1);
    const swing=walk?side*(tucked?.139:.223+.065*pace)*Math.cos(t-.23-.049*pace)-.073:wave?-.065+.265*gesture:-.06+.051*sway;
    const fore=swing+(walk?(tucked?.93:.248+.076*pace)+.095*side*Math.cos(t-.37):wave?1.12+.41*gesture+.09*(look%3):.34);
    // Let the elbow fall closer to the ribs with a small outward movement
    // on the back swing. Keep room for the sweater and the bent carry arm.
    const flare=(look===4?.255:look===2?.235:look===5?.173:.205)
      +(tucked||wave?.035:0)+.038*Math.max(0,-swing);
    const line=vec(side,0,0),upper=vec(side*flare,-Math.cos(swing),Math.sin(swing)).normalize();
    const lower=vec(side*(wave?-.31-.1*sway:walk&&tucked?-.34:.038),-Math.cos(fore),Math.sin(fore)).normalize();
    b[i].position.copy(spine(i));b[i].quaternion.setFromUnitVectors(line,upper);
    b[i+1].position.copy(b[i].position).addScaledVector(upper,.311);
    b[i+1].quaternion.setFromUnitVectors(line,lower);
    b[i+2].position.copy(b[i+1].position).addScaledVector(lower,.244);
    b[i+2].quaternion.copy(b[i+1].quaternion);

    const [step,lift,pitch]=walk?footfall(phase+(side===1?.5:0)):[side*(look%2?-.061:.062),0,0];
    const thigh=b[i+3],shin=b[i+4],shoe=b[i+5];
    thigh.position.set(hip.position.x+side*.101,hip.position.y-.005,-.04-(walk?side*.033*Math.cos(t):0));
    shoe.position.set(side*(walk?.087:.141),.104+lift,-.079+step);
    const reach=shoe.position.clone().sub(thigh.position);
    const d=reach.length(),n=reach.normalize(),pole=vec(0,0,1).addScaledVector(n,-n.z).normalize();
    const k=(.405**2-.398**2+d*d)/(2*d);
    shin.position.copy(thigh.position).addScaledVector(n,k).addScaledVector(pole,Math.sqrt(Math.max(0,.405**2-k*k)));
    thigh.quaternion.setFromUnitVectors(axis,shin.position.clone().sub(thigh.position).normalize());
    shin.quaternion.setFromUnitVectors(axis,shoe.position.clone().sub(shin.position).normalize());
    shoe.rotation.set(pitch,side*.094,0)
  }
  return body
}

// Guests never enter the simulation, aim labels, navmesh or scoreboard.
export function guestSource(source,look){
  const geo=new T.BufferGeometry();
  for(const [key,attr] of Object.entries(source.geo.attributes)){
    geo.setAttribute(key,['position','_fabric','skinWeight','normal'].includes(key)?attr.clone():attr);
  }
  geo.setIndex(source.geo.index);
  const {position,uv,_fabric,_cavity,skinIndex,skinWeight,normal}=geo.attributes;
  fitGuestHands(position.array,uv.array,_fabric.array,_cavity.array);
  if(skinIndex&&skinWeight)fitGuestShoulders(position.array,skinIndex.array,skinWeight.array,normal?.array,look);
  return {geo,material:source.material};
}

export function guestLevels(sources,lod,mobile){
  let at=0;
  const indices=new Uint16Array(lod);
  const levels=[sources.map(source=>source.geo)];
  for(let i=0;i<(mobile?3:1);i++)levels.push(sources.map(({geo})=>{
    // A zero introduces the triangle count on layers above 65,535 indices.
    const length=indices[at++]||indices[at++]*3,out=new T.BufferGeometry();
    for(const key in geo.attributes)out.setAttribute(key,geo.attributes[key]);
    if(!length||length%3||at+length>indices.length)throw Error('Rebuild promenade levels of detail');
    out.setIndex(new T.BufferAttribute(indices.subarray(at,at+length),1));
    at+=length;return out
  }));
  if(at!==indices.length)throw Error('Unexpected pedestrian data');
  return levels;
}

// Use angular size so ADS brings the extra detail back. Separate thresholds
// on approach and retreat prevent flicker when a guest pauses at a boundary.
const ranges=[7.2,11.3,31];
export function guestLevel(distance2,zoom,previous=-1){
  for(let i=0;i<ranges.length;i++){
    const limit=ranges[i]*zoom*(previous===i?1.06:1);
    if(distance2<limit*limit)return i;
  }
  return ranges.length;
}

export function promenade(scene,avatars,mobile,plane,material,lod,phase){
  const sources=avatars.map(guestSource),levels=guestLevels(sources,lod,mobile);
  const bounds=new T.Sphere(vec(),1.35),frustum=new T.Frustum(),projection=new T.Matrix4();
  const people=guests.concat(athletes,patrons,cafeGuests);
  const shadowCount=people.length*3;
  const shade=new T.InstancedMesh(plane,material,shadowCount),contact=new T.Object3D();
  const ball=new T.Mesh(basketball(),new T.MeshStandardMaterial({vertexColors:true,roughness:.72}));
  ball.castShadow=!mobile;ball.visible=false;scene.add(ball);
  shade.frustumCulled=false;
  scene.add(shade);
  const members=people.filter(p=>!mobile||p.compact||p.path===-3).map(p=>{
    const body=newBody(sources[p.look]),mat=body.material;
    const tint=new T.Color(p.tint);
    mat.roughness=.67;mat.metalness=.01;
    const [r,g,b]=handTones[p.look];
    const hand=new T.Color().setRGB(r/255,g/255,b/255,T.SRGBColorSpace);
    mat.customProgramCacheKey=()=> 'pavement-guests-v5';
    mat.onBeforeCompile=shader=>{
      shader.uniforms.handTone={value:hand};
      shader.uniforms.clothHue={value:tint};
      shader.uniforms.guestStyle={value:p.look};
      shader.uniforms.streetPhase=phase;
      shader.vertexShader='attribute float _fabric;varying float fabricMask;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nfabricMask=_fabric>.60?_fabric:clamp(floor((position.y-.72)*125.+.5),0.,143.)/255.;');
      shader.fragmentShader=`uniform vec3 clothHue,handTone;uniform float streetPhase,guestStyle;varying float fabricMask;
        vec3 guestCloth(vec3 Photo,vec3 Hue,float Code,vec3 Skin,float Style){${wardrobe}}
        vec3 houseLight(vec3 P,vec3 N,vec3 V,vec3 Pigment,float Phase){${houseFill}}
        `+shader.fragmentShader
        .replace('#include <color_fragment>',`#include <color_fragment>
          diffuseColor.rgb=guestCloth(diffuseColor.rgb,clothHue,fabricMask,handTone,guestStyle);`)
        .replace('#include <opaque_fragment>',`
          // Broad amber light from the canopy and a narrow coral rim on
          // the street side. Reconstruct world position after skinning.
          vec3 guestWS=cameraPosition-inverseTransformDirection(vViewPosition,viewMatrix)*length(vViewPosition);
          vec3 guestNormal=normalize(inverseTransformDirection(normal,viewMatrix));
          outgoingLight+=houseLight(guestWS,guestNormal,normalize(cameraPosition-guestWS),diffuseColor.rgb,streetPhase);
          if(guestWS.z>26. && guestWS.x< -22. && guestWS.x> -57.){
            vec3 n=normalize(inverseTransformDirection(normal,viewMatrix));
            vec3 entry=vec3(-56.86,2.18,52.55)-guestWS;
            float day=(1.-smoothstep(.05,.7,streetPhase))*(1.-smoothstep(1.5,11.,length(entry)));
            float fill=day*(.18+.8*max(0.,dot(n,normalize(entry))));
            vec3 window=vec3(.83,.93,1.)*fill;
            float bounce=.21+.34*max(0.,n.y);
            vec3 lamps=mix(vec3(1.,.59,.31),vec3(.92,.82,.69),smoothstep(47.,50.,guestWS.z));
            outgoingLight+=(diffuseColor.rgb+.009)*(window+lamps*bounce);
          }else if(streetPhase>.5){
            vec3 faceWS=normalize(inverseTransformDirection(normal,viewMatrix));
            vec2 edge=guestWS.xz+vec2(21.54,24.55);
            vec2 d=max(edge,vec2(0.));
            float fall=1.-smoothstep(2.,10.,length(d));
            vec3 warm=normalize(vec3(-d.x,4.-guestWS.y,-d.y));
            vec3 strip=normalize(vec3(d.x,.72,d.y));
            vec3 amber=vec3(1.08,.65,.32)*(.095+.69*max(dot(faceWS,warm),0.));
            vec3 pink=vec3(.87,.066,.30)*pow(max(dot(faceWS,strip),0.),2.);
            float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
            vec3 wardrobeColor=diffuseColor.rgb,crowdLight=vec3(0.);
            ${arcadeCrowd}
            outgoingLight+=crowdLight;
            outgoingLight+=fall*(diffuseColor.rgb*(amber+pink)+rim*(.087*amber+.14*pink));
            vec2 plaza=guestWS.xz-vec2(14.,-36.);
            float east=(1.-smoothstep(2.,8.,abs(plaza.x)))*(1.-smoothstep(21.,27.,abs(plaza.y)));
            vec3 lamp=normalize(vec3(-.46,.73,.37));
            vec3 gold=vec3(1.,.61,.29)*(.18+.72*max(dot(lamp,faceWS),0.));
            vec3 blue=vec3(.039,.55,1.)*(.06+.43*max(-faceWS.x,0.));
            outgoingLight+=east*(diffuseColor.rgb*(gold+blue)+rim*(.12*gold+.08*blue));
            vec2 bar=abs(guestWS.xz-vec2(19.96,-32.88));
            float booth=(1.-smoothstep(1.7,3.27,bar.x))*(1.-smoothstep(8.71,10.,bar.y));
            float bounce=.19+.89*max(dot(faceWS,normalize(vec3(-.46,.74,.23))),0.);
            float seated=smoothstep(6.69,7.04,bar.y);
            float upper=smoothstep(.13,1.36,guestWS.y);
            float shelter=booth*seated*(1.-upper);
            outgoingLight+=booth*(vec3(.89,.53,.43)*diffuseColor.rgb*bounce+
              vec3(.96,.11,.28)*rim*.14);
            outgoingLight*=1.-.69*shelter;
          }
          #include <opaque_fragment>`)
    };
    body.scale.setScalar(p.scale);body.visible=false;body.castShadow=!mobile;
    scene.add(body);
    return {p,body,until:-1,level:-1}
  });
  const lanes=makeLanes(routes);
  let seconds=-1,last=0;
  return (cam,time,clock,players=[])=>{
    clearPaths(lanes,players);
    const delta=Math.max(0,time-last);last=time;
    seconds+=delta;
    seconds=Math.abs(clock-seconds)>.5?clock:T.MathUtils.lerp(seconds,clock,Math.min(1,delta*3));
    shade.count=0;
    cam.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
    ball.position.copy(ballPosition(seconds));
    ball.rotation.x=seconds*Math.PI*2;
    ball.visible=ball.position.distanceToSquared(cam.position)<(mobile?66:103)**2;
    const zoom=mobile?Math.max(1,Math.tan(Math.PI/5)/Math.tan(cam.fov*Math.PI/360)):1;
    for(const m of members){
      const {p,body}=m;
      const pose=promenadeAt(p,seconds);
      if(p.path>=0)passPlayer(lanes[p.path],m,pose,seconds,p.scale);
      const [x,z,a,phase]=pose;
      const floor=p.y??.056;
      bounds.center.set(x,floor+.914,z);
      const d=bounds.center.distanceToSquared(cam.position);
      const seated=p.path===-3;
      const inside=seated||(p.path>=3&&p.path<=5);
      const range=inside?(mobile?(p.compact?24:15):39):(mobile?66:103);
      body.visible=d<range**2&&d>.46**2&&(!inside||cam.position.y<9)&&frustum.intersectsSphere(bounds);
      if(!body.visible){m.until=-1;m.level=-1;continue}
      m.level=mobile?guestLevel(d,zoom,m.level):(d<23**2?0:1);
      body.geometry=levels[m.level][p.look];
      body.position.set(x,floor,z);body.rotation.y=a;
      contact.position.set(x,floor+.008,z);contact.rotation.set(-Math.PI/2,a,0,'YXZ');
      if(seated){contact.position.x+=.426*Math.sin(a);contact.position.z+=.426*Math.cos(a)}
      contact.scale.set(1.14*p.scale,.93*p.scale,1);contact.updateMatrix();
      shade.setMatrixAt(shade.count++,contact.matrix);
      if(seated){
        // The sole is a little forward of the ankle. The same two contact
        // shadows follow the planted left and right feet in the native game.
        const lead=p.look%2?1:-1;
        for(const side of [-1,1]){
          const along=.481+lead*side*.048,right=side*.154;
          contact.position.set(x+along*Math.sin(a)+right*Math.cos(a),floor+.009,
            z+along*Math.cos(a)-right*Math.sin(a));
          contact.scale.set(.32,.51,1);contact.updateMatrix();
          shade.setMatrixAt(shade.count++,contact.matrix);
        }
      }
      if(seconds>=m.until||seconds<m.until-.2){
        if(seated)seatedPose(body,p.look,phase);
        else if(p.path===-2)practicePose(body,p,phase,pedestrianPose);
        else pedestrianPose(body,p.look,p.path>=0,phase);
        m.until=!mobile&&d<12**2?seconds:seconds+1/(d<23**2?45:d<42**2?28:15)
      }
      // Use the displayed pose, even when distant guests update at a
      // lower rate. Reuse the floor batch and contract each patch as
      // the shoe lifts. Court players can be above a different surface.
      if(!seated&&p.path!==-2&&d<22**2){
        const sin=Math.sin(a),cos=Math.cos(a);
        for(let i=7;i<=13;i+=6){
          const foot=body.skeleton.bones[i].position;
          const weight=1-T.MathUtils.smoothstep(foot.y,.105,.201);
          if(weight<.025)continue;
          const along=(foot.z+.096)*p.scale,right=foot.x*p.scale;
          contact.position.set(x+along*sin+right*cos,floor+.009,z+along*cos-right*sin);
          const k=p.scale*Math.sqrt(weight)*(1-T.MathUtils.smoothstep(d,15**2,22**2));
          contact.scale.set(.32*k,.54*k,1);contact.updateMatrix();
          shade.setMatrixAt(shade.count++,contact.matrix)
        }
      }
    }
    shade.instanceMatrix.needsUpdate=true
  }
}
