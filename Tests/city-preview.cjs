// Image regression views of the actual WebGL scene. Only the menu camera is
// overridden, in memory in the test page. Nothing here ships to the player.
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs');
const shots={
  cafe:[-12.5,1.6,-22,-24,2.35,-32,65],
  retail:[12.5,1.67,20,33,2.38,26,63],
  corner:[-11.7,2.3,10,-30,3,36,58],
  ferrari:[4.32,1.38,3.76,7.8,.531,9,26],
  benz:[-10.94,1.37,3.12,-7.8,.731,9,24],
  sport:[11.6,1.27,15.7,7.8,.91,15,28],
  ducati:[10.68,1.4,12.21,7.8,.57,15,24],
  boulevard:[0,1.68,14,-2,4,-26,60],
  crossing:[-5,2.7,3,28,6,-19,62],
  district:[-12,2.3,6,-39,6,-6,64],
  high:[15,27,13,-40,6,-63,63],
  water:[-7,4,981,30,3,1006,66],
  sxv:[-4.6,1.27,17.22,-7.8,.68,15,26],
  tail:[-10.8,1.3,12.42,-7.8,.7,15,26],
  park:[16,1.8,-10,48,4,-55,55],
  gallery:[48.5,1.61,-39.5,62,6,-62,55],
  ride:[-4,1.45,16,-7.8,1,15,30],
  hero:[-10.51,1.21,11.42,-7.8,.671,15,22],
  palm:[-8,1.5,-11,-24,6,-21,64]
};
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const folder=process.env.PREVIEW_ROOT||'Match/public',out=process.env.PREVIEW_DIR||'.work';
 const width=+(process.env.PREVIEW_WIDTH||1440),height=Math.round(width*9/16);
 fs.mkdirSync(out,{recursive:true});
 try{
  const page=await browser.newPage({viewport:{width,height}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(-1200));errors.push(m.text())}});
  await page.route('http://assets.local/**',r=>{
    const p=new URL(r.request().url()).pathname.slice(1);
    if(!p)return r.fulfill({body:'<!doctype html><style>body{margin:0;overflow:hidden}canvas{display:block}</style><canvas id="world"></canvas><canvas id="flight"></canvas>',contentType:'text/html'});
    const file=path.resolve(folder,p);
    if(p==='scene.mjs')return r.fulfill({body:fs.readFileSync(file,'utf8')
      .replace('cam.lookAt(x-oz*offset,h,z+ox*offset);','cam.position.set(...game.at);cam.lookAt(...game.at.slice(3));cam.fov=game.at[6];')
      .replace('bounce.intensity=live?0:1.12;', 'bounce.intensity=0;')
      .replace('expose(scene,cam,profile,live?0:isBike(game.featured??10)?6.08:10.33)','renderer.info.autoReset=false;renderer.info.reset();expose(scene,cam,profile);window.stats={...renderer.info.render}'),contentType:'text/javascript'});
    return r.fulfill({path:file,contentType:({ttf:'font/ttf',jpg:'image/jpeg',png:'image/png',glb:'model/gltf-binary',hdr:'application/octet-stream'})[p.split('.').pop()]||'text/javascript'})
  });
  await page.goto('http://assets.local/');
  await page.evaluate(async()=>{
    const [{renderCity},{city,fleet}]=await Promise.all([import('/scene.mjs'),import('/city.mjs')]);
    const w=city(true);
    window.display=await renderCity(document.querySelector('canvas'),w);
    window.state={tick:900,people:[],shots:[],frags:[],vehicles:w.cars.map(([x,z,a,t,auto=0])=>({x,z,a,t,auto,hp:fleet[t][8],s:0,braking:0,lean:0,dmg:[0,0,0,0],down:0}))}
  });
  for(const name of process.argv.length>2?process.argv.slice(2):Object.keys(shots)){
    const stats=await page.evaluate(({at,name})=>{
      const bike=state.vehicles.find(c=>c.t===11&&c.z===15&&c.x<0);
      bike.auto=name==='ride'?1:0;
      const sport=state.vehicles.find(c=>c.t===12&&c.z===15&&c.x>0);
      sport.auto=name==='sport'?1:0;
      state.at=at;display.draw(state,.016,15);return window.stats
    },{at:shots[name],name});
    await page.screenshot({path:path.join(out,name+'.jpg'),quality:95});
    console.log(name,stats?.calls,stats?.triangles);
    if(errors.length)throw Error(errors[0].slice(-1000))
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

