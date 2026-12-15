const {chromium}=require('playwright');
const path=require('path');
const mode=process.argv[2]||'lifecycle',mobile=process.argv.includes('--mobile');
require('node:fs').mkdirSync('.work',{recursive:true});
const {strict:assert}=require('assert');
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try{
  const page=await browser.newPage({viewport:{width:1760,height:224*13}}),errors=[];
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());console.log(m.text().slice(0,2500))});
  page.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
  await page.route('http://assets.local/**',r=>{
    const file=r.request().url().slice(20);
    if(!file)return r.fulfill({body:'<html><body style="margin:0;background:#8b9395"><canvas></canvas></body></html>',contentType:'text/html'});
    return r.fulfill({path:path.resolve('Match/public/',file),
       contentType:file.endsWith('.glb')?'model/gltf-binary':file.endsWith('.hdr')?'application/octet-stream':'text/javascript'})
  });
  await page.goto('http://assets.local/');
  await page.evaluate(async ({test,mobile})=>{
    const [T,{GLTFLoader},{RGBELoader},{fleet,isBike},{fit},motors]=await Promise.all(['lib/three.js','lib/GLTFLoader.js','lib/RGBELoader.js','city.mjs','objects.mjs','motors.mjs'].map(f=>import('/'+f)));
    const {rollVehicle,vehicleImpact,releaseVehicle}=motors;
    const [vector,...models]=await Promise.all(['vector',...fleet.map((_,i)=>'v'+i)].map(name=>new GLTFLoader().loadAsync((mobile&&name==='vector'?'/art/mobile/':'/art/')+name+'.glb').then(m=>m.scene)));
    const assets={vector,mobile};
    for(const i of fleet.keys())if(i!==3)assets['motor'+i]=(await new GLTFLoader().loadAsync((mobile&&i<9?'/art/mobile/motor':'/art/motor')+i+'.glb')).scene;
    const canvas=document.querySelector('canvas');canvas.width=innerWidth;canvas.height=innerHeight;let ctx=canvas.getContext('2d');
    const gl=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}),scene=new T.Scene(),cam=new T.OrthographicCamera(-2.75,2.75,1.46,-1.34,.01,100);
    gl.setSize(440,224);
    const env=await new RGBELoader().loadAsync('art/env.hdr');
    env.mapping=T.EquirectangularReflectionMapping;
    const dat=env.image.data,limit=T.DataUtils.toHalfFloat(9);
    for(let i=0;i<dat.length;i++)if(dat[i]>limit)dat[i]=limit;
    scene.background=new T.Color(0x8b9395);scene.environment=env;scene.environmentIntensity=.64;
    gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.1;
    const sun=new T.DirectionalLight(0xffe1b3,3.08);
    if(test==='lifecycle'){
      gl.shadowMap.enabled=true;
      sun.castShadow=true;
      sun.shadow.mapSize.set(384,384);sun.shadow.camera.far=350;
      sun.shadow.camera.updateProjectionMatrix();
    }
    sun.position.set(-85,89,68);scene.add(sun,new T.HemisphereLight(0xc6defc,0xf0d4bf,1.08));
    for(let t=0;t<models.length;t++){
      if(test==='measure'){
        const fitted=motors.fittedMotor(t===3?assets.vector:assets['motor'+t],t);
        const print=v=>v.toArray().map(x=>x.toFixed(2)).join(',');
        const v=new T.Vector3();
        let relevant=fitted.children.filter(c=>/plate|checker|sign_glow|light_front|backlight|wind|lamp|light_rear|glass|rim_paint/.test(c.material.name));
        console.log('type '+t,relevant.map(c=>c.material.name+' '+print(c.geometry.boundingBox.getCenter(v))+' size '+print(c.geometry.boundingBox.getSize(v))).join(' / '));
      }
      const m=fleet[t],o=new T.Group(),root=fit(models[t].children[0],[m[5],m[7],m[6]]);
      root.rotation.set(0,Math.PI,0,'YXZ');
      root.material.roughness=.77;root.material.envMapIntensity=1.2;
      o.add(root);scene.add(o);
      const s={t,hp:m[8],s:0,down:0,dmg:[0,0,0,0],burn:0,lean:0,braking:0,tip:0,buckle:null,frontWear:0};
      const look=(a,b,c,slot)=>{
        const k=5.5/(m[6]+.19);
        cam.zoom=k;cam.updateProjectionMatrix();
        cam.position.set(a,b+m[7]/2,c);cam.lookAt(0,m[7]/2,0);
        gl.render(scene,cam);
        ctx.drawImage(gl.domElement,440*slot,t*224)
      };
      const advance=(n=1)=>{for(let i=0;i<n;i++){root.rotation.set(0,Math.PI,0,'YXZ');rollVehicle(o,s,1/60,15,assets,t)}};
      if(test==='lifecycle'){
        const check=(value,msg)=>{if(!value)throw new Error(t+' '+msg)};
        const twin=o.clone();
        const intact={...s};
        scene.add(twin);
        rollVehicle(twin,intact,1/60,15,assets,t+1);
        const g=twin.userData.gear;
        const box=new T.Box3().setFromObject(g.parts).getSize(new T.Vector3());
        check(Math.abs(box.x-m[5])<.05&&Math.abs(box.y-m[7])<.05&&Math.abs(box.z-m[6])<.08,'wrong vehicle size '+box.toArray());
        check(g.wheels.length===(isBike(t)?2:4),'wrong wheel count');
        if(t>=9){
          const hubs=letter=>g.wheels.filter(w=>w.axle[0]===letter).map(w=>w.centre);
          const front=hubs('F'),rear=hubs('R');
          const spacing=front[0].z-rear[0].z;
          const targets={9:[2.665,1.473,1.455],10:[2.450,1.502,1.578],11:[1.495],12:[1.410]};
          const [wheelbase,frontTrack,rearTrack]=targets[t];
          check(Math.abs(spacing-wheelbase)<.006,'wheelbase '+spacing);
          if(frontTrack)for(const [pair,track] of [[front,frontTrack],[rear,rearTrack]]){
            check(Math.abs(Math.abs(pair[0].x-pair[1].x)-track)<.006,'track '+track)
          }
        }
        for(const {centre,hub,axle,radius} of g.wheels){
          check(Math.abs(centre.y-radius)<.04,'not on ground '+centre.y+' '+radius);
          check(axle[0]==='F'?centre.z>0:centre.z<0,'axle label');
        }
        if(t<9){
          for(const w of g.wheels)check(Math.abs(1-w.ratio)<.001,'oval tyre');
          check(g.control.fleetSlot.value===t,'wrong traffic livery');
          const f=g.wheels.find(w=>w.axle.startsWith('F')),r=g.wheels.find(w=>w.axle.startsWith('R'));
          rollVehicle(twin,{...intact,s:9,steer:.3},1/60,15,assets,t+1);
          check(Math.abs(f.hub.rotation.y+.3)<.001&&r.hub.rotation.y===0,'wrong steering axle');
          check(f.spin.rotation.x>0&&r.spin.rotation.x>0,'wheel rotation');
        }else check(!g.control.fleetSlot,'traffic styling on the reference collection');
        twin.visible=false;
        const vertices=g.panels[0].geometry.attributes.position.array;
        const baseline=vertices.slice();
        let heap;
        for(let round=0;round<5;round++){
          advance();
          look(8,3,-9,0);
          check(o.userData.gear.panels[0].geometry===g.panels[0].geometry,'geometry not shared');
          vehicleImpact(o,{type:'impact',id:t,o:[.42,.56,-m[6]*.5],zone:0});
          Object.assign(s,{hp:5,dmg:[99,0,0,73],burn:100,s:5});
          advance(8);look(8,3,-9,1);
          const gear=o.userData.gear;
          check(!!gear.wear&&!g.wear,'wear isolation');
          check(gear.panels[0].material!==g.panels[0].material,'cross-instance paint');
          check(gear.wheels.some(w=>w.hub.scale.y<.88),'tire unchanged');
          if(isBike(t)){
            s.tip=-18;advance();check(gear.parts.rotation.z< -1.3&&gear.parts.position.y>.2,'bike stayed upright');
            s.tip=0;advance();check(gear.parts.rotation.z===0&&gear.parts.position.y===0,'bike failed to right itself')
          }else{
            s.buckle=[85,0,0,0];s.frontWear=54;advance();
            const front=gear.wheels.filter(w=>w.axle[0]==='F').map(w=>w.hub.scale.y);
            check(Math.abs(front[0]-front[1])>.04,'corner damage affected both front wheels equally')
          }
          check(!!o.userData.effects,'missing plume');
          const marks=o.userData.scars,smoke=o.userData.effects;
          rollVehicle(o,s,1/60,102,assets,t);
          check(o.userData.scars===marks&&o.userData.effects===smoke&&!o.userData.gear,'LOD damage retention');
          advance();
          check(o.userData.scars===marks&&o.userData.effects===smoke,'detailed LOD return');
          Object.assign(s,{hp:0,down:150,burn:0,s:0});
          advance(4);look(8,3,-9,2);
          check(o.userData.gear.control.scorched.value,'wreck skipped');
          check(!g.control.scorched.value,'cross-instance damage');
          Object.assign(s,intact);advance();look(8,3,-9,3);
          check(!o.userData.effects&&!o.userData.scars&&!o.userData.gear.wear&&!o.userData.gear.control.scorched.value,'respawn failed');
          check(vertices.every((v,i)=>v===baseline[i]),'changed pristine geometry');
          rollVehicle(o,s,1/60,135,assets,t);
          check(!o.userData.gear&&root.visible&&o.children.length===1,'LOD teardown');
          if(heap!==undefined)check(heap===gl.info.memory.geometries,'resource growth');
          heap=gl.info.memory.geometries;
        }
        releaseVehicle(twin);scene.remove(twin);
        console.log('checks passed, vehicle',t,'bounds',box.toArray().join(','),'active geometries',heap);
      }else if(test==='before'||test==='profile'){
        advance();look(10,0,0,0);look(1,1,-10,1);look(1,1,10,2);s.braking=1;advance();look(4,.5,9,3)
      }else{
        advance();look(8,3,-9,0);
        vehicleImpact(o,{type:'armor',id:t,owner:11,o:[.4,.59,-m[6]/2],zone:0,n:20});
        Object.assign(s,{hp:m[8]*.52,dmg:[61,0,0,32]});
        advance(30);look(8,3,-9,1);
        vehicleImpact(o,{type:'impact',id:t,owner:11,o:[.4,.59,-m[6]/2],zone:0,n:60});
        Object.assign(s,{hp:8,dmg:[91,24,16,70],burn:150});
        advance(5);look(8,3,-9,2);
        Object.assign(s,{hp:0,dmg:[100,42,73,100],burn:0,down:250});
        advance(55);look(8,3,-9,3);
        Object.assign(s,{hp:m[8],dmg:[0,0,0,0],burn:0,down:0});
        advance();
        releaseVehicle(o);
      }
      scene.remove(o)
    }
    console.log('Draw calls '+gl.info.render.calls+' programs '+gl.info.programs.length);
  },{test:mode,mobile});
  await page.screenshot({path:'.work/vehicle-'+mode+(mobile?'-mobile':'')+'.jpg',quality:94});
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
})();
