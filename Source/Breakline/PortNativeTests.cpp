#include "PortPawn.h"
#include "PortDamage.h"
#include "PortStatus.h"

#if WITH_DEV_AUTOMATION_TESTS
#include "Misc/AutomationTest.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPortCometTest,"Breakline.Equipment.CometAndThrows",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FPortCometTest::RunTest(const FString& Parameters)
{
    FJsonObject State;
    State.SetNumberField(TEXT("load"),210);
    State.SetNumberField(TEXT("loadSpan"),285);
    State.SetNumberField(TEXT("shell"),27);
    State.SetNumberField(TEXT("shellSpan"),102);
    const auto Empty=FPortReload::Read(State,285.);
    TestTrue(TEXT("Shell progress is independent of total time"),
        FMath::IsNearlyEqual(Empty.Phase(),75.f/102.f,1.e-5f)&&FMath::IsNearlyEqual(Empty.Overall(),75.f/285.f,1.e-5f));
    State.SetNumberField(TEXT("load"),51);
    State.SetNumberField(TEXT("loadSpan"),102);
    State.SetNumberField(TEXT("shell"),0);
    const auto Tactical=FPortReload::Read(State,123.);
    TestTrue(TEXT("Regular tactical reload uses the supplied span"),Tactical.Phase()==.5f);
    State.SetNumberField(TEXT("load"),0);
    TestTrue(TEXT("Interrupt restores ready pose"),FPortReload::Read(State,285.).Pose()==0.);

    // Reference values are from the server's predictComet / predictFrag in an
    // empty scene. The visual guide stops at contact before the first bounce.
    auto Floor=[](double Speed,double Gravity,double Radius,double Pitch){
        FVector Point(0.,0.,159.),Velocity(Speed*FMath::Cos(Pitch),0.,Speed*FMath::Sin(Pitch));
        for(int32 I=0;I<150;I++){
            const FVector Delta=FPortGuide::Advance(Velocity,Gravity);
            if(Point.Z+Delta.Z<=Radius)return Point.X+Delta.X*(Radius-Point.Z)/Delta.Z;
            Point+=Delta;
        }
        return -1.;
    };
    TestTrue(TEXT("Comet guide"),FMath::IsNearlyEqual(Floor(4400.,1350.,0.,0.),2098.8506,.01));
    TestTrue(TEXT("Regular toss guide"),FMath::IsNearlyEqual(Floor(2800.,1800.,9.5,.055),1375.2539,.01));
    TestTrue(TEXT("Short toss guide"),FMath::IsNearlyEqual(Floor(560.,1800.,9.5,-.125),201.7519,.01));
    const FBox Wall(FVector(125.,-45.,0.),FVector(140.,45.,210.));
    const FVector Origin(0.,0.,110.);
    const double Contact=FPortGuide::BoxDistance(Origin,FVector::ForwardVector,Wall,250.);
    TestTrue(TEXT("Cover stops preview"),Contact==125.);
    TestTrue(TEXT("Runner behind cover remains hidden"),
        FPortGuide::RunnerDistance(Origin-FVector(210.,0.,0.),FVector::ForwardVector,182.,Contact)==Contact);
    TestTrue(TEXT("Nearer runner ends preview early"),
        FPortGuide::RunnerDistance(Origin-FVector(98.,0.,0.),FVector::ForwardVector,182.,Contact)<Contact);
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPortSurfaceTest,"Breakline.Rendering.TangentBasis",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FPortSurfaceTest::RunTest(const FString& Parameters)
{
    FPortSection Part;
    Part.Points={FVector::ZeroVector,FVector::RightVector,FVector::ForwardVector};
    Part.UVs={FVector2D(0.,0.),FVector2D(1.,0.),FVector2D(0.,1.)};
    Part.Indices={0,1,2};
    Part.BuildBasis();
    TestEqual(TEXT("One tangent per vertex"),Part.Tangents.Num(),3);
    if(Part.Tangents.Num()!=3)return false;
    TestTrue(TEXT("Winding is upward"),Part.Normals[0].Equals(FVector::UpVector));
    TestTrue(TEXT("UV axis follows the source"),Part.Tangents[0].TangentX.Equals(FVector::RightVector));
    TestTrue(TEXT("Mirrored UV island"),Part.Tangents[0].bFlipTangentY);
    Part.UVs.Init(FVector2D::ZeroVector,3);
    Part.BuildBasis();
    TestFalse(TEXT("Degenerate UVs have finite tangents"),Part.Tangents[0].TangentX.ContainsNaN());
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPortVehicleTest,"Breakline.Rendering.Fleet",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FPortVehicleTest::RunTest(const FString& Parameters)
{
    FString Text;
    TSharedPtr<FJsonObject> Baked;
    if(!FFileHelper::LoadFileToString(Text,*(FPaths::ProjectContentDir()/TEXT("City/PortSol.json")))||
       !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text),Baked)||!Baked.IsValid()){
        AddError(TEXT("Could not read the baked vehicle manifest"));
        return false;
    }
    const auto& Fleet=Baked->GetArrayField(TEXT("fleet"));
    TestEqual(TEXT("Complete fleet"),Fleet.Num(),13);
    TSet<FString> Keys;
    for(const auto& Value:Baked->GetArrayField(TEXT("meshKeys")))Keys.Add(Value->AsString());
    FPortDamage Damage;
    Damage.Front=1.;
    for(int32 I=0;I<Fleet.Num();I++){
        const auto& Spec=Fleet[I]->AsArray();
        if(Spec.Num()<9){
            AddError(FString::Printf(TEXT("Missing dimensions or durability for vehicle %d"),I));
            return false;
        }
        TestEqual(TEXT("Riders belong only on motorcycles"),FPortVehicle::IsBike(Spec),I==7||I==8||I==11||I==12);
        const FString Detail=I==3?FString(TEXT("vector")):FString::Printf(TEXT("motor%d"),I);
        const FString Distant=FString::Printf(TEXT("v%d"),I);
        TestTrue(TEXT("Close vehicle finish and wear"),Keys.Contains(Detail)&&FPortVehicle::IsMesh(Detail));
        TestTrue(TEXT("Distant vehicle finish and wear"),Keys.Contains(Distant)&&FPortVehicle::IsMesh(Distant));
        const FVector Size=FPortVehicle::SizeCM(Spec);
        TestTrue(TEXT("Sized in centimetres, facing +X"),Size.GetMin()>50.&&Size.X>Size.Y);
        FVector Bent;
        FColor Wear;
        Damage.Deform(FVector(.5*Size.X,0.,.4*Size.Z),Size,Bent,Wear);
        TestTrue(TEXT("Front panel dents and changes colour"),Bent.X<.5*Size.X&&Wear.R<255);
    }
    TestFalse(TEXT("Rider is not bodywork"),FPortVehicle::IsMesh(TEXT("rider")));
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPortDamageTest,"Breakline.Rendering.PanelDamage",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FPortDamageTest::RunTest(const FString& Parameters)
{
    const FVector Size(440.,190.,145.);
    const FVector Panels[]={FVector(220.,0.,59.),FVector(-220.,0.,59.),
                            FVector(0.,-95.,59.),FVector(0.,95.,59.)};
    TSet<uint32> Seen;
    FJsonObject Snapshot;
    Snapshot.SetNumberField(TEXT("down"),0);
    for(int32 Hit=0;Hit<4;Hit++){
        TArray<TSharedPtr<FJsonValue>> Levels;
        for(int32 I=0;I<4;I++)Levels.Add(MakeShared<FJsonValueNumber>(Hit==I?100.:0.));
        Snapshot.SetArrayField(TEXT("dmg"),Levels);
        const FPortDamage State=FPortDamage::Read(Snapshot);
        TestTrue(TEXT("Unique update stamp per panel"),State.Stamp&&!Seen.Contains(State.Stamp));
        Seen.Add(State.Stamp);
        for(int32 I=0;I<4;I++){
            FVector NewPos;
            FColor Tint;
            State.Deform(Panels[I],Size,NewPos,Tint);
            if(I==Hit){
                TestTrue(TEXT("Panel bends inward"),NewPos.SizeSquared2D()<Panels[I].SizeSquared2D());
                TestTrue(TEXT("Paint shows wear"),Tint.R<255);
            }else{
                TestTrue(TEXT("Other panels retain shape"),NewPos.Equals(Panels[I]));
                TestTrue(TEXT("Other panels retain paint"),Tint.R==255);
            }
        }
    }
    Snapshot.SetNumberField(TEXT("down"),720);
    const FPortDamage Wreck=FPortDamage::Read(Snapshot);
    FVector Roof;
    FColor Burn;
    Wreck.Deform(FVector(0.,0.,145.),Size,Roof,Burn);
    TestTrue(TEXT("Wreck suppresses lights and crushes roof"),Burn.G==0&&Roof.Z<145.);
    Snapshot.SetNumberField(TEXT("down"),0);
    Snapshot.RemoveField(TEXT("dmg"));
    const FPortDamage Reset=FPortDamage::Read(Snapshot);
    Reset.Deform(Panels[0],Size,Roof,Burn);
    TestTrue(TEXT("Intact reuse resets geometry and finish"),!Reset.Stamp&&Roof.Equals(Panels[0])&&Burn==FColor::White);
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPortSpringStatusTest,"Breakline.Abilities.SpringboardStatus",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FPortSpringStatusTest::RunTest(const FString& Parameters)
{
    FJsonObject State;
    State.SetNumberField(TEXT("cool"),420);
    TestEqual(TEXT("Empty while recharging"),FPortSpringboard::Read(State).Launches(),0);
    State.SetNumberField(TEXT("cool"),0);
    State.SetNumberField(TEXT("springBank"),0);
    TestEqual(TEXT("Normal KO restores primary"),FPortSpringboard::Read(State).Launches(),1);
    FJsonObject Cue;
    Cue.SetBoolField(TEXT("airborne"),false);
    Cue.SetBoolField(TEXT("banked"),false);
    Cue.SetNumberField(TEXT("bank"),0);
    TestTrue(TEXT("Normal KO cue"),FPortSpringboard::RefreshLabel(Cue).Contains(TEXT("CLEARED")));
    State.SetNumberField(TEXT("springBank"),1);
    Cue.SetBoolField(TEXT("airborne"),true);
    Cue.SetBoolField(TEXT("banked"),true);
    Cue.SetNumberField(TEXT("bank"),1);
    TestEqual(TEXT("Aerial KO restores primary plus reserve"),FPortSpringboard::Read(State).Launches(),2);
    TestTrue(TEXT("New reserve cue"),FPortSpringboard::RefreshLabel(Cue).Contains(TEXT("+1")));
    Cue.SetBoolField(TEXT("banked"),false);
    TestTrue(TEXT("Further aerial KO shows reserve full"),FPortSpringboard::RefreshLabel(Cue).Contains(TEXT("FULL")));
    State.SetNumberField(TEXT("springBank"),0);
    const FPortSpringboard Spent=FPortSpringboard::Read(State);
    TestTrue(TEXT("Reserve launch preserves the primary"),Spent.Launches()==1&&Spent.ReadyFraction()==1.f);
    State.SetNumberField(TEXT("cool"),420);
    const FPortSpringboard Empty=FPortSpringboard::Read(State);
    TestTrue(TEXT("Last launch starts cooldown"),Empty.Launches()==0&&Empty.ReadyFraction()==0.f);
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPortChargeTest,"Breakline.Abilities.TerslaStatus",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FPortChargeTest::RunTest(const FString& Parameters)
{
    FJsonObject State;
    const FPortTersla Ready=FPortTersla::Read(State);
    TestTrue(TEXT("Absent status stays ready"),Ready.ReadyFraction()==1.f&&Ready.ChargeFraction()==0.f);
    State.SetNumberField(TEXT("tersla"),300);
    State.SetNumberField(TEXT("cool"),900);
    const FPortTersla Fired=FPortTersla::Read(State);
    TestTrue(TEXT("Both timers start at activation"),Fired.ChargeFraction()==1.f&&Fired.ReadyFraction()==0.f);
    State.SetNumberField(TEXT("tersla"),120);
    State.SetNumberField(TEXT("cool"),720);
    State.SetNumberField(TEXT("terslaKills"),1);
    State.SetBoolField(TEXT("terslaRefreshed"),false);
    const FPortTersla FirstKO=FPortTersla::Read(State);
    TestTrue(TEXT("One KO displays partial progress"),FirstKO.Kills==1&&!FirstKO.Refreshed&&FirstKO.Active==120);
    State.SetNumberField(TEXT("tersla"),300);
    State.SetNumberField(TEXT("terslaKills"),2);
    State.SetBoolField(TEXT("terslaRefreshed"),true);
    const FPortTersla Reset=FPortTersla::Read(State);
    TestTrue(TEXT("Refresh restores charge only"),Reset.Kills==2&&Reset.Refreshed&&Reset.Active==300&&Reset.Recharge==720);
    State.SetNumberField(TEXT("down"),183);
    TestTrue(TEXT("Knockout immediately removes the charged skin"),FPortTersla::Read(State).Active==0);
    State.SetNumberField(TEXT("down"),0);
    State.SetNumberField(TEXT("tersla"),0);
    State.SetNumberField(TEXT("cool"),600);
    const FPortTersla Expired=FPortTersla::Read(State);
    TestTrue(TEXT("Expired charge hides progress"),!Expired.Refreshed&&!Expired.Kills);
    TestTrue(TEXT("Five seconds into recharge"),Expired.Active==0&&FMath::IsNearlyEqual(Expired.ReadyFraction(),1.f/3.f,1.e-5f));
    State.SetNumberField(TEXT("slow"),180);
    State.SetNumberField(TEXT("slowPct"),35);
    const FPortTersla Ground=FPortTersla::Read(State);
    TestTrue(TEXT("Standard charge"),Ground.Slow==180&&Ground.SlowPercent==35);
    State.SetNumberField(TEXT("slow"),300);
    State.SetNumberField(TEXT("slowPct"),50);
    const FPortTersla Flight=FPortTersla::Read(State);
    TestTrue(TEXT("Springboard flight"),Flight.Slow==300&&Flight.SlowPercent==50);
    State.SetNumberField(TEXT("slow"),0);
    TestTrue(TEXT("Expiry clears the debuff badge"),FPortTersla::Read(State).SlowPercent==0);
    return true;
}
#endif
