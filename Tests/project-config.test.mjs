import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('private Android File Server credentials stay out of the game project',()=>{
  const project=JSON.parse(fs.readFileSync('Breakline.uproject','utf8'));
  const plugin=project.Plugins.find(p=>p.Name==='AndroidFileServer');
  assert.equal(plugin?.Enabled,false);
  const ini=fs.readFileSync('Config/DefaultEngine.ini','utf8');
  const section=ini.split(/^\s*\[\/Script\/AndroidFileServerEditor\.AndroidFileServerRuntimeSettings\]\s*$/mi)[1]?.split(/^\s*\[/m)[0];
  assert(section);
  for(const name of ['bEnablePlugin','bAllowNetworkConnection','bIncludeInShipping']){
    assert(new RegExp('^'+name+'=False\\s*$','mi').test(section),name);
  }
  for(const name of fs.readdirSync('Config').filter(n=>n.endsWith('.ini'))){
    const text=fs.readFileSync('Config/'+name,'utf8');
    assert(!/^\s*SecurityToken\s*=[ \t]*\S/im.test(text),'Generated file server token in '+name);
  }
});

