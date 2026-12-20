import {K,eye,traceShot,wrap} from './sim.mjs';
import {isBike} from './city.mjs';

// Eight motion directions use the existing input protocol. Only a long
// forward drag requests sprint, so a short drag still gives a walking pace.
export function stickBits(x,y,radius,vehicle=false){
  const n=Math.hypot(x,y);
  if(n<radius*.16)return 0;
  let bits=0;
  if(Math.abs(x)>n*.38)bits|=x<0?K.A:K.D;
  if(Math.abs(y)>n*.38)bits|=y<0?K.W:K.S;
  if(!vehicle&&y<-radius*.72)bits|=K.RUN;
  return bits;
}

// Slow a thumb swipe slightly near a visible torso.
// Never move a stationary crosshair or change the direction of a swipe.
export function touchFriction(player,world,people,cars,yaw,pitch){
  if(!player||player.down||player.tumble||player.car>=0||player.preparing)return 1;
  const o=[player.x,eye(player),player.z];
  let strength=0;
  for(const q of people){
    if(q.id===player.id||q.down||q.shield||q.car>=0)continue;
    const x=q.x-o[0],z=q.z-o[2],y=q.y+(q.slide?.62:q.duck?.83:1.2)-o[1];
    const d=Math.hypot(x,z),range=Math.hypot(d,y);
    if(range<1||range>38)continue;
    const cone=Math.min(.105,.047+.32/range);
    const error=Math.hypot(wrap(Math.atan2(x,-z)-yaw),Math.atan2(y,d)-pitch);
    if(error>=cone)continue;
    const hit=traceShot(world,people,cars,o,[x/range,y/range,z/range],range+.02,player.id);
    if(hit.target===q)strength=Math.max(strength,(1-(error/cone)**2)*(.18+.06*(player.ads||0)));
  }
  return 1-strength;
}

export function stickSteering(dx,radius){
  const u=Math.max(0,Math.min(1,(Math.abs(dx)/Math.max(radius,1)-.12)/.88));
  return Math.round(Math.sign(dx)*(.48*u+.52*u*u)*100)/100
}
const bits={fire:K.FIRE,jump:K.JUMP,slide:K.DUCK,special:K.SPECIAL,frag:K.GRENADE,
  reload:K.LOAD,swap:K.SWAP,use:K.USE,gas:K.W,brake:K.S,drift:K.JUMP,wheelie:K.RUN|K.W};

export function touchPad({turn,pause,view,score,aimChanged}){
  const pad=document.getElementById('touchPad'),stick=document.getElementById('stick');
  const key=name=>pad.querySelector('[data-key="'+name+'"]');
  const pointers=new Map();
  let vehicle=false,down=false,aim=false,walking=0,pressed=0;
  const held=role=>[...pointers.values()].some(p=>p.role===role);
  function toggleAim(value){
    if(aim!==value)aimChanged?.(value);
    aim=value;key('aim').setAttribute('aria-pressed',String(value));
  }
  function reset(){
    pointers.clear();walking=pressed=0;stick.hidden=true;
    toggleAim(false);score(false);
    for(const el of pad.querySelectorAll('.held'))el.classList.remove('held');
  }
  function move(e){
    const p=pointers.get(e.pointerId);
    if(!p)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(p.role==='move'){
      const r=stick.offsetWidth*.39;
      const scale=Math.min(1,r/Math.max(.01,Math.hypot(dx,dy)));
      walking=stickBits(dx,dy,r,vehicle);
      if(vehicle)p.steer=stickSteering(dx,r);
      stick.firstElementChild.style.transform='translate('+dx*scale+'px,'+dy*scale+'px)';
      stick.classList.toggle('sprint',!!(walking&K.RUN));
    }else if(['look','fire','frag'].includes(p.role)){
      p.x=e.clientX;p.y=e.clientY;
      if(dx||dy)turn(dx,dy,p.width);
    }
  }
  pad.addEventListener('pointerdown',e=>{
    if(pad.hidden||e.button!==0)return;
    e.preventDefault();
    const el=e.target.closest('[data-key]');
    // Mobile browsers can include offscreen content in innerWidth. Use the
    // fixed pad itself for the split and keep the gain stable for this drag.
    const width=pad.clientWidth;
    const role=el?.dataset.key||(e.clientX<width*.5?'move':'look');
    if(role==='pause'){pause();return}
    if(role==='view'){view();return}
    if(role==='aim'){toggleAim(!aim);return}
    if(held(role))return;
    pad.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{role,el,x:e.clientX,y:e.clientY,width});
    el?.classList.add('held');
    pressed|=bits[role]||0;
    if(role==='scores')score(true);
    if(role==='move'){
      stick.hidden=false;
      stick.style.left=e.clientX+'px';stick.style.top=e.clientY+'px';
      move(e);
    }
    pad.dataset.learned='yes';
  });
  pad.addEventListener('pointermove',move);
  function release(e){
    const p=pointers.get(e.pointerId);
    if(!p)return;
    pointers.delete(e.pointerId);
    p.el?.classList.remove('held');
    if(p.role==='move'){walking=0;stick.hidden=true}
    if(p.role==='scores')score(false);
    if(p.role==='frag'&&e.type!=='pointerup')pressed=K.CANCEL;
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(type,release);
  function read(){
    let k=walking|pressed|(aim?K.AIM:0);
    pressed=0;
    for(const {role} of pointers.values())k|=bits[role]||0;
    if(vehicle&&held('look'))k|=K.AIM;
    if(k&K.CANCEL)return K.CANCEL;
    if(vehicle&&k&K.S)k&=~K.W;
    return k;
  }
  const use=key('use'),frag=key('frag'),special=key('special'),swap=key('swap');
  function label(el,value){if(el.textContent!==value)el.textContent=value}
  function sync(p,car,target){
    if(vehicle!==!!car||down!==!!(p.down||p.tumble)){
      reset();vehicle=!!car;down=!!(p.down||p.tumble);
      pad.classList.toggle('driving',vehicle);pad.classList.toggle('down',down);
    }
    use.hidden=!(car||target||p.preparing);
    key('wheelie').hidden=!car||!isBike(car.t);
    label(use,car?'EXIT':p.preparing?'CANCEL':target?.[0]==='drive'?'DRIVE':'TAKE');
    label(frag,'FRAG '+(p.grenades??0));
    label(special,p.cool?(Math.ceil(p.cool/6)/10).toFixed(1):p.springBank?'SKILL +1':'SKILL');
    special.classList.toggle('ready',!p.cool);
    label(swap,p.preparing?'CANCEL':'SWAP');
    swap.hidden=p.second<0&&!p.preparing;
  }
  function steering(){
    for(const p of pointers.values())if(p.role==='move')return p.steer
  }
  return {read,sync,reset,steering,show(visible){pad.hidden=!visible;if(!visible)reset()}};
}
