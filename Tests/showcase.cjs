const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const {host}=await import('../'+(process.argv[2]||'Match')+'/server.mjs');
 const server=await host({port:0,bots:0});
 let browser;
 try{
   browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
   const p=await browser.newPage({viewport:{width:1440,height:810}});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-1150))});
   await p.goto(server.url);
   await p.locator('#showcase').waitFor({timeout:60000});
   fs.mkdirSync('Dist',{recursive:true});
   for(const title of ['Ferrari','Mercedes','Ducati','Aprilia']){
     assert((await p.locator('#showName').innerText()).toLowerCase().includes(title.toLowerCase()));
     await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1)))));
     await p.screenshot({path:'Dist/'+title+'-lobby.jpg',quality:94});
     await p.locator('#nextCar').click();
     console.log(title)
   }
   await p.keyboard.press('ArrowLeft');
   assert.match(await p.locator('#showName').innerText(),/Aprilia/i);
   await p.setViewportSize({width:850,height:455});
   for(const pair of [['header','#showcase'],['#showcase','main']]){
     const [a,b]=await Promise.all(pair.map(sel=>p.locator(sel).boundingBox()));
     if(pair[0]==='header')continue;
     assert(a.x>b.x+b.width||a.y+a.height<=b.y)
   }
   await p.screenshot({path:'.work/small-06.jpg',quality:92});
   assert.deepEqual(errors,[])
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

