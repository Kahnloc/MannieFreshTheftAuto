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
#include "Components/TextRenderComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"
#include "Misc/Paths.h"
#include "Misc/FileHelper.h"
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
        if(Roughness>=0)M->SetScalarParameterValue(TEXT("Roughness"),Roughness*.01f);
        if(Metallic>=0)M->SetScalarParameterValue(TEXT("Metallic"),Metallic*.01f);
    }
    Palette.Add(Key,M);
    return M;
}

bool APortPawn::BuildCity()
{
    using namespace PortScene;
    auto* Sun=NewObject<UDirectionalLightComponent>(this,TEXT("LGT_Key_Sun"));
    Sun->SetMobility(EComponentMobility::Movable);
    Sun->SetAtmosphereSunLight(true);
    Sun->SetIntensity(8.5f);Sun->SetLightColor(FLinearColor(1,.866f,.708f));
    Sun->SetWorldRotation(FRotator(-36,53,0));
    Sun->SetLightSourceAngle(1.05f);
    Sun->SetDynamicShadowDistanceMovableLight(18500.f);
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
        Dome->SetMaterial(0,Daylight);
        Dome->SetWorldScale3D(FVector(7600.));
        Dome->RegisterComponent();
    }else{
        auto* Sky=NewObject<USkyAtmosphereComponent>(this);
        Sky->RegisterComponent();
    }
    auto* Fill=NewObject<USkyLightComponent>(this,TEXT("LGT_Fill_Sky"));
    Fill->SetMobility(EComponentMobility::Movable);
    Fill->SetIntensity(Daylight?.78f:1.16f);Fill->RegisterComponent();
    auto* Haze=NewObject<UExponentialHeightFogComponent>(this);
    Haze->SetFogDensity(.013f);Haze->SetStartDistance(3500.f);
    Haze->SetFogHeightFalloff(.21f);Haze->SetFogMaxOpacity(.68f);
    Haze->SetFogInscatteringColor(FLinearColor(.52f,.65f,.76f));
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
    for(const auto& Value:Data->GetArrayField(TEXT("boxes"))){
        const FRow& B=Value->AsArray();
        FVector Loc=FVector(-N(B,2),N(B,0),N(B,1))*100.;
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
    for(const auto& Val:Data->GetArrayField(TEXT("palms"))){
        const auto& B=Val->AsArray();
        AddProp(TEXT("palm"),FVector(-N(B,1),N(B,0),0)*100.,N(B,3),N(B,2)/9.,13000.);
    }
    if(Data->HasField(TEXT("props"))){
        for(const auto& Val:Data->GetArrayField(TEXT("props"))){
            const auto& B=Val->AsArray();
            if(B.Num()>=6)AddProp(S(B,0),FVector(-N(B,3),N(B,1),N(B,2))*100.,N(B,4),N(B,5),8500.);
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
            if(Sec.UVs.IsEmpty()&&VehicleMesh){
                // Both near and distant meshes can use baked colour swatches.
                // Wear owns the vertex colours, so keep the swatch in the
                // material tint and anchor scratches to undeformed positions.
                Sec.UVs.Reserve(Sec.Points.Num());
                for(const auto& V:Sec.Points)Sec.UVs.Emplace((V.X+.48*V.Y)/355.,(V.Z-.24*V.Y)/186.);
            }
            for(int32 Index:Sec.Indices)if(!Sec.Points.IsValidIndex(Index))return false;
            Sec.BuildBasis();
        }
        return true;
    };
    // Discard each intermediate JSON tree before parsing the next mesh. Keep
    // native vertex buffers only. The v1 single-file layout remains readable.
    Data->RemoveField(TEXT("boxes"));
    Data->RemoveField(TEXT("signs"));
    if(Data->HasField(TEXT("meshKeys"))){
        for(const auto& KeyValue:Data->GetArrayField(TEXT("meshKeys"))){
            const FString Key=KeyValue->AsString();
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
    // Check topology once before sharing indices and UVs across run poses.
    for(const auto& Pair:Models){
        const auto* Rest=Models.Find(Pair.Key==TEXT("reloadHands")?TEXT("hands"):TEXT("runner0"));
        const auto& Pose=Pair.Value;
        if(!Rest||Pose.Num()!=Rest->Num()||Pose.IsEmpty())continue;
        bool Matches=true;
        for(int32 I=0;Matches&&I<Rest->Num();I++){
            const auto& A=Pose[I];
            const auto& B=(*Rest)[I];
            Matches=A.Points.Num()==B.Points.Num()&&A.Indices==B.Indices&&
                A.Surface==B.Surface&&A.Color==B.Color&&A.UVs==B.UVs;
        }
        if(Matches)CompatiblePoses.Add(Pair.Key);
    }
    bSharedPoses=true;
    for(int32 Frame=0;Frame<=8;Frame++){
        if(!CompatiblePoses.Contains(FString::Printf(TEXT("runner%d"),Frame)))bSharedPoses=false;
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
    Fill->RecaptureSky();
    return true;
}

void APortPawn::Show(const FString& Slot,const FString& Model,const FVector& Pos,const FRotator& Rot,FVector Scale)
{
    auto& Comp=Actors.FindOrAdd(Slot);
    Used.Add(Slot);
    if(!Comp){
        Comp=NewObject<UProceduralMeshComponent>(this);
        Comp->SetCanEverAffectNavigation(false);
        Comp->SetCollisionEnabled(ECollisionEnabled::NoCollision);Comp->SetGenerateOverlapEvents(false);
        if(Slot==TEXT("hands")||Slot==TEXT("forearms")||Model==TEXT("smoke")||Model.StartsWith(TEXT("flame")))Comp->SetCastShadow(false);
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
        for(int32 I=0;I<Sections->Num();I++){
            const auto& Sec=(*Sections)[I];
            Comp->CreateMeshSection(I,Sec.Points,Sec.Indices,Sec.Normals,Sec.UVs,TArray<FColor>(),Sec.Tangents,false);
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
                }else if(Part.StartsWith(TEXT("light_"))||Part==TEXT("lamp")||Part==TEXT("sign_glow")||
                         Sec.Color==TEXT("effbff")){
                    Roughness=17;Metallic=21;Surface=TEXT("Headlight");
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
            Comp->SetMaterial(I,Tint(Sec.Color,Surface,Roughness,Metallic));
        }
    }
    Comp->SetWorldTransform(FTransform(Rot,Pos,Scale));
    Comp->SetVisibility(true);
}

void APortPawn::ShowStreets(const FVector& Observer)
{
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

void APortPawn::BlendPoses(const FString& Slot,const TArray<FPortPose>& Poses)
{
    if(Poses.IsEmpty()||!Actors.Contains(Slot))return;
    auto* Body=Actors[Slot].Get();
    const auto& Base=*Poses[0].Sections;
    for(int32 I=0;I<Base.Num();I++){
        const auto& Src=Base[I];
        if(Poses.Num()==1){
            Body->UpdateMeshSection(I,Src.Points,Src.Normals,Src.UVs,TArray<FColor>(),Src.Tangents);
            continue;
        }
        const int32 Count=Src.Points.Num();
        const bool Mapped=Src.Tangents.Num()==Count;
        PoseVertices.SetNumUninitialized(Count);
        PoseNormals.SetNumUninitialized(Count);
        PoseTangents.Reset();
        if(Mapped)PoseTangents.Reserve(Count);
        for(int32 J=0;J<Count;J++){
            FVector P=FVector::ZeroVector,N=FVector::ZeroVector,U=FVector::ZeroVector;
            for(const auto& Layer:Poses){
                const auto& Sec=(*Layer.Sections)[I];
                P+=Sec.Points[J]*Layer.Weight;
                N+=Sec.Normals[J]*Layer.Weight;
                if(Mapped)U+=Sec.Tangents[J].TangentX*Layer.Weight;
            }
            PoseVertices[J]=P;
            PoseNormals[J]=N.GetSafeNormal();
            if(Mapped){
                U-=PoseNormals[J]*FVector::DotProduct(U,PoseNormals[J]);
                PoseTangents.Emplace(U.GetSafeNormal(),Src.Tangents[J].bFlipTangentY);
            }
        }
        Body->UpdateMeshSection(I,PoseVertices,PoseNormals,Src.UVs,TArray<FColor>(),PoseTangents);
    }
}

void APortPawn::ShowRunner(const TSharedPtr<FJsonObject>& Player,const FVector& Feet,
    const FRotator& Facing,double Time,float Dt)
{
    const int32 Id=Player->GetIntegerField(TEXT("id"));
    const FString Slot=FString::Printf(TEXT("player%d"),Id);
    auto& State=Motion.FindOrAdd(Id);
    const bool Duck=Player->GetBoolField(TEXT("duck"));
    const bool Air=!Player->GetBoolField(TEXT("floor"));
    const bool Slide=Player->GetIntegerField(TEXT("slide"))>0;
    const double Vx=Player->GetNumberField(TEXT("vx")),Vz=Player->GetNumberField(TEXT("vz"));
    const double Speed=FMath::Sqrt(Vx*Vx+Vz*Vz);
    const bool Sprint=(Player->GetIntegerField(TEXT("last"))&16)&&Speed>5.1&&!Air&&!Duck&&!Slide;
    if(State.WasAirborne&&!Air)State.Landed=Time;
    State.WasAirborne=Air;
    auto Ease=[Dt](double& Blend,bool On,double Rate){
        Blend=FMath::FInterpConstantTo(Blend,On?1.:0.,double(Dt),Rate);
    };
    Ease(State.Stride,Speed>.7,7.);
    Ease(State.Sprint,Sprint,6.);
    Ease(State.Air,Air,11.);
    Ease(State.Slide,Slide,10.);
    Ease(State.Crouch,Duck&&!Slide,8.);
    State.Gait=FMath::Fmod(State.Gait+Dt*FMath::Min(16.,Speed*1.98),8.);
    const double Flinch=FMath::Clamp(1.-(Time-State.Hit)/.24,0.,1.);
    const double Recoil=FMath::Square(FMath::Clamp(1.-(Time-State.Shot)/.14,0.,1.));
    const double Landing=FMath::Sin(PI*FMath::Clamp((Time-State.Landed)/.24,0.,1.));
    Show(Slot,TEXT("runner0"),Feet,Facing);
    const bool Idle=State.Stride==0.&&State.Air==0.&&State.Crouch==0.&&State.Slide==0.&&Flinch==0.&&Landing<.001;
    if(bSharedPoses&&Time>=State.NextSample&&(!State.Idle||!Idle)){
        State.Idle=Idle;
        const double RangeSq=FVector::DistSquared(CameraPos,Feet);
        State.NextSample=Time+1./(RangeSq<1000.*1000.?56.:RangeSq<6500.*6500.?29.:12.);
        TArray<FPortPose> Poses;
        Poses.Reserve(10);
        Poses.Add(FPortPose{&Models[TEXT("runner0")],1.});
        auto Layer=[this,&Poses](const FString& Key,double Mix){
            if(Mix<.001||!CompatiblePoses.Contains(Key))return;
            Mix=FMath::Min(1.,Mix);
            for(auto& Pose:Poses)Pose.Weight*=1.-Mix;
            Poses.Add(FPortPose{&Models[Key],Mix});
        };
        const int32 Step=int32(State.Gait);
        const double Phase=State.Gait-Step;
        // Divide a single stride weight between the current and next key.
        Poses[0].Weight=1.-State.Stride;
        Poses.Add(FPortPose{&Models[FString::Printf(TEXT("runner%d"),1+Step)],State.Stride*(1.-Phase)});
        Poses.Add(FPortPose{&Models[FString::Printf(TEXT("runner%d"),1+(Step+1)%8)],State.Stride*Phase});
        Layer(TEXT("sprinting"),.36*State.Sprint);
        Layer(TEXT("crouching"),State.Crouch);
        Layer(TEXT("jumping"),State.Air);
        Layer(TEXT("falling"),State.Air*FMath::SmoothStep(.1,3.8,-Player->GetNumberField(TEXT("vy"))));
        Layer(TEXT("landing"),Landing*.83*(1.-State.Crouch));
        Layer(TEXT("sliding"),State.Slide);
        Layer(TEXT("flinch"),Flinch*(1.-.72*FMath::Max(State.Slide,State.Crouch)));
        Poses.RemoveAll([](const FPortPose& LayerPose){return LayerPose.Weight<1.e-6;});
        BlendPoses(Slot,Poses);
    }
    const int32 Gun=Player->GetIntegerField(TEXT("gun"));
    const auto& Profile=Data->GetArrayField(TEXT("gear"))[Gun]->AsArray();
    const double Load=FPortReload::Read(*Player,PortScene::N(Profile,4)).Pose();
    FRotator Aim=Facing;
    Aim.Pitch=FMath::RadiansToDegrees((Id==Self?Pitch:Player->GetNumberField(TEXT("p")))+Player->GetNumberField(TEXT("climb")));
    Aim.Pitch+=Recoil*5.-29.*Load-8.*Flinch-12.*State.Sprint;
    Aim.Roll-=Load*32.+Flinch*11.;
    FVector Grip(32.,14.,139.);
    Grip=FMath::Lerp(Grip,FVector(39.,14.,78.),State.Crouch);
    Grip=FMath::Lerp(Grip,FVector(32.,14.,127.),State.Air);
    Grip=FMath::Lerp(Grip,FVector(3.,14.,75.),State.Slide);
    Grip.Z-=11.*Landing+9.*Load+7.*Flinch;
    Grip.X-=5.*Recoil+8.*Flinch;
    const FVector HeldAt=Feet+Facing.RotateVector(Grip);
    if(!Player->HasField(TEXT("preparing"))||!Player->GetBoolField(TEXT("preparing")))
        Show(FString::Printf(TEXT("equip%d"),Id),FString::Printf(TEXT("g%d"),Gun),HeldAt,Aim);
    ChargeSkin(Slot,Id,Time);
    if(Time>=State.NextBolt&&FVector::DistSquared(CameraPos,Feet)<FMath::Square(4800.)){
        const FPortTersla Status=FPortTersla::Read(*Player);
        if(Status.Slow){
            const double Side=FMath::Sin(Time*24.)>0.?1.:-1.;
            const FVector Lower=Feet+Facing.RotateVector(FVector(0.,22.*Side,19.));
            const FVector Upper=Feet+Facing.RotateVector(FVector(11.,-24.*Side,Duck?54.:82.));
            Arc(Lower,Upper,Status.SlowPercent>=50?2.4:1.7);
        }
        State.NextBolt=Time+.16;
    }
}

void APortPawn::Present(float Dt)
{
    using namespace PortScene;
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
        AimBlend=ReloadBlend=Kick=0;
    }
    AimBlend=FMath::FInterpTo(AimBlend,Zoom?Me->GetNumberField(TEXT("ads")):0.,double(Dt),30.);
    ReloadBlend=FMath::FInterpTo(ReloadBlend,Reload.Pose(),double(Dt),Reload.Remaining?24.:37.);
    SwapTime=FMath::Max(0.,SwapTime-Dt);
    StepPhase=FMath::Fmod(StepPhase+FMath::Min(Speed,7.)*Dt*1.7,2.*PI);
    FVector Goal=Pos(Me);
    Centre=FVector::DistSquared(Centre,Goal)>1.e6?Goal:FMath::VInterpTo(Centre,Goal,Dt,32.f);
    FVector Head=Centre+FVector(0,0,Driving?166.:Me->GetBoolField(TEXT("duck"))?94.:159.);
    // Only the server's angular offsets affect the camera. Cosmetic kick is
    // confined to the held model and cannot pull the reticle off the ray.
    View=FRotator(FMath::RadiansToDegrees(Pitch+Me->GetNumberField(TEXT("climb"))),
        FMath::RadiansToDegrees(Yaw+Me->GetNumberField(TEXT("sway"))),0);
    UpdateSight(Goal+FVector(0.,0.,Me->GetBoolField(TEXT("duck"))?94.:159.),View.Vector());
    const float ZoomLens=Gun==8?31.f:Gun==4?66.f:Gun==FPortGuide::Comet?82.f:75.f;
    CrashKick=FMath::Max(0.,CrashKick-Dt*3.1);
    Lens=FMath::FInterpTo(Lens,Driving?103.f:FMath::Lerp(96.f,ZoomLens,float(AimBlend)),Dt,23.f);
    CameraPos=Head;
    if(Driving||bThird||Dead){
        FVector Offset=View.RotateVector(Driving?FVector(-755,0,183):FVector(-325.+150.*AimBlend,62,36));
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
        if(const auto* Nearby=Barriers.Find(Tile(Head)))for(const auto& Box:*Nearby)Clip(Box);
        for(const auto& Val:Snapshot->GetArrayField(TEXT("covers")))Clip(Solid(Val->AsObject()));
        CameraPos=Head+Offset*Fraction;
        CameraPos.Z=FMath::Max(CameraPos.Z,32.);
        View=(Head+View.Vector()*2400-CameraPos).Rotation();
    }
    if(!Dead&&!Driving&&!bThird){
        const double Step=Me->GetBoolField(TEXT("floor"))&&!Me->GetBoolField(TEXT("duck"))?
            FMath::Min(1.,Speed/6.6)*(1-AimBlend):0.;
        const double Dip=FMath::Max(ReloadBlend,SwapTime*5.);
        const double Pulse=FMath::Square(Kick/RecoilDuration)*RecoilScale;
        const double Hurt=FMath::Clamp(1.-(Time-Motion.FindOrAdd(Self).Hit)/.22,0.,1.)*(1.-.88*AimBlend);
        FRotator Aim=View;
        Aim.Pitch+=Pulse*3.4-29.*Dip-Hurt*4.;
        Aim.Roll-=Dip*32.+Hurt*8.;
        Aim.Yaw-=5.*(1.-AimBlend);
        // At full aim the open ring's centre is 9.8 cm above the asset origin.
        // Both meshes are at source scale to keep the ring and hands aligned.
        FVector Hand=CameraPos+View.RotateVector(FVector(
            53.5-Pulse*4.4-AimBlend*14.5-Hurt*2.,
            21.1*(1.-AimBlend)+1.2*FMath::Sin(StepPhase)*Step,
            -19.2+(Gun==4||Gun==8?1.1:9.4)*AimBlend+.75*FMath::Sin(2.*StepPhase)*Step-15.4*Dip));
        if(Throwing){
            Hand=CameraPos+View.RotateVector(FVector(50.,17.,-5.));
            Aim=View;
        }else Show(TEXT("hands"),FString::Printf(TEXT("g%d"),Gun),Hand,Aim);
        if(Models.Contains(TEXT("hands"))){
            Show(TEXT("forearms"),TEXT("hands"),Hand,Aim);
            const int32 Stage=FMath::RoundToInt(32.*ReloadBlend);
            if(LastHandPose!=Stage&&CompatiblePoses.Contains(TEXT("reloadHands"))){
                LastHandPose=Stage;
                TArray<FPortPose> Poses;
                Poses.Add(FPortPose{&Models[TEXT("hands")],1.-Stage/32.});
                Poses.Add(FPortPose{&Models[TEXT("reloadHands")],Stage/32.});
                BlendPoses(TEXT("forearms"),Poses);
            }
            ChargeSkin(TEXT("forearms"),Self,Time);
        }
    }
    const auto& Fleet=Data->GetArrayField(TEXT("fleet"));
    double Best=530;
    if(Driving)Prompt=TEXT("E   EXIT VEHICLE");
    for(const auto& Entry:Cars){
        const auto& C=Entry.Value;
        const int32 Wreck=C->GetIntegerField(TEXT("down"));
        const int32 Burn=C->HasField(TEXT("burn"))?C->GetIntegerField(TEXT("burn")):0;
        const int32 Type=C->GetIntegerField(TEXT("t"));
        FVector P=Entry.Key==Riding?Centre:Pos(C);
        const double Range=FVector::Dist(P,Goal);
        if(Range>18000||!Fleet.IsValidIndex(Type))continue;
        const auto& Spec=Fleet[Type]->AsArray();
        const bool Bike=FPortVehicle::IsBike(Spec);
        FRotator A(-C->GetNumberField(TEXT("braking"))*2.3,FMath::RadiansToDegrees(C->GetNumberField(TEXT("a"))),C->GetNumberField(TEXT("lean"))*(Bike?19.:-2.6));
        const FVector Size=FPortVehicle::SizeCM(Spec);
        const FString Detail=Type==3?FString(TEXT("vector")):FString::Printf(TEXT("motor%d"),Type);
        const FString Model=Range<8900&&Models.Contains(Detail)?Detail:FString::Printf(TEXT("v%d"),Type);
        if(Wreck&&Bike){A.Roll=74.;P.Z=Size.Y*.43;}
        const FString Slot=LocalModel(Model,P,A);
        DamageVehicle(Slot,Model,C,Size);
        const bool Traffic=C->GetNumberField(TEXT("auto"))>0;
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
    ShowStreets(Goal);
    for(const auto& Val:Snapshot->GetArrayField(TEXT("people"))){
        const auto& P=Val->AsObject();
        int32 Id=P->GetIntegerField(TEXT("id")),Vehicle=P->GetIntegerField(TEXT("car"));
        if(P->GetIntegerField(TEXT("down"))||Vehicle>=0||(Id==Self&&!bThird))continue;
        FVector Feet=Id==Self?Centre:Pos(P);
        if(FVector::DistSquared(Goal,Feet)>FMath::Square(37500.))continue;
        FRotator Facing(0,FMath::RadiansToDegrees(Id==Self?Yaw:P->GetNumberField(TEXT("a"))),0);
        ShowRunner(P,Feet,Facing,Time,Dt);
    }
    if(Throwing)Prompt.Empty();
    DrawEffects(Dt);
    for(auto& Pair:ChargeRibbons)Pair.Value->SetVisibility(VisibleRibbons.Contains(Pair.Key));
    for(auto& Pair:Actors)if(!Used.Contains(Pair.Key))Pair.Value->SetVisibility(false);
}

