import * as T from './lib/three.js';

// The hotel walls and furniture are already in world space. Keep the two
// existing draw calls and the original triangle order, including coplanar
// trim. Only copy the visible index runs when a camera crosses a bound.
export function roomVisibility(geometry,ends,margin){
  const {index,attributes:{position}}=geometry;
  const source=index.array.slice(),chunks=[];
  const p=new T.Vector3();
  let first=0;
  for(const end of ends){
    if(end<=first||end>source.length||end%3)throw Error('Invalid room index range');
    const bounds=new T.Box3();
    for(let i=first;i<end;i++)bounds.expandByPoint(p.fromBufferAttribute(position,source[i]));
    chunks.push({indices:source.subarray(first,end),bounds:bounds.expandByScalar(margin),visible:true});
    first=end;
  }
  if(first!==source.length)throw Error('Incomplete room ranges');
  geometry.setDrawRange(0,first);
  index.setUsage(T.DynamicDrawUsage);
  return (frustum,full=false)=>{
    let changed=false;
    for(const chunk of chunks){
      const show=full||frustum.intersectsBox(chunk.bounds);
      if(show!==chunk.visible){changed=true;chunk.visible=show}
    }
    if(!changed)return;
    let n=0;
    for(const chunk of chunks)if(chunk.visible){
      index.array.set(chunk.indices,n);
      n+=chunk.indices.length;
    }
    geometry.setDrawRange(0,n);
    if(n){
      index.clearUpdateRanges();
      index.addUpdateRange(0,n);
      index.needsUpdate=true;
    }
  }
}
