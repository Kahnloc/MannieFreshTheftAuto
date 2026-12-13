import crypto from 'node:crypto';
import fs from 'node:fs';

const welcome=fs.readFileSync(new URL('./invitation.html',import.meta.url));
const cookieName='__Host-breakline';

// The public URL carries the room key after #, outside HTTP paths and queries.
// Authorize the guest before serving the city files or upgrading a socket.
export function onlineAccess(room){
  if(!/^[a-f0-9]{32}$/.test(room))throw new Error('Online matches require a fresh 128-bit room key.');
  const pass=crypto.randomBytes(32).toString('hex');
  let origin='';
  function setOrigin(value){
    if(origin||!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(value))throw new Error('Unexpected tunnel origin');
    origin=value;
  }
  function local(req){
    return req.headers.host==='127.0.0.1:'+req.socket.localPort && !req.headers['cf-ray'] && !req.headers['x-forwarded-for'];
  }
  function remote(req){return !!origin && 'https://'+req.headers.host===origin}
  function allowed(req){
    return (req.headers.cookie||'').split(';').some(pair=>pair.trim()===cookieName+'='+pass);
  }
  function socket(req){
    if(local(req))return req.headers.origin==='http://'+req.headers.host;
    return remote(req)&&req.headers.origin===origin&&allowed(req);
  }
  function handle(req,res){
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    const finish=(code,body='')=>{res.writeHead(code);res.end(body);return true};
    const authorized=req.headers.authorization==='Bearer '+room;
    if(local(req)){
      if(req.url!=='/friend-link')return false;
      if(req.method!=='GET'||!authorized||!origin)return finish(404);
      res.setHeader('Content-Type','text/plain');
      return finish(200,origin+'/#'+room);
    }
    if(!remote(req))return finish(404);
    if(req.url==='/invite'&&req.method==='POST'){
      if(!authorized||req.headers.origin!==origin)return finish(403);
      res.setHeader('Set-Cookie',cookieName+'='+pass+'; Path=/; Secure; HttpOnly; SameSite=Strict');
      return finish(204);
    }
    if(allowed(req))return false;
    if(req.method!=='GET'||req.url.split('?')[0]!=='/')return finish(403);
    res.setHeader('Content-Type','text/html; charset=utf-8');
    return finish(200,welcome);
  }
  return {setOrigin,handle,socket,get link(){return origin?origin+'/#'+room:''}};
}
