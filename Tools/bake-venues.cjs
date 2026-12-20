// Shared venue meshes, without any third-party image inputs. Run at the project root
// after changes to interiors or the city layout, before UnrealMaterials.py.
const {createCanvas}=require('@napi-rs/canvas'),fs=require('node:fs'),assert=require('node:assert/strict');
global.document={createElement(tag){assert.equal(tag,'canvas');return createCanvas(1,1)}};
async function bake(){
  const T=await import('../Match/public/lib/three.js');
  const {GLTFLoader}=await import('../Match/public/lib/GLTFLoader.js');
  const guests=(await new GLTFLoader().parseAsync(Uint8Array.from(fs.readFileSync('Match/public/art/terrace-guests.glb')).buffer,'')).scene;
  const {city}=await import('../Match/public/city.mjs'),{buildVenue}=await import('../Match/public/interiors.mjs');
  const world=city(true),scene=new T.Scene(),data=JSON.parse(fs.readFileSync('Content/City/PortSol.json'));
  const updates=['--avenue','--layout','--forecourt','--waterfront'].filter(arg=>process.argv.includes(arg));
  assert(updates.length<=1,'Choose one layout export');
  if(process.argv.includes('--waterfront')){
    const {plantingPlan}=await import('../Match/public/border.mjs');
    const rounded=v=>JSON.parse(JSON.stringify(v,(_,n)=>typeof n==='number'?Math.round(n*10000)/10000:n));
    for(const key of ['items','pads','refills']){
      const playable=rows=>rows.filter(([x,z])=>Math.max(Math.abs(x),Math.abs(z))<=140);
      assert.deepEqual(playable(data[key]),rounded(playable(world[key])),key+' moved inside the arena');
    }
    for(const key of ['boxes','solids','props','palms','signs','items','pads','refills'])data[key]=rounded(world[key]);
    data.planting=rounded(plantingPlan(world));
    fs.writeFileSync('Content/City/PortSol.json',JSON.stringify(data));
  }else if(process.argv.includes('--forecourt')){
    const rounded=v=>JSON.parse(JSON.stringify(v,(_,n)=>typeof n==='number'?Math.round(n*10000)/10000:n));
    for(const key of ['items','pads','refills','props'])
      assert.deepEqual(data[key],rounded(world[key]),key+' differs from the full bake');
    for(const key of ['boxes','signs'])assert.equal(data[key].length,world[key].length);
    for(const key of ['boxes','solids','signs','palms'])data[key]=rounded(world[key]);
    fs.writeFileSync('Content/City/PortSol.json',JSON.stringify(data));
  }else if(process.argv.includes('--avenue')){
    const round=(_,n)=>typeof n==='number'?Math.round(n*10000)/10000:n;
    for(const key of ['boxes','items','signs','pads','refills'])
      assert.deepEqual(data[key],JSON.parse(JSON.stringify(world[key],round)),key+' differs from the full bake');
    for(const key of ['props','palms','solids'])data[key]=JSON.parse(JSON.stringify(world[key],round));
    fs.writeFileSync('Content/City/PortSol.json',JSON.stringify(data));
  }else if(process.argv.includes('--layout')){
    const round=(_,n)=>typeof n==='number'?Math.round(n*10000)/10000:n;
    for(const key of ['props','items','palms','signs','pads','refills'])
      assert.deepEqual(data[key],JSON.parse(JSON.stringify(world[key],round)),'Other city changes require the full bake');
    data.boxes=JSON.parse(JSON.stringify(world.boxes,round));
    data.solids=JSON.parse(JSON.stringify(world.solids,round));
    fs.writeFileSync('Content/City/PortSol.json',JSON.stringify(data))
  }
  const slots=world.boxes.flatMap((b,i)=>world.roomBoxes.has(b)?[i]:[]);
  for(const i of slots)assert.deepEqual(data.boxes[i],world.boxes[i].map(n=>typeof n==='number'?Math.round(n*10000)/10000:n),'Rebake PortSol.json first');
  const sections=[],atlases=new Map();
  // Use the same indexed colour/UV format for the shore. The extra
  // sections are scenery only and replace no collision proxies.
  const {strandMeshes}=await import('../Match/public/headland.mjs');
  const {eastShoreMeshes,beachFrontMeshes}=await import('../Match/public/east-shore.mjs');
  const {canalShore}=await import('../Match/public/keys.mjs');
  const {quayGardens}=await import('../Match/public/quay-gardens.mjs');
  const {outerBank}=await import('../Match/public/outer-bank.mjs');
  const {roofClub}=await import('../Match/public/roof-club.mjs');
  const {basketball}=await import('../Match/public/court-game.mjs');
  const {pavilionMeshes,seafrontMeshes}=await import('../Match/public/pavilion.mjs');
  const beach={children:[...strandMeshes(),...eastShoreMeshes(),...beachFrontMeshes(),...canalShore(),...quayGardens(),...outerBank()].map(([key,geometry])=>({name:'Beach / '+key,geometry,material:{}}))};
  for(const [key,geometry] of pavilionMeshes(false,true,true))beach.children.push({name:'Plaza / '+key,geometry,material:{}});
  for(const [key,geometry] of seafrontMeshes(false,guests))beach.children.push({name:'Arcade / '+key,geometry,material:{}});
  beach.children.push({name:'Court / court',geometry:roofClub(guests),material:{}});
  beach.children.push({name:'Court / basketball',geometry:basketball(),material:{}});
  for(const v of [...world.venues,beach]){
    const group=v===beach?beach:buildVenue(scene,v,{weave:[],guests},false);
    for(const o of group.children){
      const key=o.name.split(' / ')[1],map=o.material.map;
      let surface=key;
      if(key==='painting'||key==='print')surface=key+'_'+v.id;
      if(map?.image){
        const atlas='room_'+(key==='print'||key==='painting'?v.id:key);
        if(!atlases.has(atlas))atlases.set(atlas,map.image.toBuffer('image/png'));
      }
      const g=o.geometry,{position:p,uv,color}=g.attributes;
      // Little-endian file. UE centimetres, metre-scaled UVs, linear tint.
      const count=p.count,indices=g.index.array,buf=Buffer.alloc(32+24*count+indices.length*4);
      assert(surface.length<24);
      buf.write(surface);buf.writeInt32LE(count,24);buf.writeInt32LE(indices.length,28);
      for(let i=0;i<count;i++){
        const j=32+24*i;
        const v=[-100*p.getZ(i),100*p.getX(i),100*p.getY(i),uv.getX(i),1-uv.getY(i)];
        v.forEach((f,t)=>{assert(Number.isFinite(f));buf.writeFloatLE(f,j+t*4)});
        for(let t=0;t<3;t++)buf[j+20+t]=Math.round(255*color.array[3*i+t]);
        buf[j+23]=255
      }
      indices.forEach((k,j)=>{assert(k<count);buf.writeInt32LE(k,32+24*count+4*j)});
      sections.push(buf)
    }
  }
  const header=Buffer.alloc(16+4*slots.length);
  header.write('PSV1');header.writeInt32LE(data.boxes.length,4);header.writeInt32LE(slots.length,8);
  header.writeInt32LE(sections.length,12);slots.forEach((k,j)=>header.writeInt32LE(k,16+4*j));
  fs.writeFileSync('Content/City/Venues.bin',Buffer.concat([header,...sections]));
  for(const [name,bytes] of atlases)fs.writeFileSync('Content/ArtSources/'+name+'.png',bytes);
  console.log(sections.length,'sections',slots.length,'proxy shapes',Array.from(atlases.keys()))
}
bake().catch(e=>{console.error(e);process.exitCode=1})
