// Standalone turn and pose checks using the same GLBs and skeleton as the match.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
  const {host}=await import('../Match/server.mjs');
  const server=await host({port:0,bots:0});
  let chrome;
  try{
    const mobile=process.argv.includes('--mobile');
    const pose=process.argv.includes('--pose');
    const cards=process.argv.includes('--cards');
    const portrait=process.argv.includes('--portrait');
    const errors=[];
    chrome=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
    const page=await chrome.newPage({viewport:{width:cards?1800:1500,height:cards?386:portrait?826:1050}});
    page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,250))});
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text().slice(0,600))}});
    await page.route('**/',r=>r.fulfill({body:'<!doctype html><body style="margin:0;background:#a5b1b5"><canvas></canvas>',contentType:'text/html'}));
    await page.goto(server.url);
    const files=await page.evaluate(async ({mobile,pose:action,portrait,cards})=>{
      const [T,{GLTFLoader},{pose},{wardrobe}]=await Promise.all(['lib/three.js','lib/GLTFLoader.js','actors.mjs','cast.mjs'].map(f=>import('/'+f)));
      const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
      canvas.width=innerWidth;canvas.height=innerHeight;
      const gl=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,alpha:true}),scene=new T.Scene();
      const w=innerWidth/6,h=cards?innerHeight:innerHeight/2,files=[];
      gl.setSize(w*2,h*2);gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.14;
      const sun=new T.DirectionalLight(0xffecd7,2.2),rim=new T.DirectionalLight(0xffe8db,2.1);
      sun.position.set(-3,5,4);rim.position.set(2,3,-3);
      scene.add(sun,rim,new T.HemisphereLight(0xdfeeff,0xf6d8d0,1.58));
      const radius=cards?.32:portrait?.197:.974;
      const cam=new T.OrthographicCamera(-radius*w/h,radius*w/h,radius,-radius,.01,24);
      const loader=new GLTFLoader(),source=async k=>(await loader.loadAsync('art/'+k+'.glb')).scene;
      const models={sling:await source('sling')};
      const texLoader=new T.TextureLoader(),weave=await Promise.all(['weave','weave_n','weave_r'].map(k=>texLoader.loadAsync('art/'+k+'.jpg')));
      for(const t of weave)t.wrapS=t.wrapT=T.RepeatWrapping;
      const painted=(draw,w,h)=>{
        const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
        const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;return texture
      };
      for(let i=0;i<6;i++)models['cast'+i]=await source((mobile?'mobile/':'')+'cast'+i);
      const {outfit}=wardrobe(models,{weave},painted);
      for(let i=0;i<6;i++){
        const obj=models['cast'+i].children[0];
        if(!obj.isSkinnedMesh||!obj.geometry.attributes._fabric||obj.skeleton.bones.length!==14)throw new Error('Incomplete character '+i);
        const body=outfit(i);
        scene.add(body);
        if(cards){
          for(const s of [-1,1]){
            const i=s<0?2:8,bones=body.skeleton.bones;
            for(let j=0;j<3;j++){
              const joint=bones[i+j],pivot=bones[i].position.clone();
              joint.rotation.set(-.08,0,-1.36*s);
              joint.position.sub(pivot).applyQuaternion(joint.quaternion).add(pivot)
            }
          }
          const a=[-.51,.43,-.27,.39,-.49,.54][i];
          body.rotation.y=a;body.skeleton.bones[1].rotation.set(.04,-.48*a,-.025);
          body.skeleton.bones[0].rotation.x=.022;
          const center=1.537;
          cam.position.set(0,center+.035,4);cam.lookAt(0,center,0);
          body.updateMatrixWorld(true);body.skeleton.update();
          gl.render(scene,cam);
          const card=document.createElement('canvas');card.width=w;card.height=h;
          const c=card.getContext('2d'),g=c.createLinearGradient(0,0,w,h);
          g.addColorStop(0,'#506979');g.addColorStop(1,'#b7c9ca');c.fillStyle=g;c.fillRect(0,0,w,h);
          c.drawImage(gl.domElement,0,0,w,h);files.push(card.toDataURL('image/jpeg',.94).split(',')[1]);
          ctx.drawImage(card,i*w,0);scene.remove(body);continue
        }
        for(let j=0;j<2;j++){
          const mode=action?[{speed:6.5,phase:.7},{speed:6.5,phase:2.4},{jump:true},{duck:1},{hurt:.8},{slide:true}][i]:{};
          if(action&&j)Object.assign(mode,{ride:true,ducati:i%3===2,sxv:i%3===1});
          pose(body,mode);body.rotation.y=action?-.96:j?(portrait?-.69:Math.PI):.08;body.updateMatrixWorld(true);body.skeleton.update();
          const center=portrait?body.skeleton.bones[1].position.y+.086:action?.84:.91;
          cam.position.set(0,center+.085,4);cam.lookAt(0,center,0);
          gl.render(scene,cam);ctx.drawImage(gl.domElement,i*w,j*h,w,h)
        }
        scene.remove(body)
      }
      return files
    },{mobile,pose,portrait,cards});
    assert.deepEqual(errors,[]);fs.mkdirSync('.work',{recursive:true});
    files.forEach((data,i)=>fs.writeFileSync("Match/public/art/portrait"+i+".jpg",Buffer.from(data,"base64")));
    const name=cards?".work/cast-cards.jpg":'.work/cast-'+(mobile?'mobile-':'')+(pose?'action':portrait?'faces':'lineup')+'.jpg';
    await page.screenshot({path:name,quality:95});console.log(name)
  }finally{await chrome?.close();server.close()}
})().catch(e=>{console.error(e.message.slice(0,700));process.exitCode=1})
