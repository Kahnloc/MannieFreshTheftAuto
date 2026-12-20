// West of Río. Dimensions in metres. The north exit leads to the avenue and
// the south cross-drive runs between the two cinema blocks.
export const court={
  setback:12.4,bed:[-75.92,46.48],
  palms:[[-75.92,46.48,9.82,2.71],[-74.61,36.67,11.18,.48],[-66.66,38.96,8.42,1.54],[-76.36,54.73,7.8,3.7]],
  parked:[[-64.7,48.83,.034,9],[-71.68,55.68,-.047,10]],
  piers:Array.from({length:7},(_,i)=>39.5+(i-3)*5.48)
};

export function parkingCourt(cars,palms,solid){
  cars.push(...court.parked.map(car=>car.slice()));
  for(const [x,z,h,a] of court.palms){
    palms.push([x,z,h,a]);
    const scale=h/9,lean=.172*Math.sin(1.45*.458/scale)*scale;
    solid(x+lean*Math.cos(a),z-lean*Math.sin(a),.44*scale,.44*scale,h*.79);
  }
  for(const z of court.piers)solid(-78.64,z,.7,.74,3.68);
  solid(-78.08,39.5,2.48,33.68,4.22,3.53);
}

// Reuse the diner surface batches. The parking court remains part of the
// street, so the apron, drain and paint all sit flush with the driving plane.
export function cinemaFront(B,roll){
  const zinc='50605e',enamel='286357',bone='e9ddc3',bronze='b98246';
  const stripes=(x,z,w,d)=>B('stone','e3d9b4',x,.077,z,w,.009,d);
  B('stone','bcafa2',-68.76,.061,44.74,15.64,.014,33.6);
  for(const side of [-1,1]){
    const x=-68.76+side*7.71;
    B('stone','d1c5af',x,.072,44.74,.228,.019,33.6);
    for(let i=0;i<12;i++)B('stone','554c44',x,.083,29.84+i*2.71,.236,.008,.021);
  }
  for(const [start,z] of [[-67.7,48.83],[-71.68,55.68]]){
    for(let n=-1;n<3;n++)stripes(start+(n-.5)*3,z,.094,5.26);
    stripes(start,z-2.59,9.08,.09);
    for(let n=-1;n<=1;n++){
      const x=start+n*3;
      B('stone','c3b9a3',x,.097,z-2.52,1.69,.072,.166);
      for(const side of [-1,1])B('flat','eca846',x+side*.581,.135,z-2.52,.202,.009,.169);
    }
  }
  for(const x of [-62.14,-74.91]){
    B('metal','403f38',x,.073,51.98,.41,.011,.8);
    for(let i=-5;i<=5;i++)B('metal','161c1b',x,.08,51.98+i*.066,.306,.008,.037);
  }
  for(const [x,z] of court.palms.slice(1)){
    roll('metal',zinc,x,.074,z,.816,.024);
    roll('flat','48362b',x,.088,z,.549,.016);
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8;
      B('metal','232826',x+.68*Math.sin(a),.088,z+.68*Math.cos(a),.061,.008,.178,a);
    }
  }
  // Stepped marquee, ribbed stone pilasters, wraparound green tile base
  // and suspended practicals in front of the existing storefront glazing.
  B('plaster',bone,-78.08,3.794,39.5,2.48,.518,33.68);
  B('stone','cbb89b',-78.08,4.14,39.5,2.56,.162,33.76);
  B('metal',enamel,-76.828,3.845,39.5,.078,.32,33.73);
  for(const y of [3.66,3.78,4.019])B('metal',bronze,-76.79,y,39.5,.091,.041,33.78);
  for(const z of court.piers){
    B('stone',bone,-78.964,1.795,z,.778,3.49,.73);
    B('stone','466459',-78.795,.471,z,.987,.842,.768);
    for(const y of [.134,.91,3.4])B('metal',bronze,-78.784,y,z,1.014,.056,.804);
    B('stone',bone,-78.705,3.484,z,.942,.097,.947);
    for(let i=-2;i<=2;i++)roll('stone','ebdfc5',-78.58,2.168,z+i*.14,.061,2.448);
    if(z===court.piers[0])continue;
    for(const x of [-77.46,-78.61]){
      roll('metal',zinc,x,3.516,z-2.74,.318,.068);
      roll('lamp','efce8c',x,3.463,z-2.74,.274,.049);
    }
  }
}
