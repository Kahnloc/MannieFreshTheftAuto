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
    if(process.argv.includes('--launchers')){
      await page.evaluate(async()=>{
        const {equip}=await import('/sim.mjs');
        const {engine,game}=window.capture,me=game.me;
        window.prepare=gun=>{
          equip(me,gun,true);Object.assign(me,{preparing:false,p:-.047,a:0,ads:0,climb:0,sway:0});
          for(let i=0;i<4;i++)renderStep(.08)
        };
        window.launch=(gun,side)=>{
          const o=side?[-4.5,2.86,9]:[0,1.59,16];
          const fire={type:'fire',o,gun,delivery:'PROJECTILE',ends:[],surfaces:[],seq:9,
            velocity:side?[31,-3,-26]:[0,0,-42],id:side?911:me.id,serial:gun,projectile:gun};
          if(!side)engine.effect({...fire,predicted:true,projectile:0},me.id,false);
          engine.effect({...fire,confirmed:!side},me.id,false);
          renderStep(.026)
        };
        window.fly=gun=>{
          for(let i=1;i<=7;i++){
            const t=i*.043;
            game.shots=[{gun,id:gun,v:[31,-3,-26],o:[-4.5+31*t,2.86-t*(gun===6?3+6.75*t:3),9-26*t]}];
            renderStep(.043)
          }
        };
        window.impact=gun=>{
          game.shots=[];
          engine.effect({type:'boom',gun,projectile:gun,vehicle:-1,o:[5.5,gun===6?1.17:1.9,.61]},me.id,false);
          renderStep(.045);renderStep(.098)
        };
        window.settle=()=>{for(let i=0;i<9;i++)renderStep(.41)};
      });
      for(const gun of [6,5]){
        const name=gun===6?'Comet':'Sunburst';
        await page.evaluate(g=>{prepare(g);launch(g,false)},gun);await take(name+'-flash');
        await page.evaluate(g=>{settle();launch(g,true);fly(g)},gun);await take(name+'-trail');
        await page.evaluate(g=>impact(g),gun);await take(name+'-burst');
        await page.evaluate(()=>settle())
      }
      await page.evaluate(()=>{
        const {game,engine}=window.capture;prepare(1);
        const car=game.vehicles.find(c=>c.t===10&&!c.auto);
        Object.assign(car,{x:.5,z:2,a:1.13,down:720,hp:0});
        renderStep();
        engine.effect({type:'boom',gun:6,vehicle:car.id,o:[.5,1,2],r:5.8},game.me.id,false);
        renderStep(.075);renderStep(.093)
      });
      await take('Wreck-fireball');
      await page.evaluate(()=>{for(let i=0;i<6;i++)renderStep(.088)});
      await take('Wreck-plume');
      await page.evaluate(()=>{for(let i=0;i<27;i++)renderStep(.10)});
      await take('Wreck-embers');
      assert.deepEqual(errors,[]);return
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
