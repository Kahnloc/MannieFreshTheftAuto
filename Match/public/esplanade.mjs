import * as T from './lib/three.js';
import {salons,canopy,first,floorPitch,clubWindows} from './esplanade-plan.mjs';

// Steel span from the second salon to the existing light standard on
// the seawall side. These are the opal centres used by avenueGlints.
export const strandLamps=[
  [114.65,7.94,-85.30,0xff278b],
  [121.40,6.89,-86.87,0x0adeff],
  [127.30,6.09,-88.25,0xff278b]
];
function strandLights(part,mobile){
  const bronze=0x432f32,brass=0xc8884b;
  const lamps=strandLamps.map(([x,y,z])=>new T.Vector3(x,y+.64,z));
  const span=[new T.Vector3(104.81,11.2,-83),...lamps,new T.Vector3(136.92,6.04,-90.5)];
  const up=new T.Vector3(0,1,0);
  function lead(a,b,r){
    const v=b.clone().sub(a),length=v.length();
    const rod=new T.CylinderGeometry(r,r,length,mobile?3:8,1,true);
    rod.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,v.normalize()));
    const mid=a.clone().lerp(b,.5);
    part(rod,false,bronze,mid.x,mid.y,mid.z);
  }
  for(let j=1;j<span.length;j++)lead(span[j-1],span[j],.024);
  for(const a of [span[0],span.at(-1)])
    part(new T.BoxGeometry(),false,bronze,a.x,a.y,a.z,.41,.26,.32);
  const sides=mobile?5:20;
  const skirt=new T.CylinderGeometry(.15,.41,.13,sides,1,true);
  const shade=new T.CylinderGeometry(.31,.224,.45,sides);
  for(const [i,[x,y,z,tint]] of strandLamps.entries()){
    lead(lamps[i],new T.Vector3(x,y+.263,z),.036);
    part(skirt,false,brass,x,y+.272,z);
    part(shade,true,tint,x,y,z);
    if(mobile)continue;
    for(const [h,r,c] of [[.339,.16,bronze],[.211,.414,bronze],[.171,.31,brass],[-.214,.24,brass],[-.255,.175,bronze]])
      part(new T.CylinderGeometry(r,r,.041,20),false,c,x,y+h,z);
    for(let k=0;k<6;k++){
      const ang=k*Math.PI/3,dx=Math.sin(ang),dz=Math.cos(ang);
      lead(new T.Vector3(x+.31*dx,y+.207,z+.31*dz),new T.Vector3(x+.225*dx,y-.207,z+.225*dz),.012);
    }
  }
}

// The long views face the water. Both ends turn through 180 degrees so
// the street elevation carries round into the pedestrian crossing.
export function strandArcade({part,oval,box,drum,stem,globe,mobile,guests}){
  const chalk=0xffdbba,brass=0xc8884b,ink=0x151d2b,coral=0xff1c87,
    jade=0x00e4fa,amber=0xffbd79,plum=0x562035,wood=0x813e2f;
  const plane=new T.PlaneGeometry();
  // Reserve the full-resolution column mesh for structural sections.
  const bottle=new T.CylinderGeometry(1,1,1,mobile?6:11);
  // Bottles rest on a solid shelf. Keep the top cap and spend the
  // underside triangles on hanging lights and raised glassware.
  const flask=bottle.clone();
  const bottom=flask.groups.at(-1);
  flask.setIndex(Array.from(flask.index.array.slice(0,bottom.start)));
  const hoop=new T.TorusGeometry(1,.019,mobile?3:7,mobile?24:56).rotateX(Math.PI/2);
  const shade=new T.CylinderGeometry(.62,1,1,mobile?9:18,1,true);
  const tiers=new Map();
  strandLights(part,mobile);
  for(const {x,z,r,half,tiers:count,bar} of salons){
    const near=z>-62.5,lens=near?coral:jade;
    const rib=(rad,y,h,c,lit=false,finish=0)=>{
      const id=rad+'-'+h;
      if(!tiers.has(id))tiers.set(id,oval(rad,half,h,mobile?14:30));
      part(tiers.get(id),lit,c,x,y,z,1,1,1,0,finish)
    };
    const slab=(c,px,y,pz,w,h,d,t=0,lit=false,a=0)=>part(box,lit,c,px,y,pz,w,h,d,a,t);
    function disc(px,y,pz,radius,h,c,lit=false,t=0){
      part(t===5&&radius<.09?flask:drum,lit,c,px,y,pz,radius,h,radius,0,t)
    }
    // Recessed lounge windows behind the open bar. Sunken banquettes,
    // pleated curtains and pendant shades sit behind actual glass. Keep
    // the rear facing the plaza finished with bronze frames and a plinth.
    for(const bay of clubWindows({x,z,bar})){
      const {x:cx,z:cz,width:w,length:d}=bay,front=cx+w/2,rear=cx-w/2;
      const cloth=near?0x882b47:0x136061;
      const wall=(c,px,y,t,h,kind=0,lit=false)=>slab(c,px,y,cz,t,h,d,kind,lit);
      wall(0x311f2a,rear+.041,2.32,.082,4.60,1);
      wall(0x72504b,cx,.247,w,.47,3);
      wall(ink,cx,4.116,w-.057,1.02);
      wall(brass,cx,.512,w,.072,2);
      wall(lens,cx,3.636,w,.036,0,true);
      wall(brass,cx,3.735,w,.064,2);
      wall(ink,cx,3.895,w,.204);
      wall(near?0x69383b:0x503947,rear+.103,2.157,.04,2.842,0,true);
      wall(cloth,rear+.314,1.162,.245,1.185,4);
      wall(0x402128,rear+.471,.679,.756,.314,1);
      wall(cloth,rear+.477,.895,.808,.141,4);
      wall(0xe99058,front-.039,.682,.065,.041,0,true);
      wall(ink,front-.054,.598,.106,.129);
      for(const side of [-1,1]){
        slab(wood,cx,2.317,cz+side*(d/2-.049),w,4.605,.098,1);
        for(let j=0;j<(mobile?3:7);j++){
          const s=cz+side*(d/2-.135-j*(mobile?.192:.091));
          slab(j%2?0x642031:0xb65c51,rear+.286,2.624,s,.199,1.98,mobile?.202:.097,4,false,side*(j%2?-.32:.27));
        }
      }
      for(let i=0;i<3;i++){
        const at=cz+(i-1)*d/3;
        part(plane,'glass',near?0xad7799:0x7199aa,front-.041,2.14,at,d/3,2.931,1,Math.PI/2);
        for(const sign of [-1,1]){
          const px=sign<0?rear+.039:front-.031;
          slab(brass,px,2.183,at-d/6+.026,.058,3.276,.052,2);
          slab(ink,px,2.12,at,.051,2.956,.031);
        }
        if(!mobile)for(let j=-3;j<=3;j++){
          slab(j===0?brass:wood,rear+.136,2.545,at+j*.161,.045,1.632,.037,j===0?2:1);
        }
        if(i===1)continue;
        const lamp=front-.369;
        part(stem,false,brass,lamp,3.27,at,.016,.688,.016,0,2);
        part(shade,false,ink,lamp,2.846,at,.326,.274,.326,0,2);
        part(globe,true,amber,lamp,2.715,at,.308,.111,.308);
        part(bottle,false,brass,lamp,.934,at,.046,.901,.046,0,2);
        part(bottle,false,0xdeab92,lamp,1.382,at,.304,.067,.381,0,3);
        if(!mobile)for(const shift of [-.13,.13]){
          part(flask,false,0xd69358,lamp+.107,1.504,at+shift,.048,.183,.048,0,5);
        }
      }
      for(let i=-1;i<=1;i++){
        const top=2.992-.391*Math.abs(i);
        slab(brass,rear+.017,2.065,cz+i*.32,.043,top,.061,2);
        slab(amber,rear+.012,2.065,cz+i*.32,.035,top-.126,.025,0,true);
      }
    }
    // Bronze shoes, recessed collars and fluted piers carry the two
    // lounges, leaving the middle and both ends open at street level.
    for(const dz of [-half,0,half])for(const dx of [-3.38,3.38]){
      if(dx<0&&Math.abs(z+dz-bar)<=3)continue;
      const px=x+dx,pz=z+dz;
      disc(px,2.33,pz,.335,4.6,near?plum:0x153e4a,false,3);
      disc(px,.252,pz,.39,.385,ink);
      disc(px,.51,pz,.373,.131,brass,false,2);
      disc(px,.601,pz,.368,.041,amber,true);
      disc(px,4.21,pz,.39,.29,brass,false,2);
      disc(px,4.386,pz,.49,.061,lens,true);
      disc(px,4.515,pz,.646,.198,ink);
      const flutes=mobile?6:13;
      for(let j=0;j<flutes;j++){
        const a=Math.PI*2*j/flutes;
        slab(brass,px+.337*Math.sin(a),2.338,pz+.337*Math.cos(a),.039,3.434,.039,2,false,a)
      }
    }
    // Stone counter and backlit bottle screens over the existing cover.
    slab(0xd6ab87,98.5,1.491,bar,5.069,.122,2.226,3);
    // A pair of suspended opal rings marks the open counter, just
    // inside the drip line. Keep the player lane free at both ends.
    for(const [radius,y,c] of [[1.54,3.51,lens],[1.31,3.342,near?0xff79ac:0x8adcff]]){
      part(hoop,true,c,99.61,y,bar,radius,.88,radius*.701);
      if(!mobile)part(hoop,false,brass,99.61,y+.051,bar,radius,1.72,radius*.701,0,2);
      for(const a of [0,2.094,4.189]){
        const px=99.61+radius*Math.cos(a),pz=bar+.701*radius*Math.sin(a);
        part(stem,false,brass,px,(4.62+y)*.5,pz,.012,4.62-y,.012,0,2);
      }
    }
    for(const s of [-1,1])for(let i=0;i<(mobile?2:4);i++){
      const px=98.474+i*(mobile?1.63:.604),pz=bar+s*.765;
      if(!mobile)part(flask,false,0x43252c,px,1.565,pz,.107,.024,.107,0,2);
      part(flask,false,i%2?0x36a0a6:0xf5a652,px,mobile?1.644:1.668,pz,.063,.184,.063,0,5);
      if(!mobile)part(flask,false,0xffcc9f,px,1.764,pz,.066,.014,.066,0,2);
    }
    for(const s of [-1,1]){
      slab(wood,98.5,.793,bar+s*1.108,5,1.281,.028,1);
      slab(brass,98.5,.23,bar+s*1.132,5,.047,.043,2);
      slab(lens,98.5,1.367,bar+s*1.131,5,.038,.035,0,true)
    }
    slab(0x233344,101.012,.761,bar,.035,1.39,2.185,3);
    slab(wood,97.08,3.073,bar,.992,3.096,2.17,1);
    slab(0xe08343,97.59,2.863,bar,.031,2.315,1.997,0,true);
    for(let k=0;k<4;k++){
      const y=1.761+.556*k;
      slab(brass,97.745,y,bar,.357,.064,2.094,2);
      slab(amber,97.848,y-.043,bar,.03,.029,2.02,0,true);
      for(let b=0;b<(mobile?7:11);b++){
        const pz=bar-.871+b*(mobile?.288:.174),h=.233+.014*((b*13+k*3)%9);
        const c=[0x244e39,0x8f531b,0x774221,0x263641][(b+3*k)%4];
        disc(97.751,y+.039+h/2,pz,.059,h,c,false,5);
        if(!mobile)disc(97.751,y+.058+h,pz,.028,.097,c,false,5)
      }
    }
    // Curved cantilever with double opal tubes, a dark reveal, a gilded
    // drip edge and rows of pendant fixtures above the through route.
    rib(canopy-.19,4.71,.18,0xab8087,false,1);
    rib(canopy,4.887,.174,brass,false,2);
    rib(canopy-.011,5.193,.442,near?0xb93479:0x407c8c);
    rib(canopy+.028,5.025,.088,lens,true);
    rib(canopy+.028,5.339,.058,lens,true);
    rib(canopy-.098,5.521,.178,chalk);
    for(const dx of [-1.32,2.3])for(let i=-3;i<=3;i++){
      const px=x+dx,pz=z+3.67*i;
      const y=4.01+(dx>0?.122:0)+.061*Math.cos(i*2.31);
      part(stem,false,brass,px,(y+4.62)*.5,pz,.019,4.62-y,.019,0,2);
      part(shade,false,near?0x451f32:ink,px,y+.098,pz,.327,.196,.327,0,2);
      part(mobile?stem:bottle,false,brass,px,y+.014,pz,.328,.032,.328,0,2);
      part(globe,true,i%3?0xff9555:0xff7448,px,y,pz,.291,.158,.291);
    }
    // Every panel has an actual recessed room and pane. The wall behind
    // each corner follows a smaller concentric arc to give real parallax.
    const segments=[],bays=4,arc=Math.PI/(mobile?7:12);
    for(const sign of [1,-1]){
      for(let j=0;j<bays;j++)segments.push({a:sign*Math.PI/2,at:z+half*(1-(2*j+1)/bays),
        width:half*2/bays,corner:false,side:sign,bay:j});
      for(let j=0;j<(mobile?7:12);j++)segments.push({a:(sign<0?Math.PI:0)+(j+.5)*arc-Math.PI/2,
        at:z+half*sign,width:2*Math.tan(arc/2),corner:true,side:sign,bay:j})
    }
    for(let k=0;k<count;k++){
      const base=first+k*floorPitch;
      rib(r+.094,base+.122,.244,ink);
      rib(r+.151,base+3.355,.53,chalk);
      rib(r+.184,base+3.117,.061,brass,false,2);
      if(!near||k===count-1)rib(r+.178,base+3.261,.054,lens,true);
      for(const [j,{a,at,width,corner,side,bay}] of segments.entries()){
        const sin=Math.sin(a),cos=Math.cos(a);
        const put=(g,c,dist,u,h,w,b,d,t=0,lit=false,turn=0)=>
          part(g,lit,c,x+sin*dist+cos*u,base+h,at+cos*dist-sin*u,w,b,d,a+turn,t);
        const span=width*(corner?r:1),back=corner?2.744:1.96;
        const closed=(j*13+k*9+(near?0:3))%17<3;
        const tone=closed?0x382635:[0xc17050,0x894737,0xab5942,0xbc8247][(k+bay)%4];
        put(box,tone,back,0,1.668,width*(corner?back:1)+.066,2.86,.071,0,!closed);
        put(plane,closed?0x435767:0x8c9caa,r-.006,0,1.664,span,2.864,1,0,'glass');
        put(box,ink,r-.012,span*.5,1.668,.083,2.864,.13);
        put(box,brass,r-.083,0,1.013,span,.048,.037,2);
        if(corner){
          if(bay%3===1)put(box,closed?0x273142:0x483439,3.88,0,1.655,.114,2.872,1.9);
          if(!closed&&bay%3===0)put(globe,amber,3.54,0,2.66,.194,.237,.194,0,true);
          continue
        }
        put(box,0x613637,3.4,width*.5-.055,1.668,.112,2.85,2.97,1);
        put(box,ink,r-.04,0,2.568,width,.054,.066);
        for(const s of [-1,1]){
          put(box,ink,r-.033,s*.702,1.661,.046,2.851,.076);
          const drape=closed?.976:.287+.081*((bay+2*k+s+1)%4);
          put(box,0xb47b65,r-.29,s*(width-drape)*.5,1.647,drape,2.827,.119);
          if(!mobile)for(let i=1;i<5;i++)put(box,0x763b36,r-.211,s*(width/2-i*drape*.2),1.649,.037,2.833,.055);
        }
        if(closed)continue;
        put(box,0x52262e,2.62,0,.521,2.63,.555,.87,4);
        put(box,0xab5345,2.27,0,1.011,2.71,.734,.144,4);
        put(drum,brass,3.61,.687,.608,.054,.722,.054,2);
        put(drum,0xe2b48c,3.61,.687,.989,.445,.068,.445,3);
        put(stem,brass,3.7,.687,2.772,.028,.654,.028,2);
        put(globe,k%2?0xff916b:amber,3.7,.687,2.48,.275,.29,.275,0,true);
        // The same cast as the terrace. They are stationary silhouettes
        // behind the upper windows. Ground-level pedestrians use the rig.
        if(guests&&side===1&&k<2&&((bay+k)%2===1)&&(!mobile||k===0&&bay===1)){
          const body=guests.getObjectByName('guest'+((k+bay+(near?0:2))%6)).geometry;
          if(!body.attributes.normal)body.computeVertexNormals();
          put(body,0xc49984,3.83,-.66,.243,.952,.952,.952,0,false,1.82)
        }
      }
    }
    const roof=first+floorPitch*count;
    rib(r+.138,roof+.084,.168,ink);
    rib(r+.17,roof+.211,.088,lens,true);
    rib(r+.028,roof+.417,.324,near?plum:0x105d6a);
    rib(r+.134,roof+.614,.15,chalk);
    // Split vertical neon fins mark the crossing between the two salons.
    for(const dx of [-1,1])for(let k=-1;k<=1;k++){
      const at=z+(near?-1:1)*(half-.94+k*.592);
      const top=roof+.626-.17*Math.abs(k);
      slab(near?0xab535b:0x225764,x+dx*(r+.066),(top+first)/2,at,.35,top-first,.36);
      slab(k===0?coral:lens,x+dx*(r+.252),(top+first)/2,at,.045,top-first,.124,0,true);
    }
  }
}
