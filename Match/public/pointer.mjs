import {handling} from './sim.mjs';

// Use the observed local edges, independent of fixed-step replay. Integrate
// the preceding state before reversing direction. This changes only input
// sensitivity. Aim, spread and the rendered scope still use simulated ADS.
export class PointerAim {
  constructor(){this.reset()}
  reset(){this.gun=-1;this.blend=0;this.at=0;this.raising=false}
  sample(now,p,aim){
    if(!p||p.down||p.tumble||p.car>=0){this.reset();return 0}
    if(this.gun!==p.gun){this.gun=p.gun;this.blend=0;this.at=now}
    const ticks=handling[p.gun][0];
    const elapsed=Math.max(0,now-this.at);
    this.blend=Math.min(1,Math.max(0,this.blend+elapsed*.06*(this.raising?1:-1.4)/ticks));
    this.at=Math.max(now,this.at);
    this.raising=!!aim&&!p.preparing&&!p.load&&p.ammo>0;
    return this.blend
  }
}

export function mouseGain(gun,ads,setting){
  return .00225*setting*(1-ads*(gun===8?.69:.35))
}
