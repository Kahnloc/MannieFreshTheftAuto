// Plants arrive grouped by bed. A moving camera should only expand a
// small number of nearby groups, without losing the stable reflection order.
export function plantingCells(rows){
  const cells=new Map(),output=[];
  for(const row of rows){
    const x=Math.floor(row.x/42),z=Math.floor(row.z/42);
    const key=x+z*1000+(row.local?1000000:0);
    if(!cells.has(key))cells.set(key,{x:x*42+21,z:z*42+21,rows:[]});
    cells.get(key).rows.push(row);
  }
  return (p,reach)=>{
    output.length=0;
    for(const cell of cells.values()){
      const dx=Math.max(0,Math.abs(p.x-cell.x)-21),dz=Math.max(0,Math.abs(p.z-cell.z)-21);
      if(dx*dx+dz*dz<=reach*reach)output.push(...cell.rows);
    }
    return output;
  };
}

// Perennials and small medians rooted on existing stonework. The same plan
// feeds the live browser batches and the native instanced grove.
import * as T from './lib/three.js';
import {rng} from './city.mjs';
import {salons} from './esplanade-plan.mjs';

export function plantingPlan(w){
  const rows=[],rand=rng(48071);
  const add=(type,x,y,z,size)=>rows.push([type,x,y,z,rand()*Math.PI*2,size]);
  for(const [x,,z,l,h,d,,m] of w.boxes){
    if(m!==0)continue;
    const terrace=l===11&&h===1.03&&d===3.6;
    const bench=l===5&&h===1.5&&d===2.2;
    const curb=l===5.4&&h===.93&&d===1.4;
    if(!terrace&&!bench&&!curb)continue;
    const top=terrace?1.122:bench?1.543:.929;
    const n=terrace?13:6;
    for(let j=0;j<n;j++){
      const u=x+(j+.41+.18*rand()-n*.5)*(l-.31)/n;
      // Follow the low edges with spreading leaves. Reserve both corners
      // with inset lanterns. The centre row grows higher around the stems.
      if(terrace){
        for(const k of [-1,1]){
          if((j===0&&k>0)||(j===n-1&&k<0))continue;
          add('border',u,top,z+k*(1.04+.23*rand()),.69+.42*rand());
        }
        add('border',u,top,z+.54*rand()-.27,1.16+.61*rand());
      }else if(bench){
        for(const k of [-1,1])add('border',u,top,z+k*(.24+.29*rand()),.64+.45*rand());
      }else{
        add('border',u,top,z+.28*rand()-.14,.76+.56*rand());
      }
    }
    // Stagger high crowns along the cross streets. Keep the facing edge
    // and the central section of each wall clear, including pickup pads.
    if(curb){
      const sign=rand()<.5?-1:1;
      const kind=rand()<.52?'oak':'palm';
      // Lower the row by the open square to preserve the lower light and arch.
      const trim=kind==='oak'&&x>0&&x<125&&z<0&&z>-125?.60:1;
      add(kind,x+sign*1.86,top,z,trim*((kind==='oak'?1.02:.92)+.43*rand()));
    }
    if(bench)add('palm',x+.41*(rand()-.5),top,z,.82+.39*rand());
  }
  // The two counter bases reuse former planters. Relocate their occupants
  // to the outer rim of the nearby 11 m terraces after generating the
  // complete plan. Keep every other random position and tree unchanged.
  for(const {x,z,bar} of salons){
    const garden=z< -62.5?-86.5:-38.5;
    let leaf=0;
    for(const plant of rows){
      const [kind,px,y,pz]=plant;
      if(y!==1.543||Math.abs(px-(x-1.5))>2.5||Math.abs(pz-bar)>1.1)continue;
      plant[2]=1.122;
      if(kind==='palm'){
        plant[1]=86.5+(px-98.5);
        plant[3]=garden;
      }else{
        plant[1]=86.5+(Math.floor(leaf/2)-2.5)*1.76;
        plant[3]=garden+(leaf%2?1.502:-1.502);
        leaf++;
      }
    }
  }
  return rows;
}


// The UV range runs from the base to the tip even on the cheaper mesh.
// Fade the thin fibres smoothly as the leaves recede.
export const gardenVeins=`
  float rib=abs(leafUV.x-.5);
  float span=fwidth(leafUV.x)+fwidth(leafUV.y);
  float strand=cos(leafUV.x*85.+sin(leafUV.y*7.)*.58);
  float edge=1.-smoothstep(.01,.054+span,rib);
  float tip=smoothstep(.84,1.,leafUV.y);
  float fibre=(.069*strand+.23*edge+.09*cos(leafUV.x*18.+leafUV.y*4.))*(1.-smoothstep(.021,.12,span));
  pigment*=vec3(.86,.94,.89)*(1.+fibre);
  pigment+=pigment*vec3(.19,.04,.018)*tip;
`;

// Warm light leaks over the bronze lips, strongest beside the low corner
// lanterns. Dusk leaves also carry a little light through from the sky.
export const borderFill=`
  vec2 bed=abs(abs(pointM.xz-vec2(62.5,-62.5))-vec2(24.,24.));
  float trim=1.-smoothstep(1.45,2.2,bed.y);
  float corner=length(bed-vec2(4.85,1.23));
  float amber=(1.-smoothstep(5.4,6.8,bed.x))*trim;
  float wrap=.08+.24*abs(N.y);
  vec3 addLight=pigment*vec3(.31,.39,.84)*wrap;
  addLight+=pigment*vec3(1.,.548,.266)*amber*(.78/(1.+corner*corner)+.156*bed.y);
`;

export function shadeBorder(material,phase){
  material.customProgramCacheKey=()=>'planting-v1';
  material.onBeforeCompile=s=>{
    s.uniforms.borderPhase=phase;
    s.vertexShader='varying vec3 bedPoint;\nvarying vec2 bedUV;\n'+s.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      bedUV=uv;
      bedPoint=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
    `);
    s.fragmentShader='varying vec3 bedPoint;\nvarying vec2 bedUV;\nuniform float borderPhase;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      if(borderPhase<.5){
        outgoingLight+=diffuseColor.rgb*vec3(.263,.302,.36);
      }else{
        vec3 pointM=bedPoint;
        vec3 N=inverseTransformDirection(normal,viewMatrix);
        vec3 pigment=diffuseColor.rgb;
        ${borderFill}
        outgoingLight+=addLight;
      }
      #include <opaque_fragment>
    `);
    if(!material.alphaMap)s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      {
        vec2 leafUV=bedUV;
        vec3 pigment=diffuseColor.rgb;
        ${gardenVeins}
        diffuseColor.rgb=pigment;
      }
    `);
  };
}

// A single instanced clump carries two plant forms. The fine and distant
// meshes share root, silhouette, orientation, pigments and bent leaf paths.
export function borderPlants(diffuse,alpha,low=false,flowers=false){
  const rand=rng(58117);
  const blades={points:[],tints:[],uv:[],faces:[]},sprigs={points:[],tints:[],uv:[],faces:[]};
  function vertex(g,x,y,z,tint,gain,u,v){
    g.points.push(x,y,z);g.tints.push(tint.r*gain,tint.g*gain,tint.b*gain);g.uv.push(u,v);
    return g.points.length/3-1;
  }
  if(flowers){
    // Bougainvillea. Each fork ends in loose sprays rather than a single
    // tinted shell. Keeping the same fork positions at both distances
    // preserves the uneven outline above the top of the stone bed.
    const V=T.Vector3;
    function pt(g,v,color,light,u,y){return vertex(g,v.x,v.y,v.z,color,light,u,y)}
    function branch(root,end,color){
      const axis=end.clone().sub(root).normalize();
      const right=new V(-axis.z,0,axis.x).normalize().multiplyScalar(.012);
      const front=new V().crossVectors(axis,right);
      for(const direction of [right,front]){
        const n=pt(blades,root.clone().sub(direction),color,.44,.1,0);
        pt(blades,root.clone().add(direction),color,.56,.9,0);
        pt(blades,end.clone().addScaledVector(direction,.52),color,.86,.9,1);
        pt(blades,end.clone().addScaledVector(direction,-.52),color,1,.1,1);
        blades.faces.push(n,n+1,n+2,n,n+2,n+3);
      }
    }
    const wood=new T.Color(0x756149);
    for(let j=0;j<21;j++){
      const f=j/21,angle=j*2.39996,dir=new V(Math.cos(angle),0,Math.sin(angle));
      const radius=(.85-.58*f)*(.88+.32*rand());
      const foot=dir.clone().multiplyScalar(.05);
      foot.y=-.09;
      const knee=dir.clone().multiplyScalar(radius*.32);
      knee.y=.21+.38*f;
      const tip=dir.clone().multiplyScalar(radius);
      tip.y=.45+.78*f+.27*rand();
      branch(foot,knee,wood);branch(knee,tip,wood);
      for(let i=0;i<13;i++){
        const t=i/13,a=i*2.39996+angle;
        const root=knee.clone().lerp(tip,t);
        const lateral=new V(-Math.sin(a),.44-.87*rand(),Math.cos(a)).multiplyScalar((.075+.031*rand())*(low?1.3:1));
        const end=root.clone().add(new V(.245*Math.cos(a),.17+.3*rand(),.245*Math.sin(a)));
        if(low&&i%2)continue;
        const leaf=new T.Color(0x98cc91);
        const n=pt(sprigs,root.clone().sub(lateral),leaf,.32,.555,.363);
        pt(sprigs,root.clone().add(lateral),leaf,.35,.837,.363);
        pt(sprigs,end.clone().add(lateral),leaf,1,.837,.978);
        pt(sprigs,end.clone().sub(lateral),leaf,.84,.555,.978);
        sprigs.faces.push(n,n+1,n+2,n,n+2,n+3);
      }
      for(let i=0;i<9;i++){
        const a=angle+i*2.39996,rad=.074+.179*rand();
        const point=tip.clone().add(new V(rad*Math.cos(a),.29*rand(),rad*Math.sin(a)));
        const hue=new T.Color(0xa60645).lerp(new T.Color(0xfb4781),rand()**2);
        const fold=.057+.047*rand();
        if(low&&i%3)continue;
        branch(tip,point,wood);
        for(let k=0;k<3;k++){
          const az=a+2.094*k,side=new V(-Math.sin(az),0,Math.cos(az)),out=new V(Math.cos(az),.32+.24*k,Math.sin(az));
          const s=fold*(low?1.58:1);
          const mid=point.clone().addScaledVector(out,s*.69);
          mid.y+=s*.32;
          const n=pt(blades,point,hue,.38,.5,0);
          pt(blades,mid.clone().addScaledVector(side,-s*.43),hue,.83,0,.65);
          pt(blades,point.clone().addScaledVector(out,s*1.14),hue,.95,.5,1);
          pt(blades,mid.clone().addScaledVector(side,s*.51),hue,.72,1,.65);
          blades.faces.push(n,n+1,n+2,n,n+2,n+3);
        }
      }
    }
  }else{
    // V-shaped rosette. The older outer leaves bow towards the soil,
    // while the youngest leaves form a bright upright core.
    for(let j=0;j<24;j++){
      const f=j/24,angle=j*2.39996+rand()*.24,a=Math.cos(angle),b=Math.sin(angle);
      const reach=(.62-.54*f)*(.92+.28*rand()),high=.11+f*.74+.11*rand();
      const breadth=.029+.046*rand(),curl=rand()*.21-.087;
      const base=new T.Color(j<2?0x937037:0x286153).lerp(new T.Color(0x9cbb63),.09+rand()*.33+f*.19);
      if(low&&j%2)continue;
      const steps=low?3:6;
      for(let i=0;i<=steps;i++){
        const t=i/steps,travel=reach*(.09+.39*t+.52*t*t);
        const rise=high*t+.245*(1.-f*.61)*Math.sin(t*2.98)-.047;
        const width=breadth*(low?1.22:1)*(.04+Math.pow(Math.sin(t*3.133),.86));
        const bend=curl*t*t;
        for(let k=-1;k<=1;k++){
          const side=width*k+bend;
          const n=vertex(blades,-.12+a*travel-b*side,rise+Math.abs(k)*width*.31+side*curl,
            b*travel+a*side,base,(.12+.89*t)*(k<0?.81:k?1:.68),.5+k*.5,t);
          if(i&&k>-1)blades.faces.push(n-4,n-1,n,n-4,n,n-3);
        }
      }
    }
    // Use the leafy branch on the right of the existing atlas.
    // Restrict the UVs to exclude the unrelated opaque island at its foot.
    for(let j=0;j<34;j++){
      const angle=2.39996*j,a=Math.cos(angle),b=Math.sin(angle),f=rand();
      const reach=.59-.42*f+.18*rand(),high=.18+.63*f+.17*rand();
      const width=.113+.068*rand(),twist=rand()*2.7-1.35;
      const base=new T.Color(0x9dc39d).lerp(new T.Color(0xffe18f),rand());
      if(low&&j%2)continue;
      const steps=low?1:3;
      for(let i=0;i<=steps;i++){
        const t=i/steps,travel=reach*(.13+.87*t),lift=high*t+.16*Math.sin(t*3.07)-.025;
        const sway=twist*(.42+t*.51);
        for(const k of [-1,1]){
          const side=width*k*(low?1.3:1),offset=side*Math.cos(sway);
          const n=vertex(sprigs,.137+a*travel-b*offset,lift+side*Math.sin(sway),
            .027+b*travel+a*offset,base,.24+t*.755,.696+k*.141,.363+.615*t);
          if(i&&k===1)sprigs.faces.push(n-3,n-1,n,n-3,n,n-2);
        }
      }
    }
  }
  const mesh=(g,material)=>{
    const geo=new T.BufferGeometry();
    for(const [name,values,size] of [['position',g.points,3],['color',g.tints,3],['uv',g.uv,2]])
      geo.setAttribute(name,new T.Float32BufferAttribute(values,size));
    geo.setIndex(g.faces);geo.computeVertexNormals();
    return new T.Mesh(geo,material);
  };
  const surface={vertexColors:true,side:T.DoubleSide};
  return [mesh(blades,new T.MeshLambertMaterial(surface)),
    mesh(sprigs,new T.MeshLambertMaterial({...surface,map:diffuse,alphaMap:alpha,alphaTest:.31}))];
}
