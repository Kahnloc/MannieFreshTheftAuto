import test from 'node:test';
import assert from 'node:assert/strict';
import {BoxGeometry,Vector3,Euler} from '../Match/public/lib/three.js';
import {dining} from '../Match/public/dining.mjs';
import {makeVenue} from '../Match/public/venues.mjs';
import {patrons} from '../Match/public/patrons.mjs';

const room=makeVenue(-39.5,39.5,35,34);
function layout(mobile){
  const parts=[],cube=new BoxGeometry();
  let owner;
  function add(g,key,colour,x,y,z,w=1,h=1,d=1,ry=0,rx=0,rz=0){
    if(!owner||owner.z<=room.z+9||!['sofa','table'].includes(owner.type))return;
    const xyz=g.attributes.position,rot=new Euler(rx,ry,rz,'YXZ'),p=new Vector3();
    let minY=Infinity,maxY=-Infinity;
    const points=[];
    for(let i=0;i<xyz.count;i++){
      p.fromBufferAttribute(xyz,i);
      p.set(p.x*w,p.y*h,p.z*d).applyEuler(rot);
      const a=x+p.x,b=y+p.y,c=z+p.z;
      assert(Number.isFinite(a+b+c));
      minY=Math.min(minY,b);maxY=Math.max(maxY,b);
      points.push([a,b,c]);
    }
    parts.push({owner,key,colour,x,y,z,g,points,minY,maxY});
  }
  const build=dining(room,{add,box:(...args)=>add(cube,...args),poster(){}},mobile);
  for(const part of room.parts){owner=part;build(part)}
  return colour=>parts.filter(p=>p.colour===colour)
}

for(const mobile of [false,true])test('Río diner fit and tabletop contacts '+(mobile?'mobile':'desktop'),()=>{
  const find=layout(mobile),returns=find('b8b8af'),cheeks=find('b9bab6');
  assert.equal(returns.length,4);
  assert.equal(cheeks.length,8);
  for(const {owner,points,maxY} of returns.concat(cheeks)){
    assert(maxY<owner.h&&maxY>1.2);
    for(const [x,,z] of points){
      assert(Math.abs(x-owner.x)<=owner.w/2&&Math.abs(z-owner.z)<=owner.d/2);
      for(const guest of patrons)if(Math.abs(guest.z-owner.z)<.4)assert(Math.abs(x-guest.x)>.4);
    }
  }
  const tops=find('322f2c'),feet=find('353e45'),cards=find('efe4cc');
  assert.equal(tops.length,8);
  assert.equal(feet.length,8);
  assert.equal(cards.length,4);
  const settings=new Set();
  for(const {g,maxY,x,z,owner} of tops){
    assert(Math.abs(maxY-owner.h)<1e-5);
    assert(feet.some(p=>p.x===x&&p.z===z&&Math.abs(p.minY-.086)<1e-5));
    const shades=g.attributes.color.array;
    assert(Math.min(...shades)<.55&&Math.max(...shades)>1);
    settings.add(shades.slice().join(','));
  }
  assert.equal(settings.size,8);
  for(const card of cards){
    assert(Math.abs(card.z-card.owner.z)>.35);
    assert(Math.abs(card.z-card.owner.z)<card.owner.d/2);
  }
  const dropped=find('b52621');
  assert.equal(dropped.length,1);
  const cup=dropped[0];
  assert(Math.abs(cup.minY-.0855)<.003);
  for(const [x,,z] of cup.points)
    assert(Math.abs(x-cup.owner.x)<cup.owner.w/2&&Math.abs(z-cup.owner.z)<cup.owner.d/2);
});
