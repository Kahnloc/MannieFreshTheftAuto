import {BLOCK,clamp} from './city.mjs';
import {venueAt} from './venues.mjs';

// Port Sol's 104 m paved blocks are centred between the road axes.
// Raised surfaces use the hard-surface voice until tagged individually.
export function footing(p,venues){
  if(p.y<4.4&&venueAt(venues,p.x,p.z))return 'interior';
  const lane=v=>Math.abs(v-Math.round(v/BLOCK)*BLOCK);
  return p.y<.1&&Math.min(lane(p.x),lane(p.z))<10.5?'asphalt':'paving'
}

// One contact per half gait cycle. This runs after movement on the authority.
// Use the actual landing tick in preference to a nearby stride crossing.
export function footfall(p,previousGait,previousAir,tick,venues){
  if(!p.floor||p.down||p.car>=0||p.tumble||p.dash)return;
  const land=previousAir>.075;
  const speed=Math.hypot(p.vx,p.vz);
  const side=p.gait>=Math.PI;
  if(!land&&(speed<.65||p.slide||p.landing>.5||side===(previousGait>=Math.PI)))return;
  const strength=land?clamp(.65+previousAir*.48,.68,1):
    (.23+.39*clamp(speed/6.6,0,1))*(p.duck?.48:1);
  return {type:'foot',id:p.id,tick,land,side,strength,ground:footing(p,venues)}
}

// Original sole impact. A damped low pulse, grit and a second, softer
// contact. Seed locally so cosmetic variation cannot affect shot spread.
export function sole({tick,side,land,ground}){
  const pcm=new Float32Array(land?6174:3969);
  let seed=tick|0,low=0,high=0;
  const road=ground==='asphalt',room=ground==='interior';
  const hz=(road?112:room?161:136)*(side?.96:1.04)*(land?.79:1);
  const delay=land?.046:.028;
  for(let i=0;i<pcm.length;i++){
    const t=i/22050,s=t-delay;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/2147483648-1;
    low+=(noise-low)*.054;high+=(noise-high)*(road?.42:.67);
    const hit=Math.min(1,t*680)*Math.exp(-t*(land?24:37));
    const toe=s>0?Math.min(1,s*410)*Math.exp(-s*(room?20:31)):0;
    const body=Math.sin(2*Math.PI*hz*t/(1+4*t));
    pcm[i]=clamp((body*.28+low*.9)*hit+(high-low)*((road?.26:.14)*hit+.23*toe)+low*.54*toe,-1,1)
  }
  return pcm
}
