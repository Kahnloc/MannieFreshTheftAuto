// Local-only renderer regression captures. Pause incoming snapshots in the
// test browser so each phase can be inspected even on a software GPU.
const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
  const {host}=await import('../Match/server.mjs');
  const match=await host({port:0,bots:0});
  const errors=[];
  let browser;
  try{
    fs.mkdirSync('Dist',{recursive:true});
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    page.on('pageerror',e=>{console.log(e.stack);errors.push(e.message)});
    page.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,1200));errors.push(m.text())}});
    await page.route('**/client.mjs*',async route=>{
      const response=await route.fetch();
      const body=(await response.text()).replace('function state(s){','function state(s){if(window.still)return;')
        .replace('function frame(now){','function frame(now){if(window.still)return;')
        +'\nwindow.capture={game,engine,w,hud};';
      await route.fulfill({response,body})
    });
    await page.goto(match.url,{waitUntil:'commit'});
    await page.waitForFunction(()=>window.capture?.engine&&!document.querySelector('#go').disabled,null,{timeout:90000});
    await page.locator('#handle').fill('Sol');
    await page.locator('#go').click();
    await page.locator('#hud').waitFor({state:'visible',timeout:25000});
    await page.evaluate(()=>{
      window.still=true;
      const {game,engine,hud}=window.capture;
      Object.assign(game.me,{x:0,z:16,a:0,p:0,preparing:true,shield:0});
      window.renderStep=(dt=.05)=>{game.tick+=dt*60;hud();engine.draw(game,dt,game.tick/60)};
      renderStep();renderStep()
    });
    async function take(name){
      await page.screenshot({path:'Dist/'+name+'.jpg',quality:93,timeout:60000});
      console.log('Saved',name)
    }
    await take('Frag-ready');
    assert.equal(await page.locator('#flight').getAttribute('data-contact'),'world');
    if(process.argv.includes('--ready'))return;
    async function blast(vehicle){
      await page.evaluate(vehicle=>{
        const {engine,game}=window.capture;
        game.me.preparing=false;
        const car=game.vehicles.find(c=>c.t===10&&!c.auto);
        if(vehicle)Object.assign(car,{x:.8,z:4,a:1.05,down:600,hp:0});
        renderStep();
        engine.effect({type:'boom',gun:vehicle?1:-2,vehicle:vehicle?car.id:-1,
          o:vehicle?[.8,1,4]:[0,.096,6],r:5.5},game.me.id,false);
        renderStep(.06);renderStep(vehicle?.17:.085)
      },vehicle);
    }
    await blast(false);await take('Frag-burst');
    await page.evaluate(()=>{for(let i=0;i<5;i++)renderStep(.098)});
    await take('Frag-smoke');
    await page.evaluate(()=>{for(let i=0;i<4;i++)renderStep(.81)});
    await blast(true);await take('Vehicle-blast');
    // Replay actual host events and positions at the meter by Sol Plaza.
    const {Match}=await import('../Match/game.mjs');
    const sim=new Match(42),car=sim.cars.find(c=>c.t===9&&!c.auto);
    Object.assign(car,{x:7.5,z:34.42,a:Math.PI/2,s:21});
    const street=sim.w.furniture.findIndex(f=>f.key==='light'&&f.z===34.5&&Math.abs(f.x-11.92)<.01);
    const start=await page.evaluate(()=>{
      const {game}=window.capture;
      Object.assign(game.me,{x:13,z:44,a:.06,p:.07});
      for(let i=0;i<3;i++)renderStep(.11);
      return Math.ceil(game.tick)+10
    });
    sim.tick=start;
    await page.evaluate(async frames=>{
      const {w,game,engine}=window.capture;
      for(const {knocked,events,c,tick} of frames){
        if(knocked)w.knocked=new Map(knocked);
        game.vehicles[c.id]=c;game.tick=tick-3;
        for(const e of events)engine.effect(e,game.me.id,false);
        renderStep(.05)
      }
    },Array.from({length:12},()=>{
      for(let i=0;i<3;i++)sim.step(new Map());
      const {knocked,events,tick}=sim.snapshot();
      sim.flush();
      return {knocked,events,tick,c:{...car}}
    }));
    assert(sim.w.knocked.has(street));
    await take('Street-impact');
    assert.deepEqual(errors,[])
  }finally{match.close();await browser?.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
