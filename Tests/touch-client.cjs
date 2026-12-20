// Defaults to localhost. --internet uses a temporary tunnel for the two guests.
const {chromium,webkit,devices}=require('playwright');
const assert=require('node:assert/strict');
const pin=async(page,selector)=>{
  const b=await page.locator(selector).boundingBox();
  assert(b&&b.y>=0&&b.x>=0&&b.y+b.height<=page.viewportSize().height+1,selector+' outside viewport '+JSON.stringify(b));
  return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)}
};
const wait=async (page,test,msg)=>{
  for(let i=0;i<120;i++){if(test())return;await page.waitForTimeout(50)}
  throw Error(msg);
};
(async()=>{
  const path=require('node:path'),{pathToFileURL}=require('node:url');
  const root=path.resolve(process.env.TEST_MATCH||'Match');
  const {host}=await import(pathToFileURL(path.join(root,'server.mjs')));
  const {startOnline}=await import(pathToFileURL(path.join(root,'online.mjs')));
  const session=process.argv.includes('--internet')?await startOnline():null;
  const s=session?.match||await host({port:0,bots:0});
  const errors=[];
  let chrome,safari;
  try{
    chrome=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
    safari=await webkit.launch();
    const pages=[];
    async function enter(browser,device,width,height,name,mobile){
      const page=await browser.newPage({...device,viewport:{width,height},deviceScaleFactor:name==='Fold'?2.5:1,isMobile:mobile,hasTouch:mobile});
      pages.push(page);
      page.on('pageerror',e=>{errors.push(e.message);console.log(name,'error',e.message.slice(0,220))});
      page.on('console',m=>{if(m.type()==='error'&&errors.length<6){console.log(name,m.text().slice(0,320));errors.push(m.text().slice(0,150))}});
      page.on('response',r=>{if(r.status()>=400)console.log('missing',r.url().slice(-45))});
      await page.goto(mobile&&session?s.invite:s.url,{waitUntil:'commit',timeout:60000});
      await page.waitForFunction(()=>document.getElementById('go')?.disabled===false||document.getElementById('status')?.textContent.length>0,null,{timeout:135000});
      const message=await page.locator('#status').textContent();
      assert(!message,message);
      assert.equal(await page.locator('#touchMode').getAttribute('aria-pressed'),String(mobile));
      assert.equal(await page.locator('#quality').inputValue(),mobile?'auto':'high');
      await page.locator('#handle').fill(name);
      await page.locator('#handle').blur();
      await page.waitForTimeout(600);
      if(name==='Fold'){
        for(const [w,h] of [[390,738],[729,796],[842,367]]){
          await page.setViewportSize({width:w,height:h});
          await page.waitForTimeout(450);
          await page.waitForFunction(([w,h])=>{
            const c=document.getElementById('scene');
            return c.width>=1.6*w&&c.height>=1.6*h&&Math.abs(c.width/c.height-w/h)<.01
          },[w,h],{timeout:15000});
          await pin(page,'#go');
          await page.screenshot({path:'.work/menu-'+w+'.jpg',quality:88});
          await pin(page,'#chooseLook');
          await page.locator('#chooseLook').tap();
          await pin(page,'#castGrid button:last-child');
          await page.screenshot({path:'.work/picker-'+w+'.jpg',quality:88});
          await page.locator('#castGrid button:last-child').tap();
          assert.equal(await page.locator('#chooseLook span').textContent(),'Noa');
        }
      }
      await page.screenshot({path:'.work/'+name+'-start.jpg',quality:88});
      await pin(page,'#go');
      if(mobile)await page.locator('#go').tap();else await page.locator('#go').click();
      await page.locator('#hud').waitFor({state:'visible',timeout:18000});
      if(name==='Fold')assert.equal([...s.game.people.values()].find(q=>q.name===name).lookId,5);
      if(mobile)await page.locator('#touchPad').waitFor({state:'visible',timeout:5000});
      if(mobile){
        await page.locator('[data-key=pause]').tap();
        await page.locator('#pause').waitFor({state:'visible'});
        await pin(page,'#lighting');
        assert.equal(await page.locator('#lighting').inputValue(),'day');
        await page.selectOption('#lighting',name==='Fold'?'night':'dusk');
        await page.locator('#resume').tap();
        await page.locator('#touchPad').waitFor({state:'visible',timeout:5000});
      }
      console.log('Entered',name);
      return page;
    }
    const fold=await enter(chrome,devices['Pixel 7'],842,367,'Fold',true);
    const iphone=await enter(safari,devices['iPhone 15'],812,342,'iPhone',true);
    const pc=await enter(chrome,{},1280,720,'Desktop',false);
    assert.equal(s.game.people.size,3);
    await iphone.bringToFront();
    await iphone.screenshot({path:'.work/iPhone-live.jpg',quality:87});
    await iphone.locator('[data-key=pause]').tap();
    await iphone.locator('#renderInfo').waitFor({state:'visible'});
    assert.match(await iphone.locator('#renderInfo').textContent(),/\d+ × \d+/);
    await iphone.screenshot({path:'.work/iPhone-pause.jpg',quality:87});
    await iphone.locator('#assist').uncheck();
    await iphone.locator('#resume').tap();
    const ios=[...s.game.people.values()].find(q=>q.name==='iPhone');
    await iphone.locator('[data-key=jump]').tap();
    await wait(iphone,()=>ios.y>0,'WebKit touch jump');
    await fold.bringToFront();
    await fold.locator('[data-key=fire]').waitFor({state:'visible'});
    const cdp=await fold.context().newCDPSession(fold);
    const fingers=new Map();
    async function touch(id,x,y){
      const type=x===null?'touchEnd':fingers.has(id)?'touchMove':'touchStart';
      if(x===null)fingers.delete(id);else fingers.set(id,{id,x,y});
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:[...fingers.values()]});
    }
    const me=[...s.game.people.values()].find(q=>q.name==='Fold');
    const x=me.x,z=me.z,a=me.a;
    // A player just outside the camera can project a label far beyond the
    // right edge. That must not expand the viewport or move the thumb split.
    const widths=await fold.evaluate(()=>{
      const label=document.createElement('div');
      label.id='outside-camera';label.className='enemy';label.style.left='150%';
      document.querySelector('#opponents').append(label);
      return [innerWidth,document.querySelector('#touchPad').clientWidth];
    });
    assert.deepEqual(widths,[842,842],'offscreen player labels must stay clipped');
    await touch(1,155,244);await touch(2,540,150);
    // Interleave drag samples across frames, as two thumbs moving together do.
    for(let i=1;i<=4;i++){
      await touch(1,155,244-19*i);await touch(2,540+17*i,150-i);
      await fold.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
    }
    try{
      await wait(fold,()=>Math.hypot(me.x-x,me.z-z)>.16&&Math.abs(me.a-a)>.08,'two thumb gesture failed');
    }catch(error){
      console.log('Gesture deltas',me.x-x,me.z-z,me.a-a,'hp',me.hp);
      await fold.screenshot({path:'.work/gesture-failure.jpg'});
      throw error;
    }
    await fold.screenshot({path:'.work/Fold-live.jpg',quality:88});
    await touch(2,null);await touch(1,null);
    await fold.evaluate(()=>document.getElementById('outside-camera').remove());
    const fire=await pin(fold,'[data-key=fire]'),ammo=me.ammo,angle=me.a;
    await touch(3,fire.x,fire.y);await touch(3,fire.x-53,fire.y-6);
    await wait(fold,()=>me.ammo<ammo&&Math.abs(me.a-angle)>.06,'fire and drag failed');
    await touch(3,null);
    await fold.locator('[data-key=aim]').tap();
    await wait(fold,()=>me.ads>.2,'ADS');
    await fold.locator('[data-key=aim]').tap();
    await fold.locator('[data-key=jump]').tap();
    await wait(fold,()=>me.y>0,'jump');
    const score=await pin(fold,'[data-key=scores]');
    await touch(4,score.x,score.y);
    await fold.waitForFunction(()=>['Fold','iPhone','Desktop'].every(s=>document.querySelector('#score').innerText.includes(s)));
    await fold.screenshot({path:'.work/Fold-score.jpg',quality:88});
    await touch(4,null);
    const frag=await pin(fold,'[data-key=frag]');
    await touch(5,frag.x,frag.y);
    await wait(fold,()=>me.preparing,'frag preview');
    await touch(5,null);
    await wait(fold,()=>me.grenades===2,'release to throw');
    await fold.locator('[data-key=special]').tap();
    await wait(fold,()=>me.cool>0,'skill');
    await wait(fold,()=>me.floor,'land');
    const car=s.game.cars.find(c=>c.x===7.8&&!c.auto);
    Object.assign(me,{x:car.x-2.3,z:car.z,y:0,vx:0,vy:0,vz:0});
    await fold.waitForFunction(()=>document.querySelector('[data-key=use]').textContent==='DRIVE');
    await fold.locator('[data-key=use]').tap();
    await wait(fold,()=>me.car===car.id,'enter vehicle');
    await fold.locator('[data-key=gas]').waitFor({state:'visible'});
    const gas=await pin(fold,'[data-key=gas]');
    await touch(6,gas.x,gas.y);
    await wait(fold,()=>car.s>4,'gas');
    const held=await fold.locator('[data-key=gas]').evaluate(b=>getComputedStyle(b).backgroundColor);
    const brake=await fold.locator('[data-key=brake]').evaluate(b=>getComputedStyle(b).backgroundColor);
    assert.notEqual(held,brake,'Gas has to show its pressed state');
    assert.match(held,/^rgba?\(212, 255, 68[),]/);
    await touch(6,null);
    await fold.screenshot({path:'.work/Fold-drive.jpg',quality:88});
    await fold.locator('[data-key=use]').tap();
    await wait(fold,()=>me.car===-1,'exit');
    await fold.locator('[data-key=fire]').waitFor({state:'visible'});
    console.log('WebKit jump passed. Chrome Fold throw, ability, vehicle entry, throttle and exit passed.');
    for(const [width,height] of [[729,796],[390,738],[720,316]]){
      await fold.setViewportSize({width,height});await fold.waitForTimeout(450);
      for(const role of ['fire','frag','special','jump','pause'])await pin(fold,'[data-key='+role+']');
      await fold.screenshot({path:'.work/Fold-'+width+'.jpg',quality:88});
    }
    assert.deepEqual(errors,[]);
    console.log('Chrome two-thumb movement and look, drag-fire, ADS, jump, scores, resize, WebKit settings and three-player match passed.');
  }finally{
    if(session){session.close();await session.stopped;console.log('Temporary online match closed.')}
    else s.close();
    await Promise.all([chrome?.close(),safari?.close()])
  }
})().catch(e=>{console.error(String(e.stack).replace(/https?:\/\/[^\s]+/g,'[address]'));process.exitCode=1});
