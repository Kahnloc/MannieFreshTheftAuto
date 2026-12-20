import {chassis,resetDrive} from './public/vehicle-dynamics.mjs';
import {city,clamp,fleet,rng,isBike,collisionHeight,inArena} from './public/city.mjs';
import {ArenaBot} from './bots.mjs';
import {footfall} from './public/footfalls.mjs';
import {points,HP,combatStep,equip,delivery,traceShot,abilities,applySlow,TERSLA_ACTIVE} from './public/sim.mjs';
import {advanceComet,cometSplash,playerProximity,cancelReload,FRAG_CAP,REFILL_AMOUNT,REFILL_TICKS,castNames} from './public/sim.mjs';
import {throwFrag,advanceFrags} from './public/frags.mjs';
import {carSize,carSurface,impactPoint,motorPower,advanceCar,coastCar,deflect,wrap} from './public/sim.mjs';
import {DT,K,player,makeCar,look,eye,dist,sceneRay,carRay,clear,motion,gear,interactable,cone} from './public/sim.mjs';
import {MIN_IMPACT_SPEED,PILEUP_TICKS,invMass,crashLoad,applyCrush,occupantLoad,eject,tipBike,tumbleStep} from './public/crashes.mjs';
const at=(o,d,t)=>o.map((n,i)=>n+d[i]*t);
const IGNITION_FRACTION=.10, FIRE_TICKS=8*60;
const REWIND=15; // bounded 250 ms total, including the render buffer
function electricHit(p,strong,event){
  if(!p.down&&p.hp>0)applySlow(p,strong);
  event.slow=p.hp>0?p.slow:0;event.slowPct=p.hp>0?p.slowPct:0
}
// One spatial index per room. Bucket membership follows each individual
// movement, including the wrap at the far ends of the city. Final contact
// resolution still tests exact vehicle shapes in the original ID order.
class TrafficGrid{
  cells=new Map();
  nearby=[];
  key(c){return Math.floor(c.x/32)+128*Math.floor(c.z/32)}
  add(c,key){
    let row=this.cells.get(key);
    if(!row)this.cells.set(key,row=[]);
    row.push(c)
  }
  reset(cars){
    for(const bucket of this.cells.values())bucket.length=0;
    for(const c of cars)if(!c.down)this.add(c,this.key(c))
  }
  moved(c,from){
    const to=this.key(c);
    if(to===from)return;
    const row=this.cells.get(from);
    row.splice(row.indexOf(c),1);this.add(c,to)
  }
  around(c,east,reach){
    const side=7+(Math.abs(c.s)+Math.abs(c.drift))*DT;
    const rx=east?Math.max(side,reach):side,rz=east?side:Math.max(side,reach);
    const result=this.nearby;result.length=0;
    for(let x=Math.floor((c.x-rx)/32);x<=Math.floor((c.x+rx)/32);x++)
      for(let z=Math.floor((c.z-rz)/32);z<=Math.floor((c.z+rz)/32);z++){
        const row=this.cells.get(x+128*z);
        if(row)for(const other of row)if(c!==other)result.push(other)
      }
    return result.sort((a,b)=>a.id-b.id)
  }
}
export class Match{
  constructor(seed=Date.now()){
    this.w=city();this.cars=this.w.cars.map(makeCar);this.people=new Map();this.tick=0;
    this.trafficGrid=new TrafficGrid();
    this.rand=rng(seed);this.events=[];this.missing={};this.shots=[];this.frags=[];this.next=1;this.bots=new Set();
    this.changed=new Set();this.shotId=0;
    this.impacts=new WeakMap();
    this.contacts=new Map();this.burning=new Map();this.restored=new Set();
    this.poseHistory=new Array(REWIND+1);
    this.botSeed=seed;this.brains=new Map();
    this.footfalls=new Map();
    this.shells=new Map();
    this.seatShell=p=>this.shells.set(p.id,{type:'shell',id:p.id,tick:this.tick,ammo:p.ammo,fired:p.fired});
  }
  spawn(id,name,first){
    const base=this.w.spawns,others=[...this.people.values()].filter(p=>p.id!==id&&!p.down);
    // Always respawn at the original crossing, even if a player reaches
    // a distant corner of the perimeter road.
    const anchor=others.find(p=>!this.bots.has(p.id));
    let best=-Infinity,a=base[0];
    for(let spot of base){
      let [x,z]=spot;
      if(!clear(this.w,x,z,.5)||this.cars.some(c=>!c.down&&dist(c,{x,z})<4))continue;
      let range=Math.min(200,...others.map(p=>dist(p,{x,z})));
      let score=Math.min(range,38)-Math.max(0,range-55)*.35+this.rand()*7;
      if(first&&x===0&&z===15)score=999;
      if(score>best){best=score;a=spot}
    }
    let [x,z]=a;
    return player(id,name,x,z,Math.atan2((anchor?.x||0)-x,z-(anchor?.z||0)))
  }
  add(name,bot=false,tool=0,lookId){
    let id=this.next++,base=name,i=2;
    while([...this.people.values()].some(p=>p.name===name))name=base.slice(0,12)+' '+i++;
    const p=this.spawn(id,name,!bot&&this.people.size===this.bots.size);
    p.tool=Number.isInteger(tool)&&tool>=0&&tool<abilities.length?tool:0;
    p.lookId=Number.isInteger(lookId)&&lookId>=0&&lookId<castNames.length?lookId:(id-1)%castNames.length;
    if(bot){
      const brain=new ArenaBot(this.botSeed,id,this.bots.size%3);
      this.bots.add(id);this.brains.set(id,brain);brain.spawn(this,p);
    }
    this.people.set(id,p);return p
  }
  drop(id){
    let p=this.people.get(id);
    if(p?.car>=0)this.release(p);
    this.people.delete(id);this.bots.delete(id);this.brains.delete(id)
  }
  release(p){
    let c=this.cars[p.car];
    resetDrive(c);
    c.driver=0;c.s=0;c.drift=0;p.car=-1;p.vx=p.vz=0;this.changed.add(c.id);
    for(let r of [2,3.4,5])for(let s of [0,Math.PI,Math.PI/2,-Math.PI/2]){
      let x=c.x+Math.cos(c.a+s)*r,z=c.z+Math.sin(c.a+s)*r;
      if(inArena(x,z,.4)&&clear(this.w,x,z,.4)&&this.cars.every(v=>v.id===c.id||v.down||dist(v,{x,z})>2.8)){p.x=x;p.z=z;return}
    }
  }
  use(p){
    let pick=interactable(p,this.w,this.cars,this.missing);
    if(!pick)return;
    let [op,id]=pick;
    if(op==='exit'){this.release(p);return}
    p.slide=0;cancelReload(p);p.burst=0;p.duck=false;p.preparing=p.underhand=false;
    if(op==='drive'){
      p.spring=p.landSlide=false;
      let c=this.cars[id];c.auto=0;c.tip=0;c.driver=p.id;p.car=id;p.shield=0;p.y=0;p.x=c.x;p.z=c.z;
      this.changed.add(c.id);
    }else{
      let gun=this.w.items[id][3];
      equip(p,gun,true);
      this.missing[id]=this.tick+600;
      this.events.push({type:'grab',id:p.id,gun})
    }
  }
  collectRefill(p){
    if(p.down||p.tumble||p.car>=0||p.grenades>=FRAG_CAP||p.y>1.22)return;
    const spots=this.w.refills;
    for(let i=0;i<spots.length;i++){
      const [x,z,y]=spots[i],dx=x-p.x,dz=z-p.z;
      if(Math.abs(dx)>1.55||Math.abs(dz)>1.55||Math.abs(p.y-y)>1.15)continue;
      const d=Math.hypot(dx,dz),key='frag'+i;
      if(d>1.55||this.missing[key])continue;
      if(d>.05&&sceneRay(this.w,[p.x,.62,p.z],[dx/d,0,dz/d],d)<d)continue;
      const added=Math.min(REFILL_AMOUNT,FRAG_CAP-p.grenades);
      p.grenades+=added;
      this.missing[key]=this.tick+REFILL_TICKS;
      this.events.push({type:'refill',id:p.id,spot:i,added,total:p.grenades});
      return
    }
  }
  damage(p,n,owner,gun,crit=false,electric=false,direct,cause){
    if(!p||p.down||n<=0)return;
    if(p.shield){
      if(owner!==p.id&&gun>=0)this.events.push({type:'blocked',id:p.id,owner,gun});
      return
    }
    this.brains.get(p.id)?.hurt(this.tick,owner);
    n=Math.min(p.hp,n);
    p.hp-=n;p.regen=540;
    const event={type:'hit',id:p.id,owner,n,crit,gun,electric:!!electric&&owner!==p.id};
    if(cause)event.cause=cause;
    if(direct!==undefined){event.direct=direct;event.splash=!direct}
    this.events.push(event);
    if(event.electric){
      const strong=p.spring&&!p.floor;
      if(this.pendingSlows)this.pendingSlows.push({p,strong,event});
      else electricHit(p,strong,event)
    }
    if(p.hp)return;
    if(!p.tumble)p.vx=p.vy=p.vz=0;
    else if(p.tumble.phase==='rise')p.tumble=null;
    p.down=183;p.deaths++;p.spring=p.landSlide=false;p.springBank=0;
    p.preparing=p.underhand=false;cancelReload(p);
    p.tersla=p.terslaKills=p.slow=p.slowPct=p.weakSlow=0;p.terslaRefreshed=false;
    if(p.car>=0)this.release(p);
    let killer=this.people.get(owner);
    if(killer&&killer!==p)killer.kills++;
    this.events.push({type:'ko',killer:cause&&(!killer||killer===p)?'Crash':killer?.name||'Port Sol',victim:p.name,owner,id:p.id,gun});
    // The charge has to be active at the elimination. This counts credited
    // KOs of any kind, including a double KO on a single simulation step.
    if(killer&&killer!==p&&killer.tool===4&&killer.tersla>0&&!killer.down&&!killer.terslaRefreshed){
      if(++killer.terslaKills===2){
        killer.terslaRefreshed=true;
        killer.tersla=TERSLA_ACTIVE;
        this.events.push({type:'refresh',id:killer.id,tool:4,victim:p.id})
      }
    }
    // Check the killer at KO time, including delayed credit. Every enemy
    // KO refills the primary. A jump can earn a reserve even while ready.
    if(killer&&killer!==p&&killer.tool===3&&!killer.down){
      const airborne=killer.car<0&&!killer.floor;
      const banked=airborne&&!killer.springBank;
      killer.cool=0;
      if(banked)killer.springBank=1;
      this.events.push({type:'refresh',id:killer.id,tool:3,victim:p.id,
        airborne,banked,bank:killer.springBank})
    }
  }
  // Shared by direct hits, splash and secondary explosions. Personal
  // damage (including an exposed rider) and crash physics are separate.
  vehicleHit(c,damage,owner,gun,point){
    if(damage>0)this.dent(c,Math.max(1,Math.round(damage/3)),owner,gun,point)
  }
  // Both launchers share this fraction of original durability. Use the
  // actual contact, never the blast centre or the owner of a chain reaction.
  launcherHit(c,owner,gun,point){
    this.dent(c,Math.ceil(fleet[c.t][8]/(isBike(c.t)?2:3)),owner,gun,point)
  }
  dent(c,n,owner,gun,point,crash){
    if(c.down||n<=0)return;
    n=Math.min(c.hp,n);
    // Scatter still has one hit marker. Its simultaneous contacts can leave
    // wear on several panels, even if the combined hit breaks the vehicle.
    const marks=(Array.isArray(point?.[0])?point:[point]).map(o=>carSurface(c,o));
    const counts=[0,0,0,0],max=fleet[c.t][8];
    for(const mark of marks)counts[mark.zone]++;
    for(let zone=0;zone<4;zone++)if(!crash&&counts[zone]){
      const wear=Math.max(1,Math.round(130*n*counts[zone]/(marks.length*max)));
      c.dmg[zone]=Math.min(100,c.dmg[zone]+wear)
    }
    const primary=marks.reduce((a,b)=>counts[b.zone]>counts[a.zone]?b:a);
    if(crash||gun>=0)this.events.push({type:crash?'impact':'armor',id:c.id,owner,gun,n,...primary,...crash});
    c.hp-=n;this.changed.add(c.id);
    if(!c.hp)this.wreck(c,owner,gun);
    else if(c.hp<=max*IGNITION_FRACTION&&!c.burn){
      c.burn=FIRE_TICKS;this.burning.set(c.id,{owner,gun})
    }
  }
  wreck(c,owner,gun){
    if(c.down)return;
    // Mark it destroyed before resolving any chain reaction.
    c.down=720;c.hp=c.burn=c.s=c.drift=c.lean=c.spin=c.skid=0;
    this.impacts.delete(c);this.burning.delete(c.id);this.changed.add(c.id);
    if(c.driver){
      const driver=this.people.get(c.driver);
      this.damage(driver,HP,owner,gun);
      if(driver?.car===c.id)this.release(driver);
      c.driver=0
    }
    this.blast([c.x,1,c.z],5.8,80,owner,gun,0,c.id)
  }
  freshContact(key){
    const fresh=!this.contacts.has(key);
    this.contacts.set(key,this.tick+24);
    return fresh
  }
  tossProp(id,dx,dz,speed){
    const {key,x,z}=this.w.furniture[id];
    if(this.w.knocked.has(id))return;
    if(!dx&&!dz)dz=1;
    const length=Math.hypot(dx,dz);
    dx/=length;dz/=length;
    let travel=key==='light'?.24:clamp(speed*(key==='bin'?.32:.16),.5,9);
    // The resting position must stay in front of the next fixed obstacle.
    for(let k=.4;k<travel;k+=.4){
      if([...this.w.near(x+k*dx,z+k*dz,1)].some(b=>b.street!==id&&b.b<1&&b.h>.32&&
          x+k*dx>=b.l-.26&&x+k*dx<=b.r+.26&&z+k*dz>=b.t-.26&&z+k*dz<=b.f+.26)){
        travel=k-.4;break
      }
    }
    this.w.knocked.set(id,{tick:this.tick,dx,dz,travel});
    this.propsDirty=true;
    this.events.push({type:'scatter',street:id,o:[x,.45,z],speed,kind:key})
  }
  injury(p,n,owner,cause){
    this.damage(p,n,owner,-1,false,false,undefined,cause)
  }
  impact(c,{other,nx,nz,speed,transfer,dx,dz,spin,street,breakaway,delta,vx,vz,otherX,otherZ,arm,otherArm}){
    if(breakaway){
      this.tossProp(street,dx,dz,speed);
      this.changed.add(c.id);
      return
    }
    if(other&&transfer){
      deflect(other,dx??nx*transfer,dz??nz*transfer,spin);
      this.changed.add(other.id)
    }
    if(speed<=MIN_IMPACT_SPEED)return;
    const key=other?Math.min(c.id,other.id)+':'+Math.max(c.id,other.id):'wall:'+c.id;
    if(!this.freshContact(key))return;
    // Capture both drivers before a wreck, a fatal injury or a dismount.
    // The solver supplies the impulse on each body. Scripted contacts
    // without a lever arm default to a centred, inelastic collision.
    const first=c.driver,second=other?.driver;
    const strike=(vehicle,against,sign,owner,change,x,z)=>{
      if(vehicle.down)return;
      const ax=sign*nx,az=sign*nz;
      const dv=change??speed*invMass[vehicle.t]/(invMass[vehicle.t]+(against?invMass[against.t]:0));
      const point=impactPoint(vehicle,ax,az,sign===1?arm:-otherArm),{zone}=carSurface(vehicle,point);
      const load=crashLoad(vehicle,zone,speed,dv);
      const driver=this.people.get(vehicle.driver);
      const effect=driver?occupantLoad(vehicle,ax,az,dv,
        x??Math.sin(vehicle.a)*vehicle.s+Math.cos(vehicle.a)*vehicle.drift,
        z??-Math.cos(vehicle.a)*vehicle.s+Math.sin(vehicle.a)*vehicle.drift):null;
      // A stack of contacts is one crash. Keep independent high-water
      // marks for chassis damage and occupant injury.
      let prior=this.impacts.get(vehicle);
      if(!prior||this.tick>=prior.until){
        prior={peak:0,injury:0,until:this.tick+PILEUP_TICKS};
        this.impacts.set(vehicle,prior)
      }
      const n=load.peak-prior.peak;
      if(n>0){
        prior.peak=load.peak;
        applyCrush(vehicle,zone,load,n/load.peak,point);
        this.dent(vehicle,n,owner,-1,point,{speed,delta:dv,other:against?.id??-1})
      }
      if(!driver){
        if(vehicle.skid)tipBike(vehicle,dv);
        return
      }
      if(driver.down||vehicle.down||driver.car!==vehicle.id)return;
      if(effect.vy){
        eject(driver,vehicle,effect,owner);
        this.changed.add(vehicle.id);
        this.events.push({type:'eject',id:driver.id,car:vehicle.id,bike:isBike(vehicle.t),
          o:[vehicle.x,driver.y+.7,vehicle.z]})
      }else if(effect.injury>prior.injury){
        this.injury(driver,effect.injury-prior.injury,owner,'cabin');
        prior.injury=effect.injury
      }
    };
    strike(c,other,1,second||first,delta,vx,vz);
    if(other)strike(other,c,-1,first||second,transfer,otherX,otherZ)
  }
  // Resolve after damage so a knocked-down prop still shields this tick.
  shock(o,r){
    const strength=(x,z,margin)=>{
      const d=[x-o[0],.62-o[1],z-o[2]],len=Math.hypot(...d),end=len-margin;
      if(len>=r||end>0&&sceneRay(this.w,o,d.map(a=>a/len),end)<end)return 0;
      return 1-len/r
    };
    for(const c of this.cars){
      if(c.down||Math.abs(c.x-o[0])>=r||Math.abs(c.z-o[2])>=r)continue;
      const kick=strength(c.x,c.z,.1)*(isBike(c.t)?7:3.3);
      if(kick<.4)continue;
      const dx=c.x-o[0],dz=c.z-o[2],s=kick/Math.max(.1,Math.hypot(dx,dz));
      deflect(c,dx*s,dz*s,(dx*Math.cos(c.a)+dz*Math.sin(c.a))*s*.13);
      this.changed.add(c.id)
    }
    for(const {street} of this.w.near(o[0],o[2],r)){
      if(street===undefined)continue;
      const {x,z,threshold}=this.w.furniture[street],kick=strength(x,z,.4)*14;
      if(kick>threshold)this.tossProp(street,x-o[0],z-o[2],kick)
    }
  }
  blast(o,r,n,owner,gun,projectile=0,vehicle=-1,electricTarget=null,directCar=null,directPlayer=null){
    this.events.push({type:'boom',o,r,owner,gun,projectile,vehicle});
    const dose=(p,y)=>{
      let d=[p.x-o[0],y-o[1],p.z-o[2]],t=Math.hypot(...d);
      if(t>=r)return 0;
      if(t>.1&&sceneRay(this.w,o,d.map(k=>k/t),t)<t-.15)return 0;
      return Math.ceil(n*(1-Math.max(0,t-.95)/r));
    };
    for(let p of this.people.values())if(!p.down&&(p.car<0||isBike(this.cars[p.car].t))){
      const direct=gun===5&&vehicle<0&&projectile>0&&p===directPlayer;
      const points=direct?n:dose(p,p.car<0?p.y+.9:1.4);
      if(points)this.damage(p,points,owner,gun,false,p===electricTarget,direct||undefined)
    }
    if(directCar)this.launcherHit(directCar,owner,gun,o);
    for(let c of this.cars)if(c!==directCar&&!c.down&&Math.abs(c.x-o[0])<r){
      let points=dose(c,.93);if(points)this.vehicleHit(c,points,owner,gun,o)
    }
    this.shock(o,r)
  }
  rememberPoses(){
    // Keep immutable geometry only. Never mutate/replay a past player's
    // inventory, invulnerability, health, scores, vehicles or cover.
    const poses=new Map();
    for(const p of this.people.values())if(!p.down){
      const {x,y,z,a,vx,vy,vz,duck,car,deaths,gait,air,landing,stance,slide,floor,gun,climb,load,loadSpan,shell,shellSpan,preparing}=p;
      poses.set(p.id,{x,y,z,a,p:p.p,vx,vy,vz,duck,car,deaths,gait,air,landing,stance,slide,floor,gun,
        climb,load,loadSpan,shell,shellSpan,preparing,rideYaw:p.rideYaw,lean:p.lean,
        tumble:p.tumble,ridePitch:p.ridePitch,rideHeight:p.rideHeight,rideOffset:p.rideOffset})
    }
    this.poseHistory[this.tick%this.poseHistory.length]={tick:this.tick,poses}
  }
  recentPoses(viewTick){
    if(!Number.isSafeInteger(viewTick)||viewTick>=this.tick||viewTick<0||this.tick-viewTick>REWIND)return;
    const entry=this.poseHistory[viewTick%this.poseHistory.length];
    if(entry?.tick===viewTick)return entry.poses
  }
  ray(o,d,range,id,poses){
    return traceShot(this.w,this.people.values(),this.cars,o,d,range,id,poses)
  }
  fire(p,viewTick){
    const g=gear[p.gun],o=[p.x,eye(p),p.z],ends=[],surfaces=[];
    const event={type:'fire',id:p.id,o,ends,surfaces,gun:p.gun,serial:p.fired,electric:p.tersla>0,
      seq:p.seq,delivery:delivery(p.gun),projectile:0};
    this.events.push(event);
    const spread=cone(p),count=g[7],yaw=p.a+p.sway,pitch=p.p+p.climb;
    const poses=g[11]?undefined:this.recentPoses(viewTick);
    const offset=count===1&&spread?this.rand()*Math.PI*2:0;
    // Draw a uniform disk for single rays. Scatter uses a centre pellet and
    // staggered rings, making the per-shot damage more consistent at range.
    const contacts=new Map();
    for(let i=0;i<count;i++){
      const angle=count===1?offset:offset+(i-1)*2*Math.PI/(count-1);
      const radius=spread*(count===1?(spread?Math.sqrt(this.rand()):0):i===0?0:i%2?.94:.56);
      const d=look(yaw+Math.cos(angle)*radius,pitch+Math.sin(angle)*radius);
      if(g[11]){
        event.projectile=++this.shotId;
        event.velocity=d.map(n=>n*g[11]);
        this.shots.push({id:event.projectile,owner:p.id,gun:p.gun,o,v:[...event.velocity],electric:event.electric,
          life:p.gun===6?undefined:Math.round(g[8]/g[11]/DT)});
        return
      }
      const hit=this.ray(o,d,g[8],p.id,poses);
      ends.push(at(o,d,hit.t));surfaces.push(hit.surface);
      const recipient=hit.target||hit.car;
      if(!recipient)continue;
      const crit=hit.crit&&count===1;
      const n=hit.car?g[5]:points(p.gun,hit.t,crit);
      let entry=contacts.get(recipient);
      if(!entry){entry={n:0,crit,marks:hit.car?[]:null};contacts.set(recipient,entry)}
      entry.n+=n;
      if(hit.car)entry.marks.push(ends.at(-1))
    }
    // Resolve after all traces, so a broken vehicle never lets half a
    // simultaneous scatter pattern through. One marker per recipient.
    for(const [recipient,contact] of contacts){
      if(contact.marks)this.vehicleHit(recipient,contact.n,p.id,p.gun,contact.marks);
      else this.damage(recipient,contact.n,p.id,p.gun,contact.crit,event.electric)
    }
  }
  cometBlast(shot,hit){
    const {o,v,owner,id,gun,electric}=shot,g=gear[gun],r=g[10];
    this.events.push({type:'boom',o,r,owner,gun,projectile:id,vehicle:-1,surface:hit.surface});
    // Keep the displayed contact and distance calculation exact. Start
    // visibility tests a hair clear of the surface that stopped the shot.
    const start=at(o,v,-.015/Math.hypot(...v));
    const nearby=this.cars.filter(c=>!c.down&&Math.abs(c.x-o[0])<r+3&&Math.abs(c.z-o[2])<r+3);
    const visible=(point,radius,ignore)=>{
      const delta=point.map((n,i)=>n-start[i]),len=Math.hypot(...delta);
      const limit=len-radius-.001;
      if(limit<=0)return true;
      const d=delta.map(n=>n/len);
      if(sceneRay(this.w,start,d,limit)<limit)return false;
      return !nearby.some(c=>c!==ignore&&carRay(c,start,d,limit)<limit)
    };
    for(const p of this.people.values()){
      if(p.down||(p.car>=0&&!isBike(this.cars[p.car].t)))continue;
      const direct=p===hit.target;
      let n=g[5];
      if(!direct){
        const gap=playerProximity(p,o,p.car>=0?this.cars[p.car].t:false);
        n=cometSplash(gap.distance);
        if(!n||!visible(gap.point,gap.radius))continue
      }
      this.damage(p,n,owner,gun,false,electric&&direct,direct)
    }
    // Resolve all visibility against the original vehicles. Keep vehicle
    // wrecks on their own damage path, with a single explosion per wreck.
    const dents=[];
    for(const c of nearby){
      if(c===hit.car)continue;
      const m=fleet[c.t],s=Math.sin(c.a),q=Math.cos(c.a),x=o[0]-c.x,z=o[2]-c.z;
      const side=clamp(x*q+z*s,-m[5]/2,m[5]/2),back=clamp(z*q-x*s,-m[6]/2,m[6]/2);
      const point=[c.x+q*side-s*back,clamp(o[1],0,collisionHeight(c.t)),c.z+s*side+q*back];
      const n=cometSplash(Math.hypot(...point.map((v,i)=>v-o[i])));
      if(n&&visible(point,0,c))dents.push([c,Math.round(n*.65)])
    }
    if(hit.car)this.launcherHit(hit.car,owner,gun,o);
    for(const [c,n] of dents)this.vehicleHit(c,n,owner,gun,o)
    this.shock(start,r)
  }
  projectiles(){
    this.shots=this.shots.filter(s=>{
      if(s.gun===6){
        const hit=advanceComet(this.w,this.people.values(),this.cars,s);
        if(hit)this.cometBlast(s,hit);
        return !hit
      }
      let speed=Math.hypot(...s.v),step=speed*DT,d=s.v.map(v=>v/speed);
      const {t,target,car}=this.ray(s.o,d,step,s.owner);
      if(t<step||--s.life<=0){
        const g=gear[s.gun];
        this.blast(at(s.o,d,Math.max(0,t-.06)),g[10],g[5],s.owner,s.gun,s.id,-1,s.electric?target:null,car,target);
        return false
      }
      s.o=at(s.o,d,t);return true
    })
  }
  bot(p){
    return this.brains.get(p.id).command(this,p)
  }
  traffic(){
    // Traffic has alternating priority at intersections and brakes for players.
    const lights=(this.tick%1080)/60;
    const persons=[...this.people.values()].filter(p=>!p.down&&p.car<0);
    const grid=this.trafficGrid;
    grid.reset(this.cars);
    // Keep a crossing reserved until the last car actually clears the path.
    // Vehicles already past the stop line must be allowed to finish even
    // when the signal changes during acceleration.
    const crossings=new Map();
    for(const q of this.cars){
      if(!q.auto||q.down||q.driver)continue;
      const ix=Math.round(q.x/125),iz=Math.round(q.z/125);
      const dx=q.x-125*ix,dz=q.z-125*iz;
      if(Math.abs(dx)>=13.5||Math.abs(dz)>=13.5)continue;
      const heading=this.w.cars[q.id]?.[2]??q.a;
      const horizontal=Math.abs(Math.sin(heading))>.5;
      const progress=horizontal?dx*Math.sign(heading):heading===0?-dz:dz;
      if(progress>=7)continue;
      const key=ix+32*iz;
      crossings.set(key,(crossings.get(key)||0)|(horizontal?1:2))
    }
    for(let c of this.cars){
      if(c.driver||c.down)continue;
      if(c.skid||(!c.auto&&(c.s||c.drift||c.spin))){
        const cell=grid.key(c);
        const hit=coastCar(c,this.w,this.cars);
        grid.moved(c,cell);
        if(hit)this.impact(c,hit);
        this.changed.add(c.id);
        continue
      }
      if(!c.auto)continue;
      const route=this.w.cars[c.id],heading=route?.[2]??c.a;
      const east=Math.abs(Math.sin(heading))>.5,dir=east?Math.sign(heading):heading===0?-1:1;
      const along=east?'x':'z',across=east?'z':'x',edge=east?750:1000;
      const lane=route?.[east?1:0]??c[across];
      const error=clamp((lane-c[across])*(east?dir:-dir)*.15,-.48,.48);
      const turn=wrap(heading+error-c.a);
      if(Math.abs(turn)>.00001)c.a=wrap(c.a+clamp(turn,-.028,.028));
      c.drift*=.84;c.spin=0;
      const stopAt=(Math.round(c[along]/125)*125-c[along])*dir;
      const setup=chassis[c.t],power=motorPower(c),old=c.s;
      const green=east?lights<8:lights>=9&&lights<17;
      // Cruise toward the next stop line or moving queue. Allow a shorter
      // stopping distance when someone steps into a lane at the last moment.
      const comfortable=setup.stop*.39,reach=9+old*.58+old*old/(2*comfortable);
      let target=c.auto*power,emergency=Math.abs(turn)>=.8;
      if(stopAt>=13.5){
        const key=Math.round(c.x/125)+32*Math.round(c.z/125);
        if(!green||(crossings.get(key)&(east?2:1)))
          target=Math.min(target,Math.sqrt(2*comfortable*Math.max(0,stopAt-15.25)))
      }
      const local=grid.around(c,east,reach);
      for(const group of [local,persons])for(const q of group){
        if(q===c||q.down||Math.abs(c[across]-q[across])>=2.15)continue;
        const ahead=(q[along]-c[along])*dir;
        if(ahead<=0||ahead>=reach)continue;
        const leader=group===local?Math.max(0,q.s*Math.cos(q.a-heading)):0;
        const space=group===local?(fleet[c.t][6]+fleet[q.t][6])*.5+1.27:fleet[c.t][6]*.5+1.68;
        const room=ahead-space;
        if(room<.08)emergency=true;
        target=Math.min(target,Math.sqrt(leader**2+2*comfortable*Math.max(0,room-.39*old)))
      }
      if(!clear(this.w,c.x+(east?dir*3:0),c.z+(east?0:dir*3),.92))emergency=true;
      const change=emergency?-14:clamp((target-old)*3.7,-setup.stop,setup.launch*.58*power);
      c.s=Math.max(0,old+change*DT);
      if(c.s<.08&&(emergency||target<.06))c.s=0;
      c.braking+=(Number(emergency||change<-.52||target<.1)-c.braking)*.28;
      c.lean+=(clamp(turn*old*.12,-.57,.57)-c.lean)*.16;
      const cell=grid.key(c);
      if(c.s>0){
        const hit=advanceCar(c,this.w,local);
        if(hit)this.impact(c,hit)
      }
      if(!c.down&&dir*c[along]>edge-5)c[along]=-dir*(edge-6);
      grid.moved(c,cell);
      if(c.down)continue;
      if(this.tick%3===0)this.changed.add(c.id)
    }
  }
  step(commands){
    this.tick++;
    for(const [id,item] of this.w.knocked){
      if(this.tick-item.tick<60*28||this.tick%60)continue;
      const {x,z}=this.w.furniture[id];
      if(this.cars.some(c=>Math.hypot(c.x-x,c.z-z)<3.5)||[...this.people.values()].some(p=>Math.hypot(p.x-x,p.z-z)<3))continue;
      this.w.knocked.delete(id);this.propsDirty=true
    }
    // Start new slows after this movement tick, independent of the order in
    // which opponents joined. Each victim gets exactly 180 or 300 full ticks.
    this.pendingSlows=[];
    this.w.covers=this.w.covers.filter(b=>b.until>this.tick);
    for(let id in this.missing)if(this.tick>=this.missing[id])delete this.missing[id];
    for(const [key,end] of this.contacts)if(end<=this.tick)this.contacts.delete(key);
    const expired=[];
    for(const c of this.cars){
      if(c.crash){c.crash=0;this.changed.add(c.id)}
      if(c.down){
        if(!--c.down){
          Object.assign(c,makeCar(this.w.cars[c.id]||[c.x,c.z,c.a,c.t,c.auto],c.id));
          this.restored.add(c.id)
        }
        this.changed.add(c.id)
      }else if(c.burn){
        if(!--c.burn)expired.push(c);
        this.changed.add(c.id)
      }
    }
    for(const c of expired){
      const source=this.burning.get(c.id);
      this.wreck(c,source?.owner||0,source?.gun??-1)
    }
    this.traffic();
    for(let p of this.people.values()){
      let bot=this.bots.has(p.id),input=bot?this.bot(p):commands.get(p.id)||{k:0,a:p.a,p:p.p};
      if(input.seq)p.seq=input.seq;
      if(p.down){
        if(p.tumble)tumbleStep(p,this.w,this.cars,carSize,DT);
        if(!--p.down){
          let {id,name,kills,deaths,seq,tool}=p;
          Object.assign(p,this.spawn(id,name,false),{kills,deaths,seq,tool});
            // Holding a cancelled throw through respawn is not a new press.
            p.last=input.k&K.GRENADE;
          if(bot)this.brains.get(p.id).spawn(this,p);
          this.events.push({type:'spawn',id});
        }
        continue
      }
      if(p.shield)p.shield--;
      if(p.regen)p.regen--;else if(p.hp<HP)p.hp=Math.min(HP,p.hp+1);
      const {k}=input,pressed=k&~p.last;
      if(pressed&K.USE)this.use(p);
      if(!p.tumble&&(pressed&K.SPECIAL)&&p.tool===2&&p.floor&&p.car<0&&!p.cool){
        const x=p.x+Math.sin(p.a)*3,z=p.z-Math.cos(p.a)*3,side=Math.abs(Math.cos(p.a))>.707;
        let u=side?2:.17,v=side?.17:2;
        if(inArena(x,z,u,v)&&clear(this.w,x,z,2,p.y,2.1)&&!this.cars.some(c=>!c.down&&dist(c,{x,z})<4.5)&&
           ![...this.people.values()].some(q=>dist(q,{x,z})<2.4)){
          this.w.covers.push({l:x-u,r:x+u,t:z-v,f:z+v,b:p.y,h:p.y+1.95,until:this.tick+480});
          p.cool=720;
        }
      }
      const previousGait=p.gait||0,previousAir=p.air||0;
      const impact=motion(p,input,this.w,this.cars,q=>{
        this.events.push({type:'spring',id:q.id,tool:3,seq:q.seq,o:[q.x,q.y,q.z],velocity:[q.vx,q.vy,q.vz]})
      },q=>{
        this.events.push({type:'tersla',id:q.id,tool:4,seq:q.seq,o:[q.x,q.y,q.z]})
      },(q,n,owner,kind)=>this.injury(q,n,owner,kind));
      if(!bot){
        const step=footfall(p,previousGait,previousAir,this.tick,this.w.venues);
        if(step)this.footfalls.set(p.id,step)
      }
      combatStep(p,k,pressed,shooter=>this.fire(shooter,input.viewTick),
        (q,underhand)=>throwFrag(this,q,underhand),bot?undefined:this.seatShell);
      this.collectRefill(p);
      if(p.car>=0){
        let c=this.cars[p.car];this.changed.add(p.car);
        if(impact)this.impact(c,impact);
        if(c.down||p.car<0)continue;
        if(Math.abs(c.s)>11)for(let q of this.people.values())
          if(q.car<0&&!q.down&&!(q.tumble&&q.tumble.age<15)&&q.y<1.2&&dist(q,c)<(isBike(c.t)?1.3:2.45)&&this.freshContact(c.id+':p'+q.id))
            this.damage(q,100,p.id,-1);
        continue
      }
    }
    advanceFrags(this);
    this.projectiles();
    for(const {p,strong,event} of this.pendingSlows)electricHit(p,strong,event);
    this.pendingSlows=null;
    this.rememberPoses()
  }
  snapshot(full=false,viewer=null){
    // A destroyed traffic vehicle may respawn a long way from its wreck.
    // Send that one reset even if its original lane is outside the radius.
    const cars=full?this.cars:[...this.changed].map(i=>this.cars[i]).filter(c=>
      !viewer||!c.auto||c.down||this.restored.has(c.id)||dist(c,viewer)<250);
    // Initial join skips old effects. Periodic full car snapshots still need
    // to deliver all live hits, shots and spawn events for this network frame.
    // Contacts and shell sounds are local to the runner. Each is less
    // frequent than the three-tick network frame. Keep both when they overlap.
    const step=viewer&&this.footfalls.get(viewer.id);
    const shell=viewer&&this.shells.get(viewer.id);
    const events=full&&!viewer?[]:step||shell?this.events.slice():this.events;
    if(step)events.push(step);
    if(shell)events.push(shell);
    return {type:'state',tick:this.tick,covers:this.w.covers,people:[...this.people.values()],cars,
      knocked:full||this.propsDirty?[...this.w.knocked]:undefined,
      missing:this.missing,shots:this.shots,frags:this.frags,events}
  }
  flush(){this.events=[];this.footfalls.clear();this.shells.clear();this.changed.clear();this.restored.clear();this.propsDirty=false}
}
