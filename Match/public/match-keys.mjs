// Chrome reserves Ctrl+W, Ctrl+Shift+W and Ctrl+R before DOM keydown.
// A page may request those keys only during game-initiated fullscreen.
// Keep Esc and system shortcuts available. Never lock the entire keyboard.
const gameKeys=['KeyW','KeyA','KeyS','KeyD','KeyR'];

export function matchKeys(canvas,showState,win=window){
  const doc=win.document,root=doc.documentElement,kb=win.navigator.keyboard;
  const supported=!!(doc.fullscreenEnabled&&root.requestFullscreen&&kb?.lock&&kb?.unlock);
  let playing=false,requested=false,owned=false,phase='idle',generation=0;
  function warn(e){
    e.preventDefault();
    e.returnValue=true;
  }
  function sync(){
    const needed=playing&&requested&&doc.fullscreenElement===root&&doc.pointerLockElement===canvas&&!doc.hidden;
    if(!needed){
      if(phase!=='idle'){
        ++generation;
        if(phase!=='denied')kb.unlock();
        phase='idle'
      }
      showState(playing?'fallback':'idle');
      return
    }
    if(phase!=='idle')return;
    const ticket=++generation;
    phase='pending';
    showState('pending');
    async function lock(){
      try{
        await kb.lock(gameKeys);
        if(ticket!==generation)return;
        phase='locked'
      }catch{
        if(ticket!==generation)return;
        phase='denied'
      }
      showState(phase==='locked'?'locked':'fallback')
    }
    lock()
  }
  function active(value){
    // Only warn about losing a live keyboard session. Esc opens the menu
    // and disables the warning so the user can leave normally.
    if(playing!==value){
      playing=value;
      if(playing)win.addEventListener('beforeunload',warn);
      else win.removeEventListener('beforeunload',warn)
    }
    sync()
  }
  function exit(){
    requested=false;
    sync();
    if(owned&&doc.fullscreenElement===root)doc.exitFullscreen().catch(()=>{});
    owned=false
  }
  function request(prefer){
    if(!supported||!prefer){exit();return}
    requested=true;
    if(!doc.fullscreenElement){
      owned=true;
      // Invoke directly in the join/resume gesture. The pointer request
      // must have been issued first because fullscreen consumes activation.
      root.requestFullscreen().then(()=>{
        if(!requested&&doc.fullscreenElement===root)doc.exitFullscreen().catch(()=>{});
        sync()
      },()=>{owned=false;sync()})
    }else sync()
  }
  doc.addEventListener('fullscreenchange',sync);
  doc.addEventListener('visibilitychange',sync);
  return {supported,request,active,exit}
}
