// Share the browser's cropped, fitted clothing, skin weights and arm motion
// with the native renderer. Keep every costume once and share pose matrices.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import * as T from '../Match/public/lib/three.js';
import {GLTFLoader} from '../Match/public/lib/GLTFLoader.js';
import {cameraSleeves} from '../Match/public/cast.mjs';
import {newBody,poseHands} from '../Match/public/actors.mjs';
import {gear,castNames} from '../Match/public/sim.mjs';

export async function fullOutfit(look){
  const file=fs.readFileSync(new URL('../Match/public/art/cast'+look+'.glb',import.meta.url));
  const loader=new GLTFLoader().register(()=>({
    name:'armGeometry',loadMaterial:async()=>new T.MeshStandardMaterial()
  }));
  const model=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');
  return model.scene.children[0].geometry
}
export async function garment(look){
  return cameraSleeves(await fullOutfit(look))
}

export const steps=5;
export function transforms(body,slot,stage,focus){
  poseHands(body,stage/(steps-1),slot===gear.length,slot,focus);
  body.updateMatrixWorld(true);body.skeleton.update();
  const rows=[],m=body.skeleton.boneMatrices;
  // In the browser the arms face -Z after a half turn about Y. Convert
  // the resulting camera coordinates to Unreal centimetres exactly once.
  for(let i=0;i<m.length;i+=16)for(const [axis,factor] of [[2,100],[0,-100],[1,100]]){
    for(let j=0;j<16;j+=4)rows.push(m[i+j+axis]*factor)
  }
  return Float32Array.from(rows)
}

export async function bake(){
  const chunks=[],put=data=>chunks.push(Buffer.from(data.buffer,data.byteOffset,data.byteLength));
  function header(...values){put(Int32Array.from(values))}
  header(0x31564c53,castNames.length,gear.length+1,steps,14);
  for(let look=0;look<castNames.length;look++){
    const armGeo=await garment(look),a=armGeo.attributes,n=a.position.count;
    const floats=new Float32Array(15*n);
    header(n,armGeo.index.count);
    for(let i=0;i<n;i++){
      floats.set([a.position.getX(i),a.position.getY(i),a.position.getZ(i),a.uv.getX(i),a.uv.getY(i),
        a._fabric.getX(i),a._cavity.getX(i)],15*i);
      for(let k=0;k<4;k++){
        floats[15*i+7+k]=a.skinIndex.array[4*i+k];
        floats[15*i+11+k]=a.skinWeight.array[4*i+k]
      }
      assert(Math.abs(floats.subarray(15*i+11,15*i+15).reduce((s,w)=>s+w,0)-1)<.001)
    }
    assert(floats.every(Number.isFinite));
    put(floats);put(Uint32Array.from(armGeo.index.array));
    console.log(castNames[look],n,armGeo.index.count/3,'triangles',Math.min(...a._fabric.array),Math.max(...a._fabric.array))
  }
  const body=newBody({armGeo:new T.BufferGeometry(),material:new T.MeshStandardMaterial()},true);
  assert.equal(body.skeleton.bones.length,14);
  for(let i=0;i<=gear.length;i++)for(let stage=0;stage<steps;stage++)for(let focus=0;focus<=1;focus++){
    const rows=transforms(body,i,stage,focus);
    assert(rows.every(Number.isFinite));put(rows);
  }
  return Buffer.concat(chunks)
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
  const data=await bake(),dest=new URL('../Content/City/Sleeves.bin',import.meta.url);
  if(process.argv.includes('--verify'))assert(fs.readFileSync(dest).equals(data));
  else fs.writeFileSync(dest,data);
  console.log(data.length,'bytes')
}
