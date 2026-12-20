import {Vector3} from './lib/three.js';
import {chain,rest} from './actors.mjs';
import {makeVenue} from './venues.mjs';

// These are visual extras within the existing solid furniture in Río Club.
// Seat positions come from the same local coordinates as the venue builder.
const room=makeVenue(-39.5,39.5,35,34),pi=Math.PI;
export const patrons=[];
const seat=(p,look,tint,dx,dz,a,compact)=>{
  const j=patrons.length;
  patrons.push({look,tint,path:-3,x:p.x+dx,z:p.z+dz,a,offset:0,y:.086,
    scale:1,phase:(.27+j*.618034)%1,period:3.51+.263*((j*5+look)%9),compact})
};
function booth(side,row,group){
  const p=room.parts.find(q=>q.type==='sofa'&&(q.x-room.x)*side>0&&q.z===room.z+row);
  for(const [dx,look,tint,yaw,extra] of group)
    seat(p,look,tint,dx,p.face*.153,(p.face<0?pi:0)+yaw,!extra)
}
booth(-1,10.09,[[-1.52,2,0xa6353f,.22],[-.58,4,0xeac897,-.255],[.874,0,0x4b788c,-.17]]);
booth(-1,15.98,[[-.892,1,0x6d7a96,-.12,true],[.52,5,0xb9694f,.22],[1.53,3,0x666585,-.08]]);
// Keep the original phases intact when placing additional companions.
booth(1,10.09,[[-1.18,3,0xf8df8a,.24],[.67,1,0x375993,-.22,true]]);
booth(1,15.98,[[-.72,4,0xb0484e,-.17],[.79,0,0xebbf83,.14]]);
booth(1,-8.9,[[-1.51,5,0xe8d2bc,.24],[-.53,2,0x9b3454,-.23],[1.21,0,0x5d799e,-.1,true]]);
booth(-1,-8.9,[[.58,1,0xd3a86d,.26],[1.58,4,0x49837e,-.264]]);
booth(-1,8.1,[[-1.28,0,0x784661,-.15,true]]);
booth(1,8.1,[[.75,4,0x9a6b4c,-.218],[1.65,5,0xe1c798,.31]]);
for(const p of room.parts.filter(p=>p.type==='bistro')){
  const far=p.z<room.z;
  if(p.x<room.x&&!far)continue;
  for(const side of [-1,1]){
    const left=side<0,west=p.x<room.x;
    const look=west?(left?5:2):far?(left?3:1):(left?0:2);
    seat(p,look,left?0xb6cf9e:far?0xb87154:0x74a3ac,side*.855,0,-side*pi/2,!west)
  }
}

booth(-1,10.09,[[1.731,1,0x9c5544,-.4]]);
booth(-1,15.98,[[-1.746,2,0xb1a06e,-.31]]);
const vec=(...args)=>new Vector3(...args);
// Cues are measured in sixteenths of a loop. Place the transitions on
// native sample keys so the 16-key track and continuous web pose agree.
function cue(phase,inAt,peak,release,outAt){
  const x=(phase-Math.floor(phase))*16;
  const t=Math.max(0,Math.min(1,(x-inAt)/(peak-inAt),(outAt-x)/(outAt-release)));
  return t*t*(3-2*t)
}
// Six performances. The lead wrist plants during the shared listening
// interval. The other hand can be in the lap or supporting the upper body.
export function seatedPose(body,look,phase){
  const b=body.skeleton.bones,t=phase*2*pi,lead=look%2?1:-1;
  const action=(a,b,c,d)=>cue(phase,a,b,c,d);
  const beat=look===0?action(1,3,4,7)*.8:
    look===1?action(3,5,5,7)+.62*action(7,9,9,11):
    look===2?action(6,8,8,10)*.48:
    look===3?action(1,4,6,9)*.76:
    look===4?action(4,6,7,11)*.89:action(2,4,4,6)*.34;
  const glanceAt=[6,9,2,5,8,1][look];
  const glance=cue(phase-glanceAt/16,0,2,5,8);
  const follow=cue(phase-(glanceAt+1)/16,0,3,5,9);
  const nod=cue(phase-(glanceAt+4)/16,0,1.3,1.5,3.4);
  const turn=.37*Math.sin(t+.84+look)+lead*(follow-.36);
  const dip=look===2?.175*follow:look===5?.13*follow:look===1?.091*follow:0;
  const hip=b[0],head=b[1],lean=[.109,.163,.216,.092,.173,.24][look]+.073*beat+dip;
  const answer=look===0?action(4,6,6,9):look===4?action(5,8,8,11):0;
  const thinking=look===3?action(0,3,6,10):0;
  hip.position.set(.016*turn,.622,.002);
  hip.rotation.set(lean,.164*turn+.035*lead,-.06*turn+.021*lead,'YXZ');
  const spine=i=>rest[i].clone().sub(rest[0]).applyQuaternion(hip.quaternion).add(hip.position);
  head.position.copy(spine(1));
  head.rotation.set(.047+.148*nod+.033*Math.sin(t+look)+dip*1.87+.092*thinking,
    .174*turn+lead*(.46*glance-.11)-.14*answer,-.073*turn-.036*lead-.103*thinking,'YXZ');
  for(const side of [-1,1]){
    const i=side<0?2:8,wave=side===lead?beat:0;
    // Fingers extend about 100 mm below the pivot at rest. The table
    // top is 770 mm above the platform. Let inverse kinematics absorb
    // movement of the shoulders during the resting part of the loop.
    const sweep=[.11,-.085,.047,-.087,.074,-.032][look];
    const hand=side===lead
      ?vec(side*(.145+wave*(sweep+.035*Math.sin(t-.51))),.870+wave*(.153+.043*(look%2)),.379+.009*wave*nod-.041*wave)
      :look===3?vec(side*(.184-.129*thinking),.887+.225*thinking,.376-.085*thinking)
        :look===0||look===4?vec(side*(.178+.053*answer),.88+.131*answer,.381-.061*answer)
          :vec(side*((look===1?.028:.12)+.017*turn),.728+.008*nod,.164+.01*turn);
    const shoulder=spine(i);
    shoulder.y+=.008*Math.sin(t+.41*look)+.017*(wave+answer);
    chain(b,i,shoulder,hand,vec(side*(.43+.15*wave),-1,-.54),vec(side,0,0),.311,.244);
    // Curl the wrist back towards the table as the hand comes up.
    b[i+2].quaternion.slerp(b[i+2].quaternion.clone().setFromUnitVectors(
      vec(side,0,0),vec(-side*(.41+.36*wave),-.24+wave*.74+(side===lead?0:answer*.81+thinking*2.09),1).normalize()),.76);
    const ankle=vec(.154*side,.104,.432+lead*side*.048);
    chain(b,i+3,vec(.101*side,.617,0),ankle,vec(side*.125,0,1),vec(0,-1,0),.405,.398,true);
    b[i+5].rotation.y=side*.135
  }
  return body
}
