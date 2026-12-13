// Pack the unmodified Poly Haven sources named in CREDITS.md into an
// equirectangular atlas with 3 equal strips. Run with sharp and source dir.
const sharp=require('sharp'),path=require('node:path'),fs=require('node:fs');
const source=process.argv[2]||'.work',art=path.resolve('Match/public/art');
(async()=>{
  const layers=await Promise.all(['comfy_cafe','boma','poly_haven_studio'].map(async (key,i)=>({
    input:await sharp(path.resolve(source,key+'.jpg')).resize(2560,1280).png().toBuffer(),
    left:0,top:i*1280
  })));
  await sharp({create:{width:2560,height:3840,channels:3,background:'black'}}).composite(layers)
    .jpeg({quality:92,chromaSubsampling:'4:4:4'}).toFile(path.join(art,'lobbies.jpg'));
  for(const [name,suffix] of [['diffuse',''],['nor_gl','_n'],['rough','_r']]){
    fs.copyFileSync(path.join(source,'brick_wall_001_'+name+'_1k.jpg'),path.join(art,'brick'+suffix+'.jpg'))
  }
})().catch(e=>{console.error(e);process.exitCode=1})

