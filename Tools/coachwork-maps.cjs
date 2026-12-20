// Bake technical PBR data for the nine single-texture city vehicles. Their
// replacement UV atlases no longer align with the previous generation's maps.
// Inputs are the game's original, unmodified atlas bytes for each detail level.
const sharp=require('sharp'),fs=require('node:fs'),path=require('node:path');
const base='Content/ArtSources';
const sat=x=>Math.min(1,Math.max(0,x));
const ramp=(a,b,v)=>{const t=sat((v-a)/(b-a));return t*t*(3-2*t)};
async function finish(id){
  const {data,info:{width:w,height:h}}=await sharp(path.join(base,id+'.jpg')).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const normal=Buffer.alloc(w*h*3),mask=Buffer.alloc(w*h*3),level=new Float32Array(w*h);
  const edge=h/64;
  for(let i=0;i<w*h;i++)level[i]=(data[3*i]*.24+data[3*i+1]*.64+data[3*i+2]*.12)/255;
  // Relief only at local panel details, suppressing both hard UV island
  // boundaries and the low frequencies of the diffuse lighting.
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=x+y*w,k=i*3,l=level[i];
    const du=x&&x<w-1?level[i+1]-level[i-1]:0,dv=y&&y<h-1?level[i+w]-level[i-w]:0;
    const grain=1-ramp(.11,.35,Math.max(Math.abs(du),Math.abs(dv)));
    const r=data[k]/255,g=data[k+1]/255,b=data[k+2]/255,hi=Math.max(r,g,b),lo=Math.min(r,g,b);
    const chrome=ramp(.5,.87,lo),tire=1-ramp(.066,.195,hi);
    const glass=ramp(.012,.092,b-r)*(1-ramp(.25,.53,l))*(1-ramp(.135,.34,hi-lo));
    const paint=ramp(.045,.24,hi-lo)*(1-glass);
    let rough=.435-.204*paint-.218*chrome-.27*glass+.32*tire;
    let metal=.12+.35*paint+.595*chrome+.11*glass;
    let ao=1-.1*tire;
    if(x&&x<w-1&&y&&y<h-1)ao-=.19*grain*ramp(.018,.12,(level[i-1]+level[i+1]+level[i-w]+level[i+w])*.25-l);
    if(y<edge){
      // Material strip defined in port-motors.mjs. No relief on UV swatches.
      [rough,metal]=[[.84,.02],[.41,.21],[.14,.26],[.21,.81],[.23,.12],[.16,.15]][Math.floor(x*6/w)];
      ao=1
    }
    const scale=y<edge?0:grain*(.41+.54*tire)*(1-glass*.8);
    const nx=-du*scale,ny=dv*scale,inv=1/Math.hypot(nx,ny,1);
    normal[k]=Math.round(127.5*(1+nx*inv));normal[k+1]=Math.round(127.5*(1+ny*inv));normal[k+2]=Math.round(127.5*(1+inv));
    mask[k]=Math.round(sat(ao)*255);mask[k+1]=Math.round(Math.max(.12,sat(rough))*255);mask[k+2]=Math.round(sat(metal)*255)
  }
  for(const [suffix,raw] of [['_n',normal],['_orm',mask]]){
    const out=await sharp(raw,{raw:{width:w,height:h,channels:3}}).jpeg({quality:94,chromaSubsampling:'4:4:4'}).toBuffer();
    fs.writeFileSync(path.join(base,id+suffix+'.jpg'),out)
  }
}
async function bake(){
  for(let i=0;i<9;i++){
    await finish(i===3?'vector':'motor'+i);
    await finish('v'+i)
  }
}
if(require.main===module)bake().catch(e=>{console.error(e);process.exitCode=1});
module.exports={bake};
