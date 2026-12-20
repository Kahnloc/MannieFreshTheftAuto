import * as T from './lib/three.js';
import {mergeGeometries} from './lib/BufferGeometryUtils.js';

// A small excursion launch on a continuous circuit outside the buoy line.
// Metres, forward +Z. The water surface follows the same arc in both engines.
export function course(t){
  const heading=.115*(t-15)-.59;
  return {x:12-67*Math.cos(heading),z:1371+67*Math.sin(heading),
    y:-.32+.071*Math.sin(2.3*t),heading}
}
export function launchMesh(){
  const parts=[],pearl=0xdfe3dd,ink=0x16252c,trim=0x99a7a5,
    blue=0x163549,glass=0x174559,leather=0xc19a6c;
  function part(g,tone){
    const n=g.attributes.position.count,a=new Float32Array(n*3),c=new T.Color(tone);
    for(let i=0;i<n;i++)c.toArray(a,3*i);
    if(!g.index)g.setIndex(Array.from({length:n},(_,i)=>i));
    g.setAttribute('color',new T.BufferAttribute(a,3));parts.push(g);
  }
  function box(x,y,z,w,h,d,tone,tilt=0){
    part(new T.BoxGeometry(w,h,d).rotateX(tilt).translate(x,y,z),tone)
  }
  function rail(from,to,r=.039,tone=trim){
    const a=new T.Vector3(...from),b=new T.Vector3(...to),delta=b.clone().sub(a);
    const section=new T.CylinderGeometry(r,r,delta.length(),7);
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
    part(section.applyQuaternion(q).translate(...a.lerp(b,.5).toArray()),tone)
  }
  // V sections tighten towards the bow. Keep chine, boot stripe, sheer,
  // rub rail and recessed deck separate so they catch different highlights.
  const sections=[[-6.3,1.6],[-5.5,1.89],[-2,2.04],[.9,2.06],[2.4,1.94],
    [3.7,1.72],[4.7,1.4],[5.6,.94],[6.3,.42],[6.67,.055]];
  const at=(i,s,r,y)=>[s*r*sections[i][1],y+.49*(i/9)**3,sections[i][0]];
  function strip(a,b,c,d,tone){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...d],3));
    g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,0,1,1,1],2));
    g.setIndex([0,1,2,2,1,3]);g.computeVertexNormals();part(g,tone)
  }
  for(const s of [-1,1]){
    const bands=[[0,-1.01],[.81,-.29],[.89,.14],[.91,.24],[1,.92],[1.018,.99],[1,1.13],[.924,1.13],[.92,.95],[0,.95]];
    const finishes=[ink,ink,pearl,blue,trim,pearl,pearl,leather,0x9b724d];
    for(let i=0;i<sections.length-1;i++){
      for(let j=0;j<bands.length-1;j++){
        const v=k=>at(k,s,...bands[j]),w=k=>at(k,s,...bands[j+1]);
        const a=s>0?i+1:i,b=s>0?i:i+1;
        strip(v(a),v(b),w(a),w(b),finishes[j])
      }
      if(i>=2){
        rail(at(i,s,.94,1.13),at(i,s,.94,1.66));
        rail(at(i,s,.94,1.66),at(i+1,s,.94,1.66))
      }
    }
    for(const z of [-3.9,-2.1,-.3,1.5])box(s*1.97,.72,z,.06,.23,1.19,ink);
    for(const z of [-3.83,-1.3,.43])rail([s*1.55,1.1,z],[s*1.43,3.16,z-.36],.082,pearl);
    strip([s*1.54,1.68,-2.1],[s*1.54,1.68,1.37],[s*1.43,3,-2.1],[s*1.43,3,.09],glass);
    box(s*1.39,1.47,-.24,.4,.95,4.23,pearl);
    box(s*.94,1.28,-4.91,1.22,.7,.88,leather);
    box(s*.94,1.61,-5.32,1.23,.8,.23,pearl);
    box(s*.93,.63,-6.54,.68,1.34,.96,ink,-.12);
    box(s*.93,1.31,-6.6,.7,.1,.9,trim,-.12)
  }
  box(0,.1,-6.28,3.26,2.01,.115,blue);
  box(0,1.44,.48,2.93,.98,3.24,pearl);
  strip([-1.54,1.67,1.39],[1.54,1.67,1.39],[-1.43,3,.09],[1.43,3,.09],glass);
  for(const s of [-1,0,1])rail([s*1.54,1.67,1.39],[s*1.43,3,.09],.052,trim);
  box(0,3.04,-1.96,3.26,.19,4.72,pearl);
  box(0,3.16,-1.97,3.1,.068,4.57,trim);
  for(const x of [-.59,.59])box(x,1.22,3.27,1.08,.34,2.33,pearl);
  rail([0,3.22,-2.54],[0,3.97,-2.81],.121,pearl);
  rail([0,3.96,-2.81],[0,5.25,-3.22],.034,ink);
  box(0,3.94,-2.81,1.42,.21,.34,pearl);
  return mergeGeometries(parts)
}
