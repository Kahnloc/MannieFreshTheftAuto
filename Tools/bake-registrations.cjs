// Reuse the browser's Port Sol vehicle serials and type. The last row
// contains the taxi sign. Both clients number plates from the same end.
const fs=require('node:fs'),{createCanvas}=require('@napi-rs/canvas');
global.document={createElement:()=>createCanvas(1,1)};
import('../Match/public/motors.mjs').then(({tags})=>{
  const atlas=tags().image;
  if(atlas.width!==512||atlas.height!==2048)throw Error('Check registration rows');
  fs.writeFileSync('Content/ArtSources/registration.png',atlas.toBuffer('image/png'))
}).catch(err=>{console.error(err);process.exitCode=1})
