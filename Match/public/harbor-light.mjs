// World metres. The road follows twenty 24 m chords. Sample the same
// centreline and grade in both clients to keep wheels above the deck.
export const spanZ=x=>1233+12*Math.sin(x*Math.PI/240);
export const spanY=x=>11.6-8.4*(x/240)**2;

// Local coordinates are relative to a vehicle's moving pivot. Rotate both
// lamp pairs with the same tangent as the body, including at the loop seam.
export const spanOffset=`
    float first=clamp(floor(along/24.)*24.,-240.,216.);
    float a=first*.01308996939;
    float bend=12.*sin(a);
    float slope=.5*(sin(a+.31415926536)-sin(a));
    float axis=1./sqrt(1.+slope*slope);
    float shoulder=sign(rate)*mix(5.86,1.95,step(14.,abs(rate)));
    float u=P.x-origin,v=P.z-1233.-shoulder;
    float dx=(u-slope*v)*axis;
    float across=(v+slope*u)*axis;
    float rise=11.6-8.4*first*first/57600.;
    float grade=-16.8*(first+12.)/57600.;
    float height=rise+grade*(along-first+dx);
    return vec3(along+dx-P.x,height,bend+slope*(along-first)+across-v);
`;

// Local pools of light on the causeway, at the lower landing, arena and
// shops. Apply to actual surfaces, never to the fixed review camera.
export const harborWash=`
    vec3 light=vec3(0.,0.,0.);
    if(P.z>1207.&&P.z<1259.&&abs(P.x)<242.){
      float dz=P.z-1233.-12.*sin(P.x*.01308996939);
      float deck=11.6-8.4*P.x*P.x/57600.;
      float level=P.y-deck;
      float u=P.x/24.;
      float row=floor(u);
      float dx=(fract(u)-.5)*24.;
      float randLamp=fract(sin(row*14.14+.74)*2381.73);
      float nearPool=exp(-.014*dx*dx-.020*(dz-5.1)*(dz-5.1));
      float farDelta=(fract((P.x+12.)/48.)-.5)*48.;
      float farPool=exp(-.011*farDelta*farDelta-.02*(dz+5.1)*(dz+5.1));
      float pool=(nearPool*(.48+.71*randLamp)+farPool*.96);
      float cut=(1.-smoothstep(9.22,9.75,abs(dz)))*(1.-smoothstep(.68,1.31,abs(level)));
      float asphalt=.68+min(.91,baseTint.r*2.12);
      light=vec3(1.,.468,.142)*cut*(.035+.41*pool)*asphalt;
      float buoy=exp(-abs(abs(dz)-5.4)*.85-abs(level+2.95)*.63);
      float across=abs(fract(u+.5)-.5)*24.;
      light+=mix(vec3(.29,.035,.74),vec3(.96,.015,.33),step(.2,fract(floor(u+.5)/3.)))
        *buoy*(1.-smoothstep(1.2,3.,across));
    }
    if(P.z>1030.&&P.z<1200.){
      vec2 radial=(P.xz-vec2(67.,1134.))*vec2(.74074,1.);
      float rim=length(radial);
      float wall=1.-smoothstep(.75,3.45,abs(rim-40.));
      float height=P.y;
      float front=exp(-abs(height-4.3)*.29)*wall;
      float band=exp(-abs(height-15.5)*.11)*wall;
      float inset=abs(fract((P.x-1.5)*.286)-.5);
      float mullion=smoothstep(.03,.088,inset);
      light+=vec3(1.,.62,.32)*front*(.09+.61*mullion);
      light+=vec3(.55,.36,.73)*band*(.094+.21*baseTint.r);
      float landing=(1.-smoothstep(0.,4.,abs(P.z-1110.)))*step(140.,P.x)*step(P.x,228.);
      float bay=fract(P.x*.207);
      float door=smoothstep(.018,.078,min(bay,1.-bay));
      light+=vec3(1.,.672,.318)*landing*door*exp(-abs(height-4.25)*.39);
      float floorGlow=exp(-abs(height-1.25)*.96);
      float pools=exp(-.21*abs(P.z-1184.))*(1.-smoothstep(17.,48.,abs(P.x-67.)));
      float strip=exp(-abs(P.z-1053.)*.24)+exp(-abs(P.z-1116.)*.26)*step(140.,P.x);
      float lamps=.23+.77*pow(.5+.5*cos(P.x*.54),4.);
      light+=vec3(.96,.582,.275)*(pools+strip)*lamps*floorGlow*.48;
    }
    return light;
`;

// Project lamp rows into the water using the viewer-to-surface ray. All
// coordinates including wave displacement use the same metre convention.
export const harborGlints=`
    float x=clamp(sea.x,-240.,240.);
    float deck=11.6-8.4*x*x/57600.;
    vec2 row=sea-(deck+6.6)*slope+jitter;
    vec2 pier=sea-max(1.,deck-2.9)*slope+jitter*.66;
    float d=abs(fract(row.x/24.)-.5);
    float bend=12.*sin(row.x*.01308996939);
    float span=exp(-.076*abs(row.y-1239.-bend))*(1.-smoothstep(231.,247.,abs(row.x)));
    float pierIndex=floor(pier.x/24.+.5);
    float post=exp(-abs(pier.x-24.*pierIndex)*.81-abs(pier.y-1238.4-12.*sin(pierIndex*.31415926536))*.109);
    float warm=.48+.71*fract(sin(floor(row.x/24.)*14.14+.74)*2381.73);
    vec3 foot=mix(vec3(.29,.035,.74),vec3(.96,.015,.33),step(.2,fract(pierIndex/3.)));
    vec3 lamps=vec3(1.,.47,.159)*(.13+.94*exp(-d*14.))*span*warm;
    lamps+=foot*post*step(abs(pierIndex),9.);
    vec2 wharf=sea-6.1*slope+jitter*.88;
    float e=abs(fract((wharf.x-146.)/11.+.5)-.5);
    float retail=exp(-.043*abs(wharf.y-1116.)-16.*e);
    lamps+=vec3(1.12,.67,.26)*retail*(1.-smoothstep(36.,49.,abs(wharf.x-184.)));
    vec2 quay=sea-3.7*slope+jitter*.76;
    float dock=abs(fract((quay.x+114.)/43.+.5)-.5)*43.;
    float marina=(1.-smoothstep(41.,53.,abs(quay.x+71.)))*(1.-smoothstep(46.,68.,abs(quay.y-1110.)));
    lamps+=vec3(.94,.58,.37)*marina*exp(-dock*.71-abs(fract((quay.y-1069.)/9.+.5)-.5)*4.);
    return lamps;
`;
