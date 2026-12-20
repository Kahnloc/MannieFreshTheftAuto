// The material generator reads these same expressions for Unreal.
// Positions are in metres and Y is up. The local panorama is centred
// above the canopy at (-16.8,15.8,-18.7). Reproject toward the facing
// frontage to keep mullions and reflections moving on different planes.
export const parallax=`
  vec3 delta=RoomPoint-vec3(-16.8,15.8,-18.7);
  float distanceToFront=clamp((39.-dot(delta.xz,Ray.xz))/max(.33,length(Ray.xz)),12.,104.);
  vec3 corrected=normalize(Ray*distanceToFront+delta);
  float localWeight=1.-smoothstep(32.,97.,length(delta.xz));
  vec3 suiteRay=normalize(mix(Ray,corrected,localWeight));
`;

// The nearest office visitors share the lounge atlas. Their blue byte is
// zero. The other two bytes locate the planted foot centre in a repeating
// two-metre cell. Every vertex is within half a cell of its own centre.
// Quantise the pivot once per person so UV seams move as a single piece.
export const officeAnchor=`
  vec2 Stance=vec2(0.,0.);
  if(Dye.b<.002){
    vec2 root=0.01*floor(Dye.rg*255.+.5);
    vec2 rel=RoomPoint.xz-root;
    vec2 localM=rel-2.*floor(rel*.5+.5);
    Stance=vec2(256.+128.*localM.x,localM.y);
  }
`;

// Upper figures have their signed horizontal distances in UV0.
// Shift weight above the planted ankles, turn at the waist, then look
// past a neighbour. RoomPoint and officeShift are in metres, Y up.
export const officePose=`
  vec3 officeShift=vec3(0.,0.,0.);
  if(Stance.x>128.){
    vec2 localXZ=vec2((Stance.x-256.)/128.,Stance.y);
    vec2 pivot=RoomPoint.xz-localXZ;
    float storey=(RoomPoint.y-10.12)/3.4;
    float heightM=max(0.,fract(storey)*3.4-.1735);
    pivot=floor(100.*pivot+.5)*.01;
    float phase=dot(pivot,vec2(2.178,3.918))+floor(storey)*2.468;
    float voice=sin(phase*1.73);
    float beat=Clock*(.89+.21*voice)+phase;
    float turn=smoothstep(.61,1.43,heightM);
    float neck=smoothstep(1.36,1.62,heightM);
    float observe=smoothstep(.49,.94,sin(.71*beat+voice));
    float nod=sin(3.15*beat+.42)*observe;
    float yawM=turn*(.12*sin(beat)+.21*(observe-.39))+
               neck*(.17*sin(1.46*beat+.74)+.18*observe);
    float co=cos(yawM)-1.,si=sin(yawM);
    vec2 reach=localXZ*co+vec2(-localXZ.y,localXZ.x)*si;
    float stance=smoothstep(.12,1.06,heightM);
    reach+=stance*vec2(.029*sin(beat+.23),.014*sin(.63*beat+phase));
    reach+=turn*vec2(.041*sin(.71*beat),.022*cos(.87*beat));
    reach+=neck*vec2(.015*nod,.014*observe);
    officeShift=vec3(reach.x,.005*turn*cos(2.56*beat)-.014*neck*abs(nod),reach.y);
    // Rotate the forearm of the speaker around the elbow. Blend across
    // the joint and keep the animation off the torso and the other arm.
    float gesture=smoothstep(.205,.354,length(localXZ))*smoothstep(1.,1.12,heightM)*
                  (1.-smoothstep(1.35,1.46,heightM));
    float arc=gesture*(.135*sin(3.15*beat)+.105*observe);
    vec2 outward=localXZ/max(.02,length(localXZ));
    float radius=length(localXZ)-.255;
    float elbow=heightM-1.06;
    officeShift.xz+=outward*((cos(arc)-1.)*radius-sin(arc)*elbow);
    officeShift.y+=radius*sin(arc)+elbow*(cos(arc)-1.);
  }
`;

// Satin mullions on the two office projections. They pick up the cool
// sky on their front face and a narrow strip of warm light on the return.
export const suiteFrame=`
  bool eastFrame=abs(P.x+18.52)<.29&&abs(P.z+39.5)<8.85&&P.y<44.35;
  bool southFrame=abs(P.z+21.53)<.29&&abs(P.x+39.5)<10.55&&P.y<37.55;
  if(P.y>10.03&&(eastFrame||southFrame)){
    float alongM=eastFrame?-P.z-39.5:P.x+39.5;
    float levelM=(P.y-10.12)/3.4;
    vec3 viewRay=reflect(-V,N);
    float exposed=eastFrame?max(0.,N.x):max(0.,N.z);
    float lightSky=smoothstep(-.09,.79,viewRay.y);
    float skyBand=.62+.38*smoothstep(-.2,.4,viewRay.x*.67+viewRay.z*.74);
    float rake=pow(1.-clamp(dot(V,N),0.,1.),3.);
    float sill=fract(levelM);
    float gapLight=1.-smoothstep(.06,.41,abs(sill-.81));
    float lampBand=gapLight*(.38+.62*pow(abs(cos(1.62*alongM+floor(levelM))),5.));
    float copper=smoothstep(.04,.25,Pigment.r);
    vec3 daylight=vec3(.62,.73,.91)*(.037+.074*lightSky*skyBand)*(.66+.34*exposed);
    vec3 warm=vec3(1.,.57,.215)*(.055+.26*lampBand)*(.26+.74*rake);
    vec3 alloy=mix(vec3(.85,.90,1.),vec3(1.,.66,.32),copper);
    return alloy*(warm+daylight*mix(1.,.089,step(.5,Phase)));
  }
`;

// Pane edges collect light from the neighbouring bronze rails. Interior
// radiance is transmitted separately by the transparent surface.
export const coating=`
  float upper=smoothstep(4.6,5.8,RoomPoint.y);
  float twilight=step(.5,Phase);
  float late=step(1.5,Phase);
  float radial=length(RoomPoint.xz-vec2(-24.36537,-27.37878));
  float corner=upper*(1.-smoothstep(.12,.33,abs(radial-6.02)));
  float tier=(RoomPoint.y-5.839)/3.4;
  float lower=floor(tier);
  float along=fract(tier)*3.4;
  float edgeDist=min(along,3.4-along);
  float indexLight=lower+step(1.7,along);
  float pink=1.-step(.1,min(abs(indexLight),abs(indexLight-3.)));
  vec3 rim=mix(vec3(.018,.68,1.),vec3(1.,.008,.18),pink);
  vec3 film=Exterior.rgb*mix(vec3(.65,.83,1.04),vec3(.94,.83,1.),twilight);
  film*=mix(1.07,2.32,twilight)+.46*late;
  film+=rim*corner*twilight*(.56*exp(-4.35*edgeDist)+.073*exp(-1.25*edgeDist));
  float frameDist=min(min(Pane.x,1.-Pane.x),min(Pane.y,1.-Pane.y)*2.7);
  float seal=1.-smoothstep(0.,.037,frameDist);
  film*=1.-.42*seal;
  float paneAmount=mix(.25,.37,upper)+.40*Grazing+.14*seal-.078*twilight;
  // The hotel corner has two glazed returns. Reflect a thin strip of
  // light from the canopy above them, strongest when looking along it.
  if(RoomPoint.y<3.8&&RoomPoint.x> -29.3&&RoomPoint.x< -20.98&&
     RoomPoint.z> -30.4&&RoomPoint.z< -24.05){
    float halo=exp(-abs(RoomPoint.y-3.61)*2.7);
    film+=twilight*vec3(1.,.058,.292)*(.078+.64*halo+.116*seal);
    paneAmount+=twilight*(.053+.137*seal);
  }
  // A neutral, low-iron finish transmits more of the warm offices.
  // Reflected sky stays brightest at grazing angles and at the seals.
  if(RoomPoint.y>10.12&&
      ((abs(RoomPoint.x+18.519)<.087&&abs(RoomPoint.z+39.5)<8.65&&RoomPoint.y<44.12)||
       (abs(RoomPoint.z+21.533)<.087&&abs(RoomPoint.x+39.5)<10.35&&RoomPoint.y<37.32))){
    float edgeView=smoothstep(.032,.75,Grazing);
    float bay=floor((RoomPoint.y-10.12)/3.4);
    // Reflected sky varies across the individual sheets, while the
    // office behind the glass keeps its own perspective and occlusion.
    float crossPane=fract(3.*Pane.x);
    float nearFrame=1.-smoothstep(.0,.061,min(crossPane,1.-crossPane));
    bool frontEast=abs(RoomPoint.x+18.519)<.087;
    float moduleU=frontEast?(-RoomPoint.z-39.5)/5.7014+1.5:(RoomPoint.x+39.5)/5.1379+2.;
    float paneId=min(2.,floor(Pane.x*3.))+3.*floor(moduleU);
    float glaze=fract(.347*paneId+.694*bay);
    float skyTint=smoothstep(22.,45.,RoomPoint.y)*(1.-twilight);
    // Darker laminated perimeter, clearer centre. The pronounced return
    // at a grazing angle stays visible when approaching from the plaza.
    float jamb=smoothstep(.56,1.12,abs(moduleU-(frontEast?1.5:2.)));
    float paneY=fract((RoomPoint.y-10.12)/3.4);
    float border=min(crossPane,1.-crossPane);
    // Blue-grey double glazing. A thin, dark spacer sits just inside
    // each aluminium reveal, with a second reflection on the inner sheet.
    float spacer=1.-smoothstep(.005,.025,abs(border-.039));
    float innerEdge=(1.-smoothstep(.003,.016,abs(border-.065)))*(.28+.72*glaze);
    float sill=1.-smoothstep(.08,.159,paneY);
    float crown=smoothstep(.69,.96,paneY);
    float gradient=.37*glaze+.45*crown+.18*skyTint;
    paneAmount=.17+.074*gradient+.37*edgeView+.093*seal-.041*twilight+.031*skyTint+.093*jamb;
    paneAmount+=.095*spacer+.065*sill;
    film*=mix(vec3(.736,.667,.647),vec3(.822,.856,.935),edgeView);
    film*=1.-.263*jamb-.34*spacer-.19*sill;
    film+=vec3(.024,.035,.063)*(skyTint+.31*glaze)*(1.-twilight);
    film+=vec3(.094,.068,.046)*(seal+.37*nearFrame);
    film+=vec3(.28,.33,.4)*innerEdge*(.95-.73*twilight);
    film+=vec3(.012,.026,.057)*gradient*(1.-twilight);
  }
`;

// Uplight from the brass shelves. Reuse the measured 44.5 cm pitch on
// both faces of the hotel. The lights are fixed in the display case.
export const cabinetLight=`
  vec3 shelfGlow=vec3(0.,0.,0.);
  if(RoomPoint.y<3.55&&RoomPoint.y>.48&&
     ((RoomPoint.x> -21.46&&RoomPoint.x< -21.17&&RoomPoint.z> -27.74&&RoomPoint.z< -24.92)||
      (RoomPoint.z> -24.47&&RoomPoint.z< -24.18&&RoomPoint.x> -27.72&&RoomPoint.x< -23.35))){
    float shelf=clamp((RoomPoint.y-.84)/.445,-.5,3.9);
    float lift=abs(shelf-floor(shelf+.5));
    float top=exp(-abs(RoomPoint.y-2.75)*6.);
    float poolLight=exp(-5.*lift)*smoothstep(.67,.85,RoomPoint.y)*(1.-smoothstep(2.19,2.44,RoomPoint.y));
    vec3 lamps=mix(vec3(1.,.64,.25),vec3(1.,.056,.344),smoothstep(1.43,1.71,RoomPoint.y));
    shelfGlow=lamps*(vec3(.013,.009,.008)+shelfBase*.77)*(.36+2.65*poolLight+2.78*top);
  }
`;

export const fixture=`
  float fluorescent=step(.54,max(Surface.r,Surface.b))*step(.36,abs(Surface.r-Surface.g));
  float upperLamp=smoothstep(4.33,4.65,RoomPoint.y);
  float dim=mix(.43,.062,fluorescent)*upperLamp+(1.-upperLamp);
  float drive=mix(dim,1.,step(.5,Phase));
  bool eastSuite=RoomPoint.x>-21.57&&RoomPoint.x<-18.39&&abs(RoomPoint.z+39.5)<8.65;
  bool southSuite=RoomPoint.z>-24.57&&RoomPoint.z<-21.39&&abs(RoomPoint.x+39.5)<10.35;
  if(RoomPoint.y>10.12&&((eastSuite&&RoomPoint.y<44.12)||(southSuite&&RoomPoint.y<37.32))){
    float levelM=floor((RoomPoint.y-10.12)/3.4);
    float bayM=eastSuite?(-RoomPoint.z-39.5)/5.7014+1.5:(RoomPoint.x+39.5)/5.1379+2.;
    float presence=fract((eastSuite?.49:.24)+floor(bayM)*.354+levelM*.733);
    drive*=.017+1.22*smoothstep(.05,.52,presence);
  }
`;

// Only the projecting east and south conference wings. The corner
// lounge, gallery and playable lobby use the same batches elsewhere.
export const conferenceWall=`
  vec3 wingLight=vec3(1.,1.,1.);
  bool wingEast=RoomPoint.x>-21.57&&RoomPoint.x<-18.39&&abs(RoomPoint.z+39.5)<8.65;
  bool wingSouth=RoomPoint.z>-24.57&&RoomPoint.z<-21.39&&abs(RoomPoint.x+39.5)<10.35;
  bool conferenceBay=RoomPoint.y>10.12&&((wingEast&&RoomPoint.y<44.12)||(wingSouth&&RoomPoint.y<37.32));
  if(conferenceBay){
    float levelM=(RoomPoint.y-10.12)/3.4;
    float levelIndex=floor(levelM);
    float floorM=fract(levelM);
    float frontU=wingEast?-RoomPoint.z-39.5:RoomPoint.x+39.5;
    float boothU=frontU/(wingEast?5.7014:5.1379)+(wingEast?1.5:2.);
    float well=abs(fract(boothU)-.5);
    float door=abs(fract(boothU*3.)-.5);
    float cone=exp(-well*well*(2.+8.*floorM));
    float cones=exp(-door*door*18.)*smoothstep(.46,.91,floorM);
    float toe=.34+.66*smoothstep(.063,.49,floorM);
    float gold=fract(levelIndex*.561+floor(boothU)*.414);
    float pictureLight=1.-smoothstep(.08,.28,abs(floorM-.669));
    // Vary occupancy a bay at a time. Independent returns from the
    // ceiling, desk lights and wall art keep the back panels in shadow
    // below the light cone. Retain the warm pool in occupied rooms.
    float presence=fract((wingEast?.49:.24)+floor(boothU)*.354+levelIndex*.733);
    float occupied=smoothstep(.05,.52,presence);
    float depthM=wingEast?RoomPoint.x+21.535:RoomPoint.z+24.55;
    float returnLight=mix(.75,1.,smoothstep(.61,2.24,depthM));
    float valance=1.-.39*smoothstep(.852,.953,floorM);
    float spot=exp(-door*door*31.)*pictureLight;
    vec3 lamps=mix(vec3(1.55,.84,.33),vec3(1.27,.99,.58),gold);
    vec3 coolFill=vec3(.243,.293,.451)*(.35+.41*floorM);
    // Fresnel and daylight are strongest at the glass. Concentrate
    // warm light on the ceiling and let the desks silhouette against it.
    vec3 pockets=lamps*(.091+.49*cone+.49*pictureLight+1.12*cones+.83*spot);
    pockets*=mix(.71,1.11,smoothstep(.36,.82,floorM));
    wingLight=(coolFill*(1.-.63*occupied)+pockets*(.18+.82*occupied)*returnLight*valance)*toe;
  }
`;
