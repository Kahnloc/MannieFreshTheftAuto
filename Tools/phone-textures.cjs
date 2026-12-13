// Build the smaller texture set shipped with the mobile browser client.
const sharp=require('sharp');
const fs=require('node:fs/promises');
const path=require('node:path');
const dir=path.resolve(__dirname,'../Match/public/art');
(async()=>{
  const out=path.join(dir,'mobile');
  await fs.mkdir(out,{recursive:true});
  let total=0,original=0;
  for(const file of (await fs.readdir(dir)).filter(n=>n.endsWith('.jpg'))){
    const image=sharp(path.join(dir,file));
    const {width,height}=await image.metadata();
    original+=width*height;
    const size=/^(shops|homes|lobbies|port-reflection)\./.test(file)?1280:512;
    const result=await image.resize(size,size,{fit:'inside',withoutEnlargement:true})
      .jpeg({quality:85,chromaSubsampling:file.includes('_n.')?'4:4:4':'4:2:0'}).toFile(path.join(out,file));
    total+=result.width*result.height;
  }
  console.log('Texture pixels, desktop and mobile',original,total);
})().catch(error=>{console.error(error);process.exitCode=1});
