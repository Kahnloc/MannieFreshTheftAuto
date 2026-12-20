import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MotionBuffer,pendingInput,PENDING_LIMIT,replayInput,automaticReports} from '../Match/public/net-motion.mjs';
import {browserSnapshot,enqueueInput} from '../Match/server.mjs';
import {Match} from '../Match/game.mjs';
import {player,K,makeCar,combatStep,DT,gear} from '../Match/public/sim.mjs';

const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' vs '+b);
function heldRound(p,{k}){
  const pressed=k&~p.last;p.last=k;
  return combatStep(p,k,pressed)
}
function burstFrame(){
  const k=K.FIRE|K.AIM,first=player(1,'Self',0,0,0);
  assert(heldRound(first,{k}));
  const local={...first},host={...first};
  const queue=Array.from({length:4},(_,i)=>({k,seq:684+i}));
  for(const c of queue)heldRound(local,c);
  // Three extra host ticks reused held command 683. Four new local inputs
  // have not been acknowledged. The new cooldown expires on command 686.
  for(let i=0;i<3;i++)heldRound(host,{k});
  return {local,host,queue}
}
test('one newly reached automatic round is recovered after replay, without extra simulation',()=>{
  const {local,host,queue}=burstFrame(),expected={...host},repeat={...host};
  for(const cmd of queue)heldRound(expected,cmd);
  assert.equal(local.fired,1);
  assert.equal(replayInput(local,host,queue,heldRound),queue[2]);
  assert.deepEqual(host,expected);assert.equal(host.fired,2);assert.equal(host.ammo,34);
  assert.equal(replayInput(host,repeat,queue,heldRound),null);
  assert.deepEqual(repeat,expected)
});
test('replay suppresses historical triggers, switch, release, death and stale burst feedback',()=>{
  for(const change of [
    ({local})=>local.deaths++,({local})=>local.gun=0,({local})=>local.last=0,
    ({local})=>local.fired++,({host})=>host.down=1,({host})=>host.car=4,
    ({host})=>host.tumble={},({host})=>host.last=0,
    ({host,local})=>host.gun=local.gun=3,
    ({queue})=>queue[3].k=0,({queue})=>queue[3].k|=K.LOAD,
    ({queue})=>queue[2].k|=K.SWAP,({queue})=>queue[1].k|=K.CANCEL,
    ({queue})=>queue.push(...queue,...queue)
  ]){
    const frame=burstFrame();change(frame);
    const {local,host,queue}=frame,expected={...host};
    for(const cmd of queue)heldRound(expected,cmd);
    assert.equal(replayInput(local,host,queue,heldRound),null,change.toString());
    assert.deepEqual(host,expected)
  }
});
test('automatic report timing stays bounded and resets on a new trigger or weapon',()=>{
  for(const gun of [1,2,7]){
    const clock=automaticReports(),gap=gear[gun][3]*DT;
    const delay=(serial,t)=>clock.delay({gun,serial},t);
    near(delay(1,7),0);near(delay(2,7+gap-.01),.01);
    near(delay(3,7+2*gap-.025),DT);
    near(delay(4,7+3*gap+.042),0);
    near(delay(6,7+3*gap+.045),0);
    clock.reset();near(delay(7,7+3*gap+.054),0);
    near(clock.delay({gun:3,serial:8},7+3*gap+.069),0);
    near(delay(9,7+3*gap+.078),0)
  }
});
test('a late second shot does not move the following four reports off the original beat',()=>{
  const clock=automaticReports();
  for(const [i,ms] of [7331,7440,7531,7632,7731,7832].entries())
    near(clock.delay({gun:1,serial:i+1},ms/1000),0);
  near(clock.delay({gun:1,serial:7},7.92),.011);
  near(clock.delay({gun:1,serial:8},8.14),0);
  near(clock.delay({gun:1,serial:9},8.23),.010)
});
test('high refresh displays interpolate local steps while look changes remain immediate',()=>{
  const game=frame(2),b=new MotionBuffer();
  b.record(game,game.vehicles,0);
  game.me.x=.1;game.me.a=.32;b.moved(game.me,0,0,0);
  for(const alpha of [0,.25,.5,.75,1]){
    const view=b.draw(game,1/240,alpha);
    near(view.me.x,.1*alpha);
    near(view.me.a,.32);
    near(game.me.x,.1)
  }
});
function frame(tick){
  const me=player(1,'Self',0,0,0),q=player(2,'Friend',tick*.1,0,Math.PI-.02);
  q.gait=(tick*.5)%(Math.PI*2);
  return {me,people:[me,q],tick,vehicles:[makeCar([tick*.2,0,0,1],0)]}
}
test('jittered ticks stay monotonic, bracket visible motion, and do not edit authoritative objects',()=>{
  const b=new MotionBuffer();
  let game,last=-1,transitions=0,largest=0;
  const arrivals=[0,1,0,2,0,0,1,0,1,1];
  for(let step=0,tick=0;step<240;step++){
    while(step>=tick+arrivals[(tick/3)%arrivals.length]){
      game=frame(tick);b.record(game,game.vehicles,step*1000/60);tick+=3
    }
    const rendered=b.draw(game,1/60),q=rendered.people[1];
    near(game.people[1].x,game.tick*.1);
    near(rendered.vehicles[0].x,q.x*2);
    assert(rendered.viewTick<=game.tick&&Math.abs(rendered.viewTick-q.x*10)<=.50001);
    assert(q.x>=last);
    if(step>10){
      largest=Math.max(largest,q.x-last);
      if(q.x-last>0.01)transitions++
    }
    last=q.x;
  }
  assert(transitions>210&&largest<.13);
  assert(b.frames.length<=9)
});
test('yaw and stride cross wrap boundaries the short way and never interpolate respawns or teleports',()=>{
  const b=new MotionBuffer(),a=frame(0),c=frame(3);
  a.people[1].gait=Math.PI*2-.06;c.people[1].gait=.06;
  c.people[1].a=-Math.PI+.02;
  b.record(a,a.vehicles,0);b.record(c,c.vehicles,50);b.clock=1.5;
  const q=b.draw(c,0).people[1];
  near(q.x,.15);near(q.a,Math.PI);near(q.gait,2*Math.PI);
  c.people[1].deaths++;near(b.draw(c,0).people[1].x,.3);
  c.people[1].deaths--;c.people[1].x=70;
  assert.equal(b.draw(c,0).people[1].x,70);
  c.people[1].x=1;c.people[1].car=0;
  assert.equal(b.draw(c,0).people[1].x,b.draw(c,0).vehicles[0].x)
});
test('a 200 ms frame stall spends the catch-up across later frames',()=>{
  const b=new MotionBuffer();
  let g=frame(3);
  b.record(g,g.vehicles,50);b.clock=3;
  const start=b.draw(g,0).people[1].x;
  for(let i=6;i<=15;i+=3){
    g=frame(i);b.record(g,g.vehicles,i*1000/60)
  }
  const view=b.draw(g,.1);
  assert(view.people[1].x-start<=.451);
  assert(view.viewTick>=3&&view.viewTick<15);
  for(let i=0;i<12;i++)b.draw(g,1/60);
  near(b.draw(g,0).people[1].x,g.people[1].x)
});
test('small authority corrections decay in the view only, while long stalls and life changes snap cleanly',()=>{
  const b=new MotionBuffer(),g=frame(3);
  b.record(g,g.vehicles,50);
  b.reconcile({...g.me,x:.24},g.me);
  near(b.draw(g,0).me.x,.24);assert.equal(g.me.x,0);
  for(let i=0;i<30;i++)b.draw(g,1/60);
  assert(b.draw(g,0).me.x<.001);
  b.reconcile({...g.me,x:5},g.me);near(b.draw(g,0).me.x,0);
  b.reconcile({...g.me,x:.26,deaths:1},g.me);near(b.draw(g,0).me.x,0);
  const later=frame(90);b.record(later,later.vehicles,1500);
  assert.equal(b.draw(later,1/60).viewTick,90);
  assert.equal(b.frames.length,1)
});
test('a delayed connection keeps predicting beyond 200 ms and bounds both input queues',()=>{
  const q=[],pending=[];
  for(let seq=1;seq<=72;seq++){
    const cmd={seq,k:seq===69?K.JUMP:K.W};
    pendingInput(pending,cmd);enqueueInput(q,cmd);
    if(seq===20)assert.equal(pending.length,20)
  }
  assert.equal(pending.length,PENDING_LIMIT);
  assert.equal(q.at(-1).seq,72);assert(q.length<=4);
  assert.deepEqual(q.filter(c=>c.k===K.JUMP),[{seq:69,k:K.JUMP}]);
  assert.equal(q.find(c=>c.seq>69).k,K.W)
});
test('browser packets spread full vehicle refresh across five seconds and recover a missed delta',()=>{
  const m=new Match(346),p=m.add('Sol');
  for(let i=0;i<7;i++)m.add('Friend',i>0);
  const cars=new Set(),sizes=[];
  let full;
  for(let i=0;i<300;i++){
    m.step(new Map());
    if(m.tick%3)continue;
    const state=browserSnapshot(m,p);
    for(const c of state.cars)cars.add(c.id);
    sizes.push(JSON.stringify(state).length);
    assert.equal(state.people[0],p);
    assert(!('seq' in state.people[1]));
    if(i===299)full=JSON.stringify(m.snapshot(true,p)).length;
    m.flush()
  }
  assert.equal(cars.size,m.cars.length);
  assert(Math.max(...sizes)<full*.35);
  assert.equal(browserSnapshot(m,p,true).cars.length,m.cars.length);
  console.log('Largest rolling packet',Math.max(...sizes),'previous refresh',full)
});
