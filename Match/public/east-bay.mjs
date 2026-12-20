// The northeast foreshore. A stepped shoreline keeps the block nearest
// North Heights inland. Seven retired links open into wider channels.
// Grid centres are outside the match. The first cut begins 17 m back
// from the intersection, leaving a walkable apron inside the perimeter.
export const eastInlets=[];
for(let i=1;i<=5;i++){
  for(let j=1;j<=Math.min(5,i+1);j++){
    eastInlets.push({x:125*i+62.5,z:-125*j-62.5});
  }
}
export const bayRadius=44.5;
// The road at x=125 is in play for its entire length. Its eastern
// sidewalk ends at 143 m. Continue the foreshore outside that line.
export const beachInlets=[187.5,312.5].flatMap(x=>[62.5,-62.5].map(z=>({x,z})));
export const eastChannels=[...eastInlets,...beachInlets].sort((a,b)=>a.x-b.x||b.z-a.z);
export const isInlet=(x,z)=>eastChannels.some(p=>p.x===x&&p.z===z);

// Cut the continuous asphalt slab into non-overlapping strips. Deep
// channels join below the decks. Keep the road surface at y = 0.
export function roadDeck(box){
  function panel(left,right,north,south){
    if(right<=left||south<=north)return;
    box((left+right)*.5,-.069,(north+south)*.5,right-left,.138,south-north,'6a6870',1)
  }
  let west=-750;
  for(const x of new Set(eastChannels.map(p=>p.x))){
    const l=x-bayRadius,r=x+bayRadius;
    panel(west,l,-1000,1000);
    let back=1000;
    for(const p of eastChannels){
      if(p.x!==x)continue;
      panel(l,r,p.z+bayRadius,back);
      back=p.z-bayRadius;
    }
    panel(l,r,-1000,back);
    west=r;
  }
  panel(west,750,-1000,1000)
}

export function causeways(box,x,z){
  for(let side=0;side<4;side++){
    const u=[0,1,0,-1][side],v=[1,0,-1,0][side];
    function part(a,b,y,w,d,h,c,t=0){
      box(x+u*b+v*a,y,z+v*b-u*a,u?d:w,h,u?w:d,c,t);
    }
    // Planters, meter stems, lamps and pickup positions remain on the deck.
    part(0,48.25,0,u?89:104,7.5,.11,'cabfae',2);
    part(0,44.67,-.055,89,.34,.268,'a28d73');
    // The seafront has its own limestone cap, bronze lamps and joints.
    if(side===3&&x===187.5&&z>=-187.5)continue;
    part(0,44.57,.196,89,.211,.243,'ddc8ae');
    part(0,44.61,.356,89,.287,.079,'efdeca');
    for(const i of [-35,-17.5,0,17.5,35]){
      part(i,44.89,-1.37,1.55,1.37,2.44,'675a52');
      part(i,44.42,.201,.93,.411,.484,'936848');
      part(i,44.199,.218,.638,.04,.196,'ffb768',3)
    }
  }
}

// The same profile as eastGrade. Surges break at a different time along
// each part of the bar. The outer quays shade a narrow band of green water.
export const eastWater=`
  if(bayPoint.x>142.&&bayPoint.x<733.&&bayPoint.y<108.&&bayPoint.y> -733.){
    vec2 deck=vec2(44.5,44.5)-abs(fract(bayPoint/125.)-.5)*125.;
    float sideDist=mix(min(deck.x,deck.y),8.,opening);
    float tidal=45.;
    if(bayPoint.y> -232.&&bayPoint.x<186.){
      float south=step(0.,bayPoint.y);
      float run=bayPoint.y+(bayPoint.y< -125.?187.:62.-125.*south);
      float reach=161.+south*3.-2.*step(-125.,bayPoint.y);
      tidal=bayPoint.x-reach+.0051*run*run+3.14*sin(.139*run)+.72*sin(.45*run+.33);
    }
    float bedGlow=1.-smoothstep(0.,14.,tidal+1.73*surge);
    float swash=.5+.5*cos(3.03*tidal+bayClock*2.22+surge*4.+sin(.448*bayPoint.y));
    float shine=.23+.68*swash*swash;
    float lace=1.-smoothstep(.06,1.24,abs(tidal-.33-.59*swash-.55*surge));
    vec3 reef=mix(vec3(.006,.072,.106),vec3(.032,.247,.233),bedGlow);
    float stream=.5+.5*sin(.113*bayPoint.x+.185*bayPoint.y+2.41*sin(.134*bayPoint.x-.082*bayPoint.y));
    water=reef*(.65+.28*stream+.36*surge+.16*shine)*(.34+.66*smoothstep(.19,3.82,sideDist));
    foam=lace*(.23+.47*shine)*smoothstep(-.34,.37,surge+.29);
  }
`;

// Both clients project the same quay lights back across a rippled water
// plane. A row of warm lamps faces the tide every 17.5 m on the far wall.
export const eastGlints=`
  if(sea.x>142.&&sea.x<733.&&sea.y<108.&&sea.y> -733.){
    vec2 span=fract(sea/125.)*125.-62.5;
    vec2 eyeSlope=clamp(bayEye.xz/max(.017,bayEye.y),-47.,47.);
    vec2 along=span-eyeSlope*.538;
    float farBank=abs(abs(along.x)-44.2);
    float nearBank=abs(abs(along.y)-44.2);
    float crossDist=min(farBank,nearBank);
    float driftZ=farBank<nearBank?along.y:along.x;
    float spot=abs(fract((driftZ+flicker*1.57)/17.5+.5)-.5)*17.5;
    float lampPath=exp(-.094*crossDist-1.72*spot)*smoothstep(.0,.62,grains);
    float face=1.-smoothstep(40.,44.3,abs(driftZ));
    float edge=1.-smoothstep(39.2,44.5,max(abs(span.x),abs(span.y)));
    float moon=pow(max(0.,1.-abs(bayEye.z*.74-bayEye.x*.56+flicker*.093)),31.);
    vec3 skyBand=vec3(.023,.071,.114)*(.38+grains*.85)+vec3(.22,.31,.45)*(moon*grains*grains);
    bayGlow=bayGlow*(.31+.26*grains)+skyBand*(.21+.79*max(edge,opening))+vec3(1.,.48,.14)*lampPath*face*.92*(1.-opening);
  }
`;

// Local light from the actual light boxes in the wall and below the
// rescue canopy. Shared by the pier, sand, metalwork and wet pavement.
export const shoreBounce=`
  if(shoreP.x>132.&&shoreP.x<184.&&shoreP.z> -232.&&shoreP.z<107.){
    float localZ=fract(shoreP.z/125.)*125.-62.5;
    float offset=localZ-clamp(floor(localZ/10.5+.5),-4.,4.)*10.5;
    vec3 lampRay=vec3(shoreP.x-142.82,shoreP.y-.69,offset);
    float lampPool=1./(1.+dot(lampRay,lampRay)*.93);
    float rim=exp(-abs(shoreP.x-142.76)*.35);
    vec2 cabin=vec2(shoreP.x-151.45,shoreP.z+(shoreP.z< -125.?173.8:59.3));
    float radar=length(cabin);
    float beam=1.-smoothstep(1.6,9.3,radar);
    float under=1.-smoothstep(.36,2.,abs(shoreP.y-5.32));
    float deckGlow=exp(-abs(shoreP.y-2.95)*.67);
    vec3 eaves=vec3(1.,.56,.23)*(.17+1.27*under+.58*deckGlow);
    vec3 surfFill=vec3(.088,.134,.219)*(.22+.78*smoothstep(0.,4.,radar));
    vec3 wallGlow=vec3(1.,.50,.19)*(lampPool*1.67+rim*.079);
    bounceGlow=(shoreTone+.034)*(surfFill+wallGlow+beam*eaves);
  }
`;
