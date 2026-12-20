import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../Match/public/lib/three.js';
import {roomVisibility} from '../Match/public/room-visibility.mjs';

test('Hotel clipping preserves triangle order and restores offscreen guests on a shadow refresh',()=>{
  const geometry=new T.BufferGeometry();
  const vertices=[-2,0,2].flatMap(x=>[x,0,0,x+.1,0,0,x,.2,0]);
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setIndex([0,1,2,3,4,5,6,7,8]);
  const select=roomVisibility(geometry,[3,6,9],.96);
  const submitted=()=>[...geometry.index.array.slice(0,geometry.drawRange.count)];
  const sides={intersectsBox:b=>b.max.x<0||b.min.x>0};
  select(sides);
  assert.deepEqual(submitted(),[0,1,2,6,7,8]);
  const version=geometry.index.version;
  select(sides);assert.equal(geometry.index.version,version);
  const none={intersectsBox:()=>false};
  select(none);assert.deepEqual(submitted(),[]);
  select(none,true);assert.deepEqual(submitted(),[0,1,2,3,4,5,6,7,8]);
  const centre={intersectsBox:b=>b.containsPoint(new T.Vector3(.8,0,0))};
  select(centre);assert.deepEqual(submitted(),[3,4,5]);
  select(sides);assert.deepEqual(submitted(),[0,1,2,6,7,8]);
  assert.throws(()=>roomVisibility(geometry,[3,5,9],.96),/Invalid room/);
  assert.throws(()=>roomVisibility(geometry,[3],.96),/Incomplete/);
});
