// Shared seamless wave field. One lookup provides broad eddies, breaking
// foam and small bubble clusters. Rebuild with Node and sharp.
const sharp=require('sharp');
async function bake(){
  const {rng}=await import('../Match/public/city.mjs');
  const random=rng(42139),size=512,out=Buffer.alloc(3*size*size);
  const lerp=(a,b,t)=>a+t*(b-a),smooth=t=>t*t*(3-2*t);
  const levels=[4,8,16,32,64,128,256].map(n=>{
    const grid=Float32Array.from({length:n*n},random);
    return (u,v)=>{
      const x=u*n,y=v*n,a=Math.floor(x),b=Math.floor(y);
      const at=(i,j)=>grid[(i&(n-1))+n*(j&(n-1))];
      const t=smooth(x-a);
      return lerp(lerp(at(a,b),at(a+1,b),t),lerp(at(a,b+1),at(a+1,b+1),t),smooth(y-b))
    }
  });
  const channel=x=>Math.max(0,Math.min(255,Math.round(x*255)));
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const u=i/size,v=j/size,k=3*(j*size+i);
    const x=u+.147*levels[0](u,v)+.042*levels[2](v,u);
    const y=v+.169*levels[0](v+.43,u)+.057*levels[1](u,v);
    const swell=levels[1](x,y)*.61+levels[2](x,y)*.39;
    const foam=levels[3](x,y)*.48+levels[4](x,y)*.32+levels[5](x,y)*.2;
    const fold=1-Math.min(1,Math.abs(foam-.49)*5.8);
    const fizz=.48*levels[5](x,y)+.36*levels[6](u,v)+.16*random();
    out[k]=channel(.5+1.46*(swell-.5));
    out[k+1]=channel(.5+1.58*(foam-.5)+.51*(swell-.5));
    out[k+2]=channel(.38+1.88*(fizz-.5)+.28*fold)
  }
  await sharp(out,{raw:{width:size,height:size,channels:3}}).jpeg({quality:93,chromaSubsampling:'4:4:4'})
    .toFile(process.argv.includes('--preview')?'.work/surf-preview.jpg':'Match/public/art/surf.jpg')
}
bake().catch(e=>{console.error(e);process.exitCode=1})
