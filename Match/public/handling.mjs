// Only cosmetic motion lives here. The match and prediction use sim.mjs
// for all actual shot, flight, cooldown and reload decisions.
import * as T from './lib/three.js';
import {predictFrag,frag} from './frags.mjs';
import {gear,predictComet} from './sim.mjs';

// Sight FOV reduction, rear travel, pitch, settling rate, reload dip,
// sideways roll. All eleven profiles share the camera's central aim point.
const presentation=[
  [16,.029,.082,24,.105,.045], [18,.033,.043,21,.141,.024],
  [15,.024,.033,26,.118,.019], [14,.071,.096,12,.156,.049],
  [29,.046,.055,17,.148,.018], [12,.077,.087,12,.178,.053],
  [13,.057,.066,14,.099,.034], [18,.047,.049,18,.184,.028],
  [49,.071,.074,13,.146,.016], [19,.056,.117,15,.119,.058],
  [20,.032,.039,22,.138,.018]
];
export function feel(gun){
  const [zoom,back,pitch,settle,dip,roll]=presentation[gun];
  return {zoom,back,pitch,settle,dip,roll}
}
export {reloadPose as reloadCycle} from './hit-rig.mjs';

// Match FPortAim::StepView. Advance both stages of the original 144 Hz
// response together so the lens sees the pose moving during a long frame.
const hz=144,armBase=1-28/hz,lensBase=1-16/hz;
export function aimView(pose,fov,target,zoom,speed,wide,dt){
  if(dt<=0)return {pose,fov};
  const arm=armBase**(hz*dt),lens=lensBase**(hz*dt);
  const carry=(1-lensBase)*armBase*(lens-arm)/(lensBase-armBase);
  const offset=pose-target,goal=(74+Math.min(8,Math.max(0,(speed-5)*2))-target*zoom)*wide;
  return {pose:target+arm*offset,fov:fov+(goal-fov)*(1-lens)-wide*zoom*carry*offset}
}

// A trajectory hint uses the host integrator and the last replicated poses.
// Never extrapolate an opponent's movement, snap the aim, or award a hit.
export function arcGuide(canvas){
  const ctx=canvas.getContext('2d'),projected=new T.Vector3();
  let previous=-Infinity,path=null;
  return (p,w,cars,people,camera,time,third)=>{
    if(!p||p.down||p.car>=0||!p.preparing&&(p.gun!==6||p.load||p.ads<.18)){
      if(!canvas.hidden){canvas.hidden=true;path=null}
      return
    }
    const mode=p.preparing?(p.underhand?1:2):3;
    if(!path||path.mode!==mode||time-previous>=1/45){
      previous=time;path=(p.preparing?predictFrag:predictComet)(p,w,cars,people);path.mode=mode
    }
    canvas.hidden=false;
    const width=innerWidth,height=innerHeight,dpr=Math.min(1.5,devicePixelRatio);
    if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr)
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
    ctx.globalAlpha=p.preparing?1:Math.min(1,p.ads*1.28);ctx.lineJoin=ctx.lineCap='round';
    const pts=path.points,step=third||p.preparing?1:2;
    let x,y,started=false;
    ctx.beginPath();
    for(let i=0;i<pts.length;i++){
      if(i<step&&i!==pts.length-1)continue;
      projected.fromArray(pts[i]);
      if(p.preparing&&!third){
        // Bend the visual origin towards the hand only. Never move the marker.
        const k=Math.max(0,1-i/Math.min(17,pts.length-1))**2;
        projected.x+=.19*Math.cos(p.a)*k;projected.z+=.19*Math.sin(p.a)*k;
        projected.y-=.21*k
      }
      projected.project(camera);
      if(projected.z>1||projected.z< -1)continue;
      x=(1+projected.x)*width*.5;y=(1-projected.y)*height*.5;
      if(!third&&Math.hypot(x-width*.5,y-height*.5)<10&&i!==pts.length-1)continue;
      if(!started)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      started=true
    }
    const color=p.preparing?'#53dfff':p.tersla>0?'#79f3ff':'#ffca63';
    const stroke=(ink,size)=>{ctx.strokeStyle=ink;ctx.lineWidth=size;ctx.stroke()};
    if(p.preparing){stroke('#0b386499',6);stroke(color,3);stroke('#e3ffff',1)}
    else{
      ctx.setLineDash([5,6]);ctx.lineDashOffset=-time*16;
      stroke('#121626a6',3.6);stroke(color,1.7);ctx.setLineDash([])
    }
    canvas.dataset.contact=path.surface;
    const marker=path.contact??path.impact;
    if(!marker||!started)return;
    const range=Math.hypot(marker[0]-p.x,marker[2]-p.z);
    const hot=range<(p.preparing?frag.outer:gear[6][10])?'#ff7950':color;
    ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);
    stroke('#0c1319a5',4.2);stroke(hot,2);
    ctx.fillStyle=hot;ctx.beginPath();ctx.arc(x,y,2.25,0,Math.PI*2);ctx.fill();
    const label=(p.preparing?(path.surface==='miss'?'BURST  ':'BOUNCE  '):'')+Math.round(range)+' m';
    ctx.font='bold 11px Arial';ctx.textAlign='left';ctx.textBaseline='middle';
    ctx.fillStyle='#081320ca';ctx.fillRect(x+16,y-9,ctx.measureText(label).width+11,18);
    ctx.fillStyle=hot;ctx.fillText(label,x+21,y);
    return marker
  }
}
