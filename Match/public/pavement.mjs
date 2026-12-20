import * as T from './lib/three.js';
import {rng} from './city.mjs';

// One mipmapped, world-space mask, generated only when the city loads.
// Red is cracked/sealed asphalt, green is resurfacing and blue is oil.
export function roadWear(){
  const surface=document.createElement('canvas'),res=1536;
  surface.width=surface.height=res;
  const c=surface.getContext('2d',{alpha:false}),rand=rng(13897);
  c.scale(res/32,res/32);
  c.lineJoin=c.lineCap='round';
  c.globalCompositeOperation='lighter';
  function fissure(x,z,angle,length,width,depth){
    const path=new Path2D();
    path.moveTo(x,z);
    let heading=angle;
    for(let d=0;d<length;){
      const step=.036+rand()*.147;
      heading+=(angle-heading)*.24+(rand()-.5)*1.24;
      x+=step*Math.cos(heading);z+=step*Math.sin(heading);
      if(x<.12||z<.12||x>31.88||z>31.88)break;
      path.lineTo(x,z);
      d+=step;
      if(depth&&rand()<.078)fissure(x,z,heading+(rand()<.5?-.97:.97),.32+rand()*length*.22,width*.56,depth-1)
    }
    c.strokeStyle='#240000';c.lineWidth=width*3.4;c.stroke(path);
    c.strokeStyle='#ec0000';c.lineWidth=width;c.stroke(path)
  }
  function repair(x,z,w,h){
    const path=new Path2D();
    c.save();c.translate(x,z);c.rotate((rand()-.5)*.096);
    for(const [u,v,a,b] of [[0,0,w,0],[w,0,0,h],[w,h,-w,0],[0,h,0,-h]]){
      const count=Math.ceil((w+h)*5);
      for(let i=0;i<count;i++)path.lineTo(u+a*i/count+rand()*.051,v+b*i/count+rand()*.051)
    }
    path.closePath();
    c.fillStyle='rgb(0,'+(117+Math.floor(121*rand()))+',0)';c.fill(path);
    c.strokeStyle='#570000';c.lineWidth=.091;c.stroke(path);
    c.strokeStyle='#870000';c.lineWidth=.025;c.stroke(path);
    c.restore()
  }
  repair(8.35,11.8,1.96,2.35);
  repair(16.48,7.1,1.68,1.6);
  repair(13.95,28.05,4.27,.92);
  for(let n=0;n<7;n++){
    const x=.45+rand()*27,z=.46+rand()*27;
    repair(z<18&&x>4&&x<21?22+.24*x:x,z,.62+rand()*2.47,.87+rand()*2.87)
  }
  fissure(9.54,16.3,.38,7.1,.027,2);
  fissure(13.8,12.8,1.22,4.77,.043,1);
  for(let n=0;n<36;n++)fissure(1+rand()*30,1+rand()*30,rand()*6.28,1.4+rand()*6,.011+rand()*.034,2);
  function drips(x,z){
    const soft=c.createRadialGradient(x,z,0,x,z,.56);
    soft.addColorStop(0,'#00008d');soft.addColorStop(1,'#000000');
    c.fillStyle=soft;c.fillRect(x-.56,z-.56,1.12,1.12);
    c.fillStyle='#00007c';
    for(let i=0;i<68;i++){
      const size=.008+rand()**5*.097,r=rand()**2*.61,a=rand()*6.28;
      c.beginPath();c.ellipse(x+r*Math.cos(a),z+r*Math.sin(a),size,size*.72,a,0,Math.PI*2);c.fill()
    }
  }
  for(let i=0;i<23;i++)drips(.89+rand()*30.2,.89+rand()*30.2);
  drips(15.59,22.21);drips(9.86,9.49);
  const tex=new T.CanvasTexture(surface);
  tex.flipY=false;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;
  return tex
}

// Shared shader fragments. Unreal reads the same lane geometry and wear
// expressions as WebGL. Positive wrapping keeps road markings aligned on
// the negative side of both axes.
export const roadFilter=`
  float cycleM(float positionM,float periodM){
    return fract(positionM/periodM)*periodM;
  }
  // A box filter keeps subpixel markings from sparkling on the horizon.
  float band(float distanceToLine,float radius,float footprint){
    float w=max(.002,footprint);
    return clamp((radius+.5*w-abs(distanceToLine))/w,0.,min(1.,2.*radius/w));
  }
  float wheelPath(float offset){
    float track=abs(abs(offset)-.82);
    return 1.-smoothstep(.045,.53,track);
  }
`;

export const roadAxes=`
  vec2 block=fract((world+62.5)/125.)*125.-62.5;
  bool north=abs(block.x)<abs(block.y);
  vec2 roadAxes=north?block:vec2(block.y,-block.x);
  vec2 pix=fwidth(world);
  vec2 aa=north?pix:pix.yx;
  float side=abs(roadAxes.x),along=abs(roadAxes.y);
  float lane=side-(side<4.9?2.65:7.27);
  float approaching=step(0.,roadAxes.x*roadAxes.y);
  float nearField=1.-smoothstep(.035,.27,max(aa.x,aa.y));
`;

export const streetSurface=`
  wear*=smoothstep(.082,.223,weather);
  float pores=clamp(4.5*grit+1.7*fines,.28,.97);
  vec3 base=aggregate*vec3(.85,1.11,1.5);
  base*=clamp(.61+1.96*tar+1.25*grit,.53,1.42)*clamp(.53+weather*1.88,.72,1.27);
  base=mix(base,(vec3(.023,.027,.033)+.17*fines)*(.63+pores*.65),wear.g);

  // Polish both wheel tracks through intersections. The inside tyres
  // leave a second arc, with heavier rubber just before the stop line.
  float straight=wheelPath(lane);
  float through=wheelPath(along-(along<4.9?2.65:7.27));
  float corner=wheelPath(length(abs(block)-10.6)-7.95);
  float junction=1.-smoothstep(9.6,11.4,along);
  float traffic=max(straight,junction*max(through,corner));
  float brake=approaching*(1.-smoothstep(1.3,7.7,abs(along-16.6)));
  float drip=brake*(1.-smoothstep(.04,.61,abs(lane)))*smoothstep(.051,.18,fines);
  float rubber=traffic*clamp(.66+pores*.28+brake*.33,0.,1.24);
  float oil=clamp(wear.b+drip*.67,0.,1.);
  base*=1.-rubber*.24-drip*.12;

  // Road paint shares the asphalt's normal map and depth. It chips in
  // the wheel tracks, and cracks remain visible through every stripe.
  float nick=clamp((pores-.59)*.068,-.022,.021);
  float zebraBars=band(cycleM(side+.715,1.43)-.715,.325+nick,aa.x);
  float zebra=band(along-11.8,1.55+nick,aa.y)*mix(zebraBars,.65/1.43,smoothstep(.62,1.43,aa.x))*step(side,9.26);
  float white=band(side-9.94,.085+nick,aa.x)*step(13.05,along);
  float alongBlock=cycleM(north?world.y:world.x,125.);
  // Integrate full dash cycles as the road recedes into the distance.
  float dashCore=band(cycleM(alongBlock-12.,10.)-5.,2.,aa.y);
  float dash=band(alongBlock-62.5,47.5,aa.y)*mix(dashCore,.4,smoothstep(3.,10.,aa.y));
  white=max(white,dash*band(side-4.9,.063+nick,aa.x));
  float stopBar=approaching*band(along-14.08,.152+nick,aa.y)*band(side-4.95,4.68,aa.x);
  float stem=band(lane,.142+nick,aa.x)*band(along-24.73,1.49,aa.y);
  float arrowHead=band(lane,max(.0,(along-22.05)*.392+nick),aa.x+aa.y*.392)*band(along-22.98,.93,aa.y);
  // The perimeter streets end at the seawall. The inside lane turns left
  // and the outside lane turns right on all four edges of the district.
  if(north?abs(world.y)>967.:abs(world.x)>717.){
    float outward=lane*(side<4.9?-1.:1.);
    float elbow=band(outward-.24,.33,aa.x)*band(along-23.39,.146+nick,aa.y);
    stem=max(stem,elbow);
    arrowHead=band(along-23.39,max(.0,(1.59-outward)*.58+nick),aa.y+aa.x*.58)*band(outward-1.015,.575,aa.x);
  }
  float arrow=approaching*max(stem,arrowHead);
  white=max(white,max(zebra,max(stopBar,arrow)));
  float yellow=band(side-.19,.062+nick,aa.x)*step(13.5,along);
  float flecks=smoothstep(.506,.639,pores+.64*tar-.078*rubber-.068*wear.g);
  float paint=max(white,yellow)*mix(.87,.12+.88*flecks,nearField)*(.94-.22*rubber)*(1.-wear.r*.76);
  vec3 tint=mix(vec3(.69,.67,.582),vec3(.89,.423,.037),step(white,yellow));
  base=mix(base,tint*(.32+.84*pores),paint);
  base*=max(.17,1.-.69*wear.r-.43*oil);
  float stud=band(side,.054,aa.x)*band(cycleM(alongBlock,5.)-2.5,.062,aa.y)*step(14.,along);
  base=mix(base,vec3(1.,.512,.032)*(.56+1.66*pores),stud);

  // Cast concrete gutters and recessed slotted storm drains.
  float gutter=smoothstep(10.05,10.1,side);
  float joint=band(cycleM(along,2.6)-1.3,.009,aa.y);
  vec3 cement=vec3(.204,.184,.151)*(.32+pores+.65*tar)*(1.-.56*joint);
  float grate=band(side-10.285,.18,aa.x)*band(cycleM(along-2.,32.)-16.,.53,aa.y);
  float slots=band(cycleM(along,.081)-.0405,.026,aa.y)*band(side-10.285,.147,aa.x);
  cement=mix(cement,vec3(.083,.075,.066)*(.76+fines)*(1.-.96*slots),grate);
  float puddle=smoothstep(9.19,10.2,side)*smoothstep(.062,.24,tar+.03*pores)*(1.-grate);
  base=mix(base,cement,gutter);
  base*=mix(.42,1.,smoothstep(0.,.81,10.55-side))*(1.-.37*puddle);
`;

export const roadHeader=`
  uniform sampler2D wearMap;
  ${roadFilter}
`;

const asphalt=`
  vec2 world=wp.xz;
  ${roadAxes}
  vec3 aggregate=texture2D(asphaltMap,world*.285).rgb;
  float grit=texture2D(asphaltMap,world.yx*.71).g;
  float tar=texture2D(patchMap,world*.067).g;
  float fines=texture2D(patchMap,world.yx*.41).g;
  float weather=texture2D(concreteMap,world*.032).g;
  vec2 fracture=(vec2(fines,tar)-.124)*.128;
  vec3 wear=texture2D(wearMap,(world+vec2(13.,6.)+fracture)/32.).rgb;
  ${streetSurface}
  diffuseColor.rgb=base;
`;

export const roadFinish=`
  roughnessFactor=clamp(roughnessFactor+.094+.16*pores-.18*rubber-.074*paint-.1*wear.g,.39,.86);
  roughnessFactor=mix(roughnessFactor,.238,clamp(.61*wear.r+.89*oil+.95*puddle,0.,1.));
`;

const sidewalk=`
  vec2 paving=wp.xz*.32;
  vec3 stone=texture2D(tileMap,paving).rgb;
  vec2 edge=dims.xz*.5-abs(wp.xz-midpoint.xz);
  float seam=min(edge.x,edge.y);
  float joint=min(abs(fract(paving.x*2.)-.5),abs(fract(paving.y*2.)-.5));
  float gap=mix(smoothstep(.002,.01+fwidth(joint)*.44,joint),.985,smoothstep(.024,.15,length(fwidth(paving))));
  float dirt=texture2D(patchMap,wp.xz*.11).g;
  float localDust=.82+.15*rand2(floor(wp.xz*1.92))+.66*dirt;
  vec3 slab=diffuseColor.rgb*(vec3(.163)+stone*1.76)*localDust;
  slab*=.6+.4*smoothstep(0.,.51,seam);
  // Raised tactile dots and individual warning panels at each crossing.
  float corner=step(96.,dims.x)*step(.29,seam)*step(seam,1.08)*step(max(edge.x,edge.y),3.04);
  vec2 dots=fract(edge*16.)-.5;
  float tactile=1.-smoothstep(.148,.253,length(dots));
  float detail=1.-smoothstep(.003,.047,length(fwidth(wp.xz)));
  float panel=min(abs(fract(edge.x*2.5)-.5),abs(fract(edge.y*2.5)-.5));
  vec3 caution=vec3(.84,.425,.048)*(.55+1.7*stone.g+.63*dirt);
  caution*=1.+detail*(tactile*(dots.x-dots.y)*1.46-.4*(1.-smoothstep(.004,.019,panel)));
  diffuseColor.rgb=mix(slab*(.63+.37*gap),caution,corner);

  // The signal post centres are 1.38 m in from both pavement edges.
  vec2 post=abs(edge-vec2(1.38));
  float blockEdge=step(96.,dims.x);
  float contact=length(post);
  diffuseColor.rgb*=1.-blockEdge*.65*(1.-smoothstep(.079,.43,contact));
  float plate=max(max(post.x,post.y),.593*(post.x+post.y));
  float bolt=length(post-.104);
  vec3 iron=vec3(.076,.073,.068)*(.44+2.1*stone.g);
  iron+=.11*smoothstep(.142,.155,plate)+.21*(1.-smoothstep(.008,.016,bolt));
  iron*=.13+.87*smoothstep(.07,.139,contact);
  diffuseColor.rgb=mix(diffuseColor.rgb,iron,blockEdge*(1.-smoothstep(.155,.162,plate)));
`;

const trim=`
  if(midpoint.y<.14&&max(dims.x,dims.z)>80.){
    vec2 local=dims.x>dims.z?wp.xz:wp.zx;
    float street=abs(mod(local.x+62.5,125.)-62.5);
    float joint=abs(mod(local.x,1.89)-.945);
    float gap=1.-smoothstep(.002,.012+.45*fwidth(local.x),joint);
    vec2 surface=abs(axis.y)>.5?local:vec2(local.x,wp.y);
    float chips=texture2D(patchMap,surface*.66).g;
    float rough=texture2D(concreteMap,surface*.41).r;
    float redZone=1.-smoothstep(18.93,19.07,street);
    float painted=smoothstep(.062,.128,chips+.026*axis.y);
    diffuseColor.rgb=mix(vec3(.392,.346,.288),vec3(.41,.038,.017),redZone*painted);
    diffuseColor.rgb*=(.21+rough*1.76+chips*1.33)*(.47+.53*smoothstep(.02,.119,wp.y));
    diffuseColor.rgb*=1.-.72*gap*(1.-smoothstep(.024,.12,fwidth(local.x)));
  }else{
    diffuseColor.rgb*=.69+texture2D(concreteMap,face/4.).r*1.1;
  }
`;

const concrete=`
  vec2 uvw=abs(axis.y)>.5?wp.xz:face;
  vec3 stone=texture2D(concreteMap,uvw*.25).rgb;
  float stain=texture2D(patchMap,uvw*vec2(.21,.1)).g;
  vec3 plaster=texture2D(plasterMap,uvw*.4).rgb;
  float drip=texture2D(concreteMap,uvw*vec2(.28,.028)).r;
  float foot=1.-smoothstep(.01,.76,wp.y);
  float cap=1.-smoothstep(0.,.23,.5*dims.y-abs(wp.y-midpoint.y));
  diffuseColor.rgb*=mix(vec3(.56)+plaster*1.25,vec3(.86,.78,.71)+drip*.5,cap*.59);
  diffuseColor.rgb*=.84+.56*drip;
  diffuseColor.rgb*=clamp(.48+2.34*stone,.45,1.4)*mix(1.,.33+stain*1.72,foot);
`;

export const pavement={0:concrete,1:asphalt,2:sidewalk,7:trim};
