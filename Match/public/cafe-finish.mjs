// Shared fragments for the two pavilion batches. Inputs use game metres,
// linear RGB and normals in the east/up/south coordinate system. The UE
// material build translates the four GLSL spellings used in these fragments.
export const coordinates=`
  vec3 axis=abs(N);
  vec2 planar=axis.y>max(axis.x,axis.z)?P.xz:vec2(axis.x>axis.z?P.z:P.x,P.y);
  return planar*vec2(.86,.67);
`;
export const albedo=`
  float id=floor(Tag.x+.5);
  float a=Tag.y;
  vec3 pigment=Dye.rgb;
  float timber=clamp((Wood.r-.19)*3.35+.64,.16,1.64);
  float vein=clamp((Stone.g-.34)*3.35+.70,.14,1.4);
  float grain=clamp((Cloth.r-.40)*2.92+.81,.23,1.14);
  if(id==1.)pigment*=timber*vec3(.90,.82,.81);
  if(P.x>90.&&id==1.&&abs(P.y-4.62)<.012){
    // Inset veneer panels span the two lamp rows. Filter the joints at
    // grazing angles, where the panel width can fall below a pixel.
    vec2 panel=vec2((P.x-98.68)/1.81,(P.z+(P.z< -62.5?77.15:47.85))/1.835)+.5;
    vec2 limit=abs(fract(panel)-.5);
    vec2 footprint=max(fwidth(panel),vec2(.001,.001));
    vec2 reveal=smoothstep(vec2(.491,.491)-footprint,vec2(.498,.498)+footprint,limit);
    reveal*=1.-smoothstep(vec2(.016,.016),vec2(.068,.068),footprint);
    float leaf=.95+.05*cos(3.12*floor(panel.x)+1.74*floor(panel.y));
    pigment*=leaf*(1.-.67*max(reveal.x,reveal.y));
  }
  if(id==2.)pigment*=vec3(.87,.81,.80)*(.76+.24*grain);
  if(id==3.)pigment*=vein*vec3(.91,.95,.98);
  if(id==4.){
    // The seams compress the cushion. Increase grazing response on the nap.
    float piping=abs(fract((P.x-19.21)*5.1+.5)-.5);
    float seam=smoothstep(.009,.049,piping);
    pigment*=grain*(.52+.48*seam)*(.56+.44*smoothstep(.0,.25,a));
  }
  if(id==7.){
    vec2 tile=abs(fract(P.xz*6.25)-.5);
    float grout=smoothstep(.446,.5,max(tile.x,tile.y));
    pigment*=vec3(.32,.38,.43)*(.56+.36*vein+.39*grout);
  }
  if(id==5.){
    // The labels follow each bottle, including its curved sides.
    float band=step(.158,a)*step(a,.522);
    float seal=step(.89,a);
    // Keep the ink and foil within the paper. Tint from the base glass so
    // each curved label stays continuous across the whole bottle.
    float printed=step(.247,a)*step(a,.47);
    float ink=smoothstep(.28,.81,fract(a*29.))*printed;
    float ribbon=step(.355,a)*step(a,.414);
    vec3 paper=mix(vec3(.5,.364,.17),vec3(.167,.31,.27),step(.075,Dye.g));
    vec3 wrap=paper*(1.-.53*ink)*(.64+.36*timber);
    wrap=mix(wrap,Dye.rgb*.37,ribbon);
    pigment=mix(pigment*(.59+.19*a),wrap,band);
    pigment=mix(pigment,vec3(.5,.235,.093),seal);
  }
  if(id==6.){
    float lip=step(.947,a);
    float foot=1.-smoothstep(.014,.087,a);
    pigment=mix(pigment*.44,vec3(.21,.118,.063),step(.79,a));
    pigment=mix(pigment,vec3(.61,.46,.31),max(lip,foot));
    if(a>.999) pigment=vec3(.086,.021,.018);
  }
  if(id==0.){
    pigment*=.72+.16*vein;
    if(abs(abs(P.z+32.88)-7.97)<.15&&P.y>.866&&P.y<.949&&abs(P.x-19.21)<.74){
      float crust=(1.-smoothstep(.918,.926,P.y))*smoothstep(.869,.876,P.y);
      pigment*=1.+crust*(.68*(grain-.64)+.079*sin(P.y*590.));
      pigment*=1.-.46*crust*exp(-abs(P.y-.894)*552.);
    }
  }
  // Contact along each shelf, under the lip and between seat and backrest.
  float shelf=step(21.64,P.x)*step(P.x,21.98)*step(1.1,P.y)*step(P.y,2.92);
  float above=fract((P.y-1.142)/.564);
  float ao=1.-shelf*(.43*exp(-above*14.)+.32*exp((above-1.)*11.));
  ao*=.53+.47*smoothstep(.05,.38,P.y);
  float counter=step(19.3,P.x)*step(P.x,20.17)*step(P.y,1.005);
  ao*=1.-counter*.56*exp((min(P.y,1.)-1.)*12.);
  float booth=abs(abs(P.z+32.88)-7.97);
  if(id==3.&&booth<.55){
    float d=length(vec2(P.x-19.21,booth));
    ao*=.31+.69*smoothstep(.065,.168,d);
    ao*=.36+.64*smoothstep(.138,.212,length(vec2(abs(P.x-19.21)-.573,booth)));
    float cup=length(vec2(abs(P.x-19.21)-.366,booth-.164));
    ao*=.19+.81*smoothstep(.033,.106,cup);
  }
  return pigment*ao;
`;
export const highlights=`
  float id=floor(Tag.x+.5);
  vec3 reflected=reflect(-V,N);
  float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
  if(P.x>90.){
    float north=1.-step(-62.5,P.z);
    float along=P.z+mix(47.85,77.15,north);
    vec3 neon=mix(vec3(1.,.014,.227),vec3(.019,.66,1.),north);
    vec3 honey=vec3(1.,.487,.183);
    float band=exp(-1.34*abs(P.y-5.19));
    float level=fract((P.y-5.61)/3.62);
    float sill=exp(-14.*abs(level-.899))*smoothstep(5.7,6.8,P.y);
    float endCap=smoothstep(5.68,7.9,abs(along));
    float turn=clamp(.5+.5*N.x,.0,1.);
    float slot=clamp(floor(along/3.67+.5),-3.,3.);
    vec2 pendant=vec2(min(abs(P.x-98.68),abs(P.x-102.3)),along-slot*3.67);
    if(N.y<-.95&&abs(P.y-4.62)<.012){
      // Only the narrow reveal receives the neon directly. Trace the
      // curved return too, instead of extending the strip past the end.
      float edgeDist=max(0.,5.83-length(vec2(P.x-100.,max(0.,abs(along)-8.4))));
      float strip=exp(-1.28*edgeDist);
      float d2=dot(pendant,pendant);
      float globe=(.64+.09*cos(slot*2.04))/(1.+3.25*d2);
      vec3 rose=mix(vec3(1.,.063,.455),vec3(.031,.53,1.),north);
      vec3 lamp=vec3(1.,.52,.22)*globe;
      // Warm indirect bounce from the glass and brass. Leave the edge
      // saturated and let the pendants pick out small pools of light.
      float indirect=.24+.092*cos(along*1.712)*cos((P.x-98.68)*1.736);
      vec3 diffuse=vec3(.18,.112+indirect,.159)+rose*(.207+.74*strip)+lamp;
      return Dye.rgb*diffuse+(.014+.073*strip+.064*rim)*rose+lamp*.047;
    }
    float pool=exp(-.66*dot(pendant,pendant)-.56*abs(P.y-4.08));
    float fascia=1.-smoothstep(.17,.24,abs(P.y-5.19));
    vec3 lighting=neon*(band*1.69+sill*.71+endCap*.31+fascia*.61);
    lighting+=honey*(.112+.17*turn+1.18*pool+.083*max(-N.y,0.));
    if(P.y<4.6&&P.x>96.&&P.x<102.){
      vec2 delta=vec2(P.x-99.61,(P.z+mix(54.5,70.5,north))/.701);
      float ring=length(delta);
      float stain=exp(-abs(ring-1.43)*1.19-.58*abs(P.y-3.44));
      lighting+=neon*stain*.92;
      if(P.y<2.3&&N.y>.5){
        vec2 traced=delta+vec2(reflected.x,reflected.z/.701)*(3.5-P.y)/max(.34,reflected.y);
        float reach=length(traced);
        float flare=exp(-min(abs(reach-1.54),abs(reach-1.31))*14.);
        lighting+=neon*(flare*1.72+.13*stain);
      }
    }
    // Local grazing spill on the recessed glazed display case and
    // bronze partitions along the back of the bar.
    if(P.x<97.44&&P.y<4.6){
      float overhead=exp(-abs(P.y-3.46)*1.46);
      float foot=exp(-abs(P.y-.52)*2.37);
      float bay=abs(along)-3.1;
      lighting+=honey*(.11+.56*overhead+.42*foot)+neon*.43*(.54+.46*cos(bay*2.66));
    }
    float edge=exp(-abs(reflected.y-.14)*10.);
    float lacquer=(id==2.||id==5.)?1.:.125;
    return lighting*(Dye.rgb+.023)+lacquer*(.17*edge+.19*rim)*(neon*.77+honey*.3);
  }
  if(id==7.){
    // Two oblique wave trains, attenuated where subpixel. Sample the
    // luminous rails and overhanging canopy along the reflected ray.
    vec2 bank=vec2(4.79,3.17)-abs(P.xz-vec2(25.88,-17.74));
    float shore=min(bank.x,bank.y);
    vec2 tiled=P.xz-vec2(25.88,-17.74);
    float detail=1.-smoothstep(.041,.22,length(fwidth(tiled)));
    float wind=dot(tiled,vec2(5.17,2.38))+.95*sin(tiled.y*3.7+Seconds*.91)-Seconds*1.74;
    float swell=dot(tiled,vec2(-1.78,7.92))+Seconds*1.22;
    float chop=sin(wind*2.08+swell)+sin(swell*3.25-.71*Seconds);
    vec2 slope=vec2(cos(wind),cos(swell))*.032+vec2(.023,-.016)*chop*detail;
    vec3 skyRay=reflect(-V,normalize(vec3(slope.x,1.,slope.y)));
    vec2 rail=(sign(skyRay.xz)*vec2(4.79,3.17)-tiled)/
              (sign(skyRay.xz+.00001)*max(abs(skyRay.xz),vec2(.0002,.0002)));
    float intercept=max(0.,min(rail.x,rail.y))*skyRay.y;
    float waterLine=exp(-abs(intercept-.064)*24.);
    // Trace the surface to the south end of the actual rounded eave.
    // Each return intersects a cylindrical band or the long straight wall.
    vec2 delta=P.xz-vec2(17.38,-27.79);
    float dotRay=dot(delta,skyRay.xz);
    float lens=max(.0001,dot(skyRay.xz,skyRay.xz));
    float disc=dotRay*dotRay-lens*(dot(delta,delta)-24.9);
    float radiusHit=(-dotRay-sqrt(max(0.,disc)))/lens;
    float wallHit=(P.x-22.36)/max(.001,-skyRay.x);
    float straight=step(.0,wallHit)*step(P.z+wallHit*skyRay.z,-27.79);
    float path=mix(radiusHit,wallHit,straight);
    float roofHeight=P.y+path*skyRay.y;
    float arc=max(straight,step(0.,disc))*smoothstep(0.,1.,path);
    float pink=arc*exp(-min(abs(roofHeight-5.09),abs(roofHeight-5.39))*3.9);
    float lobby=arc*smoothstep(.2,1.1,roofHeight)*(1.-smoothstep(3.2,4.68,roofHeight));
    float grill=fract((P.x+path*skyRay.x)*.42);
    float posts=smoothstep(.08,.18,grill)*(1.-smoothstep(.84,.96,grill));
    float focus=pow(max(.0,.50+.23*cos(wind+swell)+.26*cos(swell*.72-wind)),7.);
    vec3 reflectedHall=vec3(1.,.015,.143)*pink*1.39+vec3(.31,.118,.036)*lobby*(.12+.88*posts);
    return vec3(.004,.018,.024)+vec3(.051,.31,.29)*(.41*exp(-4.*max(0.,shore))+.36*waterLine+.38*detail*focus)
       +rim*vec3(.014,.021,.041)+(.23+.77*rim)*reflectedHall;
  }
  if(P.z> -22.&&P.x>20.5){
    vec2 region=P.xz-vec2(25.88,-17.74);
    bool endWall=abs(region.y)>3.17&&abs(region.x)<4.8;
    float along=endWall?region.x*sign(region.y):-region.y*sign(region.x);
    float stepSize=endWall?.958:1.017143;
    float bays=endWall?10.:7.;
    float axis=along/stepSize+.5*(bays-1.);
    float spacing=abs(axis-3.*floor(axis/3.+.5))*stepSize;
    float fixture=exp(-9.*length(vec2(spacing,P.y-.39)));
    return vec3(1.,.48,.16)*fixture*.73+vec3(.063,.025,.011)*Dye.rgb;
  }
  float metal=1.-step(.5,abs(id-2.));
  float velvet=1.-step(.5,abs(id-4.));
  float glass=step(4.5,id);
  float stone=1.-step(.5,abs(id-3.));
  vec3 orange=vec3(1.,.613,.294);
  // View-dependent glints from the two light rails over the counter.
  float above=max(.06,reflected.y);
  vec2 hit=P.xz+reflected.xz*max(.05,3.94-P.y)/above;
  vec2 offset=vec2(abs(hit.x-17.72)-3.18,1.835-3.67*fract((hit.y+34.715)/3.67));
  float reach=1.-smoothstep(7.5,10.2,abs(hit.y+32.88));
  float lamps=exp(-dot(offset,offset)*1.48)*reach*smoothstep(.055,.17,reflected.y);
  float stripe=pow(max(0.,dot(reflected,normalize(vec3(-.976,.09,.23)))),16.);
  float pearl=exp(-abs(reflected.y-.29)*4.3)*pow(abs(sin(reflected.z*8.4+reflected.x*2.)),9.);
  float gain=.016+.19*metal+.195*stone+.142*glass;
  vec3 environment=orange*(lamps*1.71+pearl*.88+rim*.25)
    +vec3(1.,.044,.29)*stripe*.84+vec3(.087,.37,.61)*pow(max(reflected.z,0.),13.);
  vec3 sheen=gain*environment+velvet*rim*vec3(.071,.05,.041);
  if(abs(abs(P.z+32.88)-7.97)<.51&&P.y>.842&&P.y<1.02&&abs(P.x-19.21)<.91){
    vec3 lamp=vec3(19.21,1.016,-32.88+sign(P.z+32.88)*7.97)-P;
    float glint=pow(max(0.,dot(normalize(lamp),reflected)),28.);
    float bounce=.56+.44*dot(N,normalize(lamp));
    sheen+=orange*(.31*glint+.37*Dye.rgb*bounce)/(1.+dot(lamp,lamp)*2.96);
  }
  if(id==5.)sheen+=Dye.rgb*(.07+.27*rim)+orange*pow(abs(dot(N,V)),8.)*.025;
  if(id==6.)sheen+=orange*(.12*rim+pow(abs(dot(N,V)),21.)*.173);
  float spill=exp(-1.37*abs(P.y-4.24))*(1.-smoothstep(13.75,21.3,P.x));
  float base=exp(-2.6*abs(P.y-.62))*(1.-smoothstep(18.,20.,P.x));
  sheen+=vec3(1.,.022,.285)*(.052*spill+.037*base)*(.17+max(0.,-N.x)+.55*max(0.,-N.y));
  return sheen*(.22+.78*smoothstep(.12,.74,P.y));
`;
export const cabinet=`
  float dz=P.z+32.88;
  float across=abs(fract(dz/1.55)-.5)*2.;
  float height=fract((P.y-1.143)/.564);
  float halo=exp(-3.84*(1.-height));
  float corner=1.-smoothstep(.57,1.,across);
  float compartment=.25+.75*corner;
  float edge=compartment*(.29+.71*smoothstep(.018,.32,height));
  float glint=pow(max(0.,sin(dz*6.19+P.y*.23)),11.);
  vec3 spill=mix(vec3(.247,.017,.074),vec3(.19,.069,.053),smoothstep(.63,4.33,abs(dz)));
  return (Dye.rgb*vec3(.24,.17,.41)+spill*halo)*edge
    +vec3(.031,.009,.018)*glint;
`;
