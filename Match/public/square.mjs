// The public garden occupies the existing north-east Sol Plaza block.
// Its stone beds, gateway and plinth are authoritative city geometry.
// Decorative surfaces and vegetation stay on that support in both clients.
import {ALLOY,LIGHT,STONE} from './facades.mjs';
const cx=62.5,cz=-62.5;
const sides=[-1,1],bronze=0xb48c59,dark=0x25333b,stone=0xe1ded0;
const ember=0xffbc76,frost=0xbfefff;

export function plazaLot(){
  return {square:true,x:cx,z:cz,w:84,h:13.1,d:84,plans:[]};
}
export function gardenTrees(){
  const rows=[];
  for(const u of sides)for(const v of sides){
    for(const sign of sides){
      const rise=sign===v?.92:.735;
      rows.push(['oak',cx+24*u+sign*3.64,1.117,cz+24*v+v*sign*.62,1.7+u*.69+v*.37+sign*1.41,rise+u*.05]);
    }
  }
  return rows;
}

export function squareCourt(b,put){
  // A stepped, perforated bronze surround leaves both passages open.
  for(const v of sides){
    for(const u of sides){
      const x=u*6,z=v*1.092;
      put(x,5.82,z,1.67,11.43,.12,dark,ALLOY);
      for(let k=-2;k<=2;k++){
        const line=k===0;
        put(x+k*.326,5.85,z+v*.113,line?.137:.077,11.3,.118,line?ember:bronze,line?LIGHT:ALLOY);
      }
      put(x,1.12,z+v*.16,1.78,1.13,.13,bronze,ALLOY);
      put(x,1.71,z+v*.19,1.78,.062,.153,ember,LIGHT);
      put(x,10.85,z+v*.18,1.79,.51,.139,bronze,ALLOY);
      put(x,11.18,z+v*.18,1.74,.135,.131,frost,LIGHT);
    }
    put(0,12.32,v*1.107,14.05,1.59,.13,dark,ALLOY);
    for(const y of [11.68,12.91])put(0,y,v*1.19,14.21,.104,.08,bronze,ALLOY);
    for(const k of [-1,0,1]){
      put(0,12.29+k*.239,v*1.196,7.52-Math.abs(k)*3.09,.088,.087,ember,LIGHT);
    }
    // Face the raised pool edge with a pair of low continuous lamps.
    put(0,.34,v*8,18.96,.073,.089,frost,LIGHT);
    put(v*9.48,.34,0,.092,.073,15.94,frost,LIGHT);
  }
  put(0,13.18,0,14.6,.22,2.45,bronze,ALLOY);
  put(0,13.42,0,12.78,.3,1.87,dark,ALLOY);
  for(const u of sides)for(const v of sides){
    const x=u*24,z=v*24;
    // Rim, embedded edge lights, tufted foliage and corner lanterns.
    for(const sign of sides){
      put(x,1.038,z+sign*1.74,11,.122,.243,stone,STONE);
      put(x,.86,z+sign*1.816,10.11,.093,.052,ember,LIGHT);
      put(x+sign*5.39,1.038,z,.24,.127,3.31,stone,STONE);
      // Shaded soil under the taller central planting and the low border.
      put(x+sign*2.615,1.127,z,5.23,.022,3.198,0x453425,STONE);
      put(x+sign*4.85,1.49,z-sign*1.23,.38,.75,.38,dark,ALLOY);
      put(x+sign*4.85,1.95,z-sign*1.23,.31,.21,.31,ember,LIGHT);
    }
    // Caps stay within the long north and south walls and seat blocks.
    put(12*u,1.172,33*v,1.08,.112,9.06,stone);
    put(12*u+u*.52,.94,33*v,.052,.089,8.21,frost,LIGHT);
    put(36*u,1.528,8*v,5.04,.058,2.23,bronze,ALLOY);
    put(36*u,1.558,8*v,4.76,.028,1.92,0x473528,STONE);
    put(36*u,1.22,8*v+v*1.118,4.59,.096,.048,ember,LIGHT);
  }
}
