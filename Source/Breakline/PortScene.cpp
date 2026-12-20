#include "PortPawn.h"
#include "PortDamage.h"
#include "PortStatus.h"
#include "ProceduralMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/SpotLightComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/TextRenderComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"
#include "Engine/GameViewportClient.h"
#include "UnrealClient.h"
#include "Misc/Paths.h"
#include "Misc/FileHelper.h"
#include "Misc/CommandLine.h"
#include "Serialization/JsonSerializer.h"

namespace PortScene
{
    using FRow = TArray<TSharedPtr<FJsonValue>>;
    double N(const FRow& Row,int32 I){return Row[I]->AsNumber();}
    FString S(const FRow& Row,int32 I){return Row[I]->AsString();}
    FVector Pos(const TSharedPtr<FJsonObject>& P){
        return FVector(-P->GetNumberField(TEXT("z")),P->GetNumberField(TEXT("x")),P->HasField(TEXT("y"))?P->GetNumberField(TEXT("y")):0)*100.;
    }
    FIntPoint Tile(const FVector& P){
        return FIntPoint(FMath::FloorToInt(P.X/13000.),FMath::FloorToInt(P.Y/13000.));
    }
    FBox Solid(const TSharedPtr<FJsonObject>& P){
        return FBox(FVector(-P->GetNumberField(TEXT("f")),P->GetNumberField(TEXT("l")),P->GetNumberField(TEXT("b")))*100.,
                    FVector(-P->GetNumberField(TEXT("t")),P->GetNumberField(TEXT("r")),P->GetNumberField(TEXT("h")))*100.);
    }
    FString MaterialName(const FRow& B){
        if(N(B,7)==0&&N(B,2)==1030&&N(B,5)==60)return TEXT("Sand");
        switch(int32(N(B,7))){
            case 1: return TEXT("Asphalt");
            case 2: return TEXT("Paving");
            case 3: return TEXT("Glow");
            case 4: return TEXT("CurtainWall");
            case 5: return TEXT("Shopfront");
            case 6: return TEXT("Office");
            case 7: return N(B,1)<.06?TEXT("Marking"):TEXT("Paint");
            case 8: return TEXT("Water");
            default:return TEXT("Concrete");
        }
    }
}
UMaterialInstanceDynamic* APortPawn::Tint(const FString& Hex,const FString& Surface,
                                          int32 Roughness,int32 Metallic)
{
    const FString Key=FString::Printf(TEXT("%s/%s/%d/%d"),*Surface,*Hex,Roughness,Metallic);
    if(const auto* Existing=Palette.Find(Key))return Existing->Get();
    auto& Master=Masters.FindOrAdd(Surface);
    if(!Master){
        const FString Path=FString::Printf(TEXT("/Game/PortSolGenerated/M_%s.M_%s"),*Surface,*Surface);
        Master=LoadObject<UMaterialInterface>(nullptr,*Path,nullptr,LOAD_NoWarn);
        // Direct editor runs before material generation use an engine fallback.
        if(!Master)Master=Paint;
    }
    auto* M=UMaterialInstanceDynamic::Create(Master.Get(),this);
    const bool PreviewCharge=Master==Paint&&Surface==TEXT("Electrified");
    M->SetVectorParameterValue(TEXT("Color"),PreviewCharge?FLinearColor(.1f,.57f,1.f):
        FLinearColor::FromSRGBColor(FColor::FromHex(Hex)));
    if(Master!=Paint){
        M->SetScalarParameterValue(TEXT("PortSky"),FMath::Max(0,LightingPreset));
        if(Roughness>=0)M->SetScalarParameterValue(TEXT("Roughness"),Roughness*.01f);
        if(Metallic>=0)M->SetScalarParameterValue(TEXT("Metallic"),Metallic*.01f);
    }
    Palette.Add(Key,M);
    if(Surface==TEXT("Water"))SeaFinish=M;
    if(Surface==TEXT("Asphalt")||Surface==TEXT("Marking")||Surface==TEXT("Paving"))
        WetSurfaces.Add(M);
    return M;
}

// Change the sky, direct and indirect light, distance haze and materials
// together. Both gameplay and the editor camera route use these settings.
void APortPawn::SetLighting(int32 Preset)
{
    if(Preset==LightingPreset||!DistrictSun||!DistrictFill||!MarineLayer)return;
    LightingPreset=Preset;
    LastLightCentre=FVector(1.e9);
    const bool Night=Preset==2,Dusk=Preset==1;
    if(CourtyardBounce)CourtyardBounce->SetIntensity(Night?0.f:Dusk?32.f:368.f);
    DistrictSun->SetIntensity(Night?.435f:Dusk?1.26f:5.9f);
    DistrictSun->SetLightColor(Night?FLinearColor(.40f,.59f,1.f):
        Dusk?FLinearColor(1.f,.38f,.17f):FLinearColor(1.f,.895f,.754f));
    DistrictSun->SetWorldRotation(FRotator(Night?-27.:Dusk?-7.8:-37.,Night?-148.:Dusk?-155.:53.,0));
    DistrictSun->SetLightSourceAngle(Dusk?1.63f:1.02f);
    if(SkyMaterial)SkyMaterial->SetScalarParameterValue(TEXT("PortSky"),Preset);
    for(auto& Pair:Palette)Pair.Value->SetScalarParameterValue(TEXT("PortSky"),Preset);
    MarineLayer->SetFogDensity(Night?.011f:Dusk?.011f:.0057f);
    MarineLayer->SetStartDistance(4900.f);
    MarineLayer->SetFogHeightFalloff(.18f);
    MarineLayer->SetFogMaxOpacity(Night?.83f:.72f);
    MarineLayer->SetFogInscatteringColor(Night?FLinearColor(.024f,.026f,.061f):
        Dusk?FLinearColor(.147f,.072f,.195f):FLinearColor(.46f,.604f,.8f));
    DistrictFill->SetIntensity(Night?1.86f:Dusk?.68f:.51f);
    DistrictFill->RecaptureSky();
    UE_LOG(LogTemp,Display,TEXT("Port Sol lighting preset %d"),Preset);
}

bool APortPawn::BuildCity()
{
    using namespace PortScene;
    auto* Sun=NewObject<UDirectionalLightComponent>(this,TEXT("LGT_Key_Sun"));
    DistrictSun=Sun;
    Sun->SetMobility(EComponentMobility::Movable);
    Sun->SetAtmosphereSunLight(true);
    Sun->SetDynamicShadowDistanceMovableLight(24500.f);
    Sun->RegisterComponent();
    auto* Daylight=LoadObject<UMaterialInterface>(nullptr,
        TEXT("/Game/PortSolGenerated/M_Skyline.M_Skyline"),nullptr,LOAD_NoWarn);
    if(Daylight){
        auto* Dome=NewObject<UStaticMeshComponent>(this,TEXT("HDR_Sky"));
        Dome->SetCanEverAffectNavigation(false);
        Dome->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Dome->SetGenerateOverlapEvents(false);
        Dome->SetCastShadow(false);
        Dome->SetStaticMesh(Sphere);
        SkyMaterial=UMaterialInstanceDynamic::Create(Daylight,this);
        Dome->SetMaterial(0,SkyMaterial);
        Dome->SetWorldScale3D(FVector(7600.));
        Dome->RegisterComponent();
    }else{
        auto* Sky=NewObject<USkyAtmosphereComponent>(this);
        Sky->RegisterComponent();
    }
    auto* Fill=NewObject<USkyLightComponent>(this,TEXT("LGT_Fill_Sky"));
    DistrictFill=Fill;
    Fill->SetMobility(EComponentMobility::Movable);
    Fill->RegisterComponent();
    auto* Haze=NewObject<UExponentialHeightFogComponent>(this);
    MarineLayer=Haze;
    Haze->RegisterComponent();

    auto AddBarrier=[this](const FBox& Box){
        // Include enough overlap for the longest vehicle camera arm.
        FIntPoint Low=Tile(Box.Min-FVector(900.)),High=Tile(Box.Max+FVector(900.));
        for(int32 X=Low.X;X<=High.X;X++)for(int32 Y=Low.Y;Y<=High.Y;Y++){
            Barriers.FindOrAdd(FIntPoint(X,Y)).Add(Box);
        }
    };
    const bool HasSolids=Data->HasField(TEXT("solids"));
    if(HasSolids){
        for(const auto& Val:Data->GetArrayField(TEXT("solids")))AddBarrier(Solid(Val->AsObject()));
        Data->RemoveField(TEXT("solids"));
    }
    TMap<FString,TArray<FTransform>> Batches;
    const auto& CityBoxes=Data->GetArrayField(TEXT("boxes"));
    if(HasSolids&&!BuildDistrict(CityBoxes.Num())){
        Status=TEXT("Missing or incompatible district bake. Run Tools/bake-district.cjs.");
        return false;
    }
    TSet<int32> Replaced;
    if(!LoadPromenade()){
        Status=TEXT("Missing or incompatible guest data. Run Tools/bake-promenade.cjs.");
        return false;
    }
    if(HasSolids&&!BuildVenues(CityBoxes.Num(),Replaced)){
        Status=TEXT("Missing or incompatible venue bake. Run Tools/bake-venues.cjs.");
        return false;
    }
    int32 BoxIndex=0;
    for(const auto& Value:CityBoxes){
        if(Replaced.Contains(BoxIndex++))continue;
        const FRow& B=Value->AsArray();
        // Road paint is now part of the asphalt at every viewing distance.
        // Keep unrelated trim and markings such as the basketball lines.
        if(N(B,7)==7 && FMath::IsNearlyEqual(N(B,1),.023,1.e-5)
            && FMath::IsNearlyEqual(N(B,4),.025,1.e-5))continue;
        FVector Loc=FVector(-N(B,2),N(B,0),N(B,1))*100.;
        // Keep the tide level at -32 cm in both renderers for the quay and hulls.
        if(N(B,7)==8)Loc.Z=-82.;
        FVector Scale(N(B,5),N(B,3),N(B,4));
        // Geometry with the same tint can have very different physical surfaces.
        FString Key=(N(B,7)==7?TEXT("D"):TEXT("W"))+S(B,6)+MaterialName(B);
        Batches.FindOrAdd(Key).Emplace(FRotator(0,FMath::RadiansToDegrees(N(B,8)),0),Loc,Scale);
        if(!HasSolids&&Scale.Z>.75&&Loc.Z>0)AddBarrier(FBox(Loc-Scale*50,Loc+Scale*50));
    }
    for(const auto& Batch:Batches){
        auto* Group=NewObject<UInstancedStaticMeshComponent>(this);
        Group->SetCanEverAffectNavigation(false);
        Group->SetMobility(EComponentMobility::Movable);
        Group->SetStaticMesh(Cube);
        Group->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Group->SetGenerateOverlapEvents(false);
        Group->SetMaterial(0,Tint(Batch.Key.Mid(1,6),Batch.Key.Mid(7)));
        // The reflected eye is below the water and the road slab. Keep all
        // receiving surfaces out of its view, including the separate paint.
        const FString Finish=Batch.Key.Mid(7);
        if(Finish==TEXT("Asphalt")||Finish==TEXT("Paving")||Finish==TEXT("Marking")||Finish==TEXT("Water"))
            Group->SetHiddenInSceneCapture(true);
        const bool Detail=Batch.Key.StartsWith(TEXT("D"));
        if(Detail){Group->SetCullDistances(13000,21000);Group->SetCastShadow(false);}
        Group->RegisterComponent();
        Group->AddInstances(Batch.Value,false,true,false);
    }
    for(const auto& Value:Data->GetArrayField(TEXT("signs"))){
        const FRow& B=Value->AsArray();
        auto* Label=NewObject<UTextRenderComponent>(this);
        Label->SetCanEverAffectNavigation(false);
        Label->SetCastShadow(false);
        Label->SetText(FText::FromString(S(B,6)));
        Label->SetHorizontalAlignment(EHTA_Center);
        Label->SetVerticalAlignment(EVRTA_TextCenter);
        Label->SetWorldSize(float(N(B,4)*90.));
        Label->SetTextRenderColor(FColor::FromHex(S(B,7)));
        Label->SetWorldLocationAndRotation(FVector(-N(B,2),N(B,0),N(B,1))*100.,FRotator(0,180-FMath::RadiansToDegrees(N(B,5)),0));
        Label->SetCullDistance(11500.f);Label->RegisterComponent();
    }
    auto AddProp=[this](const FString& Name,const FVector& PosCm,double YawRadians,double Scale,double RangeCm){
        const int32 Id=StreetProps.AddDefaulted();
        FPortProp& Prop=StreetProps[Id];
        Prop.Model=Name;Prop.Location=PosCm;
        // Street art is baked facing +X. Scene placement in the shared layout
        // uses the source model's +Z and a counterclockwise rotation.
        Prop.Rotation=FRotator(0,180.-FMath::RadiansToDegrees(YawRadians),0);
        Prop.Scale=Scale;
        Prop.CullSquared=RangeCm*RangeCm;
        PropTiles.FindOrAdd(Tile(PosCm)).Add(Id);
    };
    const bool bTrees=BuildGrove();
    if(!bTrees)UE_LOG(LogTemp,Warning,TEXT("Grove unavailable, using fallback meshes"));
    if(!bTrees)for(const auto& Val:Data->GetArrayField(TEXT("palms"))){
        const auto& B=Val->AsArray();
        AddProp(TEXT("palm"),FVector(-N(B,1),N(B,0),0)*100.,N(B,3),N(B,2)/9.,13000.);
    }
    if(Data->HasField(TEXT("props"))){
        for(const auto& Val:Data->GetArrayField(TEXT("props"))){
            const auto& B=Val->AsArray();
            if(B.Num()>=6&&(!bTrees||(S(B,0)!=TEXT("oak")&&S(B,0)!=TEXT("hedge")&&S(B,0)!=TEXT("pink"))))AddProp(S(B,0),FVector(-N(B,3),N(B,1),N(B,2))*100.,N(B,4),N(B,5),8500.);
        }
    }
    Data->RemoveField(TEXT("palms"));
    Data->RemoveField(TEXT("props"));
    auto ReadSections=[this](const FString& Key,const FRow& Rows)->bool{
        auto& Sections=Models.FindOrAdd(Key);
        const bool VehicleMesh=FPortVehicle::IsMesh(Key);
        for(const auto& Val:Rows){
            const auto& Row=Val->AsArray();
            if(Row.Num()<3)return false;
            auto& Sec=Sections.AddDefaulted_GetRef();Sec.Color=S(Row,0);
            const auto& Vert=Row[1]->AsArray();
            if(Vert.Num()%3||Row[2]->AsArray().Num()%3)return false;
            Sec.Points.Reserve(Vert.Num()/3);
            Sec.Indices.Reserve(Row[2]->AsArray().Num());
            for(int32 I=0;I<Vert.Num();I+=3)Sec.Points.Emplace(N(Vert,I),N(Vert,I+1),N(Vert,I+2));
            for(const auto& Id:Row[2]->AsArray())Sec.Indices.Add(int32(Id->AsNumber()));
            if(Row.Num()>=5&&Row[3]->Type==EJson::Array&&Row[4]->Type==EJson::String){
                const FRow& UV=Row[3]->AsArray();
                if(UV.Num()==Sec.Points.Num()*2&&!S(Row,4).IsEmpty()){
                    for(int32 I=0;I<UV.Num();I+=2)Sec.UVs.Emplace(N(UV,I),N(UV,I+1));
                    FString Stem=FPaths::GetBaseFilename(S(Row,4));
                    for(int32 I=0;I<Stem.Len();++I)if(!FChar::IsAlnum(Stem[I]))Stem[I]=TEXT('_');
                    Sec.Surface=TEXT("Mapped_")+Stem;
                }
            }
            if(Row.Num()>5&&Row[5]->Type==EJson::String)Sec.Finish=S(Row,5).ToLower();
            if((Key==TEXT("motor9")||Key==TEXT("motor10")||Key==TEXT("motor11")||Key==TEXT("motor12"))&&
               (Sec.Finish==TEXT("light_rear")||Sec.Finish==TEXT("lamp_red")||
                Sec.Finish==TEXT("red_lens")||Sec.Finish==TEXT("red"))){
                // Anchor optics to the original panel, including on a dent.
                Sec.Surface=TEXT("RearLens");
                Sec.UVs.Reset(Sec.Points.Num());
                for(const auto& V:Sec.Points)Sec.UVs.Emplace(-V.Y*.01,V.Z*.01);
                RearLights.FindOrAdd(Key).Add(Sections.Num()-1);
            }
            if(VehicleMesh&&Sec.Finish==TEXT("registration")&&Sec.Points.Num()>=3){
                const FBox Frame(Sec.Points);
                const FVector Span=Frame.GetSize();
                if(Span.Y>1.&&Span.Z>1.){
                    Sec.Surface=TEXT("Registration");
                    Sec.UVs.Reset(Sec.Points.Num());
                    for(const FVector& V:Sec.Points)
                        Sec.UVs.Emplace((V.Y-Frame.Min.Y)/Span.Y,(Frame.Max.Z-V.Z)/Span.Z);
                    PlateSections.Add(Key,Sections.Num()-1);
                }
            }
            if(Sec.UVs.IsEmpty()&&VehicleMesh){
                // Both near and distant meshes can use baked colour swatches.
                // Wear owns the vertex colours, so keep the swatch in the
                // material tint and anchor scratches to undeformed positions.
                Sec.UVs.Reserve(Sec.Points.Num());
                for(const auto& V:Sec.Points)Sec.UVs.Emplace((V.X+.48*V.Y)/355.,(V.Z-.24*V.Y)/186.);
            }
            for(int32 Index:Sec.Indices)if(!Sec.Points.IsValidIndex(Index))return false;
            Sec.BuildBasis();
            if(Key==TEXT("motor0") && Row.Num()>6){
                if(Row[6]->Type!=EJson::Array)return false;
                const FRow& Patch=Row[6]->AsArray();
                if(Patch.Num()%4)return false;
                Sec.PanelRotations.Reserve(Patch.Num()/4);
                for(int32 I=0;I<Patch.Num();I+=4){
                    const int32 J=int32(N(Patch,I));
                    if(!Sec.Normals.IsValidIndex(J)||!Sec.Tangents.IsValidIndex(J))return false;
                    const FVector Aim=FVector(N(Patch,I+1),N(Patch,I+2),N(Patch,I+3)).GetSafeNormal();
                    if(Aim.IsNearlyZero())return false;
                    const FQuat Correction=FQuat::FindBetweenNormals(Sec.Normals[J],Aim);
                    Sec.PanelRotations.Emplace(J,Correction);
                    Sec.Normals[J]=Aim;
                    Sec.Tangents[J].TangentX=Correction.RotateVector(Sec.Tangents[J].TangentX);
                }
            }
        }
        if(VehicleMesh)FindTirePatches(Key,Sections);
        return true;
    };
    // Discard each intermediate JSON tree before parsing the next mesh. Keep
    // native vertex buffers only. The v1 single-file layout remains readable.
    Data->RemoveField(TEXT("boxes"));
    Data->RemoveField(TEXT("signs"));
    if(Data->HasField(TEXT("meshKeys"))){
        for(const auto& KeyValue:Data->GetArrayField(TEXT("meshKeys"))){
            const FString Key=KeyValue->AsString();
            // Older clients read these baked poses from the same district.
            // The current renderer uses the joint atlas in Looks.bin.
            if(Key.StartsWith(TEXT("runner"))||Key==TEXT("hands")||Key==TEXT("reloadHands")||
               Key==TEXT("flinch")||Key==TEXT("crouching")||Key==TEXT("sprinting")||Key==TEXT("sliding")||
               Key==TEXT("jumping")||Key==TEXT("falling")||Key==TEXT("landing"))continue;
            FString Text;
            FRow Rows;
            const FString File=FPaths::ProjectContentDir()/TEXT("City")/(Key+TEXT(".json"));
            if(Key.IsEmpty()||Key!=FPaths::GetCleanFilename(Key)||
               !FFileHelper::LoadFileToString(Text,*File)||
               !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text),Rows)||!ReadSections(Key,Rows)){
                Status=TEXT("Could not load city mesh ")+Key;
                return false;
            }
        }
    }else if(Data->HasField(TEXT("meshes"))){
        for(const auto& Pair:Data->GetObjectField(TEXT("meshes"))->Values){
            if(!ReadSections(Pair.Key,Pair.Value->AsArray())){
                Status=TEXT("Malformed city mesh ")+Pair.Key;return false;
            }
        }
        Data->RemoveField(TEXT("meshes"));
    }else{
        Status=TEXT("No Port Sol mesh manifest found.");return false;
    }
    bSplitCarbine=SplitCarbine();
    BuildCometRound();
    // The final distance tier shares the browser's reduced traffic meshes.
    // Meshes are stored in millimetres with one RGB swatch per vertex.
    {
        FString Text;
        FRow Shapes;
        if(!FFileHelper::LoadFileToString(Text,*(FPaths::ProjectContentDir()/TEXT("City/DistanceCars.json")))||
           !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text),Shapes)||
           Shapes.Num()!=Data->GetArrayField(TEXT("fleet")).Num()){
            Status=TEXT("Run Tools/bake-avenue.cjs to prepare distant traffic.");
            return false;
        }
        for(int32 Type=0;Type<Shapes.Num();Type++){
            const auto& Row=Shapes[Type]->AsArray();
            if(Row.Num()!=3)return false;
            auto& Sec=Models.FindOrAdd(FString::Printf(TEXT("farcar%d"),Type)).AddDefaulted_GetRef();
            Sec.Color=TEXT("ffffff");Sec.Surface=TEXT("DistanceTraffic");
            const auto& Coordinates=Row[0]->AsArray();
            if(!Coordinates.Num()||Coordinates.Num()!=3*Row[2]->AsArray().Num())return false;
            for(int32 J=0;J<Coordinates.Num();J+=3)
                Sec.Points.Emplace(N(Coordinates,J)*.1,N(Coordinates,J+1)*.1,N(Coordinates,J+2)*.1);
            for(const auto& Index:Row[1]->AsArray()){
                const int32 Id=int32(Index->AsNumber());
                if(!Sec.Points.IsValidIndex(Id))return false;
                Sec.Indices.Add(Id);
            }
            if(Sec.Indices.Num()%3)return false;
            for(const auto& Swatch:Row[2]->AsArray()){
                const uint32 RGB=uint32(Swatch->AsNumber());
                Sec.Pigment.Emplace(uint8(RGB>>16),uint8(RGB>>8),uint8(RGB),255);
            }
            Sec.BuildBasis();
        }
    }
    if(!LoadSleeves()||!LoadLooks()){
        Status=TEXT("Prepare the player wardrobe with Tools/bake-sleeves.mjs and Tools/bake-looks.mjs.");
        return false;
    }
    // Reuse the low-poly smoke hull as an animated translucent flame volume.
    if(const auto* Smoke=Models.Find(TEXT("smoke"))){
        auto Gold=*Smoke,RedFlame=*Smoke;
        auto Shape=[](TArray<FPortSection>& Parts,const FString& Tone,double Height){
            for(auto& Sec:Parts){
                Sec.Color=Tone;Sec.Surface=TEXT("Fire");
                for(auto& V:Sec.Points){
                    const double Taper=1.-FMath::Clamp(V.Z*.009,-.2,.65);
                    V=V*FVector(.54*Taper,.53*Taper,Height);
                }
                Sec.BuildBasis();
            }
        };
        Shape(Gold,TEXT("ffc449"),.94);
        Shape(RedFlame,TEXT("ff4515"),1.36);
        Models.Add(TEXT("flameGold"),MoveTemp(Gold));
        Models.Add(TEXT("flameRed"),MoveTemp(RedFlame));
    }
    FString Mood;
    FParse::Value(FCommandLine::Get(),TEXT("PortSky="),Mood);
    SetLighting(Mood==TEXT("night")?2:Mood==TEXT("dusk")?1:0);
    bResidentScene=!FParse::Param(FCommandLine::Get(),TEXT("PortColdScene"));
    if(bResidentScene)ReserveScene();
    return true;
}

void APortPawn::ReserveScene()
{
    // Build once before connecting. Reuse by type, never by geographic
    // instance, so two neighborhoods can share the same vertex buffers.
    FString Text;
    PortScene::FRow Budget;
    if(FFileHelper::LoadFileToString(Text,*(FPaths::ProjectContentDir()/TEXT("City/SpawnBudget.json")))&&
       FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text),Budget)){
        for(const auto& Value:Budget){
            const auto& Entry=Value->AsArray();
            if(Entry.Num()!=2)continue;
            FString Model=PortScene::S(Entry,0);
            const bool Street=Model.RemoveFromStart(TEXT("street:"));
            const int32 Count=int32(PortScene::N(Entry,1));
            if(Count<1||Count>48||!Models.Contains(Model))continue;
            for(int32 I=0;I<Count;I++){
                const FString Slot=Street?FString::Printf(TEXT("street_%d"),NextPropSlot++):
                    FString::Printf(TEXT("local_%s_%d"),*Model,I);
                Show(Slot,Model,FVector::ZeroVector,FRotator::ZeroRotator);
                SetSlotVisible(*Actors.FindChecked(Slot),false);
                if(Street)FreePropSlots.FindOrAdd(Model).Add(Slot);
            }
        }
    }
    const int32 Slots=Actors.Num();
    ShowPromenade(0.,true);
    Used.Reset();
    UE_LOG(LogTemp,Display,TEXT("Port Sol reserved %d foreground and %d guest meshes"),Slots,Actors.Num()-Slots);
}

void APortPawn::SetSlotVisible(UProceduralMeshComponent& Component,bool bShow)
{
    // Visibility on an entire procedural component can invalidate its
    // scene proxy. Switch its sections in place across culling transitions.
    const int32 Count=Component.GetNumSections();
    if(!Count)return;
    if(bResidentScene){
        if(Component.IsMeshSectionVisible(0)==bShow)return;
        for(int32 I=0;I<Count;I++)Component.SetMeshSectionVisible(I,bShow);
    }else{
        if(Component.IsVisible()==bShow)return;
        Component.SetVisibility(bShow);
    }
    if(bReviewWalk)++(bShow?WalkWork.Shown:WalkWork.Hidden);
}

void APortPawn::Show(const FString& Slot,const FString& Model,const FVector& Pos,const FRotator& Rot,FVector Scale)
{
    auto& Comp=Actors.FindOrAdd(Slot);
    Used.Add(Slot);
    if(!Comp){
        Comp=NewObject<UProceduralMeshComponent>(this);
        Comp->SetCanEverAffectNavigation(false);
        Comp->SetCollisionEnabled(ECollisionEnabled::NoCollision);Comp->SetGenerateOverlapEvents(false);
        const bool ViewPart=Slot==TEXT("hands")||Slot==TEXT("forearms")||Slot==TEXT("viewMagazine")||Slot==TEXT("viewRound");
        if(ViewPart||Model==TEXT("smoke")||Model.StartsWith(TEXT("flame"))||
           Model.StartsWith(TEXT("farcar")))Comp->SetCastShadow(false);
        if(ViewPart)Comp->SetHiddenInSceneCapture(true);
        Comp->RegisterComponent();
    }
    if(ModelKeys.FindRef(Slot)!=Model){
        auto* Sections=Models.Find(Model);
        if(!Sections)return;
        ModelKeys.Add(Slot,Model);
        ChargedSlots.Remove(Slot);
        DamageState.Remove(Slot);
        Comp->ClearAllMeshSections();
        const bool VehicleMesh=FPortVehicle::IsMesh(Model);
        if(bReviewWalk)++WalkWork.Meshes;
        for(int32 I=0;I<Sections->Num();I++){
            const auto& Sec=(*Sections)[I];
            if(bReviewWalk)WalkWork.Vertices+=Sec.Points.Num();
            if(const auto* Fabric=Sleeves.Find(Model)){
                Comp->CreateMeshSection(I,Sec.Points,Sec.Indices,Sec.Normals,Sec.UVs,Fabric->WristUV,Fabric->ClothUV,
                    TArray<FVector2D>(),Sec.Pigment,Sec.Tangents,false);
                Comp->SetMaterial(I,Tint(Sec.Color,Sec.Surface,73,0));
                continue;
            }
            if(VehicleMesh||Sec.Finish==TEXT("mat_motor")||Model==TEXT("vector")){
                // UV1/2 hold the dry panel's original coordinates in metres.
                // Keep both rain and lens masks attached through a dent.
                TArray<FVector2D> AcrossHeight,Along;
                AcrossHeight.Reserve(Sec.Points.Num());
                Along.Reserve(Sec.Points.Num());
                for(const FVector& Vertex:Sec.Points){
                    AcrossHeight.Emplace(-Vertex.Y*.01,Vertex.Z*.01);
                    Along.Emplace(Vertex.X*.01,0.);
                }
                Comp->CreateMeshSection(I,Sec.Points,Sec.Indices,Sec.Normals,Sec.UVs,AcrossHeight,Along,
                    TArray<FVector2D>(),Sec.Pigment,Sec.Tangents,false);
            }else{
                Comp->CreateMeshSection(I,Sec.Points,Sec.Indices,Sec.Normals,Sec.UVs,Sec.Pigment,Sec.Tangents,false);
            }
            FString Surface=Sec.Surface.IsEmpty()?TEXT("Paint"):Sec.Surface;
            int32 Roughness=55,Metallic=0;
            if(Model==TEXT("smoke"))Surface=TEXT("Smoke");
            if(Surface==TEXT("Smoke")||Surface==TEXT("Fire"))Roughness=Metallic=-1;
            if(VehicleMesh){
                const FString& Part=Sec.Finish;
                const bool Rubber=Part.Contains(TEXT("tire"))||Part.Contains(TEXT("rubber"))||
                    Sec.Color==TEXT("292c35")||Sec.Color==TEXT("131924")||Sec.Color==TEXT("19191b");
                if(Sec.Surface.IsEmpty())Surface=TEXT("Bodywork");
                Roughness=24;Metallic=37;
                if(Rubber){Roughness=86;Metallic=0;}
                else if(Part.Contains(TEXT("mirror"))||Part.Contains(TEXT("chrome"))||
                        Part.Contains(TEXT("machined"))||Sec.Color==TEXT("b7bdc2")){
                    Roughness=14;Metallic=88;
                }else if(Part==TEXT("glass")||Part==TEXT("tint")||Part==TEXT("lens")){
                    Roughness=11;Metallic=7;Surface=TEXT("Windshield");
                }else if(Part.StartsWith(TEXT("light_"))||Part==TEXT("lamp")||Part==TEXT("lamp_red")||
                         Part==TEXT("red_lens")||Part==TEXT("red")||Part==TEXT("sign_glow")||
                         Sec.Color==TEXT("effbff")){
                    Roughness=17;Metallic=21;
                    if(Surface!=TEXT("RearLens"))Surface=TEXT("Headlight");
                }else if(Part.Contains(TEXT("rim"))||Part.Contains(TEXT("disc"))||Part.Contains(TEXT("alloy"))){
                    Roughness=32;Metallic=71;
                }else if(Part.Contains(TEXT("gloss"))||Sec.Color==TEXT("20303d")){
                    Roughness=14;Metallic=26;
                }else if(Part.Contains(TEXT("matte"))||Part.Contains(TEXT("interior"))||
                         Part.Contains(TEXT("leather"))||Part.Contains(TEXT("fabric"))||Part.Contains(TEXT("panel_gap"))){
                    Roughness=74;Metallic=0;
                }
            }else if(Model.StartsWith(TEXT("runner"))||Model==TEXT("rider")||Model==TEXT("hands")){
                Roughness=73;
            }else if(Model.StartsWith(TEXT("g"))){
                Roughness=Sec.Color==TEXT("21262a")?47:29;
                Metallic=Sec.Color==TEXT("242931")?79:63;
                const auto& Gear=Data->GetArrayField(TEXT("gear"));
                const int32 Id=FCString::Atoi(*Model.Mid(1));
                if(Gear.IsValidIndex(Id)&&Sec.Color==Gear[Id]->AsArray()[9]->AsString())Metallic=31;
            }else if(Model==TEXT("pad")&&Sec.Color==TEXT("4fffd2")){
                Surface=TEXT("Glow");
            }
            if(Surface==TEXT("RearLens")){
                // Each car has its own stop signal, even on identical models.
                Tint(TEXT("690a11"),Surface);
                if(auto* Rear=Comp->CreateDynamicMaterialInstance(I,Masters[Surface])){
                    Rear->SetVectorParameterValue(TEXT("Color"),FLinearColor(.145f,.003f,.006f));
                    Rear->SetScalarParameterValue(TEXT("LampKind"),float(FCString::Atoi(*Model.Mid(5))));
                }
            }else if(Surface==TEXT("Registration")){
                // The pool can reassign this component to a different car.
                // A private material keeps its serial independent of the fleet.
                Tint(TEXT("ffffff"),Surface);
                Comp->CreateDynamicMaterialInstance(I,Masters[Surface]);
            }else Comp->SetMaterial(I,Tint(Sec.Color,Surface,Roughness,Metallic));
        }
    }
    Comp->SetWorldTransform(FTransform(Rot,Pos,Scale));
    SetSlotVisible(*Comp,true);
}

void APortPawn::ShowStreets(const FVector& Observer)
{
    UpdateStreetLighting(Observer);
    // Preserve each stationary prop's transform across frames. Reassign its
    // component only after it leaves range, reusing the existing vertex buffer.
    for(auto It=ActiveProps.CreateIterator();It;++It){
        FPortProp& Prop=StreetProps[*It];
        if(FVector::DistSquared(Observer,Prop.Location)>Prop.CullSquared){
            FreePropSlots.FindOrAdd(Prop.Model).Add(MoveTemp(Prop.Slot));
            It.RemoveCurrent();
        }else Used.Add(Prop.Slot);
    }
    const FIntPoint Tile=PortScene::Tile(Observer);
    for(int32 X=Tile.X-1;X<=Tile.X+1;X++)for(int32 Y=Tile.Y-1;Y<=Tile.Y+1;Y++){
        const auto* Indices=PropTiles.Find(FIntPoint(X,Y));
        if(!Indices)continue;
        for(int32 Id:*Indices){
            FPortProp& Prop=StreetProps[Id];
            if(ActiveProps.Contains(Id)||FVector::DistSquared(Observer,Prop.Location)>Prop.CullSquared)continue;
            auto& Available=FreePropSlots.FindOrAdd(Prop.Model);
            Prop.Slot=Available.Num()?Available.Pop(EAllowShrinking::No):FString::Printf(TEXT("street_%d"),NextPropSlot++);
            ActiveProps.Add(Id);
            Show(Prop.Slot,Prop.Model,Prop.Location,Prop.Rotation,FVector(Prop.Scale));
        }
    }
}

void APortPawn::ShowRunner(const TSharedPtr<FJsonObject>& Player,const FVector& Feet,
    const FRotator& Facing,double Time,float Dt)
{
    const int32 Id=Player->GetIntegerField(TEXT("id"));
    const FString Slot=FString::Printf(TEXT("player%d"),Id);
    auto& State=Motion.FindOrAdd(Id);
    const bool Duck=Player->GetBoolField(TEXT("duck"));
    PoseOutfit(Player,Feet,Facing,Time,Dt,Slot,State);
    ChargeSkin(Slot,Id,Time);
    if(Time>=State.NextBolt&&FVector::DistSquared(CameraPos,Feet)<FMath::Square(4800.)){
        const FPortTersla ChargeState=FPortTersla::Read(*Player);
        if(ChargeState.Slow){
            const double Side=FMath::Sin(Time*24.)>0.?1.:-1.;
            const FVector Lower=Feet+Facing.RotateVector(FVector(0.,22.*Side,19.));
            const FVector Upper=Feet+Facing.RotateVector(FVector(11.,-24.*Side,Duck?54.:82.));
            Arc(Lower,Upper,ChargeState.SlowPercent>=50?2.4:1.7);
        }
        State.NextBolt=Time+.16;
    }
}

void APortPawn::Present(float Dt)
{
    using namespace PortScene;
    const double FrameBegin=bReviewWalk?FPlatformTime::Seconds():0.;
    WalkWork=FWalkWork{};
    Used.Reset();VisibleRibbons.Reset();Prompt.Empty();
    // Pool heavy procedural meshes by model, not by city-wide instance id.
    // The pool size then follows the maximum visible count on the local route.
    TMap<FString,int32> DrawCount;
    auto LocalModel=[this,&DrawCount](const FString& Model,const FVector& P,const FRotator& A,double Scale=1.){
        const int32 Number=DrawCount.FindOrAdd(Model)++;
        const FString Slot=FString::Printf(TEXT("local_%s_%d"),*Model,Number);
        Show(Slot,Model,P,A,FVector(Scale));
        return Slot;
    };
    const int32 Riding=Me->GetIntegerField(TEXT("car")),Gun=Me->GetIntegerField(TEXT("gun"));
    const bool Driving=Riding>=0,Dead=Me->GetIntegerField(TEXT("down"))>0;
    const auto& Gear=Data->GetArrayField(TEXT("gear"));
    if(!Gear.IsValidIndex(Gun))return;
    const auto& Profile=Gear[Gun]->AsArray();
    const double Time=GetWorld()->GetTimeSeconds();
    const double Speed=FMath::Sqrt(FMath::Square(Me->GetNumberField(TEXT("vx")))+FMath::Square(Me->GetNumberField(TEXT("vz"))));
    const FPortReload Reload=FPortReload::Read(*Me,N(Profile,4));
    const bool Throwing=Me->HasField(TEXT("preparing"))&&Me->GetBoolField(TEXT("preparing"));
    const bool Zoom=!Driving&&!Dead&&!Throwing&&!Reload.Remaining&&(Held&128);
    if(LastGun!=Gun){
        if(LastGun>=0)SwapTime=.20;
        LastGun=Gun;
        AimBlend=ReloadBlend=SupportReach=Kick=0;
        MagazinePhase=ReturnAge=-1.;
        bBreakerVisible=false;
    }
    // The pose and lens follow predicted aim. Mouse sensitivity follows
    // local button edges. Spread, recoil and damage remain authoritative.
    const bool FirstPerson=!Driving&&!Dead&&!bThird;
    const double VisualAim=FirstPerson?AimInput.Fraction:(Zoom?Me->GetNumberField(TEXT("ads")):0.);
    // The scope and the first-person meshes hand off on the same predicted
    // ADS step. Keeping the eased FOV out of this test avoids a second lag.
    bScopeView=FirstPerson&&Gun==8&&VisualAim>.8&&!Throwing;
    // Convert the actual lens when changing between the legacy vehicle
    // camera and an on-foot 16:9 reference, preserving the vertical view.
    const bool VerticalLens=FirstPerson||bThird;
    if(VerticalLens!=bVerticalLens){
        const double Prior=FPortAim::Vertical(Lens,bVerticalLens?FPortAim::Aspect:4./3.);
        Lens=float(FPortAim::Horizontal(Prior,VerticalLens?FPortAim::Aspect:4./3.));
        bVerticalLens=VerticalLens;
    }
    if(FirstPerson){
        const auto Next=FPortAim::StepView({AimBlend,FPortAim::Vertical(Lens)},VisualAim,Gun,Speed,Dt);
        AimBlend=Next.Pose;
        Lens=float(FPortAim::Horizontal(Next.VerticalFov));
    }else AimBlend=FMath::FInterpTo(AimBlend,VisualAim,double(Dt),30.);
    AdvanceMagazine(Reload,Gun==1&&!Throwing&&!Dead&&!Driving&&!Me->HasTypedField<EJson::Object>(TEXT("tumble")),Dt);
    AdvanceCometHand(Reload,Gun==FPortGuide::Comet&&!Throwing&&!Dead&&!Driving&&!bThird&&
        !Me->HasTypedField<EJson::Object>(TEXT("tumble")),Dt);
    AdvanceBreaker(Gun==3&&!Throwing&&!Dead&&!Driving&&!bThird&&!Me->HasTypedField<EJson::Object>(TEXT("tumble")),
        (Held&17)==17&&Me->GetBoolField(TEXT("floor"))&&!Me->GetBoolField(TEXT("duck"))&&
        !Me->GetIntegerField(TEXT("slide"))&&(!Me->HasField(TEXT("dash"))||!Me->GetIntegerField(TEXT("dash"))),
        Reload.Remaining||AimBlend>.01||SwapTime>0.,Speed,Dt);
    SwapTime=FMath::Max(0.,SwapTime-Dt);
    StepPhase=FMath::Fmod(StepPhase+FMath::Min(Speed,7.)*Dt*1.7,2.*PI);
    FVector Goal=Pos(Me);
    Centre=FVector::DistSquared(Centre,Goal)>1.e6?Goal:FMath::VInterpTo(Centre,Goal,Dt,32.f);
    const bool Shoulder=bThird&&!Driving&&!Dead;
    // Match sim.eye for every on-foot stance. The trajectory guide always
    // starts at the authoritative eye, never at an interpolated camera.
    const double EyeHeight=Driving?166.:OutfitScale*(Me->GetIntegerField(TEXT("slide"))?99.:
        Me->GetBoolField(TEXT("duck"))?109.:159.);
    if(!FirstPerson||FirstPersonEye<=0.)FirstPersonEye=EyeHeight;
    else FirstPersonEye+=(EyeHeight-FirstPersonEye)*(1.-FMath::Exp(-18.*Dt));
    FVector Head=Centre+FVector(0,0,FirstPerson?FirstPersonEye:EyeHeight);
    // Only the server's angular offsets affect the camera. Cosmetic kick is
    // confined to the held model and cannot pull the reticle off the ray.
    View=FRotator(FMath::RadiansToDegrees(Pitch+Me->GetNumberField(TEXT("climb"))),
        FMath::RadiansToDegrees(Yaw+Me->GetNumberField(TEXT("sway"))),0);
    UpdateSight(Goal+FVector(0.,0.,EyeHeight),View.Vector());
    const float ZoomLens=Gun==8?31.f:Gun==4?66.f:Gun==FPortGuide::Comet?82.f:75.f;
    CrashKick=FMath::Max(0.,CrashKick-Dt*3.1);
    ShoulderPace+=(FMath::SmoothStep(.9,6.35,Speed)-ShoulderPace)*(1.-FMath::Exp(-5.8*Dt));
    const double Vertical=69.+9.*ShoulderPace+14.*(1.-ShoulderPace)*FMath::SmoothStep(.14,.61,Pitch);
    if(!FirstPerson){
        const float OpenLens=Shoulder?float(FPortAim::Horizontal(Vertical)):96.f;
        Lens=FMath::FInterpTo(Lens,Driving?103.f:FMath::Lerp(OpenLens,ZoomLens,float(AimBlend)),Dt,23.f);
    }
    bool Tucked=false;
    CameraPos=Head;
    if(Driving||bThird||Dead){
        double LowerAngle=0.,LowerDrop=0.,SideReserve=0.;
        FVector Offset=View.RotateVector(Driving?FVector(-755,0,183):FVector(-325.+150.*AimBlend,62,36));
        if(Shoulder){
            // Keep the same lateral framing as shoulderView in the web client.
            // Use the live viewport, since the camera's nominal 16:9 lens
            // preserves vertical FOV even when the window is narrow.
            const auto* Client=GetWorld()->GetGameViewport();
            const FIntPoint Size=Client&&Client->Viewport?Client->Viewport->GetSizeXY():FIntPoint::ZeroValue;
            const double Aspect=Size.X>0&&Size.Y>0?double(Size.X)/Size.Y:16./9.;
            const double Across=FMath::Clamp(Aspect/1.56,.51,1.);
            const double Look=FMath::DegreesToRadians(View.Pitch);
            const double Narrow=1.-FMath::SmoothStep(.81,1.32,Aspect);
            const double Portrait=Narrow*FMath::SmoothStep(.095,.38,Look)*
                (1.-FMath::SmoothStep(.43,.63,Look))*(1.-ShoulderPace)*(1.-AimBlend);
            Offset=View.RotateVector(FVector(
                -FMath::Lerp(159.+117.*ShoulderPace,126.,AimBlend),
                FMath::Lerp(84.+7.*ShoulderPace,69.,AimBlend)*Across,
                FMath::Lerp(24.+12.*ShoulderPace,18.,AimBlend)));
            // Clip the lowered boom against cover. Guide.Sight still
            // projects the original server ray through this camera.
            LowerDrop=43.4*Portrait;
            Offset.Z-=LowerDrop;
            LowerAngle=.052*Portrait;
            SideReserve=38.*Narrow*(1.-AimBlend);
        }
        if(Driving)Offset.Z+=CrashKick*12.*FMath::Sin(CrashKick*PI*3.);
        double Fraction=1;
        auto Clip=[&](const FBox& Box){
            if(Box.ComputeSquaredDistanceToPoint(Head)>1.e6)return;
            double In=0,Out=Fraction;
            for(int Axis=0;Axis<3;Axis++){
                double Delta=FMath::Abs(Offset[Axis])<1.e-6?1.e-6:Offset[Axis];
                double T1=(Box.Min[Axis]-11-Head[Axis])/Delta,T2=(Box.Max[Axis]+11-Head[Axis])/Delta;
                In=FMath::Max(In,FMath::Min(T1,T2));Out=FMath::Min(Out,FMath::Max(T1,T2));
            }
            if(In<=Out)Fraction=In;
        };
        const auto* Nearby=Barriers.Find(Tile(Head));
        auto Sweep=[&](){
            Fraction=1.;
            if(Nearby)for(const auto& Box:*Nearby)Clip(Box);
            for(const auto& Val:Snapshot->GetArrayField(TEXT("covers")))Clip(Solid(Val->AsObject()));
        };
        Sweep();
        if((LowerDrop>0. || SideReserve>0.) && Fraction<.96){
            // Restore the lateral separation lost to the wall before
            // clipping again. The actual aiming ray stays at the eye.
            const double Keep=FMath::SmoothStep(.38,.96,Fraction);
            Offset+=View.RotateVector(FVector(0.,SideReserve*(1.-Keep),0.));
            Offset.Z+=LowerDrop*(1.-Keep);
            LowerAngle*=Keep;
            Sweep();
        }
        CameraPos=Head+Offset*Fraction;
        CameraPos.Z=FMath::Max(CameraPos.Z,32.);
        Tucked=Shoulder&&FVector::DistSquared(Head,CameraPos)<58.*58.;
        View=(Head+View.Vector()*2400-CameraPos).Rotation();
        View.Pitch-=FMath::RadiansToDegrees(LowerAngle*FMath::SmoothStep(.35,1.,Fraction));
    }
#if WITH_EDITOR
    if(bReviewWindow){
        // Stationary inspection through the glass with the live world
        // clock. Never used by a packaged client or a player camera.
        CameraPos=FVector(3449.,-1445.,1476.);
        View=(FVector(3475.,-1946.,1459.)-CameraPos).Rotation();
        Lens=FMath::RadiansToDegrees(2.*FMath::Atan(FMath::Tan(FMath::DegreesToRadians(14.5))*16./9.));
    }else if(ReviewIndex>=0){
        const auto& C=ReviewViews->GetArrayField(ReviewKeys[ReviewIndex]);
        Goal=CameraPos=FVector(-N(C,2),N(C,0),N(C,1))*100.;
        View=(FVector(-N(C,5),N(C,3),N(C,4))*100.-CameraPos).Rotation();
        Lens=FMath::RadiansToDegrees(2.*FMath::Atan(FMath::Tan(FMath::DegreesToRadians(N(C,6)*.5))*16./9.));
    }else
#endif
    if(FirstPerson&&!bScopeView){
        const double Step=Me->GetBoolField(TEXT("floor"))&&!Me->GetBoolField(TEXT("duck"))?
            FMath::Min(1.,Speed/6.6)*(1-AimBlend):0.;
        // A continuous cradle across inserts keeps the port in view.
        const double Cradle=Gun==1?ReloadBlend:0.;
        const double Dip=FMath::Max(Gun==1||Gun==FPortGuide::Comet?0.:ReloadBlend,SwapTime*5.);
        const double Pulse=FMath::Square(Kick/RecoilDuration)*RecoilScale;
        const double Hurt=FMath::Clamp(1.-(Time-Motion.FindOrAdd(Self).Hit)/.22,0.,1.)*(1.-.88*AimBlend);
        FRotator Aim=View;
        Aim.Pitch+=Pulse*3.4-29.*Dip-Hurt*4.+25.*Cradle;
        Aim.Roll-=Dip*32.+Hurt*8.+28.*Cradle;
        Aim.Yaw-=5.*(1.-AimBlend)+5.*Cradle;
        // At full aim the open ring's centre is 9.8 cm above the asset origin.
        // Both meshes are at source scale to keep the ring and hands aligned.
        FVector Hand=CameraPos+View.RotateVector(FVector(
            53.5-Pulse*4.4-AimBlend*14.5-Hurt*2.-3.*Cradle,
            21.1*(1.-AimBlend)+1.2*FMath::Sin(StepPhase)*Step+1.6*Cradle,
            -19.2+(Gun==4||Gun==8?1.1:9.4)*AimBlend+.75*FMath::Sin(2.*StepPhase)*Step-15.4*Dip+6.5*Cradle));
        if(FeedLift>0.){
            const double Lift=FMath::SmoothStep(0.,1.,FeedLift);
            const double Press=FMath::Sin(PI*FMath::SmoothStep(.76,1.,FeedPhase));
            // No reserve round can interrupt the first empty stroke.
            // Unwind the high lift before the first possible trigger.
            const double High=FeedSpan==102?FMath::SmoothStep(.04,.24,FeedPhase)*
                (1.-FMath::SmoothStep(.755,.985,FeedPhase)):0.;
            Hand+=View.RotateVector(FVector(-17.,-7.9,9.2-2.1*High+.6*Press)*Lift);
            Aim.Pitch+=(.688+23.09*High+.63*Press)*Lift;
            Aim.Yaw-=10.53*High*Lift;
            Aim.Roll+=(20.45-2.06*Press)*Lift;
            if(FeedPhase>=.36){
                // Lift the nose in the palm while the gun stays level.
                // Align the round with the bore for the final press.
                const double Tip=30.*(1.-High)*(1.-FMath::SmoothStep(.74,.94,FeedPhase));
                const FRotator Facing=(Aim.Quaternion()*FRotator(Tip,0.,0.).Quaternion()).Rotator();
                Show(TEXT("viewRound"),TEXT("g6Round"),Hand+Aim.RotateVector(FeedShift+FVector(30.3,4.3,-10.8)),Facing);
            }
        }
        if(BreakerLift>0.)RaiseBreaker(Hand,Aim);
        if(bBreakerVisible){
            // Centre of the upper tube rim in the baked mesh. The magazine
            // below it extends another centimetre beyond the muzzle.
            BreakerFacing=Aim;
            BreakerMuzzle=Hand+Aim.RotateVector(FVector(69.124,0.,.542));
        }
        if(Throwing){
            Hand=CameraPos+View.RotateVector(FVector(50.,17.,-5.));
            Aim=View;
        }else if(Gun==1&&bSplitCarbine){
            Show(TEXT("hands"),TEXT("g1View"),Hand,Aim);
            Show(TEXT("viewMagazine"),TEXT("g1Magazine"),Hand+Aim.RotateVector(MagazineTravel),Aim);
        }else Show(TEXT("hands"),FString::Printf(TEXT("g%d"),Gun),Hand,Aim);
        const int32 Look=Me->HasField(TEXT("lookId"))?Me->GetIntegerField(TEXT("lookId")):0;
        const double Reach=Gun==FPortGuide::Comet?0.:Gun==1?SupportReach:ReloadBlend;
        DrawSleeves(Look,Throwing?SleeveSlots-1:Gun,Reach,AimBlend,Hand,Aim);
        ChargeSkin(TEXT("forearms"),Self,Time);
    }
    const double CarStart=bReviewWalk?FPlatformTime::Seconds():0.;
    const auto& Fleet=Data->GetArrayField(TEXT("fleet"));
    double Best=530;
    int32 Lamps=0;
    struct FTrafficEmitter {
        FVector Position; FRotator Facing; FVector Size; int32 Type;
        bool Bike; double Braking; double Distance; bool Parked;
    };
    TArray<FTrafficEmitter,TInlineAllocator<32>> Emitters;
    LensPositions.Reset();
    LensSignals.Reset();
    RoadPoints.Reset();RoadDensity.Reset();
    if(Driving)Prompt=TEXT("E   EXIT VEHICLE");
    const double TrafficTime=FPlatformTime::Seconds();
    const FVector Sight=View.Vector();
    const double OuterCone=FMath::Cos(FMath::DegreesToRadians(.62*double(Lens)+5.));
    for(const auto& Entry:Cars){
        const auto& C=Entry.Value;
        const int32 Wreck=C->GetIntegerField(TEXT("down"));
        const int32 Burn=C->HasField(TEXT("burn"))?C->GetIntegerField(TEXT("burn")):0;
        const int32 Type=C->GetIntegerField(TEXT("t"));
        FVector P=Entry.Key==Riding?Centre:Pos(C);
        if(const auto* Sample=TrafficSamples.Find(Entry.Key))
            P+=Sample->Offset*FMath::Clamp(1.-20.*(TrafficTime-Sample->Began),0.,1.);
        const FVector Offset=P-CameraPos;
        const double Range=Offset.Size();
        if(Range>51000.||!Fleet.IsValidIndex(Type))continue;
        if(Range>18000.&&((Offset|Sight)<Range*OuterCone||Wreck))continue;
        const auto& Spec=Fleet[Type]->AsArray();
        const bool Bike=FPortVehicle::IsBike(Spec);
        FRotator A(-C->GetNumberField(TEXT("braking"))*2.3,FMath::RadiansToDegrees(C->GetNumberField(TEXT("a"))),C->GetNumberField(TEXT("lean"))*(Bike?19.:-2.6));
        const FVector Size=FPortVehicle::SizeCM(Spec);
        if(Range>18000.){
            LocalModel(FString::Printf(TEXT("farcar%d"),Type),P,A);
            if(LightingPreset>0&&(C->GetNumberField(TEXT("auto"))>0||C->GetIntegerField(TEXT("driver"))))
                RecordVehicleLenses(P,A,Size.X,Type,Bike,C->GetNumberField(TEXT("braking")));
            continue;
        }
        const FString Detail=Type==3?FString(TEXT("vector")):FString::Printf(TEXT("motor%d"),Type);
        const FString Model=Range<8900&&Models.Contains(Detail)?Detail:FString::Printf(TEXT("v%d"),Type);
        if(Wreck&&Bike){A.Roll=74.;P.Z=Size.Y*.43;}
        const FString Slot=LocalModel(Model,P,A);
        if(const auto* Lights=RearLights.Find(Model)){
            const float Stop=!Wreck&&C->GetNumberField(TEXT("braking"))>.08?1.f:0.f;
            for(const int32 Index:*Lights){
                if(auto* Rear=Cast<UMaterialInstanceDynamic>(Actors[Slot]->GetMaterial(Index))){
                    Rear->SetScalarParameterValue(TEXT("Brake"),Stop);
                    Rear->SetScalarParameterValue(TEXT("PortSky"),float(LightingPreset));
                    Rear->SetScalarParameterValue(TEXT("Powered"),Wreck?0.f:1.f);
                }
            }
        }
        if(const int32* Section=PlateSections.Find(Model)){
            if(auto* Plate=Cast<UMaterialInstanceDynamic>(Actors[Slot]->GetMaterial(*Section)))
                Plate->SetScalarParameterValue(TEXT("PlateRow"),14-Entry.Key%15);
        }
        DamageVehicle(Slot,Model,C,Size);
        AddRoadShade(Model,P,A.Yaw,Size,Bike,Bike&&Wreck!=0,Range);
        const bool Traffic=C->GetNumberField(TEXT("auto"))>0;
        if(!Wreck&&LightingPreset>0){
            const bool Parked=!Traffic&&!C->GetIntegerField(TEXT("driver"));
            const double Brake=C->GetNumberField(TEXT("braking"));
            if(!Parked)RecordVehicleLenses(P,A,Size.X,Type,Bike,Brake);
            if(Parked?(!Bike&&Range<2200.):Range<6600.)
                Emitters.Add(FTrafficEmitter{P,A,Size,Type,Bike,Brake,Range,Parked});
        }
        if(!Wreck&&Bike&&(Traffic||C->GetIntegerField(TEXT("driver")))){
            const FString Rider=LocalModel(TEXT("rider"),P,A);
            ChargeSkin(Rider,C->GetIntegerField(TEXT("driver")),Time);
        }
        if((Wreck>330||(!Wreck&&C->GetNumberField(TEXT("hp"))<=N(Spec,8)*.5))&&Range<10800){
            const FVector Vent=P+A.RotateVector(FVector(Size.X*.28,0,Size.Z*.55));
            const bool Flames=Burn>0||Wreck>580;
            const int32 Puffs=Flames?6:4;
            for(int32 I=0;I<Puffs;I++){
                const double Phase=FMath::Frac(Time*.81+double(I)/Puffs+Entry.Key*.037);
                const FVector Drift(Phase*64.,Phase*22.*FMath::Sin(3.*Time+I),Phase*255.);
                LocalModel(TEXT("smoke"),Vent+Drift,FRotator(0,Phase*185.,0),(.23+Phase*.9)*(Flames?1.35:.78));
            }
            if(Flames){
                for(int32 I=0;I<5;I++){
                    const double Pulse=.84+.25*FMath::Sin(24.*Time+I*2.8);
                    const FVector Tongue=Vent+FVector(19.*FMath::Cos(I*1.5),17.*FMath::Sin(I*1.5),Pulse*26.);
                    LocalModel(I%2?TEXT("flameGold"):TEXT("flameRed"),Tongue,FRotator(0,Time*154.,0),Pulse);
                }
            }
        }
        if(Wreck)continue;
        // Entry distance is horizontal. Match the host's separate height gate.
        const double Reach=FVector::Dist2D(P,Goal);
        if(!Driving&&Goal.Z<270.&&Reach<Best&&(Traffic||Reach<370.)&&!C->GetIntegerField(TEXT("driver"))){
            Prompt=(Traffic?TEXT("E   TAKE  /  "):Bike?TEXT("E   RIDE  /  "):TEXT("E   DRIVE  /  "))+S(Spec,0);
            Best=Reach;
        }
    }
    // Give nearby moving traffic priority even when a light backs up.
    ShowRoadShade();
    ShowVehicleLenses();
    Emitters.Sort([](const FTrafficEmitter& A,const FTrafficEmitter& B){
        return A.Parked!=B.Parked?!A.Parked:A.Distance<B.Distance;
    });
    for(const auto& Pair:Emitters){
        if(Lamps+(Pair.Parked||Pair.Bike?2:4)>40)continue;
        LightVehicle(Lamps,Pair.Position,Pair.Facing,Pair.Size,Pair.Type,Pair.Bike,Pair.Braking,Pair.Distance,Pair.Parked);
    }
    for(int32 I=Lamps;I<TrafficLights.Num();I++)TrafficLights[I]->SetVisibility(false);
    if(bReviewWalk)WalkWork.Cars=1000.*(FPlatformTime::Seconds()-CarStart);
    const auto& Missing=Snapshot->GetObjectField(TEXT("missing"));
    int32 Index=-1;
    if(Data->HasField(TEXT("refills"))){
        for(const auto& Val:Data->GetArrayField(TEXT("refills"))){
            ++Index;
            const auto& B=Val->AsArray();
            const FVector P=FVector(-N(B,1),N(B,0),N(B,2))*100.;
            const double Range=FVector::Dist(Goal,P);
            if(Range>7500.||Missing->HasField(FString::Printf(TEXT("frag%d"),Index)))continue;
            LocalModel(TEXT("refill"),P+FVector(0.,0.,83.+7.*FMath::Sin(Time*3.+Index)),FRotator(0.,Time*55.,0.),1.);
            if(!Driving&&Prompt.IsEmpty()&&Range<500.){
                Prompt=Me->GetIntegerField(TEXT("grenades"))<3?TEXT("GRENADES  +2"):TEXT("GRENADES  FULL");
            }
        }
        Index=-1;
    }
    for(const auto& Val:Data->GetArrayField(TEXT("items"))){
        ++Index;
        const auto& B=Val->AsArray();
        FVector P=FVector(-N(B,1),N(B,0),N(B,2))*100.;
        double Range=FVector::Dist(Goal,P);
        if(Range>9600||Missing->HasField(FString::FromInt(Index)))continue;
        int32 Kind=int32(N(B,3));
        LocalModel(FString::Printf(TEXT("g%d"),Kind),P+FVector(0,0,97+FMath::Sin(Time*3)*9),FRotator(0,Time*74,0),1.52);
        if(!Driving&&Range<Best&&Range<275){
            const auto& Pickup=Gear[Kind]->AsArray();
            Prompt=TEXT("E  ")+S(Pickup,0)+(Pickup.Num()>11&&N(Pickup,11)>0?TEXT("  /  PROJECTILE"):TEXT("  /  HITSCAN"));
            Best=Range;
        }
    }
    Index=-1;
    for(const auto& Val:Data->GetArrayField(TEXT("pads"))){
        const auto& B=Val->AsArray();
        FVector P=FVector(-N(B,1),N(B,0),N(B,2)+.14)*100.;
        if(FVector::DistSquared(Goal,P)<FMath::Square(16000.))
            Show(FString::Printf(TEXT("pad%d"),++Index),TEXT("pad"),P,FRotator::ZeroRotator);
    }
    Index=-1;
    for(const auto& Val:Snapshot->GetArrayField(TEXT("covers"))){
        auto& B=Val->AsObject();
        double L=B->GetNumberField(TEXT("l")),R=B->GetNumberField(TEXT("r")),T=B->GetNumberField(TEXT("t")),F=B->GetNumberField(TEXT("f"));
        FVector P=FVector(-(T+F)*.5,(L+R)*.5,B->GetNumberField(TEXT("b")))*100.;
        Show(FString::Printf(TEXT("cover%d"),++Index),TEXT("barricade"),P,FRotator::ZeroRotator,FVector(F-T,R-L,1));
    }
    const double StreetStart=bReviewWalk?FPlatformTime::Seconds():0.;
    ShowStreets(Goal);
    const double GuestStart=bReviewWalk?FPlatformTime::Seconds():0.;
    WalkWork.Streets=1000.*(GuestStart-StreetStart);
    const double ServerTime=Snapshot->GetNumberField(TEXT("tick"))/60.;
    PromenadeClock+=Dt;
    PromenadeClock=FMath::Abs(ServerTime-PromenadeClock)>.5?ServerTime:
        FMath::Lerp(PromenadeClock,ServerTime,FMath::Min(1.,3.*Dt));
#if WITH_EDITOR
    double SceneTime=ReviewIndex>=0?15.:PromenadeClock;
    if(ReviewKeys.IsValidIndex(ReviewIndex)&&(ReviewKeys[ReviewIndex].StartsWith(TEXT("R01-rim-"))||
        ReviewKeys[ReviewIndex].StartsWith(TEXT("R08-table-"))))
        SceneTime+=FCString::Atoi(*ReviewKeys[ReviewIndex].Right(3))*.01;
    ShowPromenade(SceneTime);
#else
    ShowPromenade(PromenadeClock);
#endif
    if(bReviewWalk)WalkWork.Guests=1000.*(FPlatformTime::Seconds()-GuestStart);
    for(const auto& Val:Snapshot->GetArrayField(TEXT("people"))){
        const auto& P=Val->AsObject();
        int32 Id=P->GetIntegerField(TEXT("id")),Vehicle=P->GetIntegerField(TEXT("car"));
        if(P->GetIntegerField(TEXT("down"))||Vehicle>=0||(Id==Self&&(!bThird||Tucked)))continue;
        FVector Feet=Id==Self?Centre:Pos(P);
        if(FVector::DistSquared(Goal,Feet)>FMath::Square(37500.))continue;
        FRotator Facing(0,FMath::RadiansToDegrees(Id==Self?Yaw:P->GetNumberField(TEXT("a"))),0);
        ShowRunner(P,Feet,Facing,Time,Dt);
    }
    if(Throwing)Prompt.Empty();
    DrawEffects(Dt);
    for(auto& Pair:ChargeRibbons)Pair.Value->SetVisibility(VisibleRibbons.Contains(Pair.Key));
    for(auto& Pair:Actors)if(!Used.Contains(Pair.Key))SetSlotVisible(*Pair.Value,false);
    ReflectStreet();
    if(bReviewWalk)WalkWork.Total=1000.*(FPlatformTime::Seconds()-FrameBegin);
}

