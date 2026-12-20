import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {city,ARENA_HALF} from '../Match/public/city.mjs';
import {tidelineRoof} from '../Match/public/venues.mjs';
import {districtPlans} from '../Match/public/architecture.mjs';
import {watersideTrees} from '../Match/public/keys.mjs';
import {reaches} from '../Match/public/estuary.mjs';
import {harborLot,waterfront,crownAt,crown,links,gallery} from '../Match/public/harbor.mjs';
import {strand} from '../Match/public/strand.mjs';
import {LIGHT,GLAZING,OFFICE,GARDEN} from '../Match/public/facades.mjs';
import {borderPlants} from '../Match/public/border.mjs';
import {deckTrees} from '../Match/public/pool-terrace.mjs';
import {gardenTrees,squareCourt,plazaLot} from '../Match/public/square.mjs';
import {eveningStreet} from '../Match/public/coastal-light.mjs';
import {bank,shoreDistance,strandMeshes,strandTrees,beachStations} from '../Match/public/headland.mjs';
import {spanY,spanZ,spanOffset} from '../Match/public/harbor-light.mjs';
import {crossing,crossingMesh} from '../Match/public/causeway.mjs';
import {course,launchMesh} from '../Match/public/launch.mjs';
import {datePalm} from '../Match/public/grove.mjs';
import {roofClub,rooftopTrees,court} from '../Match/public/roof-club.mjs';
import {GLTFLoader} from '../Match/public/lib/GLTFLoader.js';
import {shadeTree} from '../Match/public/canopy.mjs';
import {Matrix4,Vector3,Quaternion,Color} from '../Match/public/lib/three.js';
const file=name=>readFileSync(new URL('../Content/City/'+name+'.bin',import.meta.url));

test('four hotel faces have recessed offices up to the new roof and no tall second tower',()=>{
  const world=city(true);
  const roof=city().solids.find(s=>s.l< -39.5&&s.r> -39.5&&s.t< -39.5&&s.f> -39.5&&s.b===4.4);
  assert(Math.abs(roof.h-47.52)<1e-6);
  assert.equal(roof.h,tidelineRoof);
  const native=JSON.parse(readFileSync('Content/City/PortSol.json'));
  assert(native.solids.some(s=>s.l< -39.5&&s.r> -39.5&&s.t< -39.5&&s.f> -39.5&&s.b===4.4&&s.h===47.52));
  const panels=[];
  for(const [tier,group] of districtPlans(world)){
    const boxes=group[0];
    if(tier!==0||!boxes)continue;
    const {matrix,surface}=boxes;
    for(let i=0;i<surface.length/4;i++){
      const j=i*16,x=matrix[j+12],y=matrix[j+13],z=matrix[j+14];
      if(Math.abs(x+39.5)>20||Math.abs(z+39.5)>20)continue;
      assert(y+matrix[j+5]*.5<=roof.h+3.8,'extra floors over the Tideline roof');
      // Exclude the narrow stepped returns on either side of the suites.
      if(Math.hypot(matrix[j],matrix[j+2])<20)continue;
      if(Math.abs(y-(roof.h+24.9)/2)>.001||Math.abs(matrix[j+5]-(roof.h-24.9))>.001)continue;
      panels.push([x,z,surface[i*4+3]]);
    }
  }
  assert.equal(panels.length,4);
  assert(panels.every(([, ,style])=>style===OFFICE));
  assert(panels.some(([x,z])=>Math.abs(x+21.38837)<.001&&z===-39.5));
});

test('glazed crossings meet both real podiums without obstructing the road at either detail level',()=>{
  const {boxes}=city(true),lots=[];
  for(const [i,[x,,z,w,,d,,type]] of boxes.entries()){
    if(type!==5)continue;
    const upper=boxes[i+1];
    if(upper?.[0]===x&&upper[2]===z&&[4,6].includes(upper[7]))
      lots.push({x,z,w,d,h:upper[1]+upper[4]*.5});
  }
  const plan=links(lots);
  assert.equal(plan.length,2);
  for(const lot of plan){
    assert(Math.abs(lot.z)-lot.d*.5>ARENA_HALF);
    const support=lot.link[0];
    assert(!links(lots.filter(b=>b!==support)).some(b=>b.z===lot.z));
    for(const far of [false,true]){
      const attached=new Set();
      let spans=0;
      gallery(lot,(x,y,z,w,h,d)=>{
        const low=y-.5*h;
        assert(low>=10&&Math.abs(z)+d*.5<=lot.d*.5);
        if(w*.5-Math.abs(x)>22)spans++;
        for(const b of lot.link)if(Math.abs(b.x-x)<(b.w+w)*.5&&low<=b.h)attached.add(b);
      },far);
      assert.equal(attached.size,2);
      assert(spans>=3);
    }
  }
});

test('the north hotel outlook keeps the street grid and the stepped tower clear of the arena',()=>{
  const world=city(true);
  for(const [x,z,height] of [[-85.5,-164.5,22],[-39.5,-164.5,25.4],[-164.5,-210.5,39]]){
    const index=world.boxes.findIndex(b=>b[0]===x&&b[2]===z&&b[7]===5);
    assert(index>=0);
    const [,y,,,h,d]=world.boxes[index+1];
    assert(z+d/2 < -ARENA_HALF && Math.abs(y+h/2-height)<.001);
    const wall=world.solids.find(s=>s.l<x&&x<s.r&&s.t<z&&z<s.f&&s.b===4.6);
    assert(wall && Math.abs(wall.h-height)<.001);
  }
  assert(!crownAt(-85.5,-164.5));
  const [,,profile,levels]=crownAt(-164.5,-210.5);
  assert.equal(profile,'steps');
  assert.equal(390+34*levels,492+34*14); // Compare in decimetres.
});

test('shore and central towers retain illuminated rooflines and profiles from a distance',()=>{
  const world=city(true),districts=[new Set(),new Set()];
  let count=0;
  for(const [i,[x,,z,w,,d,,type]] of world.boxes.entries()){
    const site=crownAt(x,z);
    if(type!==5||!site)continue;
    const main=world.boxes[i+1],h=main[1]+main[4]*.5;
    const lot={x,z,w,d,h,crown:site};
    const detail=far=>{
      let height=h,lights=0,size=0;
      const roofs=[];
      crown(lot,(dx,y,dz,a,rise,c,tint,finish)=>{
        assert(Math.abs(dx)+.5*a<w*.52&&Math.abs(dz)+.5*c<d*.52);
        assert(Math.min(a,rise,c)>0&&y-rise*.5>=h-.26);
        if(finish===LIGHT)lights++;
        if(Math.min(a,c)>7)roofs.push({dx,dz,a,c,finish,top:y+rise/2,bottom:y-rise/2});
        size++;
        height=Math.max(height,y+.5*rise);
      },far);
      // The neon is a perimeter trim, including in the distant LOD. An
      // exposed horizontal cap can turn a whole rooftop into a light.
      for(const strip of roofs.filter(r=>r.finish===LIGHT)){
        assert(roofs.some(r=>r.finish!==LIGHT&&r.dx===strip.dx&&r.dz===strip.dz&&
          r.a>=strip.a&&r.c>=strip.c&&r.bottom<=strip.top&&r.top>strip.top));
      }
      return {height,lights,size};
    };
    const near=detail(false),far=detail(true);
    assert(near.size>far.size&&far.lights>=2);
    assert(near.height-h>36&&Math.abs(near.height-far.height)<3);
    districts[+(z>0)].add(site[2]);
    count++;
  }
  assert.equal(count,16);
  for(const group of districts)assert.equal(group.size,4);
});

test('shore preview can prepare the instanced shader without creating scenery or the sign atlas',()=>{
  const maps={seconds:{value:0},weave:[{}],air:{phase:{value:1}}};
  const beach=strand({add(){assert.fail('unexpected scenery during preview')}},{boxes:[]},maps);
  const sample=beach.preview();
  assert(sample.isInstancedMesh&&sample.count===1);
  const attrs=sample.geometry.attributes;
  assert.equal(attrs.pigment.count,attrs.position.count);
  assert(attrs.beachColor.isInstancedBufferAttribute&&attrs.beachColor.count===1);
  const shader={vertexShader:'',fragmentShader:'',uniforms:{}};
  sample.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.enamel.value,null);
  assert.equal(shader.uniforms.breeze,maps.seconds);
  beach({x:0,z:0},'high');
});

test('quays, bridge and plantings share an offshore layout without changing the playable arena',()=>{
  const world=city(true),lot=harborLot(),plain=city();
  assert.deepEqual(plain.solids,world.solids);
  assert.deepEqual(plain.spawns,world.spawns);
  assert.deepEqual(plain.cars,world.cars);
  const native=JSON.parse(readFileSync(new URL('../Content/City/PortSol.json',import.meta.url)));
  assert.deepEqual(native.palms,world.palms.map(row=>row.map(n=>Math.round(n*10000)/10000)));
  const offshore=world.palms.filter(([,z])=>z>1000);
  assert(offshore.length>100);
  let spans=0;
  waterfront(lot,(x,y,z,w,h,d,color,style,yaw=0,pitch=0,round=false,roll=0)=>{
    assert([x,y,z,w,h,d].every(Number.isFinite));
    assert(Math.min(w,h,d)>0&&Math.max(w,h,d)<=500);
    assert(z+lot.z>1000&&Math.abs(z)<=lot.d/2&&Math.abs(x)<=lot.w/2);
    if(d===18.6){
      const a=spans*24-240,b=a+24,dz=spanZ(b)-spanZ(a),dy=spanY(b)-spanY(a);
      assert.equal(x,a+12);
      assert(Math.abs(z+lot.z-(spanZ(a)+spanZ(b))*.5)<1e-6);
      assert(Math.abs(y+.83-(spanY(a)+spanY(b))*.5)<1e-6);
      assert(Math.abs(24*Math.tan(yaw)+dz)<1e-6);
      assert(Math.abs(Math.hypot(24,dz)*Math.tan(roll)-dy)<1e-6);
      assert(w>Math.hypot(24,dz,dy)+.45);
      spans++;
    }
  });
  assert.equal(spans,20);
});

test('native decorative instance batches preserve the world layout, orientation and tint of every facade',()=>{
  const b=file('District'),world=city(true);
  assert.equal(b.toString('ascii',0,4),'PSD1');
  assert.equal(b.readUInt32LE(4),world.boxes.length);
  assert.equal(12+44*b.readUInt32LE(8),b.length);
  const m=new Matrix4(),p=new Vector3(),q=new Quaternion(),s=new Vector3(),c=new Color();
  const transform=new Matrix4().set(0,0,-1,0,1,0,0,0,0,1,0,0,0,0,0,1);
  const expected=new Matrix4(),inverse=transform.clone().invert();
  let index=12;
  for(const [tier,parts] of districtPlans(world)){
    for(const part of parts){
      if(!part)continue;
      for(let i=0;i<part.surface.length/4;i++,index+=44){
        const f=j=>b.readFloatLE(index+j*4);
        p.set(f(0),f(1),f(2)).multiplyScalar(.01);
        q.set(f(3),f(4),f(5),f(6));s.set(f(7),f(8),f(9));
        m.compose(p,q,s);
        expected.fromArray(part.matrix,i*16).premultiply(transform).multiply(inverse);
        for(let j=0;j<16;j++)assert(Math.abs(m.elements[j]-expected.elements[j])<.00015);
        const bits=b.readUInt32LE(index+40),flag=bits>>>24,style=part.surface[i*4+3];
        assert.equal(bits&0xffffff,c.fromArray(part.surface,i*4).getHex());
        assert.equal((flag&15)|((flag&128)>>>3),style%100);assert.equal((flag>>>4)&3,tier);assert.equal((flag>>>6)&1,+!!(style>=100))
      }
    }
  }
  assert.equal(index,b.length);
});

test('planted banks match both clients, hold the pavilion above the tide and clear the relocated boat',()=>{
  const rows=strandTrees();
  const native=JSON.parse(readFileSync(new URL('../Content/City/PortSol.json',import.meta.url)));
  assert.deepEqual(native.coast,[...rows,...rooftopTrees(),...gardenTrees(),...deckTrees(),...watersideTrees()].map(([tag,...v])=>[tag,...v.map(n=>Math.round(n*10000)/10000)]));
  assert(rows.filter(r=>r[3]>1200).length>150);
  for(const [tag,x,y,z,,s] of rows){
    assert(['palm','oak'].includes(tag)&&s>.5&&s<2);
    if(z>1200){
      assert(shoreDistance(x,z)<-4);
      assert(y>0&&Math.abs(y+.14-bank(x,z))<1e-5)
    }else assert(z>1000&&z<1020)
  }
  for(let x=-156;x<=-128;x+=2)for(let z=1302;z<=1318;z+=2)assert(bank(x,z)>1&&bank(x,z)<1.75);
  for(let x=-60;x<=-46;x++)for(let z=1286;z<=1302;z++)assert(bank(x,z)<-.32);
  const [[,sand],[,club]]=strandMeshes();
  assert((sand.index.count+club.index.count)/3<36000);
  for(const g of [sand,club]){
    for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite));
    g.computeBoundingBox();assert(g.boundingBox.min.z>1100);
    assert(g.boundingBox.max.z<1400)
  }
  for(const i of sand.index.array)assert(sand.attributes.normal.getY(i)>.65);
});

test('the roof club and its palms sit within the existing west podium with clear setbacks',async()=>{
  const lot=city(true).boxes.find(b=>b[0]===court.x&&b[2]===court.z&&b[7]===5);
  const guests=readFileSync(new URL('../Match/public/art/terrace-guests.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(guests).buffer,'');
  const g=roofClub(scene);
  assert(g.index.count/3<46000);
  for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite));
  g.computeBoundingBox();
  for(const p of [g.boundingBox.min,g.boundingBox.max]){
    assert(Math.abs(p.x-court.x)<lot[3]*.45);
    assert(Math.abs(p.z-court.z)<lot[5]*.45);
    assert(p.y>court.y-.08&&p.y<court.y+6)
  }
  const all=rooftopTrees();
  const palms=all.filter(([,x])=>x<-130);
  assert.equal(all.length-palms.length,14);
  for(const [,x,y,z] of all.filter(([,x])=>x>=-130)){
    const base=city(true).boxes.find(b=>b[0]===-85.5&&b[7]===5&&Math.abs(z-b[2])<18);
    assert(base&&Math.abs(x-base[0])+.94<base[3]*.45&&Math.abs(z-base[2])+.94<base[5]*.457);
    assert(Math.abs(y-18.96)<.001)
  }
  assert.equal(palms.length,9);
  for(const [tag,x,y,z] of palms){
    assert.equal(tag,'palm');
    assert(Math.abs(x-court.x)<lot[3]*.45&&Math.abs(z-court.z)<lot[5]*.45);
    assert(Math.abs(z-court.z+2.5)>9.9&&Math.abs(y-court.y-.44)<.001)
  }
});
test('sunbeds leave the path clear and the exposed beach has a gradual grade',()=>{
  const seats=beachStations();
  assert.deepEqual(seats,beachStations());
  const canopies=seats.filter(s=>s.cabana);
  assert(canopies.length>=4&&canopies.every(s=>s.open&&s.z<1326));
  const grove=strandTrees().filter(t=>t[3]>1200);
  for(const [,x,,z] of grove){
    // A 31 m span plus half a metre for the trunks on each side.
    assert(Math.abs(x+142)>=16||Math.abs(z-1310)>=9.5);
    assert(x>=-121||Math.abs(z-1296)>=2.3);
    assert(seats.every(s=>Math.hypot(x-s.x,z-s.z)>3.3))
  }
  assert(seats.filter(r=>r.open).length>20&&seats.some(r=>!r.open));
  for(const [i,{x,z}] of seats.entries()){
    assert(Math.abs(x+142)>5.4&&bank(x,z)>.45);
    assert(!seats.slice(0,i).some(s=>Math.hypot(x-s.x,z-s.z)<5));
  }
  for(let x=-193;x<=-112;x+=3)for(let z=1320;z<1355;z+=.5){
    if(Math.abs(bank(x,z)+.32)<.36)assert(Math.abs(bank(x,z+.5)-bank(x,z))<.105)
  }
});
test('the moving launch clears the shore, buoys and bridge for a full circuit',()=>{
  for(let i=0;i<480;i++){
    const {x,y,z,heading}=course(i*Math.PI*2/(480*.115));
    assert(Math.abs(Math.hypot(x-12,z-1371)-67)<.00001);
    assert(Math.abs(y+.32)<.072&&z>1294+8);
    for(const end of [6.67,-7])assert(shoreDistance(x+end*Math.sin(heading),z+end*Math.cos(heading))>6)
  }
  const launch=launchMesh();
  launch.computeBoundingBox();
  assert(launch.boundingBox.max.z>6&&launch.boundingBox.min.z< -6);
  for(const attr of Object.values(launch.attributes))assert(attr.array.every(Number.isFinite));
});
test('Sol Plaza terraces follow the stone beds, with a clear opening at the gateway',()=>{
  const lot=plazaLot(),rows=gardenTrees(),world=city(true),sim=city();
  assert.deepEqual(world.solids,sim.solids);
  assert.deepEqual(world.spawns,sim.spawns);
  const parts=[];
  squareCourt(lot,(x,y,z,w,h,d)=>parts.push({x,y,z,w,h,d}));
  assert(parts.length>90&&parts.length<=140);
  assert.equal(rows.length,8);
  for(const [key,x,y,z] of rows){
    assert.equal(key,'oak');
    const bed=world.boxes.find(([a,,b,w,h,d])=>w===11&&h===1.03&&d===3.6&&Math.abs(a-x)<w*.5-.5&&Math.abs(b-z)<d*.5-.5);
    assert(bed&&y>=bed[1]+bed[4]*.5&&y<1.14,'tree must be rooted in its bed');
  }
  for(const {x,y,z,w,h,d} of parts){
    assert([x,y,z,w,h,d].every(Number.isFinite));
    assert(Math.min(w,h,d)>0);
    if(y+h*.5>.57&&y-h*.5<11.49)assert(Math.abs(x)-w*.5>5||Math.abs(z)-d*.5>9);
  }
  assert(eveningStreet.includes('normalize(towardHead+streetEye)')&&eveningStreet.includes('archFall'));
});
test('dusk lamp highlights stay close to lit pavement from any angle',()=>{
  assert.doesNotMatch(eveningStreet,/lensPoint|whiteCore/);
  assert.match(eveningStreet,/towardHead\+streetEye/);
  assert.match(eveningStreet,/gloss\*reach\*fleck/);
  const width=eveningStreet.match(/veil=1.-smoothstep\(([\d.]+),([\d.]+),abs\(verge.x\)\)/);
  const [,inner,outer]=width.map(Number);
  assert(inner>=8&&outer>inner&&outer<62.5-plazaLot().w*.5);
  assert.match(eveningStreet,/reach=veil\*\(eastBeam\+westBeam\)/);
});
test('dusk light pools meet both rows of city lamp fixtures on the two street axes',()=>{
  const lamps=city(true).props.filter(([key])=>key==='light');
  const cell=q=>q-125*Math.floor(q/125+.5);
  assert.equal(lamps.length,768);
  // Unreal's float3 constructor needs all three scalar components.
  assert.doesNotMatch(eveningStreet,/vec3\(\s*[\d.]+\s*\)/);
  const constants=eveningStreet.match(/fixture=vec2\(([\d.]+),avenue\?([\d.]+):(-[\d.]+)\)/);
  const [offset,along,across]=constants.slice(1).map(Number);
  for(const [,x,,z] of lamps){
    const u=cell(x),v=cell(z),north=Math.abs(u)<Math.abs(v);
    const side=north?u:v,run=north?v:u;
    assert(Math.abs(Math.abs(side)-offset)<.0001);
    const landing=reaches.some(b=>Math.abs(x-b.x)<44&&Math.abs(z-b.z)<44);
    const offsetRun=landing?(north?22.5:-22.5):(north?along:across);
    assert(Math.abs(run-Math.sign(side)*offsetRun)<.0001);
    if(landing)assert(eveningStreet.includes(north?'fixture.y=22.5':'fixture.y=-22.5'));
  }
});
test('ferry concourses leave an open boarding arcade and the two hotel returns expose rooms',()=>{
  for(const inland of [false,true]){
    const lot=harborLot(),units=[];
    waterfront(lot,(x,y,z,...rest)=>units.push([x,y,z+lot.z,...rest]),inland);
    const bays=units.filter(([x,y,z,w,h,d,t,finish])=>z===1284&&y===7.72&&finish===OFFICE);
    assert.equal(bays.length,2);
    assert(bays.every(([x,,,w])=>Math.abs(x-74)-w/2>=6));
    assert(!units.some(([,y,z,w,,,t,style])=>z===1284&&y<14&&style===GLAZING&&w>30));
    const cores=units.filter(([x,y,z,w,h,d])=>x>140&&z>1054&&z<1101&&w===4.15&&h>80);
    assert.equal(cores.length,2);assert(cores.every(p=>p[5]<11));
    assert(!units.some(([,y,z,w,,,t,style])=>z===1144&&w>100&&style===GARDEN));
  }
});
test('the quay, ferry shed, bridge and navigation lights clear boat traffic',()=>{
  const lot=harborLot(),a=[];
  waterfront(lot,(x,y,z,...rest)=>a.push([x,y,z+lot.z,...rest]));
  const decks=a.filter(p=>p[5]===18.6);
  assert.equal(decks.length,20);
  const roofs=a.filter(([x,y,z])=>x>140&&z>1056&&z<1110&&y>90);
  assert(roofs.some(([x])=>x<184)&&roofs.some(([x])=>x>184));
  const buoys=a.filter(p=>p[3]===1.51&&p[4]===1.41);
  assert(buoys.length>=3);
  for(const [x,,z] of buoys)assert(z-spanZ(x)>=15);
  for(const [x,,z,w,,d] of a.filter(p=>p[2]>=1266)){
    const dx=Math.max(0,Math.abs(x-12)-w*.5),dz=Math.max(0,Math.abs(z-1371)-d*.5);
    assert(Math.hypot(dx,dz)>67+3);
  }
  for(const [x,,z,w,,d] of a.filter(p=>p[10]&&Math.abs(p[3]/p[5]-11.72/3.59)<1e-6)){
    assert(spanZ(x)-z>10+w*.5,'hull overlaps bridge');
    assert(z-d*.5>1119||x<130||x>232,'hull overlaps hotel');
  }
  assert(spanOffset.includes('along+dx-P.x'));
  assert(Math.abs(spanZ(120)-spanZ(-120))===24);
});
test('traffic follows four lanes with headway across the wrap, and lamps travel with their own car',()=>{
  const rows=crossing(),g=crossingMesh();
  assert.equal(rows.length,54);
  const lanes=new Set(rows.map(r=>r.z));
  assert.equal(lanes.size,4);
  for(const z of lanes){
    const lane=rows.filter(c=>c.z===z).sort((a,b)=>a.x-b.x);
    assert.equal(new Set(lane.map(c=>c.speed)).size,1);
    assert(Math.abs(z-1233)<7);
    for(let i=0;i<lane.length;i++)assert((lane[(i+1)%lane.length].x-lane[i].x+472)%472>10)
  }
  const {position,uv}=g.attributes;
  // Seven fitted car bodies replace the two block silhouettes. Each copy
  // uses at most 650 triangles and five 12-triangle lamp/contact boxes.
  assert.equal(new Set(rows.map(r=>r.model)).size,7);
  assert(g.index.count/3<=rows.length*(650+5*12));
  assert(g.index.count/3>=rows.length*600);
  assert(g.attributes.position.count<65536);
  for(let i=0;i<position.count;i++){
    const owner=rows.find(c=>Math.round(c.x*4)*.25===uv.getX(i)&&Math.abs(c.z-position.getZ(i))<1.2);
    assert(owner);
    assert.equal(uv.getY(i)%32,owner.speed)
  }
});

test('both native trees preserve detailed meshes, UVs, normals and indices for masked foliage',()=>{
  const b=file('Grove');
  assert.equal(b.toString('ascii',0,4),'PSG3');
  let at=4;
  for(const o of [...datePalm(null),...shadeTree(null,null,null),...borderPlants(null,null),...borderPlants(null,null,true),
    ...borderPlants(null,null,false,true),...borderPlants(null,null,true,true)]){
    const g=o.geometry,p=g.attributes.position,uv=g.attributes.uv;
    const count=b.readUInt32LE(at),indices=b.readUInt32LE(at+4);
    assert.equal(p.count,count);assert.equal(indices,g.index?.count??count);
    at+=8;
    for(let i=0;i<count;i++,at+=36){
      const f=j=>b.readFloatLE(at+j*4);
      assert(Math.abs(f(0)+100*p.getZ(i))<.0001&&Math.abs(f(1)-100*p.getX(i))<.0001&&Math.abs(f(2)-100*p.getY(i))<.0001);
      assert(Math.abs(Math.hypot(f(3),f(4),f(5))-1)<.001);
      if(uv)assert(Math.abs(f(6)-uv.getX(i))<.0001&&Math.abs(f(7)+uv.getY(i)-1)<.0001)
    }
    for(let j=0;j<indices;j++,at+=4)assert.equal(b.readUInt32LE(at),g.index?.getX(j)??j);
  }
  assert.equal(at,b.length)
});
