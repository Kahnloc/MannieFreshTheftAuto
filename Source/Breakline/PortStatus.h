#pragma once

#include "CoreMinimal.h"
#include "Dom/JsonObject.h"

// Snapshot data controls launch availability. Events only describe the KO,
// which can precede another launch in the same network update.
struct FPortSpringboard
{
    static constexpr int32 Tool=3;
    static constexpr int32 CooldownTicks=420;
    int32 Cool=0,Reserve=0;

    static FPortSpringboard Read(const FJsonObject& Snapshot)
    {
        FPortSpringboard Status;
        Status.Cool=FMath::Max(0,Snapshot.GetIntegerField(TEXT("cool")));
        if(Snapshot.HasField(TEXT("springBank")))
            Status.Reserve=FMath::Clamp(Snapshot.GetIntegerField(TEXT("springBank")),0,1);
        return Status;
    }

    int32 Launches() const {return Reserve+(Cool==0?1:0);}
    float ReadyFraction() const {return FMath::Clamp(1.f-Cool/float(CooldownTicks),0.f,1.f);}

    static FString RefreshLabel(const FJsonObject& Event)
    {
        const bool Airborne=Event.HasField(TEXT("airborne"))&&Event.GetBoolField(TEXT("airborne"));
        const bool NewReserve=Event.HasField(TEXT("banked"))&&Event.GetBoolField(TEXT("banked"));
        const bool Full=Event.HasField(TEXT("bank"))&&Event.GetIntegerField(TEXT("bank"))>0;
        if(!Airborne)return TEXT("KO   /   COOLDOWN CLEARED");
        if(NewReserve)return TEXT("AIR KO   /   +1 RESERVE");
        return Full?TEXT("AIR KO   /   RESERVE FULL"):TEXT("AIR KO   /   RECHARGED");
    }
};

// The match server decides which hits carry charge and how long each effect
// lasts. Active time and recharge run concurrently from the same activation.
struct FPortTersla
{
    static constexpr int32 Tool=4;
    static constexpr int32 ActiveTicks=300;
    static constexpr int32 RechargeTicks=900;
    static constexpr int32 KillGoal=2;
    int32 Active=0,Recharge=0,Slow=0,SlowPercent=0,Kills=0;
    bool Refreshed=false;

    static FPortTersla Read(const FJsonObject& Snapshot)
    {
        auto Ticks=[&Snapshot](const TCHAR* Field){
            return Snapshot.HasField(Field)?FMath::Max(0,Snapshot.GetIntegerField(Field)):0;
        };
        FPortTersla Status;
        Status.Active=Ticks(TEXT("down"))?0:Ticks(TEXT("tersla"));
        Status.Recharge=Ticks(TEXT("cool"));
        if(Status.Active){
            Status.Refreshed=Snapshot.HasField(TEXT("terslaRefreshed"))&&Snapshot.GetBoolField(TEXT("terslaRefreshed"));
            Status.Kills=Status.Refreshed?KillGoal:FMath::Min(KillGoal,Ticks(TEXT("terslaKills")));
        }
        Status.Slow=Ticks(TEXT("slow"));
        Status.SlowPercent=Status.Slow>0?Ticks(TEXT("slowPct")):0;
        return Status;
    }

    float ChargeFraction() const {return FMath::Clamp(Active/float(ActiveTicks),0.f,1.f);}
    float ReadyFraction() const {return FMath::Clamp(1.f-Recharge/float(RechargeTicks),0.f,1.f);}
};
