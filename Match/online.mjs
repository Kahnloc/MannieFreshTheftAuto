import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {mkdir,rename,unlink} from 'node:fs/promises';
import {dirname} from 'node:path';
import {createInterface} from 'node:readline';
import {pipeline} from 'node:stream/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {gameWindow,host} from './server.mjs';

// Pinned to the upstream Windows x64 release. Do not execute a partial or
// modified helper. No installer, service, credentials or global config.
const version='2026.12.0';
const sha='d0e5ea55d46d0d28e5b55029f5a960b08751594634eb75e43652aeeb0082bcba';
const source='https://github.com/cloudflare/cloudflared/releases/download/'+version+'/cloudflared-windows-amd64.exe';
const binary=fileURLToPath(new URL('../.work/cloudflared-windows-amd64-'+version+'.exe',import.meta.url));
async function verified(file){
  const hash=createHash('sha256');
  for await(const chunk of createReadStream(file))hash.update(chunk);
  return hash.digest('hex')===sha;
}
export async function prepareHelper(){
  try{
    if(await verified(binary))return binary;
    throw new Error('Online helper failed verification. Extract a fresh copy in a new folder.');
  }catch(e){if(e.code!=='ENOENT')throw e}
  console.log('  First use: downloading the verified Cloudflare helper from GitHub (56 MB).');
  await mkdir(dirname(binary),{recursive:true});
  const part=binary+'.'+randomUUID()+'.part';
  try{
    const response=await fetch(source,{signal:AbortSignal.timeout(180000)});
    if(!response.ok||!response.url.startsWith('https://'))throw new Error('Cloudflare helper download failed. Check access to GitHub.');
    await pipeline(response.body,createWriteStream(part,{flags:'wx'}));
    if(!await verified(part))throw new Error('Cloudflare helper download failed verification.');
    await rename(part,binary);
  }finally{await unlink(part).catch(()=>{})}
  return binary;
}

export async function startOnline({bots=0,log=console.log}={}){
  const exe=await prepareHelper();
  const match=await host({online:true,port:0,bots});
  let tunnel,closed=false;
  function close(){
    if(closed)return;
    closed=true;
    process.off('exit',close);
    match.close();
    if(tunnel?.exitCode===null&&!tunnel.killed)tunnel.kill();
  }
  process.once('exit',close);
  try{
    log('  Opening a temporary Cloudflare match. Keep this window open…');
    const env={...process.env};
    for(const key of Object.keys(env))if(/^(TUNNEL_|CLOUDFLARE_|CF_)/i.test(key))delete env[key];
    // Keep this process independent of pre-existing user tunnels and logins.
    env.USERPROFILE=env.HOME=dirname(exe);
    tunnel=spawn(exe,['tunnel','--no-autoupdate','--metrics','127.0.0.1:0','--protocol','http2',
      '--url',new URL(match.url).origin],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});
    let origin='',error='';
    const stopped=new Promise(resolve=>{
      tunnel.once('error',e=>{error=e.message;resolve()});
      tunnel.once('exit',()=>resolve());
    });
    const fail=()=>new Error('Online link unavailable. '+(error||'Check your internet connection and restart online hosting.'));
    for(const stream of [tunnel.stdout,tunnel.stderr]){
      createInterface({input:stream}).on('line',line=>{
        if(!origin)origin=line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/)?.[0]||'';
        if(/\bERR\b|failed to request|flag provided but not defined|error unmarshaling/i.test(line))error=line.slice(0,260);
      });
    }
    const until=Date.now()+90000;
    while(!origin&&Date.now()<until)await Promise.race([delay(250),stopped.then(()=>{throw fail()})]);
    if(!origin)throw fail();
    match.setOnlineOrigin(origin);
    // Wait for routing and DNS. A printed hostname alone does not guarantee
    // that the tunnel can already serve the invitation page.
    let ready=false;
    while(!ready&&Date.now()<until){
      if(tunnel.exitCode!==null)throw fail();
      try{
        const r=await fetch(origin,{redirect:'error',signal:AbortSignal.timeout(6000)});
        ready=r.ok&&(await r.text()).includes('checkingInvite');
        if(!ready)error='The public endpoint returned HTTP '+r.status+'. Try again in a moment.';
      }catch(e){error='Waiting for the public address ('+(e.cause?.code||e.message)+'). Restart online hosting to retry.'}
      if(!ready)await delay(1200);
    }
    if(!ready)throw fail();
    stopped.then(()=>{if(!closed){log('  The tunnel stopped. Restart online hosting for a new link.');close()}});
    return {match,close,stopped};
  }catch(e){close();throw e}
}

async function launch(){
  console.log('\n  BREAKLINE   /   PORT SOL     •     ONLINE PLAYTEST\n');
  const session=await startOnline({bots:process.argv.includes('--bots')?6:0});
  const {url,invite}=session.match;
  console.log('\n  Play here      '+url+'\n\n  Friend link    '+invite);
  console.log('\n  Share only the Friend link. Anyone with it can play.\n  Press Ctrl+C in this window to end the match and retire this link.\n');
  for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.once(signal,session.close);
  const [file,args]=gameWindow(url);
  const browser=spawn(file,args,{stdio:'ignore'});
  browser.on('error',()=>console.log('  Paste the Play here address into Chrome.'));
  browser.unref();
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  launch().catch(e=>{console.error('\n  '+e.message);process.exitCode=1});
}
