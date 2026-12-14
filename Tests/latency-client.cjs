// Two real clients with an ordered, delayed WebSocket transport. The default
// recorder isolates simulation timing. --render also draws both WebGL scenes.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const render=process.argv.includes('--render');
(async()=>{
  const {pathToFileURL}=require('node:url'),path=require('node:path');
  const {host}=await import(pathToFileURL(path.resolve(process.env.TEST_MATCH||'Match','server.mjs')));
  const s=await host({port:0,bots:0}),errors=[],timers=new Set();
  let browser,closing=false;
  try{
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows',
      ...(render?['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']:[])]});
    async function enter(name){
      const page=await browser.newPage({viewport:{width:720,height:390},hasTouch:true,isMobile:true});
      page.on('pageerror',e=>errors.push(e.message));
      await page.routeWebSocket('**/play',ws=>{
        const peer=ws.connectToServer();
        const delayed=dest=>{
          let last=0,n=0;
          return data=>{
            const now=Date.now();
            // 170-260 ms base round trip with jitter and brief packet bunching.
            last=Math.max(last+2,now+85+[5,40,0,45,10,15,35,25][n++%8]);
            const t=setTimeout(()=>{
              timers.delete(t);
              if(!closing)dest.send(data)
            },last-now);
            timers.add(t)
          }
        };
        ws.onMessage(delayed(peer));peer.onMessage(delayed(ws))
      });
      await page.route('**/scene.mjs',route=>route.fulfill({
        contentType:'text/javascript',body:`
          ${render?"import {renderCity as render} from './scene.mjs?full';":"const render=()=>({quality(){},effect(){},draw(){}});"}
          export async function renderCity(...args){
            const engine=await render(...args),draw=engine.draw;
            window.framesListData=[];
            engine.draw=(game,...rest)=>{
              const p=game.me,q=game.people.find(o=>o!==p);
              if(p&&q)window.framesListData.push([performance.now(),p.z,q.z,game.viewTick,game.tick]);
              draw(game,...rest)
            };
            return engine
          }
        `
      }));
      await page.goto(s.url);
      await page.locator('#handle').fill(name);
      await page.locator('#touchMode').click();
      await page.locator('#go').click({timeout:90000});
      await page.locator('#hud').waitFor({state:'visible',timeout:10000});
      return page
    }
    const a=await enter('First'),b=await enter('Second');
    await Promise.all([a,b].map(p=>p.waitForFunction(()=>window.framesListData?.length>8)));
    const [first,second]=s.game.people.values();
    assert.equal(first.name,'First');assert.equal(second.name,'Second');
    await a.bringToFront();
    const start=first.z;
    await a.keyboard.down('w');
    await a.waitForTimeout(1950);
    await a.keyboard.up('w');
    await a.waitForTimeout(render?2000:900);
    const views=await Promise.all([a,b].map(p=>p.evaluate(()=>window.framesListData)));
    assert(start-first.z>7,'first client reached the host');
    for(const [index,frames] of views.entries()){
      const axis=index+1;
      const delta=frames.slice(1).map((v,i)=>v[axis]-frames[i][axis]);
      const moving=delta.filter(d=>d<-.005);
      const largest=Math.max(...delta.map(Math.abs));
      console.log(index?'Remote':'Self','frames',frames.length,'moving',moving.length,'max step',largest.toFixed(3),'m','end error',Math.abs(frames.at(-1)[axis]-first.z).toFixed(3));
      assert(moving.length>45,'movement continued between packets');
      assert(largest<.6,'no large position jump');
      assert(Math.abs(frames.at(-1)[axis]-first.z)<.05,'client converged to authority');
      for(let i=1;i<frames.length;i++){
        const v=frames[i],prev=frames[i-1];
        assert(v[3]<=v[4]&&v[3]>=prev[3],'invalid view tick '+JSON.stringify([prev,v]))
      }
    }
    assert.deepEqual(errors,[]);
    console.log('Two Chrome clients passed with delayed, uneven input and snapshots.')
  }finally{
    closing=true;for(const timer of timers)clearTimeout(timer);
    await browser?.close();s.close()
  }
})().catch(e=>{console.error(e);process.exitCode=1});
