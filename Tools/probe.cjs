// Bake a reflection panorama of the actual Port Sol blocks without traffic,
// pickups or players. Run from the project root with Playwright and Chrome.
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs');
const hotel=process.argv.includes('--hotel');
const capture=`
    for(const o of cars)o.visible=false;
    tireShadows.count=0;
    scene.traverse(o=>{if(o.name?.endsWith(' / officeGlass'))o.visible=false});
    renderer.setPixelRatio(1);
    renderer.setSize(2048,1024,false);
    const cube=new T.WebGLCubeRenderTarget(512,{type:T.HalfFloatType});
    const cc=new T.CubeCamera(.1,4700,cube);
    cc.position.copy(cam.position);
    cc.update(renderer,scene);
    const surface=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms:{localMap:{value:cube.texture}},toneMapped:false,
      vertexShader:'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:\`
        uniform samplerCube localMap;
        varying vec2 coord;
        void main(){
          vec2 a=(coord-.5)*vec2(6.2831853,3.14159265);
          vec3 d=vec3(cos(a.x)*cos(a.y),sin(a.y),sin(a.x)*cos(a.y));
          vec3 light=textureCube(localMap,d).rgb;
          gl_FragColor=vec4(light/(light+vec3(.785)),1.);
          #include <colorspace_fragment>
        }\`
    }));
    surface.frustumCulled=false;
    renderer.render(surface,new T.OrthographicCamera(-1,1,1,-1,0,2));
    window.pano=renderer.domElement.toDataURL("image/jpeg",.965).split(',')[1];
    cube.dispose();surface.geometry.dispose();surface.material.dispose();
`;
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
  const page=await browser.newPage({viewport:{width:2048,height:1024}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.route('http://assets.local/**',r=>{
    const p=new URL(r.request().url()).pathname.slice(1);
    if(!p)return r.fulfill({body:'<!doctype html><style>body{margin:0;overflow:hidden}canvas{display:block}</style><canvas id="world"></canvas><canvas id="flight"></canvas>',contentType:'text/html'});
    const file=path.resolve('Match/public',p);
    if(!file.startsWith(path.resolve('Match/public')+path.sep))return r.abort();
    // The probe never samples its own glass. Allow an initial bake when
    // the suite map has yet to be produced.
    if(p==='art/suite-probe.jpg')return r.fulfill({path:'Match/public/art/port-reflection.jpg',contentType:'image/jpeg'});
    if(p==='scene.mjs'){
      const src=fs.readFileSync(file,'utf8')
        .replace('bounce.intensity=live?.18:1.12;', 'bounce.intensity=.18;')
        .replace('light.apply(live,','light.apply(true,')
        .replace('visitors(cam,time,game.me?game.tick/60:time);','')
        .replace('illuminate(cars,states,cam.position);','')
        .replace('light.reflect(cam,profile,','false&&light.reflect(cam,profile,')
        .replace('cam.position.set(x+ox,bike?1.1:1.338,z+oz);',hotel?'cam.position.set(-16.8,15.8,-18.7);':'cam.position.set(0,1.605,0);')
        .replace("expose(scene,cam,mobile?'fast':profile,live?0:isBike(game.featured??10)?6.08:10.33)",capture);
      if(!src.includes('new T.CubeCamera'))throw Error('Capture injection failed');
      return r.fulfill({body:src,contentType:'text/javascript'})
    }
    return r.fulfill({path:file,contentType:({ttf:'font/ttf',jpg:'image/jpeg',glb:'model/gltf-binary',hdr:'application/octet-stream'})[p.split('.').pop()]||'text/javascript'})
  });
  await page.goto('http://assets.local/');
  const buffers=await page.evaluate(async hotel=>{
    const [{renderCity},{city,fleet}]=await Promise.all([import('/scene.mjs'),import('/city.mjs')]);
    const w=city(true),display=await renderCity(document.querySelector('canvas'),w);
    const vehicles=w.cars.map(([x,z,a,t])=>({x,z,a,t,hp:fleet[t][8],s:0,braking:0,lean:0,dmg:[0,0,0,0],down:0}));
    return (hotel?['day','night']:['day']).map(mode=>{
      display.lighting(mode);
      display.draw({tick:900,people:[],shots:[],frags:[],vehicles},.016,15);
      if(!window.pano)throw Error('Missing reflection render');
      const plane=window.pano;window.pano=null;return plane;
    });
  },hotel);
  if(errors.length)throw Error(errors.join('\n').slice(-850));
  if(hotel){
    const sharp=require('sharp');
    const input=buffers.map(data=>Buffer.from(data,'base64'));
    for(const [path,size] of [['',2048],['mobile/',1024]]){
      const halves=await Promise.all(input.map(buf=>sharp(buf).resize(size,size/2).png().toBuffer()));
      const atlas=sharp({create:{width:size,height:size,channels:3,background:'#000'}})
        .composite(halves.map((input,i)=>({input,left:0,top:i*size/2})));
      const file='Match/public/art/'+path+'suite-probe.jpg';
      const stats=await atlas.jpeg({quality:94,chromaSubsampling:'4:4:4'}).toFile(file);
      console.log(file,stats.size)
    }
  }else fs.writeFileSync('Match/public/art/port-reflection.jpg',Buffer.from(buffers[0],'base64'));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

