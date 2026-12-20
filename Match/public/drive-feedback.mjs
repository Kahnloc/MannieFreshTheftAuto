import * as T from './lib/three.js';
import {clamp,fleet,isBike} from './city.mjs';
import {chassis,road} from './vehicle-dynamics.mjs';

// Synthesise the local motor and rolling noise. All voices reuse the game's
// master gain/limiter, and keep their envelopes continuous across gear changes.
export function motorSound(ac,master,noise){
  const bus=ac.createGain();bus.gain.value=0;bus.connect(master);
  function voice(kind,level){
    const source=ac.createOscillator(),amp=ac.createGain();
    source.type=kind;source.connect(amp);amp.connect(bus);amp.gain.value=level;
    source.start();return source.frequency
  }
  function air(type,q){
    const source=ac.createBufferSource(),filter=ac.createBiquadFilter(),volume=ac.createGain();
    volume.gain.value=0;source.buffer=noise;source.loop=true;filter.type=type;filter.Q.value=q;
    source.connect(filter);filter.connect(volume);volume.connect(bus);source.start();
    return {amp:volume.gain,freq:filter.frequency}
  }
  const bass=voice('sine',.34),intake=voice('triangle',.27),exhaust=voice('triangle',.105);
  const wind=air('lowpass',.7),tyre=air('bandpass',4),gear=air('bandpass',1.3);
  const redline=[7300,5700,5900,8200,5200,4900,6900,11500,7700,7450,7800,10700,12100];
  const target=(param,to,seconds=.048)=>param.setTargetAtTime(to,ac.currentTime,seconds);
  let silent=true;
  return c=>{
    if(!c||c.down){
      if(!silent)target(bus.gain,0,.052);
      silent=true;return
    }
    silent=false;
    const rev=clamp(c.rpm??.14,.11,1),speed=Math.min(1,Math.hypot(c.s,c.drift)/48);
    const pitch=redline[c.t]*rev/60,bike=isBike(c.t),slip=c.slip||0,pedal=c.pedal||0;
    target(bus.gain,.116+.085*pedal+.029*speed,.065);
    target(bass,pitch*(bike?.78:1),.026);
    target(intake,pitch*(bike?1.46:2.02),.035);
    target(exhaust,pitch*(bike?2.98:3.99),.024);
    target(wind.freq,230+920*speed);target(wind.amp,speed**1.5*.75);
    target(tyre.freq,(c.surface===2?470:1540)-380*slip+85*speed);
    target(tyre.amp,.58*slip+(c.surface===2?.33*speed:0),.038);
    target(gear.freq,152+pitch*1.1);target(gear.amp,c.shifting?.69:pedal*.21,.018)
  }
}

// A bounded, single draw call trail pool. Bridge consecutive tyre contacts
// only within a continuous skid. Offscreen teleports cannot draw long streaks.
export function tyreTracks(scene,mobile){
  const count=mobile?178:488,g=new T.BoxGeometry(),matrix=new T.Object3D(),color=new T.Color();
  const material=new T.MeshBasicMaterial({transparent:true,opacity:.48,depthWrite:false});
  const marks=new T.InstancedMesh(g,material,count);
  marks.frustumCulled=false;marks.count=0;scene.add(marks);
  const pending=new Map();let cursor=0;
  return (s,index,time)=>{
    if(s.down||!(s.slip>.39||s.skid>4)||Math.hypot(s.s,s.drift)<1.3){pending.delete(index);return}
    const old=pending.get(index);
    if(old&&time-old.time<.035)return;
    const sn=Math.sin(s.a),cs=Math.cos(s.a),bike=isBike(s.t);
    const rear=chassis[s.t].base*.5*(chassis[s.t].drive>.75&&s.wheelspin>.16?-1:1);
    const x=s.x-sn*rear,z=s.z+cs*rear;
    pending.set(index,{x,z,time,sn,cs});
    if(!old||time-old.time>.19||Math.hypot(x-old.x,z-old.z)>5.6)return;
    const track=bike?0:fleet[s.t][5]*.392;
    for(let i=bike?0:-1;i<=1;i+=2){
      const right=track*i;
      const x1=x+cs*right,z1=z+sn*right,x2=old.x+old.cs*right,z2=old.z+old.sn*right;
      const dx=x1-x2,dz=z1-z2,dist=Math.hypot(dx,dz);
      if(dist<.028)continue;
      const cx=(x1+x2)/2,cz=(z1+z2)/2,path=road(cx,cz);
      if(path.loose)continue;
      matrix.position.set(cx,path.height+.012,cz);
      matrix.rotation.set(0,Math.atan2(dx,dz),0);
      matrix.scale.set(bike?.126:.235,.003,dist+.026);matrix.updateMatrix();
      marks.setMatrixAt(cursor,matrix.matrix);
      marks.setColorAt(cursor,color.setScalar(.009+.028*(1-(s.slip||.84))));
      marks.instanceMatrix.needsUpdate=marks.instanceColor.needsUpdate=true;
      cursor=(cursor+1)%count;marks.count=Math.min(count,marks.count+1)
    }
  }
}
