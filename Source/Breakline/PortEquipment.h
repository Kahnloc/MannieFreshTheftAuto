#pragma once
#include "CoreMinimal.h"
#include "Dom/JsonObject.h"

// This view state is derived from match snapshots. No input, damage or
// inventory decisions are made here.
struct FPortReload
{
    int32 Remaining=0,Span=1,Shell=0,ShellSpan=1;

    static FPortReload Read(const FJsonObject& P,double DefaultTicks)
    {
        FPortReload Status;
        Status.Remaining=FMath::Max(0,P.GetIntegerField(TEXT("load")));
        const int32 Total=P.HasField(TEXT("loadSpan"))?P.GetIntegerField(TEXT("loadSpan")):0;
        Status.Span=FMath::Max(1,Total>0?Total:int32(DefaultTicks));
        if(Status.Remaining&&P.HasField(TEXT("shell"))&&P.HasField(TEXT("shellSpan"))){
            Status.Shell=FMath::Max(0,P.GetIntegerField(TEXT("shell")));
            Status.ShellSpan=FMath::Max(1,P.GetIntegerField(TEXT("shellSpan")));
        }
        return Status;
    }

    float Overall() const {return FMath::Clamp(1.f-Remaining/float(Span),0.f,1.f);}
    float Phase() const {return Shell?FMath::Clamp(1.f-Shell/float(ShellSpan),0.f,1.f):Overall();}
    double Pose() const {return Remaining?FMath::Max(0.,FMath::Sin(PI*double(Phase()))):0.;}
};

struct FPortGuide
{
    static constexpr int32 Comet=6;
    static constexpr double Hz=60.;
    TArray<FVector> Dots;
    FVector Sight=FVector::ZeroVector;
    bool ProjectSight=false,Contact=false;

    static FVector Advance(FVector& Velocity,double Gravity)
    {
        Velocity.Z-=Gravity/Hz;
        return Velocity/Hz;
    }
    static double BoxDistance(const FVector& Origin,const FVector& Direction,const FBox& Bounds,double Limit);
    static double RunnerDistance(const FVector& Relative,const FVector& Direction,double Height,double Limit);
};
