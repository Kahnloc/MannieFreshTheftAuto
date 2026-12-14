#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/HUD.h"
#include "Dom/JsonObject.h"
#include "ProceduralMeshComponent.h"
#include "PortEquipment.h"
#include "PortPawn.generated.h"

class IWebSocket;
class UProceduralMeshComponent;
class UMaterialInstanceDynamic;
class UInstancedStaticMeshComponent;
class UStaticMesh;
class UStaticMeshComponent;
class UPointLightComponent;
class UMaterialInterface;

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
};

struct FPortSection
{
    FString Color, Surface, Finish;
    TArray<FVector> Points, Normals;
    TArray<FVector2D> UVs;
    TArray<FProcMeshTangent> Tangents;
    TArray<int32> Indices;
    void BuildBasis();
};

struct FPortAnimation
{
    double Gait=0.,Stride=0.,Sprint=0.,Air=0.,Slide=0.,Crouch=0.;
    double Hit=-10.,Shot=-10.,Landed=-10.,NextSample=0.,NextBolt=0.;
    bool WasAirborne=false,Idle=false;
};

struct FPortPose
{
    const TArray<FPortSection>* Sections;
    double Weight;
};

struct FPortEffect
{
    FVector Origin,Velocity,Size;
    FRotator Angle;
    double TimeLeft=0,Duration=0,Gravity=0;
    bool bStretch=false;
};

struct FPortProp
{
    FString Model,Slot;
    FVector Location;
    FRotator Rotation;
    double Scale=1.,CullSquared=0.;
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
    TMap<FString,TArray<FPortSection>> Models;
    UPROPERTY() TObjectPtr<UStaticMesh> Cube;
    UPROPERTY() TObjectPtr<UStaticMesh> Sphere;
    UPROPERTY() TObjectPtr<UMaterialInterface> Paint;
    UPROPERTY() TMap<FString,TObjectPtr<UMaterialInterface>> Masters;
    UPROPERTY() TMap<FString,TObjectPtr<UMaterialInstanceDynamic>> Palette;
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
    TSet<FString> CompatiblePoses;
    TArray<FVector> PoseVertices,PoseNormals;
    TArray<FProcMeshTangent> PoseTangents;
    TArray<FColor> Wear;
    int32 LastHandPose=-1;
    TSet<FString> Used;
    FPortGuide Guide;
    TMap<FIntPoint,TArray<FBox>> Barriers;
    TMap<FIntPoint,TArray<int32>> PropTiles;
    TArray<FPortProp> StreetProps;
    TSet<int32> ActiveProps;
    TMap<FString,TArray<FString>> FreePropSlots;
    int32 NextPropSlot=0;
    TArray<FString> Feed;
    FString Status=TEXT("Connecting to Port Sol..."), Prompt, Contact, SpringCue;
    double Yaw=0, Pitch=0, Debt=0, Kick=0, Red=0, Confirm=0, LastFeed=0;
    double AimBlend=0,ReloadBlend=0,StepPhase=0,ContactTime=0,Points=0,SwapTime=0,CrashKick=0;
    double SpringRefresh=-10.,TerslaRefresh=-10.;
    double SlowConfirmed=-10.;
    double DirectTime=-10.,RecoilScale=1.,RecoilDuration=.12;
    int32 AppliedSlow=0,AppliedTicks=0;
    int32 Self=0, Sequence=0, Held=0, PendingPresses=0, LastTarget=-1, LastGun=-1;
    FLinearColor ContactColor=FLinearColor::White;
    bool bThird=false,bFirst=true,bScores=false,bSharedPoses=false;
    bool SuppressThrow=false;
    bool bCrouchToggle=false;
    FVector CameraPos=FVector::ZeroVector, Centre=FVector::ZeroVector;
    FRotator View=FRotator::ZeroRotator;
    float Lens=96.f;
    void Connect();
    void CancelPendingThrow();
    void Receive(const FString& Wire);
    bool BuildCity();
    void Present(float Dt);
    void UpdateSight(const FVector& Origin,const FVector& Forward);
    void Event(const TSharedPtr<FJsonObject>& Msg);
    void Sound(bool Boom,const FVector& Origin,int32 Kind,bool Impact=false);
    void SpawnEffect(const FVector& Origin,const FVector& Velocity,const FVector& Size,
                     const FString& Color,double Life,double Gravity=0,bool bStretch=false);
    void DrawEffects(float Dt);
    void Flash(const FVector& Origin,bool Boom,bool Electric=false);
    void Arc(const FVector& From,const FVector& To,double Width);
    void ChargeSkin(const FString& Slot,int32 PlayerId,double Time);
    UStaticMeshComponent* NewOrb();
    UMaterialInstanceDynamic* Tint(const FString& Hex,const FString& Surface=TEXT("Paint"),
                                   int32 Roughness=-1,int32 Metallic=-1);
    void Show(const FString& Slot,const FString& Model,const FVector& Pos,const FRotator& Rot,
        FVector Scale=FVector::OneVector);
    void BlendPoses(const FString& Slot,const TArray<FPortPose>& Poses);
    void ShowRunner(const TSharedPtr<FJsonObject>& Player,const FVector& Feet,const FRotator& Facing,double Time,float Dt);
    void DamageVehicle(const FString& Slot,const FString& Model,const TSharedPtr<FJsonObject>& Car,const FVector& Size);
    void ShowStreets(const FVector& Observer);
};

