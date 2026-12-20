import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matchKeys} from '../Match/public/match-keys.mjs';

function session({deny=false,unsupported=false,blockFullscreen=false}={}){
  const win=new EventTarget(),doc=new EventTarget(),canvas={},calls=[];
  const root={requestFullscreen:async()=>{
    if(blockFullscreen)throw Error('Fullscreen blocked');
    doc.fullscreenElement=root;
    doc.dispatchEvent(new Event('fullscreenchange'))
  }};
  const keyboard={
    async lock(keys){calls.push(keys);if(deny)throw Error('No permission')},
    unlock(){calls.push('unlock')}
  };
  Object.assign(doc,{fullscreenEnabled:true,documentElement:root,pointerLockElement:canvas,
    exitFullscreen:async()=>{doc.fullscreenElement=null;doc.dispatchEvent(new Event('fullscreenchange'))}});
  Object.assign(win,{document:doc,navigator:unsupported?{}:{keyboard}});
  const states=[];
  const keys=matchKeys(canvas,state=>states.push(state),win);
  function warns(){
    const event=new Event('beforeunload',{cancelable:true});
    Object.defineProperty(event,'returnValue',{value:false,writable:true});
    return !win.dispatchEvent(event)&&event.returnValue
  }
  return {doc,keys,calls,warns,state:()=>states.at(-1)}
}
const step=()=>new Promise(resolve=>setImmediate(resolve));

test('only gameplay keys are captured while the desktop match has focus',async()=>{
  const {keys,doc,calls,warns,state}=session();
  assert(!warns());keys.request(true);await step();
  assert.equal(calls.length,0);
  keys.active(true);await step();
  assert.deepEqual(calls,[['KeyW','KeyA','KeyS','KeyD','KeyR']]);
  assert.equal(state(),'locked');assert(warns());
  doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(calls.at(-1),'unlock');
  doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));await step();
  assert.equal(state(),'locked');
  keys.active(false);
  assert(!warns());assert.equal(calls.at(-1),'unlock');
  keys.exit();assert.equal(doc.fullscreenElement,null);
});

test('late keyboard lock results cannot re-enable protection after pause',async()=>{
  const {keys,state,warns,calls}=session();
  keys.request(true);keys.active(true);
  assert.equal(state(),'pending');
  keys.active(false);await step();
  assert(!warns());assert.equal(state(),'idle');assert.equal(calls.at(-1),'unlock')
});

test('windowed, unsupported, denied and blocked sessions still request a leave warning',async()=>{
  for(const opts of [{windowed:true},{unsupported:true},{deny:true},{blockFullscreen:true}]){
    const {keys,state,warns,calls}=session(opts);
    keys.request(!opts.windowed);keys.active(true);await step();
    assert.equal(state(),'fallback');assert(warns());
    if(!opts.deny)assert.deepEqual(calls,[]);
    keys.active(false);keys.exit();assert(!warns())
  }
});
