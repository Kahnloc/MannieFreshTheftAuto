// Contact sheet of the four new in-game assemblies under the same HDR sky.
// Usage with Playwright installed: node Tests/fleet-preview.cjs
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  try{
    const page=await browser.newPage({viewport:{width:1800,height:1120}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    await page.route('http://assets.local/**',r=>{
      const p=new URL(r.request().url()).pathname.slice(1);
      if(!p)return r.fulfill({body:'<!doctype html><style>body{margin:0;background:#121820}canvas{display:block}</style><canvas width="1800" height="1120"></canvas>',contentType:'text/html'});
      const ext=p.split('.').pop();
      return r.fulfill({path:path.resolve('Match/public',p),contentType:({ttf:'font/ttf',jpg:'image/jpeg',glb:'model/gltf-binary',hdr:'application/octet-stream'})[ext]||'text/javascript'})
    });
    await page.goto('http://assets.local/');
    await page.evaluate(async()=>{
      const [T,{GLTFLoader},{RGBELoader},{fleet},{fit},{rollVehicle}]=await Promise.all(['lib/three.js','lib/GLTFLoader.js','lib/RGBELoader.js','city.mjs','objects.mjs','motors.mjs'].map(n=>import('/'+n)));
      const display=new FontFace('Display','url(/art/anton.ttf)');await display.load();document.fonts.add(display);
      const ctx=document.querySelector('canvas').getContext('2d');
      const gl=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}),scene=new T.Scene();
      gl.setSize(1800,1120);gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.18;
      gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFSoftShadowMap;
      const env=await new RGBELoader().loadAsync('art/env.hdr');
      env.mapping=T.EquirectangularReflectionMapping;
      const limit=T.DataUtils.toHalfFloat(9);
      for(let i=0;i<env.image.data.length;i++)if(env.image.data[i]>limit)env.image.data[i]=limit;
      scene.background=new T.Color(0x8d969f);scene.environment=env;scene.environmentIntensity=.83;
      const sun=new T.DirectionalLight(0xffe6c9,3.16);
      sun.castShadow=true;sun.position.set(4,6,-3);
      sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-4,right:4,bottom:-4,top:4,near:.1,far:20});
      sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00012;sun.shadow.normalBias=.003;
      scene.add(sun,new T.HemisphereLight(0xc6defc,0xe0c2a1,1.08));
      const load=new T.TextureLoader();
      const [map,normalMap,roughnessMap]=await Promise.all(['','_n','_r'].map(async suffix=>{
        const t=await load.loadAsync('art/asphalt'+suffix+'.jpg');t.wrapS=t.wrapT=T.RepeatWrapping;
        t.repeat.set(11,11);t.anisotropy=8;return t
      }));
      map.colorSpace=T.SRGBColorSpace;
      const plane=new T.Mesh(new T.PlaneGeometry(100,100),new T.MeshStandardMaterial({map,normalMap,roughnessMap,roughness:.86,normalScale:new T.Vector2(.38,.38)}));
      plane.receiveShadow=true;plane.rotation.x=-Math.PI/2;scene.add(plane);
      const backing=document.createElement('canvas');backing.width=backing.height=256;
      const a=backing.getContext('2d'),grad=a.createRadialGradient(128,128,6,128,128,127);
      grad.addColorStop(0,'rgba(0,0,0,.96)');grad.addColorStop(.52,'rgba(6,5,4,.75)');grad.addColorStop(1,'rgba(0,0,0,0)');
      a.fillStyle=grad;a.fillRect(0,0,256,256);
      const shade=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({transparent:true,map:new T.CanvasTexture(backing),depthWrite:false}));
      shade.rotation.x=-Math.PI/2;shade.position.y=.006;scene.add(shade);
      const loader=new GLTFLoader();
      for(const t of [9,10,11,12]){
        const i=t-9,m=fleet[t],bike=i>=2,pad=m[6],root=new T.Group();
        const low=await loader.loadAsync('art/v'+t+'.glb'),hi=await loader.loadAsync('art/motor'+t+'.glb');
        root.add(fit(low.scene.children[0],[m[5],m[7],m[6]]));scene.add(root);
        rollVehicle(root,{t,hp:m[8],s:0,dmg:[0,0,0,0],lean:0,down:0,braking:0},0,1,{['motor'+t]:hi.scene},t);
        shade.scale.set(m[5]*1.8,pad*1.58,1);
        const cam=new T.PerspectiveCamera(21.8,900/560,.02,200);
        const angle=[.85,-.91,1.27,-1.04][i],d=pad*(bike?2.25:1.948);
        cam.position.set(Math.sin(angle)*d,(bike?.984:1.0)+pad*(bike?.36:.52),-Math.cos(angle)*d);
        cam.lookAt(0,m[7]*(bike?.46:.435),0);
        gl.render(scene,cam);
        const x=900*(i%2),y=i<2?0:560;
        ctx.save();ctx.translate(x,y);
        ctx.drawImage(gl.domElement,1,1,898,558);
        const g=ctx.createLinearGradient(0,418,0,559);
        g.addColorStop(0,'rgba(11,19,29,0)');g.addColorStop(1,'rgba(6,12,20,.94)');ctx.fillStyle=g;ctx.fillRect(0,418,900,142);
        ctx.fillStyle='#d7ff41';ctx.fillRect(36,480,5,47);
        ctx.font='37px Display';ctx.fillStyle='#fff';ctx.fillText(m[0].toUpperCase(),58,522);
        ctx.textAlign='right';ctx.font='bold 15px Arial';ctx.letterSpacing='2px';ctx.fillStyle='#d7ff41';
        ctx.fillText(['SPORT SEDAN','BERLINETTA','SUPERMOTO','SUPERBIKE'][i],866,517);
        ctx.restore();scene.remove(root)
      }
    });
    if(errors.length)throw Error(errors[0].slice(0,360));
    fs.mkdirSync('Dist',{recursive:true});
    await page.screenshot({path:'Dist/Port-Sol-Fleet.jpg',quality:95})
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
