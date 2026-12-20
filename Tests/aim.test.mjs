import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {gear,handling,player,aimStep,K} from '../Match/public/sim.mjs';
import {feel,aimView} from '../Match/public/handling.mjs';
import {PointerAim,mouseGain} from '../Match/public/pointer.mjs';

const load=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('the packaged aim timings and the Windows profile table cover the playable arsenal',()=>{
  const header=load('Source/Breakline/PortAim.h');
  const baked=JSON.parse(load('Content/City/PortSol.json'));
  const zoom=header.match(/ZoomDegrees\[\]=\{([0-9,]+)\}/)[1].split(',').map(Number);
  assert.deepEqual(zoom,gear.map((_,i)=>feel(i).zoom));
  assert.deepEqual(baked.handling.map(row=>row[0]),handling.map(row=>row[0]));
  assert.equal(gear.length,handling.length);
  assert.match(header,/Radians=\.00225;/);
  assert.match(load('Match/public/client.mjs'),/mouseGain\(game.me.gun,inputAds,Number\(\$\('sens'\)\.value\)\)/);
  for(const gun of gear.keys())for(const value of [.3,1,1.7])for(const blend of [0,.175,.5,1])
    assert.equal(mouseGain(gun,blend,value),.00225*value*(1-blend*(gun===8?.69:.35)))
});

test('local sensitivity follows aim edges between ticks without changing simulation ADS',()=>{
  for(const [gun,[ticks]] of handling.entries()){
    const p={...player(1,'test',0,0,0),gun,ads:.25},look=new PointerAim();
    const span=ticks*1000/60;
    const close=(v,t)=>assert(Math.abs(v-t)<1e-10,v+' vs '+t);
    close(look.sample(0,p,true),0);
    close(look.sample(span*.4,p,false),.4);
    p.ads=.99;
    close(look.sample(span*.5,p,true),.26);
    close(look.sample(span*.5,p,true),.26);
    close(look.sample(span*.49,p,true),.26);
    close(look.sample(span*.65,p,true),.41);
    close(look.sample(2*span,p,false),1);
    close(look.sample(3*span,p,false),0);
    assert.equal(p.ads,.99)
  }
});

test('focus loss, switch and blocked actions cannot retain stale pointer zoom',()=>{
  const p={...player(1,'test',0,0,0),gun:8},s=new PointerAim();
  for(const block of [{load:5},{preparing:true},{ammo:0},{tumble:{}},{down:20},{car:0}]){
    s.sample(0,p,true);
    assert.equal(s.sample(400,p,true),1);
    s.sample(410,{...p,...block},true);
    assert.equal(s.sample(750,{...p,...block},true),0);
    assert.equal(s.sample(760,p,true),0);
    assert.equal(s.sample(1200,p,true),1);
    assert.equal(s.sample(1210,{...p,gun:1},true),0);
    s.reset();
    assert.equal(s.sample(1300,{...p,gun:1},false),0);
    s.reset()
  }
});

test('pose and lens preserve the original 144 Hz response on every weapon and aspect scale',()=>{
  for(const gun of gear.keys())for(const wide of [1,1.23,1.36]){
    const zoom=feel(gun).zoom;
    let pose=.3,fov=62*wide;
    for(let i=0;i<180;i++){
      const target=i<60?1:i<74?.6:i<95?.8:0,speed=i<90?0:i<144?6.6:13;
      const v=aimView(pose,fov,target,zoom,speed,wide,1/144);
      pose+=(target-pose)*28/144;
      fov+=((74+Math.min(8,Math.max(0,(speed-5)*2))-zoom*pose)*wide-fov)*16/144;
      assert(Math.abs(v.pose-pose)<1e-12&&Math.abs(v.fov-fov)<1e-11)
    }
  }
});

test('a held prediction has the same pose and lens after any subdivision, including a delayed frame',()=>{
  for(const gun of gear.keys())for(const wide of [1,1.36]){
    const zoom=feel(gun).zoom;
    for(const hz of [24,30,60,90,120,144,165,240]){
      let state={pose:0,fov:74*wide};
      for(const [target,speed,span] of [[1,0,.1],[.35,6.6,.053],[.75,2,.017],[0,0,.091],[1,0,.08],[0,5,.05]]){
        const step=(v,s)=>aimView(v.pose,v.fov,target,zoom,speed,wide,s);
        assert.deepEqual(step(state,0),state);
        assert.deepEqual(step(state,-.01),state);
        const once=step(state,span);
        let left=span;
        while(left>0){
          const dt=Math.min(left,1/hz);
          state=step(state,dt);
          assert(state.pose>=0&&state.pose<=1);
          assert(state.fov>=(74-zoom)*wide-1e-9&&state.fov<=82*wide+1e-9);
          left-=dt
        }
        assert(Math.abs(state.pose-once.pose)<1e-12&&Math.abs(state.fov-once.fov)<1e-10)
      }
    }
    for(const target of [0,1]){
      let v={pose:1-target,fov:(74-zoom*(1-target))*wide};
      for(const dt of [.001,.005,.034,.058,.1,.1,.1,.1,.1,.1]){
        const next=aimView(v.pose,v.fov,target,zoom,0,wide,dt);
        assert(target?next.fov<=v.fov:next.fov>=v.fov);
        v=next
      }
      assert(Math.abs(v.fov-(74-zoom*target)*wide)<.001)
    }
  }
});

if(process.env.BREAKLINE_AIM_TEST)test('compiled Windows look, prediction, snapshot replay and perspective agree with browser aim steps',()=>{
  const result=spawnSync(process.env.BREAKLINE_AIM_TEST,[],{input:handling.map(([t],i)=>i+' '+t).join('\n')+'\n',encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  const rows=result.stdout.trim().split(/\r?\n/);
  assert.equal(rows.length,120*handling.length);
  const close=(a,b)=>assert(Math.abs(a-b)<1e-10,a+' differs from '+b);
  const list=gear.map((_,gun)=>({...player(1,'test',0,0,0),gun}));
  const gestures=gear.map(()=>({look:new PointerAim(),now:0,view:{pose:0,fov:74}}));
  for(const [index,row] of rows.entries()){
    const [gun,i,raw,replayed,gain,vertical,projection,pointer,scale,pose,fov]=row.split(' ').map(Number);
    assert.equal(index,gun*120+i-1);
    const p=list[gun];
    const aim=i<=20||(i>32&&i<=37)||(i>40&&i<=62)||i>=85;
    p.load=Number(i>=51&&i<60);
    const gesture=gestures[gun];
    gesture.now+=i*13%29+1;
    const expected=gesture.look.sample(gesture.now,{...p,down:Number(i===100)},aim);
    close(pointer,expected);
    close(scale,mouseGain(gun,expected,1));
    if(i===100)p.ads=0;
    else aimStep(p,aim?K.AIM:0);
    close(raw,p.ads);close(replayed,p.ads);
    close(gain,.00225*(1-p.ads*(gun===8?.69:.35)));
    close(vertical,74+(i%2?0:3.2)-p.ads*feel(gun).zoom);
    close(projection,vertical);
    gesture.view=aimView(gesture.view.pose,gesture.view.fov,p.ads,feel(gun).zoom,i%2?0:6.6,1,(i*13%29+1)*.001);
    close(pose,gesture.view.pose);close(fov,gesture.view.fov)
  }
});
