// Optional source pack from OpenGameArt (CC0), link in CREDITS.md.
const fs=require('node:fs'),sharp=require('sharp');
const dir=process.argv[2]||'.work/v3/buildings-apartments-shopfronts-shutters';
const sheets={
  shops:'shopfront_neon shop_front10 shop_front11 shop_front12 shop_front13 shop_front14 shop_front15 shop_front16 shop_front2 shop_front3 shop_front4 shop_front5 shop_front6 shop_front8 shop_front9 shutters_1',
  homes:'apartments1 apartments2-2 apartments4 apartments5 apartments7 apartments9 apartment_block5 apartment_block7 apartment_block8 building_construction building_dock2 building_l2 building_office building_office3 building_office7 building_office9'
};
(async()=>{
 for(const [key,tiles] of Object.entries(sheets)){
  const w=1024,h=key==='shops'?512:1024,layers=[];
  for(const file of tiles.split(' ')){
    const i=layers.length;
    const input=await sharp(dir+'/'+file+'.png').resize(w,h,{fit:'fill'}).flatten({background:'#777'}).png().toBuffer();
    layers.push({input,left:i%4*w,top:Math.floor(i/4)*h});
  }
  await sharp({create:{width:4*w,height:4*h,channels:3,background:'#555'}}).composite(layers)
    .jpeg({quality:91,mozjpeg:true}).toFile('Match/public/art/'+key+'.jpg');
 }
})();
