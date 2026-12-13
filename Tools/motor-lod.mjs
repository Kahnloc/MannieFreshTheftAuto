// Collapse disconnected details separately from the body, keep the paint,
// glass, tyre and light swatches as vertex colour for a single distant draw.
import {createRequire} from 'node:module';
import * as T from '../Match/public/lib/three.js';
import {fittedMotor} from '../Match/public/motors.mjs';
import {readModel,saveCar} from './motor-asset.mjs';
const require=createRequire(import.meta.url);
const opt=process.env.MESHOPT_PATH?require(process.env.MESHOPT_PATH):require('meshoptimizer').MeshoptSimplifier;
await opt.ready;
const root='Match/public/art/';
for(const t of process.argv.length>2?process.argv.slice(2).map(Number):[9,10,11,12]){
  const src=await readModel(root+'motor'+t+'.glb');
  const groups=[];
  for(const mesh of fittedMotor(src,t).children){
    const g=mesh.geometry,p=g.attributes.position,lookup=new Map(),remap=[],pos=[];
    for(let i=0;i<p.count;i++){
      const xyz=[p.getX(i),p.getY(i),p.getZ(i)];
      const k=xyz.map(x=>Math.round(x*2000)).join(',');
      if(!lookup.has(k)){lookup.set(k,pos.length/3);pos.push(...xyz)}
      remap.push(lookup.get(k))
    }
    const coords=Float32Array.from(pos);
    const index=g.index?Uint32Array.from(g.index.array,i=>remap[i]):Uint32Array.from(remap);
    const [simple]=opt.simplify(index,coords,3,Math.min(index.length,Math.max(12,Math.floor(index.length*.055/3)*3)),.14);
    if(!simple.length)continue;
    const [map,n]=opt.compactMesh(simple);
    const vertices=new Float32Array(n*3),colors=new Float32Array(n*3);
    const m=mesh.material;
    const color=/^(paint|lacquer)/.test(m.name)?new T.Color(t===9?0x29323f:0xe51a0d):
      /^(glass|tint)/.test(m.name)?new T.Color(0x304051):m.color;
    for(let i=0;i<map.length;i++)if(map[i]<n){
      vertices.set(coords.subarray(3*i,3*i+3),3*map[i]);color.toArray(colors,map[i]*3)
    }
    const part=new T.BufferGeometry();
    part.setAttribute('position',new T.BufferAttribute(vertices,3));
    part.setAttribute('color',new T.BufferAttribute(colors,3));
    part.setIndex(new T.BufferAttribute(simple,1));part.computeVertexNormals();
    groups.push(part)
  }
  saveCar(root+'v'+t+'.glb',new Map([['vehicle:coat',groups]]),{coat:[0xffffff,.29,.49]},
    (t===9?'Adapted from Mercedes Benz 190 by wallon under CC BY 4.0. ':'Adapted from Tevy CC0. ')+'See CREDITS.md.');
}
