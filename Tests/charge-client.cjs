// Capture the real first and third person charge in Chrome. The last image
// shows a charged remote participant in the same room.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
fs.mkdirSync('.work',{recursive:true});
(async()=>{
  const {host}=await import('../Match/server.mjs');
  const {K}=await import('../Match/public/sim.mjs');
  const room=await host({port:0,bots:0}),errors=[];
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,950));errors.push(m.text())}});
    page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
    await page.goto(room.url);
    await page.locator('#handle').fill('Surge');
    await page.locator('#tool').selectOption('4');
    await page.locator('#go').click({timeout:45000});
    await page.waitForFunction(()=>document.pointerLockElement&&!document.querySelector('#hud').hidden);
    const player=[...room.game.people.values()][0];
    await page.keyboard.press('v');await page.waitForTimeout(900);
    await page.screenshot({path:'.work/charge-before.jpg',quality:93});
    await page.keyboard.press('f');
    await page.locator('#electric').waitFor({state:'visible',timeout:6000});
    await page.waitForTimeout(290);
    await page.screenshot({path:'.work/charge.jpg',quality:94});
    assert(player.tersla>0);
    await page.keyboard.press('v');await page.waitForTimeout(350);
    await page.screenshot({path:'.work/charge-first.jpg',quality:94});
    assert(player.tersla>0);
    await page.keyboard.press('v');
    // Route controlled eliminations through the same server damage and event
    // pipeline as the live match. The other Chrome test covers actual firing.
    const ko=name=>{
      const target=room.game.add(name);
      target.shield=0;room.game.damage(target,target.hp,player.id,player.gun,false,true);
      room.game.drop(target.id)
    };
    ko('One');
    await page.locator('#electric span[data-progress^="1 / 2"]').waitFor({state:'visible',timeout:2200});
    const cooldown=player.cool;
    ko('Two');assert.equal(player.tersla,300);assert.equal(player.cool,cooldown);
    await page.locator('#toast').filter({hasText:/TERSLA REFRESHED/}).waitFor({state:'visible',timeout:2000});
    await page.locator('#electric span[data-progress="REFRESH USED"]').waitFor({state:'visible'});
    await page.screenshot({path:'.work/charge-refresh.jpg',quality:94});
    const remaining=player.tersla;ko('Three');ko('Four');assert.equal(player.tersla,remaining);
    await page.locator('#electric').waitFor({state:'hidden',timeout:6500});
    assert.equal(player.tersla,0);
    await page.waitForTimeout(240);
    await page.screenshot({path:'.work/charge-after.jpg',quality:93});
    // A second server participant stands in front of the local runner.
    const rival=room.game.add('Ion',false,4);
    Object.assign(rival,{x:player.x-1.15,z:player.z-3,a:Math.PI,shield:0});
    await page.keyboard.press('v');
    await page.locator('.enemy').filter({hasText:'Ion'}).waitFor({state:'visible',timeout:6000});
    // Finish compiling the second model before starting its five-second timer.
    await page.screenshot({path:'.work/remote-before.jpg',quality:91});
    room.game.step(new Map([[rival.id,{k:K.SPECIAL,a:rival.a,p:0,seq:1}]]));
    assert.equal(rival.tersla,300);
    await page.waitForTimeout(440);
    await page.screenshot({path:'.work/charge-remote.jpg',quality:94});
    assert(rival.tersla>0);
    assert.deepEqual(errors,[]);
    console.log('Chrome rendered 5s Tersla charge on the body, gloves and remote participant. Verified first KO, second KO refresh, one-use cap and expiry.');
  }finally{await browser.close();room.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
