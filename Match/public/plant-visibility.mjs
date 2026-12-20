// Mobile street vegetation is already grouped by material and distance.
// Keep the selected transforms stable between distance updates. An entire
// plant is kept if any part of its bounding sphere can enter the image.
export function visiblePlants(mesh){
  const g=mesh.geometry;
  if(!g.boundingSphere)g.computeBoundingSphere();
  const pool=[],sent=[];
  let count=0;
  return {
    reset(){count=0},
    add(matrix){
      const slot=pool[count]??={bounds:g.boundingSphere.clone()};
      slot.matrix=matrix;
      slot.bounds.copy(g.boundingSphere).applyMatrix4(matrix);
      // Include roundoff between double precision scene transforms and
      // the float32 instance buffer at the far side of the district.
      slot.bounds.radius+=.015;
      count++;
    },
    // A struck lamp or meter can move across the frustum between distance
    // updates. Its hit animation reuses one scratch transform for all rows.
    move(index,matrix){
      if(index<0||index>=count)throw new RangeError('Unknown instance');
      const slot=pool[index];
      const animated=slot.animated??=matrix.clone();
      slot.matrix=animated.copy(matrix);
      slot.bounds.copy(g.boundingSphere).applyMatrix4(animated);
      slot.bounds.radius+=.015;
      slot.changed=true;
    },
    draw(frustum,refreshShadow){
      const all=refreshShadow&&mesh.castShadow;
      let n=0,first=count;
      for(let i=0;i<count;i++){
        const {matrix,bounds}=pool[i];
        if(!all&&!frustum.intersectsSphere(bounds))continue;
        if(sent[n]!==matrix||pool[i].changed){
          first=Math.min(first,n);
          mesh.setMatrixAt(n,matrix);
          sent[n]=matrix;
          pool[i].changed=false;
        }
        n++;
      }
      mesh.count=n;
      if(first<n){
        // Append ranges in case several updates precede the GPU upload.
        const attr=mesh.instanceMatrix;
        attr.addUpdateRange(first*16,(n-first)*16);
        attr.needsUpdate=true;
      }
    }
  }
}
