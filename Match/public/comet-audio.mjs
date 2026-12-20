// A credit is identified by the round count just before any same-tick
// discharge, and the number of shots already fired in this life. Prediction
// may reach it first. The private host event also covers silent input replay.
export function shellFeedback(play){
  const heard=[];
  return {
    reset(){heard.length=0},
    seat({ammo,fired}){
      if(!Number.isInteger(ammo)||ammo<1||ammo>5||!Number.isSafeInteger(fired)||fired<0)return;
      if(heard[ammo]>=fired)return;
      heard[ammo]=fired;
      play(ammo)
    }
  }
}

// Original Comet Foley at 22.05 kHz. The brass rim contacts the guide,
// the detent snaps back, then a heavier catch closes on the final round.
export function shellSound(ammo){
  const full=ammo===5,n=full?7056:4410;
  const pcm=new Float32Array(n),tau=Math.PI*2;
  let seed=48271+ammo*137,low=0,mid=0;
  const envelope=(s,k)=>s>0?Math.min(1,2400*s)*Math.exp(-k*s):0;
  for(let i=0;i<n;i++){
    const t=i/22050,s=t-(.026+.0017*ammo),u=t-.093;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/2147483648-1;
    low+=(noise-low)*.091;mid+=(noise-mid)*.56;
    const rim=(noise-mid)*.47+(mid-low)*.62+.15*Math.sin(tau*(1870-23*ammo)*t);
    const snap=.57*(mid-low)+.22*Math.sin(tau*(540-8*ammo)*s/(1+2.6*s));
    const body=low*.52+.16*Math.sin(tau*203*t/(1+3.5*t));
    const latch=full&&u>0?(.57*mid+.24*Math.sin(tau*302*u/(1+3*u)))*envelope(u,37):0;
    pcm[i]=Math.max(-1,Math.min(1,rim*envelope(t,105)+body*envelope(t,43)+
      snap*envelope(s,58)+latch))*Math.min(1,(n-1-i)/96)
  }
  return pcm
}
