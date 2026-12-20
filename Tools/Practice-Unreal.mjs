// Run the workspace build in UE game mode. No cook or distribution required.
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {host} from '../Match/server.mjs';
import {gameArgs} from './Native.mjs';

const project=fileURLToPath(new URL('../Breakline.uproject',import.meta.url));
const root=path.dirname(project);
const engine=process.env.UE_ROOT||'C:\\Program Files\\Epic Games\\UE_5.6';
const editor=path.resolve(engine,'Engine/Binaries/Win64/UnrealEditor.exe');

function run(args){
  return new Promise((resolve,reject)=>{
    const child=spawn(editor,args,{stdio:'ignore',cwd:root});
    child.once('error',reject);
    child.once('exit',code=>code===0?resolve():reject(new Error('Game exited with code '+code)));
  });
}

export async function practice(open=run){
  if(open===run){
    if(!existsSync(editor))throw Error('Set UE_ROOT to the Unreal Engine 5.6 installation folder.');
    for(const file of ['Binaries/Win64/UnrealEditor-Breakline.dll','Content/PortSolGenerated/M_Mapped_promenade0.uasset',
      'Content/City/Promenade.bin','Breakline.uproject']){
      if(!existsSync(path.join(root,file)))throw Error('Build the workspace project first. Missing '+file);
    }
  }
  const session=await host({port:0,bind:'127.0.0.1',bots:6});
  try{
    await open([project,'-game','-NoSplash','-NoP4','-NoLiveCoding','-NoSteam','-DisablePlugins=AndroidFileServer',
      ...gameArgs(session.url,'Runner','3')],session.game);
  }finally{session.close()}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  console.log('Starting Unreal with six local bots. Leave this window open until you finish playing.');
  practice().catch(error=>{console.error(error.message);process.exitCode=1});
}
