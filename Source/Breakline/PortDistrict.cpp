#include "PortPawn.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/SkyLightComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/MemoryReader.h"

// Transforms share the web lot planner. The upper 8 bits encode the detail
// tier, silhouette primitive and finish. Geometry is decorative only.
bool APortPawn::BuildDistrict(int32 BoxCount)
{
    TArray<uint8> Bytes;
    if(!FFileHelper::LoadFileToArray(Bytes,*(FPaths::ProjectContentDir()/TEXT("City/District.bin"))))return false;
    FMemoryReader Reader(Bytes);
    uint32 Magic;
    int32 Boxes,Count;
    Reader<<Magic<<Boxes<<Count;
    if(Reader.IsError()||Magic!=0x31445350||Boxes!=BoxCount||Count<1||Count>400000||
       Reader.TotalSize()!=12LL+Count*44LL)return false;
    TMap<uint32,TArray<FTransform>> Groups;
    TArray<FVector> Verts,Normals;
    TArray<int32> Indices;
    TArray<FVector2D> Coords;
    TArray<FProcMeshTangent> Axes;
    for(int32 I=0;I<Count;I++){
        float Values[10];
        uint32 Key;
        Reader.Serialize(Values,40);Reader<<Key;
        const uint32 Flags=Key>>24;
        if(Reader.IsError()||((Flags>>4)&3u)==3u||((Flags&128u)&&(Flags&15u)))return false;
        for(float Value:Values)if(!FMath::IsFinite(Value))return false;
        FVector Location(Values[0],Values[1],Values[2]);
        FQuat Rotation(Values[3],Values[4],Values[5],Values[6]);
        FVector Extent(Values[7],Values[8],Values[9]);
        if(!Rotation.IsNormalized()||Extent.GetMin()<=0.||Extent.GetMax()>500.)return false;
        const FTransform Xf(Rotation,Location,Extent);
        const uint32 Style=(Flags&15u)|((Flags&128u)>>3);
        // Lettering is a single front face. Engine cube UVs would mirror
        // the titles on a pair of opposite walls.
        if(Style>=9&&Style<=11){
            const int32 Offset=Verts.Num();
            const auto Normal=Rotation.RotateVector(FVector(-1,0,0));
            const auto Along=Rotation.RotateVector(FVector(0,1,0));
            for(int32 Corner=0;Corner<4;Corner++){
                const double U=Corner%2,V=Corner/2;
                Verts.Add(Xf.TransformPosition(FVector(-50,U*100.-50.,50.-V*100.)));
                Normals.Add(Normal);Axes.Emplace(Along,false);
                Coords.Emplace(U,(Style-9+.004+.992*V)*.25);
            }
            for(int32 Index:{0,2,1,1,2,3})Indices.Add(Offset+Index);
        }else Groups.FindOrAdd(Key).Add(Xf);
    }
    auto* Drum=LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
    if(!Drum)return false;
    static const TCHAR* const Finishes[]={
        TEXT("Concrete"),TEXT("TrimAlloy"),TEXT("CurtainWall"),TEXT("Louvres"),
        TEXT("TrimLamp"),TEXT("CurtainWall"),TEXT("Paint"),TEXT("Concrete"),
        TEXT("Planting"),TEXT("Marquee"),TEXT("Marquee"),TEXT("Marquee"),
        TEXT("Louvres"),TEXT("Louvres"),TEXT("CurtainWall"),TEXT("Windbreak"),TEXT("PoolWater")
    };
    for(const auto& Pair:Groups){
        const uint32 Bits=Pair.Key>>24,Style=(Bits&15u)|((Bits&128u)>>3);
        const int32 Tier=(Bits>>4)&3;
        if(Tier>2)return false;
        const FString Hue=FString::Printf(TEXT("%06x"),Pair.Key&0xffffffu);
        auto* Mesh=NewObject<UInstancedStaticMeshComponent>(this);
        Mesh->SetCanEverAffectNavigation(false);
        Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Mesh->SetGenerateOverlapEvents(false);
        Mesh->SetStaticMesh((Bits&64u)?Drum:Cube.Get());
        Mesh->SetMaterial(0,Tint(Hue,Finishes[Style]));
        Mesh->SetCastShadow(Style!=4&&Style!=15&&Style!=16);
        Mesh->SetCullDistances(0,Tier==2?19800:Tier==1?46000:121000);
        Mesh->RegisterComponent();
        Mesh->AddInstances(Pair.Value,false,true,false);
    }
    if(!Indices.IsEmpty()){
        auto* Titles=NewObject<UProceduralMeshComponent>(this);
        Titles->SetCanEverAffectNavigation(false);
        Titles->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Titles->SetGenerateOverlapEvents(false);
        Titles->SetCastShadow(false);
        Titles->CreateMeshSection(0,Verts,Indices,Normals,Coords,TArray<FColor>(),Axes,false);
        Titles->SetMaterial(0,Tint(TEXT("ffffff"),TEXT("Marquee")));
        Titles->RegisterComponent();
    }
    // Keep both moving cones together in one surface, with the same fixture
    // locations and polar coordinates used by the WebGL shoreline.
    if(LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/PortSolGenerated/M_Concert.M_Concert"),nullptr,LOAD_NoWarn)){
        TArray<FVector> BeamVertices,Directions;
        TArray<int32> Faces;
        TArray<FVector2D> UVs;
        for(int32 Side:{-1,1}){
            const int32 Start=BeamVertices.Num();
            for(int32 I=0;I<=24;I++){
                const double Angle=I*UE_DOUBLE_PI/12.;
                const FVector Axis(-FMath::Sin(Angle),FMath::Cos(Angle),0.);
                for(int32 End=0;End<2;End++){
                    BeamVertices.Add((FVector(-1156.,67.+25.*Side,27.+146.*End)+Axis*(.54+8.6*End))*100.);
                    Directions.Add(Axis);
                    UVs.Emplace(I/24.+(Side>0?2.:0.),End);
                }
                if(I<24)for(int32 K:{0,1,2,2,1,3})Faces.Add(Start+2*I+K);
            }
        }
        auto* Cones=NewObject<UProceduralMeshComponent>(this);
        Cones->SetCanEverAffectNavigation(false);
        Cones->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Cones->SetGenerateOverlapEvents(false);
        Cones->SetCastShadow(false);
        Cones->SetBoundsScale(1.83f);
        Cones->SetCullDistance(58000.f);
        Cones->CreateMeshSection(0,BeamVertices,Faces,Directions,UVs,TArray<FColor>(),TArray<FProcMeshTangent>(),false);
        ConcertBeams=Tint(TEXT("ffffff"),TEXT("Concert"));
        Cones->SetMaterial(0,ConcertBeams);
        Cones->RegisterComponent();
    }
    UE_LOG(LogTemp,Display,TEXT("Port Sol district %d details, %d batches, %d marquees"),Count,Groups.Num(),Verts.Num()/4);
    return true;
}

// Pool local lighting at the active intersection and street edges. Use a
// soft distance falloff as a fixture enters range, not a light per building.
void APortPawn::UpdateStreetLighting(const FVector& Observer)
{
    if(FVector::DistSquared(LastLightCentre,Observer)<FMath::Square(310.))return;
    LastLightCentre=Observer;
    if(LightingPreset==1&&MarineLayer&&DistrictFill){
        // Inland buildings pick up the cooler twilight mist. Preserve the
        // clear sunset over the marina, blending through the last city blocks.
        const float Inland=1.f-FMath::SmoothStep(54500.f,102000.f,static_cast<float>(-Observer.X));
        MarineLayer->SetFogDensity(.011f+.006f*Inland);
        MarineLayer->SetFogInscatteringColor(FMath::Lerp(FLinearColor(.147f,.072f,.195f),
            FLinearColor(.249f,.182f,.443f),Inland));
        DistrictFill->SetIntensity(.68f+.24f*Inland);
    }
    int32 Active=0;
    auto Illuminate=[&](const FVector& Position,FLinearColor Shade,float Strength,float Radius){
        const double Dist=FVector::Distance(Position,Observer);
        if(Dist>8200.)return;
        if(Active==StreetLights.Num()){
            auto* Light=NewObject<UPointLightComponent>(this);
            Light->SetMobility(EComponentMobility::Movable);
            Light->SetIntensityUnits(ELightUnits::Candelas);
            Light->SetSourceRadius(49.f);
            Light->SetSoftSourceRadius(78.f);
            Light->SetCastShadows(false);
            Light->RegisterComponent();
            StreetLights.Add(Light);
        }
        auto* Light=StreetLights[Active++].Get();
        Light->SetWorldLocation(Position);
        Light->SetAttenuationRadius(Radius);
        Light->SetLightColor(Shade);
        Light->SetIntensity(Strength*(LightingPreset==1?.65f:1.f)*(1.-FMath::SmoothStep(5500.,8200.,Dist)));
        Light->SetVisibility(true);
    };
    if(LightingPreset>0){
        const int32 GridX=FMath::RoundToInt(Observer.X/12500.);
        const int32 GridY=FMath::RoundToInt(Observer.Y/12500.);
        const FLinearColor Coral(1.f,.029f,.226f),Azure(.023f,.635f,1.f),Warm(1.f,.63f,.34f);
        for(int32 X=GridX-1;X<=GridX+1;X++)for(int32 Y=GridY-1;Y<=GridY+1;Y++){
            const FVector Origin(X*12500.,Y*12500.,0.);
            for(int32 Side:{-1,1}){
                for(int32 Along:{-1,1}){
                    const auto& Hue=Side==Along?Coral:Azure;
                    const bool Canopy=X==0&&Y==0&&Along>0&&Side<0;
                    Illuminate(Origin+FVector(Along*1430,Side*1245,420),Hue,Canopy?43.f:81.f,1510.f);
                    const bool EastCafe=X==0&&Y==0&&Along>0&&Side>0;
                    Illuminate(Origin+FVector(Along*2470,Side*1840,527),Hue,EastCafe?9.f:Canopy?19.f:85.f,EastCafe?720.f:1380.f);
                    Illuminate(Origin+FVector(Along*1860,Side*3070,415),Warm,87.f,1330.f);
                }
                Illuminate(Origin+FVector(3450*Side,-905*Side,647),Warm,184.f,1920.f);
                Illuminate(Origin+FVector(-905*Side,-4050*Side,647),Warm,184.f,1920.f);
            }
        }
        // Light leaking from the curved hotel overhang, along both fascias.
        for(int32 Bay=0;Bay<3;Bay++){
            const FLinearColor Rose(1.f,.064f,.318f);
            // East arcade. Keep the pendants below the opaque roof.
            // The visible diffusers and valance have their own radiance.
            // Keep the pink spill on the street side, and use small pools
            // over the counter so hands and faces retain their local color.
            Illuminate(FVector(2684.+Bay*604.,1454.,384.),Warm,5.4f,478.f);
            Illuminate(FVector(2779.+Bay*509.,1222.,487.),FLinearColor(1.f,.043f,.255f),14.f,742.f);
            Illuminate(FVector(2530.+Bay*758.,1935.,293.),FLinearColor(1.f,.699f,.445f),6.5f,430.f);
            Illuminate(FVector(2630.+Bay*1100.,-1755.,425.),Rose,49.f,1060.f);
            Illuminate(FVector(2065.,-2400.-Bay*1260.,425.),Rose,49.f,1060.f);
            Illuminate(FVector(2840.+Bay*1110.,-2025.,328.),Warm,14.f,540.f);
            Illuminate(FVector(2270.,-2720.-Bay*1100.,339.),Warm,14.f,530.f);
        }
    }
    for(int32 I=Active;I<StreetLights.Num();I++)StreetLights[I]->SetVisibility(false);
}
