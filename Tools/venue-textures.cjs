// Optional asset build. Pass a directory containing Poly Haven 1k JPEGs
// named <asset>-Diffuse.jpg, <asset>-nor_gl.jpg, <asset>-Rough.jpg.
// Prebuilt copies ship with both clients. See CREDITS.md for sources.
const sharp=require('sharp'),path=require('node:path');
const tiles={stone:'large_sandstone_blocks',marble:'marble_01',terrazzo:'terrazzo_tiles',plaster:'white_plaster_02',panel:'wooden_panels',timber:'wood_floor'};
async function pack(source){
  for(const [tile,asset] of Object.entries(tiles)){
    for(const [channel,suffix,width,small] of [['Diffuse','',1024,384],['nor_gl','_n',768,320],['Rough','_r',512,192]]){
      for(const mobile of [false,true]){
        const file=path.join(__dirname,'../Match/public/art',mobile?'mobile':'',tile+suffix+'.jpg');
        const image=sharp(path.join(source,asset+'-'+channel+'.jpg')).resize(mobile?small:width);
        if(channel==='Rough')image.greyscale();
        await image.jpeg({quality:mobile?78:86,chromaSubsampling:channel==='nor_gl'?'4:4:4':'4:2:0'}).toFile(file)
      }
    }
  }
}
pack(process.argv[2]).catch(err=>{console.error(err);process.exitCode=1});
