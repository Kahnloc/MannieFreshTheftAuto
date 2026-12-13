const {chromium}=require('playwright');
const fs=require('node:fs');
fs.mkdirSync('.work',{recursive:true});
(async()=>{
const {host}=await import('../Match/server.mjs');
const server=await host({port:0,bots:process.argv.includes('--bots')?6:0});
let browser;
try{
browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const page=await browser.newPage({viewport:{width:1366,height:768}});
page.on('console',m=>{if(m.type()==='error')process.exitCode=1;console.log(m.type(),m.text().slice(0,800))});
page.on('pageerror',e=>{process.exitCode=1;console.log('PAGE ERROR',e.stack)});
page.on('requestfailed',r=>console.log('failed',r.url(),r.failure()));
await page.goto(server.url);
await page.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:45000});
await page.evaluate(()=>document.fonts.ready);
await page.waitForTimeout(1000);
await page.screenshot({path:'.work/menu.jpg',quality:89});
if(process.argv.includes('--menu'))return;
if(process.argv.includes('--settings')){
  const check=require('node:assert/strict');
  await page.setViewportSize({width:850,height:455});
  await page.locator('#help').click();
  for(const level of ['fast','ultra','high']){
    await page.locator('#quality').selectOption(level);
    await page.waitForTimeout(500);
    const size=await page.locator('#scene').evaluate(c=>c.width);
    check(level==='fast'?size<850:level==='ultra'?size>850:size===850);
  }
  const box=await page.locator('#resume').boundingBox();
  check(box.y>=0&&box.y+box.height<=455);
  await page.screenshot({path:'.work/settings.jpg',quality:92});
  await page.locator('#resume').click();
  await page.setViewportSize({width:1366,height:768});
  console.log('All three graphics settings and short-screen menu passed');
}
await page.locator('#handle').fill('Sol');
await page.locator('#go').click({timeout:15000});
await page.waitForTimeout(1400);
console.log('p1',await page.evaluate(()=>[!!document.pointerLockElement,document.getElementById('status').innerText,document.getElementById('hud').hidden]));
await page.screenshot({path:'.work/play.jpg',quality:89});
await page.keyboard.down('w');await page.keyboard.down('Shift');await page.waitForTimeout(600);await page.keyboard.up('w');await page.keyboard.up('Shift');
await page.keyboard.press('v');await page.waitForTimeout(750);
await page.screenshot({path:'.work/third.jpg',quality:89});console.log('pos',Array.from(server.game.people.values()).map(p=>[p.x,p.z,p.name]));
if(process.argv.includes('--actions')){
  const check=require('node:assert/strict');
  const g=server.game,p=[...g.people.values()][0];
  const wait=async fn=>{for(let i=0;i<140;i++){if(fn())return;await page.waitForTimeout(25)}throw Error('gameplay timeout')};
  const car=g.cars.find(c=>c.x===7.8);
  Object.assign(p,{x:car.x-2.3,z:car.z,vx:0,vz:0});
  await page.waitForTimeout(350);await page.keyboard.press('e');await wait(()=>p.car===car.id);
  await page.keyboard.down('w');await wait(()=>car.s>6);await page.keyboard.up('w');
  check(car.z<8);await page.screenshot({path:'.work/drive.jpg',quality:89});
  await page.keyboard.press('e');await wait(()=>p.car===-1);
  await page.keyboard.press('v');await page.mouse.down({button:'right'});await wait(()=>p.ads===1);
  await page.screenshot({path:'.work/aim.jpg',quality:89});
  await page.mouse.down();await wait(()=>p.ammo<33);await page.mouse.up();await page.mouse.up({button:'right'});
  await page.keyboard.press('r');await wait(()=>p.load>0);
  await page.keyboard.press('f');await wait(()=>p.cool>0);console.log('Drive, exit, aim, fire, reload, special passed');
}
if(!process.argv.includes('--pair'))return;
const other=await browser.newPage({viewport:{width:850,height:610}});
other.on('pageerror',e=>{process.exitCode=1;console.log('SECOND ERROR',e.message)});
await other.goto(server.url);await other.locator('#handle').fill('Wave');await other.locator('#go').click({timeout:45000});
await other.waitForTimeout(1000);await other.keyboard.down('Tab');await other.waitForTimeout(800);
console.log('score',await other.locator('#score').innerText());
if(!['Sol','Wave'].every(n=>server.game.people.size>=2&&[...server.game.people.values()].some(p=>p.name===n)))throw Error('Join failed');
await other.screenshot({path:'.work/score.jpg'});
}finally{if(browser)await browser.close();server.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
