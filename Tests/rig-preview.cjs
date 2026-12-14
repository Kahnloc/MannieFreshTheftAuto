// Offline QA only. Render the actual WebGL characters and compare the hit
// volumes with their pose from a second angle, without changing gameplay.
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
    await page.route('**/client.mjs*',async route=>{
      const response=await route.fetch();
      const body=(await response.text()).replace('function state(s){','function state(s){if(window.still)return;')
        .replace('function frame(now){','function frame(now){if(window.still)return;')+'\nwindow.capture={game,engine};';
      await route.fulfill({response,body})
    });
    await page.route('**/scene.mjs*',async route=>{
      const response=await route.fetch();
      await route.fulfill({response,body:(await response.text()).replace('return {draw,effect,quality,','return {draw,effect,quality,cam,runners,')})
    });
    await page.goto(match.url,{waitUntil:'commit'});
    await page.waitForFunction(()=>window.capture?.engine&&!document.querySelector('#go').disabled,null,{timeout:90000});
    await page.locator('#go').click();
    await page.locator('#hud').waitFor({state:'visible',timeout:20000});
    await page.evaluate(async()=>{
      window.still=true;
      const {game,engine}=window.capture;
      const {player}=await import('/sim.mjs'),{hitVolumes,PLAYER_SCALE}=await import('/hit-rig.mjs');
      const T=await import('/lib/three.js');
      const me=game.me;
      Object.assign(me,{x:0,y:0,z:16,a:0,p:-.131,preparing:false,shield:0,ads:1});
      game.vehicles.forEach(c=>{c.x=410;c.z=600});
      game.missing=Object.fromEntries(Array.from({length:500},(_,i)=>[i,9999]));
      for(let i=0;i<250;i++)game.missing['frag'+i]=9999;
      game.people=[me];
      const labels=['Standing','Running','Crouched','Sliding','Jumping','Side view'];
      const poses=[{},{vx:5,gait:1.6,a:Math.PI/2},{duck:true,stance:1},{duck:true,stance:1,slide:26,a:Math.PI/2},{floor:false,vy:5,air:.28,y:.38},{a:-Math.PI/2}];
      for(const [i,opt] of poses.entries()){
        const p=player(i+10,labels[i],(i-2.5)*1.38,9.6,Math.PI);
        game.people.push(Object.assign(p,{lookId:i,shield:0},opt))
      }
      const overlay=document.createElement('canvas');
      overlay.width=innerWidth;overlay.height=innerHeight;overlay.style.cssText='z-index:10;position:absolute;top:0;left:0;pointer-events:none';
      document.body.append(overlay);
      const ctx=overlay.getContext('2d');
      document.getElementById('hud').style.visibility='hidden';
      window.runView=(mode)=>{
        ctx.clearRect(0,0,innerWidth,innerHeight);
        const cam=engine.cam,dist=mode==='distance';
        me.p=dist?-.024:-.124;
        const opponents=game.people.slice(1);
        if(dist)for(const [i,q] of opponents.entries()){
          Object.assign(q,{x:[-5.5,5.5,-7.35,7.35,-5,5][i],z:16-[12,12,30,30,55,55][i],a:Math.PI,y:0,duck:false,slide:0,floor:true,stance:0,vx:0})
        }
        for(let i=0;i<4;i++)engine.draw(game,.08,0);
        function project(point){
          const pos=new T.Vector3(...point).project(cam);
          return [(pos.x+1)*innerWidth/2,(1-pos.y)*innerHeight/2]
        }
        function mark(q){
          for(const {a,b,r,zone} of hitVolumes(q)){
            const [x,y]=project(a),[x2,y2]=project(b);
            ctx.lineCap='round';
            ctx.lineWidth=Math.abs(project([a[0]+r,a[1],a[2]])[0]-x)*2;
            ctx.strokeStyle=zone==='head'?'#ffac2890':zone==='torso'||zone==='shoulders'?'#30c2ff60':'#87fbd654';
            ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke()
          }
        }
        for(const [i,q] of opponents.entries()){
          if(Math.abs(engine.runners.get(q.id).root.scale.y-PLAYER_SCALE)>.0001)throw Error('Wrong actor size');
          if(mode==='zones')mark(q);
          const [x,y]=project([q.x,dist?2.45:2.65,q.z]);
          const name=dist?(16-q.z)+' m':labels[i];
          ctx.font='bold 16px Arial';ctx.textAlign='center';
          const w=ctx.measureText(name).width+20;
          ctx.fillStyle='#061323cd';ctx.fillRect(x-w/2,y-18,w,26);ctx.fillStyle='white';ctx.fillText(name,x,y)
        }
      }
    });
    for(const name of ['poses','zones','distance']){
      await page.evaluate(name=>window.runView(name),name);
      await page.screenshot({path:'Dist/Playtest-10-'+name+'.jpg',quality:95,timeout:60000})
    }
    assert.deepEqual(errors,[]);console.log('Six pose overlays and 12, 30, 55 m sightlines captured.')
  }finally{await browser?.close();match.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
