// Staged views of the shipped renderer. Hide the HUD and narrow the camera
// for the cast portraits. No external models or baked backdrops.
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
      await route.fulfill({response,body:(await response.text()).replace('return {draw,effect,quality,','return {draw,effect,quality,cam,runners,').replace('cam.updateProjectionMatrix();populate','if(window.lens)cam.fov=window.lens;cam.updateProjectionMatrix();populate').replace('springs.update(dt);','arms.visible=false;springs.update(dt);')})
    });
    await page.goto(match.url,{waitUntil:'commit'});
    await page.waitForFunction(()=>window.capture?.engine&&!document.querySelector('#go').disabled,null,{timeout:90000});
    await page.locator('#go').click();
    await page.locator('#hud').waitFor({state:'visible',timeout:20000});
    await page.evaluate(()=>{
      window.still=true;document.getElementById('hud').style.visibility='hidden';
      const {game,engine,w}=window.capture;
      engine.quality('ultra');game.people=[game.me];game.missing=Object.fromEntries(w.items.map((_,i)=>[i,9999]));
      window.view=([name,x,z,tx,tz,p,y=0,lens=0,looks=[]])=>{
        window.lens=lens;
        Object.assign(game.me,{x,y,z,a:Math.atan2(tx-x,z-tz),p,shield:0,ads:0,vx:0,vz:0});
        game.people=[game.me,...looks.map((lookId,i)=>{
          const step=i-(looks.length-1)*.5;
          return {...game.me,id:70+lookId,name:'',lookId,gun:[0,3,1,5,4,0][lookId],
            x:tx+step*(looks.length===6?.98:1.06),z:tz+.17*Math.abs(step),a:Math.PI+[.34,-.44,-.41,.39,-.35,.32][lookId],
            p:-.47-.06*(i%3),ads:0,sway:0,climb:0}
        })];
        for(let i=0;i<3;i++)engine.draw(game,.062,1);
        return 'rendered'
      }
    });
    const scenes=[
      ['Crew',0,20,0,14.6,-.117,0,40,[1,2,0,4,3,5]],
      ['Trio',0,20,0,14.4,-.068,0,23,[2,0,4]],
      ['Cast',0,20,0,14.2,-.103,0,38,[2,1,0,4,5,3]],
      ['Model',33.75,38.38,34.7,41.11,-.028,.75],
      ['Crane',142,-4,78,44,.07,35,59],
      ['Port',-9,15,20,80,.26],
      ['Promenade',10,9,65,68,.353,0,62],
      ['Pacific',-18,66,39.5,85.5,.085,34,57],
      ['Mirador',-128,-49,-85,-85,.15,29,56],
      ['Quay',-130,-11,-85,-39,.078,30,55],
      ['Seabank',-130,5,-85,39,.028,31,55],
      ['Vista',3,-45,-39.5,-85.5,.13,39,68],
      ['Foundry',117,-32,85,37,.372,0,50],
      ['Canopy',-111,126,-85,85,.094,28,60],
      ['Jetty',11,-122,40,-164,.15,31,55],
      ['Atrium',-134,-14,-165,-40,.08,17,50],
      ['Arc',114,-56,164,-85,.117,32,55],
      ['Exchange',123,47,164,85,.066,17,40],
      ['Towers',95,-101,-19,14,.009,52],
      ['Skyway',-165,4.6,19,21,-.016,49],
      ['Block',45.5,40.9,44.25,37.85,-.23,1.16,53],
      ['Works',30,50,26.8,51.28,-.16,.75,43],
      ['Boulevard',-4,-31,-71,-61,.366,0,58],
      ['Crown',-139,-2,-83,-80,-.447,93,50],
      ['Quayside',-147,-5,-45,-64,.268,0,54],
      ['Highline',-14,131,53,65,-.386,83,53],
      ['Yards',143,-9,75,42,-.19,78,52],
      ['Avenue',13,125,51,79,.47,0,60],
      ['Gardens',-123,122,-85,74,.417,0,58],
      ['Tideline',-4,26,-37,-41,.47]
    ];
    for(const view of scenes){
      if(process.argv[2]&&!process.argv.slice(2).includes(view[0]))continue;
      console.log(view[0],await page.evaluate(v=>window.view(v),view));
      await page.screenshot({path:'Dist/Playtest-19-'+view[0]+'.jpg',quality:95,timeout:60000})
    }
    assert.deepEqual(errors,[])
  }finally{await browser?.close();match.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
