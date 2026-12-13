// Optional offline import. Extract the CC0 KinemIQ GLB pack (see CREDITS).
// Sample the source in metres and retain millimetre precision on the tracks
// needed for retargeting. Movement stays entirely in the simulation.
import fs from 'node:fs';
import * as T from '../Match/public/lib/three.js';
import {GLTFLoader} from '../Match/public/lib/GLTFLoader.js';
globalThis.self=globalThis;
const files={idle:'Idle_relaxed',walk:'Walk_forwards',jog:'Run_jog_forwards',sprint:'Run_sprint',
  crouch:'Idle_crouching',low:'Walk_crouched_forwards',rise:'Jump_take_off',float:'Jump_in_the_air',
  land:'Jump_landing',chest:'Hit_to_the_chest',head:'Hit_to_the_head',fall:'Death_fall_backwards'};
const tracks={};
for(const [key,file] of Object.entries(files)){
  const buf=fs.readFileSync((process.argv[2]||'.work/v3/GLB')+'/'+file+'.glb');
  const {scene,animations}=await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),'');
  const mixer=new T.AnimationMixer(scene),clip=animations[0],n=Math.round(30*clip.duration);
  const action=mixer.clipAction(clip).setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();
  const frames=tracks[key]=[],pos=name=>scene.getObjectByName(name).getWorldPosition(new T.Vector3());
  for(let i=0;i<=n;i++){
    mixer.setTime(i*clip.duration/n);scene.updateMatrixWorld(true);
    const base=pos('pelvis'),head=pos('Head').sub(base);
    const shoulder=pos('upperarm_l').sub(pos('upperarm_r'));
    const pts=[base.y,Math.atan2(head.z,head.y),Math.atan2(-shoulder.z,shoulder.x),Math.atan2(shoulder.y,shoulder.x)];
    for(const side of ['r','l']){
      const foot=pos('foot_'+side),toe=pos('ball_'+side).sub(foot),knee=pos('calf_'+side).sub(base);
      pts.push(foot.x-base.x,foot.y,foot.z-base.z,Math.atan2(-toe.y,toe.z)-.53,knee.x,knee.z);
    }
    if(key==='fall'){
      pts.push(base.x,base.z);
      for(const side of ['r','l'])pts.push(...pos('hand_'+side).sub(base).toArray());
    }
    frames.push(pts.map(x=>Math.round(x*1000)));
  }
}
fs.writeFileSync('Match/public/motion-data.mjs','// CC0 KinemIQ / Quaternius. Generated with Tools/motion.mjs\nexport const clips={\n'+Object.entries(tracks).map(([k,v])=>k+':'+JSON.stringify(v)).join(',\n')+'\n};\n');
