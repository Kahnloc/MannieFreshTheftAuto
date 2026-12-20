#include "PortPawn.h"

// Prop-local centimetres. Mirrors comet-motion.mjs using the actual
// remaining time for this insert, independent of the overall reload.
void APortPawn::AdvanceCometHand(const FPortReload& Reload,bool Active,double Dt)
{
    if(!Active){
        FeedPhase=-1.;
        FeedLift=0.;
        FeedShift=FVector::ZeroVector;
        return;
    }
    if(Reload.Shell&&Reload.Remaining){
        const double Sample=1.-double(Reload.Shell)/Reload.ShellSpan;
        if(FeedPhase<0.||FeedSpan!=Reload.ShellSpan||Reload.Shell>FeedLeft+6){
            FeedFrom=FeedShift;
            FeedPhase=Sample;
        }else{
            const double Target=FMath::Max(Sample,FeedPhase+Dt*60./FeedSpan);
            FeedPhase=FMath::Max(FeedPhase,FMath::Min3(1.,Sample+3./FeedSpan,Target));
        }
        FeedSpan=Reload.ShellSpan;
        FeedLeft=Reload.Shell;
        const double Pull=FMath::SmoothStep(.035,.375,FeedPhase);
        const double Rise=FMath::SmoothStep(.385,.795,FeedPhase);
        const double Press=FMath::SmoothStep(.775,.985,FeedPhase);
        const double Arc=FMath::Sin(PI*Pull),Sweep=FMath::Sin(PI*Rise);
        FeedShift=FeedFrom*(1.-Pull)+FVector(-18.,-17.,-44.)*(Pull-Rise)
            +FVector(-15.,-14.,9.3)*(Rise-Press)+FVector(-13.,-5.2,9.3)*Press
            +FVector(-3.*Sweep,-9.*Arc-3.*Sweep,3.*Arc+4.*Sweep);
        FeedLift=FMath::Min(1.,FeedLift+Dt*4.4);
    }else if(FeedLift>0.){
        // Release from the current position on cancellation. A new load
        // starts from this pose even if the hand has not yet returned.
        if(FeedPhase>=0.){
            FeedPhase=-1.;
            FeedAge=0.;
            FeedLower=FeedLift;
            FeedFrom=FeedShift;
        }
        FeedAge+=Dt;
        const double Return=FMath::SmoothStep(0.,.215,FeedAge);
        FeedLift=FeedLower*(1.-Return);
        FeedShift=FeedFrom*(1.-Return)-FVector(0.,6.*FMath::Sin(PI*Return),0.);
    }
    GripShift=FeedShift;
}

void APortPawn::BuildCometRound()
{
    // Three coloured bands on the view prop, with a raised rim and
    // a bevel at the leading end. Generate once, never during an insert.
    auto& Sections=Models.FindOrAdd(TEXT("g6Round"));
    Sections.Reset();
    auto Band=[&Sections](const TCHAR* Color,std::initializer_list<FVector2D> Profile){
        auto& Sec=Sections.AddDefaulted_GetRef();
        Sec.Color=Color;
        constexpr int32 Sides=24;
        for(const auto& Point:Profile){
            const int32 Start=Sec.Points.Num();
            for(int32 I=0;I<Sides;I++){
                const double A=2.*PI*I/Sides;
                Sec.Points.Emplace(Point.X,Point.Y*FMath::Cos(A),Point.Y*FMath::Sin(A));
                if(Start){
                    const int32 U=Start+I,V=Start+(I+1)%Sides;
                    if(Sec.Points[U-Sides]!=Sec.Points[V-Sides])Sec.Indices.Append({U-Sides,U,V-Sides});
                    if(Sec.Points[U]!=Sec.Points[V])Sec.Indices.Append({V-Sides,U,V});
                }
            }
        }
        Sec.BuildBasis();
    };
    Band(TEXT("efaf4b"),{{-5.8,0.},{-5.8,2.12},{-5.65,2.27},{-5.2,2.27},{-5.1,2.08},{-3.8,2.08},{-3.68,2.02}});
    Band(TEXT("ff901c"),{{-3.68,2.02},{-3.6,2.1},{2.68,2.1},{2.8,2.02}});
    Band(TEXT("364657"),{{2.8,2.02},{3.1,2.02},{3.24,1.93},{4.55,1.93},{5.4,1.56},{5.8,.83},{5.8,0.}});
}
