#include "PortPawn.h"
#include "PortStatus.h"
#include "Camera/CameraTypes.h"
#include "Components/SceneComponent.h"
#include "Engine/World.h"
#include "Engine/GameViewportClient.h"
#include "UnrealClient.h"
#include "Misc/CoreDelegates.h"
#include "GameFramework/PlayerController.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "UObject/ConstructorHelpers.h"
#include "InputCoreTypes.h"
#include "WebSocketsModule.h"
#include "IWebSocket.h"
#include "Serialization/JsonSerializer.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Components/PointLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Components/AudioComponent.h"
#include "Sound/SoundWaveProcedural.h"
#include "Kismet/GameplayStatics.h"
#include "TimerManager.h"

IMPLEMENT_PRIMARY_GAME_MODULE(FDefaultGameModuleImpl, Breakline, "Breakline");

namespace
{
    using FObj = TSharedPtr<FJsonObject>;
    using FNetRow = TArray<TSharedPtr<FJsonValue>>;
    FVector FromRow(const FNetRow& R)
    {
        return FVector(-R[2]->AsNumber(),R[0]->AsNumber(),R[1]->AsNumber())*100.;
    }
}
APortGameMode::APortGameMode()
{
    DefaultPawnClass=APortPawn::StaticClass();
    HUDClass=APortHUD::StaticClass();
}
AActor* APortGameMode::ChoosePlayerStart_Implementation(AController* Player)
{
    return this;
}

APortPawn::APortPawn()
{
    PrimaryActorTick.bCanEverTick=true;
    SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("WorldOrigin")));
    AutoPossessPlayer=EAutoReceiveInput::Disabled;
    static ConstructorHelpers::FObjectFinder<UStaticMesh> Mesh(TEXT("/Engine/BasicShapes/Cube.Cube"));
    static ConstructorHelpers::FObjectFinder<UStaticMesh> Ball(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    static ConstructorHelpers::FObjectFinder<UMaterialInterface> Mat(TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
    Cube=Mesh.Object;
    Sphere=Ball.Object;
    Paint=Mat.Object;
}

void APortPawn::BeginPlay()
{
    Super::BeginPlay();
    FCoreDelegates::ApplicationWillDeactivateDelegate.AddUObject(this,&APortPawn::CancelPendingThrow);
    FString File;
    if(!FFileHelper::LoadFileToString(File,*(FPaths::ProjectContentDir()/TEXT("City/PortSol.json"))) ||
       !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(File),Data) || !Data.IsValid())
    {
        Status=TEXT("PortSol.json missing or corrupt. Check Content/City."); return;
    }
    File.Empty();
    if(BuildCity())Connect();
    else UE_LOG(LogTemp,Error,TEXT("Port Sol load failed: %s"),*Status);
}

void APortPawn::Connect()
{
    FString Host=TEXT("127.0.0.1:7777"), Room, Name=TEXT("Runner");
    FParse::Value(FCommandLine::Get(),TEXT("MatchHost="),Host);
    FParse::Value(FCommandLine::Get(),TEXT("Room="),Room);
    FParse::Value(FCommandLine::Get(),TEXT("Runner="),Name);
    bThird=FParse::Param(FCommandLine::Get(),TEXT("ThirdPerson"));
    UE_LOG(LogTemp,Display,TEXT("Port Sol loaded. Starting match connection."));
    if(Host.StartsWith(TEXT("127.0.0.1:")))BeginReview();
    if(Room.IsEmpty()){Status=TEXT("Launch with Join.cmd and the host's invitation.");return;}
    Status=TEXT("Connecting to ")+Host;
    FModuleManager::LoadModuleChecked<FWebSocketsModule>(TEXT("WebSockets"));
    // libwebsockets omits the port in Origin even for non-default ports.
    TMap<FString,FString> Headers;
    Headers.Add(TEXT("X-Port-Sol-Client"),TEXT("Unreal5"));
    Socket=FWebSocketsModule::Get().CreateWebSocket(TEXT("ws://")+Host+TEXT("/play"),FString(),Headers);
    Socket->OnConnected().AddWeakLambda(this,[this,Room,Name](){
        UE_LOG(LogTemp,Display,TEXT("Port Sol connected."));
        FObj Join=MakeShared<FJsonObject>();
        Join->SetStringField(TEXT("type"),TEXT("join"));
        Join->SetNumberField(TEXT("flow"),1);
        Join->SetStringField(TEXT("room"),Room);
        Join->SetNumberField(TEXT("version"),1);
        int32 Special=0;
        FParse::Value(FCommandLine::Get(),TEXT("Special="),Special);
        Join->SetNumberField(TEXT("tool"),FMath::Clamp(Special,0,FPortTersla::Tool));
        int32 LookId=-1;
        if(FParse::Value(FCommandLine::Get(),TEXT("LookId="),LookId)&&LookId>=0&&LookId<6)
            Join->SetNumberField(TEXT("lookId"),LookId);
        Join->SetStringField(TEXT("name"),Name);
        FString Wire;
        FJsonSerializer::Serialize(Join.ToSharedRef(),TJsonWriterFactory<>::Create(&Wire));
        Socket->Send(Wire);
    });
    Socket->OnMessage().AddUObject(this,&APortPawn::Receive);
    Socket->OnConnectionError().AddWeakLambda(this,[this](const FString& Error){
        UE_LOG(LogTemp,Warning,TEXT("Match connection failed: %s"),*Error);
#if WITH_EDITOR
        if(ReviewViews.IsValid())FPlatformMisc::RequestExit(false);
#endif
        Status=TEXT("Connection failed. Check the host and relaunch. ")+Error;
        Me.Reset();
    });
    Socket->OnClosed().AddWeakLambda(this,[this](int32 Code,const FString& Reason,bool){
        UE_LOG(LogTemp,Display,TEXT("Match closed (%d) %s"),Code,*Reason);
#if WITH_EDITOR
        if(ReviewViews.IsValid())FPlatformMisc::RequestExit(false);
#endif
        Status=FString::Printf(TEXT("Disconnected (%d) %s. Relaunch to rejoin."),Code,*Reason);
        Me.Reset();
    });
    Socket->Connect();
}

void APortPawn::EndPlay(const EEndPlayReason::Type Reason)
{
    FCoreDelegates::ApplicationWillDeactivateDelegate.RemoveAll(this);
    CancelPendingThrow();
    if(Socket.IsValid()){
        Socket->OnMessage().RemoveAll(this);
        Socket->OnClosed().RemoveAll(this);
        Socket->OnConnectionError().RemoveAll(this);
        Socket->OnConnected().RemoveAll(this);
        Socket->Close();
        Socket.Reset();
    }
    Super::EndPlay(Reason);
}

void APortPawn::Receive(const FString& Wire)
{
    FObj Packet;
    if(!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Wire),Packet)||!Packet.IsValid())return;
    if(Packet->GetStringField(TEXT("type"))==TEXT("hello")){Self=Packet->GetIntegerField(TEXT("id"));return;}
    if(Packet->GetStringField(TEXT("type"))!=TEXT("state"))return;
    Snapshot=Packet;
    const double Arrived=FPlatformTime::Seconds();
    // Interpolate one update behind the server on unoccupied traffic.
    // Never interpolate a wrap across the map, a wreck or a takeover.
    auto Remember=[this,Arrived](int32 Id,double X,double Z){
        const auto* Old=Cars.Find(Id);
        if(!Old)return;
        auto& S=TrafficSamples.FindOrAdd(Id);
        const double Remaining=FMath::Clamp(1.-20.*(Arrived-S.Began),0.,1.);
        const FVector Error=FVector(Z-(*Old)->GetNumberField(TEXT("z")),
            (*Old)->GetNumberField(TEXT("x"))-X,0.)*100.+S.Offset*Remaining;
        S.Offset=Error.SizeSquared()<400.*400.?Error:FVector::ZeroVector;
        S.Began=Arrived;
    };
    for(const auto& Item : Packet->GetArrayField(TEXT("cars"))){
        const auto& C=Item->AsObject();
        const int32 Id=C->GetIntegerField(TEXT("id"));
        if(C->GetNumberField(TEXT("auto"))>0&&!C->GetIntegerField(TEXT("driver"))&&!C->GetIntegerField(TEXT("down")))
            Remember(Id,C->GetNumberField(TEXT("x")),C->GetNumberField(TEXT("z")));
        else TrafficSamples.Remove(Id);
        Cars.Add(Id,C);
    }
    const TArray<TSharedPtr<FJsonValue>>* Stream=nullptr;
    if(Packet->TryGetArrayField(TEXT("flow"),Stream)){
        const auto& Values=*Stream;
        for(int32 I=0;I+6<Values.Num();I+=7){
            const int32 Id=int32(Values[I]->AsNumber());
            auto* Existing=Cars.Find(Id);
            if(!Existing)continue;
            const double X=Values[I+1]->AsNumber()*.01,Z=Values[I+2]->AsNumber()*.01;
            Remember(Id,X,Z);
            const auto& C=*Existing;
            C->SetNumberField(TEXT("x"),X);
            C->SetNumberField(TEXT("z"),Z);
            C->SetNumberField(TEXT("a"),Values[I+3]->AsNumber()*.0001);
            C->SetNumberField(TEXT("s"),Values[I+4]->AsNumber()*.01);
            C->SetNumberField(TEXT("braking"),Values[I+5]->AsNumber()*.001);
            C->SetNumberField(TEXT("lean"),Values[I+6]->AsNumber()*.001);
        }
    }
    TSet<int32> PresentPlayers;
    ChargedPlayers.Reset();
    for(const auto& Item : Packet->GetArrayField(TEXT("people"))){
        const auto& P=Item->AsObject();
        const int32 Id=P->GetIntegerField(TEXT("id"));
        PresentPlayers.Add(Id);
        if(FPortTersla::Read(*P).Active>0)ChargedPlayers.Add(Id);
        if(Id!=Self)continue;
        const bool ResetView=bFirst || (Me.IsValid() && Me->GetIntegerField(TEXT("down"))>0 && P->GetIntegerField(TEXT("down"))==0);
        const int32 Car=P->GetIntegerField(TEXT("car"));
        if(ResetView){
            PointerAim.Reset();
            Yaw=P->GetNumberField(TEXT("a"));Pitch=ReviewViews.IsValid()?P->GetNumberField(TEXT("p")):0.;bFirst=false;
            Centre=FVector(-P->GetNumberField(TEXT("z")),P->GetNumberField(TEXT("x")),P->GetNumberField(TEXT("y")))*100.;
            FirstPersonEye=0.;
            LastShellTick=-1;
            Contact.Reset();Points=Kick=Confirm=Red=AimBlend=ReloadBlend=SwapTime=0;LastGun=-1;DirectTime=-10.;
        }
        if(Car>=0&&Cars.Contains(Car)&&(!Me.IsValid()||Me->GetIntegerField(TEXT("car"))!=Car))Yaw=Cars[Car]->GetNumberField(TEXT("a"));
        const int32 Gun=P->GetIntegerField(TEXT("gun"));
        const FNetRow* Handling=nullptr;
        const double AimTicks=Data->TryGetArrayField(TEXT("handling"),Handling)&&Handling->IsValidIndex(Gun)?
            (*Handling)[Gun]->AsArray()[0]->AsNumber():0.;
        AimInput.Rebase(Sequence,P->GetIntegerField(TEXT("seq")),Gun,AimTicks,P->GetNumberField(TEXT("ads")),
            ResetView||Car>=0||P->GetIntegerField(TEXT("down"))>0||P->HasTypedField<EJson::Object>(TEXT("tumble")));
        Me=P;
    }
    for(const auto& Item : Packet->GetArrayField(TEXT("events")))Event(Item->AsObject());
    // Player ids are monotonically increasing on an endless host. Retire
    // disconnected runners and their vertex buffers, preserving respawns.
    for(auto It=Motion.CreateIterator();It;++It){
        if(PresentPlayers.Contains(It.Key()))continue;
        for(const TCHAR* Prefix:{TEXT("player"),TEXT("equip")}){
            const FString Slot=FString::Printf(TEXT("%s%d"),Prefix,It.Key());
            if(auto* Ribbon=ChargeRibbons.Find(Slot)){
                if(Ribbon->Get())Ribbon->Get()->DestroyComponent();
                ChargeRibbons.Remove(Slot);
            }
            ChargedSlots.Remove(Slot);
            if(auto* Mesh=Actors.Find(Slot)){
                if(Mesh->Get())Mesh->Get()->DestroyComponent();
                Actors.Remove(Slot);ModelKeys.Remove(Slot);
            }
        }
        It.RemoveCurrent();
    }
}

void APortPawn::Sound(bool Boom,const FVector& Origin,int32 Kind,bool Impact)
{
    const float Volume=FMath::Clamp(1.f-float(FVector::Distance(Origin,CameraPos)/11000.),0.f,1.f);
    if(Volume<.02f)return;
    // Different transients, tails and pitch contours for each game profile.
    static constexpr float PitchHz[]={213,165,228,95,139,71,84,123,105,131,192};
    const float Hz=Impact?89.f:Boom?71.f:PitchHz[FMath::Clamp(Kind,0,10)];
    const int32 N=Boom?15435:FMath::RoundToInt(22050.f*(.10f+17.f/Hz));
    TArray<int16> Wave;
    Wave.SetNumUninitialized(N);
    float Filter=0;
    for(int32 I=0;I<N;I++){
        const float T=I/22050.f;
        Filter=FMath::Lerp(Filter,FMath::FRandRange(-1.f,1.f),Boom?.19f:Hz*.003f);
        const float Envelope=FMath::Exp(-T*(Boom?7.f:Hz*.17f));
        const float Pulse=FMath::Sin(T*Hz*2*PI/(1+6*T));
        const float Clang=Impact?.22f*FMath::Sin(T*2468.f)+.12f*FMath::Sin(T*3176.f):0.f;
        Wave[I]=int16((Filter*.7f+Pulse*.23f+Clang)*24000*Envelope);
    }
    PlayMono(Wave,Volume);
}

void APortPawn::PlayMono(const TArray<int16>& Wave,float Volume)
{
    const int32 N=Wave.Num();
    USoundWaveProcedural* Clip=NewObject<USoundWaveProcedural>(this);
    Clip->SetSampleRate(22050);
    Clip->NumChannels=1;
    Clip->Duration=N/22050.f;
    Clip->QueueAudio(reinterpret_cast<const uint8*>(Wave.GetData()),N*2);
    if(UAudioComponent* Audio=UGameplayStatics::SpawnSound2D(this,Clip,Volume*.54f)){
        FTimerHandle StopHandle;
        GetWorldTimerManager().SetTimer(StopHandle,Audio,&UAudioComponent::Stop,Clip->Duration+.02f,false);
    }
}

void APortPawn::FootSound(const FObj& ContactEvent)
{
    if(!Me.IsValid()||Me->GetIntegerField(TEXT("down"))||Me->GetIntegerField(TEXT("car"))>=0)return;
    const bool Land=ContactEvent->GetBoolField(TEXT("land")),Side=ContactEvent->GetBoolField(TEXT("side"));
    const FString Ground=ContactEvent->GetStringField(TEXT("ground"));
    const bool Road=Ground==TEXT("asphalt"),Room=Ground==TEXT("interior");
    const double Hz=(Road?112.:Room?161.:136.)*(Side?.96:1.04)*(Land?.79:1.);
    // Same local noise generator, contact envelope and sample rate as sole().
    uint32 Seed=uint32(ContactEvent->GetIntegerField(TEXT("tick")));
    double Low=0.,High=0.;
    TArray<int16> Wave;
    Wave.SetNumUninitialized(Land?6174:3969);
    for(int32 I=0;I<Wave.Num();++I){
        const double T=I/22050.,S=T-(Land?.046:.028);
        Seed=Seed*1664525u+1013904223u;
        const double Noise=Seed/2147483648.-1.;
        Low+=(Noise-Low)*.054;High+=(Noise-High)*(Road?.42:.67);
        const double Hit=FMath::Min(1.,T*680.)*FMath::Exp(-T*(Land?24.:37.));
        const double Toe=S>0.?FMath::Min(1.,S*410.)*FMath::Exp(-S*(Room?20.:31.)):0.;
        const double Body=FMath::Sin(2.*UE_DOUBLE_PI*Hz*T/(1.+4.*T));
        const double Sample=(Body*.28+Low*.9)*Hit+(High-Low)*((Road?.26:.14)*Hit+.23*Toe)+Low*.54*Toe;
        Wave[I]=int16(32767.*FMath::Clamp(Sample,-1.,1.));
    }
    PlayMono(Wave,.55f*FMath::Clamp(float(ContactEvent->GetNumberField(TEXT("strength"))),0.f,1.f));
}

UStaticMeshComponent* APortPawn::NewOrb()
{
    auto* Ball=NewObject<UStaticMeshComponent>(this);
    Ball->SetMobility(EComponentMobility::Movable);
    Ball->SetCanEverAffectNavigation(false);
    Ball->SetStaticMesh(Sphere);
    Ball->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Ball->SetGenerateOverlapEvents(false);
    Ball->SetCastShadow(false);
    Ball->SetVisibility(false);
    Ball->RegisterComponent();
    return Ball;
}

void APortPawn::SpawnEffect(const FVector& Origin,const FVector& Velocity,const FVector& Size,
    const FString& Color,double Life,double Gravity,bool bStretch,bool bBreakerSource)
{
    int32 Index=Effects.IndexOfByPredicate([](const FPortEffect& E){return E.TimeLeft<=0.;});
    if(Index==INDEX_NONE){
        if(Effects.Num()>=144)return;
        Index=Effects.AddDefaulted();
        EffectPool.Add(NewOrb());
    }
    FPortEffect& E=Effects[Index];
    E.Origin=Origin;
    E.Angle=Velocity.Rotation();
    // A stretched effect spans an instant, complete server-confirmed segment.
    E.Velocity=bStretch?FVector::ZeroVector:Velocity;
    E.Size=Size;
    E.Duration=E.TimeLeft=Life;
    E.Gravity=Gravity;
    E.bStretch=bStretch;
    E.bBreakerSource=bBreakerSource;
    E.bFirstDraw=bBreakerSource;
    if(bBreakerSource&&bStretch)E.TraceEnd=Origin+.5*Velocity;
    auto* Ball=EffectPool[Index].Get();
    const FString Surface=Color==TEXT("494545")?TEXT("Smoke"):Color==TEXT("3f454e")?TEXT("Paint"):TEXT("Glow");
    Ball->SetMaterial(0,Tint(Color,Surface));
    Ball->SetWorldTransform(FTransform(E.Angle,E.Origin,Size*.01));
    Ball->SetVisibility(true);
}

void APortPawn::Arc(const FVector& From,const FVector& To,double Width)
{
    const double Amplitude=FMath::Min(17.,FVector::Dist(From,To)*.14);
    FVector Start=From;
    for(int32 I=1;I<=5;I++){
        const FVector End=I==5?To:FMath::Lerp(From,To,I*.2)+FMath::VRand()*Amplitude;
        const FVector Segment=End-Start;
        SpawnEffect((Start+End)*.5,Segment,FVector(Segment.Size()+Width,Width,Width),
            I%2?TEXT("4ceeff"):TEXT("abafff"),.089,0,true);
        Start=End;
    }
}

void APortPawn::Flash(const FVector& Origin,bool Boom,bool Electric,bool bBreakerSource)
{
    const double Now=GetWorld()->GetTimeSeconds();
    int32 Index=LightExpiry.IndexOfByPredicate([Now](double End){return End<=Now;});
    if(Index==INDEX_NONE&&Flashes.Num()<6){
        auto* Component=NewObject<UPointLightComponent>(this);
        Component->SetCastShadows(false);
        Component->SetVisibility(false);
        Component->RegisterComponent();
        Index=Flashes.Add(Component);
        LightExpiry.Add(0.);
    }
    if(Index==INDEX_NONE){
        if(!Boom&&FVector::DistSquared(Origin,CameraPos)>FMath::Square(200.))return;
        Index=0;
        for(int32 I=1;I<Flashes.Num();I++)if(LightExpiry[I]<LightExpiry[Index])Index=I;
    }
    auto* Light=Flashes[Index].Get();
    if(bBreakerSource)BreakerLight=Index;
    else if(BreakerLight==Index)BreakerLight=INDEX_NONE;
    Light->SetWorldLocation(Origin);
    Light->SetLightColor(Electric?FLinearColor(.15f,.71f,1.f):FLinearColor(1,.36f,.085f));
    Light->SetIntensity(Boom?310000.f:bBreakerSource?2950.f:6300.f);
    Light->SetAttenuationRadius(Boom?1150.f:230.f);
    Light->SetVisibility(true);
    LightExpiry[Index]=Now+(Boom?.24:bBreakerSource?.047:.065);
}

void APortPawn::DrawEffects(float Dt)
{
    const double Now=GetWorld()->GetTimeSeconds();
    for(int32 I=0;I<Flashes.Num();I++)if(LightExpiry[I]<=Now)Flashes[I]->SetVisibility(false);
    if(BreakerLight!=INDEX_NONE){
        auto* Light=Flashes[BreakerLight].Get();
        const double Remaining=LightExpiry[BreakerLight]-Now;
        if(!bBreakerVisible||Remaining<=0.){
            Light->SetVisibility(false);
            BreakerLight=INDEX_NONE;
        }else{
            Light->SetWorldLocation(BreakerMuzzle+BreakerFacing.Vector()*5.);
            Light->SetIntensity(float(2950.*Remaining/.047));
        }
    }
    for(int32 I=0;I<Effects.Num();++I){
        auto& E=Effects[I];
        if(E.TimeLeft<=0.)continue;
        auto* Ball=EffectPool[I].Get();
        // Charge only time elapsed since the attached pulse first appeared.
        if(!E.bFirstDraw)E.TimeLeft-=Dt;
        E.bFirstDraw=false;
        if(E.bBreakerSource&&!bBreakerVisible)E.TimeLeft=0.;
        if(E.TimeLeft<=0.){Ball->SetVisibility(false);continue;}
        // A network event can arrive before this frame's hands are posed.
        // Resolve its near end here. Hits stay at the authoritative points.
        if(E.bBreakerSource&&bBreakerVisible){
            if(E.bStretch){
                const FVector Path=E.TraceEnd-BreakerMuzzle;
                E.Origin=BreakerMuzzle+.5*Path;
                E.Angle=Path.Rotation();
                E.Size.X=Path.Size();
            }else{
                E.Origin=BreakerMuzzle+BreakerFacing.Vector()*(.5*E.Size.X*FMath::Sqrt(E.TimeLeft/E.Duration));
                E.Angle=BreakerFacing;
            }
        }
        E.Velocity.Z-=E.Gravity*Dt;
        E.Origin+=E.Velocity*Dt;
        const double Factor=FMath::Sqrt(E.TimeLeft/E.Duration);
        FVector Scale=E.Size*(.01*Factor);
        if(E.bStretch)Scale.X=E.Size.X*.01;
        Ball->SetWorldTransform(FTransform(E.Angle,E.Origin,Scale));
    }
    int32 UsedBalls=0;
    for(const auto& Value:Snapshot->GetArrayField(TEXT("shots"))){
        const auto& Shot=Value->AsObject();
        const FVector Pos=FromRow(Shot->GetArrayField(TEXT("o")));
        if(FVector::DistSquared(Pos,CameraPos)>FMath::Square(19000.))continue;
        const bool Lobbed=Shot->GetIntegerField(TEXT("gun"))==FPortGuide::Comet;
        const bool Electric=Shot->HasField(TEXT("electric"))&&Shot->GetBoolField(TEXT("electric"));
        const FVector Axis=FromRow(Shot->GetArrayField(TEXT("v"))).GetSafeNormal();
        // Limit the apparent size of the shooter's glow. The normal
        // 122 cm tail can otherwise project behind the camera at launch.
        const bool NearView=Lobbed&&!bThird&&Shot->GetIntegerField(TEXT("owner"))==Self;
        const double GlowSize=NearView?FMath::Min(1.,FVector::Distance(Pos,CameraPos)/640.):1.;
        for(int32 I=0;I<2;I++){
            if(UsedBalls==Orbs.Num())Orbs.Add(NewOrb());
            auto* Ball=Orbs[UsedBalls++].Get();
            const FString Color=Electric?(I?TEXT("50aaff"):TEXT("92ffff")):
                I?(Lobbed?TEXT("ffad48"):TEXT("ff7324")):TEXT("fff8d2");
            Ball->SetMaterial(0,Tint(Color,TEXT("Glow")));
            const FVector Scale=I?FVector(Lobbed?1.22:.74,.053,.053):FVector(.22,.16,.16);
            Ball->SetWorldTransform(FTransform(Axis.Rotation(),Pos-Axis*(I?(Lobbed?61.:38.):0.)*GlowSize,Scale*GlowSize));
            Ball->SetVisibility(true);
        }
    }
    for(int32 I=UsedBalls;I<Orbs.Num();++I)Orbs[I]->SetVisibility(false);
    int32 UsedPulses=0;
    auto Pulse=[&](const FVector& Pos,bool HeldOrb,int32 Ticks){
        if(FVector::DistSquared(Pos,CameraPos)>FMath::Square(9600.))return;
        const double Beat=.5+.5*FMath::Sin(Now*(HeldOrb?7.:Ticks<45?31.:13.));
        const FString Hue=HeldOrb?TEXT("ffe786"):Ticks<45?TEXT("ff473d"):TEXT("ffc065");
        const double Diameter=HeldOrb?14.:19.;
        for(int32 I=0;I<3;I++){
            if(UsedPulses==PulseOrbs.Num())PulseOrbs.Add(NewOrb());
            auto* Part=PulseOrbs[UsedPulses++].Get();
            const double Rim=1.04+.09*Beat;
            const FVector Scale=I?FVector(Rim,Rim,.18)*Diameter:FVector(Diameter);
            const FRotator Turn(I==2?64.:19.,Now*117.,I==2?41.:-12.);
            Part->SetMaterial(0,I?Tint(Hue,TEXT("Glow")):Tint(TEXT("27324a"),TEXT("Paint"),24,53));
            Part->SetWorldTransform(FTransform(Turn,Pos,Scale*.01));
            Part->SetVisibility(true);
        }
    };
    if(Snapshot->HasField(TEXT("frags"))){
        for(const auto& Val:Snapshot->GetArrayField(TEXT("frags"))){
            const auto& F=Val->AsObject();
            Pulse(FromRow(F->GetArrayField(TEXT("o"))),false,F->GetIntegerField(TEXT("life")));
        }
    }
    for(const auto& Val:Snapshot->GetArrayField(TEXT("people"))){
        const auto& Person=Val->AsObject();
        if(!Person->HasField(TEXT("preparing"))||!Person->GetBoolField(TEXT("preparing"))||
           Person->GetIntegerField(TEXT("down"))||Person->GetIntegerField(TEXT("car"))>=0)continue;
        const bool Own=Person->GetIntegerField(TEXT("id"))==Self;
        if(Own&&!bThird){
            Pulse(CameraPos+View.RotateVector(FVector(46.,19.,-14.)),true,0);
        }else{
            const FVector Feet=Own?Centre:FVector(-Person->GetNumberField(TEXT("z")),
                Person->GetNumberField(TEXT("x")),Person->GetNumberField(TEXT("y")))*100.;
            const FRotator Turn(0.,FMath::RadiansToDegrees(Own?Yaw:Person->GetNumberField(TEXT("a"))),0.);
            const double Z=Person->GetBoolField(TEXT("duck"))?71.:127.;
            Pulse(Feet+Turn.RotateVector(FVector(29.,15.,Z)),true,0);
        }
    }
    for(int32 I=UsedPulses;I<PulseOrbs.Num();I++)PulseOrbs[I]->SetVisibility(false);
}

void APortPawn::Event(const FObj& Msg)
{
    const FString Type=Msg->GetStringField(TEXT("type"));
    if(Type==TEXT("shell")){
        if(Msg->GetIntegerField(TEXT("id"))!=Self||!Me.IsValid()||
            Me->GetIntegerField(TEXT("gun"))!=FPortGuide::Comet||
            Me->GetIntegerField(TEXT("down"))||Me->GetIntegerField(TEXT("car"))>=0)return;
        const int32 Ammo=Msg->GetIntegerField(TEXT("ammo")),TickId=Msg->GetIntegerField(TEXT("tick"));
        if(Ammo>=1&&Ammo<=5&&TickId>LastShellTick){
            LastShellTick=TickId;
            ShellSound(Ammo);
        }
        return;
    }
    if(Type==TEXT("foot")){
        if(Msg->GetIntegerField(TEXT("id"))==Self)FootSound(Msg);
        return;
    }
    const double Now=GetWorld()->GetTimeSeconds();
    if(Type==TEXT("spawn")){
        const int32 Id=Msg->GetIntegerField(TEXT("id"));
        Motion.FindOrAdd(Id)=FPortAnimation{};
        if(Id==Self){SpringRefresh=TerslaRefresh=SlowConfirmed=-10.;SpringCue.Reset();}
        return;
    }
    if(Type==TEXT("tersla")){
        const bool OwnCharge=Msg->GetIntegerField(TEXT("id"))==Self;
        if(OwnCharge)TerslaRefresh=-10.;
        const bool FirstPerson=OwnCharge&&!bThird;
        const FVector O=FirstPerson?CameraPos+View.RotateVector(FVector(62,19,-21)):
            FromRow(Msg->GetArrayField(TEXT("o")))+FVector(0,0,106);
        if(FVector::DistSquared(O,CameraPos)>FMath::Square(7000.))return;
        Flash(O,false,true);
        const double Size=FirstPerson?15.:53.;
        for(int32 I=0;I<3;I++)Arc(O,O+FMath::VRand()*Size,FirstPerson?.66:1.95);
        return;
    }
    if(Type==TEXT("refresh")){
        if(Msg->GetIntegerField(TEXT("id"))!=Self)return;
        const int32 Tool=Msg->GetIntegerField(TEXT("tool"));
        if(Tool==FPortTersla::Tool)TerslaRefresh=Now;
        else if(Tool==FPortSpringboard::Tool){
            SpringCue=FPortSpringboard::RefreshLabel(*Msg);
            SpringRefresh=Now;
        }
        return;
    }
    if(Type==TEXT("spring")){
        const FVector Origin=FromRow(Msg->GetArrayField(TEXT("o")));
        if(FVector::DistSquared(Origin,CameraPos)>FMath::Square(8000.))return;
        const FVector Kickback=-FromRow(Msg->GetArrayField(TEXT("velocity"))).GetSafeNormal()*75.;
        for(int32 I=0;I<12;I++){
            const double Angle=I*PI/6.;
            const FVector Radial(FMath::Cos(Angle),FMath::Sin(Angle),0.);
            SpawnEffect(Origin+Radial*25.+FVector(0,0,9.),Radial*295.+FVector(0,0,98.)+Kickback,
                FVector(33,3,4),I%2?TEXT("72fff3"):TEXT("bdfff3"),.30,154.);
        }
        return;
    }
    if(Type==TEXT("throw")){
        const FVector O=FromRow(Msg->GetArrayField(TEXT("o")));
        const FVector Travel=FromRow(Msg->GetArrayField(TEXT("v"))).GetSafeNormal();
        if(FVector::DistSquared(O,CameraPos)<FMath::Square(4800.)){
            for(int32 I=0;I<4;I++)SpawnEffect(O+Travel*42.,Travel*285.+FMath::VRand()*79.,
                FVector(8,1.4,1.4),TEXT("ffce75"),.13,158.);
        }
        return;
    }
    if(Type==TEXT("impact")&&Msg->HasField(TEXT("o"))){
        const FVector Origin=FromRow(Msg->GetArrayField(TEXT("o")));
        if(FVector::DistSquared(Origin,CameraPos)>FMath::Square(9500.))return;
        const double Strength=FMath::Clamp(Msg->GetNumberField(TEXT("speed"))/28.,.2,1.);
        if(Me.IsValid()&&Me->GetIntegerField(TEXT("car"))==Msg->GetIntegerField(TEXT("id")))CrashKick=Strength;
        const int32 Other=Msg->GetIntegerField(TEXT("other"));
        if(Other<0||Other>Msg->GetIntegerField(TEXT("id")))Sound(false,Origin,0,true);
        for(int32 I=0;I<4+int32(Strength*9.);I++){
            FVector V=FMath::VRand()*(Strength*680.);
            V.Z=FMath::Abs(V.Z)*.65+40.;
            const bool Debris=I%3==0;
            SpawnEffect(Origin,V,Debris?FVector(12,7,5):FVector(16,2,2),
                Debris?TEXT("3f454e"):TEXT("ffc554"),Debris?.56:.22,980.);
        }
        return;
    }
    if(Type==TEXT("hit")||Type==TEXT("armor")||Type==TEXT("blocked")){
        const int32 Target=Msg->GetIntegerField(TEXT("id"));
        const bool Body=Type==TEXT("hit"),Blocked=Type==TEXT("blocked");
        if(Body)Motion.FindOrAdd(Target).Hit=Now;
        if(Body&&Target==Self){Red=.36;return;}
        if(Msg->GetIntegerField(TEXT("owner"))!=Self)return;
        const bool Direct=Body&&Msg->HasField(TEXT("direct"))&&Msg->GetBoolField(TEXT("direct"));
        const bool Splash=Body&&Msg->HasField(TEXT("splash"))&&Msg->GetBoolField(TEXT("splash"));
        // A single burst can produce several body and vehicle events. Keep
        // the direct contact legible when processing the other nearby hits.
        if(Direct)DirectTime=Now;
        else if((Splash||Type==TEXT("armor"))&&Now-DirectTime<.11)return;
        if(Body&&Msg->HasField(TEXT("electric"))&&Msg->GetBoolField(TEXT("electric"))){
            const FPortTersla Applied=FPortTersla::Read(*Msg);
            if(Applied.Slow>0){
                SlowConfirmed=Now;AppliedSlow=Applied.SlowPercent;AppliedTicks=Applied.Slow;
            }
        }
        // Vehicle ids may overlap player ids. Never add their damage together.
        const int32 TargetKey=Body?Target:-Target-1;
        if(LastTarget!=TargetKey||Now-ContactTime>.55||Blocked)Points=0;
        LastTarget=TargetKey;
        ContactTime=Now;
        Confirm=.16;
        if(Blocked){
            Contact=TEXT("SHIELD");
            ContactColor=FLinearColor(.23f,.85f,1);
        }else{
            if(Direct||Splash)Points=0;
            Points+=Msg->GetNumberField(TEXT("n"));
            const bool Critical=Body&&Msg->GetBoolField(TEXT("crit"));
            Contact=FString::Printf(TEXT("%d %s"),int32(FMath::RoundToInt(Points)),
                Direct?TEXT("DIRECT"):Splash?TEXT("SPLASH"):Body?(Critical?TEXT("CRIT"):TEXT("")):TEXT("VEHICLE"));
            ContactColor=Direct?FLinearColor(1,.41f,.09f):Critical?FLinearColor(1,.27f,.09f):Body?FLinearColor(1,.81f,.32f):FLinearColor(.52f,.82f,1);
        }
        return;
    }
    if(Type==TEXT("ko")){
        Feed.Insert(Msg->GetStringField(TEXT("killer"))+TEXT("   >   ")+Msg->GetStringField(TEXT("victim")),0);
        if(Feed.Num()>4)Feed.Pop();
        LastFeed=Now;
        if(Msg->GetIntegerField(TEXT("owner"))==Self&&Msg->GetIntegerField(TEXT("id"))!=Self){
            const bool SameHit=LastTarget==Msg->GetIntegerField(TEXT("id"))&&Now-ContactTime<.1;
            const bool DirectKO=SameHit&&Contact.EndsWith(TEXT("DIRECT"));
            const bool SplashKO=SameHit&&Contact.EndsWith(TEXT("SPLASH"));
            Contact=DirectKO?TEXT("DIRECT KO"):SplashKO?TEXT("SPLASH KO"):TEXT("KO");
            ContactColor=FLinearColor(.2f,1,.72f);ContactTime=Now;Points=0;SlowConfirmed=-10.;
        }
        return;
    }
    const bool Boom=Type==TEXT("boom");
    if(!Boom&&Type!=TEXT("fire"))return;
    if(!Boom)Motion.FindOrAdd(Msg->GetIntegerField(TEXT("id"))).Shot=Now;
    const int32 Kind=Msg->HasField(TEXT("gun"))?Msg->GetIntegerField(TEXT("gun")):0;
    FVector O=FromRow(Msg->GetArrayField(TEXT("o")));
    const bool LocalBreaker=!Boom&&Kind==3&&!bThird&&bBreakerVisible&&Msg->GetIntegerField(TEXT("id"))==Self;
    if(!Boom&&Msg->GetIntegerField(TEXT("id"))==Self){
        const FNetRow* Handling=nullptr;
        Data->TryGetArrayField(TEXT("handling"),Handling);
        const double Rise=Handling&&Handling->IsValidIndex(Kind)?(*Handling)[Kind]->AsArray()[1]->AsNumber():.012;
        RecoilScale=FMath::Clamp(.42+Rise*32.,.5,1.7)*(1.-.32*AimBlend);
        RecoilDuration=FMath::Clamp(.073+Rise*3.2,.08,.21);
        Kick=RecoilDuration;
        if(!bThird)O=CameraPos+View.RotateVector(FVector(84.,14.*(1.-AimBlend),-14.+4.*AimBlend));
    }
    if(FVector::DistSquared(O,CameraPos)>FMath::Square(11500.))return;
    const bool Electric=Msg->HasField(TEXT("electric"))&&Msg->GetBoolField(TEXT("electric"));
    Sound(Boom,O,Kind);
    if(LocalBreaker)O=BreakerMuzzle;
    if(Boom||FVector::DistSquared(O,CameraPos)<FMath::Square(3000.))Flash(O,Boom,Electric,LocalBreaker);
    if(Boom){
        SpawnEffect(O,FVector(0,0,25),FVector(320),TEXT("fff1a0"),.17);
        for(int32 I=0;I<24;I++){
            FVector D=FMath::VRand();D.Z=FMath::Abs(D.Z);
            const bool Smoke=I<6,Flame=I<15;
            const FString Tone=Smoke?TEXT("494545"):Flame?TEXT("ff611c"):TEXT("ffe984");
            SpawnEffect(O+D*36.,D*(Smoke?235.:Flame?480.:1100.),Flame?FVector(Smoke?150:123):FVector(29,5,5),
                Tone,Smoke?1.05:Flame?.36:.52,Smoke?-60.:450.);
        }
        return;
    }
    if(LocalBreaker){
        SpawnEffect(O,FVector::ZeroVector,FVector(17,5.2,5.2),Electric?TEXT("8cfdff"):TEXT("ffce74"),.042,0.,false,true);
        SpawnEffect(O,FVector::ZeroVector,FVector(8.5,7.2,4.8),Electric?TEXT("96faff"):TEXT("ff9732"),.029,0.,false,true);
    }else SpawnEffect(O,FVector::ZeroVector,FVector(10),Electric?TEXT("8cfdff"):TEXT("ffdb91"),.063);
    if(Msg->HasField(TEXT("delivery"))&&Msg->GetStringField(TEXT("delivery"))==TEXT("PROJECTILE"))return;
    const auto& Ends=Msg->GetArrayField(TEXT("ends"));
    const FNetRow* Surfaces=nullptr;
    Msg->TryGetArrayField(TEXT("surfaces"),Surfaces);
    for(int32 I=0;I<Ends.Num();++I){
        const FVector B=FromRow(Ends[I]->AsArray()),Path=B-O;
        const double Width=Ends.Num()>1?.63:1.35;
        SpawnEffect((O+B)*.5,Path,FVector(Path.Size(),Width,Width),Electric?TEXT("60ddff"):TEXT("fff2b1"),.059,0,true,LocalBreaker);
        if(Electric&&I==0&&Path.SizeSquared()>100.)Arc(O,O+Path.GetClampedToMaxSize(255.),Width);
        if(!Surfaces||!Surfaces->IsValidIndex(I))continue;
        const FString Surface=(*Surfaces)[I]->AsString();
        if(Surface==TEXT("miss")||Surface==TEXT("player"))continue;
        const FString TintHex=Surface==TEXT("shield")?TEXT("64dbff"):Surface==TEXT("vehicle")?TEXT("ffc153"):TEXT("ede2cd");
        for(int32 J=0;J<(Ends.Num()>1?1:4);J++){
            SpawnEffect(B,FMath::VRand()*165.-Path.GetSafeNormal()*135.,FVector(7,2,2),TintHex,.16,475.);
        }
    }
}

void APortPawn::CancelPendingThrow()
{
    // Never interpret focus loss as a release. The server receives a cancel
    // even if the game stops ticking while the window is in the background.
    SuppressThrow=true;
    Held=PendingPresses=0;
    AimInput.Reset(Sequence);
    PointerAim.Reset();
    if(!Socket.IsValid()||!Socket->IsConnected()||!Snapshot.IsValid()||!Me.IsValid())return;
    Socket->Send(FString::Printf(TEXT("[%d,16384,%.6f,%.6f,%d]"),++Sequence,Yaw,Pitch,
        Snapshot->GetIntegerField(TEXT("tick"))));
    AimInput.Send(Sequence,16384,false,true);
}

void APortPawn::Tick(float Dt)
{
    Super::Tick(Dt);
    auto* PC=Cast<APlayerController>(GetController());
    if(!PC)return;
    if(PC->WasInputKeyJustPressed(EKeys::Escape)){
        CancelPendingThrow();
        PC->ConsoleCommand(TEXT("quit"));return;
    }
    if(!Me.IsValid()||!Snapshot.IsValid()||!Socket.IsValid()||!Socket->IsConnected())return;
    if(ReviewViews.IsValid()){CaptureReview(Dt);return;}
    const auto* Client=GetWorld()->GetGameViewport();
    if(Client&&Client->Viewport&&!Client->Viewport->HasFocus()){
        bCrouchToggle=false;
        if(!SuppressThrow||Held)CancelPendingThrow();
        return;
    }
    if(PC->WasInputKeyJustPressed(EKeys::V))bThird=!bThird;
    if(PC->WasInputKeyJustPressed(EKeys::L))SetLighting((LightingPreset+1)%3);
    bScores=PC->IsInputKeyDown(EKeys::Tab);
    Held=0;
    auto Bind=[&](FKey Key,int32 Mask){
        if(PC->IsInputKeyDown(Key))Held|=Mask;
        if(PC->WasInputKeyJustPressed(Key))PendingPresses|=Mask;
    };
    Bind(EKeys::W,1);Bind(EKeys::S,2);Bind(EKeys::A,4);Bind(EKeys::D,8);
    Bind(EKeys::LeftShift,16);Bind(EKeys::RightShift,16);
    Bind(EKeys::SpaceBar,32);Bind(EKeys::RightMouseButton,128);
    if(Me->GetIntegerField(TEXT("down"))||Me->GetIntegerField(TEXT("car"))>=0){
        bCrouchToggle=false;PendingPresses&=~64;
    }else{
        Bind(EKeys::LeftControl,64);Bind(EKeys::RightControl,64);
        const bool TapC=PC->WasInputKeyJustPressed(EKeys::C);
        if((Held|PendingPresses)&16){
            bCrouchToggle=false;
            if(TapC){
                const double Speed=FVector2D(Me->GetNumberField(TEXT("vx")),Me->GetNumberField(TEXT("vz"))).Size();
                if(Speed>5.5*(1.-Me->GetNumberField(TEXT("slowPct"))*.01))PendingPresses|=64;
            }
        }else if(TapC)bCrouchToggle=!bCrouchToggle;
        if(bCrouchToggle)Held|=64;
    }
    Bind(EKeys::LeftMouseButton,256);Bind(EKeys::E,512);Bind(EKeys::R,1024);Bind(EKeys::Q,2048);
    Bind(EKeys::F,4096);
    Bind(EKeys::G,8192);
    const bool Preparing=Me->HasField(TEXT("preparing"))&&Me->GetBoolField(TEXT("preparing"));
    const bool HasCharges=Me->HasField(TEXT("grenades"))&&Me->GetIntegerField(TEXT("grenades"))>0;
    const bool CanPrepare=HasCharges&&Me->GetIntegerField(TEXT("car"))<0&&!Me->GetIntegerField(TEXT("down"));
    const bool SelectingThrow=Preparing||(CanPrepare&&((Held|PendingPresses)&8192));
    if(!CanPrepare){Held&=~8192;PendingPresses&=~8192;}
    if(SelectingThrow&&((Held|PendingPresses)&(512|2048)))SuppressThrow=true;
    if(SuppressThrow){
        if(!SelectingThrow&&!((Held|PendingPresses)&(512|2048)))SuppressThrow=false;
        else{
            Held=(Held&~(512|2048|8192))|16384;
            PendingPresses=(PendingPresses&~(512|2048|8192))|16384;
        }
    }
    float DX,DY;
    PC->GetInputMouseDelta(DX,DY);
    // Keep the existing vehicle and third-person controls.
    const bool Driving=Me->GetIntegerField(TEXT("car"))>=0;
    const bool AimBlocked=SelectingThrow||Me->GetIntegerField(TEXT("load"))>0||Me->GetIntegerField(TEXT("ammo"))<=0;
    const bool AimDisabled=Driving||Me->GetIntegerField(TEXT("down"))>0||Me->HasTypedField<EJson::Object>(TEXT("tumble"));
    const double PointerBlend=PointerAim.Sample(FPlatformTime::Seconds(),AimInput.Weapon,AimInput.Ticks,
        (Held&128)!=0,AimBlocked,AimDisabled);
    const double Sens=(Driving||bThird)?((Held&128)&&!SelectingThrow?.00125:.00235):FPortAim::Scale(AimInput.Weapon,PointerBlend);
    Yaw+=DX*Sens;Pitch=FMath::Clamp(Pitch+DY*Sens,-1.46,1.46);
    int32 Car=Me->GetIntegerField(TEXT("car"));
    if(Car>=0&&Cars.Contains(Car)&&!(Held&128)){
        double A=Cars[Car]->GetNumberField(TEXT("a"));
        Yaw+=FMath::UnwindRadians(A-Yaw)*FMath::Min(1.,Dt*7.);
        Pitch=FMath::Lerp(Pitch,-.17,FMath::Min(1.,Dt*5.));
    }
    Debt=FMath::Min(.1,Debt+Dt);
    while(Debt>=1./60.){
        Debt-=1./60.;
        const int32 Buttons=Held|PendingPresses;
        ++Sequence;
        AimInput.Send(Sequence,Buttons,AimBlocked,AimDisabled);
        Socket->Send(FString::Printf(TEXT("[%d,%d,%.6f,%.6f,%d]"),Sequence,Buttons,
            Yaw,Pitch,Snapshot->GetIntegerField(TEXT("tick"))));
        PendingPresses=0;
    }
    Kick=FMath::Max(0.,Kick-Dt);Red=FMath::Max(0.,Red-Dt);Confirm=FMath::Max(0.,Confirm-Dt);
    Present(Dt);
}
void APortPawn::CalcCamera(float DeltaTime,FMinimalViewInfo& OutResult)
{
    OutResult.Location=CameraPos;OutResult.Rotation=View;OutResult.FOV=Lens;
    // PortScene calculates horizontal FOV at 16:9. Recover the intended
    // vertical angle on every display, including packaged gameplay.
    bool VerticalLens=bVerticalLens;
#if WITH_EDITOR
    VerticalLens|=ReviewIndex>=0;
#endif
    if(VerticalLens){
        OutResult.AspectRatio=float(FPortAim::Aspect);
        OutResult.AspectRatioAxisConstraint=AspectRatio_MaintainYFOV;
    }
    OutResult.PostProcessBlendWeight=1.f;
    auto& Settings=OutResult.PostProcessSettings;
    Settings.bOverride_BloomIntensity=true;
    Settings.BloomIntensity=LightingPreset==2?.69f:LightingPreset==1?.52f:.34f;
    Settings.bOverride_ScreenSpaceReflectionQuality=true;
    Settings.ScreenSpaceReflectionQuality=96.f;
    Settings.bOverride_ScreenSpaceReflectionIntensity=true;
    Settings.ScreenSpaceReflectionIntensity=98.f;
    Settings.bOverride_ScreenSpaceReflectionMaxRoughness=true;
    Settings.ScreenSpaceReflectionMaxRoughness=.64f;
}

