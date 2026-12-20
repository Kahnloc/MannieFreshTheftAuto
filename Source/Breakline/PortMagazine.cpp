#include "PortPawn.h"

// The two parts share the original baked normals and UVs. Keep g1 intact
// for the world, including other players and rotating pickups.
bool APortPawn::SplitCarbine()
{
    const auto* Parts=Models.Find(TEXT("g1"));
    if(!Parts||Parts->Num()!=1)return false;
    const FPortSection& Source=(*Parts)[0];
    constexpr int32 VertexStart=12722,VertexCount=584,First=51423,Count=2760;
    if(Source.Points.Num()!=21462||Source.Indices.Num()!=87825||Source.UVs.Num()!=Source.Points.Num())return false;
    for(int32 I=0;I<Source.Indices.Num();I++){
        const int32 V=Source.Indices[I];
        if((V>=VertexStart&&V<VertexStart+VertexCount)!=(I>=First&&I<First+Count))return false;
    }
    TArray<FPortSection> Bare,Magazine;
    FPortSection& Receiver=Bare.Add_GetRef(Source);
    Receiver.Indices.RemoveAt(First,Count);
    FPortSection& Part=Magazine.AddDefaulted_GetRef();
    Part.Color=Source.Color;
    Part.Surface=Source.Surface;
    Part.Points.Append(Source.Points.GetData()+VertexStart,VertexCount);
    Part.UVs.Append(Source.UVs.GetData()+VertexStart,VertexCount);
    Part.Normals.Append(Source.Normals.GetData()+VertexStart,VertexCount);
    Part.Tangents.Append(Source.Tangents.GetData()+VertexStart,VertexCount);
    Part.Indices.Reserve(Count);
    for(int32 I=First;I<First+Count;I++)Part.Indices.Add(Source.Indices[I]-VertexStart);
    Models.Add(TEXT("g1View"),MoveTemp(Bare));
    Models.Add(TEXT("g1Magazine"),MoveTemp(Magazine));
    return true;
}

void APortPawn::AdvanceMagazine(const FPortReload& Reload,bool Active,double Dt)
{
    // Save the last rendered state, including a partial return. Only the
    // visual model follows this curve. Fire, recoil and ammo stay live.
    if(!Active||!bSplitCarbine)ReturnAge=-1.;
    else if(!Reload.Remaining&&MagazinePhase>.035&&MagazinePhase<.94){
        ReturnAge=0.;
        ReturnReach=SupportReach;
        ReturnTravel=MagazineTravel;
        ReturnLift=ReloadBlend;
    }else if(ReturnAge>=0.){
        ReturnAge+=Dt;
        if(ReturnAge>=.235)ReturnAge=-1.;
    }
    ReloadBlend=FMath::FInterpTo(ReloadBlend,Reload.Pose(),Dt,Reload.Remaining?24.:37.);
    const double Cycle=Reload.Phase();
    const double TargetReach=Reload.Remaining?FMath::SmoothStep(.09,.37,Cycle)*(1.-FMath::SmoothStep(.51,.83,Cycle)):0.;
    SupportReach+=(TargetReach-SupportReach)*(1.-FMath::Exp(-(Reload.Remaining?24.:37.)*Dt));
    SampleMagazine(Reload,Active,Dt);
    if(ReturnAge<0.)return;
    const double AlignWeight=FMath::SmoothStep(0.,.145,ReturnAge);
    MagazineTravel.X=FMath::Lerp(ReturnTravel.X,MagazineTravel.X,AlignWeight);
    MagazineTravel.Y=FMath::Lerp(ReturnTravel.Y,MagazineTravel.Y,AlignWeight);
    MagazineTravel.Z=FMath::Lerp(ReturnTravel.Z,MagazineTravel.Z,FMath::SmoothStep(0.,.185,ReturnAge));
    ReloadBlend=FMath::Lerp(ReturnLift,Reload.Remaining?ReloadBlend:0.,FMath::SmoothStep(0.,.155,ReturnAge));
    SupportReach=FMath::Lerp(ReturnReach,Reload.Remaining?SupportReach:0.,FMath::SmoothStep(.14,.235,ReturnAge));
    GripShift=MagazineTravel+FVector(9.,-1.5,3.6)*SupportReach;
}

void APortPawn::SampleMagazine(const FPortReload& Reload,bool Active,double Dt)
{
    MagazineTravel=GripShift=FVector::ZeroVector;
    if(!Active||!Reload.Remaining){
        MagazinePhase=-1.;
        MagazineLoad=MagazineSpan=0;
        return;
    }
    const double Sample=Reload.Overall();
    if(MagazinePhase<0.||MagazineSpan!=Reload.Span||Reload.Remaining>MagazineLoad+6){
        MagazinePhase=Sample;
    }else{
        const double Previous=MagazinePhase;
        MagazinePhase=FMath::Max(Previous,FMath::Min(Sample+1.5/MagazineSpan,
            FMath::Max(Sample,Previous+Dt*60./MagazineSpan)));
        constexpr double Markers[]={.211,.318,.729};
        for(int32 I=0;I<3;I++){
            const double Marker=Markers[I];
            if(Previous<Marker&&MagazinePhase>=Marker&&MagazinePhase-Marker<.08)MagazineSound(I);
        }
    }
    MagazineSpan=Reload.Span;
    MagazineLoad=Reload.Remaining;
    if(!bSplitCarbine)return;
    auto Ramp=[this](double A,double B){return FMath::SmoothStep(A,B,MagazinePhase);};
    SupportReach=Ramp(.035,.215)*(1.-Ramp(.75,.94));
    const double Pull=Ramp(.23,.35)*(1.-Ramp(.635,.734));
    const double Away=Ramp(.335,.49),Incoming=1.-Ramp(.505,.647);
    const double Low=Away*Incoming,Arc=FMath::Sin(UE_DOUBLE_PI*Incoming)*Away;
    // First clear the well along its axis, then move the hand down and
    // toward the body. Return from below on a separate lateral arc.
    MagazineTravel=FVector(1.2*Pull-19.6*Low-3.6*Arc,-15.4*Low-5.3*Arc,
        -7.9*Pull-34.2*Low+.4*FMath::Sin(UE_DOUBLE_PI*Ramp(.734,.775)));
    GripShift=MagazineTravel+FVector(9.,-1.5,3.6)*SupportReach;
}

void APortPawn::MagazineSound(int32 Cue)
{
    // Same locally generated impulses as magazineSound in carbine.mjs.
    const bool Slide=Cue==1,Seat=Cue==2;
    const double Hz=Slide?740.:Seat?342.:1380.,Delay=Slide?.054:Seat?.024:.014;
    TArray<int16> Wave;
    Wave.SetNumUninitialized(Slide?3969:Seat?3308:2426);
    uint32 Seed=1547+uint32(Cue);
    double Low=0.,Mid=0.;
    for(int32 I=0;I<Wave.Num();I++){
        const double T=I/22050.;
        Seed=Seed*1664525u+1013904223u;
        const double Noise=Seed/2147483648.-1.;
        Low+=(Noise-Low)*.093;
        Mid+=(Noise-Mid)*.58;
        const double Attack=FMath::Min(1.,T*3100.)*FMath::Exp(-T*(Slide?25.:Seat?59.:88.));
        const double Echo=T>Delay?FMath::Min(1.,(T-Delay)*2300.)*FMath::Exp(-(T-Delay)*(Slide?38.:82.)):0.;
        const double Ring=FMath::Sin(2.*UE_DOUBLE_PI*Hz*T/(1.+1.8*T));
        const double Scrape=Slide?1.+.32*FMath::Sin(2.*UE_DOUBLE_PI*(99.-188.*T)*T):1.;
        const double Body=(Mid-Low)*.64+Low*.48+Ring*(Slide?.036:Seat?.32:.16);
        const double Sample=Body*Attack*Scrape+((Noise-Mid)*.46+.15*Ring)*Echo;
        Wave[I]=int16(32767.*FMath::Clamp(Sample,-1.,1.));
    }
    PlayMono(Wave,Seat?.48f:.35f);
}

void APortPawn::ShellSound(int32 Ammo)
{
    // Match the original brass contact, detent and final catch in comet-audio.mjs.
    // One PCM voice keeps the secondary impacts at sample-accurate offsets.
    const bool Full=Ammo==5;
    const int32 Count=Full?7056:4410;
    TArray<int16> Wave;
    Wave.SetNumUninitialized(Count);
    uint32 Seed=48271u+uint32(Ammo)*137u;
    double Low=0.,Mid=0.;
    constexpr double Tau=2.*UE_DOUBLE_PI;
    auto Envelope=[](double T,double Rate){return T>0.?FMath::Min(1.,2400.*T)*FMath::Exp(-Rate*T):0.;};
    for(int32 I=0;I<Count;I++){
        const double T=I/22050.,S=T-(.026+.0017*Ammo),U=T-.093;
        Seed=Seed*1664525u+1013904223u;
        const double Noise=Seed/2147483648.-1.;
        Low+=(Noise-Low)*.091;
        Mid+=(Noise-Mid)*.56;
        const double Rim=(Noise-Mid)*.47+(Mid-Low)*.62+.15*FMath::Sin(Tau*(1870.-23.*Ammo)*T);
        const double Snap=.57*(Mid-Low)+.22*FMath::Sin(Tau*(540.-8.*Ammo)*S/(1.+2.6*S));
        const double Body=Low*.52+.16*FMath::Sin(Tau*203.*T/(1.+3.5*T));
        const double Latch=Full&&U>0.?(.57*Mid+.24*FMath::Sin(Tau*302.*U/(1.+3.*U)))*Envelope(U,37.):0.;
        const double Mix=Rim*Envelope(T,105.)+Body*Envelope(T,43.)+Snap*Envelope(S,58.)+Latch;
        Wave[I]=int16(32767.*FMath::Clamp(Mix,-1.,1.)*FMath::Min(1.,(Count-1-I)/96.));
    }
    PlayMono(Wave,.46f);
}
