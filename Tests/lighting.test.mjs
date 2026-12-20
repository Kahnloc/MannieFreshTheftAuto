import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../Match/public/lib/three.js';
import {atmosphere,streetLighting,nearRio} from '../Match/public/coastal-light.mjs';
import {trafficLighting,lampCenters,rearFace} from '../Match/public/traffic-lighting.mjs';
import {readFileSync} from 'node:fs';
import {prepareSurfaces,preparePasses,prepareDamageDraw,prepareBindings,damageTint} from '../Match/public/surface-loading.mjs';
import {worldOrbs} from '../Match/public/orbs.mjs';
import {fleet,isBike} from '../Match/public/city.mjs';

test('damage feedback keeps the transparent center, farthest corner ellipse and original ramp after resize',()=>{
  const side=768;
  const {data}=damageTint({data:new Uint8ClampedArray(side*side*4)},side);
  const alpha=(x,y)=>data[4*(y*side+x)+3];
  assert.equal(alpha(0,0),190);
  assert.equal(alpha(side/2,side/2),0);
  assert.equal(alpha(230,384),0);
  const radius=Math.hypot(.5,383.5)/(384*Math.SQRT2);
  assert.equal(alpha(384,0),Math.round(190*(radius-.3)/.7));
  assert.equal(alpha(145,21),alpha(side-146,side-22));
  assert.deepEqual([...data.slice(0,3)],[255,50,38]);
});

test('surface loading reuses shared textures and avoids large phone and render target uploads',async()=>{
  const maps=[512,1024,2048].map(width=>new T.Texture({width,height:width}));
  const scene=new T.Group(),target=new T.WebGLRenderTarget(64,64);
  for(let i=0;i<2;i++)scene.add(new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({
    map:maps[0],roughnessMap:maps[1],metalnessMap:maps[1],normalMap:maps[2],aoMap:target.texture
  })));
  for(const mobile of [true,false]){
    const seen=[];
    await prepareSurfaces({initTexture:t=>seen.push(t)},scene,mobile,async()=>{});
    assert.deepEqual(seen,mobile?[maps[0],maps[1]]:[maps[0],maps[2],maps[1]])
  }
});

test('the world enamel, tail and glint use the programs and maps prepared during loading',async()=>{
  const scene=new T.Scene(),textures=[];
  const draw=worldOrbs(scene,(_,width,height)=>new T.Texture({width,height}));
  const preview=draw.preview();
  await prepareSurfaces({initTexture:t=>textures.push(t)},preview,false);
  assert.deepEqual(textures.map(t=>t.image.width),[1024,64]);
  draw([{id:1,o:[4,2,5],v:[1,0,3],life:80}],1/60);
  const paint=scene.getObjectByName('Port Sol enamel');
  assert.equal(paint.geometry.attributes.position.count,539);
  assert.equal(paint.material,preview.getObjectByName(paint.name).material);
  assert.equal(scene.getObjectByProperty('isLine',true).material,preview.getObjectByProperty('isLine',true).material);
  assert.equal(scene.getObjectByProperty('isSprite',true).material.map,textures[1]);
  draw([],1/60);assert.equal(scene.children.length,0)
});

test('prepare vehicle depth without scene fog and restore it before async shader polling',async()=>{
  for(const failure of [false,true]){
    const fog=new T.FogExp2(0xd7f6ff,.003),scene=new T.Scene(),cam=new T.PerspectiveCamera();
    scene.fog=fog;
    const group=new T.Group(),nested=new T.Group(),body=new T.Mesh(),light=new T.PointLight();
    const shadow=new T.Mesh(body.geometry,new T.MeshDepthMaterial());
    nested.add(body,shadow);group.add(nested);scene.add(light);
    const calls=[];
    const prepare=(set,camera,world,profile)=>{
      assert.equal(camera,cam);assert.equal(profile,'ultra');assert.equal(world,scene);
      assert.equal(light.parent,scene);
      set.traverse(o=>{if(o.isMesh)calls.push([o.id,world.fog])});
      if(set!==group&&failure)throw Error('compile failed');
      return Promise.resolve().then(()=>assert.equal(world.fog,fog))
    };
    const task=preparePasses(prepare,group,cam,scene,'ultra');
    if(failure)await assert.rejects(task,/compile failed/);
    else await task;
    assert.deepEqual(calls,[[body.id,fog],[shadow.id,null]]);
    assert.equal(scene.fog,fog);assert.equal(body.parent,nested)
  }
});

test('first vehicle damage draw isolates the HDR target and shadows even if the driver fails',()=>{
  for(const failure of [false,true]){
    const street=new T.Scene(),traffic=new T.Group(),panel=new T.Mesh();
    panel.customDepthMaterial=new T.MeshDepthMaterial();
    panel.castShadow=panel.receiveShadow=true;
    traffic.add(panel,new T.Mesh());
    const sun=new T.DirectionalLight(),hidden=new T.PointLight();
    sun.castShadow=true;sun.shadow.mapSize.set(3072,3072);hidden.visible=false;
    street.add(sun,hidden);street.fog=new T.FogExp2();street.environment=new T.Texture();
    const original=new T.WebGLRenderTarget(1,1);
    let active=original,released=0,draws=0;
    const renderer={
      getRenderTarget:()=>active,setRenderTarget:t=>{active=t},
      render(stage,camera){
        draws++;
        assert.equal(active.texture.type,T.HalfFloatType);assert.equal(active.samples,4);
        assert.equal(active.width,32);assert.equal(camera.isPerspectiveCamera,true);
        active.addEventListener('dispose',()=>released++);
        assert.equal(stage.fog,street.fog);assert.equal(stage.environment,street.environment);
        assert.equal(stage.children.length,2);
        const [body,light]=stage.children;
        assert.notEqual(panel,body);
        for(const key of ['geometry','material','customDepthMaterial','castShadow','receiveShadow'])
          assert.equal(body[key],panel[key]);
        assert.notEqual(light.shadow,sun.shadow);assert.equal(light.shadow.mapSize.x,32);
        light.shadow.map={dispose(){released++}};
        if(failure)throw Error('draw failed')
      }
    };
    const prep=()=>prepareDamageDraw(renderer,traffic,street);
    if(failure)assert.throws(prep,/draw failed/);else prep();
    assert.equal(active,original);assert.equal(draws,1);assert.equal(released,2);
    assert.equal(panel.parent,traffic);assert.equal(sun.parent,street);
    assert.equal(sun.shadow.mapSize.x,3072);assert.equal(sun.shadow.map,null);
    prepareDamageDraw(renderer,new T.Group(),street);assert.equal(draws,1)
  }
});

test('every compiled binding is discovered once during loading when supported',async()=>{
  const calls=[];
  const programs=[1,2,3].map(id=>({getUniforms(){calls.push(id)},getAttributes(){calls.push(-id)}}));
  await prepareBindings({info:{programs}},async()=>{});
  await prepareBindings({});
  assert.deepEqual(calls,[1,-1,2,-2,3,-3])
});
test('traffic lighting follows steering, braking and visibility for the full fleet',()=>{
  for(const mobile of [true,false]){
    const scene=new T.Scene(),air=atmosphere(),car=new T.Group(),viewer=new T.Vector3();
    const update=trafficLighting(scene,{air},mobile),batch=scene.children[0];
    const matrix=new T.Matrix4(),source=new T.Vector3(),tip=new T.Vector3();
    car.position.set(4,0,9);car.rotation.y=-Math.PI/2;
    for(const [t,m] of fleet.entries()){
      const state={t,auto:13,driver:0,braking:0};
      const render=()=>update([car],[state],viewer);
      air.phase.value=0;render();assert(!batch.visible);
      air.phase.value=2;render();
      assert.equal(batch.count,isBike(t)?2:4);
      for(let i=0;i<batch.count;i++){
        batch.getMatrixAt(i,matrix);source.setFromMatrixPosition(matrix);
        tip.set(0,0,-1).applyMatrix4(matrix);
        const end=i%2?-1:1;
        assert(Math.abs(source.x-car.position.x-end*(m[6]*.5+.04))<.00001);
        assert((tip.x-source.x)*end>4);
        assert(Math.abs(source.z-car.position.z)<m[5]*.5)
      }
      const lens=batch.geometry.attributes.fixture;
      const front=lens.getY(0),rear=lens.getY(1);
      state.braking=1;render();assert(lens.getY(1)>rear);assert.equal(lens.getY(0),front);
      state.auto=0;render();
      assert.equal(batch.count,isBike(t)?0:2);
      if(!isBike(t))for(let j=0;j<2;j++){
        assert.equal(lens.getX(j),0);
        assert(lens.getY(j)>0&&lens.getY(j)<rear);
        batch.getMatrixAt(j,matrix);source.setFromMatrixPosition(matrix);
        assert(Math.abs(source.x-car.position.x+m[6]*.5+.04)<.00001);
      }
      viewer.z=33;render();assert(!batch.visible);viewer.z=0;
      state.driver=1;render();assert(batch.visible);
      state.down=1;render();assert(!batch.visible);
      state.down=0;car.visible=false;render();assert(!batch.visible);car.visible=true;
      viewer.z=80;render();assert(!batch.visible);viewer.z=0
    }
    update(Array(25).fill(car),Array(25).fill({t:0,auto:1}),viewer);
    assert.equal(batch.count,mobile?32:64);
    assert.equal(scene.children.length,3)
  }
});

test('light anchors agree in both renderers and glare turns and brakes with its vehicle',()=>{
  const native=readFileSync(new URL('../Source/Breakline/PortRain.cpp',import.meta.url),'utf8');
  const values=native.match(/Anchors\[\]\[4\]=\{([^;]+)\};/)[1];
  assert.deepEqual(JSON.parse('['+values.replaceAll('{','[').replaceAll('}',']')+']'),lampCenters);
  assert.equal(lampCenters.length,fleet.length);
  for(const mobile of [true,false]){
    const scene=new T.Scene(),air=atmosphere(),car=new T.Group(),eye=new T.Vector3(0,1.4,-18);
    const update=trafficLighting(scene,{air},mobile),[,glow,streaks]=scene.children;
    assert.equal(streaks.instanceMatrix,glow.instanceMatrix);
    assert.equal(streaks.geometry.attributes.signal,glow.geometry.attributes.signal);
    assert.equal(streaks.material.uniforms.reflected,air.mirrorEnabled);
    assert(streaks.material.depthTest&&!streaks.material.depthWrite);
    const signals=glow.geometry.attributes.signal;
    assert(glow.material.depthTest&&!glow.material.depthWrite);
    const state={t:1,auto:11,braking:0},draw=()=>update([car],[state],eye);
    air.phase.value=2;
    for(const [t,spec] of fleet.entries()){
      state.t=t;car.rotation.y=0;state.braking=0;draw();
      assert.equal(glow.count,isBike(t)?1:2);
      assert(streaks.visible&&streaks.count===glow.count);
      assert.equal(signals.getX(0),1);
      const m=new T.Matrix4();glow.getMatrixAt(0,m);
      const p=new T.Vector3().setFromMatrixPosition(m);
      assert(Math.abs(p.x+lampCenters[t][0]/100)<.00001);
      assert(Math.abs(p.y-lampCenters[t][1]/100)<.00001);
      assert(Math.abs(p.z+spec[6]*.5+.03)<.00001);
      car.rotation.y=Math.PI/2;draw();assert(!glow.visible&&!streaks.visible);
      car.rotation.y=Math.PI;draw();assert.equal(signals.getX(0),0);
      const idle=signals.getY(0);state.braking=.8;draw();assert(signals.getY(0)>idle);
    }
    eye.z=100;draw();assert(glow.visible&&!scene.children[0].visible);
    eye.y=18;draw();assert(!streaks.visible);eye.y=1.4;
    air.phase.value=1;draw();assert(glow.visible&&!streaks.visible);
    air.phase.value=2;state.down=1;draw();assert(!glow.visible&&!streaks.visible);
    state.down=0;car.visible=false;draw();assert(!glow.visible);
    car.visible=true;air.phase.value=0;draw();assert(!glow.visible);
  }
});

test('rear glare follows the fitted lens under steering, banking and suspension pitch',()=>{
  const cpp=readFileSync('Source/Breakline/PortRain.cpp','utf8');
  assert.deepEqual(JSON.parse('['+cpp.match(/RearFace\[\]=\{([^;]+)\};/)[1]+']'),rearFace);
  for(const t of [9,10,11,12]){
    const parts=JSON.parse(readFileSync('Content/City/motor'+t+'.json'));
    const lamps=parts.filter(s=>['red','light_rear','lamp_red','red_lens'].includes(s[5]));
    const outer=Math.max(...lamps.flatMap(s=>s[1].filter((_,i)=>i%3===0).map(v=>-v)));
    assert(Math.abs(outer-rearFace[t-9])<.5);
    const scene=new T.Scene(),air=atmosphere(),car=new T.Group(),suspension=new T.Group(),body=new T.Group();
    const update=trafficLighting(scene,{air},true),glow=scene.children[1];
    car.add(suspension);suspension.add(body);
    car.userData.gear={body};
    air.phase.value=2;
    car.position.set(2,.018,7);car.rotation.y=.58;
    suspension.rotation.set(-.15,Math.PI,.074,'YXZ');
    suspension.position.y=.12;
    const state={t,braking:.83,driver:1};
    for(const roll of [-.31,0,.21]){
      body.rotation.set(.037,0,roll,'YXZ');
      update([car],[state],new T.Vector3(11,1.5,22));
      assert.equal(glow.count,isBike(t)?1:2);
      const frame=new T.Matrix4();glow.getMatrixAt(0,frame);
      const actual=new T.Vector3().setFromMatrixPosition(frame);
      const anchor=new T.Vector3(lampCenters[t][2]*.01,lampCenters[t][3]*.01,-(rearFace[t-9]+.45)*.01);
      assert(actual.distanceTo(body.localToWorld(anchor))<.00001);
    }
  }
});

test('parked tail lamps fade on approach and never displace a moving headlight',()=>{
  for(const mobile of [true,false]){
    const scene=new T.Scene(),air=atmosphere(),car=new T.Group(),viewer=new T.Vector3();
    const update=trafficLighting(scene,{air},mobile),batch=scene.children[0];
    const lens=batch.geometry.attributes.fixture;
    const idle={t:9,driver:0,auto:0},driving={...idle,auto:11};
    air.phase.value=2;
    const measure=z=>{viewer.z=z;update([car],[idle],viewer);return batch.visible?lens.getY(0):0};
    const near=measure(2),far=measure(18);
    assert(near>far&&far>0);assert.equal(measure(22),0);
    viewer.z=3;
    const states=[idle,...Array(20).fill(driving)];
    update(states.map(()=>car),states,viewer);
    assert.equal(batch.count,mobile?32:64);
    for(let j=0;j<batch.count;j++)assert.equal(lens.getX(j),1-j%2);
    air.phase.value=0;assert.equal(measure(2),0);
    air.phase.value=2;idle.down=1;assert.equal(measure(2),0);
  }
});

function setup(mobile=false){
  const scene=new T.Scene(),sun=new T.DirectionalLight(0xffd4a6,5.17);
  const hemi=new T.HemisphereLight(),bounce=new T.DirectionalLight(),air=atmosphere();
  const cam=new T.PerspectiveCamera(72,16/9,.033,4700);
  cam.position.set(-4,1.6,14);cam.updateMatrixWorld();
  scene.add(cam);scene.fog=new T.FogExp2(0xbacddd,.00226);
  const renderer={
    extensions:{has(){return false}},domElement:{width:1920},shadowMap:{autoUpdate:true,needsUpdate:true},
    current:null,calls:0,setRenderTarget(v){this.current=v},getRenderTarget(){return this.current},
    render(s,r){
      this.calls++;assert.equal(s,scene);assert.equal(cam.visible,false);
      assert.equal(this.shadowMap.autoUpdate,false);assert.equal(this.shadowMap.needsUpdate,false);
      assert.equal(air.mirror.value,null);assert(this.current);assert(r.position.y<0);
      assert(r.projectionMatrix.elements.every(Number.isFinite));
    }
  };
  const light=streetLighting(scene,renderer,{air},sun,hemi,bounce,mobile);
  return {cam,scene,renderer,air,light,sun}
}

test('night reflections never request a second render on phones, ordinary interiors, high altitudes or lower settings',()=>{
  for(const mobile of [true,false]){
    const {light,cam,renderer,air}=setup(mobile);
    light.select('night');light.apply(true);
    light.reflect(cam,'high',false);
    light.reflect(cam,'ultra',true);
    if(mobile)light.reflect(cam,'ultra',false);
    cam.position.y=41;light.reflect(cam,'ultra',false);
    assert.equal(renderer.calls,0);assert.equal(air.mirrorEnabled.value,0);
  }
});

test('switching back to daylight releases the reflection and restores sunlight and fog',()=>{
  const {light,cam,renderer,air,sun,scene}=setup();
  light.select('night');light.apply(false);
  assert.equal(air.phase.value,0);
  light.apply(true);light.reflect(cam,'ultra',false);
  assert.equal(air.phase.value,2);assert.equal(renderer.calls,1);
  assert.equal(cam.visible,true);assert.equal(renderer.current,null);
  assert(air.mirror.value?.isTexture);assert.equal(air.mirrorEnabled.value,1);
  light.select('dusk');light.apply(true);
  assert.equal(air.phase.value,1);assert.equal(air.mirror.value,null);
  assert.equal(air.mirrorEnabled.value,0);
  light.select('invalid');light.apply(true);
  assert.equal(air.phase.value,0);assert.equal(sun.color.getHex(),0xffd4a6);
  assert.equal(scene.fog.color.getHex(),0xbacddd);
  assert.equal(scene.fog.density,.00226);
});

test('day and dusk haze thin continuously at the shore and restore on reentry to the arena',()=>{
  for(const mobile of [true,false])for(const name of ['day','dusk']){
    const {light,scene}=setup(mobile);
    light.select(name);
    const density=z=>{light.apply(true,z);return scene.fog.density};
    const inland=density(0),mid=density(810),offshore=density(1270);
    assert(inland>mid&&mid>offshore&&offshore>0);
    assert.equal(density(140),inland);
  }
});

test('the reflected pass mutes the first-person light without changing the light count',()=>{
  const {light,cam,scene,renderer}=setup();
  const view=new T.PointLight(0xffe6ce,.63);
  scene.add(view);
  light.select('night');light.apply(true);
  const submit=renderer.render.bind(renderer);
  renderer.render=(s,r)=>{
    let visibleLights=0;
    s.traverseVisible(o=>{if(o.isLight)visibleLights++});
    assert.equal(visibleLights,1);assert.equal(view.intensity,0);
    submit(s,r)
  };
  light.reflect(cam,'ultra',false,view);
  assert.equal(view.intensity,.63);assert(cam.visible);assert.equal(renderer.calls,1)
});
test('only a successful mirror pass permits reusing the world transforms for this frame',()=>{
  const {light,cam,scene,renderer,air}=setup();
  const child=new T.Object3D();cam.add(child);
  const moving=new T.Object3D();scene.add(moving);
  light.select('night');light.apply(true);
  const draw=renderer.render.bind(renderer);
  renderer.render=(s,r)=>{if(s.matrixWorldAutoUpdate)s.updateMatrixWorld();draw(s,r)};
  for(const x of [1,3,7]){
    child.position.x=x;moving.position.x=x*2;
    light.reflect(cam,'ultra',false);
    assert.equal(air.mirrorEnabled.value,1);
    assert.equal(child.matrixWorld.elements[12],x+cam.position.x);
    assert.equal(moving.matrixWorld.elements[12],x*2);
    light.reflect(cam,'ultra',true);
    assert.equal(air.mirrorEnabled.value,0)
  }
  assert.equal(renderer.calls,3)
});
test('a failed mirror render restores the main camera, target and shadow state',()=>{
  const {light,cam,renderer}=setup();
  light.select('night');light.apply(true);
  const old={};renderer.current=old;
  renderer.render=()=>{throw Error('test')};
  const view=new T.PointLight(0xffe6ce,.71);
  assert.throws(()=>light.reflect(cam,'ultra',false,view),/test/);
  assert.equal(view.intensity,.71);
  assert.equal(renderer.current,old);assert(cam.visible);
  assert.deepEqual(renderer.shadowMap,{autoUpdate:true,needsUpdate:true});
});

test('Río uses just one clipped floor pass on desktop Ultra and clears it when leaving',()=>{
  for(const mobile of [true,false]){
    const {light,cam,renderer,air}=setup(mobile);
    cam.position.set(-29.73,1.14,43.68);cam.updateMatrixWorld();
    for(const period of ['day','night']){
      light.select(period);light.apply(true);
      renderer.calls=0;
      light.reflect(cam,'ultra',true);
      assert.equal(renderer.calls,mobile?0:1);
      assert.equal(air.floorLive.value,mobile?0:1);
      assert.equal(air.mirrorEnabled.value,0);
      if(!mobile)assert.equal(air.mirror.value.image.width,672);
      light.reflect(cam,'high',true);
      assert.equal(air.floorLive.value,0);
      assert.equal(renderer.calls,mobile?0:1);
    }
    light.reflect(cam,'ultra',true);
    cam.position.x=0;
    light.reflect(cam,'ultra',false);
    assert.equal(air.floorLive.value,0);
    assert.equal(air.mirrorEnabled.value,mobile?0:1);
  }
});

test('only the indoor mirror limits nearby detail, even if the mirror draw fails',()=>{
  const {cam,renderer,scene,light,air}=setup();
  cam.position.set(-29.73,1.14,43.68);cam.updateMatrixWorld();
  const guest=new T.Group(),far=new T.Group(),hidden=new T.Group(),hotel=new T.Group();
  guest.position.set(-23,0,37);far.position.set(-8,0,-30);
  guest.userData.floorActor=far.userData.floorActor=hidden.userData.floorActor=true;
  hidden.visible=false;hotel.userData.otherVenue=true;
  const chairs=new T.Group(),shell=new T.Group();
  chairs.userData.indoorFitout=true;
  hotel.add(chairs,shell);
  const trees=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),31);
  trees.userData.floorCount=5;
  scene.add(guest,far,hidden,hotel,trees);
  assert(nearRio(-65,40)&&nearRio(-39.5,39.5)&&!nearRio(0,0));
  const draw=renderer.render.bind(renderer);
  renderer.render=(s,c)=>{
    draw(s,c);
    assert.equal(trees.count,5);
    assert(guest.visible&&!far.visible&&!hidden.visible&&!chairs.visible&&shell.visible);
    throw Error('test interruption');
  };
  assert.throws(()=>light.reflect(cam,'ultra',true),/test interruption/);
  assert.equal(air.floorLive.value,0);
  assert.equal(trees.count,31);
  assert(guest.visible&&far.visible&&!hidden.visible&&chairs.visible&&shell.visible);
  renderer.render=draw;light.select('night');light.apply(true);
  light.reflect(cam,'ultra',false);
  assert.equal(trees.count,31);
  assert(far.visible&&chairs.visible&&air.mirrorEnabled.value);
});
