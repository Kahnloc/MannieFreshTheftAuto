// Local metres across and above the road, measured on the fitted shells.
// Both renderers use these optics on the existing red lens sections. Amber
// turn indicators, reversing lights and the painted body keep their finishes.
export const rearOptics=`
  float x=abs(faceM.x);
  float y=faceM.y;
  float envelope=1.;
  float spill=.04;
  float intensity=0.;
  float flute=0.;
  if(lampKind<9.5){
    // Eight corrugated rows wrap from the boot around the quarter panel.
    float crown=smoothstep(.334,.358,x)*(1.-smoothstep(.661,.716,x));
    float rise=smoothstep(.528,.54,y)*(1.-smoothstep(.727,.75,y));
    float running=1.-smoothstep(.599,.62,y);
    float relay=1.-smoothstep(.55,.574,x);
    vec2 a=(vec2(x,y)-vec2(.420,.570))/vec2(.066,.024);
    vec2 b=(vec2(x,y)-vec2(.574,.570))/vec2(.055,.024);
    vec2 c=(vec2(x,y)-vec2(.48,.684))/vec2(.055,.044);
    float hot=exp(-dot(a,a))+.84*exp(-dot(b,b));
    float stop=exp(-dot(c,c));
    float centreStrip=step(.88,y)*(1.-smoothstep(.155,.177,x));
    intensity=crown*rise*(running*(.46+2.82*hot)+relay*(.075+stop*(.19+2.28*brake)));
    intensity+=centreStrip*(.04+1.65*brake);
    envelope=.42+.58*crown;
    flute=(y-.528)/.0276;
    spill=.04+.12*running+.09*brake;
  }else if(lampKind<10.5){
    // Two bulbs behind the vertical striations of the coupé.
    vec2 q=(vec2(x,y)-vec2(.477,.673))/vec2(.122,.088);
    vec2 leftBulb=(q+vec2(.48,0.))*vec2(2.72,1.67);
    vec2 rightBulb=(q-vec2(.43,0.))*vec2(2.52,1.59);
    envelope=1.-smoothstep(.81,1.04,max(abs(q.x),abs(q.y)));
    intensity=envelope*(.28+2.*exp(-dot(leftBulb,leftBulb))+
      (1.26+1.39*brake)*exp(-dot(rightBulb,rightBulb)));
    spill=.083;
    flute=x/.016;
  }else{
    vec2 hub=lampKind<11.5?vec2(.064,.954):vec2(.041,.931);
    vec2 q=(vec2(x,y)-hub)*vec2(29.,53.);
    intensity=.36+2.2*exp(-dot(q,q));
    flute=x*108.;
    spill=.115;
  }
  float rib=cos(6.2831853*(flute-.54));
  float prism=sin(741.*x)*sin(618.*y);
  float clarity=1.-smoothstep(3.,18.,rangeM);
  float glass=1.+clarity*(.235*rib+.104*prism);
  float facing=.42+.58*smoothstep(.08,.86,cosView);
  float source=power*(spill+intensity)*glass*facing;
  // Deep red at the perimeter, pale orange at the filament, cool glints
  // over the outer ridges. Filter small grooves with viewing distance.
  float whiteHot=smoothstep(1.75,7.9,source);
  vec3 tint=mix(vec3(.93,.004,.002),vec3(1.,.101,.044),whiteHot);
  float fleck=clarity*envelope*pow(max(0.,rib),14.)*(.17+.15*prism);
  vec3 tailLight=tint*source+vec3(.86,.29,.34)*fleck*(.39+.61*cosView);
`;
