// Server-only brains. Bot actions go through the same input, motion, inventory
// and damage paths as player actions. No per-frame steering data is replicated.
import {BLOCK, ARENA_HALF, inArena, clamp, fleet, rng,isBike} from './public/city.mjs';
import {K, HP, R, DT, COMET_GRAVITY, dist, eye, height, wrap, gear, carSize, interactable, segment} from './public/sim.mjs';
import {venueAt} from './public/venues.mjs';

const roles = [
  {tool:0, spacing:12, favorites:[2,3,10,0],alternate:[3,2,6,0]},
  {tool:1, spacing:20, favorites:[10,9,5,6],alternate:[6,5,9,10]},
  {tool:2, spacing:28, favorites:[4,7,8,1],alternate:[8,4,7,1]}
];
// These limits govern bot decisions only. Humans and bots share the same
// movement and damage rules after their inputs enter the simulation.
const noticeRange=70;
const reach=[23,40,25,15,59,35,23,44,67,34,40];
const memoryTicks=72;
const yaw=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
const offset=(p,a,r)=>({x:p.x+r*Math.sin(a),z:p.z-r*Math.cos(a)});
const advance=(a,b,limit)=>a+clamp(b-a,-limit,limit);
const bearing=(a,b,limit)=>wrap(a+clamp(wrap(b-a),-limit,limit));
const bearingKeys=[K.W,K.W|K.D,K.D,K.S|K.D,K.S,K.S|K.A,K.A,K.W|K.A];
const walk=(angle,view)=>bearingKeys[Math.round(wrap(angle-view)*4/Math.PI)&7];
const inside=(m,p,margin=0)=>venueAt(m.w.venues,p.x,p.z,margin);
const threshold=(door,depth)=>({x:door.x-door.nx*depth,z:door.z-door.nz*depth});

// Footprints of obstacles near a planned route. A small margin compensates
// for the eight-way movement keys. Omit elevated signs and step-height curbs.
function footprints(m,p,radius){
  const boxes=[];
  for(const b of m.w.near(p.x,p.z,radius)){
    if(b.b<1.8 && b.h>.45)boxes.push(b)
  }
  for(const c of m.cars){
    if(c.down||Math.abs(c.x-p.x)>radius+3||Math.abs(c.z-p.z)>radius+3)continue;
    const [rx,h,rz]=carSize(c);
    boxes.push({l:c.x-rx,r:c.x+rx,t:c.z-rz,f:c.z+rz,h,moving:Math.abs(c.s)>1})
  }
  return boxes;
}

// Test a swept capsule footprint against axis-aligned walls. A point test
// alone would allow a narrow barricade to fall between grid cells.
function blocked(boxes,p,q,margin=R+.16,minHeight=1.53){
  const dx=q.x-p.x,dz=q.z-p.z;
  const left=Math.min(p.x,q.x)-margin,right=Math.max(p.x,q.x)+margin;
  const top=Math.min(p.z,q.z)-margin,front=Math.max(p.z,q.z)+margin;
  for(const b of boxes){
    if(b.h<minHeight||left>b.r||right<b.l||top>b.f||front<b.t)continue;
    const x1=dx?(b.l-margin-p.x)/dx:-Infinity,x2=dx?(b.r+margin-p.x)/dx:Infinity;
    const z1=dz?(b.t-margin-p.z)/dz:-Infinity,z2=dz?(b.f+margin-p.z)/dz:Infinity;
    if(Math.max(0,Math.min(x1,x2),Math.min(z1,z2))<=Math.min(1,Math.max(x1,x2),Math.max(z1,z2)))return b;
  }
  return null;
}

const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
// If someone barricades a doorway, the neighboring window bays become
// useful routes. Use the same vault and clearance checks as a player.
function blockedEntrance(m,p,room){
  return m.w.covers?.length&&room.doors.some(door=>dist(p,door)<11&&
    blocked(m.w.covers,threshold(door,1),threshold(door,-1),R,.46));
}
// Bounded local A* is only used if a direct route is obstructed. Replan from
// the next corner as traffic, temporary cover and the contact position change.
function waypoint(m,p,goal){
  const d=dist(p,goal);
  if(d<1)return goal;
  const end=d>64?offset(p,yaw(p,goal),64):goal;
  const indoors=inside(m,p,5)||inside(m,end,5);
  // Street routes allow vaults. In the smaller rooms prefer a clear walking
  // lane, even around seats, low tables and open window sills. A finer grid
  // fits the gaps beside pillars and partitions. Keep the search bounded.
  const bypass=indoors&&blockedEntrance(m,p,indoors)&&inside(m,p)!==inside(m,goal);
  const step=indoors&&d<42 ? .65 : 2.5,minHeight=indoors&&!bypass ? .46 : 1.53;
  const boxes=footprints(m,p,dist(p,end)+20).filter(b=>!b.moving&&b.h>=minHeight&&
    !(p.y>=b.h-.01&&p.x+R>b.l&&p.x-R<b.r&&p.z+R>b.t&&p.z-R<b.f));
  // Standing right against a surface should not trap the first search edge.
  const free=(from,to,local=boxes)=>!blocked(local,from,to,from===p?R-.01:R+.13,minHeight);
  if(free(p,end))return end;
  const start={point:p,ix:0,iz:0,g:0,score:dist(p,end)},open=[start],best=new Map([[0,0]]);
  let closest=start;
  const budget=step<1?420:260;
  for(let expanded=0;open.length&&expanded<budget;expanded++){
    let idx=0;
    for(let i=1;i<open.length;i++)if(open[i].score<open[idx].score)idx=i;
    const node=open[idx];
    open[idx]=open[open.length-1];open.pop();
    if(node.g>best.get(node.ix*1024+node.iz))continue;
    if(dist(node.point,end)<dist(closest.point,end))closest=node;
    if(free(node.point,end)){closest=node;break}
    // Each of the eight swept edges fits in this neighborhood. Don't test
    // against every piece of furniture for each possible step down a block.
    const r=step+R+.14,u=node.point.x,v=node.point.z;
    const local=boxes.filter(b=>b.l<=u+r&&b.r>=u-r&&b.t<=v+r&&b.f>=v-r);
    for(const [x,z] of directions){
      const ix=node.ix+x,iz=node.iz+z,key=ix*1024+iz;
      const g=node.g+(x&&z?Math.SQRT2:1)*step;
      if(g>85||g>=(best.get(key)??Infinity)-.001)continue;
      const q={x:p.x+ix*step,z:p.z+iz*step};
      if(!inArena(q.x,q.z,1)||!free(node.point,q,local))continue;
      best.set(key,g);open.push({point:q,ix,iz,g,score:g+1.18*dist(q,end),prev:node});
    }
  }
  while(closest.prev&&closest.prev!==start&&!free(p,closest.point))closest=closest.prev;
  return closest.point;
}

// Estimate whether the entire target is obscured using the authoritative ray
// test, so traffic, parked cars, cover and other players can break contact.
function visible(m,p,q){
  const y=q.car<0?q.y+height(q)*.63:fleet[m.cars[q.car].t][7]*.64;
  const origin=[p.x,eye(p),p.z],delta=[q.x-p.x,y-origin[1],q.z-p.z];
  const length=Math.max(.001,Math.hypot(...delta));
  const hit=m.ray(origin,delta.map(v=>v/length),length+.01,p.id);
  return hit.target===q||hit.car?.driver===q.id;
}

function nearbyShelter(p,enemy,boxes,indoors){
  let best=Infinity,point;
  const clearance=indoors ? .46 : 1.53;
  const crouched=eye({duck:true,y:p.y})+.05;
  for(const b of boxes){
    if(b.moving||b.h<(indoors?crouched:1.06))continue;
    const x=clamp(p.x,b.l,b.r),z=clamp(p.z,b.t,b.f);
    const positions=[{x:b.l-.95,z},{x:b.r+.95,z},{x,z:b.t-.95},{x,z:b.f+.95}];
    // Offer the middle of a column's sheltered side as well as its nearest
    // corner. The diagonal out of a doorway is often exposed.
    if(indoors){
      const u=(b.l+b.r)/2,v=(b.t+b.f)/2;
      positions.push({x:b.l-.9,z:v},{x:b.r+.9,z:v},{x:u,z:b.t-.9},{x:u,z:b.f+.9})
    }
    for(const pos of positions){
      const distance=dist(p,pos);
      if(distance>=best||distance>11||dist(pos,enemy)<5)continue;
      if(!inArena(pos.x,pos.z,.53)||blocked(boxes,pos,pos,.53,.45))continue;
      // Low indoor cover only counts if it blocks a crouched eye line to
      // the last observed opponent. The delta below spans one segment.
      if(indoors){
        const delta=[enemy.x-pos.x,enemy.y+.5-crouched,enemy.z-pos.z];
        if(segment([pos.x,crouched,pos.z],delta,[b.l+.08,b.b||0,b.t+.08,b.r-.08,b.h,b.f-.08],1)===1)continue;
      }else if(!blocked([b],pos,enemy,-.1,1.06))continue;
      const obstacle=blocked(boxes,p,pos,R-.01,clearance);
      // Allow a short detour around the object we will hide behind, never
      // send the bot around the far side of a long wall to find cover.
      if(obstacle&&(!indoors||obstacle!==b||Math.max(b.r-b.l,b.f-b.t)>5))continue;
      const cost=distance+(obstacle?2:0)+(indoors&&b.h<1.5?1:0);
      if(cost<best){best=cost;point=pos}
    }
  }
  return point;
}

// Check what is approaching the runner in the next fraction of a second.
// This is deliberately infrequent, with an imperfect front-facing view.
function dodgeDirection(m,p){
  let best=.8,result=null;
  function approaching(x,z,vx,vz,radius){
    const dx=x-p.x,dz=z-p.z,d=dx*dx+dz*dz;
    if(d>35*35||d>16&&dx*Math.sin(p.a)-dz*Math.cos(p.a)<0)return;
    vx-=p.vx;vz-=p.vz;
    const speed=vx*vx+vz*vz;
    if(speed<80)return;
    const time=-(dx*vx+dz*vz)/speed;
    if(time<=.02||time>best||Math.hypot(dx+time*vx,dz+time*vz)>radius)return;
    const path=footprints(m,p,3);
    const lateral=Math.atan2(vx,-vz)+(dx*vz-dz*vx>=0?1:-1)*Math.PI/2;
    const escape=blocked(path,p,offset(p,lateral,2.5),R-.01)?lateral+Math.PI:lateral;
    if(!blocked(path,p,offset(p,escape,2.5),R-.01)){
      best=time;result=escape;
    }
  }
  for(const c of m.cars)if(c.driver&&!c.down&&Math.abs(c.s)>10){
    approaching(c.x,c.z,Math.sin(c.a)*c.s,-Math.cos(c.a)*c.s,isBike(c.t)?1.6:2.8)
  }
  for(const shot of m.shots)if(shot.owner!==p.id&&Math.abs(shot.o[1]-p.y)<4){
    approaching(shot.o[0],shot.o[2],shot.v[0],shot.v[2],3.5);
  }
  return result;
}

export class ArenaBot{
  constructor(seed,id,role){
    this.id=id;
    this.style=roles[role];
    // AI timing has its own random sequence, independent of shot spread.
    this.rand=rng(seed^Math.imul(id,0x9e3779b9));
    // Each competitor keeps the same tempo through respawns. These values
    // affect decisions and inputs only, never the simulation of a shot.
    const style=rng(Math.imul(id,0x45d9f3b)^seed^0xd389215);
    this.habits={
      lag:7+Math.floor(style()*5),hesitation:Math.floor(style()*9),
      turn:.044+style()*.018,drift:.96+style()*.23,lead:.22+style()*.25,
      burst:Math.floor(style()*10),pauseChance:.22+style()*.42
    };
    this.lastToss=-Infinity;
  }
  between(low,high){return Math.floor(low+this.rand()*(high-low+1))}
  spawn(m,p){
    p.tool=this.style.tool;
    // The second trio favours different pickups. Keep each preference
    // through respawns, even when players join or leave partway through.
    this.favorites??=m.bots.size>roles.length?this.style.alternate:this.style.favorites;
    const centre={x:Math.round(p.x/BLOCK)*BLOCK,z:Math.round(p.z/BLOCK)*BLOCK};
    p.a=wrap(yaw(p,centre)+this.rand()-.5);
    this.target=0;this.contact=null;this.seenAt=-Infinity;this.inView=false;
    this.samples=[];this.tracked=null;this.search=null;this.searchUntil=0;
    this.nextRadar=m.tick+this.between(27,62);this.nextListen=0;
    this.plantUntil=0;this.lookSpeed=0;this.pitchSpeed=0;
    this.firstSeen=Infinity;this.toss=null;this.nextTossCheck=0;
    this.attacker=0;this.hurtAt=-Infinity;
    this.plan=null;this.shelter=null;this.shelterUntil=0;
    this.nextScan=m.tick+this.between(1,9);this.nextPath=0;
    this.switchSide=0;this.side=this.rand()<.5?-1:1;
    this.nextFire=0;this.endFire=0;this.nextAbility=m.tick+this.between(70,160);
    this.jumpUntil=0;this.nextMove=0;this.scanForCover=0;this.nextSwap=0;
    this.dodgeAt=0;this.dodgeUntil=0;this.checkDanger=0;this.reactAt=Infinity;
    this.lastSpot={x:p.x,z:p.z};this.nextSpot=m.tick+60;this.unstick=0;
    this.nextLoot=0;this.pickup=null;this.patrol=centre;this.patrolUntil=0;
    this.visit=null;this.nextVisit=m.tick;
    this.patrolIndex=(this.patrolIndex??this.id)+1;
    this.errorX=0;this.errorY=0;this.aimX=0;this.aimY=0;this.nextAim=0;
  }
  hurt(tick,owner){
    if(owner&&owner!==this.id){this.attacker=owner;this.hurtAt=tick}
  }
  searchHint(m,p,contested){
    // A quick look at the same radar as the player, or the direction of
    // noise, suggests a place to investigate. Neither grants a sighting.
    const now=m.tick,radar=now>=this.nextRadar;
    if(!radar&&now<this.nextListen)return;
    if(radar)this.nextRadar=now+this.between(100,175);
    let hint=null,best=Infinity;
    for(const q of m.people.values()){
      if(q===p||q===contested||q.down||q.shield)continue;
      const d=dist(p,q);
      if(d>noticeRange)continue;
      const hit=this.attacker===q.id&&now-this.hurtAt<25;
      const loud=d<27&&q.fired&&q.rest<13;
      if(!radar&&!hit&&!loud)continue;
      const score=d+(hit?-38:loud?-21:0)+this.rand()*12;
      if(score>=best)continue;
      best=score;
      const direction=Math.round(yaw(p,q)*9/Math.PI)*Math.PI/9;
      hint=offset(p,direction,clamp(Math.round(d/8)*8,4,noticeRange))
    }
    if(hint){
      hint.x=clamp(hint.x,1-ARENA_HALF,ARENA_HALF-1);
      hint.z=clamp(hint.z,1-ARENA_HALF,ARENA_HALF-1);
      this.search=hint;this.searchUntil=now+this.between(108,168);
      this.nextListen=now+this.between(46,75);this.nextPath=0;
    }
  }
  scan(m,p){
    const now=m.tick;
    this.nextScan=now+this.between(7,10);
    const previous=m.people.get(this.target);
    let enemy=null,best=-Infinity;
    for(const q of m.people.values()){
      if(q===p||q.down||q.shield)continue;
      const d=dist(p,q);
      if(d>noticeRange)continue;
      // Peripheral vision narrows while looking down the sights. Even at
      // arm's length, someone directly behind needs a turn before detection.
      const facing=Math.cos(wrap(yaw(p,q)-p.a));
      const edge=d<6?.09:.44+p.ads*.20;
      if(facing<edge||Math.abs(Math.atan2(q.y+1-eye(p),d)-p.p)>.88||!visible(m,p,q))continue;
      const retaliation=this.attacker===q.id&&now-this.hurtAt<110;
      let crowd=0;
      for(const b of m.brains.values()){
        if(b!==this&&b.inView&&b.target===q.id&&!m.people.get(b.id)?.down)crowd++;
      }
      // The dining screens now expose long sight lines into ongoing duels.
      // A distant bystander in a busy match should usually look elsewhere
      // before joining one, even while another contact is in memory.
      if(crowd&&m.bots.size>=5&&d>18&&!retaliation&&this.target!==q.id&&now<this.searchUntil)continue;
      const pressure=crowd*(d<9||retaliation?14:40)+Math.max(0,crowd-1)*30;
      const priority=35-d*.42+facing*5+(retaliation?21:0)
        +(this.target===q.id?12:0)-pressure+this.rand()*4;
      if(priority>best){best=priority;enemy=q}
    }
    // When the only visible fight is already crowded, give other sounds
    // and recent radar hints a chance. Never ignore a close threat or
    // abandon an ongoing duel for a map marker.
    if(enemy&&best<0&&!this.target&&dist(p,enemy)>12){
      this.searchHint(m,p,enemy);
      if(this.search&&this.searchUntil>now&&dist(this.search,enemy)>9)return
    }
    if(!enemy){
      this.inView=false;this.endFire=0;
      if(previous&&!previous.down&&!previous.shield&&now-this.seenAt<=memoryTicks){
        // Search only the remembered location. Never refresh it from an
        // obscured opponent, even if they move or change direction.
        return
      }
      this.target=0;this.contact=null;this.seenAt=-Infinity;this.firstSeen=Infinity;
      this.samples.length=0;this.tracked=null;
      this.searchHint(m,p);
      return
    }
    const changed=enemy.id!==this.target,acquired=changed||!this.inView;
    if(acquired){
      const delay=changed?this.between(34,49):this.between(21,33);
      const wait=now+delay+this.habits.hesitation;
      this.reactAt=now+this.habits.lag+5;
      this.nextFire=changed?wait:Math.max(wait,this.nextFire);
      this.endFire=0;this.nextPath=0;this.target=enemy.id;
      this.samples.length=0;this.tracked=null;this.nextAim=0;
      this.lookSpeed=this.pitchSpeed=0;
      if(changed||now-this.seenAt>45)this.firstSeen=now;
    }
    // Estimate travel from consecutive visible positions. The aim controller
    // consumes these observations later, so a reversal initially fools it.
    const elapsed=acquired?0:(now-this.seenAt)*DT;
    const vx=elapsed?(enemy.x-this.contact.x)/elapsed:0;
    const vz=elapsed?(enemy.z-this.contact.z)/elapsed:0;
    this.contact={tick:now,x:enemy.x,z:enemy.z,vx:clamp(vx,-13,13),vz:clamp(vz,-13,13),
      y:enemy.car<0?enemy.y+height(enemy)*.59:fleet[m.cars[enemy.car].t][7]*.6};
    this.samples.push(this.contact);
    if(this.samples.length>4)this.samples.shift();
    this.inView=true;this.seenAt=now;this.search=null
  }
  considerToss(m,p,known,d){
    const now=m.tick,age=now-this.seenAt;
    // Only consider a throw when a long exchange has just broken off.
    // Never chase a radar-only contact or update aim from unseen movement.
    if(!known||p.grenades!==3||p.load||p.burst||!p.floor||p.hp<HP*.4||
      age<11||age>32||now-this.firstSeen<180||d<13||d>24||now<this.nextTossCheck)return;
    const angle=yaw(p,known);
    if(Math.abs(wrap(angle-p.a))>.68)return;
    this.nextTossCheck=now+180;
    // At most one per life and at most one across the bots in six seconds.
    for(const b of m.brains.values())if(now-b.lastToss<360)return;
    if(this.rand()>.36)return;
    this.lastToss=now;
    this.toss={a:angle+(this.rand()-.5)*.22,p:.09+this.rand()*.14,release:now+this.between(17,29)};
  }
  loot(m,p){
    this.nextLoot=m.tick+36;
    const fav=this.favorites;
    const value=gun=>fav.includes(gun)?5-fav.indexOf(gun):0;
    let best=0;this.pickup=null;
    for(let i=0;i<m.w.items.length;i++){
      const [x,z,,gun]=m.w.items[i];
      if(!inArena(x,z,R))continue;
      if(m.missing[i]||gun===p.gun||gun===p.second||Math.abs(x-p.x)>20)continue;
      const d=dist(p,{x,z});
      if(d>20)continue;
      const score=(value(gun)-value(p.gun))*6+.5-d;
      if(score>best){best=score;this.pickup={x,z,i}}
    }
  }
  choosePatrol(m,p){
    const now=m.tick,room=inside(m,p);
    const route=this.visit;
    if(route){
      // Always finish on the street, through a different door. Abandon
      // stale routes if a fight carries us away or blocks the entrance.
      if(now<this.patrolUntil&&route.stops.length&&dist(p,route.venue)<32){
        route.entering=false;
        this.patrol=route.stops.shift();
        this.patrolUntil=now+620;this.nextPath=0;return;
      }
      this.visit=null;
      this.nextVisit=now+420+(this.id%4)*60;
    }
    this.patrolIndex++;
    // Stagger trips between rivals so that some still patrol the streets.
    // Use doors and walkable lanes, never the position of a hidden player.
    if(now>=this.nextVisit&&m.w.venues?.length){
      const range=m.bots.size<=3?34:46;
      let venue,entry,best=Infinity;
      for(const v of m.w.venues){
        if(room&&v!==room)continue;
        let users=0;
        for(const bot of m.brains.values())if(bot.visit?.venue===v)users++;
        for(const door of v.doors){
          const d=dist(p,door);
          // Every third patrol stays local. At 21–25 metres from a street
          // centerline the near doors are still on the current block.
          if(!room&&(d>range||d>25&&this.patrolIndex%3===0))continue;
          // The diner aisle is narrow and tucked behind two rows of
          // booths. Prefer it for nearby arrivals, not a cross-town route.
          const cost=d+users*14+(door.diner?Math.max(0,d-6):0);
          if(cost<best){venue=v;entry=door;best=cost}
        }
      }
      if(venue){
        const exits=venue.doors.filter(door=>door!==entry&&!door.diner);
        const exit=exits[this.patrolIndex%exits.length];
        const lanes=venue.goals.filter(q=>dist(q,entry)>7&&dist(q,exit)>7);
        const stop=lanes.length?lanes[this.patrolIndex%lanes.length]:venue;
        const stops=[stop,threshold(exit,-3)];
        if(!room)stops.unshift(threshold(entry,2.4));
        this.patrol=stops.shift();this.patrolUntil=now+700;
        this.visit={venue,stops,entering:!room};this.nextPath=0;return;
      }
    }
    const [x,z]=m.w.spawns[this.between(0,m.w.spawns.length-1)];
    this.patrol={x:Math.round(p.x/BLOCK)*BLOCK+x,z:Math.round(p.z/BLOCK)*BLOCK+z};
    if(!inArena(this.patrol.x,this.patrol.z,1))this.patrol={x,z};
    this.patrolUntil=now+310;
  }
  command(m,p){
    let k=0,a=p.a,tilt=p.p;
    if(p.down)return {k,a,p:tilt};
    const now=m.tick,rand=this.rand;
    if(now>=this.nextScan||this.target&&!m.people.has(this.target))this.scan(m,p);
    const q=m.people.get(this.target),known=q&&!q.down&&!q.shield&&this.contact;
    const seen=known&&this.inView&&now-this.seenAt<10;
    const habit=this.habits;
    while(this.samples.length&&this.samples[0].tick<=now-habit.lag)this.tracked=this.samples.shift();
    if(this.search&&(now>=this.searchUntil||dist(p,this.search)<2))this.search=null;
    const d=known?dist(p,known):Infinity;
    const reacting=seen&&now>=this.reactAt;
    const room=inside(m,p);
    if(!this.toss&&!seen&&known&&!room&&!inside(m,known))this.considerToss(m,p,known,d);
    if(this.toss){
      const {release,a:aim,p:pitch}=this.toss;
      if(now>=release)this.toss=null;
      // Hold G while sidestepping, then release through the same input
      // path as a player. The authority handles inventory and the bounce.
      k=(this.side>0?K.D:K.A)|(this.toss?K.GRENADE:0);
      return {k,a:bearing(a,aim,.073),p:advance(tilt,pitch,.05)};
    }
    const hurt=now-this.hurtAt<94;
    const comet=p.gun===6;
    // A Comet with one or more shells can interrupt the remaining load.
    // All other reloads keep the normal cover and timing behaviour.
    const ready=!p.load||(comet&&p.ammo>0);
    const retreat=p.hp<HP*.37||!ready||p.ammo===0;
    const range=reach[p.gun],spacing=Math.min(this.style.spacing,range*.57,room?9:Infinity);
    const seekCover=seen&&retreat&&now>=this.scanForCover&&(!room||now>=this.shelterUntil);
    const nearby=seekCover||now>=this.nextMove?footprints(m,p,15):null;
    if(now>=this.switchSide){
      // Sometimes plant the feet before changing strafe direction.
      if(seen&&this.switchSide&&rand()<habit.pauseChance)this.plantUntil=now+this.between(9,21);
      this.side*=-1;this.switchSide=now+this.between(33,91);
    }
    if(seekCover){
      this.scanForCover=now+69;
      const shelter=nearbyShelter(p,known,nearby,room);
      if(shelter){
        this.shelter=shelter;
        this.shelterUntil=now+Math.max(this.between(85,151),room?dist(p,shelter)*17+60:0);
        this.nextPath=0
      }
    }
    if(seen&&d<(room?3.5:6))this.shelterUntil=0;
    const hiding=now<this.shelterUntil;
    if(!seen&&now>=this.nextLoot)this.loot(m,p);
    if(this.pickup&&m.missing[this.pickup.i])this.pickup=null;
    if(this.pickup&&(!seen||d>range)&&dist(p,this.pickup)<2.65){
      const pick=interactable(p,m.w,m.cars,m.missing);
      if(pick?.[0]==='grab'&&pick[1]===this.pickup.i){k|=K.USE;this.pickup=null;this.nextPath=0}
    }
    const entered=this.visit?.entering&&room===this.visit.venue&&inside(m,p,-1.1);
    if(entered||now>=this.patrolUntil||dist(p,this.patrol)<(this.visit?1.35:2))this.choosePatrol(m,p);
    const fighting=seen&&d<=range&&!hiding;
    const flank=this.visit?.entering&&seen&&d>22&&dist(p,this.patrol)<(m.bots.size<=3?12:32)&&!retreat;
    let moving=false,moveAngle=0,run=false;
    if(fighting&&!flank){
      const direction=yaw(p,known);
      const forward=d>spacing*1.35?.88:d<spacing*.65?-.87:0;
      moveAngle=direction+Math.atan2(this.side,forward);
      moving=now>=this.plantUntil;
    }else{
      // A distant radar blip shouldn't drag everyone out of a room. Check
      // nearby sounds, recent hits and indoor hints before finishing a lap.
      const investigate=this.search&&(m.bots.size<=3||!this.visit||hurt||dist(p,this.search)<14||inside(m,this.search));
      const goal=hiding?this.shelter:flank?this.patrol:this.pickup||known||(investigate?this.search:this.patrol);
      if(now>=this.nextPath||!this.plan||this.plan!==p&&dist(p,this.plan)<.72&&dist(p,goal)>1.1){
        this.plan=waypoint(m,p,goal);
        this.nextPath=now+(room?this.between(35,43):this.between(27,46));
      }
      const arrival=hiding?(room ? .22 : .65):1.1;
      if(dist(p,goal)>arrival){
        moveAngle=yaw(p,this.plan);moving=true;run=dist(p,this.plan)>4;
      }else if(hiding)k|=K.DUCK;
    }
    if(now>=this.nextSpot){
      if(moving&&dist(p,this.lastSpot)<.48&&p.floor){
        this.unstick=now+30;this.nextPath=0;this.side*=-1;
      }
      this.nextSpot=now+48;this.lastSpot={x:p.x,z:p.z};
    }
    if(moving&&now<this.unstick)moveAngle+=this.side*Math.PI*.52;
    if(now>=this.checkDanger&&p.floor){
      this.checkDanger=now+this.between(11,19);
      const escape=dodgeDirection(m,p);
      if(escape!==null){
        // Even a good read takes time to act on. A late dodge can fail.
        this.escape=escape;
        this.dodgeAt=now+habit.lag+4;
        this.dodgeUntil=this.dodgeAt+24;this.checkDanger=this.dodgeUntil+12
      }
    }
    const avoiding=now>=this.dodgeAt&&now<this.dodgeUntil;
    if(avoiding){moving=true;moveAngle=this.escape;run=true;k&=~K.DUCK}
    if(moving&&!inArena(p.x,p.z,3)){
      const future=offset(p,moveAngle,2.5);
      if(!inArena(future.x,future.z,R)){
        moveAngle=yaw(p,{x:0,z:0});
        this.side*=-1;this.nextPath=0
      }
    }
    if(moving&&now>=this.nextMove){
      this.nextMove=now+7;
      const ahead=offset(p,moveAngle,1.75);
      const edge=blocked(nearby,p,ahead,R-.02,.46);
      if(edge&&p.floor){
        const vault=!room||blockedEntrance(m,p,room)&&room.bays.some(q=>dist(p,q)<3.5);
        if(vault&&edge.h-p.y<1.54)this.jumpUntil=now+15;
        else if(fighting&&!flank){
          this.side*=-1;this.switchSide=now+33;
          if(room)moveAngle=yaw(p,known)+this.side*Math.PI/2;
        }else this.nextPath=0;
      }
    }
    if(now<this.jumpUntil)k|=K.JUMP;

    const tracking=seen&&d<=range*1.12;
    if(tracking&&this.tracked){
      // React to sampled positions and velocity. Small correlated tracking
      // errors and finite turn rates give human players room to evade.
      if(now>=this.nextAim){
        this.nextAim=now+this.between(12,23);
        const width=(.51+d*.026)*habit.drift*(hurt?1.13:1)*(p.floor?1:1.35);
        this.aimX=(rand()*2-1)*width;this.aimY=(rand()*2-1)*width*.52;
      }
      this.errorX+=(this.aimX-this.errorX)*.15;this.errorY+=(this.aimY-this.errorY)*.15;
      const sample=this.tracked;
      const travel=gear[p.gun][11]?dist(p,sample)/gear[p.gun][11]:0;
      const lead=Math.min(.68,travel*.82+(now-sample.tick)*DT*habit.lead);
      const point={x:sample.x+sample.vx*lead,z:sample.z+sample.vz*lead};
      // Gravity is applied before translation on each server tick. The
      // estimated flight uses the sampled contact, including tracking error.
      const horizontal=dist(p,point);
      const flight=comet?horizontal/gear[p.gun][11]:0;
      const lift=COMET_GRAVITY*flight*(flight+DT)*.5;
      const aim=yaw(p,point)+Math.atan2(this.errorX,Math.max(horizontal,4))-p.sway*.32;
      const pitch=Math.atan2(sample.y+lift+this.errorY-eye(p),Math.max(.5,horizontal))-p.climb*.43;
      // Accelerate into the turn and ease off near the aim point. Changing
      // direction takes several frames and can produce a small overshoot.
      this.lookSpeed+=(clamp(wrap(aim-a)*.24,-habit.turn,habit.turn)-this.lookSpeed)*.36;
      this.pitchSpeed+=(clamp((pitch-tilt)*.21,-.035,.035)-this.pitchSpeed)*.38;
      a=wrap(a+this.lookSpeed);tilt+=this.pitchSpeed;
      if(fighting){
        if(d>9&&!p.load)k|=K.AIM;
        const aligned=Math.abs(wrap(a-aim))<.068&&Math.abs(tilt-pitch)<.085;
        const tapReady=!comet||(p.cd<=1&&!(p.last&K.FIRE));
        const canFire=ready&&tapReady&&p.ammo&&aligned&&!(k&K.USE)&&(!travel||d>7);
        if(canFire&&now>=this.nextFire&&visible(m,p,q)){
          if(comet){
            // Send one genuine tap, release, then take a little time to
            // line up the next shot after the shared cooldown elapses.
            this.endFire=0;this.nextFire=now+Math.ceil(gear[p.gun][3])+this.between(7,17);
          }else if(now>=this.endFire)this.endFire=now+this.between(16,30)+habit.burst;
          k|=K.FIRE;
        }
        if(this.endFire&&now>=this.endFire-1){
          this.nextFire=now+this.between(21,40);this.endFire=0;
        }
      }
    }else if(!tracking){
      this.lookSpeed=this.pitchSpeed=0;
      a=bearing(a,moving?moveAngle:known?yaw(p,known):a,.064);
      tilt=advance(tilt,0,.038);
    }
    if(moving){
      k|=walk(moveAngle,a);
      if(run&&!tracking){
        k|=K.RUN;
        if(!room&&!p.slideLock&&Math.hypot(p.vx,p.vz)>5.9&&p.floor&&!hiding&&rand()<.004)k|=K.DUCK;
      }
    }
    if(ready&&!(k&K.USE)){
      const needSwap=reacting&&((d>range+3&&d<=reach[p.second])||(fighting&&(!p.ammo||gear[p.gun][10]&&d<7)));
      if(needSwap&&now>=this.nextSwap&&p.spare>0&&p.second>=0&&p.spareCd<=0){
        k=(k&~K.FIRE)|K.SWAP;
        this.nextSwap=now+59;
      }else if(!p.load&&!fighting&&p.ammo<gear[p.gun][2]*(comet?1:.53))k|=K.LOAD;
    }
    if(!p.cool&&now>=this.nextAbility&&p.floor&&(reacting||avoiding)){
      const dodge=p.tool===0&&moving&&(avoiding||hurt||d<10)&&
        (!room||!blocked(nearby||footprints(m,p,5),p,offset(p,moveAngle,4),R,.46));
      const lift=p.tool===1&&(avoiding||fighting&&(hurt||d<15))&&!inside(m,p,2);
      const cover=p.tool===2&&seen&&d>7&&retreat&&hurt;
      if(dodge||lift||cover){
        k|=K.SPECIAL;this.nextAbility=now+this.between(83,151);
      }
    }
    return {k,a,p:clamp(tilt,-1.45,1.45)};
  }
}
