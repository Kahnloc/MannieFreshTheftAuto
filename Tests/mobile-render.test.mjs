import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mobileRatio,MobileResolution,webkitViewport} from '../Match/public/mobile-render.mjs';
test('Apple touch keeps a single backing store while rotating and varying quality',()=>{
  const canvas={style:{},dataset:{}},allocations=[];
  let viewport,scissor;
  const resize=webkitViewport({
    getContext:()=>({MAX_RENDERBUFFER_SIZE:1,MAX_VIEWPORT_DIMS:2,getParameter:k=>k===1?4096:[4096,4096]}),
    setDrawingBufferSize:(...args)=>allocations.push(args),
    setViewport:(...args)=>viewport=args,setScissor:(...args)=>scissor=args,
    setScissorTest:value=>assert.equal(value,true)
  },canvas);
  for(const [w,h] of [[844,390],[390,844],[844,390]])for(const mode of ['auto','fast','ultra','high']){
    const ratio=mobileRatio(mode,w,h,2.5);
    assert.equal(resize(w,h,ratio,2.5),h>w);
    assert.deepEqual(allocations,[[2110,975,1]]);
    assert.deepEqual(viewport,[0,0,Math.floor(844*ratio),Math.floor(390*ratio)]);
    assert.deepEqual(scissor,viewport);
    assert.equal(+canvas.dataset.renderWidth,Math.floor(w*ratio));
    assert.equal(+canvas.dataset.renderHeight,Math.floor(h*ratio));
    assert.equal(canvas.style.transform,h>w?'translateX(390px) rotate(-90deg)':'none');
    assert(Math.abs(parseFloat(canvas.style.width)*viewport[2]/2110-844)<.001);
    assert(Math.abs(parseFloat(canvas.style.height)*viewport[3]/975-390)<.001)
  }
});

test('unfolded and cover displays have distinct render budgets and a sharp default',()=>{
  for(const [w,h] of [[796,729],[729,796],[842,367],[390,738],[915,412]]){
    const dim=(mode,dpr=2.5)=>mobileRatio(mode,w,h,dpr);
    assert(dim('auto')>1.6);
    assert(dim('auto')>dim('fast'));
    assert(dim('ultra')>dim('high')&&dim('high')>dim('auto'));
    assert.equal(dim('auto',1),1);
    assert.equal(dim('auto'),mobileRatio('auto',h,w,2.5));
  }
  for(const [mode,cap] of Object.entries({fast:720000,auto:1760000,high:2180000,ultra:3250000})){
    const ratio=mobileRatio(mode,2400,1600,4);
    assert(2400*1600*ratio*ratio<=cap+1);
  }
});

test('auto ignores isolated stalls, backs off sustained load and recovers gradually',()=>{
  const auto=new MobileResolution();
  function run(count,fps){
    let changes=0;
    for(let i=0;i<count;i++)if(auto.sample(1/fps))changes++;
    return changes
  }
  assert.equal(run(120,60),0);
  auto.sample(.10);
  assert.equal(run(90,60),0);
  assert.equal(run(46,30),0);
  auto.sample(1.7);
  assert.equal(run(55,30),0);
  assert.equal(run(40,30),1);
  assert.equal(auto.level,2);
  assert.equal(run(1000,30),2);
  assert.equal(auto.level,0);
  assert.equal(run(600,48),0);
  assert.equal(run(255,60),0);
  assert.equal(run(105,60),1);
  assert.equal(run(2500,60),3);
  assert.equal(auto.level,4);
});
