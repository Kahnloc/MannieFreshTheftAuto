// node Tests/spring-client.cjs — real headless Chrome, renderer and loopback
// host. Observe the socket without replacing any browser code or inputs.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

async function testSpringboard(){
  const {host}=await import('../Match/server.mjs');
  const {K,SPRINT,SPRING_COOLDOWN}=await import('../Match/public/sim.mjs');
  const server=await host({port:0,bots:0});
  // Keep the test lane free of cross traffic for the sprint and slide.
  for(const car of server.game.cars)car.auto=0;
  let browser;
  try{
    browser=await chromium.launch({channel:'chrome',headless:true,args:[
      '--enable-unsafe-swiftshader','--ignore-gpu-blocklist',
      '--disable-background-timer-throttling','--disable-renderer-backgrounding'
    ]});
    const page=await browser.newPage({viewport:{width:850,height:610}});
    const errors=[],events=[],presses=new Set();
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    page.on('websocket',socket=>{
      socket.on('framesent',({payload})=>{
        const cmd=JSON.parse(payload);
        if(Array.isArray(cmd)&&(cmd[1]&K.SPECIAL))presses.add(cmd[0])
      });
      socket.on('framereceived',({payload})=>{
        const state=JSON.parse(payload);
        if(state.type==='state')events.push(...state.events)
      })
    });
    async function until(check,timeout=4000){
      const end=Date.now()+timeout;
      while(Date.now()<end){
        if(check())return;
        await page.waitForTimeout(12)
      }
      assert.fail('Timed out waiting for '+check+' '+errors.join(', ')+' '+JSON.stringify(events.slice(-6)))
    }
    const launches=()=>events.filter(e=>e.type==='spring');
    await page.goto(server.url);
    await page.locator('#tool').selectOption('0');
    await page.locator('#tool').selectOption({label:'Springboard'});
    assert.match(await page.locator('#toolInfo').textContent(),/every KO.*7s.*airborne.*extra/i);
    await page.locator('#go').click({timeout:45000});
    await page.waitForFunction(()=>document.pointerLockElement&&!document.querySelector('#hud').hidden);
    const player=[...server.game.people.values()][0];
    assert.equal(player.tool,3);
    await page.locator('#charge').waitFor({state:'visible'});
    assert.match(await page.locator('#reserve').textContent(),/SPRINGBOARD\s+READY/);

    // Load the opponent before takeoff, including the first draw of its
    // skinned model on software WebGL machines.
    const rival=server.game.add('Rival');
    Object.assign(rival,{x:0,z:10,shield:0});
    await page.locator('.enemy').filter({hasText:'Rival'}).waitFor({state:'visible'});
    await page.mouse.down({button:'right'});
    await until(()=>player.ads===1,15000);
    await page.keyboard.press('f');
    await page.locator('#charge.cooling').waitFor({state:'visible'});
    await until(()=>player.spring&&player.y>2&&launches().length===1);
    assert(player.cool>0&&player.cool<=SPRING_COOLDOWN);
    // A one-hit test opponent shares the player's vertical velocity. The
    // real mouse click, server ray, elimination and cooldown reset follow.
    Object.assign(rival,{x:player.x+Math.sin(player.a)*5,z:player.z-Math.cos(player.a)*5,
      y:player.y+.58,vy:player.vy,floor:false,shield:0,hp:1});
    await page.mouse.down();
    await until(()=>events.some(e=>e.type==='refresh'&&e.id===player.id&&e.victim===rival.id));
    await page.mouse.up();
    await page.locator('#charge.charged').waitFor({state:'visible'});
    assert.match(await page.locator('#toast').textContent(),/\+1 SPRINGBOARD STORED/);
    assert.equal(player.cool,0);assert.equal(player.springBank,1);
    assert.equal(player.kills,1);assert(rival.down&&player.spring);
    assert.match(await page.locator('#reserve').textContent(),/READY \+1 STORED/);
    assert(await page.locator('#charge.banked').isVisible());

    await page.keyboard.press('f');
    await until(()=>launches().length===2&&!(player.last&K.SPECIAL));
    assert(launches()[1].o[1]>0,'the stored launch occurred before landing');
    assert.equal(player.cool,0);assert.equal(player.springBank,0);
    await page.locator('#charge.banked').waitFor({state:'hidden'});
    await page.keyboard.press('f');await until(()=>launches().length===3);
    assert(launches()[2].o[1]>0,'the primary charge is also usable in midair');
    assert(player.cool>0);assert.equal(player.springBank,0);
    await page.mouse.up({button:'right'});
    await until(()=>!player.cool&&player.floor,8500);
    await page.waitForFunction(()=>document.querySelector('#reserve').textContent.includes('READY'));

    await page.keyboard.down('Shift');await page.keyboard.down('w');
    await until(()=>Math.hypot(player.vx,player.vz)>SPRINT-.1);
    await page.keyboard.press('Space');
    await until(()=>!player.floor&&player.vy<0);
    await page.keyboard.down('c');await until(()=>player.slide>0);
    await page.keyboard.press('f');await until(()=>launches().length===4);
    const [vx,,vz]=launches()[3].velocity;
    assert(Math.hypot(vx,vz)>SPRINT*3.6,'the slide adds range beyond a normal sprint launch');
    await page.keyboard.up('c');await page.keyboard.up('w');await page.keyboard.up('Shift');
    await until(()=>player.floor&&player.cool>0);
    // Exercise the ground reset via an authoritative KO while recharging.
    const other=server.game.add('Ground');
    other.shield=0;server.game.damage(other,other.hp,player.id,player.gun);
    await until(()=>events.some(e=>e.type==='refresh'&&e.victim===other.id&&!e.airborne));
    await page.locator('#charge.charged').waitFor({state:'visible'});
    assert.match(await page.locator('#reserve').textContent(),/SPRINGBOARD\s+READY/);
    assert.equal(player.springBank,0);assert.equal(player.cool,0);
    await page.keyboard.press('f');await until(()=>launches().length===5);
    assert(player.cool>0);
    for(const e of launches())assert(presses.has(e.seq),'takeoff must match a real F input');
    assert.equal(events.filter(e=>e.type==='refresh').length,2);
    assert.deepEqual(errors,[]);
    console.log('Chrome passed Springboard airborne KO, stored and primary launches, recharge, slide bonus and ground KO reset')
  }finally{
    if(browser)await browser.close();
    server.close()
  }
}
testSpringboard().catch(e=>{console.error(e.stack);process.exitCode=1});
