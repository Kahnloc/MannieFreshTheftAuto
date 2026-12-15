// Stage the prediction event in the shipped renderer to inspect flash alignment.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
  const {host}=await import('../Match/server.mjs');
  const match=await host({port:0,bots:0}),errors=[];
  let browser;
  try{
    fs.mkdirSync('.work',{recursive:true});
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
    const page=await browser.newPage({viewport:{width:1088,height:612}});
    page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
    page.on('console',msg=>{if(msg.type()==='error'){errors.push(msg.text());console.error(msg.text().slice(0,850))}});
    await page.route('**/client.mjs*',async route=>{
      const response=await route.fetch();
      const body=(await response.text()).replace('function state(s){','function state(s){if(window.still)return;')
        .replace('function frame(now){','function frame(now){if(window.still)return;')+'\nwindow.capture={game,engine,w};';
      await route.fulfill({response,body})
    });
    await page.goto(match.url,{waitUntil:'commit'});
    await page.waitForFunction(()=>window.capture?.engine&&!document.querySelector('#go').disabled,null,{timeout:90000});
    await page.locator('#go').click();
    await page.locator('#hud').waitFor({state:'visible',timeout:20000});
    await page.evaluate(()=>{
      window.still=true;document.getElementById('hud').style.visibility='hidden';
      const {game,engine,w}=window.capture;
      engine.quality('ultra');game.people=[game.me];game.missing=Object.fromEntries(w.items.map((_,i)=>[i,9999]));

      window.view=(id,step,ion)=>{
        Object.assign(game.me,{x:0,z:20,y:0,a:0,p:-.03,gun:id,ads:0,shield:0,load:0,climb:0,sway:0,tersla:ion?120:0});
        game.third=false;
        for(let j=0;j<14;j++)engine.draw(game,.05,1);
        engine.effect({type:'fire',gun:id,serial:id+1,id:game.me.id,o:[0,1.65,20],predicted:true,electric:ion,ends:[]},game.me.id,false);
        for(let j=0;j<=step;j++)engine.draw(game,.016,1.7+j*.016);
      }
    });
    for(const id of (process.argv.slice(2).length?process.argv.slice(2).map(Number):[0,1,2,3,4,5,6,7,8,9,10])){
      await page.evaluate(k=>window.view(k,1,k===10),id);
      await page.screenshot({path:'.work/flash'+id+'.jpg',quality:95});
      console.log('Fired',id)
    }
    assert.deepEqual(errors,[])
  }finally{await browser?.close();match.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
