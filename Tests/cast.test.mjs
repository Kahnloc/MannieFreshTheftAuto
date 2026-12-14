import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Match} from '../Match/game.mjs';
import {castNames} from '../Match/public/sim.mjs';
import {rest} from '../Match/public/actors.mjs';

test('look selection is validated, survives respawn and does not change health',()=>{
  const m=new Match(718);
  const p=m.add('River',false,0,5);
  assert.equal(p.lookId,5);
  p.down=1;p.hp=0;
  m.step(new Map());
  assert.equal(p.lookId,5);assert.equal(p.hp,250);
  for(const look of [null,'1',-1,6,2.5]){
    const q=m.add('Unknown',false,0,look);
    assert.equal(q.lookId,(q.id-1)%castNames.length);
    assert.equal(q.hp,p.hp)
  }
});

const art=file=>readFileSync(new URL('../Match/public/art/'+file,import.meta.url));
function validate(file,name){
  const b=art(file);
  assert.equal(b.toString('ascii',0,4),'glTF');
  assert.equal(b.readUInt32LE(8),b.length);
  const end=20+b.readUInt32LE(12),g=JSON.parse(b.toString('utf8',20,end));
  assert.equal(g.nodes[0].name,name);
  assert.equal(g.skins[0].joints.length,rest.length);
  const [{attributes:a,indices}]=g.meshes[0].primitives;
  const pos=g.accessors[a.POSITION];
  assert(pos.max[1]-pos.min[1]>1.7&&pos.max[1]-pos.min[1]<1.93);
  for(const k of ['NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0','_FABRIC','_CAVITY']){
    assert.equal(g.accessors[a[k]].count,pos.count,k);
  }
  const offset=k=>end+8+g.bufferViews[g.accessors[a[k]].bufferView].byteOffset;
  const joints=offset('JOINTS_0'),weights=offset('WEIGHTS_0');
  for(let i=0;i<pos.count;i++){
    let sum=0;
    for(let j=i*4;j<(i+1)*4;j++){
      assert(b[joints+j]<rest.length);
      sum+=b.readFloatLE(weights+j*4);
    }
    assert(Math.abs(1-sum)<.0001,file+' skin weights at '+i);
  }
  assert.equal(g.images[0].mimeType,'image/webp');
  return g.accessors[indices].count;
}
test('every selectable character has a portrait and matching desktop and mobile rigs',()=>{
  assert.equal(new Set(castNames).size,6);
  for(const [i,name] of castNames.entries()){
    assert.equal(art('portrait'+i+'.jpg').readUInt16BE(),0xffd8);
    const file='cast'+i+'.glb';
    assert.equal(validate(file,name),validate('mobile/'+file,name));
  }
});
