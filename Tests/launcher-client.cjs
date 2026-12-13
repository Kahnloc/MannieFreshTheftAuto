// node Tests/launcher-client.cjs — exercise the default spawn and real inputs
// against a new, empty practice host. No test inventory or camera overrides.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');

async function testLauncher(){
  const {host}=await import('../Match/server.mjs');
  const {K}=await import('../Match/public/sim.mjs');
  const {frag}=await import('../Match/public/frags.mjs');
  const server=await host({port:0,bots:0});
  let browser;
  try{
    fs.mkdirSync('.work',{recursive:true});
    browser=await chromium.launch({channel:'chrome',headless:true,args:[
      '--enable-unsafe-swiftshader','--ignore-gpu-blocklist',
      '--disable-background-timer-throttling','--disable-renderer-backgrounding'
    ]});
    const page=await browser.newPage({viewport:{width:1366,height:768}});
    const errors=[],receipts=[],stages=new Set(),commands=new Map();
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    page.on('websocket',socket=>{
      socket.on('framesent',({payload})=>{
        const cmd=JSON.parse(payload);
        if(Array.isArray(cmd))commands.set(cmd[0],cmd[1])
      });
      socket.on('framereceived',({payload})=>{
        const state=JSON.parse(payload);
        if(state.type!=='state')return;
        receipts.push(...state.events);
        const p=state.people[0];
        if(p.gun===6&&p.load)stages.add([p.ammo,p.shellSpan,p.loadSpan].join('/'))
      })
    });
    const events=type=>receipts.filter(e=>e.type===type);
    async function until(check,timeout=6500){
      const end=Date.now()+timeout;
      while(Date.now()<end){
        if(errors.length)assert.fail(errors.join('\n'));
        if(check())return;
        await page.waitForTimeout(15)
      }
      assert.fail('Timed out waiting for '+check+' after '+JSON.stringify(receipts.slice(-3)))
    }
    const snap=name=>page.screenshot({path:'.work/'+name+'.jpg',quality:93});
    async function guide(){
      await page.locator('#flight').waitFor({state:'visible',timeout:6000});
      const contact=await page.locator('#flight').evaluate(canvas=>{
        const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
        for(let i=3;i<pixels.length;i+=4)if(pixels[i])return canvas.dataset.contact;
        return null
      });
      assert(contact&&contact!=='miss','the guide draws a visible contact marker')
    }
    async function checkCount(n){
      await page.waitForFunction(n=>document.querySelector('#frags b').textContent===String(n),n,{timeout:5000});
      assert.equal(await page.locator('#frags i.full').count(),n)
    }

    await page.goto(server.url);
    await page.locator('#go').click({timeout:45000});
    await page.waitForFunction(()=>document.pointerLockElement&&!document.querySelector('#hud').hidden);
    const [p]=server.game.people.values();
    assert.deepEqual([p.x,p.z,p.gun],[0,15,1]);
    await checkCount(3);
    assert.match(await page.locator('#prompt').textContent(),/Pick up Comet/);
    await page.keyboard.down('e');
    await until(()=>p.gun===6&&events('grab').some(e=>e.gun===6));
    await page.keyboard.up('e');
    await page.locator('#rounds').waitFor({state:'visible'});
    assert.equal(p.ammo,5);assert.equal(await page.locator('#mode').textContent(),'TAP');
    assert.equal(await page.locator('#delivery').textContent(),'PROJECTILE');
    await page.mouse.down({button:'right'});
    await until(()=>p.ads===1);
    await page.waitForTimeout(450);await guide();await snap('comet');

    // Hold well beyond a complete shot interval. A new press is required.
    await page.mouse.down();await until(()=>p.fired>0&&p.cd<=0);
    await page.waitForTimeout(350);
    assert.equal(p.fired,1);assert.equal(p.ammo,4);
    await page.mouse.up();await until(()=>!(p.last&K.FIRE));
    await page.mouse.down();await until(()=>p.fired===2);
    await page.mouse.up();await page.mouse.up({button:'right'});
    await until(()=>!(p.last&(K.AIM|K.FIRE))&&events('fire').length===2);
    assert.equal(p.ammo,3);
    await page.keyboard.press('r');
    await page.waitForFunction(()=>document.querySelector('#mode').textContent==='LOADING +1',null,{timeout:5000});
    await until(()=>!p.load&&p.ammo===5);
    await page.waitForFunction(()=>document.querySelector('#ammo').textContent==='5');
    assert.deepEqual([...stages],['3/63/105','4/42/105']);
    for(const shot of events('fire')){
      assert.equal(shot.gun,6);assert.equal(shot.delivery,'PROJECTILE');
      assert(events('boom').some(e=>e.projectile===shot.projectile&&e.gun===6))
    }
    console.log('Spawn pickup, visible Comet guide, two tap-only shots and two reload segments passed');

    await page.keyboard.down('g');await until(()=>p.preparing&&!p.underhand);
    await page.locator('#frags.primed').waitFor({state:'visible'});
    await page.waitForTimeout(400);await guide();await snap('throw');
    const fragBox=await page.locator('#frags').boundingBox(),loadout=await page.locator('#loadout').boundingBox();
    assert(fragBox.y+fragBox.height<loadout.y,'grenade charges obscure the active gun');
    assert.equal(await page.locator('#frags span').textContent(),'OVERHAND');
    await page.mouse.down({button:'right'});await until(()=>p.underhand);
    await page.waitForFunction(()=>document.querySelector('#frags span').textContent==='SHORT TOSS');
    await guide();
    // Q cancels even if both G and RMB remain held through the next frames.
    await page.keyboard.press('q');
    const canceled=()=>[...commands].find(([,k])=>k&K.CANCEL);
    await until(()=>canceled()&&p.seq>=canceled()[0]+6);
    assert.equal(p.preparing,false,'Q cancelled the held throw');
    assert.equal(p.gun,6,'Q did not swap the equipped item during cancellation');
    await page.keyboard.up('g');await page.mouse.up({button:'right'});
    await until(()=>!(p.last&(K.GRENADE|K.AIM)));
    await checkCount(3);assert.equal(p.grenades,3);assert.equal(events('throw').length,0);

    // Release each throw as soon as the server sees it prepared, with no
    // recharge delay. First check the short toss, then two overhand throws.
    for(let i=0;i<3;i++){
      if(!i)await page.mouse.down({button:'right'});
      await page.keyboard.down('g');await until(()=>p.preparing&&p.underhand===(i===0));
      await page.keyboard.up('g');
      await until(()=>p.grenades===2-i&&events('throw').length===i+1);
      if(!i)await page.mouse.up({button:'right'});
      const receipt=events('throw')[i];
      assert.equal(receipt.id,p.id);assert.equal(receipt.underhand,!i);
      assert(Math.abs(Math.hypot(...receipt.v)-(i?frag.speed:frag.short))<.001);
      assert(commands.has(receipt.seq)&&!(commands.get(receipt.seq)&K.GRENADE));
      assert.equal(p.cool,0);assert.equal(p.ammo,5);await checkCount(2-i)
    }
    assert.equal(new Set(events('throw').map(e=>e.projectile)).size,3);
    await page.locator('#frags.empty').waitFor({state:'visible'});
    const before=p.seq;
    await page.keyboard.press('g');
    await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('NO FRAGS'));
    await until(()=>p.seq>=before+6&&!(p.last&K.GRENADE));
    assert(!p.preparing&&!p.grenades);assert.equal(events('throw').length,3);
    assert.equal(events('fire').length,2);assert.deepEqual(errors,[]);
    console.log('G and RMB guides, Q cancellation, three immediate throws, inventory HUD and empty denial passed')
  }finally{
    if(browser)await browser.close();
    server.close()
  }
}
testLauncher().catch(e=>{console.error(e.stack);process.exitCode=1});
