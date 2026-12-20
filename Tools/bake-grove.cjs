// Bake the existing game trees as two instanced levels of detail for UE.
// A pair of orthogonal, alpha-tested views per tree keeps distant silhouettes.
const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
async function main(){
  const T=await import('../Match/public/lib/three.js');
  const {datePalm}=await import('../Match/public/grove.mjs'),{shadeTree}=await import('../Match/public/canopy.mjs');
  const {host}=await import('../Match/server.mjs');
  const {borderPlants}=await import('../Match/public/border.mjs');
  const out=[Buffer.from('PSG3')];
  for(const tree of [datePalm(null),shadeTree(null,null,null),borderPlants(null,null),borderPlants(null,null,true),
    borderPlants(null,null,false,true),borderPlants(null,null,true,true)]){
    for(const item of tree){
      const g=item.geometry, {position:p,normal:n,uv,color}=g.attributes;
      const triangles=g.index?.array||Uint32Array.from({length:p.count},(_,i)=>i);
      const b=Buffer.alloc(8+36*p.count+4*triangles.length);
      b.writeUInt32LE(p.count,0);b.writeUInt32LE(triangles.length,4);
      for(let i=0;i<p.count;i++){
        const values=[-p.getZ(i)*100,p.getX(i)*100,p.getY(i)*100,-n.getZ(i),n.getX(i),n.getY(i),
          uv?.getX(i)??0,1-(uv?.getY(i)??0)];
        if(Math.hypot(...values.slice(3,6))<.01)values[5]=1;
        assert(values.every(Number.isFinite));
        values.forEach((v,j)=>b.writeFloatLE(v,8+36*i+j*4));
        const tint=item.material.color.clone();
        if(color)tint.multiply(new T.Color().fromBufferAttribute(color,i));
        b.writeUInt32LE(tint.getHex(T.LinearSRGBColorSpace),8+36*i+32);
      }
      triangles.forEach((v,i)=>b.writeUInt32LE(v,8+36*p.count+4*i));
      out.push(b);
      console.log(p.count,'vertices',triangles.length/3,'triangles')
    }
  }
  const match=await host({port:0,bots:0});let browser;
  try{
    browser=await chromium.launch({channel:'chrome',headless:true});
    const page=await browser.newPage();
    await page.route('**/bake-grove',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Canopy LOD</title>'}));
    await page.goto(new URL('/bake-grove',match.url).href);
    const atlas=await page.evaluate(async()=>{
      const T=await import('/lib/three.js'),{datePalm}=await import('/grove.mjs'),{shadeTree}=await import('/canopy.mjs');
      const render=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
      render.setSize(512,512);render.setClearColor(0,0);
      const loader=new T.TextureLoader();
      const maps=await Promise.all(['palm_bark','branch_diff','leaves_diff','leaves_alpha'].map(async key=>{
        const t=await loader.loadAsync('/art/'+key+'.jpg');
        if(key!=='leaves_alpha')t.colorSpace=T.SRGBColorSpace;
        t.wrapS=t.wrapT=T.RepeatWrapping;return t
      }));
      const sheet=document.createElement('canvas');sheet.width=sheet.height=1024;
      const ctx=sheet.getContext('2d');
      const scene=new T.Scene(),sun=new T.DirectionalLight(0xfff0cb,1.5);
      sun.position.set(-25,85,38);scene.add(sun,new T.HemisphereLight(0xe3ecff,0xf2d3b9,1.38));
      const eye=new T.OrthographicCamera(-5.5,5.5,10.7,-.3,.01,30);
      for(const [i,plant] of [datePalm(maps[0]),shadeTree(...maps.slice(1))].entries()){
        scene.add(...plant);
        for(let view=0;view<2;view++){
          eye.position.set(view?15:0,0,view?0:15);eye.lookAt(0,0,0);
          render.render(scene,eye);ctx.drawImage(render.domElement,view*512,i*512)
        }
        scene.remove(...plant);
      }
      render.dispose();
      const im=ctx.getImageData(0,0,1024,1024),a=im.data;
      const mask=ctx.createImageData(1024,1024);
      for(let i=0;i<a.length;i+=4){
        mask.data[i]=mask.data[i+1]=mask.data[i+2]=a[i+3];mask.data[i+3]=255;
        if(a[i+3]<10){a[i]=64;a[i+1]=78;a[i+2]=36}
        a[i+3]=255
      }
      const write=img=>{ctx.putImageData(img,0,0);return sheet.toDataURL().split(',')[1]};
      return [write(im),write(mask)]
    });
    for(const [i,name] of ['silhouette','mask'].entries()){
      const bytes=Buffer.from(atlas[i],'base64');
      assert(bytes.length>15000);
      fs.writeFileSync('Content/ArtSources/grove_'+name+'.png',bytes)
    }
    fs.writeFileSync('Content/City/Grove.bin',Buffer.concat(out))
  }finally{await browser?.close();match.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
