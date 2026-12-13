#pragma once

#include "CoreMinimal.h"
#include "Dom/JsonObject.h"
#include "Dom/JsonValue.h"

// A fleet entry has the same dimensions at both detail levels. Cars and
// motorcycles can be interleaved, so always use the shared art tag for riders.
struct FPortVehicle
{
    using FSpec = TArray<TSharedPtr<FJsonValue>>;

    static bool IsBike(const FSpec& Spec)
    {
        return Spec[1]->AsString()==TEXT("bike");
    }

    static FVector SizeCM(const FSpec& Spec)
    {
        return FVector(Spec[6]->AsNumber(),Spec[5]->AsNumber(),Spec[7]->AsNumber())*100.;
    }

    static bool IsMesh(const FString& Key)
    {
        if(Key==TEXT("vector"))return true;
        const int32 Prefix=Key.StartsWith(TEXT("motor"))?5:Key.StartsWith(TEXT("v"))?1:0;
        return Prefix>0&&Key.Len()>Prefix&&Key.Mid(Prefix).IsNumeric();
    }
};

// Vehicle-local coordinates in cm. +X faces forward, +Y faces right.
// Every dent is evaluated from the immutable source mesh, so replayed
// snapshots and reused components cannot accumulate deformation.
struct FPortDamage
{
    double Front=0.,Rear=0.,Left=0.,Right=0.;
    bool Wreck=false;
    uint32 Stamp=0;

    static FPortDamage Read(const FJsonObject& Car)
    {
        FPortDamage D;
        D.Wreck=Car.GetIntegerField(TEXT("down"))>0;
        D.Stamp=D.Wreck?1u:0u;
        const TArray<TSharedPtr<FJsonValue>>* Panels=nullptr;
        if(Car.TryGetArrayField(TEXT("dmg"),Panels)&&Panels->Num()>=4){
            double* Zones[]={&D.Front,&D.Rear,&D.Left,&D.Right};
            for(int32 I=0;I<4;I++){
                const uint32 Amount=uint32(FMath::Clamp(int32((*Panels)[I]->AsNumber()),0,100));
                D.Stamp=(D.Stamp<<7)|Amount;
                *Zones[I]=Amount*.01;
            }
        }
        return D;
    }

    void Deform(const FVector& Src,const FVector& Size,FVector& Out,FColor& Wear) const
    {
        // Smooth weights keep shared seams and split UV islands coincident.
        const double X=2.*Src.X/Size.X,Y=2.*Src.Y/Size.Y,Z=Src.Z/Size.Z;
        const double End=FMath::SmoothStep(.36,1.,FMath::Abs(X))*(X>0.?Front:Rear);
        const double Side=FMath::SmoothStep(.43,1.,FMath::Abs(Y))*(Y>0.?Right:Left);
        const double Height=FMath::SmoothStep(.04,.28,Z);
        const double Cabin=FMath::SmoothStep(.53,.65,Z)*(1.-FMath::SmoothStep(.82,.98,Z));
        const double Crush=FMath::Min(1.,End+Side);
        const double Wrinkle=FMath::Sin(.194*Src.X+.071*Src.Y+.113*Src.Z);
        const double Fold=Height*(.92+.08*Wrinkle);
        Out=Src;
        Out.X-=FMath::Sign(X)*End*Size.X*.125*Fold;
        Out.Y-=FMath::Sign(Y)*Side*Size.Y*.157*Fold;
        Out.Z+=Crush*Fold*Size.Z*(.038*Wrinkle-.037*Z);
        if(Wreck){
            Out.Z*=1.-FMath::SmoothStep(.32,1.,Z)*.29;
            Out.X*=.96;Out.Y*=1.02;
        }
        const double Scuff=Crush*(.41+.59*Height);
        const double Glass=Cabin*FMath::Min(1.,Side+End+.52*(X>0.?Front:Rear));
        auto Remaining=[](double Amount){return uint8(FMath::Clamp(255.*(1.-Amount),0.,255.));};
        Wear=FColor(Remaining(Scuff),Wreck?0:255,Remaining(Glass),255);
    }
};
