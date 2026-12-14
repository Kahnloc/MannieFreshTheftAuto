// Exercise actual Fullscreen / Keyboard Lock APIs, server input and Chrome's
// native leave-page confirmation. Playwright key events test the app bindings,
// not the routing of hardware shortcuts by the Windows desktop.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
  const {host}=await import('../Match/server.mjs');
  const {K}=await import('../Match/public/sim.mjs');
  const s=await host({port:0,bots:0});
  let browser;
  try{
    fs.mkdirSync('.work',{recursive:true});
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
    // Use a script-opened test window. In headless Chrome 158 the automation
    // close command can skip beforeunload even with runBeforeUnload enabled.
    const parent=await browser.newPage({viewport:{width:1366,height:768}}),errors=[];
    const popup=parent.waitForEvent('popup');
    await parent.evaluate(url=>{window.open(url)},s.url);
    const p=await popup;
    p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,250))});
    p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,150))});
    await p.locator('#go:enabled').waitFor({timeout:125000});
    const snapshot=async name=>p.screenshot({path:'.work/shortcut-'+name+'.jpg',quality:86});
    await snapshot('lobby');
    const status=()=>p.evaluate(()=>({full:!!document.fullscreenElement,pointer:!!document.pointerLockElement,
      keys:document.querySelector('#hud').dataset.keys,menu:!document.querySelector('#pause').hidden}));
    const waitFor=async(fn,desc)=>{
      const stop=Date.now()+8000;
      while(!fn()&&Date.now()<stop)await p.waitForTimeout(40);
      assert(fn(),desc)
    };
    const locked=async()=>{
      try{await p.locator('#hud[data-keys=locked]').waitFor({state:'visible',timeout:12000})}
      catch(e){console.log('Capture state',await status());throw e}
      const state=await status();
      assert(state.full&&state.pointer&&!state.menu);
    };
    await p.locator('#go').click();await locked();
    console.log('Fullscreen, pointer and keyboard locks acquired in Chrome.');
    const [me]=s.game.people.values();
    for(const shift of [false,true]){
      await p.keyboard.down('ControlLeft');
      if(shift)await p.keyboard.down('ShiftRight');
      await p.keyboard.down('w');
      await waitFor(()=>me.duck&&(me.last&K.W)&&!!(me.last&K.RUN)===shift,'Ctrl + forward');
      await p.keyboard.up('w');await p.keyboard.up('ControlLeft');
      if(shift)await p.keyboard.up('ShiftRight');
      await waitFor(()=>!me.duck&&!(me.last&K.W),'release');
      assert(!p.isClosed());await locked()
    }
    const pause=async()=>{
      await p.evaluate(()=>document.exitPointerLock());
      await p.locator('#pause').waitFor({state:'visible'});
      assert.equal((await status()).keys,'idle')
    };
    await pause();await snapshot('menu');
    await p.locator('#resume').click();await locked();
    console.log('Both chords, pause and resume kept the same session.');
    await pause();await p.locator('#protectKeys').uncheck();
    await p.waitForFunction(()=>!document.fullscreenElement);
    await p.locator('#resume').click();
    await p.locator('#keyWarning').waitFor({state:'visible'});
    await snapshot('windowed');
    await p.keyboard.down('z');await p.keyboard.down('w');
    await waitFor(()=>me.duck&&(me.last&K.W),'windowed crouch and move');
    await p.keyboard.up('z');await p.keyboard.up('w');
    await waitFor(()=>!me.duck,'windowed release');
    const [dialog]=await Promise.all([p.waitForEvent('dialog',{timeout:10000}),p.evaluate(()=>setTimeout(()=>window.close(),100))]);
    assert.equal(dialog.type(),'beforeunload');await dialog.dismiss();
    assert(!p.isClosed());assert.equal(s.game.people.get(me.id),me);
    console.log('Windowed Z + W passed. Chrome showed a leave warning and cancelling kept the same player.');
    if(!(await status()).menu)await pause();
    await p.locator('#protectKeys').check();
    await p.locator('#resume').click();await locked();await pause();
    assert.deepEqual(errors,[]);
    p.once('dialog',async d=>{errors.push('unexpected '+d.type());await d.accept()});
    await Promise.all([p.waitForEvent('close',{timeout:8000}),p.evaluate(()=>setTimeout(()=>window.close(),100))]);
    assert.deepEqual(errors,[]);
    console.log('Protection restored and deliberate close from menu passed.')
  }finally{await browser?.close();s.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
