import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import WebSocket from '../Match/vendor/ws/index.js';
import {host} from '../Match/server.mjs';

const domain='breakline-test.trycloudflare.com',origin='https://'+domain;
function request(s,path,headers={},method='GET'){
  return new Promise((resolve,reject)=>{
    http.request({host:'127.0.0.1',port:s.port,path,method,headers:{host:domain,...headers}},res=>{
      const bytes=[];
      res.on('data',b=>bytes.push(b));
      res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(bytes)}));
    }).on('error',reject).end();
  })
}
async function open(t){
  const s=await host({online:true,port:0,bots:0});
  t.after(()=>s.close());
  s.setOnlineOrigin(origin);
  return s;
}
async function authorize(s){
  const res=await request(s,'/invite',{origin,authorization:'Bearer '+s.room},'POST');
  assert.equal(res.status,204);
  const cookie=res.headers['set-cookie'][0];
  assert.match(cookie,/Path=\/; Secure; HttpOnly; SameSite=Strict/);
  return cookie.split(';')[0];
}
test('internet host is loopback only and has a fresh 128-bit invite per match',async t=>{
  const a=await open(t),b=await open(t);
  assert.match(a.room,/^[0-9a-f]{32}$/);
  assert.notEqual(a.room,b.room);
  assert.equal(a.invite,origin+'/#'+a.room);
  assert.throws(()=>a.setOnlineOrigin('https://other.trycloudflare.com'));
  await assert.rejects(host({port:0,online:true,bind:'0.0.0.0'}),/loopback/);
  const local={host:'127.0.0.1:'+a.port};
  assert.equal((await request(a,'/friend-link',local)).status,404);
  const authorized={...local,authorization:'Bearer '+a.room};
  assert.equal((await request(a,'/friend-link',authorized)).body.toString(),a.invite);
  assert.equal((await request(a,'/friend-link',{...authorized,'cf-ray':'untrusted'})).status,404);
});
test('guests need the complete invite before loading game files',async t=>{
  const s=await open(t),welcome=await request(s,'/');
  assert.equal(welcome.status,200);
  assert(!welcome.body.includes(s.room));
  assert.match(welcome.headers['cache-control'],/no-store/);
  assert.equal((await request(s,'/art/motor10.glb')).status,403);
  assert.equal((await request(s,'/invite',{origin,authorization:'Bearer wrong'},'POST')).status,403);
  assert.equal((await request(s,'/invite',{origin:'https://example.org',authorization:'Bearer '+s.room},'POST')).status,403);
  const cookie=await authorize(s);
  const page=await request(s,'/',{cookie});
  assert(page.body.includes('id="entry"'));
  const asset=await request(s,'/client.mjs',{cookie,'accept-encoding':'gzip'});
  assert.equal(asset.headers['content-encoding'],'gzip');
  assert.match(asset.headers['cache-control'],/private/);
  assert.equal((await request(s,'/server.mjs',{cookie})).status,404);
  assert.equal((await request(s,'/friend-link',{cookie})).status,404);
  assert.equal((await request(s,'/client.mjs',{cookie,host:'example.com'})).status,404);
});
test('only authenticated WebSockets from the invite origin receive match state',async t=>{
  const s=await open(t),cookie=await authorize(s);
  const connect=(from,pass)=>new WebSocket('ws://127.0.0.1:'+s.port+'/play',{origin:from,headers:{host:domain,cookie:pass}});
  for(const [from,pass] of [[origin,''],['https://example.org',cookie]]){
    await new Promise((resolve,reject)=>{
      const client=connect(from,pass);
      client.on('error',e=>/Unexpected server response: 401/.test(e.message)?resolve():reject(e));
      client.on('open',()=>reject(new Error('unexpected upgrade')));
    });
  }
  const client=connect(origin,cookie);
  t.after(()=>client.terminate());
  const first=await new Promise((resolve,reject)=>{
    client.once('open',()=>client.send(JSON.stringify({type:'join',version:1,room:s.room,name:'Guest'})));
    client.once('message',b=>resolve(JSON.parse(b)));
    client.once('error',reject);
  });
  assert.equal(first.invite,s.invite);
  assert.equal(s.game.people.size,1);
});
