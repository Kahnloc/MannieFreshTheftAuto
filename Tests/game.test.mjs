import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Match} from '../Match/game.mjs';
import {host,gameWindow,launchHost} from '../Match/server.mjs';
import {city,fleet,HALF_X,HALF_Z,isBike,inArena} from '../Match/public/city.mjs';
import {K,HP,SPRINT,motion,clear,gear,points,player,carSize,sceneRay,interactable} from '../Match/public/sim.mjs';

const input=(k=0,a=0,p=0)=>({k,a,p});
test('a new practice launch keeps an existing match alive and finds a free port',async()=>{
  const old=await host({port:0,bots:0});
  let fresh;
  try{
    await assert.rejects(launchHost({port:old.port},false),{code:'EADDRINUSE'});
    fresh=await launchHost({port:old.port,bots:6});
    assert.notEqual(old.port,fresh.port);assert.notEqual(old.room,fresh.room);
    for(const server of [old,fresh]){
      const page=await fetch(server.url);
      assert(page.ok);assert.match(await page.text(),/PLAYTEST &nbsp; 19/)
    }
  }finally{fresh?.close();old.close()}
});
test('Windows opens the full room URL in a new maximized Chrome window, then falls back to Edge',()=>{
  const url='http://127.0.0.1:7777/#abcd1234abcd';
  const env={ProgramFiles:'C:/Program Files',LOCALAPPDATA:'C:/Local'};
  const [app,args]=gameWindow(url,env,file=>file.endsWith('msedge.exe')||file.includes('Local'));
  assert.match(app,/chrome\.exe$/);
  assert.deepEqual(args,['--new-window','--start-maximized',url]);
  assert.match(gameWindow(url,env,file=>file.endsWith('msedge.exe'))[0],/msedge\.exe$/);
  assert.equal(gameWindow(url,env,()=>false)[1].at(-1),url);
});
const run=(n,fn)=>{for(let t=0;t<n;t++)fn(t)};
function arena(){
  const m=new Match(1701);
  m.cars=[];m.w.cars=[];return m
}
test('map scale, baked content and clear starts for every vehicle, pickup and spawn',()=>{
  const m=new Match(1),w=city(true);
  assert.equal(4*HALF_X*HALF_Z,3000000);
  assert.deepEqual(m.w.cars,w.cars);assert.deepEqual(m.w.items,w.items);
  for(const [x,z] of w.spawns)assert(clear(w,x,z,.45));
  for(const [x,z,y] of w.items)assert(clear(w,x,z,.36,y+.49),'blocked item '+[x,z]);
  for(const c of m.cars){
    let [r,h,t]=carSize(c);
    for(let b of w.near(c.x,c.z,4))assert(!(c.x+r>b.l&&c.x-r<b.r&&c.z+t>b.t&&c.z-t<b.f&&b.b<h&&b.h>.32),'vehicle '+c.id);
    assert(clear(w,c.x,c.z,1));
  }
  const baked=JSON.parse(fs.readFileSync(new URL('../Content/City/PortSol.json',import.meta.url)));
  assert.equal(w.boxes.length,baked.boxes.length);
  assert.deepEqual(baked.items,w.items);assert.deepEqual(baked.fleet,fleet);
  for(let i=0;i<gear.length;i++){assert(w.items.some(r=>r[3]===i));assert.equal(gear[i][5],baked.gear[i][5]);assert(baked.meshKeys.includes('g'+i))}
  for(let i=0;i<fleet.length;i++){assert(w.cars.some(r=>r[3]===i));assert(baked.meshKeys.includes('v'+i))}
  assert.equal(w.props.length,baked.props.length);
  for(let [name,...params] of baked.props){assert(baked.meshKeys.includes(name));assert(params.every(Number.isFinite))}
  const mesh=k=>JSON.parse(fs.readFileSync(new URL('../Content/City/'+k+'.json',import.meta.url)));
  for(let k of baked.meshKeys)for(let [color,positions,indices,uv,jpeg] of mesh(k)){
    assert.match(color,/^[a-f0-9]{6}$/i);assert(positions.every(Number.isFinite));
    assert(indices.every(i=>i>=0&&i<positions.length/3));
    if(k.startsWith('motor')&&!jpeg){
      assert(Array.isArray(uv)&&!uv.length);
    }else if(k==='refill'||/^v(9|1[012])$/.test(k)){
      assert.equal(uv,undefined);assert.equal(jpeg,undefined)
    }else if(!/^(smoke|barricade|pad|vector)/.test(k)){
      assert.equal(uv.length,positions.length/3*2);assert(uv.every(Number.isFinite));
      assert(fs.statSync(new URL('../Content/ArtSources/'+jpeg,import.meta.url)).size>512)
    }
  }
  const base=mesh('runner0')[0];
  for(let k=1;k<=8;k++){
    const pose=mesh('runner'+k)[0];
    assert.deepEqual(pose[2],base[2]);assert.deepEqual(pose[3],base[3]);
    assert.notDeepEqual(pose[1],base[1])
  }
  console.log(w.cars.length+' vehicles, '+w.items.length+' pickups, '+w.boxes.length+' city instances');
});
test('same starting health, sprint and slide-jump momentum for all playstyles',()=>{
  const m=arena();
  for(let tool of [0,1,2]){
    const p=m.add('Runner',false,tool);p.x=0;p.z=25;
    assert.equal(p.hp,250);assert.equal(p.tool,tool);
    run(50,()=>motion(p,input(K.RUN|K.W),m.w,[]));
    assert(Math.abs(-p.vz-SPRINT)<.01);
    motion(p,input(K.W|K.DUCK),m.w,[]);
    assert(p.slide&&p.duck&&-p.vz>SPRINT);
    motion(p,input(K.W|K.JUMP),m.w,[]);
    assert(!p.floor&&p.vy>0&&!p.slide&&-p.vz>SPRINT);
    run(30,()=>motion(p,input(K.W|K.D),m.w,[]));
    assert(p.vx>1&&p.y>0)
  }
});
test('vault a low ledge, stop at tall cover and buffer the next jump',()=>{
  let world=city(),p=player(1,'Runner',0,3,0);
  let wall={l:-2,r:2,t:0,f:.7,b:0,h:1.45};world.covers=[wall];
  run(30,()=>motion(p,input(17),world,[]));assert(p.z>=1.05&&p.y===0);
  motion(p,input(49),world,[]);run(4,()=>motion(p,input(49),world,[]));assert(p.y>=1.45&&p.z<1);
  p=player(1,'Jump',0,3,0);p.y=.05;p.floor=false;p.vy=-2;
  run(4,()=>motion(p,input(32),world,[]));assert(p.vy>0);
  wall.h=7;p=player(1,'Runner',0,3,0);run(60,()=>motion(p,input(49),world,[]));assert(p.z>1)
});
test('Dash, Launch, Barricade have separate effects and cooldowns',()=>{
  for(let tool of [0,1,2]){
    let m=arena(),p=m.add('P',false,tool);
    m.step(new Map([[p.id,input(4096)]]));assert(p.cool>0);
    if(tool===0)assert(p.dash>0&&p.vz< -15);
    if(tool===1)assert(p.y>0&&p.vy>13);
    if(tool===2){
      assert.equal(m.w.covers.length,1);assert(sceneRay(m.w,[p.x,1,p.z],[0,0,-1],10)<4);
      run(480,()=>m.step(new Map()));assert.equal(m.w.covers.length,0)
    }
  }
});
test('ideal close-range TTK against the universal HP pool with actual fire loop',()=>{
  for(let [gun,target] of [[0,1],[1,1.1],[2,.9],[3,1.67],[4,1.11],[7,1.2],[8,1.28],[9,1.29],[10,1.21]]){
    const m=arena(),p=m.add('Sol'),q=m.add('Wave');
    Object.assign(p,{x:0,z:10,gun,ammo:gear[gun][2],ads:1,shield:0});
    Object.assign(q,{x:0,z:8,shield:0});
    const ticks=[];
    for(let t=0;t<210&&!q.down;t++){
      // Track centre mass to isolate cadence and damage from recoil recovery.
      m.step(new Map([[p.id,input(K.FIRE|K.AIM,-p.sway,-.33-p.climb)]]));
      if(m.events.some(e=>e.type==='hit'))ticks.push(t);
      m.flush()
    }
    const ttk=(ticks.at(-1)-ticks[0])/60;
    console.log(gear[gun][0],ticks.length,ttk.toFixed(3)+'s');
    assert(q.down&&p.kills===1&&q.deaths===1);
    assert(Math.abs(ttk-target)<.022,gear[gun][0]+' measured '+ttk+' expected '+target);
    run(183,()=>m.step(new Map()));assert.equal(q.hp,250);assert.equal(q.deaths,1)
  }
});
test('damage profiles, regeneration timing and reload',()=>{
  const m=arena(),p=m.add('runner');p.shield=0;
  assert.equal(points(1,1,true),31.5);assert(points(1,65)<points(1,15));
  m.damage(p,53,0,1);run(540,()=>m.step(new Map()));assert.equal(p.hp,197);
  m.step(new Map());assert.equal(p.hp,198);p.ammo=0;m.step(new Map());assert(p.load);
  run(gear[1][4],()=>m.step(new Map()));assert.equal(p.ammo,36)
});
test('pick up, switch, restore pickups and explode on a projectile hit',()=>{
  const m=arena(),p=m.add('runner');Object.assign(p,{x:10,z:-11,shield:0});
  m.step(new Map([[p.id,input(K.USE)]]));assert.equal(p.gun,5);assert(Object.keys(m.missing).length);
  run(15,()=>m.step(new Map()));
  m.step(new Map([[p.id,input(K.FIRE,0,-1.4)]]));assert(m.shots.length);
  run(5,()=>m.step(new Map()));assert(m.events.some(e=>e.type==='boom'));assert(p.hp<HP);
  m.step(new Map([[p.id,input(K.SWAP)]]));assert.equal(p.gun,1);
  run(600,()=>m.step(new Map()));assert.equal(Object.keys(m.missing).length,0)
});
test('live traffic, takeover, exclusive control, handling, destruction and replacement',()=>{
  let m=new Match(951),p=m.add('One'),other=m.add('Two');
  run(60,()=>m.step(new Map()));
  assert(m.cars.filter(c=>c.auto&&c.s>0).length>155);
  for(let bike of [false,true]){
    const c=m.cars.find(c=>c.auto&&c.s>3&&(isBike(c.t))===bike&&inArena(c.x,c.z,6));
    const old={x:c.x,z:c.z};
    Object.assign(p,{x:c.x+2,z:c.z,hp:HP,shield:0,down:0,last:0});
    Object.assign(other,{x:c.x-2,z:c.z});
    assert.deepEqual(interactable(p,m.w,m.cars,m.missing),['drive',c.id]);
    m.use(p);m.use(other);assert.equal(c.driver,p.id);assert.notEqual(other.car,p.car);
    assert.equal(c.auto,0);assert.equal(p.car,c.id);
    run(30,()=>m.step(new Map([[p.id,input(1)]])));
    assert(Math.hypot(c.x-old.x,c.z-old.z)>1);
    m.release(p);assert.equal(c.driver,0);assert.equal(p.car,-1);
    m.dent(c,999,other.id,5);assert(c.down>0&&m.events.some(e=>e.type==='boom'));
    c.down=1;m.step(new Map());assert.equal(c.hp,fleet[c.t][8]);assert(c.auto>0)
  }
});
test('real sockets reject invalid codes and replicate movement, kills and disconnects',async()=>{
  const server=await host({port:0,bots:0});
  const url='ws://127.0.0.1:'+server.port+'/play';
  const clients=[];
  function connect(name,room=server.room){
    const ws=new WebSocket(url);clients.push(ws);
    ws.onopen=()=>ws.send(JSON.stringify({type:'join',version:1,name,room,tool:2}));
    ws.cars=new Map();ws.events=[];
    ws.onmessage=e=>{
      const msg=JSON.parse(e.data);if(msg.type==='hello')ws.id=msg.id;
      else{ws.world=msg;for(let c of msg.cars)ws.cars.set(c.id,c);ws.events.push(...msg.events)}
    };
    return ws;
  }
  async function until(fn,context=()=>fn.toString()){
    for(let i=0;i<150;i++){if(fn())return;await new Promise(r=>setTimeout(r,20))}
    throw new Error('network timeout waiting for '+context());
  }
  try{
    const bad=connect('Outside','bad');await until(()=>bad.readyState===3);assert.equal(server.game.people.size,0);
    const a=connect('Nova'),b=connect('Jett');await until(()=>a.world?.people.length===2&&b.world?.people.length===2);
    const p=server.game.people.get(a.id),q=server.game.people.get(b.id);
    assert.equal(p.tool,2);
    const pos=p.z;a.send(JSON.stringify([1,1,0,0]));await until(()=>b.world.people.find(x=>x.id===a.id).z<pos-.18);
    a.send('[2,0,0,0]');await until(()=>p.seq===2);
    Object.assign(p,{x:0,z:16,y:0,shield:0,vx:0,vz:0});
    Object.assign(q,{x:0,z:12,y:0,shield:0,hp:10});
    a.send('[3,256,0,-0.13]');
    await until(()=>[a,b].every(c=>c.world.people.find(x=>x.id===a.id).kills===1&&c.world.people.find(x=>x.id===b.id).deaths===1));
    a.send('[4,0,0,0]');await until(()=>p.seq===4);
    const traffic=server.game.cars.find(c=>c.auto&&isBike(c.t)&&Math.abs(c.x)<120&&Math.abs(c.z)<120&&c.s>0);
    assert(traffic);
    Object.assign(p,{x:traffic.x+1.3,z:traffic.z});
    a.send('[5,512,0,0]');
    await until(()=>[a,b].every(c=>c.cars.get(traffic.id)?.driver===a.id));
    // The server expires a held input after 260 ms. Keep sending throttle as
    // the client does, even when the intercepted bike was slowing at a light.
    let seq=5;
    const throttle=()=>a.send(JSON.stringify([++seq,K.W,0,0]));
    throttle();
    const held=setInterval(throttle,50);
    try{
      await until(()=>p.seq>=6&&traffic.driver===a.id&&traffic.s>2,
        ()=>`bike acceleration (seq ${p.seq}/${seq}, driver ${traffic.driver}, speed ${traffic.s})`);
    }finally{clearInterval(held)}
    server.game.dent(traffic,999,b.id,5);
    await until(()=>[a,b].every(c=>c.cars.get(traffic.id)?.down>0&&c.events.some(e=>e.type==='boom')));
    assert(p.down>0);assert.equal(p.car,-1);
    traffic.down=1;
    await until(()=>[a,b].every(c=>c.cars.get(traffic.id)?.driver===0&&c.cars.get(traffic.id)?.auto>0&&!c.cars.get(traffic.id)?.down));
    b.close();await until(()=>a.world.people.length===1);
    assert.equal((await fetch(server.url)).status,200);
    assert.equal((await fetch(server.url.split('#')[0]+'server.mjs')).status,404)
  }finally{for(let c of clients)c.close();server.close()}
});
