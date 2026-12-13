// Run with node Tests/combat-client.cjs using Chrome and the same Playwright
// installation as Tests/screen.cjs. No existing match or browser is touched.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

async function testCombat(){
  const {host}=await import('../Match/server.mjs');
  const {equip,gear}=await import('../Match/public/sim.mjs');
  const server=await host({port:0,bots:0});
  let browser;
  try{
    browser=await chromium.launch({channel:'chrome',headless:true,args:[
      '--enable-unsafe-swiftshader','--ignore-gpu-blocklist',
      '--disable-background-timer-throttling','--disable-renderer-backgrounding'
    ]});
    const page=await browser.newPage({viewport:{width:850,height:610}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});

    // Observe the actual renderer boundary without adding debug hooks to
    // the game. The nested URL loads scene.mjs unmodified from the host.
    await page.route(/\/scene\.mjs$/,route=>route.fulfill({
      contentType:'text/javascript',
      body:`
        import {renderCity as render} from './scene.mjs?real';
        export async function renderCity(...args){
          const engine=await render(...args);
          const effect=engine.effect.bind(engine);
          window.localEffects=[];
          engine.effect=(e,self,third)=>{
            if((e.type==='fire'&&e.id===self)||(e.type==='boom'&&e.owner===self))
              window.localEffects.push(structuredClone(e));
            return effect(e,self,third)
          };
          return engine
        }
      `
    }));
    await page.goto(server.url);
    await page.locator('#go').click({timeout:45000});
    await page.waitForFunction(()=>document.pointerLockElement&&!document.querySelector('#hud').hidden);
    const player=[...server.game.people.values()][0];
    async function waitForMatch(check){
      for(let i=0;i<200;i++){
        if(check())return;
        await page.waitForTimeout(25)
      }
      assert.fail('Host timed out waiting for '+check)
    }
    const label=id=>page.locator('#'+id).textContent();
    assert.equal(await label('delivery'),'HITSCAN');
    assert.equal(await label('mode'),'AUTO');
    assert.equal(player.gun,1);

    await page.mouse.down({button:'right'});
    await waitForMatch(()=>player.ads===1);
    await page.mouse.down();
    await page.waitForFunction(()=>window.localEffects.some(e=>e.gun===1&&e.confirmed));
    await page.mouse.up();await page.mouse.up({button:'right'});
    await page.keyboard.press('r');
    await page.locator('#refresh').waitFor({state:'visible'});
    assert.equal(await label('mode'),'RELOADING');
    await page.waitForFunction(()=>document.querySelector('#mode').textContent==='AUTO');
    await waitForMatch(()=>player.ammo===gear[1][2]);
    assert.equal(server.game.shots.length,0);

    // Give the local player the projectile profile on the authority and
    // look into an open sky so traffic cannot end its flight on tick one.
    equip(player,5,true);
    await page.waitForFunction(()=>document.querySelector('#delivery').textContent==='PROJECTILE');
    await page.evaluate(()=>dispatchEvent(new MouseEvent('mousemove',{movementY:-550})));
    await waitForMatch(()=>player.p>.8&&!player.cd);
    await page.mouse.down();await page.mouse.up();
    await page.waitForFunction(()=>document.querySelector('#mode').textContent==='1 IN FLIGHT');
    const id=server.game.shots[0].id;
    await page.waitForFunction(id=>window.localEffects.some(e=>e.type==='boom'&&e.projectile===id),id);
    assert.equal(server.game.shots.length,0);

    const events=await page.evaluate(()=>window.localEffects);
    for(const gun of [1,5]){
      const shots=events.filter(e=>e.type==='fire'&&e.gun===gun);
      const local=shots.filter(e=>e.predicted);
      assert(local.length>0,gear[gun][0]+' never predicted');
      for(const prediction of local){
        const pair=shots.filter(e=>e.serial===prediction.serial);
        assert.equal(pair.length,2,'Each local effect must have exactly one confirmation');
        assert.equal(pair[0],prediction);
        const confirmed=pair[1];
        assert(confirmed.confirmed);
        assert.equal(prediction.ends.length,0,'The client cannot invent hits');
        assert.equal(confirmed.delivery,gun===1?'HITSCAN':'PROJECTILE');
        assert.equal(confirmed.ends.length,gun===1?1:0);
        assert.equal(confirmed.projectile,gun===1?0:id)
      }
    }
    assert.deepEqual(errors,[]);
    console.log('Chrome passed hitscan, predicted and confirmed effects, reload, projectile flight and explosion')
  }finally{
    if(browser)await browser.close();
    server.close()
  }
}
testCombat().catch(e=>{console.error(e.stack);process.exitCode=1});
