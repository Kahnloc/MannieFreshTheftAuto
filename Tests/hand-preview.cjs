// Render side views of the actual browser poses. Useful for spotting daylight
// between the glove and prop, clipped cuffs and misplaced finger silhouettes.
const {chromium}=require('playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
  const {host}=await import('../Match/server.mjs');
  const server=await host({port:0,bots:0}),errors=[];
  let chrome;
  try{
    const modes=process.argv.slice(2);
    if(!modes.length)modes.push('arms','body');
    fs.mkdirSync('.work',{recursive:true});
    chrome=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
    const page=await chrome.newPage({viewport:{width:2000,height:1032}});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))});
    await page.route('**/',r=>r.fulfill({body:'<!doctype html><style>body{margin:0;background:#14181f}</style><canvas width="2000" height="1032"></canvas>',contentType:'text/html'}));
    await page.goto(server.url);
    await page.evaluate(async()=>{
      const [T,{GLTFLoader},{RGBELoader},{gear},{blaster},{pose,poseHands},{wardrobe},{frameView},{feel},{orb}]=await Promise.all(
        ['lib/three.js','lib/GLTFLoader.js','lib/RGBELoader.js','sim.mjs','objects.mjs','actors.mjs','cast.mjs','view-rig.mjs','handling.mjs','orbs.mjs'].map(f=>import('/'+f)));
      const output=document.querySelector('canvas'),c=output.getContext('2d');
      const renderer=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true,antialias:true});
      renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.4;
      const scene=new T.Scene(),loader=new GLTFLoader(),hdr=await new RGBELoader().loadAsync('art/env.hdr');
      hdr.mapping=T.EquirectangularReflectionMapping;scene.environment=hdr;scene.environmentIntensity=1.29;
      const painted=(draw,w,h)=>{
        const el=document.createElement('canvas');el.width=w;el.height=h;draw(el.getContext('2d'),w,h);
        const texture=new T.CanvasTexture(el);texture.colorSpace=T.SRGBColorSpace;return texture
      };
      const light=new T.DirectionalLight(0xfff9e4,3.2),rim=new T.DirectionalLight(0xe2f5ff,3.5);
      light.position.set(-4,4,1);rim.position.set(4,3,-2);
      scene.add(light,rim,new T.HemisphereLight(0xffffff,0xefdfd4,1.73));
      const source=async k=>(await loader.loadAsync('art/'+k+'.glb')).scene;
      const models={sling:await source('sling')};
      for(let i=0;i<6;i++)models['cast'+i]=await source('cast'+i);
      const weave=await Promise.all(['weave','weave_n','weave_r'].map(k=>new T.TextureLoader().loadAsync('art/'+k+'.jpg')));
      weave.forEach(t=>t.wrapS=t.wrapT=T.RepeatWrapping);
      const {outfit}=wardrobe(models,{weave},painted);
      const kits=await Promise.all(gear.map(async(_,i)=>blaster(i,await source('kit'+i))));
      const held=new T.Group(),item=orb(painted);
      item.position.set(-.006,-.033,-.004);item.scale.setScalar(.88);held.add(item);
      const w=500,h=344;
      renderer.setSize(w*2,h*2);
      const arms=kits.map((_,i)=>outfit(i%6,true)),players=kits.map((_,i)=>outfit(i%6));
      window.renderPose=mode=>{
        c.fillStyle='#16191d';c.fillRect(0,0,2000,1032);
        const eye=mode.startsWith('eye'),first=eye||mode.startsWith('arms'),reverse=mode.includes('reverse'),far=mode.includes('wide'),grid=mode.includes('grid');
        const load=mode.includes('load')?.75:0,aim=mode.includes('aim');
        const same=mode.includes('cruz')?0:null,preparing=mode.includes('orb');
        for(let i=0;i<(preparing?6:kits.length);i++){
          const body=(first?arms:players)[same??i],gun=preparing?held:kits[i],x=(i%4)*w,y=Math.floor(i/4)*h;
          scene.add(body,gun);body.rotation.y=Math.PI;body.visible=!grid;
          gun.position.set(0,0,0);gun.rotation.set(0,0,0);
          if(first)poseHands(body,load,preparing,i,Number(aim));
          else pose(body,{gun,load,...(mode.includes('moving')?{pitch:.57,speed:6.6,phase:2.4,strafe:.7,duck:.34,recoil:.6}:{})});
          const radius=far?.478:.215;
          const cam=eye?new T.PerspectiveCamera(74,w/h,.033,30):new T.OrthographicCamera(-radius*w/h,radius*w/h,radius,-radius,.01,30);
          const centre=far?new T.Vector3(0,1.389,-.261):gun.localToWorld(new T.Vector3(0,-.064,-.115));
          cam.position.copy(centre).add(new T.Vector3(reverse?4:-4,far?.6:0,far?-2.1:0));
          cam.lookAt(centre);
          if(eye){
            const frame=new T.Group();
            frameView(frame,i,{preparing,ads:Number(aim),tilt:load,sprint:mode.includes('moving')?1:0});
            frame.updateMatrixWorld();
            frame.matrixWorld.clone().invert().decompose(cam.position,cam.quaternion,cam.scale);
            cam.fov=74-(aim?feel(i).zoom:0);
            cam.setViewOffset(1280,720,aim?390:502,346,w,h);
          }
          renderer.render(scene,cam);
          c.fillStyle='#9aa8b1';c.fillRect(x,y,w-2,h-2);
          c.drawImage(renderer.domElement,x,y,w,h);
          if(grid){
            c.font='11px monospace';
            for(let j=-4;j<=4;j++){
              c.fillStyle=j?'#05253b35':'#ef2828c4';
              c.fillRect(x+w/2+(j*.05+.115)*h/(radius*2),y,1,h);
              c.fillRect(x,y+h/2-(j*.05+.064)*h/(radius*2),w,1);
            }
          }
          c.fillStyle='#151e24';c.font='bold 15px Arial';c.fillText(preparing?'Look '+(i+1):i+'  '+gear[i][0],x+10,y+21);
          scene.remove(body,gun)
        }
      }
    });
    for(const mode of modes){
      await page.evaluate(mode=>window.renderPose(mode),mode);
      await page.screenshot({path:'.work/fit-'+mode+'.jpg',clip:{x:0,y:0,width:2000,height:1032},quality:95})
    }
    assert.deepEqual(errors,[]);
    console.log('Verified render for '+modes.join(', '));
  }finally{await chrome?.close();server.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
