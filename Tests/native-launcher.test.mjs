import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gameArgs} from '../Tools/Native.mjs';
import {launchHost} from '../Match/server.mjs';

test('native launcher uses a live local room and accepts all five loadouts',async()=>{
  const room=await launchHost({port:0,bots:6});
  try{
    for(let i=0;i<5;i++){
      assert.deepEqual(gameArgs(room.url,'Test Player!',String(i)),[
        '-MatchHost=127.0.0.1:'+room.port,'-Room='+room.room,'-Runner=TestPlayer','-Special='+i
      ]);
    }
    assert.deepEqual(gameArgs(room.url,'','').slice(-2),['-Runner=Runner','-Special=3']);
  }finally{room.close()}
});

test('native launcher rejects incomplete room links and shell arguments',()=>{
  for(const s of ['http://localhost:0/#123456789abc','http://localhost:7777/','http://localhost:7777/#123456789abc -foo','http://localhost:79000/#123456789abc','file:///c:/xyz']){
    assert.throws(()=>gameArgs(s,'Player','1'),/friend link/);
  }
});
