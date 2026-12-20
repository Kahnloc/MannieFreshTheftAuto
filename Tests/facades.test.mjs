import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../Match/public/lib/three.js';
import {architecture} from '../Match/public/architecture.mjs';
import {city} from '../Match/public/city.mjs';
import {HOTEL,CLUB,ART,GARDEN,FAN} from '../Match/public/facades.mjs';

test('each open building has two street landmarks and clear ground-floor sightlines at every detail level',()=>{
  const world=city(true),scene=new T.Scene(),update=architecture(scene,world,{});
  const matrix=new T.Matrix4(),unit=new T.Box3(
    new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5));
  const panels={hotel:HOTEL,rio:CLUB,gallery:ART};
  assert.deepEqual(world.venues.map(v=>v.id).sort(),Object.keys(panels).sort());
  for(const quality of ['fast','high','ultra']){
    update({x:0,z:0},quality);
    const surfaces=[];
    for(const mesh of scene.children)for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);
      const style=mesh.geometry.attributes.architectureData.getW(i);
      surfaces.push({style,bounds:unit.clone().applyMatrix4(matrix)});
    }
    for(const {id,x,z,w,d} of world.venues){
      // Include projecting canopies and the space outside every entrance.
      const overhang=id==='hotel'?4.4:2.5;
      const lot=new T.Box3(new T.Vector3(x-w/2-overhang,0,z-d/2-overhang),
        new T.Vector3(x+w/2+overhang,150,z+d/2+overhang));
      const facade=surfaces.filter(({bounds})=>lot.intersectsBox(bounds));
      assert.equal(facade.filter(p=>p.style===panels[id]).length,2,id+' '+quality);
      if(id==='hotel'){
        const logo=facade.find(p=>p.style===HOTEL&&p.bounds.min.x>x+w/2+3.1);
        assert(logo&&logo.bounds.min.y>44.12&&logo.bounds.max.y<47.52);
      }
      assert(facade.every(p=>p.bounds.min.y>4.6),id+' has trim in the playable floor');
    }
    assert(surfaces.some(p=>p.style===GARDEN));
    assert(surfaces.some(p=>p.style===FAN));
  }
});
