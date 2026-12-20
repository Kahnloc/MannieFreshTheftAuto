import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {city} from '../Match/public/city.mjs';
import {dining} from '../Match/public/dining.mjs';
import {courtBounce,courtLight,dinerSun} from '../Match/public/diner-finish.mjs';
import {screenBounce} from '../Match/public/rio-material.mjs';

test('West court and door share one world-space lighting profile across engines',()=>{
  const python=readFileSync('Tools/UnrealMaterials.py','utf8');
  const web=readFileSync('Match/public/venue-surfaces.mjs','utf8');
  const court=courtLight('trimPoint','trimNormal','portSky');
  assert.ok(court.includes(courtBounce.replace('return ','outgoingLight+=')));
  assert.doesNotMatch(court,/\breturn\b/);
  assert.ok(python.includes('cafe_fragment("courtBounce","diner-finish.mjs")'));
  assert.ok(python.includes('cafe_fragment("dinerSun","diner-finish.mjs")'));
  assert.ok(web.includes('windowLight(venueP,normalize(cameraPosition-venueP)'));
  const slope=Number(dinerSun.match(/apron\.y\+run\*([.\d]+)/)[1]);
  const reflection=Number(dinerSun.match(/V\.z\+([.\d]+)\*V\.x/)[1]);
  assert.ok(slope>0&&slope===reflection);
  assert.doesNotMatch(dinerSun,/R04|R07|cameraPosition/);
});

test('Reflected pendants and screen fill agree with both room meshes',()=>{
  const venue=city(true).venues.find(v=>v.id==='rio');
  const web=readFileSync('Match/public/venue-surfaces.mjs','utf8');
  const [dx,dz]=web.match(/lampPair=vec2\(([\d.]+),([\d.]+)\)/).slice(1).map(Number);
  const [axis,cz]=web.match(/reflected.x-sign\(local.x\)\*([\d.]+),reflected.y-([\d.]+)/).slice(1).map(Number);
  const [offset,center]=screenBounce.match(/\)-([\d.]+),P.z-([\d.]+)/).slice(1).map(Number);
  const screens=venue.parts.filter(p=>p.type==='screen'&&p.d>p.w);
  assert.equal(screens.length,2);
  for(const p of screens){
    assert(Math.abs(Math.abs(p.x-venue.x)-offset)<1e-5&&p.z===center);
  }
  for(const mobile of [false,true]){
    const lamps=[];
    const place=dining(venue,{box(){},poster(){},add(g,k,tint,x,y,z){
      if(k==='lamp'&&tint==='d7c6ac')lamps.push([x,z]);
    }},mobile);
    venue.parts.forEach(place);
    assert.equal(lamps.length,4);
    for(const s of [-1,1])for(const f of [-1,1]){
      const x=venue.x+s*axis+f*dx,z=venue.z+cz+f*dz;
      assert(lamps.some(([u,v])=>Math.hypot(u-x,v-z)<1e-5));
    }
  }
});
