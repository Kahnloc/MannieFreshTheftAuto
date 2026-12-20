// Visual tracks only. All clocks are seconds or normalized clip progress.
// Per-slot pulse length, delayed rotation, lateral drift, rebound, flash
// width, flame reach, smoke lifetime and number of flecks.
export const tracks=[
  [.156,.019, .018,.18,.190,.114,.22,3], // Vista
  [.126,.015,-.010,.13,.228,.182,.24,4], // Tempest
  [.093,.012, .009,.11,.133,.090,.16,2], // Rush
  [.315,.033,-.022,.17,.355,.291,.43,9], // Breaker
  [.227,.022, .011,.14,.245,.242,.35,5], // Meridian
  [.385,.045,-.031,.14,.407,.455,.65,8], // Sunburst
  [.331,.032, .019,.12,.287,.274,.48,5], // Comet
  [.167,.019,-.018,.18,.271,.219,.31,5], // Monsoon
  [.355,.037, .010,.125,.328,.313,.47,7], // Halo
  [.284,.030, .027,.19,.303,.226,.38,6], // Torque
  [.119,.013,-.012,.16,.210,.153,.21,3]  // Echo
];
const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
const zero=Object.freeze({back:0,lift:0,roll:0,side:0,shine:0});
export function gesture(){
  let slot=-1,age=Infinity,direction=0,height=0;
  const pose={};
  return {
    trigger(gun,serial=0){
      height=1+(slot===gun ? .19*Math.max(0,1-age/tracks[gun][0]) : 0);
      slot=gun;age=0;direction=Math.sin(serial*2.39996+1.3)
    },
    step(dt,gun){
      if(slot<0||gun!==slot){age=Infinity;return zero}
      const [span,lag,drift,bounce]=tracks[slot];
      if(age>=span)return zero;
      // Sample the onset on the first visible frame, even on slow phones.
      // The forearms compress first. Rise peaks later, followed by a soft
      // reversal that reaches zero velocity at the end of the clip.
      const t=age/span,lagged=Math.max(0,(age-lag)/(span-lag));
      const rise=1-smooth(lagged/.71),follow=Math.sin(Math.PI*smooth((t-.41)/.59));
      pose.back=height*(1-smooth(t/.64)-bounce*follow);
      pose.lift=height*((.54+.46*smooth(age/lag))*rise-bounce*.68*follow);
      pose.roll=(.47+.68*direction)*Math.sin(Math.PI*smooth(t/.91))+.22*pose.lift;
      pose.side=drift*(.28+.72*direction)*Math.sin(Math.PI*smooth(t/.78));
      pose.shine=1-smooth(age/.083);
      age+=dt;
      return pose
    }
  }
}

// In-place timing adapted to the 14-joint cast from Meshy's standing,
// running and kneeling previews. Retain the current pose's leg motion.
// Four actions overlap: cradle, reach, seat, then settle.
export function exchange(p,speed=0){
  if(!p.load)return null;
  const t=1-(p.shell||p.load)/(p.shellSpan||p.loadSpan||p.load);
  const short=p.gun===0||p.gun===9,heavy=[5,6,7].includes(p.gun);
  const carry=smooth(t/.28)*(1-smooth((t-.68)/.32));
  const reach=smooth((t-.09)/.28)*(1-smooth((t-.51)/.32));
  const seat=Math.sin(Math.PI*smooth((t-.58)/.21));
  const returnArc=Math.sin(Math.PI*smooth((t-.75)/.25));
  const run=smooth(speed/6.4);
  return {hand:reach,bank:(short?.22:heavy?.09:.16)*carry-.048*returnArc,
    up:carry*(p.duck?.032:short?.047:.025)-reach*.014+seat*.021,
    turn:(short?-.11:heavy?.052:-.068)*carry*(1-.42*run),
    lift:.074*carry+.068*seat-.044*returnArc,slide:reach*(heavy?.046:.025)}
}
