import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fleet,isBike} from '../Match/public/city.mjs';

test('Both mesh tiers carry a contact patch under each wheel at road height',()=>{
  for(const [type,spec] of fleet.entries()){
    const track=spec[5]*100,length=spec[6]*100;
    const names=['v'+type,type===3?'vector':'motor'+type];
    const tiers=names.map(key=>{
      const mesh=JSON.parse(fs.readFileSync('Content/City/'+key+'.json'));
      const samples=[[],[],[],[]];
      let lowest=Infinity;
      for(const [,points] of mesh)for(let i=0;i<points.length;i+=3){
        const [x,y,z]=points.slice(i,i+3);
        lowest=Math.min(lowest,z);
        if(z<=3)samples[(x>=0?1:0)+(y>=0?2:0)].push([x,y]);
      }
      assert(Math.abs(lowest)<.1,key+' at road level');
      const hubs=samples.map((points,index)=>{
        assert(points.length>0,key+' quadrant '+index);
        const [x,y]=[0,1].map(d=>{
          const a=points.map(p=>p[d]);
          return .5*(Math.min(...a)+Math.max(...a));
        });
        assert(Math.abs(x)>length*.17&&Math.abs(x)<length*.49,key+' axle position');
        assert(isBike(type)?Math.abs(y)<12:Math.abs(y)>track*.28,key+' lateral position');
        return [x,y];
      });
      if(isBike(type))return hubs.slice(2).map(([x])=>[x,0]);
      return hubs;
    });
    for(const [i,[x,y]] of tiers[0].entries()){
      const [a,b]=tiers[1][i];
      assert(Math.hypot(x-a,y-b)<18,'contact discontinuity on '+names[0]);
    }
  }
});
