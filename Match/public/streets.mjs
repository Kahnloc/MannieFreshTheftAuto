import * as T from './lib/three.js';
// Independent local businesses, wayfinding and signal timings in Port Sol.
const brands={
  HELIOS:['#151b25','#f9a533','SUN CLUB','DAY PASS'],
  TIDELINE:['#072c48','#8dd8e3','OCEAN AIR','SURF SUPPLY'],
  'RÍO CLUB':['#41192d','#fe9272','BAHÍA','LIVE MUSIC'],
  FIERO:['#26222b','#ff5938','FIERO','MOTORSPORT'],
  CINEMA:['#302234','#f6bf57','MATINÉE','CINEMA'],
  LOOP:['#132d39','#ed6141','LOOP','RECORDS'],
  MIRAGE:['#463643','#ecb68b','MIRAGE','HOTEL & SPA'],
  OASIS:['#174137','#fedbad','OASIS','GARDEN CAFÉ'],
  'SOL  /  24':['#9d2822','#fff7d3','SOL 24','MARKET'],
  'MAR AZUL':['#102337','#6fcdd6','MAR AZUL','RESTAURANTE']
};
function board(c,w,h,name){
  const [bg,fg,title,sub]=brands[name];
  c.fillStyle=bg;c.fillRect(0,0,w,h);
  c.save();c.beginPath();c.arc(w*.765,h*.47,h*.381,0,Math.PI*2);c.clip();
  const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#fff8d7');g.addColorStop(.52,fg);g.addColorStop(1,bg);
  c.fillStyle=g;c.fillRect(0,0,w,h);
  for(let i=0;i<12;i++){
    c.beginPath();c.moveTo(w*.5,h*.5+i*19);
    c.bezierCurveTo(w*.58,h*.28+i*21,w*.73,h*.64+i*16,w,h*.37+i*19);
    c.strokeStyle=bg;c.lineWidth=5+i*.74;c.stroke()
  }
  c.restore();c.fillStyle=fg;c.font='bold 22px Arial';c.fillText('P O R T   /   S O L',45,74);
  c.font='italic 136px Anton, Impact, sans-serif';c.fillStyle='#fff5df';
  c.fillText(title,35,302,565);
  c.font='bold 34px Arial';c.fillStyle=fg;c.fillText(sub,45,410);
  c.fillRect(45,443,465,4);
}
export function signs(scene,world,groups,painted){
  const materials=new Map(),ads=new Map(),geometry=new T.PlaneGeometry();
  const names=['Fairway','Cobalt','Del Rio','Marina','Marlin','Pearl','Sol','Mira','Palm','Crown','Laguna','Flor','King'];
  const cross=['North Park','Summit','Oak','Vista','Church','Grove','Union','Market','Ocean','Bay','Vine','Mesa','Amber','Alba','Sunset','Dunes','Pier'];
  const plaques=new Map();
  for(const [key,x,,z,a] of world.props){
    if(key!=='signal')continue;
    const east=Math.abs(Math.sin(a))>.5;
    const text=east?cross[Math.round(z/125)+8]+' St':names[Math.round(x/125)+6]+' Ave';
    if(!plaques.has(text)){
      const map=painted((c,w,h)=>{
        c.fillStyle='#124843';c.fillRect(0,0,w,h);c.strokeStyle='#d9f8eb';c.lineWidth=3;c.strokeRect(5,5,w-10,h-10);
        c.textAlign='center';c.fillStyle='#ecfff2';c.font='bold 72px Arial';c.fillText(text,w/2,91,422);
        c.fillStyle='#c7ccc8';for(let x of [19,493])for(let y of [20,108]){c.beginPath();c.arc(x,y,4,0,7);c.fill()}
      },512,128);
      plaques.set(text,new T.MeshStandardMaterial({map,metalness:.15,roughness:.46,emissiveMap:map,emissive:0x404040}))
    }
    for(let side of [-1,1]){
      const obj=new T.Mesh(geometry,plaques.get(text));
      obj.rotation.y=a+(side<0?Math.PI:0);obj.scale.set(2.08,.5,1);
      obj.position.set(x+Math.sin(a)*(side*.025-.108),east?3.73:3.196,z+Math.cos(a)*(side*.025-.108));
      obj.receiveShadow=true;scene.add(obj);groups.push([obj,76,obj.position])
    }
  }
  for(const [x,y,z,w,h,a,name] of world.signs){
    const [bg,fg]=brands[name];
    if(!materials.has(name)){
      const map=painted((c,u,v)=>{
        c.fillStyle=bg;c.fillRect(0,0,u,v);c.fillStyle=fg;c.fillRect(0,0,u,5);c.fillRect(0,v-5,u,5);
        c.textAlign='center';c.font='bold 79px Arial';c.fillStyle='#fff5dd';
        c.fillText(name.split('').join(' '),u*.5,v*.724);
        c.fillStyle=fg;for(let s of [96,928]){c.beginPath();c.arc(s,64,22,0,Math.PI*2);c.fill()}
      },1024,128);
      materials.set(name,new T.MeshBasicMaterial({map,toneMapped:false}));
      ads.set(name,new T.MeshBasicMaterial({map:painted((c,w,h)=>board(c,w,h,name),1024,512),toneMapped:false}))
    }
    const add=(material,across,up,out,width,height,range)=>{
      const o=new T.Mesh(geometry,material);
      o.position.set(x+Math.sin(a)*out+Math.cos(a)*across,up,z+Math.cos(a)*out-Math.sin(a)*across);
      o.scale.set(width,height,1);o.rotation.y=a;groups.push([o,range,o.position]);scene.add(o)
    };
    add(materials.get(name),0,y,0,w,h,136);
    // Shop window posters and occasional two-storey commercial panels.
    if(Math.round(Math.abs(x-z))%4===0)add(ads.get(name),-6.3,1.69,.06,2.36,1.18,77);
    if(w>11&&(Math.abs(x)<48&&Math.abs(z)<48||Math.round(Math.abs(x+z))%7===2)){
      add(ads.get(name),0,7.71,1.106,10.36,5.18,245)
    }
  }
}
export function trafficLights(scene,props){
  const faces=props.filter(p=>p[0]==='signal');
  const bulb=new T.CircleGeometry(.102,12),on=new T.MeshBasicMaterial({toneMapped:false});
  const lamps=new T.InstancedMesh(bulb,on,faces.length);
  const scratch=new T.Object3D(),red=new T.Color(0xff3121),green=new T.Color(0x62ffae),yellow=new T.Color(0xffbd3e);
  let previousTime=-1,oldX=-Infinity,oldZ=Infinity;
  lamps.frustumCulled=false;scene.add(lamps);
  return (camera,tick=0)=>{
    const phase=Math.floor((tick%1080)/60);
    if(phase===previousTime&&Math.hypot(oldX-camera.x,oldZ-camera.z)<5)return;
    previousTime=phase;oldX=camera.x;oldZ=camera.z;
    let index=0;
    for(const [,x,y,z,a] of faces){
      if((x-oldX)**2+(z-oldZ)**2>102**2)continue;
      const cross=Math.abs(Math.sin(a))>.5;
      const color=cross?(phase<8?green:phase===8?yellow:red):(phase===17?yellow:phase>=9?green:red);
      scratch.position.set(x+Math.sin(a)*.169,y+(color===green?.255:color===red?.884:.576),z+Math.cos(a)*.169);
      scratch.rotation.y=a;scratch.updateMatrix();
      lamps.setMatrixAt(index,scratch.matrix);lamps.setColorAt(index++,color)
    }
    lamps.count=index;lamps.instanceMatrix.needsUpdate=true;
    if(index)lamps.instanceColor.needsUpdate=true
  }
}
