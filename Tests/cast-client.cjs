// Real Chrome input against a local host. Only the pickup test and
// the group portrait use staged player positions.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
  const {host}=await import('../Match/server.mjs');
  const s=await host({port:0,bots:0});
  let browser;
  try{
    fs.mkdirSync('Dist',{recursive:true});
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
    const p=await browser.newPage({viewport:{width:1366,height:768}}),errors=[],events=[];
    p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,350));errors.push(m.text())}});
    p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
    p.on('websocket',ws=>ws.on('framereceived',({payload})=>{
      const data=JSON.parse(payload);if(data.events)events.push(...data.events)
    }));
    const until=async(check,msg)=>{
      const stop=Date.now()+10000;
      while(!check()&&Date.now()<stop){assert.deepEqual(errors,[]);await p.waitForTimeout(40)}
      assert(check(),msg)
    };
    const snap=async name=>{await p.waitForTimeout(560);await p.screenshot({path:'Dist/'+name+'.jpg',quality:94})};
    await p.goto(s.url,{waitUntil:'commit'});
    await p.locator('#go:enabled').waitFor({timeout:125000});
    await p.locator('#chooseLook').click();await snap('Characters');
    await p.getByRole('button',{name:'Jade',exact:true}).click();
    await p.locator('#handle').fill('Sunset');
    await p.locator('#go').click();
    await p.waitForFunction(()=>document.pointerLockElement&&!document.querySelector('#hud').hidden);
    const [me]=s.game.people.values();assert.equal(me.lookId,1);
    const duck=expected=>until(()=>me.duck===expected,'expected crouch '+expected);
    await p.keyboard.down('ControlLeft');await duck(true);
    await p.keyboard.down('ControlRight');await p.keyboard.up('ControlLeft');await p.waitForTimeout(220);await duck(true);
    await p.keyboard.up('ControlRight');await duck(false);
    await p.keyboard.down('c');await duck(true);
    await p.keyboard.down('c');await p.keyboard.up('c');await p.waitForTimeout(250);await duck(true);
    await p.keyboard.press('ControlLeft');await p.waitForTimeout(160);await duck(true);
    await p.keyboard.press('c');await duck(false);
    await p.keyboard.down('ControlRight');await duck(true);
    await p.keyboard.press('c');await p.keyboard.up('ControlRight');await p.waitForTimeout(200);await duck(true);
    await p.keyboard.press('c');await duck(false);
    console.log('Character choice, both Ctrl keys, repeat suppression and independent C toggle passed');
    for(const shift of ['ShiftLeft','ShiftRight']){
      await p.keyboard.press('c');await duck(true);
      await p.keyboard.down(shift);await duck(false);
      await p.keyboard.press('c');await p.waitForTimeout(160);await duck(false);
      await p.keyboard.up(shift);await p.waitForTimeout(160);await duck(false);
      await p.keyboard.press('c');await duck(true);
      await p.keyboard.press(shift);await duck(false);
    }
    await p.keyboard.press('c');await duck(true);
    await p.keyboard.down('ControlLeft');await p.keyboard.press('ShiftRight');
    await p.waitForTimeout(160);await duck(true);
    await p.keyboard.up('ControlLeft');await duck(false);
    await p.keyboard.down('ShiftRight');await p.keyboard.down('ShiftLeft');
    await p.keyboard.up('ShiftRight');await p.keyboard.down('w');
    await until(()=>Math.hypot(me.vx,me.vz)>5.6,'remaining Shift should still sprint');
    await p.keyboard.press('c');await until(()=>me.slide>0,'sprint slide');
    await p.keyboard.up('w');await p.keyboard.up('ShiftLeft');await duck(false);
    console.log('Both Shift keys cancel toggled crouch, including a tap, preserving held Ctrl and a sprint slide');
    const [x,z]=s.game.w.refills.at(-8);
    Object.assign(me,{x,z:z+5,grenades:1,vx:0,vz:0});
    await snap('Grenade-refill');
    await p.keyboard.down('w');
    try{await until(()=>me.grenades===3,'auto refill')}finally{await p.keyboard.up('w')}
    await until(()=>events.some(e=>e.type==='refill'&&e.id===me.id&&e.added===2),'pickup receipt');
    await p.waitForFunction(()=>document.querySelector('#frags b').textContent==='3');
    console.log('Gold pickup restored two charges, server and HUD both read three');
    Object.assign(me,{x:0,z:20,vx:0,vz:0});
    for(let i=0;i<6;i++){
      const q=s.game.add(['Cruz','Jade','Miles','Rae','Stone','Noa'][i],false,3,i);
      Object.assign(q,{x:(i-2.5)*1.24,z:16.2+Math.abs(i-2.5)*.26,a:Math.PI+(i-2.5)*.14,p:-.26,shield:0});
    }
    await p.waitForFunction(()=>!document.querySelector('#toast').textContent);
    await snap('Port-Sol-Crew');
    await p.keyboard.press('v');await snap('Shoulder-view');
    await p.keyboard.press('c');await duck(true);
    await p.evaluate(()=>window.dispatchEvent(new Event('blur')));await duck(false);
    assert.deepEqual(errors,[]);
    console.log('Six models visible together and crouch cleared on blur')
  }finally{await browser?.close();s.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
