import * as T from './lib/three.js';
import models from './distant-cars.mjs';

// Keep each far silhouette to one instanced draw per body type. The shared
// model uses Unreal axes. In Three the unrotated car faces north (-Z).
export function distanceGeometry(type){
  const [points,triangles,paint]=models[type];
  const xyz=new Float32Array(points.length),rgb=new Float32Array(points.length);
  const dye=new T.Color();
  for(let j=0;j<points.length;j+=3){
    xyz[j]=points[j+1]*.001;
    xyz[j+1]=points[j+2]*.001;
    xyz[j+2]=-points[j]*.001;
    dye.setHex(paint[j/3]).toArray(rgb,j)
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(xyz,3));
  g.setAttribute('color',new T.BufferAttribute(rgb,3));
  g.setIndex(triangles);
  g.computeVertexNormals();
  return g
}

export function distantTraffic(scene,layout){
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.17});
  const groups=models.map((_,t)=>{
    const count=layout.reduce((n,c)=>n+Number(c[3]===t),0);
    const batch=new T.InstancedMesh(distanceGeometry(t),material,Math.max(1,count));
    batch.name='Port Sol / Distant traffic '+t;
    batch.frustumCulled=false;
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batch.count=0;batch.visible=false;
    scene.add(batch);
    return batch
  });
  const matrix=new T.Matrix4();
  return {
    begin(){for(const group of groups)group.count=0},
    add(s){
      const group=groups[s.t];
      matrix.makeRotationY(-s.a);
      matrix.setPosition(s.x,.018,s.z);
      group.setMatrixAt(group.count++,matrix)
    },
    commit(){
      for(const group of groups){
        group.visible=group.count>0;
        if(group.visible)group.instanceMatrix.needsUpdate=true
      }
    }
  }
}
