// Shared office material for GLSL and the generated UE window materials.
// A second, nearer layer moves independently of the wall at the back
// of the office. All distances are in metres behind the building skin.
export const officeDetail=`
    vec2 fitCell=floor(bayID);
    float wingKey=fract(fitCell.y*.61803399+baySeed*.8417);
    float sillKey=fract(fitCell.x*.3178+fitCell.y*.1734+baySeed*.717);
    float deskKey=fract((sillKey+1.71)*(wingKey+6.72));
    float lensAA=clamp(max(bayFootprint.x,bayFootprint.y),.003,.21);
    float visibleFit=1.-smoothstep(.045,.169,lensAA);
    vec2 nearUV=bayUV+bayPitch*(.74+deskKey*.56);
    vec2 nearEdge=min(nearUV,1.-nearUV);
    float within=smoothstep(-lensAA,lensAA,min(nearEdge.x,nearEdge.y));
    float deskWidth=.229+.074*wingKey;
    float acrossDesk=abs(nearUV.x-.5-(deskKey-.5)*.33);
    float deskRun=1.-smoothstep(deskWidth-lensAA,deskWidth+lensAA,acrossDesk);
    float deskTop=.247+.048*wingKey;
    float screenEdge=max(acrossDesk-.104,abs(nearUV.y-deskTop-.096)-.06);
    float monitorFace=1.-smoothstep(-lensAA,lensAA,screenEdge);
    // Let light under the desk and around the pedestal. The screen
    // and neck share the same pivot so they stay attached in parallax.
    float screenAbove=nearUV.y-deskTop;
    float riser=1.-smoothstep(.016,.016+lensAA,acrossDesk);
    float neck=riser*(1.-smoothstep(.071,.071+lensAA,abs(screenAbove)));
    float slabEdge=1.-smoothstep(.014,.014+lensAA,abs(screenAbove+.014));
    float offsetSide=mix(-1.,1.,step(.5,sillKey));
    float signedDesk=(nearUV.x-.5-(deskKey-.5)*.33)*offsetSide;
    float pedestal=1.-smoothstep(.068,.068+lensAA,abs(signedDesk-deskWidth+.081));
    float leg=1.-smoothstep(.012,.012+lensAA,abs(signedDesk+deskWidth-.022));
    float support=min(1.,leg+pedestal)*(1.-smoothstep(-lensAA,lensAA,screenAbove));
    float furnitureShade=max(max(monitorFace,neck),deskRun*max(slabEdge,support));
    float cabinetSide=mix(nearUV.x,1.-nearUV.x,step(.5,deskKey));
    float cabinetEdge=max(cabinetSide-.142,nearUV.y-.61);
    furnitureShade=max(furnitureShade,step(.57,sillKey)*(1.-smoothstep(-lensAA,lensAA,cabinetEdge)));
    float blindDrop=.69-.419*deskKey;
    float shutter=step(.71,sillKey)*smoothstep(blindDrop-lensAA,blindDrop+lensAA,bayUV.y+.1*bayPitch.y);
    float slatLine=.5+.5*cos((bayUV.y+.1*bayPitch.y)*124.);
    float slatShadow=mix(.53,.29+.51*slatLine,1.-smoothstep(.005,.028,lensAA));
    float coveDist=abs(bayUV.y+.34*bayPitch.y-.692);
    float cove=1.-smoothstep(.004,.033+lensAA,coveDist);
    float runLength=smoothstep(.025,.119,min(bayUV.x,1.-bayUV.x));
    float meeting=step(.495,wingKey)*step(.28,deskKey);
    float bayShade=(1.-.863*within*furnitureShade*visibleFit)*(1.-shutter*slatShadow);
    float litShelf=meeting*cove*runLength*(1.-shutter)*visibleFit;
    vec3 bayTint=mix(vec3(1.,.716,.433),vec3(.695,.86,1.),smoothstep(.53,.85,deskKey));
    vec3 bayStrip=bayTint*litShelf;
    float bayRecess=.57+.43*smoothstep(.061,.49,bayUV.y);
`;
