#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/HUD.h"
#include "Dom/JsonObject.h"
#include "ProceduralMeshComponent.h"
#include "PortEquipment.h"
#include "PortAim.h"
#include "PortPawn.generated.h"

class IWebSocket;
class UProceduralMeshComponent;
class UMaterialInstanceDynamic;
class UInstancedStaticMeshComponent;
class UStaticMesh;
class UStaticMeshComponent;
class UPointLightComponent;
class USpotLightComponent;
class USceneCaptureComponent2D;
class UTextureRenderTarget2D;
class UTexture2D;
class UDirectionalLightComponent;
class USkyLightComponent;
class UExponentialHeightFogComponent;
class UMaterialInterface;
class FCanvasTriangleItem;

UCLASS()
class BREAKLINE_API APortGameMode : public AGameModeBase
{
    GENERATED_BODY()
public:
    APortGameMode();
    virtual AActor* ChoosePlayerStart_Implementation(AController* Player) override;
};

UCLASS()
class BREAKLINE_API APortHUD : public AHUD
{
    GENERATED_BODY()
public:
    virtual void DrawHUD() override;
private:
    TSharedPtr<FCanvasTriangleItem> ScopeMask;
    FIntPoint ScopeSize=FIntPoint::ZeroValue;
};

struct FPortSection
{
    FString Color, Surface, Finish;
    TArray<FVector> Points, Normals;
    TArray<FVector2D> UVs;
    TArray<FProcMeshTangent> Tangents;
    TArray<int32> Indices;
    TArray<FColor> Pigment;
    TArray<TPair<int32,FQuat>> PanelRotations;
    void BuildBasis(TConstArrayView<FIntPoint> NormalPairs={});
};

struct FTrafficSample
{
    FVector Offset=FVector::ZeroVector;
    double Began=0.;
};

struct FPortAnimation
{
    double Gait=0.,Air=0.,Slide=0.,Crouch=0.,Stride=0.;
    double Hit=-10.,Shot=-10.,Landed=-10.,NextSample=0.,NextBolt=0.;
    bool WasAirborne=false;
    int32 HeldSlot=INDEX_NONE;
    FVector Socket=FVector::ZeroVector;
    FQuat Grip=FQuat::Identity;
};

struct FPortLookPoint
{
    FVector3f Point,Normal,Tangent;
    uint8 Bones[4]{};
    float Weights[4]{};
    uint8 Influences=0;
};

struct FPortSleevePoint
{
    FVector4 Bind;
    int32 Joints[4]{};
    float Weights[4]{};
};

struct FPortSleeve
{
    TArray<FPortSleevePoint> Vertices;
    TArray<FPortLookPoint> FullBody;
    TArray<FIntPoint> NormalPairs;
    TArray<FVector2D> WristUV,ClothUV;
};

struct FPortEffect
{
    FVector Origin,Velocity,Size;
    FVector TraceEnd=FVector::ZeroVector;
    FRotator Angle;
    double TimeLeft=0,Duration=0,Gravity=0;
    bool bStretch=false,bBreakerSource=false,bFirstDraw=false;
};

struct FPortProp
{
    FString Model,Slot;
    FVector Location;
    FRotator Rotation;
    double Scale=1.,CullSquared=0.;
};

struct FPortWalkCut
{
    FVector2D Centre,Normal;
    double NearShift,FarShift;
    double Distance,GroupSide=0.;
    bool bDivide,bDiverge,bBeside;
};

struct FPortWalkLoop
{
    TArray<FPortWalkCut> Cuts;
    bool bVertical=false,bPlaza=false;
    double Centre=0.,First=0.,Last=0.,Radius=0.,Margin=0.;
    FVector2D Spine(FVector2D Point) const
    {
        return bVertical?FVector2D(Centre,FMath::Clamp(Point.Y,First,Last)):
                         FVector2D(FMath::Clamp(Point.X,First,Last),Centre);
    }
    TArray<FVector4f> Samples;
    float Length=0, Speed=0;
};

struct FPortGuestMesh
{
    TArray<FVector2D> Addresses;
    TArray<int32> Indices;
    TArray<FVector2D> UV;
    TArray<FColor> Cloth;
    TArray<int16> Frames;
};

struct FPortGuest
{
    int32 Look=0, Route=-1, Color=0;
    float Scale=1, Phase=0, Period=0, X=0, Z=0, Heading=0, Offset=0;
    float Floor=.056f;
    TArray<int16> Practice;
    FString Slot;
    double NextPose=-1.;
    bool bOffscreenPose=false;
    FVector2D Shift=FVector2D::ZeroVector, PreviousFeet=FVector2D::ZeroVector;
    double LastStep=-1.,Turn=0.,StrideAdjust=0.,LastSample=-1.;
    FLinearColor PreviousRows=FLinearColor::Black, PreviousBasis=FLinearColor::Black;
};

UCLASS()
class BREAKLINE_API APortPawn : public APawn
{
    GENERATED_BODY()
    friend class APortHUD;
public:
    APortPawn();
    virtual void BeginPlay() override;
    virtual void EndPlay(const EEndPlayReason::Type Reason) override;
    virtual void Tick(float DeltaSeconds) override;
    virtual void CalcCamera(float DeltaTime,FMinimalViewInfo& OutResult) override;
private:
    TSharedPtr<IWebSocket> Socket;
    TSharedPtr<FJsonObject> Data, Snapshot, Me;
    TMap<int32,TSharedPtr<FJsonObject>> Cars;
    TMap<int32,FTrafficSample> TrafficSamples;
    TMap<FString,TArray<FPortSection>> Models;
    TMap<FString,int32> PlateSections;
    TMap<FString,TArray<int32>> RearLights;
    UPROPERTY() TObjectPtr<UStaticMesh> Cube;
    UPROPERTY() TObjectPtr<UStaticMesh> Sphere;
    UPROPERTY() TObjectPtr<UMaterialInterface> Paint;
    UPROPERTY() TMap<FString,TObjectPtr<UMaterialInterface>> Masters;
    UPROPERTY() TMap<FString,TObjectPtr<UMaterialInstanceDynamic>> Palette;
    UPROPERTY() TObjectPtr<UDirectionalLightComponent> DistrictSun;
    UPROPERTY() TObjectPtr<USkyLightComponent> DistrictFill;
    UPROPERTY() TObjectPtr<UPointLightComponent> CourtyardBounce;
    UPROPERTY() TObjectPtr<UExponentialHeightFogComponent> MarineLayer;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> SkyMaterial;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> SpanTraffic;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> OfficeActivity;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> OfficeDetail;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> SeaFinish;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> ConcertBeams;
    UPROPERTY() TObjectPtr<UProceduralMeshComponent> ExcursionBoat;
    UPROPERTY() TObjectPtr<UProceduralMeshComponent> CourtBall;
    TArray<FVector3f> CourtPath;
    float CourtPeriod=4.f;
    int32 LightingPreset=-1;
    void SetLighting(int32 Preset);
    bool BuildDistrict(int32 BoxCount);
    bool BuildGrove();
    bool LoadPromenade();
    void ShowPromenade(double Time,bool bPrime=false);
    double PromenadeClock=-1.;
    TArray<FPortWalkLoop> WalkLoops;
    TArray<FPortGuestMesh> GuestLooks;
    UPROPERTY() TArray<TObjectPtr<UTexture2D>> GuestTables;
    TArray<FPortGuest> Visitors;
    UPROPERTY() TObjectPtr<UProceduralMeshComponent> GuestContacts;
    void UpdateStreetLighting(const FVector& Observer);
    UPROPERTY() TArray<TObjectPtr<UPointLightComponent>> StreetLights;
    UPROPERTY() TArray<TObjectPtr<USpotLightComponent>> TrafficLights;
    UPROPERTY() TObjectPtr<UProceduralMeshComponent> TrafficGlare;
    UPROPERTY() TObjectPtr<UProceduralMeshComponent> TireContacts;
    TMap<FString,TArray<FVector>> WheelFootprints;
    TArray<FVector> RoadPoints;
    TArray<FColor> RoadDensity;
    void FindTirePatches(const FString& Key,const TArray<FPortSection>& Sections);
    void AddRoadShade(const FString& Key,const FVector& P,double HeadingDeg,const FVector& Size,bool Bike,bool Fallen,double Distance);
    void ShowRoadShade();
    TArray<FVector> LensPositions;
    TArray<FColor> LensSignals;
    UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> WetSurfaces;
    UPROPERTY() TObjectPtr<USceneCaptureComponent2D> StreetMirror;
    UPROPERTY() TObjectPtr<UTextureRenderTarget2D> StreetImage;
    void ReflectStreet();
    void LightVehicle(int32& Count,const FVector& Position,const FRotator& Facing,
        const FVector& Size,int32 Type,bool Bike,double Braking,double Distance,bool Parked=false);
    void RecordVehicleLenses(const FVector& Position,const FRotator& Facing,double Length,
        int32 Type,bool Bike,double Braking);
    void ShowVehicleLenses();
    FVector LastLightCentre=FVector(1.e9);
    UPROPERTY() TMap<FString,TObjectPtr<UProceduralMeshComponent>> Actors;
    UPROPERTY() TMap<FString,TObjectPtr<UProceduralMeshComponent>> ChargeRibbons;
    TMap<FString,TArray<FIntPoint>> ChargeAnchors;
    TSet<FString> ChargedSlots,VisibleRibbons;
    TSet<int32> ChargedPlayers;
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> EffectPool;
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Orbs;
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> PulseOrbs;
    UPROPERTY() TArray<TObjectPtr<UPointLightComponent>> Flashes;
    TArray<double> LightExpiry;
    TArray<FPortEffect> Effects;
    TMap<FString,FString> ModelKeys;
    TMap<int32,FPortAnimation> Motion;
    TMap<FString,uint32> DamageState;
    TArray<FVector4f> OutfitKeys;
    double OutfitScale=1.,ShoulderPace=0.;
    double FirstPersonEye=0.;
    bool LoadLooks();
    void PoseOutfit(const TSharedPtr<FJsonObject>& Player,const FVector& Feet,const FRotator& Facing,double Time,float Dt,
        const FString& Slot,FPortAnimation& State);
    TArray<FVector> PoseVertices,PoseNormals;
    TArray<FColor> Wear;
    int32 LastHandPose=-1;
    TMap<FString,FPortSleeve> Sleeves;
    TArray<FVector4> SleeveRows;
    int32 SleeveSlots=0;
    bool LoadSleeves();
    void DrawSleeves(int32 Look,int32 Slot,double Stage,double Focus,const FVector& Origin,const FRotator& Facing);
    TSet<FString> Used;
    FPortGuide Guide;
    TMap<FIntPoint,TArray<FBox>> Barriers;
    TMap<FIntPoint,TArray<int32>> PropTiles;
    TArray<FPortProp> StreetProps;
    TSet<int32> ActiveProps;
    TMap<FString,TArray<FString>> FreePropSlots;
    int32 NextPropSlot=0;
    bool bResidentScene=true;
    void ReserveScene();
    void SetSlotVisible(UProceduralMeshComponent& Component,bool bShow);
    TArray<FString> Feed;
    FString Status=TEXT("Connecting to Port Sol..."), Prompt, Contact, SpringCue;
    double Yaw=0, Pitch=0, Debt=0, Kick=0, Red=0, Confirm=0, LastFeed=0;
    double AimBlend=0,ReloadBlend=0,StepPhase=0,ContactTime=0,Points=0,SwapTime=0,CrashKick=0;
    FPortAim AimInput;
    FPortPointer PointerAim;
    bool bVerticalLens=false;
    bool bScopeView=false;
    double SupportReach=0.;
    double BreakerLift=0.,BreakerVelocity=0.,BreakerGuard=0.,BreakerTurn=0.,BreakerYaw=0.;
    bool bBreakerVisible=false;
    FVector BreakerMuzzle=FVector::ZeroVector;
    FRotator BreakerFacing=FRotator::ZeroRotator;
    int32 BreakerLight=INDEX_NONE;
    void AdvanceBreaker(bool Visible,bool Sprint,bool Busy,double Speed,double Dt);
    void RaiseBreaker(FVector& Origin,FRotator& Facing) const;
    double MagazinePhase=-1.;
    double ReturnAge=-1.,ReturnReach=0.,ReturnLift=0.;
    FVector ReturnTravel=FVector::ZeroVector;
    int32 MagazineLoad=0,MagazineSpan=0;
    FVector MagazineTravel=FVector::ZeroVector,GripShift=FVector::ZeroVector,LastGripShift=FVector::ZeroVector;
    bool bSplitCarbine=false;
    bool SplitCarbine();
    void AdvanceMagazine(const FPortReload& Reload,bool Active,double Dt);
    void SampleMagazine(const FPortReload& Reload,bool Active,double Dt);
    void MagazineSound(int32 Cue);
    int32 LastShellTick=-1;
    void ShellSound(int32 Ammo);
    double FeedPhase=-1.,FeedLift=0.,FeedAge=0.,FeedLower=0.;
    int32 FeedSpan=0,FeedLeft=0;
    FVector FeedFrom=FVector::ZeroVector,FeedShift=FVector::ZeroVector;
    void BuildCometRound();
    void AdvanceCometHand(const FPortReload& Reload,bool Active,double Dt);
    double SpringRefresh=-10.,TerslaRefresh=-10.;
    double SlowConfirmed=-10.;
    double DirectTime=-10.,RecoilScale=1.,RecoilDuration=.12;
    int32 AppliedSlow=0,AppliedTicks=0;
    int32 Self=0, Sequence=0, Held=0, PendingPresses=0, LastTarget=-1, LastGun=-1;
    FLinearColor ContactColor=FLinearColor::White;
    bool bThird=false,bFirst=true,bScores=false;
    bool SuppressThrow=false;
    bool bCrouchToggle=false;
    FString ReviewFolder;
    TSharedPtr<FJsonObject> ReviewViews;
    TArray<FString> ReviewKeys;
    int32 ReviewIndex=-1,ReviewFrame=0;
#if WITH_EDITOR
    int32 WardrobeLight=-1;
    bool bReviewWindow=false;
#endif
    bool bReviewWalk=false, bReviewStand=false;
    double ReviewSeconds=0.;
    double SampleStart=0.,LastSample=0.;
    TArray<FVector> WalkSamples;
    TArray<FVector> WalkPhotos;
    struct FWalkWork {
        double Cars=0.,Streets=0.,Guests=0.,Total=0.;
        int32 Meshes=0,Vertices=0,Hidden=0,Shown=0;
    };
    FWalkWork WalkWork;
    TArray<FWalkWork> SceneSamples;
    void BeginReview();
    void CaptureReview(float Dt);
    FVector CameraPos=FVector::ZeroVector, Centre=FVector::ZeroVector;
    FRotator View=FRotator::ZeroRotator;
    float Lens=96.f;
    void Connect();
    void CancelPendingThrow();
    void Receive(const FString& Wire);
    bool BuildCity();
    bool BuildVenues(int32 BoxCount,TSet<int32>& Replaced);
    void Present(float Dt);
    void UpdateSight(const FVector& Origin,const FVector& Forward);
    void Event(const TSharedPtr<FJsonObject>& Msg);
    void Sound(bool Boom,const FVector& Origin,int32 Kind,bool Impact=false);
    void PlayMono(const TArray<int16>& Wave,float Volume);
    void FootSound(const TSharedPtr<FJsonObject>& ContactEvent);
    void SpawnEffect(const FVector& Origin,const FVector& Velocity,const FVector& Size,
                     const FString& Color,double Life,double Gravity=0,bool bStretch=false,bool bBreakerSource=false);
    void DrawEffects(float Dt);
    void Flash(const FVector& Origin,bool Boom,bool Electric=false,bool bBreakerSource=false);
    void Arc(const FVector& From,const FVector& To,double Width);
    void ChargeSkin(const FString& Slot,int32 PlayerId,double Time);
    UStaticMeshComponent* NewOrb();
    UMaterialInstanceDynamic* Tint(const FString& Hex,const FString& Surface=TEXT("Paint"),
                                   int32 Roughness=-1,int32 Metallic=-1);
    void Show(const FString& Slot,const FString& Model,const FVector& Pos,const FRotator& Rot,
        FVector Scale=FVector::OneVector);
    void ShowRunner(const TSharedPtr<FJsonObject>& Player,const FVector& Feet,const FRotator& Facing,double Time,float Dt);
    void DamageVehicle(const FString& Slot,const FString& Model,const TSharedPtr<FJsonObject>& Car,const FVector& Size);
    void ShowStreets(const FVector& Observer);
};

