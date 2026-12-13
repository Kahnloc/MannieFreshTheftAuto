import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {host} from '../Match/server.mjs';
import {HP,K,SPRINT,TERSLA_ACTIVE,TERSLA_COOLDOWN,abilities,combatStep,gear,makeCar,motion} from '../Match/public/sim.mjs';

const sprint=K.W|K.RUN;
const command=(k=0,a=0,p=0)=>({k,a,p});
const events=(m,type)=>m.events.filter(e=>e.type===type);
const close=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' vs '+b);
const repeat=(n,fn)=>{for(let i=0;i<n;i++)fn(i)};
function arena(victimFirst=false){
  const m=new Match(608);
  m.cars=[];m.w.pads=[];m.w.near=()=>[];
  const a=m.add('Alpha',false,victimFirst?3:4),b=m.add('Beta',false,victimFirst?4:3);
  const [p,q]=victimFirst?[b,a]:[a,b];
  Object.assign(p,{x:0,z:12,a:0,ads:1,shield:0});
  Object.assign(q,{x:0,z:0,a:0,shield:0});
  function tick(k=0,target=command(),tilt=-.046){
    m.step(new Map([[p.id,{...command(k,0,tilt),seq:m.tick+1}],[q.id,target]]))
  }
  return {m,p,q,tick}
}

test('tool 4 covers exactly 300 shot ticks with a 900-tick cooldown from activation',()=>{
  assert.equal(abilities[4],'Tersla Bullets');assert.equal(TERSLA_ACTIVE,300);assert.equal(TERSLA_COOLDOWN,900);
  for(const offset of [0,299,300]){
    const {m,p,q,tick}=arena();
    repeat(offset+1,i=>tick(K.AIM|(i===0?K.SPECIAL:0)|(i===offset?K.FIRE:0)));
    const [power]=events(m,'tersla'),[fire]=events(m,'fire'),[hit]=events(m,'hit');
    assert.deepEqual(power,{type:'tersla',id:p.id,tool:4,seq:1,o:[0,0,12]});
    assert.equal(fire.electric,offset<300);assert.equal(hit.electric,fire.electric);
    assert.equal(q.hp,HP-gear[1][5]);assert.equal(hit.n,gear[1][5]);
    assert.equal(p.tersla,Math.max(0,300-offset));assert.equal(p.cool,900-offset);
    repeat(899-offset,()=>tick());
    assert.equal(p.cool,1);assert.equal(p.tersla,0);
    tick(K.SPECIAL);assert.equal(p.cool,900);assert.equal(p.tersla,300);
    repeat(901,()=>tick(K.SPECIAL));assert.equal(events(m,'tersla').length,2)
  }
});

test('a moving target gets 180 complete ticks at 65% pace regardless of join order',()=>{
  for(const reverse of [false,true]){
    const {m,p,q,tick}=arena(reverse),run=command(sprint,Math.PI/2);
    q.vx=SPRINT;
    tick(K.SPECIAL|K.AIM|K.FIRE,run);
    const [hit]=events(m,'hit');
    assert.equal(hit.owner,p.id);assert.equal(hit.id,q.id);
    assert.equal(hit.slow,180);assert.equal(hit.slowPct,35);
    assert.equal(q.slow,180);assert.equal(q.slowPct,35);close(q.vx,SPRINT*.65);
    const start=q.x;
    repeat(179,()=>tick(0,run));assert.equal(q.slow,1);
    tick(0,run);close(q.x-start,3*SPRINT*.65);
    assert.equal(q.slow,0);assert.equal(q.slowPct,0);close(q.vx,SPRINT);
    const x=q.x;tick(0,run);close(q.x-x,SPRINT/60)
  }
});

test('only airborne Springboard travel receives the stronger five-second effect',()=>{
  for(const mode of ['jump','launch','spring','ground']){
    const {m,p,q}=arena();
    q.tool=mode==='launch'?1:3;q.vz=-SPRINT;
    if(mode!=='ground')motion(q,command(sprint|(mode==='jump'?K.JUMP:K.SPECIAL)),m.w,[]);
    else q.spring=true;
    const before={...q},strong=mode==='spring',pace=strong?.5:.65;
    m.damage(q,20,p.id,1,false,true);
    assert.equal(q.slow,strong?300:180);assert.equal(q.slowPct,strong?50:35);
    close(q.vz,before.vz*pace);close(q.vy,before.vy);
    const start=q.z;
    repeat(q.slow,()=>{
      motion(before,command(sprint),m.w,[]);motion(q,command(sprint),m.w,[]);
      close(q.y,before.y);close(q.vy,before.vy);assert.equal(q.floor,before.floor);
      close(q.z-start,(before.z-start)*pace)
    });
    assert.equal(q.slow,0);assert.equal(q.slowPct,0);close(q.vz,before.vz)
  }
});

test('refresh never multiplies slows, and a later ordinary hit keeps only its residual duration',()=>{
  const {m,p,q,tick}=arena();
  const apply=()=>m.damage(q,2,p.id,1,false,true);
  q.vz=-SPRINT;apply();apply();close(q.vz,-SPRINT*.65);
  repeat(65,()=>tick(0,command(sprint)));apply();assert.equal(q.slow,180);close(q.vz,-SPRINT*.65);
  q.floor=false;q.spring=true;q.y=1;
  apply();apply();assert.equal(q.slow,300);close(q.vz,-SPRINT*.5);
  repeat(200,()=>tick(0,command(sprint)));
  assert(q.floor&&!q.spring);apply();assert.equal(q.slowPct,50);assert.equal(q.slow,100);
  repeat(99,()=>tick(0,command(sprint)));assert.equal(q.slowPct,50);
  tick(0,command(sprint));assert.equal(q.slow,80);assert.equal(q.slowPct,35);close(q.vz,-SPRINT*.65);
  repeat(80,()=>tick(0,command(sprint)));assert.equal(q.slowPct,0);close(q.vz,-SPRINT)
});

test('a delayed projectile keeps its firing state and affects only the directly hit player',()=>{
  for(const gun of [5,6])for(const active of [true,false]){
    const {m,p,q,tick}=arena(),nearby=m.add('Nearby');
    Object.assign(nearby,{x:2,z:0,shield:0});
    Object.assign(p,{gun,ammo:gear[gun][2],tersla:active?2:0,cool:active?602:0});
    tick(K.AIM|K.FIRE,command(),gun===5?-.046:0);
    assert.equal(m.shots[0].electric,active);assert.equal(events(m,'fire')[0].electric,active);
    tick(active?0:K.SPECIAL);assert.equal(p.tersla>0,!active);
    for(let i=0;i<100&&m.shots.length;i++)tick();
    assert.equal(m.shots.length,0);assert(q.hp<HP&&nearby.hp<HP);
    assert.equal(q.slow,active?180:0);assert.equal(nearby.slow,0);
    assert.equal(events(m,'hit').find(e=>e.id===q.id).electric,active);
    assert.equal(events(m,'hit').find(e=>e.id===nearby.id).electric,false)
  }
});

test('protection, self damage and wreck splash never apply electric slowing',()=>{
  const {m,p,q,tick}=arena();
  q.shield=60;tick(K.AIM|K.SPECIAL|K.FIRE);
  assert.equal(q.hp,HP);assert(!q.slow);assert.equal(events(m,'blocked').length,1);
  m.damage(p,5,p.id,5,false,true);
  assert.equal(p.slow,0);assert.equal(events(m,'hit')[0].electric,false);
  q.shield=0;
  const car=makeCar([0,3,0,0],0);m.cars=[car];
  m.dent(car,999,p.id,1);
  assert(q.hp<HP&&!q.slow);assert.equal(events(m,'hit').at(-1).electric,false)
});

test('death clears both statuses and respawn restores a clean, ready loadout',()=>{
  const {m,p,q,tick}=arena();
  tick(K.SPECIAL);m.damage(p,10,q.id,1,false,true);
  assert(p.slow&&p.tersla);
  m.damage(p,HP,q.id,1,false,true);
  assert(p.down);assert(!p.slow&&!p.slowPct&&!p.tersla&&!p.weakSlow);
  assert.equal(events(m,'hit').at(-1).slow,0);
  repeat(183,()=>tick());
  assert.equal(p.tool,4);assert.equal(p.hp,HP);assert(!p.cool&&!p.slow&&!p.tersla)
});

test('shared prediction matches activation, shot flags and cooldown even through vehicle time',()=>{
  const {m,p,q,tick}=arena();q.x=32;
  const local={...p};let cues=0;
  repeat(341,i=>{
    const k=i===0?K.SPECIAL|K.FIRE:i===302?K.FIRE:i<60?sprint:0;
    const pressed=k&~local.last;
    motion(local,command(k,0,-.046),m.w,[],undefined,()=>cues++);
    const fired=combatStep(local,k,pressed);
    m.flush();tick(k);
    if(fired)assert.equal(events(m,'fire')[0].electric,local.tersla>0);
    for(const key of ['cool','tersla','ammo','x','z','vx','vz'])assert.equal(p[key],local[key])
  });
  assert.equal(cues,1);assert.equal(p.cool,560);
  const c=makeCar([p.x,p.z,0,0],0);m.cars=[c];m.use(p);
  assert.equal(p.car,0);repeat(560,()=>tick());tick(K.SPECIAL);
  assert.equal(p.cool,0);assert.equal(p.tersla,0)
});

test('the room protocol accepts tool 4 and sends the charge and slow to a real socket',async()=>{
  const server=await host({port:0,bots:0});
  const ws=new WebSocket('ws://127.0.0.1:'+server.port+'/play');
  try{
    const state=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('No electric hit')),3500);
      let sent=false;
      ws.onopen=()=>ws.send(JSON.stringify({type:'join',version:1,room:server.room,name:'Spark',tool:4}));
      ws.onmessage=({data})=>{
        const s=JSON.parse(data);if(s.type!=='state')return;
        if(!sent){
          sent=true;
          const rival=server.game.add('Rival');
          Object.assign(rival,{x:0,z:10,shield:0});
          ws.send(JSON.stringify([1,K.SPECIAL|K.AIM|K.FIRE,0,-.12]))
        }
        if(s.events.some(e=>e.type==='hit'&&e.electric)){clearTimeout(timer);resolve(s)}
      };
      ws.onerror=()=>{clearTimeout(timer);reject(new Error('Socket failed'))}
    });
    const [p,q]=state.people;
    assert.equal(p.tool,4);assert(p.tersla>=298&&p.cool>=898);
    assert.equal(q.slowPct,35);assert(q.slow>=178);
    assert.equal(events(state,'tersla')[0].seq,1)
  }finally{ws.close();server.close()}
});
test('second enemy KO refreshes Tersla once and preserves the original recharge clock',()=>{
  const {m,p,q,tick}=arena();
  const extra=name=>Object.assign(m.add(name),{shield:0});
  const second=extra('Second'),third=extra('Third'),fourth=extra('Fourth');
  const ko=target=>m.damage(target,HP,p.id,p.gun);
  tick(K.SPECIAL);repeat(218,()=>tick());
  m.damage(q,1,p.id,p.gun);assert.equal(p.terslaKills,0);
  ko(q);ko(q);
  assert.equal(p.terslaKills,1);assert.equal(p.tersla,82);
  const cool=p.cool;ko(second);
  assert.equal(p.tersla,300);assert.equal(p.cool,cool);
  assert(p.terslaRefreshed);assert.equal(p.terslaKills,2);
  assert.deepEqual(events(m,'refresh'),[{type:'refresh',id:p.id,tool:4,victim:second.id}]);
  repeat(181,()=>tick());ko(third);ko(fourth);
  assert.equal(p.tersla,119);assert.equal(events(m,'refresh').length,1);
  repeat(119,()=>tick());assert.equal(p.tersla,0);assert(!p.terslaRefreshed);
  assert.equal(p.terslaKills,0);assert.equal(p.cool,cool-300);
  repeat(p.cool-1,()=>tick());tick(K.SPECIAL);
  assert.equal(p.tersla,300);assert(!p.terslaRefreshed);assert.equal(p.terslaKills,0);
  repeat(64,()=>tick());
  q.shield=second.shield=0;ko(q);ko(second);
  assert.equal(p.tersla,300);assert.equal(events(m,'refresh').length,2)
});

test('pre-charge, expired, protected and self eliminations earn no Tersla refresh',()=>{
  const {m,p,q,tick}=arena();
  const other=m.add('Other');other.shield=0;
  m.damage(q,HP,p.id,p.gun);
  tick(K.SPECIAL);m.damage(other,HP,p.id,p.gun);
  assert.equal(p.terslaKills,1);
  repeat(300,()=>tick());q.shield=0;
  m.damage(q,HP,p.id,p.gun,false,true);
  assert.equal(p.tersla,0);assert.equal(p.terslaKills,0);
  assert.equal(events(m,'refresh').length,0);
  const b=arena();b.tick(K.SPECIAL);b.q.shield=1;
  b.m.damage(b.q,HP,b.p.id,1);assert.equal(b.p.terslaKills,0);
  b.q.shield=0;b.m.damage(b.q,HP,b.p.id,1);
  b.m.damage(b.p,HP,b.p.id,1);
  assert.equal(events(b.m,'refresh').length,0);assert.equal(b.p.terslaKills,0);assert.equal(b.p.tersla,0)
});
