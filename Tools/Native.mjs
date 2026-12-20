import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {existsSync} from 'node:fs';

export function gameArgs(invite,runner,special,look=''){
  const match=/^http:\/\/([a-z0-9.-]+):([1-9][0-9]{0,4})\/#([0-9a-f]{12})$/i.exec(invite.trim());
  if(!match||Number(match[2])>65535)throw new Error('Paste the complete friend link, including the room code.');
  const name=runner.replace(/[^a-z0-9_.-]/gi,'').slice(0,15)||'Runner';
  const tool=/^[0-4]$/.test(special)?special:'3';
  const args=['-MatchHost='+match[1]+':'+match[2],'-Room='+match[3].toLowerCase(),'-Runner='+name,'-Special='+tool];
  if(/^[0-5]$/.test(look))args.push('-LookId='+look);
  return args;
}

async function play(){
  const game=fileURLToPath(new URL('./Breakline.exe',import.meta.url));
  if(!existsSync(game))throw new Error('Extract the complete Windows folder before starting Play.cmd.');
  const {launchHost}=await import('./Match/server.mjs');
  const input=createInterface({input:process.stdin,output:process.stdout});
  let match;
  try{
    console.log('\n  BREAKLINE    /    PORT SOL       09\n');
    console.log('  1    Practice with six bots\n  2    Host on LAN\n  3    Host on LAN with six bots\n  4    Join a friend\n');
    const mode=(await input.question('Mode [1] > ')).trim()||'1';
    if(!/^[1-4]$/.test(mode))throw new Error('Choose a number from 1 through 4.');
    const link=mode==='4'?await input.question('Paste friend link > '):'';
    const name=await input.question('Callsign [Runner] > ');
    console.log('\n  0 Dash    1 Launch    2 Barricade    3 Springboard    4 Tersla Bullets');
    const special=(await input.question('Ability [3] > ')).trim();
    console.log('\n  0 Cruz    1 Jade    2 Miles    3 Rae    4 Stone    5 Noa');
    const look=(await input.question('Player outfit [automatic] > ')).trim();
    input.close();
    if(mode!=='4'){
      match=await launchHost({bind:mode==='1'?'127.0.0.1':'0.0.0.0',bots:mode==='2'?0:6});
      if(match.invite)console.log('\n  Friend link    '+match.invite+'\n  Share privately on your LAN. For a private VPN, use your VPN address.');
      else if(mode!=='1')console.log('\n  No LAN address found. Local play is available at '+match.url);
    }
    const args=gameArgs(match?.url??link,name,special,look);
    console.log('\n  Loading Port Sol. Keep this window open during the match.');
    if(match)console.log('  The server stops when you exit the game.');
    await new Promise((resolve,reject)=>{
      const child=spawn(game,args,{stdio:'ignore'});
      child.once('error',reject);
      child.once('exit',code=>code===0?resolve():reject(new Error('Breakline exited with code '+code)));
    });
  }finally{
    input.close();
    match?.close();
  }
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  play().catch(error=>{console.error(error.message);process.exitCode=1});
}
