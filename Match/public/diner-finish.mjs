// Río, in metres with +Y up. Use the same tables and actual west aperture
// for reflected light and contact shading in both renderers.
export const metalwork=`
  vec2 zone=P.xz-vec2(-51.36,52.55);
  if(abs(zone.x)>6.1||abs(zone.y)>3.76||P.y>3.5)return vec3(0.,0.,0.);
  vec3 ray=reflect(-V,N);
  float path=(P.x+56.864)/max(.04,-ray.x);
  vec2 pane=vec2(P.z-52.55,P.y)+ray.zy*path;
  float fall=1.-smoothstep(2.74,3.64,abs(pane.x));
  fall*=smoothstep(.12,.57,pane.y)*(1.-smoothstep(2.96,3.45,pane.y));
  float gap=abs(abs(pane.x)-1.01);
  float rail=smoothstep(.009,.072+.036*path,gap);
  float sky=fall*(.4+.6*rail)*smoothstep(.08,.36,-ray.x);
  float day=1.-step(.5,Phase);
  float rim=pow(1.-clamp(abs(dot(N,V)),0.,1.),4.);
  float steel=clamp((Pigment.r+Pigment.g+Pigment.b)*.68,.04,1.);
  vec2 bulb=zone+vec2(0.,.015)+ray.xz*(2.677-P.y)/max(.04,ray.y);
  vec2 pair=vec2(1.47,1.88);
  bulb-=pair*(2.*step(0.,dot(bulb,pair))-1.);
  float pendant=exp(-2.72*dot(bulb,bulb));
  vec3 shine=vec3(.85,.94,1.)*(sky*(.12+.78*day)+.12*rim);
  shine+=vec3(1.,.785,.56)*pendant*.77*smoothstep(.04,.28,ray.y);
  if(length(P.xz-vec2(-49.41,54.97))<.199&&P.y>1.14){
    float grain=sin(761.*P.y+.86*sin(P.x*473.));
    float glint=pow(abs(ray.x),19.)+.4*pow(abs(ray.z),9.);
    shine+=vec3(.73,.8,.85)*(.068+.26*glint+.021*grain);
  }
  return shine*steel;
`;

export const contact=`
  // Table tops overhang the steel pedestal. A narrower band darkens the
  // tile at each circular foot, with wider penumbrae below the seats.
  vec2 xy=P.xz-vec2(-39.5,39.5);
  float dx=abs(xy.x);
  float farRow=step(13.05,xy.y);
  float tx=dx-mix(11.86,12.96,farRow),tz=xy.y-mix(11.155,14.915,farRow);
  float foot=length(vec2(abs(tx)-.994,tz));
  vec2 edge=max(abs(vec2(tx,tz))-vec2(1.62,.37),vec2(0.,0.));
  float table=(1.-smoothstep(.0,.77,length(edge)))*.39;
  float shadow=table+.46*(1.-smoothstep(.303,.491,foot));
  vec2 bench=abs(vec2(dx-mix(11.95,13.05,farRow),xy.y-mix(10.09,15.98,farRow)));
  shadow+=.68*(1.-smoothstep(.28,.7,length(max(bench-vec2(2.31,.295),vec2(0.,0.)))));
  vec2 service=max(abs(P.xz-vec2(-49.12,55.21))-vec2(.47,.431),vec2(0.,0.));
  shadow+=.66*(1.-smoothstep(.05,.429,length(service)));
  float stoolZ=mix(abs(abs(P.z-50.54)-.352),abs(P.z-54.82-.704*clamp(floor((P.z-54.82)/.704+.5),-1.,1.)),farRow);
  shadow+=.67*(1.-smoothstep(.132,.321,length(vec2(P.x+55.841,stoolZ))));
  return 1.-min(.84,shadow);
`;

// The west door is open. Project the upper rail, centre sensor, exit sign
// and the glazing above the two breakfast counters onto the quarry tiles.
// P is in metres and SunScale converts the common profile to scene units.
export const dinerSun=`
  vec2 apron=P.xz-vec2(-56.864,52.55);
  if(Phase>.5||apron.x<-.23||apron.x>9.6||abs(apron.y)>4.12||P.y>.12)
    return vec3(0.,0.,0.);
  float run=max(0.,apron.x);
  float side=abs(apron.y+run*.34);
  float rayY=P.y+run*1.04;
  float pen=.021+run*.024;
  float slot=1.-smoothstep(1.-pen,1.+pen,side);
  float frame=smoothstep(.047,.048+pen,abs(rayY-2.886));
  float head=1.-smoothstep(3.26-pen,3.26+pen,rayY);
  float sensor=(1.-smoothstep(.121,.121+pen,side))*(1.-smoothstep(.056,.056+pen,abs(rayY-2.786)));
  float signMask=(1.-smoothstep(.48,.48+pen,side))*(1.-smoothstep(.14,.14+pen,abs(rayY-3.12)));
  float direct=head*slot*frame*(1.-sensor)*(1.-signMask);
  float rail=smoothstep(1.07,1.09+pen,side)*smoothstep(.027,.03+pen,abs(side-2.01));
  float glazing=head*frame*rail*smoothstep(1.2,1.54,rayY)*(1.-smoothstep(2.65,2.97,side));
  float ambient=(1.-smoothstep(.28,8.2,run))*(1.-smoothstep(1.,3.88,abs(apron.y)));
  float edgeGlow=exp(-1.62*abs(rayY-2.1)-2.34*max(side-.89,0.));
  // The clay scatters warm red light in every direction. Clear glaze
  // shows a stronger white return along the azimuth of the sun stripe.
  // Rough grout breaks up the highlight and keeps the brick edges visible.
  float seal=smoothstep(.032,.127,Stone.r);
  float azimuth=abs(V.z+.34*V.x)/max(.17,length(V.xz));
  float misalignment=azimuth/(.473-.075*seal);
  float gloss=1./(1.+pow(misalignment,6.));
  float incidence=1.-smoothstep(.41,.94,V.y);
  float visible=smoothstep(.02,.47,V.x)*incidence;
  vec3 clay=.182*(Stone+.016);
  vec3 glaze=vec3(.154,.129,.118)*(.43+.57*seal)*gloss*visible;
  vec3 sun=vec3(1.,.96,.868)*SunScale*(direct+.118*glazing+.032*edgeGlow);
  return (clay+glaze)*sun+ambient*vec3(.46,.56,.69)*(Stone+.018);
`;

// The narrow hood above the ceramic dado casts a deep shadow at its top.
// White tiles close to the door collect more of the parking court sky.
export const dinerTile=`
  float west=smoothstep(46.,50.,-P.x)*smoothstep(49.,51.,P.z);
  float shade=smoothstep(.7,2.6,P.y);
  float foot=1.-smoothstep(.23,.86,P.y);
  float window=1.-smoothstep(.7,5.7,abs(P.x+56.86));
  return mix(vec3(1.,1.,1.),vec3(.82,.91,.98)*(.56-.33*shade+.21*window-.23*foot),west);
`;

export const diffuser=`
  float across=abs(RoomPoint.x+39.5);
  float spacing=RoomPoint.z-30.5;
  float off=spacing-4.02*floor(spacing/4.02+.5);
  float dx=min(abs(across-11.94),abs(across-6.75));
  float radius=length(vec2(dx,off));
  float silk=.94+.035*sin(RoomPoint.z*218.)*sin(RoomPoint.x*223.);
  if(radius<.54&&RoomPoint.z>29.95&&RoomPoint.z<48.&&abs(RoomPoint.y-2.68)<.067){
    return silk*mix(.247,.157,smoothstep(.14,.52,radius));
  }
  vec2 center=vec2(across-11.86,RoomPoint.z-52.535);
  float small=length(abs(center)-vec2(1.47,1.88));
  if(small<.29&&abs(RoomPoint.y-2.68)<.04)return silk*mix(.297,.172,smoothstep(.04,.29,small));
  return 1.;
`;

// Daylight falling between the cinema canopy and the diner. Metres east,
// up and south. Both the city paving and the parking court use the same
// profile so there is no rectangular light cut at the material boundary.
// The eye adapts gradually along the west aisle and recovers on the apron.
export const sunCourt=`
  float east=P.x;
  float zone=smoothstep(-77.4,-74.3,east)*(1.-smoothstep(-57.72,-56.93,east));
  zone*=smoothstep(37.3,44.1,P.z)*(1.-smoothstep(55.67,60.9,P.z));
  zone*=1.-smoothstep(.12,.21,P.y);
  vec2 aisle=Eye.xz-vec2(-51.52,52.55);
  float adapted=(1.-smoothstep(4.9,8.8,abs(aisle.x)))*(1.-smoothstep(2.93,6.96,abs(aisle.y)));
  adapted*=1.-smoothstep(3.1,4.75,Eye.y);
  float skyView=1.-smoothstep(3.9,8.75,abs(P.z-52.0+.39*(east+64.)));
  float band=mix(.14,1.,skyView);
  return (Albedo+.044)*zone*band*vec3(1.,.965,.91)*(.94+15.4*adapted);
`;

// Bounced skylight on the storefronts across the parking court. Enclose
// the whole bay including its awning. Reflected light loses strength at
// ground level and away from the large opening in the roof line.
export const courtBounce=`
  vec3 toSky=vec3(-67.4,6.38,49.55)-P;
  float direct=max(0.,dot(N,toSky)/max(.05,length(toSky)));
  float fall=1.-smoothstep(6.4,17.4,length(toSky));
  float opening=smoothstep(55.35,59.,-P.x)*(1.-smoothstep(5.,7.2,P.y));
  float awning=1.-smoothstep(79.04,81.,-P.x);
  vec2 aisle=Eye.xz-vec2(-51.52,52.55);
  float adapted=(1.-smoothstep(4.9,8.8,abs(aisle.x)))*(1.-smoothstep(2.93,6.96,abs(aisle.y)));
  adapted*=1.-smoothstep(3.1,4.75,Eye.y);
  float lift=smoothstep(.11,.79,P.y);
  vec3 indirect=vec3(.88,.934,1.)*(.36+1.08*direct);
  vec3 spill=vec3(1.,.937,.868)*(.73+direct)*lift*adapted;
  return opening*fall*awning*((Albedo+.052)*indirect+(Albedo+.132)*spill*2.78);
`;

// Wide sky opening over the parking bays. Fall off under the marquee,
// outside the diner and above the parapet. No artificial fill at night.
export function courtLight(point,face,phase){
  return `
    if(${phase}<.5&&abs(${point}.x+68.)<13.&&abs(${point}.z-49.55)<17.&&${point}.y<7.2){
      vec3 P=${point},N=${face},Eye=cameraPosition,Albedo=diffuseColor.rgb;
      ${courtBounce.replace('return ','outgoingLight+=')}
    }`;
}
