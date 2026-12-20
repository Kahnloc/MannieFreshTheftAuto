import {city,district,fleet,clamp,isBike} from './city.mjs';
import {motorSound} from './drive-feedback.mjs';
import {sole} from './footfalls.mjs';
import {magazineSound} from './carbine.mjs';
import {shellFeedback,shellSound} from './comet-audio.mjs';
import {venueAt} from './venues.mjs';
import {DT,K,HP,SPRING_COOLDOWN,TERSLA_ACTIVE,TERSLA_COOLDOWN,abilities,gear,makeCar,interactable,motion,wrap,cone,aimStep,combatStep,delivery,fireMode,eye} from './sim.mjs';
import {renderCity} from './scene.mjs';
import {prepareFeedback} from './surface-loading.mjs';
import {MotionBuffer,pendingInput,receiveTraffic,replayInput,automaticReports} from './net-motion.mjs';
import {touchFriction,touchPad} from './touch.mjs';
import {matchKeys} from './match-keys.mjs';
import {PointerAim,mouseGain} from './pointer.mjs';
import {castNames} from './sim.mjs';

const $=name=>document.getElementById(name),canvas=$('scene'),w=city(true);
const desktop=matchKeys(canvas,state=>{
  $('hud').dataset.keys=state;
  $('holdKey').textContent=state==='locked'?'CTRL / Z':'Z';
  $('keyWarning').hidden=state!=='fallback';
});
$('protectKeys').disabled=!desktop.supported;
$('guardLabel').textContent=desktop.supported?'Fullscreen shortcut protection':'Fullscreen key capture unavailable';
const game={me:null,people:[],vehicles:w.cars.map(makeCar),missing:{},third:false,shots:[],frags:[]};
const pointerAim=new PointerAim();
let touchAiming=false;
function pointerBlend(){
  const p=game.me;
  if(!p||paused){pointerAim.reset();return 0}
  const value=pointerAim.sample(performance.now(),p,touch?touchAiming:mask&K.AIM);
  return game.third||p.car>=0?p.ads:value
}
const mobile=matchMedia('(pointer: coarse)').matches||/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&navigator.platform==='MacIntel');
let touch=mobile;
if(mobile){
  document.body.classList.add('mobile');
  $('quality').prepend(new Option('Auto','auto'));
  $('quality').value='auto'
}
const qualityKey=mobile?'mobileQuality':'quality';
let engine,socket,self=0,yaw=0,pitch=0,seq=0,queue=[],mask=0,pulses=0,ready=false;
let time=0,hit=0,damage=0,message=0,banner='',invite='',ac,master,noise,motor,manualLook=0;
let running=false,paused=false,feed=[],last=performance.now(),debt=0,rank=0,wasCar=-1;
let viewTick=0,modern=false,analog=false,targetKey='',total=0,impact='',incoming=null;
let net=new MotionBuffer(),presented=null;
let frames=0,frameStart=0,frameRate=0,replyMs=0;
function renderInfo(){
  if(!mobile||!paused)return;
  const info=$('renderInfo');
  info.hidden=false;
  const rate=frameRate?' · '+frameRate+' FPS':'';
  const ack=running&&replyMs?' · Reply '+Math.round(replyMs)+' ms':'';
  info.textContent=(canvas.dataset.renderWidth||canvas.width)+' × '+(canvas.dataset.renderHeight||canvas.height)+rate+ack
}
const predicted=new Map(),reports=automaticReports();
const shells=shellFeedback(ammo=>reloadSound(-1,ammo));
let springSeq=-1,refill=0,electricSeq=-1,tagged=0,renewed=0;
const abilitiesInfo=['Burst in the direction you move. Recharges in 5s.',
  'Kick straight up, even in midair. Recharges in 8s.',
  'Raise a temporary wall while on the ground.',
  'Every KO resets the 7s cooldown. An airborne KO also stores one extra launch.',
  'Slow rivals for 3s, or 5s in Springboard flight. Two KOs refresh the charge once.'];
const featured=[10,9,12,11];
function showroom(delta){
  const index=(featured.indexOf(game.featured)+delta+featured.length)%featured.length;
  game.featured=featured[index];
  $('showIndex').textContent='0'+(index+1)+' / 04';
  $('showName').textContent=fleet[game.featured][0]
}
game.featured=10;showroom(0);
let lookId=0;
const picker=$('castPicker'),choice=$('chooseLook');
function showLook(i){
  lookId=i;
  choice.querySelector('img').src='art/portrait'+i+'.jpg';
  choice.querySelector('span').textContent=castNames[i];
  choice.setAttribute('aria-label','Choose character, currently '+castNames[i]);
  for(const [n,b] of [...$('castGrid').children].entries())b.setAttribute('aria-pressed',String(i===n))
}
castNames.forEach((name,i)=>{
  const button=document.createElement('button'),image=new Image(),label=document.createElement('span');
  button.type='button';image.src='art/portrait'+i+'.jpg';image.alt='';label.textContent=name;
  button.append(image,label);$('castGrid').appendChild(button);
  button.onclick=()=>{showLook(i);picker.close();save()}
});
choice.onclick=()=>{picker.showModal();$('castGrid').children[lookId].focus()};
$('dismissLook').onclick=()=>picker.close();
picker.onclick=e=>{if(e.target===picker)picker.close()};
$('previousCar').onclick=()=>showroom(-1);
$('nextCar').onclick=()=>showroom(1);
const room=location.hash.slice(1);$('room').value=room;
if(room)document.querySelectorAll('.room').forEach(o=>o.hidden=true);
if(location.hostname==='127.0.0.1'&&/^[a-f0-9]{32}$/.test(room)){
  fetch('/friend-link',{headers:{Authorization:'Bearer '+room}}).then(async response=>{
    if(!response.ok)return;
    invite=await response.text();
    $('copyInvite').hidden=!invite;
  }).catch(()=>{}); // The in-match menu also gets the invite from the socket.
}
try{
  const remembered=Number(localStorage.getItem('lookId'));
  if(Number.isInteger(remembered)&&castNames[remembered])lookId=remembered;
  for(let id of ['handle','tool','sens','swipe','volume'])if(localStorage.getItem(id))$(id).value=localStorage.getItem(id);
  const preset=localStorage.getItem(qualityKey);
  if([...$('quality').options].some(o=>o.value===preset))$('quality').value=preset;
  const sky=localStorage.getItem('lighting');
  if(['day','dusk','night'].includes(sky))$('lighting').value=sky;
  $('assist').checked=localStorage.getItem('assist')!=='off';
  $('protectKeys').checked=desktop.supported&&localStorage.getItem('protectKeys')!=='off';
  if(localStorage.getItem('controls'))touch=localStorage.getItem('controls')==='touch';
}catch{}
showLook(lookId);
function showLaunchMode(){
  $('go').classList.toggle('fullscreen',!touch&&desktop.supported&&$('protectKeys').checked)
}
function chooseInput(value){
  touch=value||!canvas.requestPointerLock;
  document.body.classList.toggle('touch',touch);
  $('touchMode').setAttribute('aria-pressed',String(touch));
  $('mouseMode').setAttribute('aria-pressed',String(!touch));
  $('mouseMode').disabled=!canvas.requestPointerLock;
  showLaunchMode();
}
chooseInput(touch);
$('touchMode').onclick=()=>{chooseInput(true);save()};
$('mouseMode').onclick=()=>{chooseInput(false);save()};
$('tool').onchange=()=>$('toolInfo').textContent=abilitiesInfo[+$('tool').value];
$('tool').onchange();
const save=()=>{try{
  localStorage.setItem('lookId',String(lookId));
  for(let id of ['handle','tool','sens','swipe','volume'])localStorage.setItem(id,$(id).value);
  localStorage.setItem(qualityKey,$('quality').value);
  localStorage.setItem('lighting',$('lighting').value);
  localStorage.setItem('assist',$('assist').checked?'on':'off');
  if(desktop.supported)localStorage.setItem('protectKeys',$('protectKeys').checked?'on':'off');
  localStorage.setItem('controls',touch?'touch':'mouse')
}catch{}};
$('quality').onchange=()=>{engine?.quality($('quality').value);renderInfo();save()};
$('lighting').onchange=()=>{engine?.lighting?.($('lighting').value);save()};
$('protectKeys').onchange=()=>{
  if(!$('protectKeys').checked)desktop.exit();
  showLaunchMode();save()
};
function audio(){
  if(ac){ac.resume();return}
  if(!window.AudioContext)return;
  ac=new AudioContext({latencyHint:'interactive'});master=ac.createGain();master.gain.value=Number($('volume').value);
  const limiter=ac.createDynamicsCompressor();
  limiter.threshold.value=-10;limiter.knee.value=6;limiter.ratio.value=8;
  limiter.attack.value=.002;limiter.release.value=.1;
  master.connect(limiter);limiter.connect(ac.destination);noise=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);
  const buf=noise.getChannelData(0);
  for(let i=0;i<buf.length;i++)buf[i]=2*Math.random()-1;
  motor=motorSound(ac,master,noise)
}
$('volume').oninput=()=>{if(master)master.gain.value=Number($('volume').value)};
function play(note,volume,duration,end,buzz=false,output=master,delay=0){
  if(!ac||volume<.002||!master.gain.value)return;
  let t=ac.currentTime+delay,g=ac.createGain(),src=buzz?ac.createBufferSource():ac.createOscillator();
  let freq;
  if(buzz){
    const filter=ac.createBiquadFilter();filter.type='lowpass';src.buffer=noise;src.connect(filter);freq=filter.frequency;filter.connect(g)
  }else{src.type='triangle';src.connect(g);freq=src.frequency}
  freq.setValueAtTime(note,t);freq.exponentialRampToValueAtTime(end,t+duration);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(volume,t+.002);
  g.gain.exponentialRampToValueAtTime(.0001,t+duration);g.connect(output);
  if(buzz)src.start(t,Math.random()*(1-duration));else src.start(t);
  src.stop(t+duration)
}
// The close sound has a short transient, a pitched body and a quieter tail.
// Remote cues lose high frequencies with distance and pan with the camera.
function report(e,delay=0){
  if(!ac||!master.gain.value)return;
  const local=e.type==='fire'&&e.id===self,p=game.me;
  const x=e.o[0]-p.x,z=e.o[2]-p.z,r=local?0:Math.hypot(x,z),boom=e.type==='boom';
  if(r>(boom?210:130))return;
  const v=local?1:.76/(1+(r/(boom?26:14))**1.5);
  let out=master;
  if(r>1&&ac.createStereoPanner){
    out=ac.createStereoPanner();
    out.pan.value=.87*(Math.cos(yaw)*x+Math.sin(yaw)*z)/r;out.connect(master)
  }
  const clarity=1/(1+.018*r);
  if(boom){
    play(3500*clarity,v,.86,90,true,out);play(160,v*.93,.75,24,false,out);
    play(670*clarity,v*.65,.91,70,true,out,.053);return
  }
  if(e.gun===6){
    play(196,.57*v,.25,62,false,out);play(820*clarity,.78*v,.26,146,true,out);
    play(1640*clarity,.18*v,.21,340,true,out,.088);
    if(local){play(840,.16,.081,1740,true,out,.38);play(240,.22,.079,86,false,out,.47)}
    return
  }
  const tone=[165,150,212,83,110,75,103,116,72,118,178][e.gun]*(.976+Math.random()*.048);
  if(gear[e.gun][11]){
    play(tone*2.9,v*.48,.38,53,false,out);
    play(710*clarity,v*.67,.63,3750*clarity,true,out);
    play(3370*clarity,v*.41,.09,155,true,out);return
  }
  const tail=clamp(23/tone,.13,.33);
  play(6650*clarity,.55*v,.072,420,true,out,delay);
  play(tone*1.55,.56*v,tail,tone*.28,false,out,delay);
  play(tone*12*clarity,.43*v,tail*1.35,210,true,out,delay+.009);
  if(local){
    const bright=[4190,4950,5470,3280,3600,0,0,3420,2780,3180,5240][e.gun];
    play(bright,.11,.045,1050,true,out,delay+.049);
    if([3,8,9].includes(e.gun))play(2150,.13,.14,515,true,out,e.gun===8?.51:.22)
  }
}
function announce(text,d=1.4){banner=text;message=time+d}
function resetFeedback(){
  reports.reset();
  shells.reset();
  predicted.clear();targetKey=impact='';total=hit=damage=message=0;incoming=null
}
function impactCue(e){
  const kind=e.type==='hit'?(e.direct?'direct':e.splash?'splash':e.crit?'critical':'body'):e.type;
  if(time<hit&&impact==='direct'&&kind==='splash')return;
  // Prioritise a player hit over incidental vehicle splash in the same frame.
  if(time<hit&&['body','critical','direct','splash'].includes(impact)&&e.type!=='hit')return;
  const key=e.type+':'+e.id;
  // Keep a slow follow-up in the same total even after the marker fades.
  const interval=(gear[e.gun]?.[3]||0)*DT;
  if(targetKey!==key||time>hit+Math.max(.4,interval+.16))total=0;
  targetKey=key;tagged=e.electric?e.slowPct||0:0;total+=e.n||0;impact=kind;hit=time+.15;
  if(kind==='direct'){play(1370,.18,.115,2580);play(1840,.12,.1,940,false,master,.046)}
  else if(kind==='splash')play(653,.17,.135,358);
  else if(kind==='blocked')play(370,.14,.13,170);
  else if(kind==='armor')play(2100,.21,.15,510,true);
  else if(kind==='critical'){
    play(1640,.17,.12,1130);play(2120,.12,.086,1550,false,master,.024)
  }else play(952,.14,.083,480)
}
function launchCue(e){
  engine.effect(e,self,game.third);
  const gain=e.id===self?1:.55/(1+(Math.hypot(game.me.x-e.o[0],game.me.z-e.o[2])/13)**2);
  play(105,.32*gain,.24,54);play(270,.28*gain,.34,3920,true);play(328,.11*gain,.29,775);
}
function powerUp(e){
  engine.effect(e,self,game.third);
  if(e.id!==self)return;
  play(224,.15,.3,1040);play(1600,.12,.25,5200,true);play(960,.115,.26,1270,false,master,.093)
}
const reloadBuffers=[];
function reloadSound(cue,shell=0){
  if(!ac||!master.gain.value)return;
  const key=shell?2+shell:cue;
  if(!reloadBuffers[key]){
    const samples=shell?shellSound(shell):magazineSound(cue);
    const buffer=ac.createBuffer(1,samples.length,22050);
    buffer.getChannelData(0).set(samples);
    reloadBuffers[key]=buffer
  }
  const voice=ac.createBufferSource(),level=ac.createGain();
  voice.buffer=reloadBuffers[key];level.gain.value=shell?.46:cue===2?.48:.35;
  voice.connect(level);level.connect(master);voice.start()
}
function effect(e){
  const p=game.me;
  if(e.type==='shell'){
    if(e.id===self&&!p.down&&p.car<0&&p.gun===6)shells.seat(e);
    return
  }
  if(e.type==='foot'){
    if(e.id!==self||!ac||!master.gain.value||p.down||p.car>=0)return;
    const pcm=sole(e),buf=ac.createBuffer(1,pcm.length,22050);
    buf.getChannelData(0).set(pcm);
    const src=ac.createBufferSource(),gain=ac.createGain();
    src.buffer=buf;gain.gain.value=.55*e.strength;
    src.connect(gain);gain.connect(master);src.start();return
  }
  if(e.type==='eject'&&e.id===self){
    play(1980,.21,.76,180,true);
    if(!e.bike)play(7320,.42,.31,2950,true);
    return
  }
  if(e.type==='throw'||e.type==='bounce'){
    const d=Math.hypot(p.x-e.o[0],p.z-e.o[2]),v=.23/(1+(d/12)**2);
    if(e.type==='throw'){
      engine.effect(e,self,game.third);
      play(395,v,.25,1210,true)
    }else{play(1100,v*.49,.083,354);play(2360,v,.08,540,true)}
    return
  }
  if(e.type==='tersla'&&(e.id!==self||e.seq!==electricSeq))powerUp(e);
  if(e.type==='hit'&&e.electric&&(e.id===self||e.owner===self)){
    play(3410,.08,.13,810,true);play(e.slowPct===50?1400:1040,.068,.12,650)
  }
  if(e.type==='spring'&&(e.id!==self||springSeq!==e.seq))launchCue(e);
  if(e.type==='refresh'&&e.tool===4){
    if(e.id===self){
      renewed=time+1.3;announce('DOUBLE KO   /   TERSLA REFRESHED',1.3);
      play(710,.17,.23,1280);play(1190,.16,.25,1630,false,master,.105)
    }
    const player=game.people.find(q=>q.id===e.id);
    if(player)engine.effect({type:'tersla',id:e.id,o:[player.x,player.y,player.z]},self,game.third)
  }
  if(e.type==='refresh'&&e.tool===3&&e.id===self){
    refill=time+1.32;
    announce(e.banked?'AIR KO   /   +1 SPRINGBOARD STORED':
      e.bank?'SPRINGBOARD   /   BOTH CHARGES READY':'KO   /   SPRINGBOARD READY',1.32);
    play(880,.14,.18,960,false,master,.075);
    if(e.banked)play(1280,.12,.27,1460,false,master,.16)
  }
  if(e.type==='impact'||e.type==='scatter'||e.type==='armor'||e.type==='hit'||e.type==='ko'){
    engine.effect(e,self,game.third);
    if((e.type==='impact'||e.type==='scatter')&&e.o&&e.speed>4){
      const d=Math.hypot(p.x-e.o[0],p.z-e.o[2]),vol=Math.min(.86,e.speed/36)/(1+(d/13)**2);
      play(114,vol,.36,28);play(3150,vol*.7,.42,143,true);
      if(e.speed>16)play(6080,vol*.37,.32,1600,true,master,.06)
    }
  }
  if(e.type==='hit'&&e.id===self){
    if(e.cause==='slide'){
      damage=Math.max(damage,time+.18);play(1050,.09,.21,290,true)
    }else{
      damage=time+.54;play(88,.29,.17,40);
      if(e.cause==='cabin')announce('CRASH   /   −'+e.n+' HP',1.05);
      if(e.cause==='landing')play(320,.29,.25,72,true)
    }
    const source=game.people.find(q=>q.id===e.owner);
    incoming=source&&source!==p?Math.atan2(source.x-p.x,p.z-source.z):null
  }
  if(e.owner===self&&(e.type==='armor'||((e.type==='hit'||e.type==='blocked')&&e.id!==self)))impactCue(e);
  if(e.type==='ko'){
    feed.unshift([e.killer+'   ›   '+e.victim,time+4.2]);
    if(e.owner===self&&e.id!==self&&time>=renewed){announce('ELIMINATED   /   '+e.victim.toUpperCase());play(520,.2,.21,1220)}
  }
  if(e.type==='grab'&&e.id===self){play(490,.17,.15,1100);announce(gear[e.gun][0].toUpperCase()+'  /  '+delivery(e.gun))}
  if(e.type==='refill'&&e.id===self){
    announce('+'+e.added+(e.added===1?' GRENADE':' GRENADES')+'   ·   '+e.total+' / 3',1.25);
    play(660,.16,.11,1020);play(980,.14,.18,1480,false,master,.073)
  }
  if(e.type==='spawn'&&e.id===self){yaw=p.a;pitch=0;queue=[];pointerAim.reset();resetFeedback()}
  if(e.type==='fire'||e.type==='boom'){
    // The serial is per life. Never suppress server traces or impact cues.
    if(e.id===self&&e.type==='fire'&&predicted.get(e.serial)?.gun===e.gun){
      predicted.delete(e.serial);
      engine.effect({...e,confirmed:true},self,game.third);return
    }
    engine.effect(e,self,game.third);
    report(e)
  }
}
function predictFire(p,c,reconciled=false){
  if(predicted.get(p.fired)?.gun===p.gun)return;
  const e={type:'fire',predicted:true,reconciled,id:self,serial:p.fired,seq:c.seq,gun:p.gun,
    electric:p.tersla>0,delivery:delivery(p.gun),o:[p.x,eye(p),p.z],ends:[],surfaces:[]};
  predicted.set(p.fired,{gun:p.gun,time});
  engine.effect(e,self,game.third);
  report(e,ac?reports.delay(e,ac.currentTime):0)
}
function predict(p,c,live=false){
  if(p.down)return;
  const pressed=c.k&~p.last,loading=p.load,gun=p.gun;
  motion(p,c,w,game.vehicles,live?q=>{
    springSeq=c.seq;launchCue({type:'spring',id:self,seq:c.seq,o:[q.x,q.y,q.z],velocity:[q.vx,q.vy,q.vz]})
  }:undefined,live?q=>{
    electricSeq=c.seq;powerUp({type:'tersla',id:self,seq:c.seq,o:[q.x,q.y,q.z]})
  }:undefined);
  if(!modern){aimStep(p,c.k);return}
  const shot=combatStep(p,c.k,pressed,undefined,undefined,live?shells.seat:undefined);
  if(!live)return shot;
  if(!(c.k&K.FIRE)||(pressed&K.FIRE)||gun!==p.gun||p.car>=0||p.tumble)reports.reset();
  if(p.car>=0||p.tumble)return;
  if(shot)predictFire(p,c);
  else if(gun!==p.gun){
    play(1400,.17,.12,450,true);play(4100,.12,.083,700,true,master,.081)
  }else if(!loading&&p.load){
    play(2380,.19,.23,230,true);play(425,.07,.1,138)
  }else if(gun!==6&&loading===1&&!p.load){
    play(1290,.28,.15,330,true);play(3850,.12,.06,650,true,master,.045)
  }
}
let previousRank='',previousFeed='';
function scoreboard(){
  const sorted=[...game.people].sort((a,b)=>b.kills-a.kills||a.deaths-b.deaths);
  rank=sorted.indexOf(game.me)+1;
  const label='<b>#'+rank+'</b> &nbsp; / &nbsp; '+sorted.length+' &nbsp; &nbsp; '+game.me.kills+' KO &nbsp; '+game.me.deaths+' D';
  if(label!==previousRank){$('rank').innerHTML=label;previousRank=label}
  const panel=$('score');
  if(panel.hidden)return;
  // Tab keeps the pointer captured. Fit a busy room into two ranked columns
  // on shorter screens so the local row remains visible without scrolling.
  const rowHeight=innerHeight<=640||innerWidth<=920?28:34;
  const split=innerWidth>=680&&108+rowHeight*sorted.length>innerHeight*.9;
  panel.classList.toggle('columns',split);
  panel.innerHTML='<h2>PORT SOL &nbsp; / &nbsp; DEATHMATCH</h2>';
  const count=split?Math.ceil(sorted.length/2):sorted.length;
  sorted.forEach((q,i)=>{
    if(i%count===0){
      const table=document.createElement('table');
      table.innerHTML='<thead><tr><th>#</th><th>PLAYER</th><th>KO</th><th>D</th></tr></thead>';
      panel.appendChild(table)
    }
    const row=panel.lastElementChild.insertRow();if(q.id===self)row.className='self';
    for(let v of [i+1,q.name,q.kills,q.deaths])row.insertCell().textContent=v
  })
}
function state(s){
  if(game.me&&s.tick<game.tick)return;
  w.covers=s.covers;
  if(s.knocked)w.knocked=new Map(s.knocked);
  receiveTraffic(game.vehicles,s);
  game.people=s.people;game.missing=s.missing;game.shots=s.shots;game.frags=s.frags||[];
  let p=s.people.find(o=>o.id===self);
  if(!p)return;
  const before=game.me,first=!before;
  if(first){net=new MotionBuffer();presented=null;viewTick=s.tick;debt=0}
  net.record(s,game.vehicles,performance.now());
  if(first){yaw=p.a;pitch=p.p;pointerAim.reset();resetFeedback();feed=[]}
  game.tick=s.tick;modern=Number.isSafeInteger(p.fired);
  if(p.down||p.car>=0||p.tumble)clearCrouch();
  if(wasCar!==p.car&&p.car>=0){yaw=game.vehicles[p.car].a;pitch=-.15}
  wasCar=p.car;
  game.me=p;
  for(let e of s.events)effect(e);
  for(const [serial,fx] of predicted)if(serial<=p.fired||time-fx.time>.6)predicted.delete(serial);
  if(mobile){
    // Time to receive authoritative input confirmation, including simulation
    // and snapshot scheduling. This is deliberately not labeled network ping.
    const ack=queue.find(c=>c.seq===p.seq);
    if(first)replyMs=0;
    if(ack){
      const elapsed=performance.now()-ack.sent;
      replyMs=replyMs ? .8*replyMs+.2*elapsed : elapsed
    }
  }
  queue=queue.filter(c=>c.seq>p.seq);
  const recovered=replayInput(before,p,queue,predict);
  pointerBlend();
  if(recovered&&!paused)predictFire(p,recovered,true);
  p.a=yaw;p.p=pitch;
  net.reconcile(before,p);
  scoreboard();
  if(first){
    running=true;paused=false;$('hud').hidden=false;$('lobby').hidden=true;$('pause').hidden=true;
    last=performance.now();pad.show(touch);
    if(!touch&&!document.pointerLockElement)menu(true);
    else desktop.active(!touch)
  }
}
const pad=touchPad({
  aimChanged(on){touchAiming=on;if(touch)pointerBlend()},
  turn(dx,dy,width){
    const p=game.me;
    if(!p||!running||paused)return;
    const friction=$('assist').checked?touchFriction(p,w,presented?.people||game.people,presented?.vehicles||game.vehicles,yaw,pitch):1;
    const gain=Number($('swipe').value)*friction*(1-pointerBlend()*(p.gun===8?.68:.38))*3.6/clamp(width,490,1000);
    yaw=wrap(yaw+dx*gain);pitch=clamp(pitch-dy*gain,-1.46,1.46);
  },
  pause:()=>menu(true),view:()=>{game.third=!game.third},score:on=>{$('score').hidden=!on}
});
function mousePlay(){
  canvas.requestPointerLock()?.catch(()=>{if(running&&!document.pointerLockElement)menu(true)});
  desktop.request($('protectKeys').checked)
}
function menu(visible){
  clearCrouch();heldShift.clear();
  paused=visible;$('pause').hidden=!visible;mask=pulses=0;$('score').hidden=true;
  renderInfo();
  $('playing').hidden=!running;$('resume').textContent=running?'RESUME':'BACK';
  $('invitebox').hidden=!running||!invite;$('invitelink').value=invite;
  pad.show(touch&&running&&!visible);
  if(!visible&&running&&!touch&&!document.pointerLockElement)mousePlay();
  desktop.active(!visible&&running&&!touch&&document.pointerLockElement===canvas);
  if(!visible&&running&&touch)ac?.resume();
  save()
}
$('help').onclick=()=>menu(true);$('resume').onclick=()=>menu(false);
async function copyInvite(button,label){
  if(!invite)return;
  let ok=false;
  try{await navigator.clipboard.writeText(invite);ok=true}catch{
    if(button===$('share')){
      $('invitelink').select();
      try{ok=document.execCommand('copy')}catch{}
    }else{window.prompt('Copy this match link',invite);return}
  }
  button.textContent=ok?'COPIED':'CTRL + C';
  setTimeout(()=>button.textContent=label,1800)
}
$('copyInvite').onclick=()=>copyInvite($('copyInvite'),'COPY INVITE LINK');
$('share').onclick=()=>copyInvite($('share'),'COPY LINK');
document.addEventListener('pointerlockchange',()=>{if(running&&!touch)menu(!document.pointerLockElement)});
$('entry').onsubmit=e=>{
  e.preventDefault();if(!ready||running)return;
  audio();save();springSeq=electricSeq=-1;refill=renewed=0;$('go').disabled=true;$('status').textContent='Connecting…';
  if(!touch)mousePlay();
  socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/play');
  socket.onopen=()=>socket.send(JSON.stringify({type:'join',version:1,sync:2,flow:1,room:$('room').value.trim(),name:$('handle').value,tool:Number($('tool').value),lookId}));
  socket.onmessage=e=>{
    const v=JSON.parse(e.data);
    if(v.type==='hello'){self=v.id;analog=!!v.steering;invite=v.invite||(location.hostname!=='127.0.0.1'?location.href:'')}
    else state(v)
  };
  socket.onclose=e=>{
    desktop.active(false);desktop.exit();
    clearCrouch();heldShift.clear();
    running=false;paused=false;pad.show(false);document.exitPointerLock?.();game.me=null;game.people=[];queue=[];mask=pulses=seq=0;wasCar=-1;
    $('lobby').hidden=false;$('hud').hidden=true;$('pause').hidden=true;$('go').disabled=false;
    $('status').textContent=e.reason||'Match closed. Rejoin with the latest host link.';
    motor?.(null);
    document.querySelectorAll('.room').forEach(o=>o.hidden=false)
  }
};
const keys={KeyW:1,KeyS:2,KeyA:4,KeyD:8,Space:32,KeyE:512,KeyR:1024,KeyQ:2048,KeyF:4096,KeyG:K.GRENADE};
const heldCrouch=new Set(),heldShift=new Set();
let crouchToggle=false;
function cancelToggle(){
  crouchToggle=false;
  if(!heldCrouch.size){mask&=~K.DUCK;pulses&=~K.DUCK}
}
function clearCrouch(){heldCrouch.clear();cancelToggle()}
function crouchInput(e,down){
  if(e.code==='ShiftLeft'||e.code==='ShiftRight'){
    if(!running||paused)return true;
    e.preventDefault();
    if(down){
      heldShift.add(e.code);
      if(!e.repeat||crouchToggle)cancelToggle();
      if(!(mask&K.RUN))button(K.RUN,true)
    }else{
      heldShift.delete(e.code);
      if(!heldShift.size)button(K.RUN,false)
    }
    return true
  }
  if(e.code!=='KeyC'&&e.code!=='KeyZ'&&e.code!=='ControlLeft'&&e.code!=='ControlRight')return false;
  if(!running||paused||game.me?.down||game.me?.car>=0)return true;
  e.preventDefault();
  if(e.repeat)return true;
  if(e.code==='KeyC'){
    if(!down)return true;
    if(heldShift.size||e.shiftKey){
      // Preserve a sprint slide without leaving crouch on when it ends.
      const p=game.me;
      if(p&&Math.hypot(p.vx,p.vz)>5.5*(1-(p.slowPct||0)/100))pulses|=K.DUCK;
      return true
    }
    crouchToggle=!crouchToggle
  }else if(down)heldCrouch.add(e.code);
  else heldCrouch.delete(e.code);
  const active=crouchToggle||heldCrouch.size>0;
  if(active!==!!(mask&K.DUCK))button(K.DUCK,active);
  return true
}
function button(bit,on){
  if(on){pulses|=bit;mask|=bit}else mask&=~bit;
  if(bit===K.AIM)pointerBlend()
}
addEventListener('keydown',e=>{
  if(picker.open)return;
  if(!running){
    if(!paused&&ready&&!['INPUT','SELECT'].includes(document.activeElement.tagName)){
      if(e.code==='ArrowLeft')showroom(-1);
      if(e.code==='ArrowRight')showroom(1)
    }
    if(e.code==='KeyH'&&document.activeElement.tagName!=='INPUT')menu(!paused);
    if(e.code==='Escape')menu(false);
    return
  }
  if(touch&&e.code==='Escape'){menu(!paused);return}
  if(paused||crouchInput(e,true))return;
  if(e.code==='Tab'||keys[e.code])e.preventDefault();
  if(e.repeat)return;
  if(e.code==='KeyG'&&game.me?.grenades===0&&!game.me.down)announce('NO FRAGS   ·   FIND A GOLD +',1.1);
  if(e.code==='Tab'){$('score').hidden=false;scoreboard()}
  if(e.code==='KeyV')game.third=!game.third;
  if(keys[e.code])button(keys[e.code],true)
});
addEventListener('keyup',e=>{if(crouchInput(e,false))return;if(e.code==='Tab')$('score').hidden=true;if(keys[e.code])button(keys[e.code],false)});
function releaseInputs(){clearCrouch();heldShift.clear();mask=0;pulses=K.CANCEL;pad.reset();pointerAim.reset()}
addEventListener('blur',releaseInputs);
addEventListener('resize',()=>{if(touch&&running)releaseInputs()});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&touch&&running){releaseInputs();menu(true)}
});
addEventListener('contextmenu',e=>e.preventDefault());
for(let type of ['mousedown','mouseup'])addEventListener(type,e=>{
  if(!touch&&running&&!paused&&(e.button===0||e.button===2))button(e.button===0?K.FIRE:K.AIM,type==='mousedown')
});
addEventListener('mousemove',e=>{
  if(touch||!running||paused||!document.pointerLockElement)return;
  const inputAds=pointerBlend();
  const sensitivity=mouseGain(game.me.gun,inputAds,Number($('sens').value));
  yaw=wrap(yaw+e.movementX*sensitivity);pitch=clamp(pitch-e.movementY*sensitivity,-1.46,1.46)
});
const radar=$('radar').getContext('2d');
// The map doesn't need a 120 Hz layout or a new spatial query each frame.
const radarBlocks=w.solids.filter(b=>b.h>4&&b.r-b.l>5);
let mapTime=0;
function minimap(p){
  if(mobile&&time<mapTime)return;
  mapTime=time+1/24;
  const c=radar;
  c.fillStyle='#101e30e8';c.fillRect(0,0,162,162);c.save();c.translate(81,81);c.rotate(-yaw);
  c.scale(.77,.77);c.translate(-p.x,-p.z);
  c.fillStyle='#657386';
  for(let i=-1;i<=1;i++){
    c.fillRect(Math.round(p.x/125)*125+i*125-10.5,p.z-155,21,310);
    c.fillRect(p.x-155,Math.round(p.z/125)*125+i*125-10.5,310,21)
  }
  c.fillStyle='#34445b';
  for(const b of radarBlocks)if(b.r>p.x-150&&b.l<p.x+150&&b.f>p.z-150&&b.t<p.z+150)c.fillRect(b.l,b.t,b.r-b.l,b.f-b.t);
  for(const v of w.venues){
    if(Math.abs(v.x-p.x)>145||Math.abs(v.z-p.z)>145)continue;
    c.fillStyle='#172738';c.fillRect(v.x-v.w/2,v.z-v.d/2,v.w,v.d);
    c.fillStyle='#'+v.tint;
    for(const b of v.parts){
      if(b.b>1.8||b.h<1)continue;
      c.globalAlpha=b.h<3?.45:.93;
      const width=Math.max(b.w,1.55),depth=Math.max(b.d,1.55);
      c.fillRect(b.x-width/2,b.z-depth/2,width,depth)
    }
    c.globalAlpha=1
  }
  c.fillStyle='#5fdcf5';
  for(let v of game.vehicles)if(!v.down&&!v.driver&&Math.abs(p.x-v.x)<120)c.fillRect(v.x-2.6,v.z-2.6,5,5);
  c.fillStyle='#fff6c4';for(let i=0;i<w.items.length;i++){
    let [x,z]=w.items[i];if(!game.missing[i]&&Math.abs(p.x-x)<120)c.fillRect(x-2,z-2,4,4)
  }
  for(let i=0;i<w.refills.length;i++){
    const [x,z]=w.refills[i];
    if(Math.abs(x-p.x)>112||Math.abs(z-p.z)>112||game.missing['frag'+i])continue;
    c.save();c.translate(x,z);c.rotate(yaw);
    c.fillStyle='#101820';c.fillRect(-6,-2.5,12,5);c.fillRect(-2.5,-6,5,12);
    c.fillStyle='#ffbf26';c.fillRect(-5,-1.5,10,3);c.fillRect(-1.5,-5,3,10);c.restore()
  }
  for(let q of game.people)if(!q.down&&q.id!==self){
    const r=Math.hypot(q.x-p.x,q.z-p.z),t=Math.min(1,96/r);
    c.beginPath();c.fillStyle='#ff5a44';c.arc(p.x+(q.x-p.x)*t,p.z+(q.z-p.z)*t,5.5,0,6.29);c.fill()
  }
  c.restore();c.fillStyle='#d4ff44';c.beginPath();c.moveTo(81,70);c.lineTo(88,90);c.lineTo(81,86);c.lineTo(74,90);c.fill()
}
function hud(){
  let p=game.me,g=gear[p.gun],car=game.vehicles[p.car],target=interactable(p,w,game.vehicles,game.missing),kind=p.tool;
  $('district').textContent=(p.y<4.4&&venueAt(w.venues,p.x,p.z)?.name)||district(p.x,p.z);
  if(feed.length)feed=feed.filter(r=>r[1]>time).slice(0,4);
  const lines=feed.map(r=>r[0]).join('\n');
  if(previousFeed!==lines){$('feed').innerText=lines;previousFeed=lines}
  $('nick').textContent=p.shield?'Protected':p.name;
  $('hp').textContent=Math.ceil(p.hp);$('bar').firstElementChild.style.width=p.hp*100/HP+'%';
  $('life').classList.toggle('critical',p.hp<=HP*.3);
  $('class').textContent=car?fleet[car.t][0]:g[0]+'  /  '+g[1];
  $('ballistics').hidden=!!car;
  $('delivery').textContent=delivery(p.gun);
  $('loadout').classList.toggle('projectile',!!g[11]);
  $('loadout').classList.toggle('low',!car&&!p.load&&p.ammo<=g[2]*.2);
  const flying=g[11]?game.shots.filter(s=>s.owner===self&&s.gun===p.gun).length:0;
  const aimingFrag=!!p.preparing;
  const count=p.grenades??0,frags=$('frags');
  frags.hidden=!!car||!!p.down;
  frags.className=aimingFrag?'primed':count?'':'empty';
  frags.children[1].textContent=aimingFrag?(p.underhand?'SHORT TOSS':'OVERHAND'):'FRAG';
  for(let i=0;i<3;i++)frags.children[i+2].classList.toggle('full',i<count);
  frags.lastElementChild.textContent=count;
  $('mode').textContent=p.load?(p.gun===6?'LOADING +1':'RELOADING'):flying?flying+' IN FLIGHT':fireMode(p.gun);
  const rounds=$('rounds');rounds.hidden=p.gun!==6||!!car;
  if(!rounds.hidden){
    for(let i=0;i<5;i++){
      const fill=i<p.ammo?1:i===p.ammo&&p.shell?1-p.shell/p.shellSpan:0;
      rounds.children[i].style.setProperty('--fill',100*fill+'%')
    }
  }
  $('ammo').textContent=car?Math.round(Math.hypot(car.s,car.drift)*3.6):p.load?'↻':p.ammo;
  $('clip').textContent=car?'km/h · '+(car.gear<0?'R':'D'+(car.gear||1)):p.load?(p.load/60).toFixed(1)+' s':' / '+g[2];
  const meter=$('charge');
  const electric=$('electric'),active=p.tersla>0&&!p.down,slow=p.slow>0&&!p.down;
  const timer=t=>(Math.ceil(t/6)/10).toFixed(1)+' s';
  const [buff,debuff]=electric.children;
  electric.hidden=!active&&!slow;buff.hidden=!active;debuff.hidden=!slow;
  if(active){
    buff.textContent='TERSLA BULLETS   /   '+timer(p.tersla);
    buff.dataset.progress=p.terslaRefreshed?'REFRESH USED':(p.terslaKills||0)+' / 2 KO TO REFRESH';
    buff.classList.toggle('renewed',time<renewed)
  }
  if(slow)debuff.textContent='SLOWED   '+p.slowPct+'%   /   '+timer(p.slow);
  meter.hidden=!car&&kind!==3&&kind!==4;
  if(car){
    meter.className='tach';
    meter.firstChild.style.transform='scaleX('+clamp(car.rpm||.13,0,1)+')';
    meter.firstChild.style.background=car.rpm>.87?'#ff764c':'#d4ff44';
    meter.firstChild.style.transformOrigin='left'
  }else if(!meter.hidden){
    meter.firstChild.style.background='';meter.firstChild.style.transformOrigin='';
    meter.firstChild.style.transform='scaleX('+clamp(active?p.tersla/TERSLA_ACTIVE:1-p.cool/(kind===4?TERSLA_COOLDOWN:SPRING_COOLDOWN),0,1)+')';
    meter.className=active?'energized':p.cool?'cooling':time<refill?'charged':'';
    meter.classList.toggle('spring',kind===3);
    meter.classList.toggle('banked',kind===3&&p.springBank>0)
  }
  const status=active?'ACTIVE':p.cool?timer(p.cool):kind===3&&p.springBank?'READY +1 STORED':'READY';
  const driving=car&&(touch?'':isBike(car.t)?'  •  SHIFT  WHEELIE  •  E  EXIT':'  •  SPACE  DRIFT  •  E  EXIT');
  $('reserve').textContent=car?(car.burn>0?'FIRE  '+timer(car.burn)+'   ·   E  EXIT NOW':('BODY '+Math.ceil(car.hp)+driving)):'F  '+abilities[kind].toUpperCase()+'  '+status+'   ·   Q  '+(p.second>=0?gear[p.second][0]:'—');
  $('prompt').hidden=(!target&&!aimingFrag)||!!p.down||!!car;
  if(aimingFrag)$('prompt').textContent='RELEASE G   ·   RMB SHORT   ·   Q CANCEL';
  else if(target){
    let [op,id]=target,c=game.vehicles[id];
    $('prompt').textContent='E   /   '+(op==='exit'?'Exit vehicle':op==='drive'?(c.auto?'Take ':'Drive ')+fleet[c.t][0]:'Pick up '+gear[w.items[id][3]][0]+'  ·  '+delivery(w.items[id][3]))
  }
  if(touch){
    pad.sync(p,car,target);
    $('reserve').textContent=car?(car.burn?'FIRE '+timer(car.burn)+' · EXIT NOW':'BODY '+Math.ceil(car.hp)):abilities[kind].toUpperCase()+' · '+status;
    if(aimingFrag)$('prompt').textContent='RELEASE TO THROW';
    else if(target)$('prompt').textContent=$('prompt').textContent.replace(/^E\s+\/\s+/,'').split('  ·  ')[0];
  }
  if(p.tumble){
    const t=p.tumble;
    $('class').textContent=t.phase==='air'?'EJECTED':t.phase==='slide'?'SLIDING':'GETTING UP';
    $('ammo').textContent=Math.round(Math.hypot(p.vx,p.vz)*3.6);
    $('clip').textContent='km/h';
    $('reserve').textContent=t.loss?'CRASH   /   −'+t.loss+' HP':'IMPACT';
    $('ballistics').hidden=frags.hidden=meter.hidden=rounds.hidden=true
  }else if(car&&!car.burn&&(car.engine>=45||car.frontWear>=45||car.rearWear>=45)){
    const issue=car.engine>=45?'ENGINE DAMAGE':car.frontWear>=45?'FRONT AXLE':'REAR AXLE';
    $('reserve').textContent='BODY '+car.hp+'   ·   '+issue
  }
  $('reticle').hidden=!!car||!!p.down||!!p.tumble;
  $('reticle').classList.toggle('projectile',!!g[11]||aimingFrag);
  $('reticle').classList.toggle('scatter',p.gun===3&&!aimingFrag);
  $('reticle').classList.toggle('precise',[4,8,9].includes(p.gun)&&!aimingFrag);
  $('reticle').classList.toggle('guided',aimingFrag||p.gun===6&&p.ads>.18);
  const focal=innerHeight*.5/Math.tan((engine.fov||74)*Math.PI/360);
  $('reticle').style.setProperty('--spread',clamp(4+focal*Math.tan(aimingFrag?0:cone(p)),6,innerHeight*.12)+'px');
  $('refresh').hidden=!p.load||!!p.down||!!car;
  if(p.load)$('refresh').firstElementChild.style.width=100*(1-(p.shell||p.load)/(p.shellSpan||p.loadSpan||g[4]))+'%';
  $('vignette').style.opacity=Math.max(0,(damage-time)*1.6);$('scope').style.opacity=p.gun===8&&p.ads>.8&&!car?'1':'0';
  $('bearing').hidden=incoming===null||damage<time||!!p.down;
  if(!$('bearing').hidden){
    $('bearing').style.transform='translate(-50%, -50%) rotate('+(incoming-yaw)+'rad)';
    $('bearing').style.opacity=Math.min(1,(damage-time)*5)
  }
  $('hit').hidden=!impact||time>hit;
  $('hit').className=$('amount').className=impact;
  $('amount').hidden=!impact||time>hit+.42;
  if(!$('amount').hidden){
    $('amount').textContent=impact==='blocked'?'PROTECTED':Math.max(1,Math.round(total))+(impact==='armor'?'  VEHICLE':impact==='critical'?'  CRIT':impact==='direct'?'  DIRECT':impact==='splash'?'  SPLASH':'');
    if(tagged)$('amount').textContent+='  ·  SLOW '+tagged+'%';
    $('amount').style.opacity=Math.min(1,(hit+.42-time)*6)
  }
  $('toast').textContent=time<message?banner:'';
  $('ko').hidden=!p.down;if(p.down)$('ko').textContent='RESPAWN   /   '+(p.down/60).toFixed(1);
  motor?.(car);
  minimap(p)
}
function update(){
  if(!running||!game.me||socket.readyState!==1)return;
  let p=game.me;
  const padKeys=touch&&!paused?pad.read():0;
  if(crouchToggle&&((padKeys|mask)&K.RUN))cancelToggle();
  const buttons=mask|pulses|padKeys;
  if(p.car>=0&&(buttons&K.AIM))manualLook=time+.32;
  if(p.car>=0&&time>=manualLook){
    const c=game.vehicles[p.car];
    // Look down the travel vector through a slide, then follow the
    // driver's steering out of it. A small dead zone lets the view settle.
    const pace=clamp(Math.abs(c.s)/35,0,1);
    const slip=c.s>1?Math.atan2(c.drift,c.s):0;
    const lead=clamp((c.yawRate||0)*.089,-.16,.16);
    const goal=c.a+clamp(slip*.48,-.55,.55)+lead;
    yaw=wrap(yaw+wrap(goal-yaw)*(.115+pace*.041));
    pitch+=(-.125+.037*pace-pitch)*.09
  }
  const cancel=p.preparing&&(buttons&(K.USE|K.SWAP));
  // Ignore the rest of this physical hold after cancelling. Repeats are
  // suppressed by keydown, so another throw needs a new press.
  if(cancel)mask&=~(K.GRENADE|K.USE|K.SWAP);
  const cmd={seq:++seq,k:paused||cancel?K.CANCEL:buttons,a:yaw,p:pitch};pulses=0;
  if(touch&&modern&&analog&&p.car>=0&&!paused)cmd.steer=pad.steering();
  const {x,y,z}=p;
  if(mobile)cmd.sent=performance.now();
  pendingInput(queue,cmd);predict(p,cmd,true);
  pointerBlend();
  net.moved(p,x,y,z);
  // The previous protocol ignores five-element frames entirely.
  const wire=[cmd.seq,cmd.k,cmd.a,cmd.p];
  if(modern)wire.push(viewTick);
  if(cmd.steer!==undefined)wire.push(cmd.steer);
  socket.send(JSON.stringify(wire));
}
function frame(now){
  if(mobile){
    if(!frameStart||now-last>500){frameStart=now;frames=0}
    if(now-frameStart>=1000){
      frameRate=Math.round(frames*1000/(now-frameStart));frames=0;frameStart=now;
      renderInfo()
    }
    frames++
  }
  const dt=Math.min(.1,Math.max(0,(now-last)/1000));last=now;time+=dt;debt+=dt;
  while(debt>=DT){update();debt-=DT}
  if(running){game.me.a=yaw;game.me.p=pitch;hud()}
  if(running){
    presented=net.draw(game,dt,debt/DT);
    viewTick=presented.viewTick;
  }
  engine.draw(running?presented:game,dt,time);
  requestAnimationFrame(frame)
}
try{
  const feedback=prepareFeedback($('vignette'),$('bearing'));
  engine=await renderCity(canvas,w,mobile,reloadSound);
  await feedback;
  engine.quality($('quality').value);ready=true;$('showcase').hidden=false;$('go').innerHTML='ENTER MATCH <span>→</span>';$('go').disabled=false;
  engine.lighting?.($('lighting').value);
  requestAnimationFrame(frame)
}catch(e){console.error(e);$('status').textContent='City failed to load. Check the link and connection, then retry in a browser with WebGL 2.'}

