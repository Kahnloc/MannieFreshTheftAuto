// Bake the same 14-joint pedestrian poses used in WebGL into compact
// native tracks. No geometry, textures or motion are loaded from the network.
// Needs sharp, meshoptimizer 1.3, and the existing six cast meshes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),sharp=require('sharp');
const chunks=[],web=[],keys=32;
const store=a=>chunks.push(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
const ints=(...v)=>store(Int32Array.from(v));
const floats=(...v)=>store(Float32Array.from(v));
async function bake(){
  const T=await import('../Match/public/lib/three.js');
  const {newBody}=await import('../Match/public/actors.mjs');
  const {pedestrianPose,routes,routePoint,circumference,guests}=await import('../Match/public/promenade.mjs');
  const {athletes,practicePose,ballPosition}=await import('../Match/public/court-game.mjs');
  const {patrons,seatedPose}=await import('../Match/public/patrons.mjs');
  const {cafeGuests}=await import('../Match/public/cafe-guests.mjs');
  const {clothByte}=await import('../Match/public/guest-wardrobe.mjs');
  const {fitGuestHands}=await import('../Match/public/visitor-hands.mjs');
  const {fitGuestShoulders}=await import('../Match/public/visitor-shoulders.mjs');
  const visitors=guests.concat(patrons,cafeGuests),seatKeys=16,firstPlay=keys*2+seatKeys;
  const plays=[],poses=64,positions=240;
  ints(0x33575042,6,keys,routes.length,visitors.length);
  for(const r of routes){
    const total=circumference(r),n=Math.ceil(total/.08);
    ints(n);floats(total,r.speed);
    for(let j=0;j<n;j++){
      const [x,z,a]=routePoint(r,j*total/n);
      floats(x,z,Math.sin(a),Math.cos(a));
    }
  }
  for(const p of visitors){
    ints(p.look,p.path,p.tint);
    floats(p.scale,p.phase,p.period,p.x||0,p.z||0,p.a||0,p.path===-1&&p.y!==undefined?p.y:p.offset)
  }
  if(process.argv.includes('--paths')){
    // Replace only the placement table. Keep all six approved rig tracks,
    // uniforms and court samples byte-identical to the full export.
    const file='Content/City/Promenade.bin',old=fs.readFileSync(file);
    assert(old.subarray(0,12).equals(chunks[0].subarray(0,12)));
    let start=20;
    for(let i=0;i<old.readInt32LE(12);i++)start+=12+16*old.readInt32LE(start);
    start+=40*old.readInt32LE(16);
    assert(old.readInt32LE(start)>0&&old.readInt32LE(start)<65536&&visitors.length<=176);
    fs.writeFileSync(file,Buffer.concat([...chunks,old.subarray(start)]));
    console.log(routes.length,'routes,',visitors.length,'guests,',old.length-start,'retained bytes');
    return;
  }
  const {MeshoptSimplifier:opt}=await import(process.env.MESHOPT_PATH?
    pathToFileURL(path.resolve(process.env.MESHOPT_PATH)).href:'meshoptimizer');
  await opt.ready;
  for(let look=0;look<6;look++){
    const file=fs.readFileSync('Match/public/art/cast'+look+'.glb');
    const end=20+file.readUInt32LE(12),src=JSON.parse(file.toString('utf8',20,end));
    const prim=src.meshes[0].primitives[0];
    function bytes(i){
      const view=src.bufferViews[i],offset=end+8+(view.byteOffset||0);
      assert(!view.byteStride);
      return file.subarray(offset,offset+view.byteLength)
    }
    function field(id){
      const a=src.accessors[id],b=bytes(a.bufferView);
      assert(!a.byteOffset&&!a.normalized);
      const Type={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
      return new Type(b.buffer,b.byteOffset,b.byteLength/Type.BYTES_PER_ELEMENT)
    }
    const data=Object.fromEntries(Object.entries(prim.attributes).map(([k,id])=>[k,field(id)]));
    const idx=field(prim.indices),p=data.POSITION,uv=data.TEXCOORD_0;
    assert(p.length/3<65535);
    const phone=fs.readFileSync('Match/public/art/mobile/cast'+look+'.glb'),start=28+phone.readUInt32LE(12);
    const count=src.bufferViews[src.images[0].bufferView].byteOffset;
    assert(file.subarray(end+8,end+8+count).equals(phone.subarray(start,start+count)),'Phone mesh differs');
    // field() returns a private, in-memory view into this look's source.
    fitGuestHands(p,uv,data._FABRIC,data._CAVITY);
    fitGuestShoulders(p,data.JOINTS_0,data.WEIGHTS_0,data.NORMAL,look);
    // WebGL already switches back to the full source mesh at close range.
    // Keep its far and phone index budget independent of the native bake.
    const [far]=opt.simplifyWithAttributes(idx,p,3,uv,2,[.12,.12],null,5400*3,.018,['Permissive','Prune']);
    const lod=Uint16Array.from([far.length,...far]);
    assert(lod[0]===far.length);
    web.push(Buffer.from(lod.buffer));
    // Keep UV islands separate. A collapse across a jacket seam can
    // interpolate through the face or hand region of the texture atlas.
    // Include the source normals so sleeves retain their rounded profile.
    const attrs=new Float32Array(p.length*5/3);
    for(let i=0;i<p.length/3;i++){
      attrs.set(uv.subarray(i*2,i*2+2),5*i);
      attrs.set(data.NORMAL.subarray(i*3,i*3+3),5*i+2)
    }
    const [reduced]=opt.simplifyWithAttributes(idx,p,3,attrs,5,[.36,.36,.02,.02,.02],
      null,15100*3,.012,['Prune','PreserveFolds']);
    const [remap,n]=opt.compactMesh(reduced);
    const geo=new T.BufferGeometry(),tex=new Float32Array(n*2),mask=new Uint8Array(n);
    for(const [name,from,size] of [['position','POSITION',3],['normal','NORMAL',3],['skinIndex','JOINTS_0',4],['skinWeight','WEIGHTS_0',4]]){
      const attr=data[from],out=new attr.constructor(n*size);
      remap.forEach((id,j)=>{
        if(id>=n)return;
        out.set(attr.subarray(j*size,(j+1)*size),id*size)
      });
      geo.setAttribute(name,new T.BufferAttribute(out,size))
    }
    remap.forEach((id,j)=>{
      if(id>=n)return;
      tex.set(uv.subarray(2*j,2*j+2),id*2);
      mask[id]=clothByte(p[j*3+1],data._FABRIC[j])
    });
    ints(n,reduced.length);store(Uint16Array.from(reduced));store(tex);store(mask);
    const body=newBody({geo,material:new T.MeshBasicMaterial()});
    const point=new T.Vector3(),normal=new T.Vector3(),part=new T.Vector3();
    const joints=body.skeleton.bones.map(()=>new T.Matrix3());
    const player=athletes.find(p=>p.look===look),trackList=[];
    for(let frame=0;frame<firstPlay+(player?poses:0);frame++){
      const sport=frame>=firstPlay,seated=frame>=keys*2&&!sport;
      if(sport)practicePose(body,player,(frame-firstPlay)/poses,pedestrianPose);
      else if(seated)seatedPose(body,look,(frame-keys*2)/seatKeys);
      else pedestrianPose(body,look,frame>=keys,(frame%keys)/keys);
      body.updateMatrixWorld(true);body.skeleton.update();
      const raw=body.skeleton.boneMatrices;
      joints.forEach((m,i)=>m.setFromMatrix4(new T.Matrix4().fromArray(raw,i*16)));
      const track=new Int16Array(n*6);
      let low=1,high=0;
      const {skinIndex,skinWeight}=geo.attributes;
      for(let j=0;j<n;j++){
        body.getVertexPosition(j,point);normal.set(0,0,0);
        for(let k=j*4;k<j*4+4;k++)if(skinWeight.array[k]>0){
          part.fromBufferAttribute(geo.attributes.normal,j).applyMatrix3(joints[skinIndex.array[k]]);
          normal.addScaledVector(part,skinWeight.array[k])
        }
        normal.normalize();
        low=Math.min(low,point.y);high=Math.max(high,point.y);
        track.set([-point.z,point.x,point.y,-normal.z,normal.x,normal.y].map(x=>Math.round(x*10000)),j*6)
      }
      assert(low>-.05&&low<.05&&high>(seated?1.39:1.6)&&high<(sport?2.3:seated?1.61:2.0),[look,frame,low,high].join(' '));
      if(sport)trackList.push(track);
      else store(track)
    }
    if(player)plays.push({player,trackList});
    await sharp(bytes(src.images[0].bufferView)).removeAlpha().jpeg({quality:95,chromaSubsampling:'4:4:4'})
      .toFile('Content/ArtSources/promenade'+look+'.jpg');
    console.log('Look',look,'vertices',n,'triangles',reduced.length/3);
  }
  assert.equal(plays.length,athletes.length);
  ints(plays.length,poses,positions);
  floats(athletes[0].period);
  for(let i=0;i<positions;i++){
    const {x,y,z}=ballPosition(i*athletes[0].period/positions);
    floats(-100*z,100*x,100*y)
  }
  for(const {player:p,trackList} of plays){
    ints(p.look,p.tint);
    floats(p.phase,p.x,p.y,p.z,p.a);
    trackList.forEach(store)
  }
  fs.writeFileSync('Content/City/Promenade.bin',Buffer.concat(chunks));
  fs.writeFileSync('Match/public/art/promenade.bin',Buffer.concat(web))
}
bake().catch(e=>{console.error(e);process.exitCode=1})
