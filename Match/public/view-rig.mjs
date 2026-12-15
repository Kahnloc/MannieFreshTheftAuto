import * as T from './lib/three.js';
import {top} from './objects.mjs';
import {feel} from './handling.mjs';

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
export function frameView(root,slot,{ads=0,tilt=0,sprint=0,bob=0,nod=0,swap=0,impulse=0,
  punch=0,pulse=null,clip=null,kick=pulse?.back??0,toss=0,preparing=false,underhand=false,aspect=16/9}={}){
  const style=feel(slot),[x,y,z,yaw,roll,zoomZ]=frame[slot];
  // Keep the widest silhouette off the reticle as the camera closes in.
  const heavy=slot===5?ads:0;
  const free=1-ads,narrow=T.MathUtils.clamp((1.16-aspect)*.95,0,.6);
  // Only Tempest has an open aperture. Keep solid sights below the HUD.
  const centre=top[slot]+(slot===1?-.018:slot===2?.025:.018);
  const dx=preparing ? .158 : x,dy=preparing ? (underhand ? .167 : .115) : y,dz=preparing ? .413 : z;
  root.position.set((dx*(1-.61*narrow)+.009*Math.sin(bob)+.016*sprint)*free-.027*tilt+.103*heavy,
    -dy*free-centre*ads+nod*.52-.29*tilt*style.dip-.028*sprint-.21*swap-.038*impulse*free-toss*.18,
    -dz*free-zoomZ*ads-.052*narrow+kick*style.back+.026*Math.abs(punch)-.025*tilt);
  root.rotation.set((pulse?.lift??kick)*style.pitch*(1-.38*ads)-.24*tilt-sprint*.067-.54*swap-.42*toss,
    yaw*(free+.81*heavy)*(1-.72*narrow)+.23*tilt+.105*sprint,
    roll*free-.095*heavy-.49*tilt-.12*sprint-.32*swap+.083*punch*free+(pulse?.roll??kick)*style.roll*(1-ads*.7));
  root.rotation.y+=(pulse?.side??0)*(1-.76*ads);
  if(clip){
    root.position.y+=clip.up;
    root.position.z+=clip.slide;
    root.rotation.x+=clip.lift;
    root.rotation.y+=clip.turn;
    root.rotation.z-=clip.bank
  }
}
