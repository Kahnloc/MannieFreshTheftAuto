import {cafe,pavilion} from './pavilion-plan.mjs';

// Share the articulated seated and standing performances with the interior.
// A group on the west edge faces the server, keeping the public path open.
export const cafeGuests=[];
function add(look,x,z,a,tint,compact,sitting=false){
  const j=cafeGuests.length;
  cafeGuests.push({look,x,z,a,tint,compact,path:sitting?-3:-1,offset:0,
    phase:(.283+j*.381966)%1,period:3.63+(j*13%11)*.236,
    y:sitting?.086:.056,scale:sitting?1:.963+(j%4)*.023});
}
for(const {x,z,side} of cafe.booths){
  const right=side>0;
  for(const [dx,row,look,tint,turn,compact] of right?[
    [-.426,0,1,0x6e93aa,.25,true],[.43,0,0,0xe68753,-.25,false],
    [-.168,1,5,0xd86b72,-.18,true]
  ]:[
    [.345,0,2,0xb0ded3,-.23,true],[-.455,1,3,0xb6a5da,-.24,true],
    [.426,1,4,0xe5bd87,.22,false]
  ])add(look,x+dx,z+cafe.seats[row],row?Math.PI+turn:turn,tint,compact,true);
}
for(const [look,x,d,a,tint,compact] of [
  [4,20.85,2.85,-1.24,0x38433f,true],[5,20.88,-3.17,-1.78,0x544551,true],
  [2,18.86,2.21,1.04,0xd08b71,true],[3,18.79,3.38,2.03,0x519e95,true],
  [0,18.79,-2.41,1.85,0xced6df,true],[1,18.56,-3.62,.67,0x8c7281,false]
])add(look,x,pavilion.z+d,a,tint,compact);
