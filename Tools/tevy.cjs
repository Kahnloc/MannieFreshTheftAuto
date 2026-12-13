// Optional offline import. Save lod0.glb files by slug in the input folder.
// Put three r170 examples/jsm/libs/basis/basis_transcoder.{js,wasm} next
// to them. Rename just the .js file to basis.cjs for CommonJS loading.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const dec=process.env.MESHOPT_DECODER?require(process.env.MESHOPT_DECODER):require('meshoptimizer').MeshoptDecoder;
const base=path.resolve(process.argv[2]||'.work/v3')+'/';
const source=["family-sedan","suv","yellow-taxi",null,"pickup-truck","delivery-van","hatchback","sport-motorcycle","cruiser-motorcycle"];
const coupe=process.argv.includes('--supercar');
const items=coupe?{'supercar':'supercar-p'}:Object.fromEntries(source.flatMap((k,i)=>k?[[k,'motor'+i]]:[]));
if(!coupe)Object.assign(items,{'cash-duffel-bag':'sling','safety-glasses':'visor'});
function ints(...arr){const a=Buffer.alloc(arr.length*4);arr.forEach((v,i)=>a.writeUInt32LE(v,i*4));return a}
(async()=>{
 const basis=await require(base+'basis.cjs')({wasmBinary:fs.readFileSync(process.env.BASIS_WASM||base+'basis_transcoder.wasm')});basis.initializeBasis();await dec.ready;
 for(const [file,output] of Object.entries(items)){
  let b=fs.readFileSync(base+file+'.glb'),o=20+b.readUInt32LE(12),j=JSON.parse(b.subarray(20,o));
  let views=[];
  for(let v of j.bufferViews){
    const k=v.extensions?.EXT_meshopt_compression,off=o+8+((k||v).byteOffset||0);
    if(k){
      const output=Buffer.alloc(k.count*k.byteStride);
      dec.decodeGltfBuffer(output,k.count,k.byteStride,b.subarray(off,off+k.byteLength),k.mode,k.filter||'NONE');
      views.push(output);delete v.extensions
    }else views.push(b.subarray(off,off+v.byteLength));
  }
  for(const image of j.images||[]){
    if(image.mimeType!=='image/ktx2')continue;
    const k=new basis.KTX2File(views[image.bufferView]);k.startTranscoding();
    const a=new Uint8Array(k.getImageTranscodedSizeInBytes(0,0,0,13));
    if(!k.transcodeImage(a,0,0,0,13,0,-1,-1))throw Error('transcode failed');
    const dim={width:k.getWidth(),height:k.getHeight(),channels:4};
    views[image.bufferView]=await sharp(Buffer.from(a),{raw:dim}).jpeg({quality:94}).toBuffer();
    image.mimeType='image/jpeg';k.close();k.delete()
  }
  for(let t of j.textures||[])if(t.extensions?.KHR_texture_basisu){
    t.source=t.extensions.KHR_texture_basisu.source;delete t.extensions
  }
  for(let field of ['extensionsUsed','extensionsRequired'])if(j[field])j[field]=j[field].filter(e=>!['KHR_texture_basisu','EXT_meshopt_compression'].includes(e));
  let length=0,bin=Buffer.concat(views.map((v,i)=>{
    let w=j.bufferViews[i];w.buffer=0;w.byteOffset=length;w.byteLength=v.length;length+=v.length+((-v.length)&3);
    return Buffer.concat([v,Buffer.alloc((-v.length)&3)])
  }));
  j.buffers=[{byteLength:length}];let json=Buffer.from(JSON.stringify(j));json=Buffer.concat([json,Buffer.alloc((-json.length)&3,32)]);
  fs.writeFileSync((coupe?base:'Match/public/art/')+output+'.glb',Buffer.concat([ints(0x46546c67,2,28+json.length+bin.length,json.length,0x4e4f534a),json,ints(bin.length,0x004e4942),bin]));
  console.log(file,length,j.meshes.length)
 }
})().catch(e=>{console.error(e.message);process.exitCode=1})
