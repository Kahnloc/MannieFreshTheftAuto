// Exercise every equipped prop at the normal field of view and while aiming.
// The test host changes slots to avoid a trip across town for each pickup.
const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
  const {host}=await import('../Match/server.mjs');
  const {gear,equip}=await import('../Match/public/sim.mjs');
  const s=await host({port:0,bots:0}),errors=[];
  let browser;
  try{
    fs.mkdirSync('.work/views',{recursive:true});
    fs.mkdirSync('Dist',{recursive:true});
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(s.url,{waitUntil:'commit'});
    await page.locator('#go:enabled').click({timeout:125000});
    await page.waitForFunction(()=>document.pointerLockElement&&!document.querySelector('#hud').hidden);
    const [me]=s.game.people.values();
    Object.assign(me,{z:10});
    for(const [i,[name]] of gear.entries()){
      equip(me,i,true);
      await page.waitForFunction(value=>document.querySelector('#class').textContent.includes(value),name);
      for(const aim of [false,true]){
        if(aim)await page.mouse.down({button:'right'});
        else if(i)await page.mouse.up({button:'right'});
        await page.waitForTimeout(750);
        assert.equal(me.ads,Number(aim),name+' camera state');
        await page.screenshot({path:'.work/views/'+i+'-'+Number(aim)+'.jpg',quality:93});
        assert.deepEqual(errors,[]);
      }
    }
    await page.mouse.up({button:'right'});
    fs.copyFileSync('.work/views/1-0.jpg','Dist/Tempest.jpg');
    console.log('Captured all '+gear.length+' models at both fields of view, no WebGL errors.');
  }finally{await browser?.close();s.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
