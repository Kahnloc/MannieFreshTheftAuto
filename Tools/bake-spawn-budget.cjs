// Reserve enough mesh slots to show a respawn point without rebuilding
// the whole foreground in its first frame. These are lower bounds for a
// pool. Live traffic or changes to the map can still grow it as needed.
const fs=require('node:fs'),assert=require('node:assert/strict');
async function main(){
  const {city}=await import('../Match/public/city.mjs');
  const w=city(true),dir='Content/City/',data=JSON.parse(fs.readFileSync(dir+'PortSol.json'));
  const file=dir+'SpawnBudget.json',budget={};
  const models=new Set(data.meshKeys);
  function demand(slots,key){slots[key]=(slots[key]||0)+1}
  function collect(slots){
    for(const [name,n] of Object.entries(slots))budget[name]=Math.max(n,budget[name]||0);
  }
  function vehicle(slots,x,z,a,b,t){
    const range=Math.hypot(x-a,z-b);
    const detail=t===3?'vector':'motor'+t;
    if(range<=180)demand(slots,range<89&&models.has(detail)?detail:'v'+t);
  }
  for(const [x,z] of w.spawns){
    const slots={};
    const count=key=>demand(slots,key);
    for(const [a,b,,t] of w.cars)vehicle(slots,x,z,a,b,t);
    for(const [name,a,y,b] of data.props){
      if(name!=='oak'&&Math.hypot(x-a,y,z-b)<=85)count('street:'+name);
    }
    for(const [a,b,y,k] of data.items)if(Math.hypot(x-a,y,z-b)<=96)count('g'+k);
    for(const [a,b,y] of data.refills)if(Math.hypot(x-a,y,z-b)<=75)count('refill');
    collect(slots);
  }
  // Optional projection for the next build. Sample the same two complete
  // signal cycles as the independent traffic-budget test. Do not reserve
  // the entire fleet or limit live vehicles to these estimates.
  if(process.argv.includes('--moving')){
    const {Match}=await import('../Match/game.mjs');
    const match=new Match(1797371902886),input=new Map();
    assert.deepEqual(w.spawns,match.w.spawns);
    for(let tick=1;tick<=2160;tick++){
      match.step(input);
      if(tick%15)continue;
      for(const [x,z] of w.spawns){
        const slots={};
        for(const c of match.cars)vehicle(slots,x,z,c.x,c.z,c.t);
        collect(slots);
      }
    }
  }
  const sorted=Object.entries(budget).sort(([a],[b])=>a<b?-1:1);
  let vertices=0;
  for(const [key,n] of sorted){
    const model=key.replace(/^street:/,'');
    assert(data.meshKeys.includes(model),model);
    assert(n>=1&&n<=48,key);
    for(const part of JSON.parse(fs.readFileSync(dir+model+'.json')))vertices+=n*part[1].length/3;
  }
  const text=JSON.stringify(sorted)+'\n';
  if(process.argv.includes('--verify'))assert.equal(fs.readFileSync(file,'utf8'),text);
  else if(!process.argv.includes('--estimate'))fs.writeFileSync(file,text);
  console.log(w.spawns.length,'spawn points,',sorted.reduce((a,b)=>a+b[1],0),'slots,',vertices,'vertices');
}
main().catch(e=>{console.error(e);process.exitCode=1});
