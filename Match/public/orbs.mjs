import * as T from './lib/three.js';
import {frag} from './frags.mjs';

const metal=new T.MeshStandardMaterial({color:0x25313b,metalness:.69,roughness:.37});
const shell=new T.MeshStandardMaterial({color:0xe1902c,metalness:.47,roughness:.32});
const strip=new T.MeshStandardMaterial({color:0xffd560,emissive:0xff9e26,emissiveIntensity:1.44});
const core=new T.SphereGeometry(.063,18,12),band=new T.TorusGeometry(.065,.004,6,32);
const petals=new T.SphereGeometry(.068,16,8,0,Math.PI*.47,.23,Math.PI-.46);
const node=new T.CylinderGeometry(.022,.027,.025,16);
export function orb(){
  const obj=new T.Group();
  const add=(g,m)=>{const part=new T.Mesh(g,m);obj.add(part);return part};
  add(core,metal);
  for(let i=0;i<4;i++)add(petals,i%2?metal:shell).rotation.y=i*Math.PI/2;
  add(node,metal).position.y=.064;
  add(band,strip).rotation.x=Math.PI*.5;
  const rim=add(band,strip);rim.scale.setScalar(.32);rim.rotation.x=Math.PI*.5;rim.position.y=.075;
  obj.rotation.set(.31,-.43,-.44);
  return obj
}

export function worldOrbs(scene,painted){
  const sprites=painted((ctx,w,h)=>{
    const g=ctx.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'#fffdfa');g.addColorStop(.21,'#ffca8eaf');g.addColorStop(1,'#ff481300');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
  },64,64);
  const live=new Map(),target=new T.Vector3();
  return (frags=[],dt)=>{
    for(const [id,item] of live)if(!frags.some(f=>f.id===id)){
      scene.remove(item.root);item.spark.material.dispose();live.delete(id)
    }
    for(const f of frags){
      let entry=live.get(f.id);
      if(!entry){
        const root=new T.Group(),body=orb();
        body.scale.setScalar(frag.radius/.068);
        const spark=new T.Sprite(new T.SpriteMaterial({map:sprites,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending}));
        root.add(body,spark);root.position.fromArray(f.o);scene.add(root);
        live.set(f.id,entry={root,body,spark})
      }
      const {root,body,spark}=entry;
      root.position.lerp(target.fromArray(f.o),1-Math.exp(-dt*59));
      body.rotation.x+=dt*Math.min(11,Math.hypot(...f.v));
      const imminent=f.life<47;
      spark.material.color.set(imminent?0xff4535:0xffd373);
      spark.scale.setScalar((imminent?.78:.49)*(.87+.13*Math.sin(f.life*.42)))
    }
  }
}

