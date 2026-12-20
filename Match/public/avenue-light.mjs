// Sol Avenue in metres, +Y up. Also consumed by Tools/UnrealMaterials.py.
// Ground lights rake across bark. A weaker transmitted component carries
// the color up into the leaflets, including those seen from below.
export const palmFill=`
  if(abs(pointM.x)<26. && abs(pointM.z+53.)<78. && pointM.y<19.){
    float area=(1.-smoothstep(16.,26.,abs(pointM.x)))*(1.-smoothstep(57.,78.,abs(pointM.z+53.)));
    float row=1.-smoothstep(1.2,5.5,abs(abs(pointM.x)-13.86));
    row=max(row,1.-smoothstep(2.4,6.1,length(pointM.xz-vec2(27.93,-12.5))));
    float wash=area*row*(1.-smoothstep(12.,19.,pointM.y));
    float blue=smoothstep(55.,76.,-pointM.z);
    vec3 bright=mix(vec3(1.,.045,.23),vec3(.032,.69,1.),blue);
    float pinkSide=max(0.,N.x*sign(pointM.x)*.69-N.z*.66-N.y*.34);
    float amberSide=max(0.,N.x*sign(pointM.x)*.52+N.z*.79-N.y*.32);
    float shaft=1./(1.+.024*pointM.y*pointM.y);
    float fibre=dot(bark,vec3(.51,.38,.11));
    vec3 hue=bright*(pinkSide*pinkSide*1.82+.052)+vec3(1.,.43,.128)*amberSide*amberSide*.86;
    vec3 trunk=hue*(.041+fibre*4.1)*(.19+shaft);
    vec3 leaf=hue*(.017+fibre*.86)*(.26+.74*max(0.,-N.y));
    // A palm canopy catches light from the next shopfront as well as
    // the small luminaires at the foot of the trunk.
    float edge=smoothstep(.25,.94,abs(N.x*.68+N.z*.72));
    float high=smoothstep(3.,8.,pointM.y);
    vec3 signLight=mix(vec3(1.,.086,.245),vec3(.05,.68,1.),blue);
    leaf+=signLight*(.015+fibre*.42)*(.12+.88*edge)*high;
    // Side light penetrates the leaflets along the edge of the arcade.
    float hotEdge=pow(max(0.,.83*N.z-.46*sign(pointM.x)*N.x+.27*N.y),2.);
    vec3 rimLight=mix(vec3(1.,.39,.128),vec3(.96,.046,.28),smoothstep(3.,8.,pointM.y));
    trunk+=rimLight*hotEdge*(.062+.79*fibre)*(.35+shaft);
    leaf+=rimLight*edge*edge*high*(.023+.45*fibre);
    addLight+=wash*mix(trunk,leaf,leaves);
  }
  if(pointM.x>95. && pointM.x<147. && abs(pointM.z+62.5)<47.){
    float farSide=smoothstep(120.,134.,pointM.x);
    vec3 stripHue=mix(vec3(1.,.025,.24),vec3(.018,.6,1.),1.-smoothstep(-70.,-57.,pointM.z));
    vec3 stripN=normalize(vec3(-1.,(5.2-pointM.y)*.16,.21));
    float pinkEdge=max(0.,dot(stripN,N));
    float warmEdge=max(0.,dot(N,normalize(vec3(.56,-.72,-.67))));
    float fibre=dot(bark,vec3(.38,.52,.1));
    float crown=mix(.89,.62,leaves);
    vec3 keyLight=stripHue*(.061+1.25*pinkEdge*pinkEdge)*mix(1.,.32,farSide);
    keyLight+=vec3(1.,.46,.137)*(.05+.87*warmEdge*warmEdge)*mix(.64,1.,farSide);
    addLight+=keyLight*(.039+1.36*fibre)*crown;
  }
`;

// The same two rows of fixtures and seawall lanterns rake across moving
// pedestrians. Both engines supply world position and normal in metres.
export const arcadeCrowd=`
  if(guestWS.x>95.&&guestWS.x<143.&&abs(guestWS.z+62.5)<45.){
    float seawall=smoothstep(122.,135.,guestWS.x);
    vec3 lens=mix(vec3(1.,.024,.187),vec3(.035,.65,1.),1.-smoothstep(-69.,-56.,guestWS.z));
    float stripSide=max(0.,dot(faceWS,normalize(vec3(-.97,.56,.32))));
    vec3 lantern=normalize(vec3(.82,mix(.71,-.36,seawall),.49));
    float glowSide=max(0.,dot(faceWS,lantern));
    vec3 colour=lens*(.15+1.09*stripSide)*mix(1.,.33,seawall)
      +vec3(1.,.552,.253)*(.135+.91*glowSide);
    crowdLight=colour*(wardrobeColor+.016+rim*.15);
  }
`;

// Intersect the view's reflected ray with the pink hotel canopy and
// gallery courses, then project a streak below the nearest lit palm.
// Local grit perturbs the reflection across and along the ray separately.
export const avenueGlints=`
  // Mirror the three suspended street lamps onto the wet east road.
  // Separate the angular width across the reflection from the longer
  // footprint along the road. Both move with the player's actual eye.
  if(eye.y>0. && abs(p.x-121.)<18. && abs(p.y+86.)<78.){
    float horizontal=max(.001,length(eye.xz));
    vec2 forward=-eye.xz/horizontal;
    vec2 transverse=vec2(forward.y,-forward.x);
    float coarse=sin(18.3*p.y+.92*sin(p.x*5.31)+.66*grain.x);
    float band=sin(p.x*11.28+coarse*.61+grain.y);
    // The wet film collects in shallow grooves between patches of tar.
    // Break up the long streaks in world space so they stay on the road.
    float grooves=sin(3.21*p.y+.74*band+1.41*grain.y+.57*coarse);
    float cracks=smoothstep(-.61,.73,coarse+.55*grain.x+.67*grooves);
    float damp=.21+.79*cracks;
    for(int fixture=0;fixture<3;fixture++){
      vec3 lampM=fixture==0?vec3(114.65,7.94,-85.30):
                 fixture==1?vec3(121.40,6.89,-86.87):vec3(127.30,6.09,-88.25);
      vec2 deltaM=lampM.xz-p;
      float depth=dot(deltaM,forward);
      float reach=max(0.,depth);
      float widthM=fixture==1?.262+.015*reach:.31+.018*reach;
      float lateral=dot(deltaM,transverse)/widthM+.89*grain.x+.42*coarse;
      float slope=(reach*eye.y-lampM.y*horizontal)/(.47+.051*reach)+1.07*grain.y+.51*band+.35*grooves;
      float lobe=exp(-abs(lateral)*1.42-abs(slope)*1.04);
      float core=exp(-abs(lateral)*3.4-abs(slope)*1.34);
      vec3 tint=fixture==1?vec3(.014,.615,1.):vec3(1.,.009,.307);
      float rangeFalloff=smoothstep(.3,3.,depth)*(1.-smoothstep(54.,78.,reach));
      shine+=spanPower*rangeFalloff*damp*(tint*(lobe*1.06+core*1.78)+vec3(.27,.15,.084)*core);
    }
  }
  // A wet lane returns a stretched image of each fascia and the upper
  // window rows. Intersect the ray with the actual street-side wall.
  if(p.x>102.&&p.x<144.&&p.y<0.&&p.y> -121.&&eye.y>0.&&eye.x>.045){
    float run=max(0.,(p.x-106.02)/eye.x);
    float along=p.y-eye.z*run+grain.x*(.23+.097*run);
    float centre=along> -62.5?-47.85:-77.15;
    float drift=abs(along-centre);
    float onWing=1.-smoothstep(11.1,14.44,drift);
    float cone=.28+run*.046;
    float level=eye.y*run+grain.y*cone*.92;
    vec3 stripHue=along> -62.5?vec3(1.,.014,.239):vec3(.007,.63,1.);
    float curved=1.-.64*smoothstep(8.,14.,drift);
    float ribbon=exp(-abs(level-5.19)/cone);
    float warm=exp(-abs(level-3.92)/(.69+cone));
    float pane=abs(fract((along-centre)/4.2)-.5);
    float floorDelta=abs(fract((level-5.61)/3.62)-.5);
    float windows=(1.-smoothstep(.29,.49,floorDelta))*(1.-smoothstep(.32,.49,pane))
      *smoothstep(5.8,7.,level)*(1.-smoothstep(15.6,20.,level));
    float weight=curved*onWing*smoothstep(.4,4.,run)*(1.-smoothstep(60.,105.,run));
    shine+=weight*(stripHue*ribbon*1.81+vec3(1.,.373,.142)*(.45*warm+.32*windows));
  }
  if(abs(p.x)<24. && abs(p.y+48.)<72. && eye.y>0.){
    float horizon=max(.01,length(eye.xz));
    vec2 bearing=-eye.xz/horizon;
    if(bearing.x<-.02 && p.x>-18.7){
      float rayM=(p.x+18.72)/(-bearing.x);
      float depthM=-p.y-bearing.y*rayM+grain.x*(.45+.056*rayM);
      float heightM=rayM*eye.y/horizon;
      float widthM=.23+.049*rayM;
      float level=heightM+grain.y*widthM*.84;
      float hotel=(1.-smoothstep(15.5,19.,abs(depthM-40.)));
      float gallery=(1.-smoothstep(14.,18.,abs(depthM-85.5)));
      float gain=smoothstep(1.,5.,rayM)*(1.-smoothstep(58.,120.,rayM))*smoothstep(.022,.17,-bearing.x);
      float rose=hotel*exp(-abs(level-5.24)/widthM)+gallery*exp(-abs(level-4.81)/widthM);
      float ice=gallery*(exp(-abs(level-11.08)/widthM)+.62*exp(-abs(level-14.71)/widthM));
      shine+=gain*(vec3(1.,.012,.199)*rose*1.38+vec3(.011,.58,1.)*ice*.96);
    }
    float bank=sign(bearing.x);
    if(abs(bearing.x)>.02 && bank*p.x<13.48){
      float along=-p.y-bearing.y*(13.48-bank*p.x)/abs(bearing.x);
      vec2 foot=bank<0.?(along<29.7?vec2(-13.55,-25.3):along<44.95?vec2(-13.53,-34.1):
        along<63.?vec2(-13.51,-55.8):along<81.8?vec2(-14.1,-70.2):vec2(-13.36,-93.4)):
        (along<63.?vec2(15.04,-56.22):along<83.5?vec2(14.18,-69.91):vec2(13.56,-97.18));
      if(along<19.97)foot=bank<0.?vec2(-17.16,-12.4):vec2(15.34,-14.86);
      if(bank>0.&&along<15.&&bearing.y>-.41)foot=vec2(27.93,-12.5);
      vec2 deltaM=foot-p;
      float reachM=max(0.,dot(deltaM,bearing));
      float lateralM=dot(deltaM,vec2(bearing.y,-bearing.x))/(.12+.015*reachM)+grain.x*.69;
      float errorM=(reachM*eye.y-2.53*horizon)/(.53+.036*reachM)+grain.y*.89;
      float fade=smoothstep(.04,.18,abs(bearing.x))*smoothstep(.56,3.,reachM)*(1.-smoothstep(60.,104.,reachM));
      vec3 lampTint=mix(vec3(1.,.24,.098),vec3(.21,.54,1.),smoothstep(60.,82.,-foot.y));
      shine+=lampTint*fade*exp(-abs(lateralM)*1.34-abs(errorM))*.93;
    }
  }
`;

// Secondary spread from the circular lantern above the east plaza. Solve
// the front hit on its cylinder. In the engines with a real street mirror
// this contributes only the broad lobe missing from that sharp reflection.
export const lanternSpread=`
  if(eye.y>0. && abs(p.x-4.)<24. && abs(p.y+22.)<44.){
    vec2 spanM=vec2(17.38,-27.79)-p;
    float slopeM=max(.01,length(eye.xz));
    vec2 lookM=-eye.xz/slopeM;
    float alongM=dot(spanM,lookM);
    float skewM=dot(spanM,vec2(lookM.y,-lookM.x))+.024*alongM*grain.x;
    float alignM=1.-smoothstep(3.42,4.18+.026*max(0.,alongM),abs(skewM));
    if(alongM>3.9 && alignM>0.){
      float radiusM=sqrt(max(0.,14.9-skewM*skewM));
      float runM=alongM-radiusM;
      float heightM=runM*(eye.y/slopeM+grain.y*.049);
      float spreadM=.14+.029*runM;
      float upperM=exp(-abs(heightM-7.86)/spreadM);
      float lowerM=exp(-abs(heightM-6.02)/spreadM);
      float crownM=exp(-abs(heightM-9.27)/(.73+spreadM));
      float flutesM=.25+.75*smoothstep(.065,.27,abs(fract(skewM*2.+grain.x*.34)-.5));
      float ribbonsM=exp(-abs(abs(skewM)-1.34)/(.19+runM*.014));
      float gainM=alignM*smoothstep(1.,5.,runM)*(1.-smoothstep(52.,82.,runM));
      vec3 bandsM=vec3(.008,.62,1.)*(upperM+.56*lowerM);
      bandsM+=vec3(1.,.31,.085)*flutesM*.39*exp(-abs(heightM-6.79)/spreadM);
      bandsM+=vec3(1.,.025,.26)*ribbonsM*crownM;
      shine+=bandsM*gainM;
    }
  }
`;

export function lightAvenuePalms(sources,phase){
  sources.forEach(({material},i)=>{
    material.customProgramCacheKey=()=>'avenue-palm-'+i;
    material.onBeforeCompile=s=>{
      s.uniforms.avenuePhase=phase;
      s.vertexShader='varying vec3 avenuePoint;\n'+s.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        avenuePoint=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      `);
      s.fragmentShader='varying vec3 avenuePoint;\nuniform float avenuePhase;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        if(avenuePhase>.5){
          vec3 pointM=avenuePoint;
          vec3 N=inverseTransformDirection(normal,viewMatrix);
          vec3 bark=diffuseColor.rgb;
          float leaves=${i?'1.':'0.'};
          vec3 addLight=vec3(0.);
          ${palmFill}
          outgoingLight+=addLight*mix(.39,1.,step(1.5,avenuePhase));
        }
        #include <opaque_fragment>
      `);
    };
    material.needsUpdate=true;
  })
}
