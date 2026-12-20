import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {guests,promenadeAt,routes,circumference,routePoint,footfall,pedestrianPose} from '../Match/public/promenade.mjs';
import {athletes,ballPosition,practicePose} from '../Match/public/court-game.mjs';
import {patrons,seatedPose} from '../Match/public/patrons.mjs';
import {court} from '../Match/public/roof-club.mjs';
import {Bone} from '../Match/public/lib/three.js';
import {city} from '../Match/public/city.mjs';
import {lobbyWindows} from '../Match/public/tideline.mjs';
import {Vector3,Euler} from '../Match/public/lib/three.js';

test('Lobby display props stay on the stone returns and clear walk-through doors and windows',()=>{
  const hotel=city(true).venues.find(v=>v.id==='hotel');
  for(const mobile of [true,false]){
    let panes=0,lamps=0;
    lobbyWindows(hotel,{add(g,kind,color,x,y,z,w,h,d,ry,rx,rz){
      if(kind==='officeGlass')panes++;
      if(kind==='lamp')lamps++;
      const spin=new Euler(rx,ry,rz,'YXZ'),a=g.attributes.position;
      for(let i=0;i<a.count;i++){
        const pt=new Vector3(a.getX(i)*w,a.getY(i)*h,a.getZ(i)*d).applyEuler(spin);
        const offsetX=pt.x+x-hotel.x-hotel.w/2,offsetZ=pt.z+z-hotel.z-hotel.d/2;
        assert(y+pt.y>=.055&&y+pt.y<4);
        const edge=ry?offsetX:offsetZ,along=ry?z+pt.z-hotel.z:x+pt.x-hotel.x;
        assert(edge>0&&edge<.42);
        assert(along>10.04,'Window bay obstructed')
      }
    }},mobile);
    assert.equal(panes,8);assert(lamps>=8)
  }
});

test('Walking loops have continuous heading, constant speed and clean heel contact',()=>{
  for(const r of routes){
    const length=circumference(r);
    for(let i=0;i<1000;i++){
      const a=length*i/1000;
      const [x,z,yaw]=routePoint(r,a);
      const [X,Z]=routePoint(r,a+.001);
      assert(Math.abs((X-x)*1000-Math.sin(yaw))<.001);
      assert(Math.abs((Z-z)*1000-Math.cos(yaw))<.001)
    }
    const [x,z,yaw]=routePoint(r,length-.00001),[X,Z,A]=routePoint(r,0);
    assert(Math.hypot(X-x,Z-z)<.00002&&Math.cos(yaw-A)>.99999)
  }
  for(let i=0;i<=53;i++){
    const [x,y]=footfall(i/100),[z,w]=footfall((i+1)/100);
    assert(Math.abs(x-z-.0125)<1e-6&&y===0&&w===0)
  }
  assert(footfall(.77)[1]>.11);
  assert.deepEqual(footfall(0),footfall(1))
});

test('Guest routes clear scenery and companions through all nine full circuits',()=>{
  const {solids,spawns}=city(true);
  const nearby=solids.filter(a=>((a.l<=21&&a.r>=-65&&a.t<=58&&a.f>=-64)||
    (a.l<=143&&a.r>=95&&a.t<=-21&&a.f>=-100))&&a.b<2&&a.h>.19);
  assert.equal(routes.length,9);
  const club=guests.filter(g=>g.path===-1&&g.x>104&&g.x<111&&g.z< -35&&g.z> -60);
  assert(club.length>=9);
  for(const g of club){
    assert(Math.abs(g.x-routes[7].centre)>routes[7].radius+.74);
    for(const [x,z] of spawns)assert(Math.hypot(g.x-x,g.z-z)>1.5);
  }
  for(const path of [7,8])assert.equal(guests.filter(g=>g.path===path).length,10);
  assert.equal(guests.filter(p=>p.path===5).length,2);
  assert.equal(guests.filter(p=>p.path===6).length,5);
  for(const path of [3,4])assert.equal(guests.filter(p=>p.path===path).length,5);
  const east=spawns.filter(([x,z])=>x>10&&x<21&&z<0&&z>=-64);
  assert(guests.filter(g=>g.path===2).length>=8);
  assert(guests.length>=35&&guests.filter(g=>g.compact).length>=20);
  const cycle=Math.max(...routes.map(r=>circumference(r)/r.speed));
  for(let t=0;t<cycle;t+=.05){
    const points=guests.map(g=>promenadeAt(g,t));
    points.forEach(([x,z],i)=>{
      if(x>0)for(const [a,b] of east)assert(Math.hypot(x-a,z-b)>1.5);
      if(guests[i].path>=3){
        if(guests[i].path===5)assert(z>51.8&&z<53.25&&x< -47&&x> -55.5);
        else if(guests[i].path===6)assert(x< -59&&x> -61);
        else if(guests[i].path===7)assert(x>106&&x<108&&z> -60&&z< -35);
        else if(guests[i].path===8)assert(x>137&&x<139&&z> -69&&z< -28);
        else assert(Math.abs(x+39.5)>10.83&&Math.abs(x+39.5)<12.6);
        assert.equal(guests[i].y,guests[i].path>=6?.056:.086);
        for(const [a,b] of spawns)assert(Math.hypot(x-a,z-b)>1.5);
      }
      for(let j=0;j<i;j++){
        const d=Math.hypot(x-points[j][0],z-points[j][1]);
        assert(d>.74,'Visitors '+i+' and '+j+' at '+d+' m')
      }
      for(const a of nearby){
        const d=Math.hypot(Math.max(a.l-x,x-a.r,0),Math.max(a.t-z,z-a.f,0));
        assert(d>.59,'Obstacle '+i+' at '+d+' m')
      }
    })
  }
});

test('Río patrons stay on existing seats and keep both feet planted through the gesture cycle',()=>{
  const {parts}=city(true).venues.find(p=>p.id==='rio');
  const body={skeleton:{bones:Array.from({length:14},()=>new Bone())}};
  assert.equal(patrons.length,26);
  assert.equal(patrons.filter(p=>p.x< -45&&p.z>49).length,8);
  assert(patrons.filter(p=>p.compact).length>=16);
  for(const [j,p] of patrons.entries()){
    assert.equal(p.path,-3);
    assert.equal(p.y,.086);
    const part=parts.find(a=>['bistro','sofa'].includes(a.type)&&Math.abs(p.x-a.x)<a.w/2-.31&&Math.abs(p.z-a.z)<a.d/2-.31);
    assert(part);
    if(part.type==='sofa'){
      assert(Math.sign(Math.cos(p.a))===part.face);
      assert(Math.abs(p.x-part.x)>.43);
      const table=parts.find(v=>v.type==='table'&&v.x===part.x&&Math.abs(v.z-part.z)<1.2);
      const reach=(table.z-p.z)*part.face-table.d/2;
      assert(reach>.34&&reach<.39);
      assert(Math.abs(table.x-p.x)<table.w/2-.15);
    }else assert(Math.sin(p.a)*(part.x-p.x)>.81);
    for(const other of patrons.slice(j+1))assert(Math.hypot(p.x-other.x,p.z-other.z)>.81);
  }
  for(let look=0;look<6;look++){
    const joints=body.skeleton.bones;
    const at=t=>seatedPose(body,look,t).skeleton.bones.map(b=>b.position.clone());
    const start=at(0);
    for(let j=1;j<=96;j++){
      const points=at(j/96);
      if(j===96)assert(points.every((p,i)=>p.distanceTo(start[i])<1e-6));
      for(const i of [2,8]){
        assert(Math.abs(points[i].distanceTo(points[i+1])-.311)<1e-6);
        assert(Math.abs(points[i+1].distanceTo(points[i+2])-.244)<1e-6);
        assert(Math.abs(points[i+3].distanceTo(points[i+4])-.405)<1e-6);
        assert(Math.abs(points[i+4].distanceTo(points[i+5])-.398)<1e-6);
        assert(points[i+5].distanceTo(start[i+5])<1e-7);
        assert(points[i+4].z>.37&&points[i+4].y>.48);
        const wrist=points[i+2];
        if(wrist.z>.28)assert(wrist.y>.83&&wrist.z<.409);
        else assert(wrist.y>.70&&wrist.z<.19);
      }
      assert(joints.every(b=>Math.abs(b.quaternion.length()-1)<1e-6))
    }
  }
});

test('each diner rests the leading wrist before gesturing without sliding it across the table',()=>{
  const body={skeleton:{bones:Array.from({length:14},()=>new Bone())}};
  const rises=[];
  for(let look=0;look<6;look++){
    const heights=[];
    for(let i=0;i<96;i++){
      const p=seatedPose(body,look,i/96).skeleton.bones[look%2?10:4].position;
      heights.push(p.y);
      if(i>=72&&i<=92){
        assert(Math.abs(p.y-.870)<1e-6);
        assert(Math.abs(p.z-.379)<1e-6);
        assert(Math.abs(Math.abs(p.x)-.145)<1e-6);
      }
    }
    assert(Math.min(...heights)>.869);
    rises.push(Math.max(...heights)-.870);
  }
  assert(Math.min(...rises)>.06&&Math.max(...rises)-Math.min(...rises)>.08);
});

test('Every moving guest has bounded UVs, matching pose tracks and a valid compact mesh',async()=>{
  const file=fs.readFileSync('Content/City/Promenade.bin');
  const mobile=fs.readFileSync('Match/public/art/promenade.bin');
  let i=0,k=0;
  const int=()=>file.readInt32LE((i+=4)-4),float=()=>file.readFloatLE((i+=4)-4);
  assert.equal(int(),0x33575042);
  const {cafeGuests}=await import('../Match/public/cafe-guests.mjs');
  const all=guests.concat(patrons,cafeGuests);
  const count=int(),keys=int();
  assert.equal(count,6);assert.equal(keys,32);
  assert.equal(int(),routes.length);assert.equal(int(),all.length);
  for(const r of routes){
    const n=int(),len=float(),speed=float();
    assert(Math.abs(len-circumference(r))<1e-4&&Math.abs(speed-r.speed)<1e-5);
    for(let j=0;j<n;j++){
      const [x,z,a]=routePoint(r,j*circumference(r)/n);
      for(const v of [x,z,Math.sin(a),Math.cos(a)])assert(Math.abs(float()-v)<1e-5)
    }
  }
  for(const g of all){
    assert.deepEqual([int(),int(),int()],[g.look,g.path,g.tint]);
    for(const v of [g.scale,g.phase,g.period,g.x||0,g.z||0,g.a||0,g.path===-1&&g.y!==undefined?g.y:g.offset])assert(Math.abs(v-float())<1e-5)
  }
  const vertices=[];
  for(let look=0;look<count;look++){
    const n=int(),indices=int(),size=mobile.readUInt16LE(k);k+=2;
    vertices.push(n);
    assert(size%3===0&&size<=16230&&size>0);
    assert(indices%3===0&&indices<=45300&&indices>=size*2.7);
    const glb=fs.readFileSync('Match/public/art/mobile/cast'+look+'.glb');
    const src=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
    const total=src.accessors[src.meshes[0].primitives[0].attributes.POSITION].count;
    const indexStart=i;
    for(let j=0;j<indices;j++,i+=2)assert(file.readUInt16LE(i)<n);
    for(let j=0;j<size;j++,k+=2)assert(mobile.readUInt16LE(k)<total);
    for(let j=0;j<n*2;j++)assert(Math.abs(float()-.5)<.502);
    const hand=j=>file[i+file.readUInt16LE(indexStart+2*j)]>=160;
    let hands=0;
    for(let j=0;j<indices;j+=3){
      assert(hand(j)===hand(j+1)&&hand(j)===hand(j+2));
      if(hand(j))hands++;
    }
    assert(hands>8);
    i+=n;
    for(let sample=0;sample<keys*2+16;sample++){
      let low=Infinity,high=-Infinity;
      for(let j=0;j<n;j++,i+=12){
        const y=file.readInt16LE(i+4)*.0001;
        low=Math.min(y,low);high=Math.max(y,high)
      }
      assert(Math.abs(low)<.05&&(sample>=keys*2?high>1.39&&high<1.61:high>1.6&&high<2))
    }
  }
  const players=int(),poses=int(),positions=int(),period=float();
  assert.deepEqual([players,poses,positions,period],[2,64,240,4]);
  for(let j=0;j<positions;j++){
    const p=ballPosition(j*period/positions);
    for(const cm of [-100*p.z,100*p.x,100*p.y])assert(Math.abs(cm-float())<.001)
  }
  const used=new Set();
  for(let j=0;j<players;j++){
    const look=int(),person=athletes.find(p=>p.look===look);
    assert(person&&!used.has(look));used.add(look);
    assert.equal(int(),person.tint);
    for(const key of ['phase','x','y','z','a'])assert(Math.abs(person[key]-float())<1e-5);
    for(let frame=0;frame<poses;frame++){
      let low=Infinity,high=-Infinity;
      for(let v=0;v<vertices[look];v++,i+=12){
        const y=file.readInt16LE(i+4)*.0001;
        low=Math.min(low,y);high=Math.max(high,y)
      }
      assert(Math.abs(low)<.05&&high>1.6&&high<2.3);
    }
  }
  assert.equal(i,file.length);assert.equal(k,mobile.length)
})

test('basketball passes through the hoop, clears the court, meets the hands and loops continuously',()=>{
  const at=t=>ballPosition(15+t);
  assert(at(1.22).distanceTo(new Vector3(court.x+11.83,court.y+3.125,court.z-2.5))<1e-5);
  assert(Math.abs(at(3.09).y-.122-(court.y+.064))<.005);
  assert(at(0).distanceTo(at(4))<1e-6);
  const body={skeleton:{bones:Array.from({length:14},()=>new Bone())}};
  for(let j=0;j<400;j++){
    const t=j/100,point=at(t);
    assert(point.y>=court.y+.186&&point.distanceTo(at(t+.01))<.13);
    for(const p of athletes){
      practicePose(body,p,t/p.period,pedestrianPose);
      const bones=body.skeleton.bones;
      for(const k of [2,8]){
        assert(Math.abs(bones[k].position.distanceTo(bones[k+1].position)-.311)<1e-5);
        assert(Math.abs(bones[k+1].position.distanceTo(bones[k+2].position)-.244)<1e-5);
        for(const b of bones)assert(b.quaternion.toArray().every(Number.isFinite));
        if(p.receiver?t>=1.5&&t<=1.89:j===0||j===254){
          const wrist=bones[k+2].position.clone().applyEuler(new Euler(0,p.a,0)).add(new Vector3(p.x,p.y,p.z));
          assert(wrist.distanceTo(point)<.24,[p.look,t,wrist.distanceTo(point)])
        }
      }
    }
  }
});
