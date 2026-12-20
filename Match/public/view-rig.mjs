import * as T from './lib/three.js';
import {top} from './objects.mjs';
import {feel} from './handling.mjs';
import {K,wrap} from './sim.mjs';

// Only the view model follows this spring. Its analytic step lets the
// player reverse from a partial lift without resetting angular velocity.
export function breakerMotion(){
  let lift=0,velocity=0,guard=0,turn=0,previous;
  return (p,speed,dt,visible=true)=>{
    if(!visible||p.gun!==3||p.down||p.car>=0||p.tumble||p.preparing){
      lift=velocity=guard=turn=0;previous=undefined;
      return {lift:0,turn:0}
    }
    const k=p.last||0;
    guard=(k&K.FIRE) ? .26 : Math.max(0,guard-dt);
    const urgent=guard>0||(k&(K.AIM|K.LOAD|K.SWAP|K.GRENADE))||p.load||p.ads>.01;
    const running=(k&K.RUN)&&(k&K.W)&&p.floor&&!p.slide&&!p.duck&&!p.dash;
    const target=running&&!urgent?T.MathUtils.smoothstep(speed,5.22,6.48):0;
    const rate=urgent?67:target>lift?20:30;
    const error=lift-target,b=velocity+rate*error,decay=Math.exp(-rate*dt);
    lift=T.MathUtils.clamp(target+(error+b*dt)*decay,0,1);
    velocity=(velocity-rate*b*dt)*decay;
    if(Math.abs(lift-target)<.0005&&Math.abs(velocity)<.05){lift=target;velocity=0}
    // Turn lag is bounded even when angle wrapping or a large mouse delta
    // occurs. Camera tracking never reads this offset.
    const delta=previous===undefined?0:wrap(p.a-previous);
    previous=p.a;
    turn=T.MathUtils.clamp(turn*Math.exp(-14*dt)+.44*delta,-.049,.049);
    return {lift,turn}
  }
}

// Rotate the elbows around the locked wrists. The support elbow leads the
// raise to keep the sleeve below the camera on the way through.
export function braceBreaker(body,root,lift,aspect=16/9){
  const tall=T.MathUtils.clamp((1.12-aspect)*2.9,0,1);
  if(!lift&&!tall)return;
  const bones=body.skeleton.bones;
  const inverse=root.quaternion.clone().multiply(body.quaternion).invert();
  for(const k of [4,10]){
    const wrist=bones[k].position;
    const line=wrist.clone().sub(bones[k-1].position).normalize();
    const axis=k===10?new T.Vector3(Math.min(.25,.06+.16*aspect),.655,-.72):new T.Vector3(-.43,.73,-.54);
    if(k===10&&tall)axis.lerp(new T.Vector3(.12,.59,-.8),tall*(1-lift));
    if(k===10&&aspect>1.1)axis.lerp(new T.Vector3(.35,.777,-.52),lift*T.MathUtils.clamp((aspect-1.1)/.67,0,1));
    axis.normalize().applyQuaternion(inverse);
    const bend=new T.Quaternion().setFromUnitVectors(line,axis);
    bend.slerp(new T.Quaternion(),k===10?(1-tall)*(1-lift)**4:1-lift);
    for(const j of [k-1,k-2]){
      bones[j].position.sub(wrist).applyQuaternion(bend).add(wrist);
      bones[j].quaternion.premultiply(bend)
    }
  }
}

// Frame each silhouette independently. X and Y are camera offsets in metres,
// followed by depth, yaw, roll and depth in the centred view.
const frame=[
  [.112,.143,.373,.127,-.044,.395], // Vista
  [.159,.185,.403,.154,-.033,.415], // Tempest
  [.162,.172,.390,.152,-.036,.414], // Rush
  [.166,.161,.427,.129,-.046,.427], // Breaker
  [.162,.186,.414,.139,-.042,.478], // Meridian
  [.179,.180,.439,.126,-.022,.496], // Sunburst
  [.167,.164,.428,.154,-.025,.419], // Comet
  [.177,.184,.448,.132,-.032,.441], // Monsoon
  [.174,.186,.433,.147,-.025,.465], // Halo
  [.120,.144,.385,.128,-.048,.399], // Torque
  [.169,.182,.426,.137,-.039,.424]  // Echo
];
export function frameView(root,slot,{ads=0,tilt=0,sprint=0,bob=0,nod=0,swap=0,impulse=0,carry=null,feed=null,
  punch=0,pulse=null,clip=null,kick=pulse?.back??0,toss=0,preparing=false,underhand=false,aspect=16/9}={}){
  const style=feel(slot),[x,y,z,yaw,roll,zoomZ]=frame[slot];
  // Keep the widest silhouette off the reticle as the camera closes in.
  const heavy=slot===5?ads:0;
  const free=1-ads,narrow=T.MathUtils.clamp((1.16-aspect)*.95,0,.6);
  // Only Tempest has an open aperture. Keep solid sights below the HUD.
  // Keep the full Breaker recoil arc visible under the aim point. The
  // shoulder sits 9.8 cm below the camera, matching the native view.
  const centre=slot===3?.098:top[slot]+(slot===1?-.018:slot===2?.025:.018);
  const dx=preparing ? .158 : x,dy=preparing ? (underhand ? .167 : .115) : y,dz=preparing ? .413 : z;
  root.position.set((dx*(1-.61*narrow)+.009*Math.sin(bob)+.016*sprint)*free-.027*tilt+.103*heavy,
    -dy*free-centre*ads+nod*.52-.29*tilt*style.dip-.028*sprint-.21*swap-.038*impulse*free-toss*.18,
    -dz*free-zoomZ*ads-.052*narrow+kick*style.back+.026*Math.abs(punch)-.025*tilt);
  root.rotation.set((pulse?.lift??kick)*style.pitch*(1-.38*ads)-.24*tilt-sprint*.067-.54*swap-.42*toss,
    yaw*(free+.81*heavy)*(1-.72*narrow)+.23*tilt+.105*sprint,
    roll*free-.095*heavy-.49*tilt-.12*sprint-.32*swap+.083*punch*free+(pulse?.roll??kick)*style.roll*(1-ads*.7));
  root.rotation.y+=(pulse?.side??0)*(1-.76*ads);
  // Cradle Tempest to the right so the support wrist can leave the
  // fore-end and reach the magazine without burying it below the frame.
  if(slot===1&&!preparing){
    root.position.x+=.053*tilt*(1-narrow);
    root.position.y+=.088*tilt;
    root.rotation.x+=.59*tilt;
    root.rotation.y-=.21*tilt;
    root.rotation.z+=.18*tilt;
  }
  if(clip){
    root.position.y+=clip.up;
    root.position.z+=clip.slide;
    root.rotation.x+=clip.lift;
    root.rotation.y+=clip.turn;
    root.rotation.z-=clip.bank
  }
  if(slot===6&&feed?.lift&&!preparing){
    const lift=feed.lift*feed.lift*(3-2*feed.lift);
    const high=feed.high;
    const weight=feed.phase>=0?Math.sin(Math.PI*T.MathUtils.smoothstep(feed.phase,.76,1)):0;
    root.position.x+=lift*(-.035*(1-narrow)-.016*sprint);
    root.position.y+=lift*(.064-.021*high+.028*sprint+.006*weight);
    root.position.z+=lift*(.063-.11*narrow);
    root.rotation.x+=lift*(.012+.403*high+.067*sprint+.011*weight);
    root.rotation.y+=lift*(.117*high-.105*sprint);
    root.rotation.z+=lift*(-.332+.12*sprint+.036*weight)
  }
  if(slot===3&&carry?.lift&&!preparing){
    const {lift,turn}=carry,arc=Math.sin(Math.PI*lift);
    const width=Math.min(1,aspect*9/16),stride=Math.sin(bob),step=Math.sin(2*bob-.55);
    // Sweep out before lifting. The receiver moves closer to the shoulder
    // and the muzzle remains on the right during the handoff to sights.
    const outboard=T.MathUtils.clamp((aspect-.96)/.78,0,1);
    // Ease into the native shoulder position as horizontal room permits.
    // The existing portrait path keeps both sleeve ends outside the frame.
    const wide=T.MathUtils.smoothstep(aspect,1.1,1.77);
    const right=T.MathUtils.lerp(.26*(.44+.56*width)+.023*outboard,.322+.003*stride,wide);
    const up=T.MathUtils.lerp(-.175+.005*step,-.19+.006*step-.236*nod,wide);
    const depth=T.MathUtils.lerp(.319-.006*stride,.329+.006*stride,wide);
    root.position.x+=lift*(right-dx*(1-.61*narrow)-.016*sprint)+.038*arc;
    root.position.y+=lift*(dy+.028*sprint+up);
    root.position.z+=lift*(dz+.052*narrow-depth)+narrow*(.15+.13*(1-lift)**4)*arc;
    root.rotation.x+=lift*(T.MathUtils.lerp(1.225,1.186,wide)+.067*sprint+.026*step);
    root.rotation.y+=lift*(T.MathUtils.lerp(-.078*width,-.106,wide)-yaw*(1-.72*narrow)-.105*sprint+turn+.015*stride)-.072*arc;
    const bank=T.MathUtils.lerp(.205-.91*T.MathUtils.clamp((aspect-.82)/.90,0,1),-.79,wide);
    root.rotation.z+=lift*(bank-roll+.12*sprint+.031*stride-.6*turn)
  }
}
