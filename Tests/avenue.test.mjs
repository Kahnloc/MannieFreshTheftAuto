import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {city} from '../Match/public/city.mjs';
import {avenuePalms,gallery} from '../Match/public/avenue-plan.mjs';
import {avenueGlints,lightAvenuePalms,palmFill} from '../Match/public/avenue-light.mjs';
import {galleryFront} from '../Match/public/tideline.mjs';
import {datePalm,treeCards} from '../Match/public/grove.mjs';
import {ShaderLib} from '../Match/public/lib/three.js';

test('Avenue lights follow the eight trunks, away from spawns, supplies and doors',()=>{
  const w=city(true),server=city(false);
  const baked=JSON.parse(fs.readFileSync('Content/City/PortSol.json'));
  assert.deepEqual(server.solids,w.solids);
  for(const [x,z,h,a] of avenuePalms){
    assert(avenueGlints.includes('vec2('+x+','+z+')'),'move the reflection source with its tree');
    assert(baked.palms.some(([u,v])=>x===u&&z===v));
    for(const [u,v] of [...w.spawns,...w.items,...w.pads,...w.refills])assert(Math.hypot(x-u,z-v)>5);
    for(const v of w.venues)for(const d of v.doors)assert(Math.hypot(x-d.x,z-d.z)>4);
    const s=h/9,lean=.172*Math.sin(1.45*.458/s)*s;
    const u=x+lean*Math.cos(a),v=z-lean*Math.sin(a);
    const colliders=w.solids.filter(b=>b.b===0&&b.l<u&&b.r>u&&b.t<v&&b.f>v);
    assert.equal(colliders.length,1);
    const b=colliders[0];
    assert(Math.abs(b.r-b.l-.44*s)<.00001&&Math.abs((b.f+b.t)/2-v)<.00001);
    assert(baked.solids.some(c=>Math.abs(c.l-b.l)<.0001&&Math.abs(c.t-b.t)<.0001));
  }
});

test('Gallery glazing stays above the shop and follows both rounded returns at both detail levels',()=>{
  const {wall:x,z,half:h,radius:r,bottom,top}=gallery;
  const totals=[];
  for(const mobile of [true,false]){
    let fixtures=0,triangles=0,glass=0;
    const levels=new Set(),batches=new Set();
    galleryFront({
      add(g,key,c,u,y,v,w,l){
        batches.add(key);
        triangles+=(g.index?.count??g.attributes.position.count)/3;
        if(key==='lamp'&&y<bottom){
          assert(y<.09);
          fixtures++;
        }
        if(key!=='officeGlass')return;
        glass++;
        levels.add(y);
        assert(y-l/2>=bottom&&y+l/2<=top);
        const dist=Math.hypot(u-x,Math.max(0,Math.abs(v-z)-h));
        assert(Math.abs(dist-r+.06)<1e-5);
      },
      box(key,c,u,y,v,w,l){
        batches.add(key);triangles+=12;
        assert(y-l/2>=bottom-.001&&y+l/2<=top+.001)
      }
    },mobile);
    assert.equal(fixtures,2*avenuePalms.length);
    assert.equal(glass,3*(mobile?14:20));assert.equal(levels.size,3);
    assert.deepEqual(batches,new Set(['fitout','metal','lamp','joinery','officeGlass']));
    totals.push(triangles);
  }
  assert(totals[0]<totals[1]&&totals[1]<30000);
});

test('Palm shading follows the current sky on both trunk and crown instances',()=>{
  const phase={value:0},meshes=datePalm(null);
  lightAvenuePalms(meshes,phase);
  for(const [i,mesh] of meshes.entries()){
    const s={...ShaderLib[i?'lambert':'standard'],uniforms:{}};
    mesh.material.onBeforeCompile(s);
    assert.equal(s.uniforms.avenuePhase,phase);
    assert(s.fragmentShader.includes(palmFill));
    assert(s.fragmentShader.includes('float leaves='+i+'.;'));
    assert(s.vertexShader.includes('modelMatrix*instanceMatrix'));
  }
});

test('Distant palms follow the same live sky after the daylight card bake',()=>{
  const phase={value:0},previous={};
  let target=previous,alpha=.75,bakes=0;
  const renderer={
    getRenderTarget:()=>target,setRenderTarget:t=>{target=t},
    getClearAlpha:()=>alpha,setClearAlpha:a=>{alpha=a},
    render(stage,eye){
      assert.notEqual(target,previous);assert.equal(alpha,0);
      assert(eye.isOrthographicCamera&&stage.children.length>=4);
      bakes++;
    }
  };
  const mesh=treeCards(renderer,datePalm(null),8,12,phase);
  assert.equal(target,previous);assert.equal(alpha,.75);
  const s={...ShaderLib.basic,uniforms:{}};
  mesh.material.onBeforeCompile(s);
  assert.equal(s.uniforms.treeSky,phase);
  assert(s.vertexShader.includes('treePosition=cardPosition'));
  assert(s.fragmentShader.includes('mix(dusk,moon,night)'));
  phase.value=2;
  assert.equal(s.uniforms.treeSky.value,2);assert.equal(bakes,1);
});
