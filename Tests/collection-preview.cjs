// Render the actual eleven GLBs for an art review. No live player is needed.
const {chromium}=require('playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
  const {host}=await import('../Match/server.mjs');
  const s=await host({port:0,bots:0});
  let chrome;
  try{
    fs.mkdirSync('Dist',{recursive:true});
    const mobile=process.argv.includes('--mobile'),errors=[];
    chrome=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
    const page=await chrome.newPage({viewport:{width:1800,height:1490}});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))});
    await page.route('**/',r=>r.fulfill({body:'<!doctype html><style>@font-face{font-family:Anton;src:url(art/anton.ttf)}body{margin:0;background:#14181f}</style><canvas></canvas>',contentType:'text/html'}));
    await page.goto(s.url);
    await page.evaluate(async mobile=>{
      const [T,{GLTFLoader},{RGBELoader},{gear},{blaster,detailFinish}]=await Promise.all(
        ['lib/three.js','lib/GLTFLoader.js','lib/RGBELoader.js','sim.mjs','objects.mjs'].map(f=>import('/'+f)));
      const output=document.querySelector('canvas'),c=output.getContext('2d');
      output.width=innerWidth;output.height=innerHeight;
      await document.fonts.load('44px Anton');
      const engine=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true,antialias:true});
      engine.toneMapping=T.ACESFilmicToneMapping;engine.toneMappingExposure=1.18;
      const scene=new T.Scene(),loader=new GLTFLoader(),hdr=await new RGBELoader().loadAsync('art/env.hdr');
      hdr.mapping=T.EquirectangularReflectionMapping;scene.environment=hdr;scene.environmentIntensity=1.2;
      const maps={alloy:await Promise.all(['alloy','alloy_n','alloy_r'].map(k=>new T.TextureLoader().loadAsync('art/'+k+'.jpg')))};
      for(const tex of maps.alloy)tex.wrapS=tex.wrapT=T.RepeatWrapping;
      const key=new T.DirectionalLight(0xfff1dd,2.75),rim=new T.DirectionalLight(0xe8f4ff,3.9);
      key.position.set(-4,6,2);rim.position.set(2,5,-4);
      scene.add(key,rim,new T.HemisphereLight(0xe2eeff,0xdbcbc3,1.26));
      const text=(msg,x,y,size,col='#f2f3ef',font='Anton')=>{
        c.fillStyle=col;c.font=size+'px '+font;c.fillText(msg,x,y)
      };
      c.fillStyle='#10161c';c.fillRect(0,0,output.width,output.height);
      text('BREAKLINE',38,79,58);text('PORT SOL   /   PLAYTEST 09',308,76,25,'#cbfc58','monospace');
      c.textAlign='right';text(mobile?'MOBILE   /   11 MODELS':'DESKTOP   /   11 MODELS',1760,73,22,'#a5b4c6','monospace');c.textAlign='left';
      for(const [n,i] of [1,8,0,2,9,3,4,10,5,6,7].entries()){
        const w=n<2?860:570,h=328,x=34+(n<2?n*870:(n-2)%3*580),y=111+(n<2?0:1+Math.floor((n-2)/3))*338;
        const bg=c.createLinearGradient(x,y,x,y+h);
        bg.addColorStop(0,'#414d59');bg.addColorStop(1,'#222b34');
        c.fillStyle=bg;c.fillRect(x,y,w,h);
        const art=(await loader.loadAsync('art/'+(mobile?'mobile/':'')+'kit'+i+'.glb')).scene;
        const root=detailFinish(blaster(i,art),maps),model=new T.Group();
        root.position.sub(new T.Box3().setFromObject(root).getCenter(new T.Vector3()));
        model.add(root);model.rotation.set(-.055,Math.PI/2+.29,0);
        scene.add(model);
        const box=new T.Box3().setFromObject(model,true),span=box.getSize(new T.Vector3());
        model.position.sub(box.getCenter(new T.Vector3()));
        const q=Math.max(span.x/((w-68)/h),span.y/.685)/2;
        const cam=new T.OrthographicCamera(-q*w/h,q*w/h,q,-q,.01,20);
        cam.position.set(0,1.05,5);cam.lookAt(0,0,0);
        engine.setSize(w*2,h*2);engine.render(scene,cam);
        c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
        c.shadowColor='#080d14cc';c.shadowOffsetY=14;c.shadowBlur=18;
        c.drawImage(engine.domElement,x,y-14,w,h);c.restore();
        const [label,kind]=gear[i];
        text(label.toUpperCase(),x+23,y+h-22,29);
        c.textAlign='right';text(kind.toUpperCase(),x+w-20,y+h-23,18,'#'+gear[i][9],'monospace');c.textAlign='left';
        scene.remove(model);
        root.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();for(const tex of new Set([o.material.map,o.material.normalMap,o.material.roughnessMap]))tex.dispose()}})
      }
      engine.dispose()
    },mobile);
    assert.deepEqual(errors,[]);
    await page.screenshot({path:'Dist/Port-Collection'+(mobile?'-Mobile':'')+'.jpg',quality:95});
    console.log('Rendered the '+(mobile?'mobile':'desktop')+' collection')
  }finally{await chrome?.close();s.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
