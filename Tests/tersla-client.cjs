// node Tests/tersla-client.cjs — two real Chrome clients on a private host.
// Only the starting positions and traffic are fixed. All ability, aiming,
// firing and sprint commands go through the normal browser controls.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

async function testTersla(){
  const {host}=await import('../Match/server.mjs');
  const {K,SPRINT}=await import('../Match/public/sim.mjs');
  const server=await host({port:0,bots:0});
  for(const car of server.game.cars)car.auto=0;
  const errors=[];
  let browser;
  try{
    browser=await chromium.launch({channel:'chrome',headless:true,args:[
      '--enable-unsafe-swiftshader','--ignore-gpu-blocklist',
      '--disable-background-timer-throttling','--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding'
    ]});
    async function join(name,ability){
      const page=await browser.newPage({viewport:{width:800,height:610}});
      const events=[],presses=new Set(),shots=new Set();
      page.on('pageerror',e=>errors.push(name+' '+e.message));
      page.on('console',m=>{if(m.type()==='error')errors.push(name+' '+m.text())});
      page.on('websocket',socket=>{
        socket.on('framesent',({payload})=>{
          const cmd=JSON.parse(payload);
          if(!Array.isArray(cmd))return;
          if(cmd[1]&K.SPECIAL)presses.add(cmd[0]);
          if(cmd[1]&K.FIRE)shots.add(cmd[0]);
        });
        socket.on('framereceived',({payload})=>{
          const state=JSON.parse(payload);
          if(state.type==='state')events.push(...state.events);
        });
      });
      await page.goto(server.url);
      await page.locator('#handle').fill(name);
      await page.locator('#tool').selectOption({label:ability});
      if(ability==='Tersla Bullets'){
        assert.equal(await page.locator('#tool').inputValue(),'4');
        assert.match(await page.locator('#toolInfo').textContent(),/slow.*3s.*5s/i);
      }
      await page.locator('#go').click({timeout:45000});
      await page.waitForFunction(()=>document.pointerLockElement&&!document.querySelector('#hud').hidden);
      const player=[...server.game.people.values()].find(p=>p.name===name);
      assert(player,name+' failed to join');
      return {page,player,events,presses,shots};
    }
    const receiver=await join('Runner','Springboard');
    const sender=await join('Surge','Tersla Bullets');
    const {page,player,events,presses,shots}=sender;
    const rival=receiver.player;
    async function until(check,timeout=6000){
      const end=Date.now()+timeout;
      while(Date.now()<end){
        if(check())return;
        await page.waitForTimeout(15);
      }
      assert.fail('Timeout waiting for '+check+' '+errors.join(', ')+' '+JSON.stringify(events.slice(-6)));
    }
    assert.equal(player.tool,4);
    assert.equal(rival.tool,3);
    await page.locator('#charge').waitFor({state:'visible'});
    assert.match(await page.locator('#reserve').textContent(),/TERSLA BULLETS\s+READY/);
    assert(await page.locator('#electric').isHidden());

    // The second player spawns facing the first. Keep their actual yaw and
    // shorten the distance for a stationary, fully aimed first shot.
    Object.assign(player,{x:rival.x-5*Math.sin(player.a),z:rival.z+5*Math.cos(player.a)});
    await page.locator('.enemy').filter({hasText:'Runner'}).waitFor({state:'visible'});
    await page.mouse.down({button:'right'});
    await until(()=>player.ads===1&&!rival.shield,15000);
    await page.keyboard.press('f');
    const activated=()=>events.find(e=>e.type==='tersla'&&e.id===player.id);
    await until(()=>player.tersla>0&&activated());
    assert(presses.has(activated().seq),'activation must match an F input');
    assert(player.tersla<=300&&player.cool>player.tersla&&player.cool<=900);
    await page.locator('#electric').filter({hasText:/TERSLA.*\d/i}).waitFor({state:'visible',timeout:5000});
    await page.locator('#charge.energized').waitFor({state:'visible',timeout:5000});

    await page.mouse.down();await page.mouse.up();
    await page.mouse.up({button:'right'});
    const hit=e=>e.type==='hit'&&e.owner===player.id&&e.id===rival.id&&e.electric;
    await until(()=>rival.slow>0&&events.some(hit)&&receiver.events.some(hit));
    const shot=events.find(e=>e.type==='fire'&&e.id===player.id&&e.electric);
    assert(shot&&shots.has(shot.seq),'electric shot must match a real mouse press');
    assert.equal(events.find(hit).slowPct,35);
    assert.equal(events.find(hit).slow,180);
    assert.equal(rival.slowPct,35);
    assert.equal(player.slow,0);

    const target=receiver.page;
    await target.bringToFront();
    if(await target.locator('#pause').isVisible())await target.locator('#resume').click();
    await target.locator('#electric').filter({hasText:/SLOWED.*35%/i}).waitFor({state:'visible',timeout:3000});
    // Verify the applied slow in movement, then its automatic expiry while
    // holding the exact same sprint inputs down.
    const speed=()=>Math.hypot(rival.vx,rival.vz);
    await target.keyboard.down('Shift');await target.keyboard.down('w');
    await until(()=>rival.slow>0&&speed()>=SPRINT*.65-.1,3000);
    assert(speed()<=SPRINT*.65+.01);
    await until(()=>!rival.slow&&speed()>SPRINT-.1);
    await target.keyboard.up('w');await target.keyboard.up('Shift');
    assert.equal(rival.slowPct,0);
    await target.locator('#electric').waitFor({state:'hidden'});
    await page.bringToFront();
    await until(()=>!player.tersla);
    await page.locator('#electric').waitFor({state:'hidden'});
    await page.locator('#charge.cooling').waitFor({state:'visible'});
    assert(player.cool>0,'active timer ends before the cooldown');
    assert.equal(events.filter(e=>e.type==='tersla').length,1);
    assert.deepEqual(errors,[]);
    console.log('Chrome passed Tersla selection, activation, electric hit, both HUD cues, 35% sprint reduction and recovery');
  }finally{
    if(browser)await browser.close();
    server.close();
  }
}
testTersla().catch(e=>{console.error(e.stack);process.exitCode=1});
