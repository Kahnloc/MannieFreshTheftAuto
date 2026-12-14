import * as T from './lib/three.js';
const V=T.Vector3;
function wear(asset,size,at,roll=0){
  const wrapper=new T.Group(),object=asset.clone();
  const box=new T.Box3().setFromObject(object,true),center=box.getCenter(new V()),span=box.getSize(new V());
  object.position.sub(center);wrapper.add(object);
  wrapper.scale.set(...size).divide(span);wrapper.position.set(...at);wrapper.rotation.z=roll;
  object.traverse(o=>{if(!o.isMesh)return;
    o.castShadow=o.receiveShadow=true;
    if(o.material.name.includes('lens')){
      o.material=o.material.clone();o.material.color.set(0x26445a);
      o.material.metalness=.65;o.material.roughness=.18;o.material.transparent=false
    }
  });
  return wrapper
}
export function equipment(body,models,female,highlight,lookId){
  const [torso,head]=body.skeleton.bones;
  if(lookId===undefined){
    const frame=wear(models.visor,[.171,.05,.152],[0,.123,.049]);
    head.add(frame)
  }
  if(lookId!==undefined&&![1,5].includes(lookId))return;
  // Mount the courier bag on a cross-body webbing strap. Both follow the
  // spine during twists, recovery and airtime. No change to the hit volume.
  const back=female?-.114:-.129;
  const loop=[
    [-.114,.607,-.071],[-.132,.594,.059],[-.08,.461,female?.145:.161],
    [.071,.245,.134],[.142,.155,.089],[.163,.15,-.021],[.113,.226,back],
    [-.085,.491,back-.041]
  ].map(p=>new V(...p));
  const curve=new T.CatmullRomCurve3(loop,true),pts=[],idx=[];
  for(let i=0;i<=44;i++){
    const u=i/44,tangent=curve.getTangent(u),pt=curve.getPoint(u);
    const edge=new V(tangent.y,-tangent.x,0);
    if(Math.abs(tangent.z)>.76)edge.set(-1,0,0);
    if(edge.x>0)edge.negate();
    edge.normalize().multiplyScalar(.019);
    for(let side of [-1,1])pts.push(...pt.clone().addScaledVector(edge,side).toArray());
    if(i){const j=2*i;idx.push(j-2,j-1,j,j,j-1,j+1)}
  }
  const belt=new T.BufferGeometry();
  belt.setAttribute('position',new T.Float32BufferAttribute(pts,3));belt.setIndex(idx);belt.computeVertexNormals();
  const webbing=new T.Mesh(belt,new T.MeshStandardMaterial({color:0x1a2127,side:T.DoubleSide,roughness:.79}));
  webbing.receiveShadow=true;torso.add(webbing);
  const pouch=wear(models.sling,[.33,.153,.143],[0,.376,back-.036],-.48);
  torso.add(pouch);
  const trim=new T.Mesh(new T.BoxGeometry(.049,.019,.004),new T.MeshStandardMaterial({color:highlight,roughness:.52}));
  trim.position.set(.054,.377,back-.107);trim.rotation.z=-.48;torso.add(trim)
}
export function springFX(scene){
  const plane=new T.RingGeometry(.78,.825,64),ticks=new T.RingGeometry(.58,.73,8,1,0,.38);
  const pool=Array.from({length:12},()=>{
    const ring=new T.Group(),ink=new T.MeshBasicMaterial({color:0x68f7ff,transparent:true,toneMapped:false,
       depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending});
    ring.add(new T.Mesh(plane,ink));
    for(let i=0;i<8;i++){
      const tick=new T.Mesh(ticks,ink);tick.rotation.z=i*Math.PI/4;ring.add(tick)
    }
    ring.rotation.x=-Math.PI/2;ring.visible=false;scene.add(ring);return {ring,ink,age:1}
  });
  let next=0;
  return {
    launch(e){
      for(let i=0;i<2;i++){
        const fx=pool[next++%pool.length];fx.age=-.058*i;fx.ring.position.set(...e.o);fx.base=e.o[1]+.088;
        fx.ink.color.set(i?0xccff58:0x68f7ff)
      }
    },
    update(dt){
      for(const o of pool){
        o.age+=dt;
        const p=o.age/.54;
        o.ring.visible=p>=0&&p<1;if(!o.ring.visible)continue;
        o.ring.position.y=o.base+p*p*.75;o.ring.scale.setScalar(.66+p*1.3);
        o.ring.rotation.z=p*1.2;o.ink.opacity=(1-p)**1.5
      }
    }
  }
}

