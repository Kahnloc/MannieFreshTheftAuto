// Bake the seeded 32 m road wear tile for Unreal's linear masks sampler.
const {createCanvas,Path2D}=require('@napi-rs/canvas');
const sharp=require('sharp');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
global.document={createElement(){return createCanvas(1,1)}};
global.Path2D=Path2D;
(async()=>{
  const {roadWear}=await import('../Match/public/pavement.mjs');
  const surface=roadWear().image;
  const {width,height}=surface;
  const rgba=surface.getContext('2d').getImageData(0,0,width,height).data;
  // Read the original additive channels directly. Flattening the native
  // canvas onto white clips all three masks to one in the encoded PNG.
  const rgb=Buffer.alloc(width*height*3);
  const counts=[0,0,0];
  for(let i=0,j=0;i<rgba.length;i+=4)for(let k=0;k<3;k++){
    rgb[j++]=rgba[i+k];
    if(rgba[i+k]>32)counts[k]++;
  }
  assert(counts.every(x=>x>500&&x<.2*width*height),'Missing or saturated road layer');
  const png=await sharp(rgb,{raw:{width,height,channels:3}}).png({adaptiveFiltering:false}).toBuffer();
  const file=path.resolve(__dirname,'../Content/ArtSources/RoadWear.png');
  const check=async input=>{
    const {data,info}=await sharp(input).raw().toBuffer({resolveWithObject:true});
    assert.equal(info.width,width);assert.equal(info.height,height);assert.equal(info.channels,3);
    assert(data.equals(rgb),'Encoded wear map differs from source channels');
  };
  await check(png);
  fs.writeFileSync(file,png);
  await check(file);
  console.log('Verified crack, resurfacing and spill pixels',counts);
})();
