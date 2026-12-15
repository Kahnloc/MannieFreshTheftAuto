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
// The new scans have one continuous skin and an independently fitted
// pair of gloves. Every copy of a point at an atlas seam must track the
// same joints through turns and crouches.
function checkRig(b,file,g,end,indices,offset,count){
  const pos=offset('POSITION'),joints=offset('JOINTS_0'),weights=offset('WEIGHTS_0');
  const points=new Map(),used=new Set();
  let head=0,neck=0,duplicates=0;
  for(let i=0;i<count;i++){
    const y=b.readFloatLE(pos+i*12+4);
    for(let j=i*4;j<(i+1)*4;j++){
      const w=b.readFloatLE(weights+j*4);
      assert(w>=0&&w<=1,file+' invalid weight');
      if(w>.1)used.add(b[joints+j])
    }
    if(y<1.49)continue;
    const key=b.toString('hex',pos+i*12,pos+i*12+12);
    let influence=0;
    for(let k=i*4;k<i*4+4;k++)if(b[joints+k]===1)influence+=b.readFloatLE(weights+4*k);
    if(y>1.615){head++;assert(influence>.999,file+' detached face')}
    if(influence>.05&&influence<.95)neck++;
    if(points.has(key)){
      duplicates++;
      assert(Math.abs(influence-points.get(key))<1e-5,file+' split face seam')
    }
    points.set(key,influence)
  }
  assert.equal(used.size,rest.length);
  assert(head>1000&&neck>30&&duplicates>100,file+' missing face or neck weights');
  const index=g.accessors[indices],base=end+8+g.bufferViews[index.bufferView].byteOffset;
  assert.equal(index.componentType,5123);
  let bridges=0;
  for(let i=0;i<index.count;i+=3){
    const a=b.readUInt16LE(base+2*i),c=b.readUInt16LE(base+2*i+2),d=b.readUInt16LE(base+2*i+4);
    assert(Math.max(a,c,d)<count);
    const h=k=>b.readFloatLE(pos+k*12+4);
    if(Math.min(h(a),h(c),h(d))<1.54&&Math.max(h(a),h(c),h(d))>=1.54)bridges++;
    if(Math.max(h(a),h(c),h(d))<.66){
      const x=k=>b.readFloatLE(pos+k*12);
      assert(Math.min(x(a),x(c),x(d))>=0||Math.max(x(a),x(c),x(d))<=0,file+' joined legs')
    }
  }
  assert(bridges>15,file+' detached head')
}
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
  assert.match(g.asset.generator,/Meshy Pro/);
  checkRig(b,file,g,end,indices,offset,pos.count);
  const weights=offset('WEIGHTS_0');
  for(let i=0;i<pos.count;i++){
    let sum=0;
    for(let j=i*4;j<(i+1)*4;j++)sum+=b.readFloatLE(weights+j*4);
    assert(Math.abs(1-sum)<.0001,file+' skin weights at '+i)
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
