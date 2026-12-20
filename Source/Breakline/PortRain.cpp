#include "PortPawn.h"
#include "Components/SceneCaptureComponent2D.h"
#include "Components/SpotLightComponent.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Materials/MaterialInstanceDynamic.h"

// Use the lowest three centimetres of each mesh once, while loading.
// This accommodates different track widths and asymmetric front overhangs.
void APortPawn::FindTirePatches(const FString& Key,const TArray<FPortSection>& Sections)
{
    FBox Patches[4]={FBox(ForceInit),FBox(ForceInit),FBox(ForceInit),FBox(ForceInit)};
    for(const auto& Part:Sections)for(const FVector& V:Part.Points){
        if(V.Z>3.)continue;
        Patches[(V.X>=0.?1:0)+(V.Y>=0.?2:0)]+=V;
    }
    auto& Hubs=WheelFootprints.FindOrAdd(Key);
    Hubs.Reset();
    for(const FBox& Bounds:Patches)if(Bounds.IsValid)Hubs.Add(Bounds.GetCenter());
}

namespace PortTires
{
    // Reserve more than the busiest intersection can need. Far meshes fade
    // before the cap, with one translucent batch for the entire near fleet.
    constexpr int32 MaxPatches=512;
}

void APortPawn::AddRoadShade(const FString& Key,const FVector& P,double HeadingDeg,const FVector& Size,bool Bike,bool Fallen,double Distance)
{
    const double Fade=1.-FMath::SmoothStep(4650.,7450.,Distance);
    if(Fade<=0.)return;
    const double Angle=FMath::DegreesToRadians(HeadingDeg);
    const FVector Along(FMath::Cos(Angle),FMath::Sin(Angle),0.),Side(-Along.Y,Along.X,0.);
    const double East=P.Y*.01,South=-P.X*.01;
    auto Lane=[](double Value){return FMath::Abs(Value-125.*FMath::RoundToDouble(Value/125.));};
    const bool Paving=Lane(East)>10.5&&Lane(South)>10.5;
    const bool Apron=East>-76.58&&East< -60.94&&South>27.94&&South<61.54;
    const FVector Origin(P.X,P.Y,Apron?8.6:Paving?6.2:2.6);
    auto Put=[&](const FVector& Center,double Length,double Width,double Weight){
        if(RoadDensity.Num()>=PortTires::MaxPatches*4)return;
        const FVector U=Along*Length,V=Side*Width;
        RoadPoints.Append({Center-U-V,Center+U-V,Center+U+V,Center-U+V});
        const FColor Color(uint8(FMath::RoundToInt(Fade*Weight)),0,0,255);
        RoadDensity.Append({Color,Color,Color,Color});
    };
    Put(Origin,.763*Size.X,Size.Y*(Fallen?1.25:.928),Bike?152.:207.);
    if(Fallen)return;
    if(const auto* Hubs=WheelFootprints.Find(Key)){
        for(const FVector& H:*Hubs){
            // The two mesh halves of each bike tire share one footprint.
            if(Bike&&H.Y<0.)continue;
            Put(Origin+Along*H.X+Side*(Bike?0.:H.Y),45.,Bike?25.:38.,243.);
        }
    }
}

void APortPawn::ShowRoadShade()
{
    if(RoadPoints.IsEmpty()){
        if(TireContacts)TireContacts->SetVisibility(false);
        return;
    }
    // Keep the vertex count constant. Unused quads collapse in place.
    const FVector Anchor=RoadPoints[0];
    while(RoadPoints.Num()<PortTires::MaxPatches*4){
        RoadPoints.Add(Anchor);
        RoadDensity.Add(FColor::Black);
    }
    if(!TireContacts){
        TArray<int32> Indices;
        TArray<FVector2D> UVs;
        for(int32 I=0;I<RoadPoints.Num();I+=4){
            Indices.Append({I,I+1,I+2,I,I+2,I+3});
            UVs.Append({FVector2D(0,0),FVector2D(1,0),FVector2D(1,1),FVector2D(0,1)});
        }
        TireContacts=NewObject<UProceduralMeshComponent>(this);
        TireContacts->SetCanEverAffectNavigation(false);
        TireContacts->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        TireContacts->SetGenerateOverlapEvents(false);
        TireContacts->SetCastShadow(false);
        TireContacts->SetHiddenInSceneCapture(true);
        TireContacts->CreateMeshSection(0,RoadPoints,Indices,TArray<FVector>(),UVs,RoadDensity,TArray<FProcMeshTangent>(),false);
        TireContacts->SetMaterial(0,Tint(TEXT("000000"),TEXT("FootContact")));
        TireContacts->RegisterComponent();
    }else TireContacts->UpdateMeshSection(0,RoadPoints,TArray<FVector>(),TArray<FVector2D>(),RoadDensity,TArray<FProcMeshTangent>());
    TireContacts->SetVisibility(true);
}

namespace PortLens
{
    // Front and rear lateral offset and height in cm, in fleet order.
    constexpr int32 Anchors[][4]={
        {64,71,60,94},{72,102,79,105},{65,78,68,81},{70,59,70,74},
        {82,122,88,101},{69,92,88,106},{63,79,59,101},{0,82,0,95},
        {0,85,0,89},{47,56,51,58},{53,33,48,67},{0,95,0,95},{0,76,0,93}
    };
    constexpr int32 MaxLenses=512;
    // Rear faces measured on the fitted shells, in cm. The rear tire or
    // bumper overhang can extend well beyond the lens, especially on bikes.
    constexpr double RearFace[]={222.6,209.7,93.53,94.89};
    double LensDepth(int32 Type,double Length,bool Front)
    {
        if(Front)return Length*.5+3.;
        if(Type>=9&&Type<9+int32(UE_ARRAY_COUNT(RearFace)))return -(RearFace[Type-9]+.45);
        return -(Length*.5+3.);
    }
}

// Batch the near and distant luminous lenses independently of the small
// spotlight pool. Quad centers follow pitch and roll of the actual chassis.
void APortPawn::RecordVehicleLenses(const FVector& Position,const FRotator& Facing,double Length,
    int32 Type,bool Bike,double Braking)
{
    const FVector Delta=CameraPos-Position-FVector(0.,0.,80.);
    const double Distance=Delta.Size();
    if(Distance<400.||Distance>=51000.||Type<0||Type>=UE_ARRAY_COUNT(PortLens::Anchors))return;
    const double Aim=(Delta|Facing.Vector())/Distance;
    const bool Front=Aim>0;
    // The detailed lamp already supplies an emissive center. Blend in
    // the billboard as the filaments drop below a few pixels in traffic.
    const double Detail=(!Front&&Type>=9)?FMath::SmoothStep(825.,1850.,Distance):1.;
    const double Gain=Detail*FMath::SmoothStep(.42,.93,FMath::Abs(Aim))*FMath::SmoothStep(400.,900.,Distance)*
        (1.-FMath::SmoothStep(36000.,51000.,Distance))*(LightingPreset==1?.89:1.)*
        (Front?1.:.35+.65*FMath::Clamp(3.*Braking,0.,1.));
    if(Gain<.005)return;
    const int32* Center=PortLens::Anchors[Type]+(Front?0:2);
    for(int32 Side=Bike?0:-1;Side<=1&&LensPositions.Num()<PortLens::MaxLenses;Side+=2){
        const FVector Source(PortLens::LensDepth(Type,Length,Front),Side*Center[0],Center[1]);
        LensPositions.Add(Position+Facing.RotateVector(Source));
        LensSignals.Emplace(uint8(FMath::RoundToInt(Gain*255.)),Front?255:0,0,255);
    }
}

void APortPawn::ShowVehicleLenses()
{
    if(LensPositions.IsEmpty()){
        if(TrafficGlare)TrafficGlare->SetVisibility(false);
        return;
    }
    const bool Init=!TrafficGlare;
    TArray<FVector> LensVertices;
    TArray<FVector2D> Tex;
    TArray<int32> Indices;
    TArray<FColor> Signal;
    const FRotationMatrix Axes(View);
    const FVector Horizontal=Axes.GetUnitAxis(EAxis::Y),Vertical=Axes.GetUnitAxis(EAxis::Z);
    LensVertices.Reserve(4*PortLens::MaxLenses);
    Signal.Reserve(4*PortLens::MaxLenses);
    for(int32 I=0;I<PortLens::MaxLenses;I++){
        const bool UsedLens=I<LensPositions.Num();
        const FVector P=UsedLens?LensPositions[I]:CameraPos;
        const FColor C=UsedLens?LensSignals[I]:FColor::Black;
        const double Radius=UsedLens?(C.G?83.:57.)+.006*FVector::Distance(P,CameraPos):0.;
        const FVector U=Horizontal*Radius,V=Vertical*Radius;
        if(Init){
            const int32 J=4*I;
            Indices.Append({J,J+1,J+2,J,J+2,J+3});
            Tex.Append({FVector2D(0,0),FVector2D(1,0),FVector2D(1,1),FVector2D(0,1)});
        }
        LensVertices.Append({P-U-V,P+U-V,P+U+V,P-U+V});
        Signal.Append({C,C,C,C});
    }
    if(Init){
        TrafficGlare=NewObject<UProceduralMeshComponent>(this);
        TrafficGlare->SetCanEverAffectNavigation(false);
        TrafficGlare->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        TrafficGlare->SetGenerateOverlapEvents(false);
        TrafficGlare->SetCastShadow(false);
        TrafficGlare->CreateMeshSection(0,LensVertices,Indices,TArray<FVector>(),Tex,Signal,TArray<FProcMeshTangent>(),false);
        TrafficGlare->SetMaterial(0,Tint(TEXT("ffffff"),TEXT("VehicleLens")));
        TrafficGlare->RegisterComponent();
    }else TrafficGlare->UpdateMeshSection(0,LensVertices,TArray<FVector>(),Tex,Signal,TArray<FProcMeshTangent>());
    TrafficGlare->SetVisibility(true);
}

// Project the actual lit city and moving traffic into the wet street. The
// receiving meshes are hidden from scene captures when the world is built.
// This also prevents any readback of the render target into itself.
void APortPawn::ReflectStreet()
{
    if(LightingPreset!=2||WetSurfaces.IsEmpty())return;
    if(CameraPos.Z<12.||CameraPos.Z>2100.||View.Pitch>58.){
        if(StreetMirror)for(auto& Surface:WetSurfaces)Surface->SetScalarParameterValue(TEXT("MirrorReady"),0.f);
        return;
    }
    if(!StreetMirror){
        StreetImage=NewObject<UTextureRenderTarget2D>(this);
        StreetImage->ClearColor=FLinearColor::Black;
        StreetImage->InitCustomFormat(1024,576,PF_FloatRGBA,true);
        StreetMirror=NewObject<USceneCaptureComponent2D>(this);
        StreetMirror->bCaptureEveryFrame=false;
        StreetMirror->bCaptureOnMovement=false;
        StreetMirror->CaptureSource=ESceneCaptureSource::SCS_SceneColorHDR;
        StreetMirror->TextureTarget=StreetImage;
        StreetMirror->ShowFlags.SetDynamicShadows(false);
        StreetMirror->ShowFlags.SetScreenSpaceReflections(false);
        StreetMirror->ShowFlags.SetMotionBlur(false);
        StreetMirror->ShowFlags.SetTemporalAA(false);
        StreetMirror->RegisterComponent();
        for(auto& Surface:WetSurfaces)Surface->SetTextureParameterValue(TEXT("StreetRadiance"),StreetImage);
        UE_LOG(LogTemp,Display,TEXT("Port Sol wet street capture 1024x576 for %d finishes"),WetSurfaces.Num());
    }
    // A little overscan provides room for the water normal perturbation
    // and makes the result independent of the player's viewport aspect.
    const FRotator Look(-View.Pitch,View.Yaw,0.);
    const FRotationMatrix Rotation(Look);
    const double Fov=FMath::Clamp(double(Lens)+16.,101.,138.);
    const double Scale=.5/FMath::Tan(FMath::DegreesToRadians(Fov*.5));
    const FLinearColor Forward(Rotation.GetUnitAxis(EAxis::X));
    const FLinearColor Right(Rotation.GetUnitAxis(EAxis::Y)*Scale);
    const FLinearColor Up(Rotation.GetUnitAxis(EAxis::Z)*(-Scale*16./9.));
    StreetMirror->FOVAngle=Fov;
    StreetMirror->SetWorldLocationAndRotation(FVector(CameraPos.X,CameraPos.Y,-CameraPos.Z),Look);
    for(auto& Surface:WetSurfaces){
        Surface->SetVectorParameterValue(TEXT("MirrorF"),Forward);
        Surface->SetVectorParameterValue(TEXT("MirrorU"),Right);
        Surface->SetVectorParameterValue(TEXT("MirrorV"),Up);
        Surface->SetScalarParameterValue(TEXT("MirrorReady"),1.f);
    }
    StreetMirror->CaptureSceneDeferred();
}

// One headlight and rear-light pair per moving car, a single set on a
// motorcycle. Parked cars only need the rear running lights at short range.
void APortPawn::LightVehicle(int32& Count,const FVector& Position,const FRotator& Facing,
    const FVector& Size,int32 Type,bool Bike,double Braking,double Distance,bool Parked)
{
    if(Type<0||Type>=UE_ARRAY_COUNT(PortLens::Anchors))return;
    const double Fade=(1.-FMath::SmoothStep(Parked?1450.:4300.,Parked?2200.:6600.,Distance))*(LightingPreset==1?.81:1.);
    const double Heat=FMath::Clamp(Braking*3.,0.,1.);
    for(int32 Side=Bike?0:-1;Side<=1;Side+=2)for(int32 End:{1,-1}){
        if(Parked&&End>0)continue;
        if(Count>=40)return;
        if(Count==TrafficLights.Num()){
            auto* Lamp=NewObject<USpotLightComponent>(this);
            Lamp->SetMobility(EComponentMobility::Movable);
            Lamp->SetIntensityUnits(ELightUnits::Candelas);
            Lamp->SetCastShadows(false);
            Lamp->SetSourceRadius(9.f);
            Lamp->SetSoftSourceRadius(17.f);
            Lamp->RegisterComponent();
            TrafficLights.Add(Lamp);
        }
        const bool Front=End>0;
        const int32* Center=PortLens::Anchors[Type]+(Front?0:2);
        const FVector Source=Position+Facing.RotateVector(FVector(End*(.5*Size.X+4.),Side*Center[0],Center[1]));
        auto* Lamp=TrafficLights[Count++].Get();
        Lamp->SetWorldLocationAndRotation(Source,FRotator(Front?-8.:-20.,Facing.Yaw+(Front?Side*3.:180.),0.));
        // The mirror already contains the luminous lenses. Keep the real
        // diffuse pool, but avoid counting that source twice on wet asphalt.
        const bool Wet=LightingPreset==2;
        Lamp->SetSpecularScale(Wet?(Front?.021f:.012f):1.f);
        Lamp->SetLightColor(Front?FLinearColor(1.f,.85f,.66f):FLinearColor(1.f,.014f,.003f));
        Lamp->SetAttenuationRadius(Front?1850.f:Wet?395.f:525.f);
        Lamp->SetInnerConeAngle(Front?10.f:22.f);
        Lamp->SetOuterConeAngle(Front?25.f:55.f);
        // Wet paint takes a second, very bright reflection at grazing
        // angles. Keep a small diffuse contribution behind the bumper.
        const double Tail=Wet?(Parked?3.6:4.8+Heat*12.):(Parked?24.:28.+Heat*54.);
        Lamp->SetIntensity(Fade*(Front?(Wet?142.:245.):Tail));
        Lamp->SetVisibility(true);
    }
}
