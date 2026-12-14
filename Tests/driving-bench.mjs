// Deterministic, flat, empty city street. Reuses the live 60 Hz input path.
import {motion,player,makeCar,K,DT} from '../Match/public/sim.mjs';
import {fleet} from '../Match/public/city.mjs';
export function rig(type,s=0,x=0,z=0,angle=0){
  const p=Object.assign(player(1,'Driver',x,z,angle),{car:0});
  const c=Object.assign(makeCar([x,z,angle,type],0),{driver:1,s});
  const w={near:()=>[]};
  return {c,p,tick:(k=0,n=1)=>{for(let i=0;i<n;i++)motion(p,{k,a:0,p:0},w,[c])}}
}
export function sample(type){
  const launch=rig(type,0,0,130),brake=rig(type,100/3.6),coast=rig(type,100/3.6),turn=rig(type,20),slide=rig(type,20);
  let n=0,angle=0,slip=0,b=0,drift=0;
  while(n<800&&launch.c.s<100/3.6&&launch.c.z>-136){launch.tick(K.W);n++}
  while(brake.c.s>.15&&b++<360)brake.tick(K.S);
  coast.tick(0,120);
  for(let i=0;i<72;i++){
    turn.tick(K.D|K.W);angle=turn.c.a;
    slide.tick(i<36?K.D|K.JUMP:K.W);
    slip=Math.max(slip,Math.abs(Math.atan2(turn.c.drift,turn.c.s)*180/Math.PI));
    drift=Math.max(drift,Math.abs(Math.atan2(slide.c.drift,slide.c.s)*180/Math.PI))
  }
  slide.tick(K.W,72);
  return [type,fleet[type][0],launch.c.s>=100/3.6?+(n*DT).toFixed(2):null,+(-brake.c.z).toFixed(1),+(coast.c.s*3.6).toFixed(1),Math.round(angle*180/Math.PI),Math.round(slip),Math.round(drift),+Math.abs(slide.c.drift).toFixed(2)]
}
if(process.argv[1]?.endsWith('driving-bench.mjs')){
  console.log('type,model,0-100 kph seconds,100-0 m,2s coast kph,1.2s turn deg,turn slip deg,handbrake slip deg,recovery m/s');
  for(let i=0;i<fleet.length;i++)console.log(sample(i).join(','))
}
