// Raised waterfront parcels outside the match. Local u increases from the
// existing sidewalk into the inlet. All structures stay on that side of
// the seawall. Both clients share the same contour, building and dock plan.
import * as T from './lib/three.js';
import {STONE,OFFICE,CURTAIN,VENT,ALLOY,LIGHT,GARDEN} from './facades.mjs';
import {eastChannels} from './east-bay.mjs';

// Block column, row, orientation, storeys, shore reach, offset along quay.
// Keep the lifeguard stations and open channel on the near bank.
const blocks=[
  [1,-3,1,8,9,3], [2,0,2,6,7,10], [2,-1,2,9,12,-6],
  [2,-2,2,14,16,1], [2,-3,1,7,5,-4], [2,-4,3,20,11,7],
  [3,-2,1,11,7,7], [3,-3,3,26,19,-4], [3,-4,1,15,12,-6],
  [3,-5,2,5,6,10], [4,-2,2,6,18,1], [4,-3,0,18,9,-9],
  [4,-4,1,8,12,-4], [4,-5,3,29,14,4], [4,-6,2,13,7,2],
  [5,-2,3,9,11,-7], [5,-4,1,19,17,6], [5,-5,1,11,5,-4],
  [5,-6,3,23,13,-2]
];

export function canalLots(){
  return blocks.map(([col,row,turn,floors,reach,offset],i)=>{
    const x=125*col+62.5,z=125*row+62.5,angle=turn*Math.PI/2;
    if(!eastChannels.some(b=>b.x===x&&b.z===z))throw Error('Unexpected waterfront address');
    return {x,z,w:89,d:89,h:5+3.4*floors,plans:[],canal:true,angle,
      c:Math.round(Math.cos(angle)),s:Math.round(Math.sin(angle)),i,floors,reach,offset}
  });
}

export function shoreLine(b,v){
  const n=(v-b.offset*.37)/42;
  const tide=b.reach-21*n*n+3.4*Math.sin(v*.114+b.i*2.1)+1.7*Math.sin(v*.19+b.i);
  // Round off the corners only beyond the foundation and its towpath.
  const clearance=-.8-.92*Math.max(0,Math.abs(v-b.offset*.5)-27);
  return .5*(tide+clearance+Math.hypot(tide-clearance,2.1))
}

// Reuse the city's photographed leaf cards, bark and wind response. Keep
// the quay clear at the gangway and leave a lawn between separate groups.
export function watersideTrees(){
  const trees=[];
  for(const b of canalLots()){
    let seed=b.i*387+7;
    const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    function add(u,v,species,scale){
      const x=b.x+b.c*u+b.s*v,z=b.z+b.c*v-b.s*u;
      trees.push([species,x,.43,z,rand()*6.28,scale])
    }
    const rows=b.i%3!==2?[-37,-31,-25,-19,-13,-7,7,14,20,26,32,37]:[-35,-29,-18,-11,-4,4,13,21,28,36];
    for(const base of rows){
      const v=base+rand()*2.4-1.2,edge=shoreLine(b,v);
      const u=edge-4.4-rand()*1.73;
      if(Math.abs(v-b.offset*.5)<28&&u< -2.6)continue;
      const palm=Math.abs(v)<12||rand()<.37;
      const scale=palm?.91+.55*rand():.66+.35*rand();
      add(u,v,palm?'palm':'oak',scale);
      if(Math.abs(v-b.offset*.5)>30&&rand()<.86){
        add(u-8-rand()*2,v-1,'oak',.92+rand()*.24);
        add(u-16,v+1.8,'palm',.98+.57*rand())
      }
    }
  }
  return trees
}

// The quay's tower, wing and podium share a section grid. Alternate a
// recessed stair spine, wing returns and hotel balconies across the bay.
function elevation(b){
  // Wide stepped wings, thin vertical frames and sheltered hotel courts.
  // Vary the profile along both streets so the grid of plots isn't repeated
  // in the skyline. The lift side is continuous through every setback.
  const k=[0,2,1,3,0,4,2,1,3,0,2,1,0,3,2,3,4,0,1][b.i];
  const side=b.i%2?-1:1,steps=k===0||k===3;
  const depth=[21,17,19,22,15][k],width=[36,26,31,32,24][k];
  const upper=Math.max(2,Math.floor(b.floors*[.45,.58,.25,.29,.38][k]));
  const v=b.offset*.75,w=uWing(k),wingWidth=[42,34,40,43,37][k];
  const back=-40.5,edge=v+side*width*.5;
  const cuts=steps&&b.floors>6?[b.floors-4,b.floors-2,b.floors]:
    steps||k===1?[b.floors-2,b.floors]:[b.floors];
  const tiers=cuts.map((last,j)=>{
    const a=depth-j*(steps?2:1),l=width-j*(steps?5.8:8.2);
    return {first:cuts[j-1]??0,last,u:back+a*.5,v:edge-side*l*.5,depth:a,width:l}
  });
  return {k,side,upper,v,w,wingWidth,tiers,edge,height:5+3.4*b.floors}
}
function uWing(k){return [-13.5,-14.6,-15.25,-13.5,-14.1][k]}

export function residences(b,put,distant=false){
  const {angle,c,s}=b;
  const {k,side,wingWidth,upper,v,w,height,tiers,edge}=elevation(b);
  const finish=[0xf1ede3,0xe8decd,0xf5f2e9,0xf3eee4,0xd4d3c9][k];
  const accent=[0xbeb6a7,0xb49a79,0xd18c6b,0xc1b7a1,0x44636c][k];
  const glass=[0x435963,0x406868,0x49575f,0x3b515b,0x486779][k];
  const deck=3.4*upper;
  function panel(a,y,t,d,h,l,color,style=STONE){
    put(a*c+t*s,y,t*c-a*s,d,h,l,color,style,angle)
  }
  // Open a continuous row of shopfronts between the stone plinth and
  // transfer slab. The deep overhang stays when the mullions stream out.
  // Tie the plinth into the rear sidewalk's retaining beam below grade.
  panel(-25.1,.32,v*.5,39.2,1.12,50.5,accent);
  panel(-24.7,2.54,v*.5,38.07,3.46,49.16,0x304951,CURTAIN);
  panel(-24.7,4.67,v*.5,39.4,.89,51.9,finish);
  if(!distant){
    for(let j=-4;j<=4;j++)if(j!==0)
      panel(-24.7,2.54,v*.5+j*6.04,39.11,3.5,.86,finish);
    for(const u of [-39,-31,-23,-15,-7])
      panel(u,2.54,v*.5,1.48,3.48,50.79,finish)
  }
  // Recess the window planes between continuous piers. The sill courses
  // and piers wrap around to the street side of each stack.
  function rooms(u,z,d,l,first,last,bays,wing){
    const rise=(last-first)*3.4,start=5+first*3.4;
    const y=start+rise*.5,top=start+rise;
    panel(u,y,z,d,rise,l,glass,k===4?CURTAIN:OFFICE);
    const lip=k===4?.88:1.94;
    panel(u,top+.11,z,d+lip,.58,l+lip,finish);
    if(k===1||k===4){
      panel(u,y,z+side*(l*.5-1.83),d+1.01,rise,2.76,accent,ALLOY);
      panel(u,y,z-side*(l*.5-1.16),d+.96,rise,1.33,finish);
      if(!wing&&k===4)panel(u,y,z+.19*l*side,d+1.76,rise,1.81,finish);
    }else{
      // Wide piers leave dark doubled bays paired on either side of the
      // central lift wall. The higher terrace steps have narrower spans.
      for(let j=0;j<=bays;j++){
        if((!j&&!wing)||(distant&&j<bays&&j%2))continue;
        const wall=j===bays?1.34:j===0?1.05:k===3?1.47:1.24;
        panel(u,y,z+side*(.5-j/bays)*(l-2.21),d+(j===bays?1.75:.82),rise,wall,finish);
      }
      for(let f=first+1;f<last;f++){
        if(distant&&!wing&&f%2)continue;
        panel(u,5+3.4*f+.13,z,d+1.19,.81,l+.92,finish)
      }
      if(!distant)for(const a of [-.31,0,.31])
        panel(u+a*d,y,z,.98,rise,l+1.01,finish)
    }
  }
  rooms(w,v*.5,10.3,wingWidth,0,upper,6,true);
  for(const t of tiers)rooms(t.u,t.v,t.depth,t.width,t.first,t.last,Math.round(t.width/5),false);
  const crown=tiers.at(-1),mast=k===1||k===4;
  if(!mast){
    const h=k===2?3.41:.91,d=tiers[0].depth;
    panel(tiers[0].u,(height+h+5)*.5,edge-side*2.75,d+1.48,height+h-5,4.3,finish);
    panel(tiers[0].u,(height+h+5)*.5,edge-side*2.64,d+1.67,height+h-5,.94,accent)
  }
  const cx=crown.u-1.5,cz=crown.v+side*2.34;
  const roofRise=k===1?5.14:k===4?3.41:2.19;
  panel(cx,height+roofRise*.5,cz,crown.depth*.58,roofRise,crown.width*.52,
    mast?glass:accent,mast?CURTAIN:VENT);
  panel(cx,height+roofRise,cz,crown.depth*.58+.76,.46,crown.width*.52+.74,finish);
  if(k===4){
    panel(cx,height+roofRise+3.12,cz,.36,6.27,.36,0x566a73,ALLOY);
    panel(cx,height+roofRise+6.22,cz,.78,.58,.78,0xfd6d55,LIGHT)
  }
  if(!distant){
    panel(w+3.92,5.69+deck,v*.5,1.69,.93,wingWidth-1,0x496834,GARDEN);
    panel(cx+1.54,height+roofRise+.58,cz,2.43,1.02,4.21,0x879083,VENT)
  }
  if(b.floors>17)panel(crown.u,height,crown.v,crown.depth+2.16,.19,crown.width+2.16,0xffdf9d,LIGHT)
}

// One low draw-cost section. Physical limestone courses and shaded
// coping around a green terrace, with gangways and paired moorings.
export function canalShore(){
  const p=[],uv=[],colors=[],index=[],shade=new T.Color();
  for(const b of canalLots()){
    const {s,c,i}=b;
    let state=7827+i*953;
    const r=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
    function vertex([u,y,v],col,light=1,x=0,t=0){
      p.push(b.x+c*u+s*v,y,b.z+c*v-s*u);
      shade.setHex(col).multiplyScalar(light);
      colors.push(shade.r,shade.g,shade.b);
      uv.push(x,t);
    }
    function quad(a,d,e,f,col,tint=1,grain=false){
      const n=p.length/3,k=grain?40:col===0x628144?-10:0;
      vertex(a,col,tint,k,0);vertex(d,col,tint,k,1);
      vertex(e,col,tint,k+2,1);vertex(f,col,tint,k+2,0);
      index.push(n,n+1,n+2,n,n+2,n+3);
    }
    function box(u,y,v,w,h,d,col,grain=false){
      const x=u-w*.5,X=u+w*.5,z=v-d*.5,Z=v+d*.5,Y=y+h;
      const top=[[x,Y,z],[x,Y,Z],[X,Y,Z],[X,Y,z]];
      quad(...top,col,1,grain);
      for(let j=0;j<4;j++){
        const a=top[j],d=top[(j+1)%4];
        quad([a[0],y,a[2]],[d[0],y,d[2]],d,a,col,j%2?.71:.84,grain)
      }
    }
    const segments=19;
    for(let j=0;j<segments;j++){
      const a=89*j/segments-44.5,d=89*(j+1)/segments-44.5;
      const l=shoreLine(b,a),m=shoreLine(b,d);
      function band(k,q,y,h,col,tint){
        quad([l+k,y,a],[m+k,y,d],[m+q,h,d],[l+q,h,a],col,tint)
      }
      quad([-44.5,.52,a],[-44.5,.52,d],[m-3,.52,d],[l-3,.52,a],0x628144,.79+.12*r());
      band(-3,-.3,.52,.53,0xd2c4aa,.85);
      band(-.3,.21,.65,.65,0xe8decc,1);
      band(.21,.21,.65,.24,0xcac0a8,.73);
      band(.01,.01,.24,-2.8,0x867f70,.64);
      band(-.3,-.3,.53,.65,0xbdb198,.8);
    }
    for(const v of [-44.5,44.5]){
      const x=shoreLine(b,v);
      quad([-44.5,-2.6,v],[-44.5,.54,v],[x,.54,v],[x,-2.6,v],0x928772,.71);
    }
    // Guard walls wrap the recess of each balcony. Set the handrail
    // back from the slab edge so the two read separately from above.
    const f=elevation(b),stone=0xede7d8,trim=0xbab4a5;
    const loft=f.w+5.15;
    function balcony(wall,y,a,d,projection){
      const far=wall+projection,l=far-.16;
      quad([wall,y,a],[wall,y,d],[far,y,d],[far,y,a],trim);
      quad([far,y-.39,a],[far,y,a],[far,y,d],[far,y-.39,d],stone);
      const guard=f.k===1?0x51686d:0x415760;
      quad([l,y,a],[l,y+.87,a],[l,y+.87,d],[l,y,d],guard,.78);
      quad([l,y+.87,a],[l,y+1.01,a],[l,y+1.01,d],[l,y+.87,d],stone)
    }
    // Broad apartment gallery above the entry. The tower galleries are
    // shorter to leave a band of recessed windows beside the lift.
    const wingRadius=f.wingWidth*.5-1.28;
    for(let n=1;n<f.upper;n++){
      balcony(loft-.21,5.67+3.4*n,f.v*.5-wingRadius,f.v*.5+wingRadius,2.08)
    }
    if(f.k!==4)for(const t of f.tiers){
      const length=t.width*(f.k===1?.79:.48),mid=t.v-f.side*(t.width*.5-length*.5-1.31);
      const wall=t.u+t.depth*.5;
      for(let n=t.first+1;n<t.last;n++){
        if(n<f.upper&&wall+1.74>f.w-5.15)continue;
        balcony(wall-.19,5.65+n*3.4,mid-length*.5,mid+length*.5,1.93)
      }
      if(f.k===0||f.k===3){
        const ledge=t.v-f.side*(t.width*.5-.66);
        box(t.u+.43,5.36+t.last*3.4,ledge,t.depth*.86,.86,1.37,0x546746)
      }
    }
    // Leave the main canopy open along the central path to the dock.
    const roof=5.35+f.upper*3.4;
    if(i<11){
      const t=f.v*.5-f.side*(5+f.k),length=8.2+f.k*1.23;
      box(loft-3.8,roof,t,4.2,.28,length,0x987155,true);
      for(const a of [-1,1].map(s=>s*(length*.5-.5))){
        box(loft-5.4,roof,t+a,.16,2.92,.2,trim);
        box(loft-2.14,roof,t+a,.16,2.92,.2,trim)
      }
      box(loft-3.8,roof+2.9,t,4.43,.22,length+.14,f.k===3?0x759197:0xc5af86,true);
      for(const j of [-4.53,-1.68,1.68,4.53])box(-4.93,.46,j,.41,3.95,.23,trim);
      box(-4.61,3.93,0,3.68,.31,10.2,0xd7c5a9);
    }
    const apron=shoreLine(b,0)-.6;
    quad([-5.45,.56,-1.42],[-5.45,.56,1.42],[apron,.56,1.42],[apron,.56,-1.42],0xcbb599,true);
    // Stagger docks between the inlets.
    if(i%3===2)continue;
    const neck=shoreLine(b,0)-1.2,tip=neck+19;
    box((tip+neck)/2,.51,0,19,.29,1.75,0xb59779,true);
    for(const side of [-1,1]){
      box(tip-1,.54,side*5,1.58,.26,9,0xc6ac8d,true);
      for(const v of [1,5,9])box(tip-1,-2.37,side*v,.33,3.53,.33,0x56463a,true);
      // A stepped deck line, raked windshield, cabin top and contrasting
      // gunwale. Vary beam, length and engine count at adjacent berths.
      const t=side*4.84,x=tip-7.13,long=(side>0)===(i%2===0);
      const length=long?4.74:3.52,beam=long?1.51:1.26;
      const hull=[0x31506a,0xe1e0d8,0x41686c,0xf6f2e5,0x973d2c][(i+side+5)%5];
      const sheer=[[-1,-.94],[-.1,-1],[.47,-.9],[.82,-.55],[1,0],[.82,.55],[.47,.9],[-.1,1],[-1,.94]];
      function ring(y,width,extent){
        return sheer.map(([a,l])=>[x+length*a*extent,y+.32*Math.max(0,a)**2,t+l*beam*width])
      }
      const keel=ring(-1.33,.66,.88),trimLine=ring(.24,.985,.997),rim=ring(.41,1,1),gunwale=ring(.5,1,1);
      for(const [a,d,color] of [[keel,trimLine,hull],[trimLine,rim,0xf4f1e8],[rim,gunwale,0x4b524d]]){
        const start=p.length/3;
        for(let j=0;j<9;j++){
          vertex(a[j],color,.73);vertex(d[j],color,.89);
          const q=start+2*j,h=start+(2*j+2)%18;
          index.push(q,q+1,h+1,q,h+1,h)
        }
      }
      const start=p.length/3;
      vertex([x,.53,t],0xcaa884);
      gunwale.forEach((pt,k)=>{
        vertex(pt,0xefdfcd);
        index.push(start,start+1+(k+1)%9,start+1+k)
      });
      const cabin=x-.38;
      const canopy=long?3.51:2.54;
      const height=long?1.57:1.26;
      for(const a of [-1,1]){
        const edge=t+a*beam*.68;
        quad([cabin-canopy*.61,.49,edge],[cabin-canopy*.46,height,edge],
          [cabin+.41*canopy,height,edge],[cabin+.66*canopy,.53,edge],0x1e3742)
      }
      for(const a of [-1,1]){
        const low=cabin+(a<0?-.61:.66)*canopy,top=cabin+(a<0?-.46:.41)*canopy;
        const r=beam*.68;
        quad([low,.49,t-r],[low,.49,t+r],[top,height,t+r],[top,height,t-r],0x314958)
      }
      box(cabin,height-.05,t,canopy*1.05,.18,beam*1.54,0xf5f0df);
      box(x-length-.18,-.69,t,.62,1.29,.94,0x292f38);
      if(long){
        box(cabin-.98,height,t,.092,1.63,.09,0xe0d6c1);
        box(cabin-.98,height+1.51,t,.34,.18,.61,0xf7f3e8)
      }
    }
  }
  const g=new T.BufferGeometry();
  for(const [name,array,n] of [['position',p,3],['color',colors,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(array,n));
  g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();
  return [['strandClub',g]];
}
