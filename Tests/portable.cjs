// Run the actual Windows executable and server from an extracted playtest archive.
const {spawn}=require('node:child_process');
const path=require('node:path');
const assert=require('node:assert/strict');
const cwd=path.resolve(process.argv[2]||'Match');
const p=spawn(path.join(cwd,'runtime','node.exe'),['server.mjs','--port=0'],{cwd,windowsHide:true});
const fail=setTimeout(()=>{console.error('timed out');p.kill();process.exitCode=1},15000);
p.stderr.pipe(process.stderr);
let socket,started=false;
p.stdout.on('data',async b=>{
  const url=b.toString().match(/http:\/\/127\.0\.0\.1:\d+\/#\w+/)?.[0];
  if(!url||started)return;
  started=true;
  try{
    const u=new URL(url);
    for(const asset of ['/','/client.mjs','/match-keys.mjs','/touch.mjs','/touch.css','/art/mobile/shops.jpg','/art/mobile/port-reflection.jpg',...['district','block','works'].flatMap(name=>['/art/'+name+'.glb','/art/mobile/'+name+'.glb']),'/art/vector.glb','/coachwork.mjs',...[0,1,2,3,4,5,6,7,8].map(i=>'/art/mobile/'+(i===3?'vector':'motor'+i)+'.glb'),'/art/motor0.glb','/art/motor8.glb','/handling.mjs','/prop-motion.mjs','/frags.mjs','/orbs.mjs',...[9,10,11,12].flatMap(i=>['/art/motor'+i+'.glb','/art/v'+i+'.glb']),'/art/shops.jpg','/art/homes.jpg','/art/weave_n.jpg','/motion-data.mjs','/charge.mjs','/damage.mjs','/finish.mjs','/art/v7.glb','/art/female.glb',...Array.from({length:11},(_,i)=>['/art/kit'+i+'.glb','/art/mobile/kit'+i+'.glb']).flat(),'/lib/three.js','/art/anton.ttf','/art/sky.hdr','/architecture.mjs','/highrises.mjs','/mobile-render.mjs','/coast.mjs','/glazing.mjs','/optics.mjs','/grove.mjs','/pavement.mjs','/plaza.mjs','/strand.mjs','/art/sand.jpg','/art/sand_n.jpg','/art/sand_r.jpg','/terrace.mjs','/retail.mjs','/art/port-reflection.jpg','/art/lobbies.jpg','/art/brick.jpg','/art/brick_n.jpg','/art/brick_r.jpg','/environment.mjs','/effects.mjs','/cast.mjs',...[0,1,2,3,4,5].flatMap(i=>['/art/cast'+i+'.glb','/art/mobile/cast'+i+'.glb','/art/portrait'+i+'.jpg']),'/blast.mjs','/credits.txt']){
      const res=await fetch(new URL(asset,u));assert(res.ok);assert((await res.arrayBuffer()).byteLength>500)
    }
    for(const file of ['hit-rig.mjs','net-motion.mjs']){
      const res=await fetch(new URL('/'+file,u));assert(res.ok);assert((await res.text()).includes('export'))
    }
    socket=new WebSocket('ws://'+u.host+'/play');
    socket.onopen=()=>socket.send(JSON.stringify({type:'join',version:1,sync:2,name:'Preview',room:u.hash.slice(1)}));
    socket.onmessage=({data})=>{
      let m=JSON.parse(data);
      if(m.type==='state'&&m.tick>=6){
        assert.equal(m.people.length,7);assert.equal(m.people[0].hp,250);
        console.log('Verified extracted runtime, static files and live human plus six bots.');
        socket.close();clearTimeout(fail);p.kill()
      }
    }
  }catch(e){clearTimeout(fail);console.error(e);process.exitCode=1;p.kill()}
});
p.on('exit',()=>{if(!started){clearTimeout(fail);process.exitCode=1}});
