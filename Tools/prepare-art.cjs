// Optional rebuild. Run from the project root with sharp and meshoptimizer 0.24.
// Inputs are unmodified Mint GLBs named by slug. See CREDITS.md.
const fs=require('node:fs'),sharp=require('sharp');
const simplifier=process.env.MESHOPT_PATH?require(process.env.MESHOPT_PATH):require('meshoptimizer').MeshoptSimplifier;
const dir=process.argv[2]||'.work/real',out='Match/public/art/';
const models={
  v0:'red-sports-car',v1:'black-crossover-suv',v2:'yellow-taxi-cab',v3:'widebody-supercar',
  v4:'blue-pickup-truck',v5:'white-delivery-van',v6:'red-hot-hatchback',v7:'blue-sport-bike-motorcycle',v8:'black-cruiser-motorcycle',
  male:'t-pose-male-character',female:'t-pose-female-character',palm:'coconut-palm-tree',
  light:'modern-led-street-light',signal:'three-lamp-traffic-light',hydrant:'red-fire-hydrant',bin:'metal-street-trash-can',
  pink:'magenta-bougainvillea-plant',hedge:'boxwood-hedge-section',meter:'coin-parking-meter',oak:'southern-live-oak-tree',
  shelter:'bus-stop-shelter',cover:'cast-iron-manhole-cover'
};
function padded(b,pad=0){return Buffer.concat([b,Buffer.alloc((-b.length)&3,pad)])}
function numbers(...values){let b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeUInt32LE(v,4*i));return b}
async function convert(key,slug){
  const src=fs.readFileSync(dir+'/'+slug+'.glb'),end=20+src.readUInt32LE(12);
  const doc=JSON.parse(src.subarray(20,end)),views=doc.bufferViews.map(({byteOffset:o=0,byteLength:n})=>src.subarray(end+8+o,end+8+o+n));
  const hero=/^v[0-8]$|male$/.test(key),runner=key.endsWith('male'),size=runner?2048:hero?1024:512;
  const idx=new Uint32Array(views[3].buffer.slice(views[3].byteOffset,views[3].byteOffset+views[3].length));
  const attrs=views.slice(0,3).map(v=>new Float32Array(v.buffer.slice(v.byteOffset,v.byteOffset+v.length)));
  const budget=runner?21000:hero?15200:({palm:5600,oak:5200,pink:3800,light:1300,cover:900,bin:1800,signal:1800}[key]||2600);
  let [indices]=simplifier.simplify(idx,attrs[0],3,Math.min(idx.length,3*budget),hero?.002:.032,['Prune']);
  const [remap,n]=simplifier.compactMesh(indices);
  attrs.forEach((data,k)=>{
    const stride=k===2?2:3,dst=new Float32Array(n*stride);
    for(let j=0;j<remap.length;j++)if(remap[j]<n)dst.set(data.subarray(j*stride,j*stride+stride),remap[j]*stride);
    views[k]=Buffer.from(dst.buffer);doc.accessors[k].count=n;
  });
  views[3]=Buffer.from(Uint16Array.from(indices).buffer);doc.accessors[3].componentType=5123;doc.accessors[3].count=indices.length;
  for(let [i,image] of doc.images.entries()){
    const edge=i===0||runner?size:size/2;
    views[image.bufferView]=await sharp(views[image.bufferView]).resize(edge,edge).jpeg({quality:i===0?91:82}).toBuffer();
  }
  let offset=0;
  const binary=Buffer.concat(views.map((b,i)=>{
    Object.assign(doc.bufferViews[i],{byteOffset:offset,byteLength:b.length});const aligned=padded(b);offset+=aligned.length;return aligned;
  }));
  doc.buffers[0].byteLength=binary.length;
  const json=padded(Buffer.from(JSON.stringify(doc)),32);
  fs.writeFileSync(out+key+'.glb',Buffer.concat([numbers(0x46546c67,2,28+json.length+binary.length,json.length,0x4e4f534a),json,numbers(binary.length,0x004e4942),binary]));
  console.log(key,indices.length/3,'triangles',Math.round(binary.length/1024),'KiB');
}
async function main(){
  await simplifier.ready;
  for(let [key,slug] of Object.entries(models))if(process.argv.length<4||process.argv.slice(3).includes(key))await convert(key,slug);
  if(process.argv.length>=4)return;
  for(let n=0;n<11;n++)fs.copyFileSync(dir+'/kit'+n+'.glb',out+'kit'+n+'.glb');
  for(let key of ['sky','env'])fs.copyFileSync(dir+'/'+key+'.hdr',out+key+'.hdr');
}
main().catch(err=>{console.error(err);process.exitCode=1});
