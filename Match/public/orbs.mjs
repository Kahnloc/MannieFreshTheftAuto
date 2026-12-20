import * as T from './lib/three.js';
import {frag} from './frags.mjs';
import {rng} from './city.mjs';

// Port Sol racing livery. One wrap shared by held, carried and airborne props.
function enamel(c,w,h){
  const random=rng(369);
  c.fillStyle='#ffc313';c.fillRect(0,0,w,h);
  for(let i=0;i<2;i++){
    c.save();c.translate(128+512*i,0);
    c.fillStyle='#171d23';
    for(const x of [-117,-102,171,187,210])c.fillRect(x,0,x===187?17:5,h);
    c.fillRect(240,0,85,h);
    c.save();c.transform(1,0,-.28,1,30,0);
    c.font='1000 141px Arial Black,Arial';c.textAlign='center';
    c.lineWidth=5;c.strokeStyle=c.fillStyle;c.strokeText('03',0,173);c.fillText('03',0,173);
    c.fillRect(-80,184,169,27);c.fillStyle='white';c.font='bold 22px Arial';
    c.fillText('P O R T   S O L',4,205);c.restore();
    for(let j=0;j<7;j++)c.fillRect(-85+j*24,42,19,9);
    c.fillStyle='#eff4ec';c.fillRect(244,0,5,h);
    for(let j=0;j<5;j++){
      c.beginPath();c.moveTo(262,25+j*45);c.lineTo(305,10+j*45);c.lineTo(305,32+j*45);c.lineTo(262,47+j*45);c.fill()
    }
    c.restore()
  }
  for(let i=0;i<6700;i++){
    const x=random()*w,y=random()*h;
    c.fillStyle=random()>.51?'#fff8da36':'#27170d36';
    c.fillRect(x,y,random()*3,random()*1.7);
    if(i%43===0)c.fillRect(x,y,4+random()*12,1)
  }
}
const lathe=pts=>new T.LatheGeometry(pts.map(([x,y])=>new T.Vector2(x/1000,y/1000)),48);
const shell=lathe([[56,-51],[61,-47],[66,-37],[68,-25],[69,-12],[69,0],[69,12],[68,25],[66,37],[61,47],[56,51]]);
const cap=lathe([[54,47],[60,47],[61,50],[60,53],[47,64],[39,67],[34,67],[33,66],[0,66]]);
const rim=lathe([[35,65],[36,68],[35,70],[31,70],[30,68],[31,65]]);
const trim=lathe([[61,42],[65,42],[65,45],[61,46]]);
const crest=lathe([[0,64],[28,65],[28,70],[24,74],[0,74]]);
const fins=new T.BoxGeometry(.009,.006,.017);
const graphite=new T.MeshStandardMaterial({color:0x242935,roughness:.43,metalness:.55});
const bright=new T.MeshStandardMaterial({color:0xbbc2c5,roughness:.25,metalness:.83});
const paint=new T.MeshStandardMaterial({roughness:.33,metalness:.18});
const light=new T.MeshBasicMaterial({color:0xb2fcff,toneMapped:false});
export function orb(painted){
  if(!paint.map)paint.map=painted(enamel,1024,256);
  const obj=new T.Group();
  const add=(g,m)=>{const part=new T.Mesh(g,m);obj.add(part);return part};
  add(shell,paint).name='Port Sol enamel';
  for(const sign of [-1,1]){
    for(const [g,m] of [[cap,graphite],[rim,light],[crest,graphite],[trim,bright]]){
      add(g,m).scale.y=sign
    }
  }
  const tabs=new T.InstancedMesh(fins,graphite,18),mat=new T.Matrix4();
  for(let i=0;i<18;i++){
    const a=i*Math.PI/9;
    mat.makeRotationY(a).multiply(new T.Matrix4().makeRotationX(.68));
    mat.setPosition(Math.sin(a)*.051,.060,Math.cos(a)*.051);
    tabs.setMatrixAt(i,mat)
  }
  obj.add(tabs);
  obj.rotation.set(.25,-1.17,-.33,'YXZ');
  return obj
}

// Small paired versions of the Port Sol shell, shared by the browser
// pickup and the offline city bake. The label faces the viewing player.
export function refillPair(){
  const pair=new T.Group(),gold=new T.MeshStandardMaterial({color:0xffba16,roughness:.33,metalness:.25,emissive:0x542200});
  for(const side of [-1,1]){
    const item=new T.Group();item.add(new T.Mesh(shell,gold));
    for(const s of [-1,1]){
      const lid=new T.Mesh(cap,graphite);lid.scale.y=s;item.add(lid)
    }
    item.rotation.z=side*-.17;item.position.x=side*.182;item.scale.setScalar(2.18);
    pair.add(item)
  }
  return pair
}
export function drawRefills(scene,w,painted){
  const tex=painted((ctx,width,height)=>{
    ctx.fillStyle='#10151e';ctx.beginPath();ctx.roundRect(3,3,width-6,height-6,20);ctx.fill();
    ctx.strokeStyle='#ffbe20';ctx.lineWidth=6;ctx.stroke();
    ctx.fillStyle='#ffbe20';ctx.font='900 78px Arial';ctx.fillText('+2',18,92);
    ctx.fillStyle='white';ctx.font='900 48px Arial';ctx.fillText('FRAGS',122,82)
  },320,128);
  const plate=new T.SpriteMaterial({map:tex,depthWrite:false,toneMapped:false});
  const band=new T.RingGeometry(.57,.625,36);
  const accent=new T.MeshBasicMaterial({color:0xffbf26,toneMapped:false,side:T.DoubleSide});
  const sample=refillPair(),pool=[];
  return (camera,time,missing,live)=>{
    let used=0;
    for(let i=0;live&&i<w.refills.length;i++){
      const [x,z,y]=w.refills[i],d=(camera.position.x-x)**2+(camera.position.z-z)**2;
      if(d>75*75||missing['frag'+i])continue;
      if(!pool[used]){
        const root=new T.Group(),pair=sample.clone(),tag=new T.Sprite(plate),ring=new T.Mesh(band,accent);
        ring.rotation.x=-Math.PI/2;
        root.add(pair,tag,ring);scene.add(root);pool.push({root,pair,tag,ring})
      }
      const {root,pair,tag,ring}=pool[used++];
      root.position.set(x,y+.049,z);root.visible=true;
      pair.position.y=.78+.068*Math.sin(time*3.1+i);
      pair.quaternion.copy(camera.quaternion);pair.rotateZ(.08*Math.sin(time*2.7));
      tag.position.y=pair.position.y+.47;
      const size=Math.min(2.65,.86+Math.sqrt(d)*.036);
      tag.scale.set(size,.4*size,1);ring.scale.setScalar(1+.064*Math.sin(time*4))
    }
    for(let i=used;i<pool.length;i++)pool[i].root.visible=false
  }
}

export function worldOrbs(scene,painted){
  const sprites=painted((ctx,w,h)=>{
    const g=ctx.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'#fffdfa');g.addColorStop(.21,'#ffca8eaf');g.addColorStop(1,'#ff481300');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
  },64,64);
  const live=new Map(),target=new T.Vector3();
  const tailMat=new T.LineBasicMaterial({transparent:true,opacity:.64,vertexColors:true,depthWrite:false,
    blending:T.AdditiveBlending,toneMapped:false});
  const colors=new T.Float32BufferAttribute([1,.73,.32,.6,.35,.1,.28,.12,.04,.09,.04,.01,0,0,0],3);
  const sparkMaterial=new T.SpriteMaterial({map:sprites,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending});
  // The first-person pass clones the material and changes its depth shader.
  // Reflections and distant players need the unmodified world program too.
  function preview(){
    const group=orb(painted);
    const geometry=new T.BufferGeometry().setAttribute('color',colors);
    geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(15),3));
    group.add(new T.Sprite(sparkMaterial),new T.Line(geometry,tailMat));
    return group
  }
  function update(frags=[],dt){
    for(const [id,item] of live)if(!frags.some(f=>f.id===id)){
      scene.remove(item.root,item.tail);item.spark.material.dispose();item.tail.geometry.dispose();live.delete(id)
    }
    for(const f of frags){
      let entry=live.get(f.id);
      if(!entry){
        const root=new T.Group(),body=orb(painted);
        body.scale.setScalar(frag.radius/.069);
        const spark=new T.Sprite(sparkMaterial.clone());
        root.add(body,spark);root.position.fromArray(f.o);scene.add(root);
        const points=new T.BufferAttribute(new Float32Array(15),3);
        for(let i=0;i<5;i++)points.setXYZ(i,...f.o);
        const geo=new T.BufferGeometry();geo.setAttribute('position',points);geo.setAttribute('color',colors);
        const tail=new T.Line(geo,tailMat);tail.frustumCulled=false;scene.add(tail);
        live.set(f.id,entry={root,body,spark,points,tail})
      }
      const {root,body,spark,points,tail}=entry;
      root.position.lerp(target.fromArray(f.o),1-Math.exp(-dt*59));
      const speed=Math.hypot(...f.v);
      body.rotation.x+=dt*Math.min(11,speed);
      // Follow the actual path through banks. Limit the trail to a few
      // frames, and drop it immediately at low speed.
      tail.visible=speed>4;
      const a=points.array;
      for(let i=14;i>=3;i--)a[i]+=(a[i-3]-a[i])*Math.min(1,dt*60);
      root.position.toArray(a);points.needsUpdate=true;
      const imminent=f.life<47;
      spark.material.color.set(imminent?0xff4535:0xffd373);
      spark.scale.setScalar((imminent?.78:.49)*(.87+.13*Math.sin(f.life*.42)))
    }
  }
  update.preview=preview;
  return update
}

