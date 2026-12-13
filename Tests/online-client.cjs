// Explicit opt-in only. Starts a real temporary public Cloudflare tunnel.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
async function main(){
  if(process.argv[2]!=='--internet')throw new Error('Pass --internet to run a temporary public playtest.');
  const root=path.resolve(process.argv[3]||'Match');
  const {startOnline}=await import(pathToFileURL(path.join(root,'online.mjs')));
  const session=await startOnline({bots:6});
  const {match}=session;
  let browser;
  try{
    console.log('Public endpoint ready. Checking access restrictions.');
    const target=new URL(match.invite);
    assert.equal((await fetch(target.origin+'/client.mjs')).status,403);
    assert.equal((await fetch(target.origin+'/invite',{method:'POST',headers:{Origin:target.origin,Authorization:'Bearer '+('0'.repeat(32))}})).status,403);
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
    const local=await browser.newPage({viewport:{width:1366,height:768}});
    const remote=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];
    for(const p of [local,remote]){
      p.on('pageerror',e=>errors.push(e.message));
      p.on('response',r=>{if(r.status()>=400)console.log('Request failed',new URL(r.url()).pathname,r.status())});
    }
    const frames=[];
    remote.on('websocket',s=>{
      assert.equal(s.url(),'wss://'+target.host+'/play');
      s.on('framereceived',f=>{const v=JSON.parse(f.payload);if(v.type==='state')frames.push(v.tick)});
    });
    await local.addInitScript(()=>{navigator.clipboard.writeText=async text=>{window.testCopy=text}});
    await local.goto(match.url,{waitUntil:'domcontentloaded'});
    await local.locator('#copyInvite').click({timeout:45000});
    const link=await local.evaluate(()=>window.testCopy);
    assert(link===match.invite,'Host did not copy the complete public link');
    await remote.goto(link,{waitUntil:'commit',timeout:25000});
    await local.waitForFunction(()=>!document.querySelector('#go').disabled,null,{timeout:65000});
    await local.screenshot({path:'.work/online-lobby.jpg',quality:88});
    await local.locator('#handle').fill('Host');
    await local.locator('#go').click();
    await local.locator('#hud').waitFor({state:'visible'});
    console.log('Host online. Waiting for remote Chrome city download.');
    await remote.waitForFunction(()=>document.querySelector('#go')?.disabled===false,null,{timeout:160000});
    assert(await remote.locator('#room').isHidden());
    await remote.locator('#handle').fill('Visitor');
    await remote.locator('#go').click();
    await remote.locator('#hud').waitFor({state:'visible',timeout:22000});
    await remote.keyboard.down('Tab');
    await remote.waitForFunction(()=>['Host','Visitor'].every(s=>document.querySelector('#score').innerText.includes(s)));
    await remote.waitForTimeout(1500);
    await remote.screenshot({path:'.work/online-score.jpg',quality:88});
    assert.equal(match.game.people.size,8);
    assert(frames.length>=5&&frames.at(-1)>frames[0],'WSS did not deliver live updates');
    await local.evaluate(()=>document.exitPointerLock());
    await local.locator('#invitelink').waitFor({state:'visible'});
    assert(await local.locator('#invitelink').inputValue()===link);
    assert.deepEqual(errors,[]);
    console.log('Verified lobby clipboard, guest HTTPS and WSS, shared scoreboard, six bots and pause invite.',frames.length,'guest snapshots.');
  }finally{
    session.close();
    await session.stopped;
    await browser?.close();
    assert((await fetch(match.url,{signal:AbortSignal.timeout(2000)}).catch(()=>null))===null,'Local server still running');
    console.log('Temporary tunnel and test server closed.');
  }
}
main().catch(e=>{console.error(String(e.stack).replace(/https?:\/\/[^\s]+/g,'[address]'));process.exitCode=1});
