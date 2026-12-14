// Exercise the game server, live input and renderer, with one isolated road.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
  const {host}=await import(pathToFileURL(path.resolve(process.env.TEST_MATCH||'Match','server.mjs')));
  const match=await host({port:0,bots:0}),g=match.game,errors=[];
  let browser;
  try{
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
    const page=await browser.newPage({viewport:{width:1100,height:620},hasTouch:true,isMobile:true});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,360))});
    const cdp=await page.context().newCDPSession(page);
    const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
    const point=async(name,id=1)=>{
      const el=page.locator('[data-key='+name+']');await el.waitFor({state:'visible',timeout:8500});
      const b=await el.boundingBox();
      assert(b&&b.x>=0&&b.y>=0&&b.y+b.height<=620&&b.x+b.width<=1100);
      return {x:b.x+b.width/2,y:b.y+b.height/2,id}
    };
    const wait=async(fn,label)=>{
      for(let i=0;i<150;i++){if(fn())return;await page.waitForTimeout(40)}
      throw Error(label+' '+errors.join(' '))
    };
    const capture=async label=>{
      await page.screenshot({path:'.work/Playtest-13-'+label+'.jpg',quality:94,timeout:30000})
    };
    for(const c of g.cars){c.auto=0;c.x=600;c.z=700}
    await page.goto(match.url,{waitUntil:'commit'});
    await page.locator('#touchMode').click();
    await page.locator('#go').click({timeout:90000});
    await page.locator('#hud').waitFor({state:'visible',timeout:20000});
    const p=[...g.people.values()][0];
    async function take(t){
      const c=g.cars.find(v=>v.t===t);
      Object.assign(c,{x:0,z:80,a:0,s:0,drift:0,spin:0});
      Object.assign(p,{x:1.65,z:80,y:0,vx:0,vz:0});g.changed.add(c.id);
      await page.waitForFunction(()=>document.querySelector('[data-key=use]').textContent==='DRIVE');
      await page.locator('[data-key=use]').tap();await wait(()=>p.car===c.id,'enter '+t);
      await point('gas');return c
    }
    const bike=await take(11),lift=await point('wheelie');
    await touch('touchStart',[lift]);
    await wait(()=>bike.lift>.42&&bike.s>5,'wheelie');
    await capture('lift');
    await touch('touchEnd',[]);await wait(()=>bike.lift<.025,'settle');
    await page.locator('[data-key=use]').tap();
    await wait(()=>p.car===-1,'exit');bike.x=400;g.changed.add(bike.id);
    const coupe=await take(10);
    assert(await page.locator('[data-key=wheelie]').isHidden());
    const gas=await point('gas');
    await touch('touchStart',[gas]);
    await wait(()=>coupe.gear>=2&&coupe.s>16,'gear change');
    await capture('coupe');
    const thumb={x:226,y:355,id:2};
    await touch('touchStart',[gas,thumb]);
    await touch('touchMove',[gas,{...thumb,x:thumb.x+22}]);
    await wait(()=>coupe.rack>.07&&coupe.rack<.72,'proportional steering');
    await page.waitForTimeout(160);assert(coupe.rack<.82&&coupe.rack>0);
    await touch('touchEnd',[]);
    await page.keyboard.down('d');await page.keyboard.down('Space');
    await wait(()=>coupe.eBrake>.7&&coupe.slip>.55,'handbrake');
    await capture('turn');
    await page.keyboard.up('Space');await page.keyboard.up('d');
    await wait(()=>coupe.eBrake===0,'brake released');
    await page.locator('[data-key=use]').tap();await wait(()=>p.car===-1,'exit car');
    assert.deepEqual(errors,[]);console.log('Chrome driving, gear shifts, progressive touch steering, handbrake, motorcycle lift and exit passed.')
  }finally{await browser?.close();match.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
