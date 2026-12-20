// Native skyline, storefront and tower details. Run after changes to the
// shared browser facade plans or the underlying city layout.
const {createCanvas}=require('@napi-rs/canvas'),fs=require('node:fs'),assert=require('node:assert/strict');
global.document={createElement(tag){assert.equal(tag,'canvas');return createCanvas(1,1)}};
(async()=>{
  const T=await import('../Match/public/lib/three.js');
  const {city}=await import('../Match/public/city.mjs'),{districtPlans}=await import('../Match/public/architecture.mjs');
  const {facadeAtlas}=await import('../Match/public/facades.mjs');
  const world=city(true),data=JSON.parse(fs.readFileSync('Content/City/PortSol.json'));
  assert.equal(world.boxes.length,data.boxes.length);
  const palms=world.palms.map(row=>row.map(n=>Math.round(n*10000)/10000));
  const {strandTrees}=await import('../Match/public/headland.mjs');
  const {watersideTrees}=await import('../Match/public/keys.mjs');
  const {rooftopTrees}=await import('../Match/public/roof-club.mjs');
  const {deckTrees}=await import('../Match/public/pool-terrace.mjs');
  const {gardenTrees}=await import('../Match/public/square.mjs');
  const {plantingPlan}=await import('../Match/public/border.mjs');
  const planting=plantingPlan(world).map(([tag,...v])=>[tag,...v.map(n=>Math.round(n*10000)/10000)]);
  const coast=[...strandTrees(),...rooftopTrees(),...gardenTrees(),...deckTrees(),...watersideTrees()].map(([tag,...v])=>[tag,...v.map(n=>Math.round(n*10000)/10000)]);
  if(process.argv.includes('--shore')){
    const inland=list=>list.filter(([,z])=>z<=1000);
    assert.deepEqual(inland(data.palms),inland(palms),'Inland changes need a full city export');
    data.palms=palms;
    data.coast=coast;
    data.planting=planting;
    fs.writeFileSync('Content/City/PortSol.json',JSON.stringify(data));
  }
  assert.deepEqual(data.palms,palms,'Rebake offshore palms with --shore');
  assert.deepEqual(data.planting,planting,'Rebake raised beds with --shore');
  assert.deepEqual(data.coast,coast,'Rebake beach woodland with --shore');
  world.boxes.forEach((b,i)=>{
    if([4,5,6].includes(b[7]))assert.deepEqual(data.boxes[i],b.map(n=>typeof n==='number'?Math.round(n*10000)/10000:n),'City bake differs at '+i)
  });
  const files=[],totals=[0,0,0],styles=new Set();
  const basis=new T.Matrix4().set(0,0,-1,0,1,0,0,0,0,1,0,0,0,0,0,1);
  const inverse=basis.clone().invert(),m=new T.Matrix4(),t=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),color=new T.Color();
  for(const [tier,parts] of districtPlans(world)){
    for(const p of parts){
      if(!p)continue;
      const count=p.surface.length/4,buf=Buffer.alloc(count*44);
      totals[tier]+=count;
      for(let i=0;i<count;i++){
        m.fromArray(p.matrix,i*16).premultiply(basis).multiply(inverse).decompose(t,q,s);
        assert(Math.min(s.x,s.y,s.z)>0&&Math.abs(q.length()-1)<.001);
        const packed=p.surface[i*4+3];
        const v=[...t.multiplyScalar(100),...q.normalize(),...s];
        assert(v.every(Number.isFinite));
        v.forEach((a,j)=>buf.writeFloatLE(a,44*i+4*j));
        // The high bit holds finish bit 4, above the detail tier and cylinder bit.
        const style=packed%100,flag=(style&15)+16*tier+(packed>=100?64:0)+(style&16)*8;
        assert(style<=16);
        styles.add(style);
        const rgba=color.fromArray(p.surface,i*4).getHex()+flag*0x1000000;
        buf.writeUInt32LE(rgba,44*i+40);
      }
      files.push(buf)
    }
  }
  const header=Buffer.alloc(12);
  header.write('PSD1');header.writeUInt32LE(data.boxes.length,4);
  header.writeUInt32LE(totals.reduce((a,b)=>a+b),8);
  const output=Buffer.concat([header,...files]);
  fs.writeFileSync('Content/City/District.bin',output);
  fs.writeFileSync('Content/ArtSources/port_frontage.png',facadeAtlas().image.toBuffer('image/png'));
  console.log('District transforms by tier',totals,'finishes',styles.size,'bytes',output.length)
})().catch(e=>{console.error(e);process.exitCode=1})
