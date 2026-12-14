// Drive into a stationary coupe over a real browser connection. The host
// stages the vehicles and sets the approach speed, then runs normally.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
  const {host}=await import(pathToFileURL(path.resolve(process.env.TEST_MATCH||'Match','server.mjs')));
  const match=await host({port:0,bots:0}),g=match.game,errors=[];
  let browser;
  try{
    for(const c of g.cars){c.auto=0;c.x=600;c.z=700}
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
    const page=await browser.newPage({viewport:{width:1100,height:620},hasTouch:true,isMobile:true});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,360))});
    await page.goto(match.url,{waitUntil:'commit'});
    await page.locator('#touchMode').click();
    await page.locator('#go').click({timeout:90000});
    await page.locator('#hud').waitFor({state:'visible',timeout:20000});
    const p=[...g.people.values()][0],bike=g.cars.find(c=>c.t===12),parked=g.cars.find(c=>c.t===0);
    Object.assign(bike,{x:0,z:42,a:0,s:0});
    Object.assign(parked,{x:0,z:26,a:0,s:0});
    Object.assign(p,{x:1.65,z:42,y:0,vx:0,vz:0});g.changed.add(bike.id);g.changed.add(parked.id);
    await page.waitForFunction(()=>document.querySelector('[data-key=use]').textContent==='DRIVE');
    await page.locator('[data-key=use]').tap();
    await page.locator('[data-key=gas]').waitFor({state:'visible'});
    assert.equal(p.car,bike.id);
    await page.evaluate(()=>{
      window.phases=[];
      new MutationObserver(()=>{
        const el=document.getElementById('class'),v=el.textContent;
        if(v!==window.phases.at(-1))window.phases.push(v)
      }).observe(document.getElementById('class'),{childList:true})
    });
    bike.s=33;
    await page.waitForFunction(()=>window.phases.includes('SLIDING'),null,{timeout:10000});
    await page.waitForFunction(()=>!document.getElementById('reticle').hidden,null,{timeout:10000});
    // Local input prediction can be several frames ahead of the host.
    for(let i=0;p.tumble&&i<50;i++)await page.waitForTimeout(20);
    const phases=await page.evaluate(()=>window.phases);
    assert(phases.includes('EJECTED')&&phases.includes('GETTING UP'),phases.join(', '));
    assert.equal(p.car,-1);assert.equal(p.tumble,null);assert.equal(bike.driver,0);
    assert(p.hp>0&&p.hp<200&&bike.hp>280&&parked.hp<540);
    assert.deepEqual(errors,[]);
    console.log('Live Chrome crash and recovery passed',phases,p.hp,'HP, bike',bike.hp,'car',parked.hp)
  }finally{await browser?.close();match.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
