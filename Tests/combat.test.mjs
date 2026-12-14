import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {host} from '../Match/server.mjs';
import {
  K, HP, DT, gear, player, makeCar, motion, combatStep, cone, delivery, fireMode,
  playerRay, height, handling
} from '../Match/public/sim.mjs';

const press=(k=0,tilt=0,viewTick)=>({k,p:tilt,a:0,viewTick});
const run=(n,fn)=>{for(let i=0;i<n;i++)fn(i)};
const events=(m,type)=>m.events.filter(e=>e.type===type);

test('an interrupted preview resumes only on a renewed hold, never on release or manual cancellation',()=>{
  const m=new Match(718),p=m.add('Hold');
  const send=(k,stale=false)=>m.step(new Map([[p.id,{k,stale,a:0,p:0}]]));
  send(K.GRENADE);assert(p.preparing);
  send(K.CANCEL,true);send(K.CANCEL,true);assert(!p.preparing);
  send(K.GRENADE);assert(p.preparing);
  send(K.CANCEL,true);send(0);
  assert.equal(p.grenades,3);assert(!p.preparing);
  send(K.GRENADE);send(K.GRENADE|K.SWAP);assert(!p.preparing);
  send(K.CANCEL,true);send(K.GRENADE);send(0);
  assert.equal(p.grenades,3);assert(!p.preparing);
});

test('connection stall stops crouching, then restores held keys without a second tap',async()=>{
  const server=await host({port:0,bots:0}),socket=new WebSocket('ws://127.0.0.1:'+server.port+'/play');
  const held=K.DUCK|K.SWAP;
  let timeout;
  try{
    await new Promise((resolve,reject)=>{
      timeout=setTimeout(()=>reject(new Error('stalled input check timed out')),5000);
      socket.onopen=()=>socket.send(JSON.stringify({type:'join',room:server.room,version:1,name:'Hold'}));
      socket.onerror=()=>reject(new Error('WebSocket failed'));
      const send=(seq,bits)=>socket.send(JSON.stringify([seq,bits,0,0]));
      let initial,seenDuck=false;
      socket.onmessage=({data})=>{
        try{
          const s=JSON.parse(data);if(s.type!=='state')return;
          const [p]=s.people;
          if(p.seq===0){initial=p.gun;send(1,held)}
          if(p.seq===1){
            assert.notEqual(p.gun,initial);
            if(p.duck)seenDuck=true;
            else if(seenDuck)send(2,held);
          }
          if(p.seq===2){assert(p.duck);assert.notEqual(p.gun,initial);send(3,0)}
          if(p.seq===3){assert(!p.duck);send(4,held)}
          if(p.seq===4){assert(p.duck);assert.equal(p.gun,initial);resolve()}
        }catch(e){reject(e)}
      }
    })
  }finally{clearTimeout(timeout);socket.close();server.close()}
});
function range(gun=1,distance=12){
  const m=new Match(8405);
  // Keep a clear lane and no NPC or traffic timing in the handling tests.
  m.cars=[];m.w.cars=[];
  const p=m.add('One'),q=m.add('Two');
  Object.assign(p,{x:0,z:distance,a:0,p:0,ads:1,shield:0,gun,ammo:gear[gun][2]});
  Object.assign(q,{x:0,z:0,shield:0});
  const step=(cmd=press())=>m.step(new Map([[p.id,{seq:m.tick+1,...cmd}]]));
  return {m,p,q,step}
}
function fighter(gun=1){
  const p=player(1,'Predicted',0,10,0);
  Object.assign(p,{gun,ammo:gear[gun][2]});
  const tick=(k=0)=>{
    const pressed=k&~p.last;p.last=k;
    return combatStep(p,k,pressed)
  };
  return {p,tick}
}

test('starter hitscan resolves in its input tick and reports the exact impact',()=>{
  const {m,p,q,step}=range();
  assert.equal(p.gun,1);assert.equal(delivery(p.gun),'HITSCAN');
  assert.equal(fireMode(p.gun),'AUTO');
  step(press(K.AIM|K.FIRE,-.046));
  assert.equal(m.tick,1);assert.equal(q.hp,HP-21);assert.equal(m.shots.length,0);
  const [fire,hit]=m.events;
  assert.equal(fire.type,'fire');assert.equal(fire.delivery,'HITSCAN');
  assert.equal(fire.serial,1);assert.equal(fire.seq,1);assert.equal(fire.projectile,0);
  assert.deepEqual(fire.surfaces,['player']);assert.equal(fire.ends.length,1);
  assert.equal(fire.ends[0][0],0);
  const z=fire.ends[0][2];
  assert(z>.12&&z<.5,'impact must be on the front of the posed body');
  assert.equal(playerRay(q,fire.o,[0,Math.sin(-.046),-Math.cos(-.046)],11),null);
  assert.equal(hit.type,'hit');assert.equal(hit.n,21);assert.equal(hit.gun,p.gun);
  assert(p.climb>0&&p.ammo===35);
  assert.deepEqual(m.snapshot(true).events,[]);
  assert.deepEqual(m.snapshot(true,p).events,[fire,hit]);
});

test('Sunburst and Comet have distinct travelling paths, then a linked explosion',()=>{
  for(const gun of [5,6]){
    const {m,p,q,step}=range(gun);
    const tilt=gun===5?-.046:0;
    step(press(K.AIM|K.FIRE,tilt));
    const [fire]=events(m,'fire'),[shot]=m.shots;
    assert.equal(fire.delivery,'PROJECTILE');assert.equal(shot.id,fire.projectile);
    assert.equal(shot.gun,gun);assert.deepEqual(fire.ends,[]);assert.deepEqual(fire.surfaces,[]);
    assert.equal(q.hp,HP);assert.equal(p.ammo,gear[gun][2]-1);
    assert(Math.abs(shot.o[2]-fire.o[2]-fire.velocity[2]*DT)<1e-6);
    run(5,()=>step());
    assert.equal(q.hp,HP);
    if(gun===6)assert(shot.v[1]<fire.velocity[1]);
    else assert.equal(shot.v[1],fire.velocity[1]);
    for(let i=0;i<90&&m.shots.length;i++)step();
    const [boom]=events(m,'boom');
    assert.equal(boom.projectile,shot.id);assert.equal(boom.owner,p.id);
    assert(m.tick>15&&q.hp<HP);assert.equal(m.shots.length,0);
    if(gun===6){assert.equal(q.hp,HP-105);assert.equal(boom.surface,'player')}
  }
});

test('hit feedback distinguishes protection, misses, solid cover and actual HP removed',()=>{
  for(const surface of ['shield','miss','world','player']){
    const {m,p,q,step}=range();
    if(surface==='shield')q.shield=120;
    if(surface==='miss')q.x=3;
    if(surface==='world')m.w.covers.push({l:-2,r:2,b:0,h:2,t:6,f:6.4,until:100});
    if(surface==='player')q.hp=9;
    step(press(K.FIRE|K.AIM));
    const [shot]=events(m,'fire');
    assert.deepEqual(shot.surfaces,[surface]);
    assert.equal(events(m,'blocked').length,surface==='shield'?1:0);
    if(surface==='player'){
      const [hit]=events(m,'hit');
      assert.equal(hit.n,9);assert(hit.crit);assert.equal(q.hp,0);assert.equal(p.kills,1);
    }else{
      assert.equal(events(m,'hit').length,0);assert.equal(q.hp,HP)
    }
  }
});

test('one scatter attack yields one hit per recipient and cannot leak through a breaking vehicle',()=>{
  const a=range(3,2);
  a.step(press(K.FIRE|K.AIM,-.33));
  const [shot]=events(a.m,'fire'),hits=events(a.m,'hit');
  assert.equal(shot.ends.length,9);assert.equal(hits.length,1);
  assert.equal(hits[0].n,117);assert(!hits[0].crit);
  const {m,p,q,step}=range(3,15);
  const c=makeCar([0,10,0,5],0);c.hp=6;m.cars=[c];
  step(press(K.FIRE|K.AIM,-.052));
  const [armor]=events(m,'armor');
  assert.equal(armor.id,0);assert.equal(armor.owner,p.id);assert.equal(armor.n,6);
  assert(events(m,'fire')[0].surfaces.every(e=>e==='vehicle'));
  assert(c.down>0);assert.equal(q.hp,HP)
});

test('standing and crouched hit tests reject empty corners and always stop at the closer volume',()=>{
  const {m,p,q}=range();
  for(const duck of [false,true]){
    q.duck=duck;
    const h=height(q);
    assert.equal(playerRay(q,[.32,h-.08,12],[0,0,-1],20),null);
    assert(playerRay(q,[0,h-.17,12],[0,0,-1],20).crit);
    assert(!playerRay(q,[0,h*.48,12],[0,0,-1],20).crit);
    assert.equal(playerRay(q,[0,h*.45,12],[0,0,-1],5),null)
  }
  q.duck=false;const another=m.add('Three');
  assert.deepEqual(playerRay(q,[0,.8,0],[0,1,0],5),{t:0,crit:false});
  Object.assign(another,{x:0,y:0,z:5,shield:0});
  const result=m.ray([0,1,12],[0,0,-1],100,p.id);
  assert.equal(result.target,another);
  assert(result.t>6.5&&result.t<6.9);
  assert.equal(result.t,playerRay(another,[0,1,12],[0,0,-1],100).t)
});

test('long and fractional cadences stay within one tick across the full magazine',()=>{
  for(let i=0;i<gear.length;i++){
    const {p,tick}=fighter(i),times=[];
    for(let t=0;t<1500&&p.ammo;t++){
      // The Comet requires a distinct tap. All other profiles repeat on hold.
      const k=i===6&&p.cd>1?0:K.FIRE;
      if(tick(k))times.push(t)
    }
    assert.equal(times.length,gear[i][2]);
    times.forEach((time,index)=>{
      const ideal=i===10?Math.floor(index/3)*(3600/220+2*10/3)+(index%3)*10/3:index*gear[i][3];
      assert(Math.abs(time-ideal)<1,gear[i][0]+' drifted at '+index);
    });
    assert.equal(p.fired,times.length)
  }
});

test('tap buffer, committed burst, reload interruption, empty refill and slot cooldowns',()=>{
  const tap=fighter();
  assert(tap.tick(K.FIRE));tap.tick();assert(!tap.tick(K.FIRE));
  run(4,()=>tap.tick());assert.equal(tap.p.fired,2);
  const echo=fighter(10);
  echo.tick(K.FIRE);echo.tick(K.LOAD);run(8,()=>echo.tick());
  assert.equal(echo.p.fired,3);assert(echo.p.load>0);assert.equal(echo.p.ammo,24);
  const partial=fighter();partial.p.ammo=5;
  partial.tick(K.LOAD);run(15,()=>partial.tick());
  assert(partial.tick(K.FIRE));assert.equal(partial.p.ammo,4);assert(!partial.p.load);
  const empty=fighter();empty.p.ammo=0;
  assert(!empty.tick(K.FIRE));assert(empty.p.load);
  run(gear[1][4]-1,()=>assert(!empty.tick(K.FIRE)));
  assert(empty.tick(K.FIRE));assert.equal(empty.p.ammo,35);
  const slow=fighter(8);slow.tick(K.FIRE);slow.tick(K.SWAP);slow.tick();slow.tick(K.SWAP);
  assert.equal(slow.p.gun,8);assert.equal(slow.p.ammo,5);assert.equal(slow.p.cd,gear[8][3]-3);
  run(Math.ceil(slow.p.cd)-1,()=>assert(!slow.tick(K.FIRE)));assert(slow.tick(K.FIRE))
});

test('the predicted shot schedule and aim match authority during movement, reload and swapping',()=>{
  const {m,p,q,step}=range();q.x=8;
  const predicted={...p};
  run(270,frame=>{
    const k=frame<30?K.AIM:frame<72?K.FIRE|K.AIM|K.A:
      frame===73?K.LOAD:frame===81?K.SWAP:frame<105?K.FIRE:frame===112?K.SWAP:
      frame<154?K.AIM|K.FIRE:0;
    const cmd=press(k),pressed=k&~predicted.last;
    motion(predicted,cmd,m.w,m.cars);
    const predictedShot=combatStep(predicted,k,pressed);
    m.flush();step(cmd);
    assert.equal(events(m,'fire').length,Number(predictedShot));
    for(const key of ['fired','climb','sway','ads','gun','second','ammo','spare','cd','spareCd','load','loadSpan','shell','shellSpan','burst','trigger'])
      assert.equal(p[key],predicted[key],key+' diverged at tick '+frame);
    if(frame===29)assert.equal(cone(p),0);
    if(frame===66)assert(cone(p)>0&&p.climb>0);
  });
  assert.equal(p.climb,0);assert.equal(p.sway,0)
});

test('each profile has repeatable kick, a bounded rise and recovery after release',()=>{
  for(let gun=0;gun<gear.length;gun++){
    const a=fighter(gun),b=fighter(gun);
    for(const f of [a,b])run(handling[gun][0],()=>f.tick(K.AIM));
    assert.equal(a.p.ads,1);
    run(40,frame=>{
      a.tick(K.AIM|K.FIRE);b.tick(K.AIM|K.FIRE);
      assert.equal(a.p.climb,b.p.climb);assert.equal(a.p.sway,b.p.sway);
      if(frame===0)assert(a.p.climb>0);
      assert(a.p.climb<=handling[gun][4])
    });
    run(80,()=>a.tick(K.AIM));
    assert.equal(a.p.climb,0);assert.equal(a.p.sway,0);assert.equal(a.p.chain,0)
  }
});

test('regular profiles retain their full empty timer and reload sooner with ammo left',()=>{
  for(let gun=0;gun<gear.length;gun++)if(gun!==6){
    const partial=fighter(gun),empty=fighter(gun);
    partial.p.ammo--;empty.p.ammo=0;
    partial.tick(K.LOAD);empty.tick();
    assert(partial.p.loadSpan>0&&partial.p.loadSpan<gear[gun][4]);
    assert.equal(empty.p.loadSpan,gear[gun][4]);
    for(const f of [partial,empty]){
      const before=f.p.ammo;run(f.p.loadSpan-1,()=>f.tick());
      assert.equal(f.p.ammo,before);assert.equal(f.p.load,1);
      f.tick();assert.equal(f.p.ammo,gear[gun][2]);assert.equal(f.p.loadSpan,0)
    }
  }
});

test('Breaker scatter uses a repeatable centred layout even between different matches',()=>{
  const patterns=[.15,.85].map(seed=>{
    const {m,q,step}=range(3);
    q.x=8;m.rand=()=>seed;
    step(press(K.FIRE|K.AIM));
    return events(m,'fire')[0].ends
  });
  assert.deepEqual(patterns[0],patterns[1]);assert.equal(patterns[0].length,9);
  assert.equal(patterns[0][0][0],0);assert.equal(patterns[0][0][2],12-gear[3][8])
});

test('preparing a throw preserves inserted shells and a KO requires a fresh press after respawn',()=>{
  const {m,p,q,step}=range(6);
  p.ammo=1;step(press(K.LOAD));run(63,()=>step());
  assert.equal(p.ammo,2);assert(p.shell>0);
  step(press(K.GRENADE|K.FIRE));assert(p.preparing&&!p.shell&&!p.load);
  assert.equal(p.ammo,2);assert.equal(p.fired,0);
  m.damage(p,HP,q.id,1);run(186,()=>step(press(K.GRENADE)));
  step();assert(!p.down&&!p.preparing);assert.equal(p.grenades,3);assert.equal(m.frags.length,0);
  step(press(K.GRENADE));step();
  assert.equal(p.grenades,2);assert.equal(m.frags.length,1)
});

test('bounded player rewind is hitscan-only and never bypasses live cover, shields or respawns',()=>{
  for(const scenario of ['recent','old','future','none','cover','shield','respawn','projectile']){
    const {m,q,step}=range(scenario==='projectile'?5:1);
    step(press(K.AIM));const view=m.tick;
    q.x=7;
    run(scenario==='old'?15:1,()=>step(press(K.AIM)));
    if(scenario==='respawn')q.deaths++;
    if(scenario==='shield')q.shield=60;
    if(scenario==='cover')m.w.covers.push({l:-2,r:2,b:0,h:2,t:6,f:6.4,until:100});
    step(press(K.FIRE|K.AIM,-.046,scenario==='none'?undefined:scenario==='future'?900:view));
    if(scenario==='projectile'){
      run(26,()=>step());
      assert(m.shots.length);assert(!events(m,'boom').length)
    }
    assert.equal(q.hp<HP,scenario==='recent',scenario);
    assert.equal(q.x,7,'rewind never mutates live coordinates')
  }
});

test('legacy and view-tick socket commands work, invalid fifth fields cannot overwrite input',async()=>{
  const server=await host({port:0,bots:0}),socket=new WebSocket('ws://127.0.0.1:'+server.port+'/play');
  try{
    await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(new Error('socket timeout')),3000);
      socket.onopen=()=>socket.send(JSON.stringify({type:'join',room:server.room,version:1,name:'Ping'}));
      socket.onerror=()=>{clearTimeout(timeout);reject(new Error('WebSocket failed'))};
      socket.onmessage=({data})=>{
        const s=JSON.parse(data);if(s.type!=='state')return;
        const seq=s.people[0].seq;
        if(seq===0)socket.send('[1,128,0,0]');
        if(seq===1){
          // An accepted high sequence would make the subsequent valid input stale.
          for(const v of [-1,.5,999999])socket.send(JSON.stringify([5,0,0,0,v]));
          socket.send(JSON.stringify([2,0,0,0,s.tick]));
        }
        if(seq===2){clearTimeout(timeout);resolve()}
      }
    })
  }finally{socket.close();server.close()}
});
