// Capture the real downtown renderer with the HUD and view model hidden.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
  const {host}=await import('../Match/server.mjs');
  const match=await host({port:0,bots:0}),errors=[];
  let browser;
  try{
    fs.mkdirSync('Dist',{recursive:true});
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
    const page=await browser.newPage({viewport:{width:1600,height:900}});
    page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
    page.on('console',msg=>{if(msg.type()==='error'){errors.push(msg.text());console.error(msg.text().slice(0,850))}});
    await page.route('**/client.mjs*',async route=>{
      const response=await route.fetch();
      const body=(await response.text()).replace('function state(s){','function state(s){if(window.still)return;')
        .replace('function frame(now){','function frame(now){if(window.still)return;')+'\nwindow.capture={game,engine,w};';
      await route.fulfill({response,body})
    });
    await page.route('**/scene.mjs*',async route=>{
      const response=await route.fetch();
      await route.fulfill({response,body:(await response.text()).replace('return {draw,effect,quality,','return {draw,effect,quality,cam,runners,').replace('springs.update(dt);','arms.visible=false;springs.update(dt);')})
    });
    await page.goto(match.url,{waitUntil:'commit'});
    await page.waitForFunction(()=>window.capture?.engine&&!document.querySelector('#go').disabled,null,{timeout:90000});
    await page.locator('#go').click();
    await page.locator('#hud').waitFor({state:'visible',timeout:20000});
    await page.evaluate(()=>{
      window.still=true;document.getElementById('hud').style.visibility='hidden';
      const {game,engine,w}=window.capture;
      game.people=[game.me];game.missing=Object.fromEntries(w.items.map((_,i)=>[i,9999]));
      window.view=([name,x,z,tx,tz,p])=>{
        Object.assign(game.me,{x,y:0,z,a:Math.atan2(tx-x,z-tz),p,shield:0,ads:0,vx:0,vz:0});
        for(let i=0;i<2;i++)engine.draw(game,.062,1);
        return 'rendered'
      }
    });
    const scenes=[
      ['Tideline',-38.6,-32.4,-40,-46,-.026],
      ['Rio',-44.7,35.3,-38,44.6,-.03],
      ['Helios',39.6,34.5,39,41.6,-.064],
      ['Lounge',-35,42.5,-40,33,.008],
      ['Collection',39.4,40.4,44.9,36.8,.032],
      ['Side-room',-32.65,53.65,-28.95,49.4,-.024],
      ['Hotel-entrance',-30,-17,-41,-27,.135],
      ['Plaza',-5,19,-38,39,.207],
      ['Gallery-entrance',30,16,40,27,.172],
      ['Glass-Mile',4,-194,-8,-110,.148]
    ];
    for(const view of scenes){
      if(process.argv[2]&&!process.argv.slice(2).includes(view[0]))continue;
      console.log(view[0],await page.evaluate(v=>window.view(v),view));
      await page.screenshot({path:'Dist/Playtest-11-'+view[0]+'.jpg',quality:95,timeout:60000})
    }
    assert.deepEqual(errors,[])
  }finally{await browser?.close();match.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
