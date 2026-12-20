import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../Match/game.mjs';
import {footing,footfall,sole} from '../Match/public/footfalls.mjs';
import {player,K} from '../Match/public/sim.mjs';

test('contacts follow the running gait, stop in air and on slide, land once and stay private',()=>{
  const game=new Match(41),runner=game.add('Runner'),other=game.add('Other');
  Object.assign(runner,{x:-3.9,z:14.2,a:0});
  const contacts=[];
  let landing=0;
  for(let tick=1;tick<=230;tick++){
    const k=tick<=161?K.W|K.RUN|(tick===64?K.JUMP:0):0;
    const before=runner.floor;
    game.step(new Map([[runner.id,{k,seq:tick,a:0,p:0}]]));
    if(!before&&runner.floor)landing=tick;
    const cues=viewer=>game.snapshot(false,viewer).events.filter(e=>e.type==='foot');
    assert.deepEqual(cues(other),[]);
    assert.deepEqual(cues(null),[]);
    for(const e of cues(runner)){
      assert.equal(runner.floor,true);
      assert.equal(e.tick,tick);
      assert.equal(e.id,runner.id);
      contacts.push(e)
    }
    game.flush();
    assert.deepEqual(cues(runner),[])
  }
  assert.equal(landing,106);
  assert.deepEqual(contacts.filter(e=>e.land).map(e=>e.tick),[landing]);
  assert(contacts.length>=5&&contacts.every(e=>e.tick<175));
  assert(contacts.every(e=>e.ground==='asphalt'));
  assert.notEqual(contacts[0].side,contacts[1].side);
  const p={...player(2,'step',15,15,0),vx:3,gait:3.21};
  for(const invalid of [{slide:3},{floor:false},{down:2},{car:0},{tumble:{}},{dash:2},{vx:0},{landing:.94}])
    assert.equal(footfall({...p,...invalid},3.1,0,3,[]),undefined);
  assert(footfall({...p,duck:true},3.1,0,3,[]).strength<footfall(p,3.1,0,3,[]).strength)
});

test('road, paving and indoor contacts have distinct bounded original voices',()=>{
  const venues=[{x:23,z:20,w:12,d:14}];
  const materials=[{x:122,z:35},{x:-15,z:-15},{x:23,z:20}].map(p=>footing({...p,y:0},venues));
  assert.deepEqual(materials,['asphalt','paving','interior']);
  const voices=materials.map(ground=>sole({ground,tick:133,land:false,side:true}));
  assert.notDeepEqual(voices[0],voices[1]);assert.notDeepEqual(voices[1],voices[2]);
  assert.deepEqual(voices[0],sole({ground:'asphalt',tick:133,land:false,side:true}));
  for(const samples of [...voices,sole({ground:'paving',tick:451,land:true,side:false})]){
    assert(samples.every(x=>Number.isFinite(x)&&Math.abs(x)<=1));
    assert(samples.some(x=>Math.abs(x)>.1));
    assert.equal(Math.abs(samples[0]),0);
    assert(Math.abs(samples.at(-1))<.005)
  }
});
