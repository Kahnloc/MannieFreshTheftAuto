import http from 'node:http';
import {performance} from 'node:perf_hooks';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
import {spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {gzip} from 'node:zlib';
import {onlineAccess} from './invites.mjs';
import ws from './vendor/ws/index.js';
import {Match} from './game.mjs';
import {clamp,fleet} from './public/city.mjs';
import {K} from './public/sim.mjs';
const root=fileURLToPath(new URL('public/',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.bin':'application/octet-stream','.jpg':'image/jpeg','.hdr':'image/vnd.radiance','.txt':'text/plain','.ttf':'font/ttf','.svg':'image/svg+xml'};
const defaultBots=6;
const compress=promisify(gzip);
// Keep action edges in order. When multiple frames arrive together, don't
// spend the rest of a match playing a backlog of identical held controls.
export function enqueueInput(q,input){
  if(q.length>=3){
    const repeated=q.findIndex((c,i)=>i>0&&c.k===q[i-1].k);
    if(repeated!==-1)q.splice(repeated-1,1);
    else if(q.length>=8)q.shift()
  }
  q.push(input)
}
// Only the owner needs the full prediction/reload state. Everyone else
// needs the public pose, status, equipment and scoreboard.
function remotePose(p){
  const {id,name,lookId,x,y,z,a,vx,vy,vz,hp,car,gun,down,shield,kills,deaths,
    duck,floor,slide,gait,stance,air,landing,climb,load,loadSpan,shell,shellSpan,
    preparing,tersla,slow,slowPct,rideYaw,lean}=p;
  return {id,name,lookId,x,y,z,a,p:p.p,vx,vy,vz,hp,car,gun,down,shield,kills,deaths,
    duck,floor,slide,gait,stance,air,landing,climb,load,loadSpan,shell,shellSpan,
    preparing,tersla,slow,slowPct,rideYaw,lean,tumble:p.tumble}
}
// Clients that opt in already have the complete fleet on join. Between
// refreshes transmit just the pose of intact automated through traffic.
// Keep ordinary full records on takeover, damage, reset and close approach.
export function trafficSnapshot(game,viewer,recover=false,smooth=true){
  const frame=smooth?browserSnapshot(game,viewer,recover):game.snapshot(recover,viewer);
  if(recover||!viewer)return frame;
  const slice=Math.floor(game.tick/3)%100;
  if(!smooth)refreshFleet(game,frame,slice);
  const flow=frame.flow=[];
  const distance2=c=>(viewer.x-c.x)**2+(viewer.z-c.z)**2;
  const compact=c=>c.auto&&!c.driver&&!c.down&&!c.burn&&!c.crash&&!c.skid&&
    c.hp===fleet[c.t][8]&&!game.restored.has(c.id)&&c.id%100!==slice;
  const append=c=>flow.push(c.id,Math.round(c.x*100),Math.round(c.z*100),
    Math.round(c.a*10000),Math.round(c.s*100),Math.round(c.braking*1000),Math.round(c.lean*1000));
  frame.cars=frame.cars.filter(c=>{
    if(!compact(c)||distance2(c)<55**2)return true;
    append(c);
    return false
  });
  // Beyond the interaction radius the normal snapshot deliberately omits
  // traffic. Keep an overlap around the final visible LOD on each client.
  for(const id of game.changed){
    const c=game.cars[id];
    if(!c?.auto||c.down||game.restored.has(id)||id%100===slice)continue;
    const d=distance2(c);
    if(d<250**2||d>=590**2)continue;
    if(compact(c))append(c);else frame.cars.push(c)
  }
  return frame
}
function refreshFleet(game,frame,slice){
  for(let i=slice;i<game.cars.length;i+=100){
    const c=game.cars[i];
    if(!frame.cars.includes(c))frame.cars.push(c)
  }
}
export function browserSnapshot(game,viewer,recover=false){
  const frame=game.snapshot(recover,viewer);
  frame.people=frame.people.map(p=>p===viewer?p:remotePose(p));
  if(!recover){
    // The old five-second refresh serialized all 335 vehicles at once.
    // Refresh one hundredth per packet, in addition to ordinary deltas.
    refreshFleet(game,frame,Math.floor(game.tick/3)%100)
  }
  return frame
}
export async function host({port=7777,bind='127.0.0.1',bots=defaultBots,online=false,room=crypto.randomBytes(online?16:6).toString('hex')}={}){
  if(online&&bind!=='127.0.0.1')throw new Error('Online mode only listens on loopback.');
  const access=online?onlineAccess(room):null;
  const packed=new Map();
  const game=new Match(),clients=new Map(),commands=new Map();
  let invite='';
  const server=http.createServer(async(req,res)=>{
    if(access?.handle(req,res))return;
    let url;
    try{url=new URL(req.url,'http://localhost')}catch{res.writeHead(400).end();return}
    const name=url.pathname==='/'?'index.html':url.pathname.slice(1),ext=path.extname(name);
    if(!/^[a-zA-Z0-9._/-]+$/.test(name)||name.includes('..')||name.startsWith('/')||!types[ext]||req.method!=='GET'){
      res.writeHead(404).end();return
    }
    const zip=online&&ext!=='.jpg'&&/\bgzip\b/i.test(req.headers['accept-encoding']||'');
    try{
      const file=path.join(root,name);
      if(zip&&!packed.has(name))packed.set(name,fs.promises.readFile(file).then(data=>compress(data,{level:3})));
      const data=await (zip?packed.get(name):fs.promises.readFile(file));
      res.writeHead(200,{'Content-Type':types[ext],'X-Content-Type-Options':'nosniff','Content-Length':data.length,
        'Cache-Control':name==='index.html'?'private, no-store':online?'private, max-age=3600':'no-cache',
        ...(online?{'Vary':'Accept-Encoding'}:{}),...(zip?{'Content-Encoding':'gzip'}:{})});
      res.end(data);
    }catch{packed.delete(name);res.writeHead(404).end()}
  });
  // Bind before attaching ws. Otherwise it mirrors EADDRINUSE on a second
  // emitter before the launcher's alternate-port retry has a chance to run.
  await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(port,bind,()=>{server.off('error',reject);resolve()})
  });
  port=server.address().port;
  const sockets=new ws.WebSocketServer({server,path:'/play',maxPayload:2048,
    ...(online?{verifyClient:({req})=>access.socket(req)}:{}),
    perMessageDeflate:online?{threshold:1024,zlibDeflateOptions:{level:2},clientNoContextTakeover:true}:false});
  sockets.on('connection',(sock,req)=>{
    sock.on('error',()=>sock.terminate());
    const {origin,host}=req.headers;
    // UE 5.6 libwebsockets uses the address alone as Origin. Only the
    // native transport can send this extra header on the WebSocket upgrade.
    const native=req.headers['x-port-sol-client']==='Unreal5'&&host&&origin==='http://'+host.replace(/:\d+$/,'');
    if((!online&&origin&&/^https?:/i.test(origin)&&origin!=='http://'+host&&!native)||sockets.clients.size>24){sock.close(1008,'Check address or capacity');return}
    let state={id:0,q:[],last:performance.now(),seq:0,held:null},rate=0;
    const timeout=setTimeout(()=>{if(!state.id)sock.close(1008,'Join timed out')},8000);
    sock.on('close',()=>{
      clearTimeout(timeout);if(!state.id)return;game.drop(state.id);clients.delete(sock);
      if(!clients.size){for(let id of game.bots)game.drop(id)}
    });
    sock.on('message',(data,binary)=>{
      if(binary||++rate>300)return sock.close(1008,'Bad stream');
      let msg;try{msg=JSON.parse(data.toString())}catch{return sock.close(1007,'Bad JSON')}
      if(!state.id){
        if(msg?.type!=='join'||msg.room!==room||msg.version!==1||clients.size>=16)return sock.close(1008,'Check room code, client version or capacity');
        let name=String(msg.name||'').replace(/[^A-Za-z0-9 _.-]/g,'').trim().slice(0,15)||'Runner';
        state.smooth=msg.sync===2;
        state.flow=msg.flow===1;
        state.id=game.add(name,false,msg.tool,msg.lookId).id;clients.set(sock,state);
        if(clients.size===1)for(let i=0;i<bots;i++)game.add(['Nova','Jett','Milo','Zia','Rush','Alba','Len','Iris'][i]+' [AI]',true);
        sock.send(JSON.stringify({type:'hello',id:state.id,steering:true,invite:online?access.link:req.socket.remoteAddress==='127.0.0.1'?invite:'',bots}));
        sock.send(JSON.stringify(game.snapshot(true)));return
      }
      if(!Array.isArray(msg)||msg.length<4||msg.length>6||!msg.every(Number.isFinite))return;
      let [seq,k,a,p,viewTick,steer]=msg;
      if(steer!==undefined&&(!state.smooth||Math.abs(steer)>1))return;
      if(viewTick!==undefined&&(!Number.isSafeInteger(viewTick)||viewTick<0||viewTick>game.tick))return;
      if(!Number.isSafeInteger(seq)||seq<=state.seq||!Number.isInteger(k)||k<0||k>32767)return;
      state.last=performance.now();state.seq=seq;
      enqueueInput(state.q,{seq,k,a:a%(2*Math.PI),p:clamp(p,-1.48,1.48),viewTick,steer})
    });
    const reset=setInterval(()=>{rate=0},1000);sock.once('close',()=>clearInterval(reset));
  });
  let ip=Object.values(os.networkInterfaces()).flat().filter(x=>x.family==='IPv4'&&!x.internal&&!x.address.startsWith('169.254.')).sort((a,b)=>Number(b.address.startsWith('192.168.'))-Number(a.address.startsWith('192.168.')))[0]?.address;
  const url='http://127.0.0.1:'+port+'/#'+room;
  if(ip&&bind==='0.0.0.0')invite='http://'+ip+':'+port+'/#'+room;
  let last=performance.now(),debt=0;
  const timer=setInterval(()=>{
    let now=performance.now();debt=Math.min(100,debt+now-last);last=now;
    while(debt>=1000/60){
      debt-=1000/60;if(!clients.size)continue;
      commands.clear();
      for(let [s,c] of clients){
        if(now-c.last>30000){s.terminate();continue}
        let next=c.q.shift();
        if(next)c.held=next;
        if(c.held)commands.set(c.id,now-c.last>260?{...c.held,k:K.CANCEL,steer:0,stale:true}:c.held)
      }
      game.step(commands);
      if(game.tick%3===0){
        for(let [s,c] of clients)if(s.readyState===1){
          if(s.bufferedAmount>=200000){c.recover=true;continue}
          const viewer=game.people.get(c.id);
          const state=c.flow?trafficSnapshot(game,viewer,c.recover,c.smooth):
            c.smooth?browserSnapshot(game,viewer,c.recover):game.snapshot(game.tick%300===0||c.recover,viewer);
          c.recover=false;
          s.send(JSON.stringify(state,(_,v)=>typeof v==='number'?Math.round(v*100000)/100000:v))
        }
        game.flush()
      }
    }
  },4);
  return {game,url,get invite(){return access?.link||invite},setOnlineOrigin:access?.setOrigin,room,port,close:()=>{clearInterval(timer);for(let s of sockets.clients)s.terminate();sockets.close();server.closeAllConnections();server.close()}}
}
export async function launchHost(config,allowFallback=true){
  try{return await host(config)}
  catch(err){
    if(err.code!=='EADDRINUSE'||!allowFallback)throw err;
    return host({...config,port:0})
  }
}
export function gameWindow(url,env=process.env,exists=fs.existsSync){
  const roots=[env.ProgramFiles,env['ProgramFiles(x86)'],env.LOCALAPPDATA].filter(Boolean);
  for(const parts of [['Google','Chrome','Application','chrome.exe'],['Microsoft','Edge','Application','msedge.exe']]){
    for(const base of roots){
      const file=path.win32.join(base,...parts);
      if(exists(file))return [file,['--new-window','--start-maximized',url]];
    }
  }
  return ['rundll32.exe',['url.dll,FileProtocolHandler',url]];
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=process.argv.slice(2),option=(key,d)=>args.find(a=>a.startsWith(key+'='))?.slice(key.length+1)??d;
  const config={port:Number(option('--port',7777)),bind:args.includes('--lan')?'0.0.0.0':'127.0.0.1',bots:clamp(parseInt(option('--bots',defaultBots))||0,0,8)};
  const s=await launchHost(config,option('--port',null)===null);
  console.log('\n  BREAKLINE   /   PORT SOL     •     ENDLESS DEATHMATCH\n\n  Play here     '+s.url);
  if(s.invite)console.log('  Friend link   '+s.invite+'\n  Use on your home LAN. On a private VPN, replace the IP with your VPN IP.');
  console.log('  Unreal code   '+s.room+'\n\n  Keep this window open during the game. Ctrl+C stops the match.\n');
  if(args.includes('--open')&&process.platform==='win32'){
    const [file,params]=gameWindow(s.url);
    const browser=spawn(file,params,{stdio:'ignore'});
    browser.once('error',()=>console.log('Open the Play here address in Chrome manually.'));
    browser.unref();
  }
}

