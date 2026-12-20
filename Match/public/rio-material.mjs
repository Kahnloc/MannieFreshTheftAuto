// Shared by Three and Unreal. Inputs are local X/Z in metres relative to
// Río, direction from the surface to the eye, and linear stone pigment.
// With no planar capture the pendants and sconces still travel correctly
// over the inlay as the observer crosses the room.
export const inlayLight=`
  vec2 aisle=vec2(abs(aisleP.x),aisleP.y);
  vec2 across=vec2(sign(aisleP.x)*aisleEye.x,aisleEye.z);
  float rise=max(.025,aisleEye.y);
  float viewEdge=1.-clamp(rise,0.,1.);
  float fresnel=.051+.37*viewEdge*viewEdge*viewEdge;
  float occlusion=.58+.42*smoothstep(8.91,9.63,aisle.x);
  float screenEnd=max(0.,abs(aisle.y+4.)-2.95);
  occlusion=mix(occlusion,1.,smoothstep(0.,.66,screenEnd));
  // Clouded finish interrupts long glints along the stone veins.
  float fleck=clamp(dot(stone,vec3(.3,.55,.15)),0.,1.);
  float polish=.74+.26*smoothstep(.01,.29,fleck);
  vec2 delta=aisle-vec2(11.94,-9.+4.02*clamp(floor((aisle.y+11.01)/4.02),0.,4.));
  float pool=exp(-.46*dot(delta,delta));
  vec2 hit=aisle-across*(2.623/rise);
  float closest=-9.+4.02*clamp(floor((hit.y+11.01)/4.02),0.,4.);
  vec2 lens=hit-vec2(11.94,closest);
  lens.y*=.49+.51*rise;
  float spread=.116+.31*viewEdge;
  float disc=1.-smoothstep(.414-spread,.494+spread,length(lens));
  float halo=exp(-dot(lens,lens)*.96);
  vec3 pendant=vec3(1.,.727,.482);
  vec3 film=pendant*(disc*.59+halo*.21);
  // Intersect the sightline with the near side of the brass screen.
  // Two wall sconces and three narrow vertical lamps face each aisle.
  if(across.x>.015){
    float run=(aisle.x-8.775)/across.x;
    float along=aisle.y-across.y*run+4.;
    float altitude=.083+rise*run;
    float gap=along+.57-2.296*clamp(floor((along+1.718)/2.296),-1.,1.);
    float soft=.043+.026*run;
    float sideLamp=exp(-abs(gap)/soft)*(1.-smoothstep(.28,.54+soft,abs(altitude-2.68)));
    float endLamp=exp(-abs(abs(along)-3.036)/(soft+.069))*
      (1.-smoothstep(.45,.69+soft,abs(altitude-2.36)));
    float rails=exp(-abs(abs(fract((along+.57)/1.148)-.5)-.5)/.052);
    float panel=(1.-smoothstep(2.89,3.14,abs(along)))*(1.-smoothstep(3.1,3.85,altitude));
    film+=pendant*(sideLamp*.63+endLamp*.78+.063*panel*rails);
  }
  // Thin reflected ceiling strip, cut short at each beam.
  vec2 ceilingHit=aisle-across*(4.082/rise);
  float slot=exp(-abs(ceilingHit.x-9.13)/(.044+.19*viewEdge));
  float span=1.-smoothstep(9.66,10.45,abs(ceilingHit.y+.96));
  float beam=1.-smoothstep(.427,.485,abs(fract((ceilingHit.y+9.)/4.02+.5)-.5));
  film+=pendant*slot*span*(.095+.28*beam);
  // The ceiling is a large diffuse reflector. It fills the dark stone
  // between bright glints, losing contrast where the sealant has worn.
  // Carry the broad reflection under the beam breaks at grazing angles.
  float rib=abs(fract((ceilingHit.y+9.)/4.02+.5)-.5);
  float shadow=1.-.24*smoothstep(.26,.49,rib)*rise;
  float vault=1.-smoothstep(1.36,5.88,abs(ceilingHit.x-10.48));
  float cloud=sin(4.41*aisle.x+1.15*aisle.y)*sin(3.73*aisle.y-aisle.x);
  float wax=(.94+.06*cloud)*(.83+.17*polish);
  float canopy=(.57+.43*vault)*shadow*(.028+.39*fresnel);
  vec3 skyReturn=vec3(.79,.87,.77)*canopy*wax;
  vec3 fill=stone*(vec3(.149,.191,.193)+.187*pendant*pool);
  return occlusion*(fill+skyReturn+film*polish*fresnel);
`;

// Dark patinated bronze, with exposed edges at the ribs. The well of a
// pendant is much darker than the bright diffuser on its underside.
export const aisleMetal=`
  vec2 sideP=vec2(abs(P.x+39.5),P.z-39.5);
  if(sideP.y< -11.15||sideP.y>8.45||sideP.x<6.1||sideP.x>12.6)return 1.;
  float along=sideP.y+9.-4.02*clamp(floor((sideP.y+11.01)/4.02),0.,4.);
  float dx=min(abs(sideP.x-11.94),abs(sideP.x-6.75));
  if(P.y>2.695&&P.y<3.38&&length(vec2(dx,along))<.568)return .21;
  if(P.y<.11&&abs(sideP.x-10.31)<1.584)return .32;
  if(abs(sideP.x-8.1)<.79&&abs(sideP.y+4.)<3.17){
    float edge=1.-clamp(abs(dot(N,V)),0.,1.);
    float grain=sin(81.*P.y+3.3*sin(37.*sideP.y));
    float lampFalloff=1.-smoothstep(.17,1.44,abs(P.y-2.42));
    return .488+.33*edge*edge+.028*grain+.096*lampFalloff;
  }
  return 1.;
`;

export const aisleLamp=`
  vec2 here=vec2(abs(P.x+39.5),P.z-39.5);
  if(here.y< -11.15||here.y>8.45)return 1.;
  if(P.y>4.14&&P.y<4.18&&abs(here.x-9.13)<.033)return .114;
  if(abs(here.x-8.1)<.79&&abs(here.y+4.)<3.17)return .53;
  if(P.y>2.69&&P.y<2.75&&abs(here.x-11.94)<.55)return .73;
  return 1.;
`;

// Light scattered by the pair of long opal end lamps into the recesses
// of the woodwork and through the brass return. The heel remains dark.
export const screenBounce=`
  vec2 panelP=vec2(abs(P.x+39.5)-8.1,P.z-35.5);
  float zone=(1.-smoothstep(.65,1.24,abs(panelP.x)))*
    (1.-smoothstep(3.11,3.73,abs(panelP.y)));
  float span=abs(abs(panelP.y)-3.036);
  float dy=max(0.,abs(P.y-2.36)-.61);
  float opal=1./(1.+2.26*(span*span+dy*dy));
  float kick=smoothstep(.078,.82,P.y)*(1.-smoothstep(3.48,4.2,P.y));
  return zone*kick*vec3(1.,.715,.483)*(.009+.029*opal);
`;
