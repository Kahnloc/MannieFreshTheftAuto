#include "PortPawn.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Engine/Texture2D.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/MemoryReader.h"

namespace PortPromenade
{
    // The exported paths have two parallel lanes with round ends. Fit
    // their centre lines from the samples so both clients use metres.
    bool FitLoop(FPortWalkLoop& Loop,int32 Route)
    {
        constexpr double Clearance[]={.15,.27,.39,.34,.34,.31,.235,.34,.17};
        if(Route>=UE_ARRAY_COUNT(Clearance))return false;
        FBox2D Bounds(ForceInit);
        for(const auto& S:Loop.Samples)Bounds+=FVector2D(S.X,S.Y);
        const auto Size=Bounds.GetSize();
        Loop.Margin=Clearance[Route];
        Loop.bPlaza=Route==2;
        Loop.bVertical=Size.Y>Size.X;
        Loop.Radius=.5*FMath::Min(Size.X,Size.Y);
        const int32 Axis=Loop.bVertical?1:0;
        Loop.First=Bounds.Min[Axis]+Loop.Radius;
        Loop.Last=Bounds.Max[Axis]-Loop.Radius;
        Loop.Centre=Bounds.GetCenter()[1-Axis];
        return Loop.Radius>.5&&Loop.Last>Loop.First;
    }

    // Outside the arcade, keep the curb lane clear of meters and the
    // inner lane clear of trees and the guests standing by the entrance.
    double PlazaWidth(const FPortWalkLoop& Loop,double Z,double Side,double Limit=1.386)
    {
        const double End=FMath::Min(Z-Loop.First,Loop.Last-Z);
        const double Gap=Side<0.?FMath::Min(FMath::Abs(Z+32.5),FMath::Abs(Z+51.5)):
            FMath::Min3(FMath::Abs(Z+46.5),FMath::Abs(Z+56.30),FMath::Abs(Z+35.65));
        const double Taper=Side<0.?FMath::SmoothStep(.27,1.195,Gap):FMath::SmoothStep(.095,1.335,Gap);
        const double Span=FMath::Clamp(Limit,Loop.Margin,Side<0.?1.386:.818);
        return FMath::Lerp(Loop.Margin,Span,FMath::SmoothStep(1.,2.17,End)*Taper);
    }

    double SpareRoom(const FPortWalkLoop& Loop,double Z,double Side)
    {
        double Room=10.;
        // Project a standing person's footprint along the entire turn.
        // The extra 16.5 cm allows for the lag of the smoothed root.
        for(double T:{0.,.25,.45,.61,.715}){
            const double D=T+.165;
            const double Width=FMath::Min(PlazaWidth(Loop,Z-D,Side),PlazaWidth(Loop,Z+D,Side));
            Room=FMath::Min(Room,Width-FMath::Sqrt(.735*.735-T*T));
        }
        return Room;
    }

    void KeepTogether(FPortWalkLoop& Loop)
    {
        // Evaluate the whole group before changing either stream. People
        // outside the normal path may still occupy the wider detour.
        for(auto& Cut:Loop.Cuts){
            if(!Cut.bDiverge)continue;
            double Left=10.,Right=10.;
            for(const auto& Other:Loop.Cuts){
                if(&Cut==&Other||Other.bDivide||FMath::Abs(Cut.Centre.Y-Other.Centre.Y)>1.47||
                    FMath::Abs(Other.Normal.X)<.999)continue;
                if(Other.Distance>1.54+Cut.Distance*Cut.Normal.X*Other.Normal.X)continue;
                if(Other.Normal.X<0.)Left=FMath::Min(Left,Other.Distance);
                else Right=FMath::Min(Right,Other.Distance);
            }
            if(Left==Right)continue;
            const double Side=Left<Right?-1.:1.;
            if(Cut.Normal.X*Side*Cut.Distance>=-.17)Cut.GroupSide=Side;
        }
        for(auto& Cut:Loop.Cuts){
            if(!Cut.GroupSide)continue;
            const double Dist=Cut.Normal.X*Cut.GroupSide*Cut.Distance;
            Cut.Normal=FVector2D(Cut.GroupSide,0.);
            Cut.bDivide=Cut.bDiverge=false;
            Cut.FarShift=FMath::Clamp(Dist-1.51+Loop.Radius,-Loop.Margin,0.);
            Cut.NearShift=FMath::Max(Dist-.84-Loop.Radius,Cut.FarShift+.62-2.*Loop.Radius);
        }
    }

    // See walking-space.mjs. Deform a short section of both lanes at
    // once instead of resolving a collision after bodies already touch.
    void MakeRoom(FPortWalkLoop& Loop,const FVector2D& Feet)
    {
        const FVector2D Axis=Loop.Spine(Feet),Side=Feet-Axis;
        const double Radius=Loop.Radius;
        if(Side.SizeSquared()>FMath::Square(Radius+.84+(Loop.bPlaza?1.386:0.)))return;
        const double Dist=Side.Size();
        auto& Cut=Loop.Cuts.AddDefaulted_GetRef();
        Cut.Centre=Axis;
        Cut.Normal=Dist>1.e-6?Side/Dist:FVector2D(1.,0.);
        Cut.Distance=Dist;
        Cut.bBeside=Dist>Radius+.84;
        Cut.bDiverge=Loop.bPlaza&&FMath::Abs(Cut.Normal.X)>.999&&
            Dist<Radius+SpareRoom(Loop,Axis.Y,Cut.Normal.X);
        Cut.bDivide=Cut.bDiverge||Dist<FMath::Min(.38,Radius+Loop.Margin-.645);
        Cut.FarShift=FMath::Clamp(Dist-1.51+Radius,-Loop.Margin,0.);
        Cut.NearShift=FMath::Max(Dist-.84-Radius,Cut.FarShift+.62-2.*Radius);
    }

    // Same broad approach as walking-space.mjs. Round the join with
    // the meter clearance curve so a wide pass doesn't snap sideways.
    double CurbArc(double Z,double Along,double Width)
    {
        const double Approach=Width*(1.-FMath::SmoothStep(.12,3.03,Along));
        const double Gap=FMath::Min(FMath::Abs(Z+32.5),FMath::Abs(Z+51.5));
        const double Ramp=FMath::Min(Gap,.5);
        const double Flare=.46+.87*(Gap-Ramp+Ramp*Ramp);
        const double Blend=FMath::Clamp(1.-FMath::Abs(Approach-Flare)/.4,0.,1.);
        return FMath::Min(Approach,Flare)-.1*Blend*Blend;
    }

    void WalkStep(const FPortWalkLoop& Loop,FPortGuest& Guest,double Time,
                  double X,double Z,double Heading)
    {
        const FVector2D Base(X,Z);
        FVector2D Target=FVector2D::ZeroVector;
        double Peak=0.;
        for(const FPortWalkCut& Cut:Loop.Cuts){
            if(Cut.bBeside)continue;
            const FVector2D V=Base-Cut.Centre;
            if(V.SizeSquared()>15.)continue;
            const double Across=V|Cut.Normal;
            const double Along=Cut.bDiverge?FMath::Abs(V.Y):Cut.bDivide?V.Size():
                FMath::Max(FMath::Abs(V^Cut.Normal),-Loop.Radius-Across);
            const double Start=Cut.bDivide&&!Cut.bDiverge?Loop.Radius:.20;
            const double Ease=1.-FMath::SmoothStep(Start,Start+2.24,Along);
            const double U=FMath::Clamp(.5+.5*Across/Loop.Radius,0.,1.);
            double Width=Loop.Margin;
            if(Cut.bDiverge){
                const double Limit=Across>0.?Cut.Distance+.85-Loop.Radius:V.X<0.?.7:.818;
                Width=FMath::Min(Limit,PlazaWidth(Loop,Z,V.X,Limit));
            }
            const double Outward=Cut.bDiverge&&Across<0.&&V.X>0.?1.-FMath::SmoothStep(.692,2.972,Along):Ease;
            double Amount=Cut.bDivide?Outward*Width:-Ease*FMath::Lerp(Cut.FarShift,Cut.NearShift,U);
            if(Cut.bDiverge&&V.X<0.&&Across>0.&&Cut.Distance>Loop.Radius){
                const double Straight=FMath::SmoothStep(1.,2.17,FMath::Min(Z-Loop.First,Loop.Last-Z));
                const double Mix=FMath::Clamp((Cut.Distance-Loop.Radius)/.32,0.,1.)*Straight;
                const double Broad=CurbArc(Z,Along,FMath::Min(1.386,Cut.Distance+.85-Loop.Radius));
                Amount+=Mix*(Broad-Amount);
            }
            if(Amount<=Peak)continue;
            Peak=Amount;
            Target=Cut.bDivide?(Base-Loop.Spine(Base))*(Peak/Loop.Radius):-Cut.Normal*Peak;
        }
        const double Dt=Time-Guest.LastStep;
        if(Guest.LastStep<0.||Dt<0.||Dt>=.24){
            Guest.Shift=Target;
            Guest.Turn=Guest.StrideAdjust=0.;
        }else if(Dt>0.){
            const FVector2D Delta=Target-Guest.Shift;
            Guest.Shift+=Delta*FMath::Min(1.-FMath::Exp(-17.*Dt),1.74*Dt/FMath::Max(.001,Delta.Size()));
            const FVector2D Step=Base+Guest.Shift-Guest.PreviousFeet;
            const FVector2D Front(FMath::Sin(Heading),FMath::Cos(Heading));
            const double Turn=FMath::Clamp(FMath::Atan2(Step^Front,Step|Front),-.92,.92);
            Guest.Turn+=(Turn-Guest.Turn)*(1.-FMath::Exp(-15.*Dt));
            Guest.StrideAdjust=FMath::Fmod(Guest.StrideAdjust+
                (Step.Size()-Dt*Loop.Speed)/(1.25*Guest.Scale),1.);
        }
        Guest.LastStep=Time;
        Guest.PreviousFeet=Base+Guest.Shift;
    }

    void Steer(const FPortWalkLoop& Loop,FPortGuest& Guest,double Time,
               double& X,double& Z,double& Heading,double& Phase)
    {
        // Integrate a long frame in small steps only where interpolation
        // follows a straight part of this walk loop. Preserve the real
        // clock and the accumulated stride at the rendered endpoint.
        const double Start=Guest.LastStep,Dt=Time-Start;
        if(Dt>.078&&Dt<.8&&Loop.bPlaza&&(Loop.Cuts.Num()||Guest.Shift.X!=0.)){
            const FVector2D From=Guest.PreviousFeet-Guest.Shift;
            const double DZ=Z-From.Y;
            if(From.Y>Loop.First&&From.Y<Loop.Last&&Z>Loop.First&&Z<Loop.Last&&
               FMath::Abs(From.X-X)<.002&&FMath::Abs(FMath::Abs(DZ)-Loop.Speed*Dt)<.004){
                const int32 Count=FMath::CeilToInt(Dt*45.);
                for(int32 Index=1;Index<Count;++Index){
                    const double F=double(Index)/Count;
                    WalkStep(Loop,Guest,Start+Dt*F,From.X,From.Y+F*DZ,Heading);
                }
            }
        }
        WalkStep(Loop,Guest,Time,X,Z,Heading);
        X=Guest.PreviousFeet.X;Z=Guest.PreviousFeet.Y;
        Heading+=Guest.Turn;
        Phase+=Guest.StrideAdjust;
    }

    constexpr int32 Keys=32;
    constexpr int32 SeatKeys=16;
    constexpr int32 PracticeKeys=64;
    constexpr int32 Components=6; // XYZ plus normal, each quantised at 1:10000
    // Position deltas and normals are adjacent in one signed 16-bit lookup
    // texture per outfit. The original scale (1/10000 m) is preserved. UV1
    // carries a small integer pair, exactly representable even in half UVs.
    constexpr int32 Columns=1024;
    UTexture2D* MotionTable(FPortGuestMesh& Look)
    {
        const int32 Vertices=Look.UV.Num();
        const int32 Rows=FMath::DivideAndRoundUp(Vertices,Columns);
        const int32 Height=Rows*(Keys*2+SeatKeys);
        if(Height>8192||!GPixelFormats[PF_R16G16B16A16_SNORM].Supported)return nullptr;
        TArray<int16> Pixels;
        Pixels.SetNumZeroed(Height*Columns*8);
        for(int32 Frame=0;Frame<Keys*2+SeatKeys;++Frame){
            const int16* In=Look.Frames.GetData()+Frame*Components*Vertices;
            const int16* Ref=Look.Frames.GetData();
            int16* Out=Pixels.GetData()+Frame*Rows*Columns*8;
            for(int32 J=0;J<Vertices;++J,In+=Components,Ref+=Components,Out+=8){
                for(int32 Axis=0;Axis<3;Axis++){
                    const int32 Shift=int32(In[Axis])-Ref[Axis];
                    if(FMath::Abs(Shift)>32767)return nullptr;
                    Out[Axis]=int16(Shift);
                    Out[4+Axis]=In[3+Axis];
                }
            }
        }
        auto* Texture=UTexture2D::CreateTransient(Columns*2,Height,PF_R16G16B16A16_SNORM,NAME_None,
            TConstArrayView64<uint8>(reinterpret_cast<const uint8*>(Pixels.GetData()),Pixels.Num()*sizeof(int16)));
        if(!Texture)return nullptr;
        Texture->SRGB=false;
        Texture->NeverStream=true;
        Texture->Filter=TF_Nearest;
        Texture->UpdateResource();
        Look.Addresses.Reserve(Vertices);
        for(int32 J=0;J<Vertices;J++)Look.Addresses.Emplace((J%Columns)*2,J/Columns);
        return Texture;
    }
}

bool APortPawn::LoadPromenade()
{
    using namespace PortPromenade;
    TArray<uint8> Bytes;
    if(!FFileHelper::LoadFileToArray(Bytes,*(FPaths::ProjectContentDir()/TEXT("City/Promenade.bin"))))return false;
    FMemoryReader Reader(Bytes);
    int32 Magic=0,Looks=0,Frames=0,Loops=0,Count=0;
    Reader<<Magic<<Looks<<Frames<<Loops<<Count;
    if(Reader.IsError()||Magic!=0x33575042||Looks!=6||Frames!=Keys||Loops<1||Loops>16||Count<1||Count>176)return false;
    WalkLoops.SetNum(Loops);
    for(auto& Loop:WalkLoops){
        int32 N=0;
        Reader<<N<<Loop.Length<<Loop.Speed;
        if(Reader.IsError()||N<4||N>8192||!(Loop.Length>0.f&&Loop.Speed>0.f))return false;
        Loop.Samples.SetNumUninitialized(N);
        for(auto& S:Loop.Samples){
            Reader<<S.X<<S.Y<<S.Z<<S.W;
            if(Reader.IsError()||S.ContainsNaN())return false;
        }
    }
    for(int32 I=0;I<Loops;I++)if(!FitLoop(WalkLoops[I],I))return false;
    Visitors.SetNum(Count);
    for(int32 J=0;J<Count;J++){
        FPortGuest& G=Visitors[J];
        Reader<<G.Look<<G.Route<<G.Color<<G.Scale<<G.Phase<<G.Period<<G.X<<G.Z<<G.Heading<<G.Offset;
        if(Reader.IsError()||G.Look<0||G.Look>=Looks||(G.Route<-1&&G.Route!=-3)||G.Route>=Loops||
            !(G.Period>0.f&&G.Scale>.5f&&G.Scale<1.5f&&G.Offset>=0.f&&G.Phase>=0.f))return false;
        if(G.Route==-3||(G.Route>=3&&G.Route<=5))G.Floor=.086f;
        // For a standing visitor the unused route offset stores the floor
        // elevation in metres. Older records use zero at pavement height.
        if(G.Route==-1&&G.Offset>0.f){
            if(G.Offset>128.f)return false;
            G.Floor=G.Offset;
        }
        G.Slot=FString::Printf(TEXT("promenade_%d"),J);
    }
    GuestLooks.SetNum(Looks);
    for(FPortGuestMesh& Look:GuestLooks){
        int32 N=0,Size=0;
        Reader<<N<<Size;
        if(Reader.IsError()||N<3||N>65535||Size<3||Size>200000||Size%3)return false;
        const int32 Samples=N*Components*(Keys*2+SeatKeys);
        if(Reader.TotalSize()-Reader.Tell()<2*Size+9*N+2*Samples)return false;
        Look.Indices.Reserve(Size);
        for(int32 I=0;I<Size;I++){
            uint16 Index=0;
            Reader<<Index;
            if(Index>=N)return false;
            Look.Indices.Add(Index);
        }
        Look.UV.Reserve(N);
        for(int32 I=0;I<N;I++){
            float U,V;
            Reader<<U<<V;
            Look.UV.Emplace(U,V);
        }
        Look.Cloth.Reserve(N);
        for(int32 I=0;I<N;I++){
            uint8 Mask=0;
            Reader<<Mask;
            Look.Cloth.Emplace(Mask,Mask,Mask,255);
        }
        Look.Frames.SetNumUninitialized(Samples);
        Reader.Serialize(Look.Frames.GetData(),2*Samples);
    }
    int32 Players=0,Poses=0,Positions=0;
    Reader<<Players<<Poses<<Positions<<CourtPeriod;
    if(Reader.IsError()||Players!=2||Poses!=PracticeKeys||Positions!=240||!(CourtPeriod>0.f&&CourtPeriod<=60.f))return false;
    CourtPath.SetNumUninitialized(Positions);
    for(auto& P:CourtPath){
        Reader<<P.X<<P.Y<<P.Z;
        if(Reader.IsError()||P.ContainsNaN())return false;
    }
    for(int32 I=0;I<Players;I++){
        FPortGuest& G=Visitors.AddDefaulted_GetRef();
        Reader<<G.Look<<G.Color<<G.Phase<<G.X<<G.Floor<<G.Z<<G.Heading;
        if(Reader.IsError()||!GuestLooks.IsValidIndex(G.Look)||!(G.Phase>=0.f&&G.Phase<1.f))return false;
        G.Slot=FString::Printf(TEXT("court_%d"),I);
        G.Period=CourtPeriod;
        const int32 Samples=GuestLooks[G.Look].UV.Num()*Components*PracticeKeys;
        if(Reader.TotalSize()-Reader.Tell()<2*Samples)return false;
        G.Practice.SetNumUninitialized(Samples);
        Reader.Serialize(G.Practice.GetData(),2*Samples);
    }
    if(Reader.IsError()||Reader.Tell()!=Reader.TotalSize())return false;
    GuestTables.SetNum(GuestLooks.Num());
    int32 Tables=0;
    if(!FParse::Param(FCommandLine::Get(),TEXT("PortCpuCrowd"))){
        for(int32 I=0;I<GuestLooks.Num();I++){
            GuestTables[I]=MotionTable(GuestLooks[I]);
            if(GuestTables[I])++Tables;
        }
    }
    UE_LOG(LogTemp,Display,TEXT("Port Sol crowd %d GPU tables, %d visitors"),Tables,Visitors.Num());
    return true;
}

void APortPawn::ShowPromenade(double Time,bool bPrime)
{
    using namespace PortPromenade;
    if(SpanTraffic)SpanTraffic->SetScalarParameterValue(TEXT("StrandTime"),float(Time));
    if(OfficeActivity)OfficeActivity->SetScalarParameterValue(TEXT("StrandTime"),float(Time));
    if(OfficeDetail)OfficeDetail->SetScalarParameterValue(TEXT("StrandTime"),float(Time));
    if(SeaFinish)SeaFinish->SetScalarParameterValue(TEXT("StrandTime"),float(Time));
    if(ConcertBeams&&LightingPreset>0)ConcertBeams->SetScalarParameterValue(TEXT("StrandTime"),float(Time));
    if(CourtBall&&!CourtPath.IsEmpty()){
        const double Cursor=FMath::Frac(Time/CourtPeriod)*CourtPath.Num();
        const int32 Frame=FMath::Clamp(int32(Cursor),0,CourtPath.Num()-1);
        const FVector3f At=FMath::Lerp(CourtPath[Frame],CourtPath[(Frame+1)%CourtPath.Num()],float(Cursor-Frame));
        CourtBall->SetWorldLocationAndRotation(FVector(At),FRotator(0.,0.,360.*FMath::Frac(Time)));
    }
    if(ExcursionBoat){
        const double Bearing=.115*(Time-15.)-.59;
        const FVector BoatPosition(-1371.-67.*FMath::Sin(Bearing),12.-67.*FMath::Cos(Bearing),-.32+.071*FMath::Sin(2.3*Time));
        ExcursionBoat->SetWorldLocationAndRotation(BoatPosition*100.,FRotator(0.,-FMath::RadiansToDegrees(Bearing),0.));
    }
    for(auto& Loop:WalkLoops)Loop.Cuts.Reset();
    if(!bPrime&&Snapshot.IsValid()&&ReviewIndex<0){
        for(const auto& Value:Snapshot->GetArrayField(TEXT("people"))){
            const auto& P=Value->AsObject();
            if(P->GetIntegerField(TEXT("car"))>=0||P->GetIntegerField(TEXT("down")))continue;
            const bool Local=P->GetIntegerField(TEXT("id"))==Self;
            const double Height=Local?Centre.Z*.01:P->GetNumberField(TEXT("y"));
            if(Height>1.55||Height<-.6)continue;
            const FVector2D Foot=Local?FVector2D(Centre.Y,-Centre.X)*.01:
                FVector2D(P->GetNumberField(TEXT("x")),P->GetNumberField(TEXT("z")));
            for(auto& Loop:WalkLoops)MakeRoom(Loop,Foot);
        }
        for(auto& Loop:WalkLoops)if(Loop.bPlaza&&Loop.Cuts.Num()>1)KeepTogether(Loop);
    }
    const FVector Forward=View.Vector();
    // All body and sole contacts share one small transparent mesh. These
    // are soft ambient occlusion beneath the guests, separate from sunlight.
    const bool StartContacts=!GuestContacts;
    FPortSection Shadow;
    TArray<FColor> Alpha;
    Shadow.Points.Reserve(12*Visitors.Num());
    Shadow.UVs.Reserve(12*Visitors.Num());
    Alpha.Reserve(12*Visitors.Num());
    auto AppendFootShadow=[&](FVector P,const FVector& U,const FVector& V,uint8 Strength){
        const int32 Id=Shadow.Points.Num();
        if(StartContacts)Shadow.Indices.Append({Id,Id+1,Id+2,Id,Id+2,Id+3});
        Shadow.Points.Append({P-U-V,P+U-V,P+U+V,P-U+V});
        Shadow.UVs.Append({FVector2D(0,0),FVector2D(1,0),FVector2D(1,1),FVector2D(0,1)});
        for(int32 J=0;J<4;J++)Alpha.Emplace(Strength,0,0,255);
    };
    for(int32 GuestIndex=0;GuestIndex<Visitors.Num();++GuestIndex){
        auto& G=Visitors[GuestIndex];
        const bool Walking=G.Route>=0,Seated=G.Route==-3;
        double X=G.X,Z=G.Z,Heading=G.Heading,Phase=G.Phase;
        if(Walking){
            const auto& Loop=WalkLoops[G.Route];
            const double D=Loop.Speed*Time;
            const int32 N=Loop.Samples.Num();
            const double At=FMath::Fmod(G.Offset+D,double(Loop.Length))*N/Loop.Length;
            const int32 J=FMath::Min(N-1,int32(At));
            const FVector4f S=FMath::Lerp(Loop.Samples[J],Loop.Samples[(J+1)%N],float(At-J));
            X=S.X;Z=S.Y;Heading=FMath::Atan2(S.Z,S.W);
            Phase+=D/(1.25*G.Scale);
            if(!bPrime)Steer(Loop,G,Time,X,Z,Heading,Phase);
#if WITH_EDITOR
            if(bReviewStand&&bThird&&ReviewFrame<30&&Time>G.LastSample+.025&&
                FMath::Square(X-Centre.Y*.01)+FMath::Square(Z+Centre.X*.01)<16.){
                G.LastSample=Time;
                UE_LOG(LogTemp,Display,TEXT("Port pedestrian %d %.5f %.5f %.5f %.5f %.5f %.5f %.5f"),
                    GuestIndex,Time,double(S.X),double(S.Y),X,Z,Heading,Phase);
            }
#endif
        }else Phase+=Time/G.Period;

        const FVector Feet(-100.*Z,100.*X,100.*G.Floor);
        const FVector Relative=Feet+FVector(0.,0.,91.)-CameraPos;
        const double Range=Relative.SizeSquared();
        const bool Inside=Seated||(G.Route>=3&&G.Route<=5);
        const bool Hide=Range>FMath::Square(Inside?3900.:10300.)||(Inside&&CameraPos.Z>=900.)||
            Range<FMath::Square(46.)||(Relative|Forward)<-140.;
        const FVector Facing(-FMath::Cos(Heading),FMath::Sin(Heading),0.);
        const FVector Right(Facing.Y,-Facing.X,0.);
        const FVector Ground=Feet+FVector(0.,0.,.68)+Facing*(Seated?42.6:0.);
        AppendFootShadow(Ground,Right*59.,Facing*71.,Hide||bPrime?0:132);
        for(int Side:{-1,1}){
            const double T=FMath::Frac(Phase+(Side==1?.5:0.));
            const double Lift=FMath::Clamp((T-.54)/.46,0.,1.);
            const double Step=Walking?-1.25*(T-.27)+1.25*Lift*Lift*(3.-2.*Lift):
                Seated?.038+Side*(G.Look%2?.048:-.048):Side*(G.Look%2?-.061:.062);
            const double Fade=Walking?1.-.94*FMath::Square(FMath::Sin(PI*Lift)):1.;
            const FVector Sole=Ground+(Facing*(Step+.017)+Right*(Side*(Walking?.087:Seated?.154:.141)))*(100.*G.Scale);
            AppendFootShadow(Sole,Right*16.,Facing*27.,Hide||bPrime?0:uint8((Seated?245.:215.)*Fade));
        }
        if(bPrime&&(!G.Practice.IsEmpty()||!GuestTables.IsValidIndex(G.Look)||!GuestTables[G.Look]))continue;
        if(Hide&&!bPrime){
            G.NextPose=-1.;
            continue;
        }
        Used.Add(G.Slot);
        auto& Mesh=Actors.FindOrAdd(G.Slot);
        const bool Init=!Mesh;
        if(Init){
            Mesh=NewObject<UProceduralMeshComponent>(this);
            Mesh->SetCanEverAffectNavigation(false);
            Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
            Mesh->SetGenerateOverlapEvents(false);
            Mesh->RegisterComponent();
        }
        if(Walking||Init)Mesh->SetWorldTransform(FTransform(
            FRotator(0.,-FMath::RadiansToDegrees(Heading),0.),Feet,FVector(G.Scale)));
        SetSlotVisible(*Mesh,true);
        const bool Playing=!G.Practice.IsEmpty();
        const FPortGuestMesh& Look=GuestLooks[G.Look];
        const int32 N=Look.UV.Num();
        if(bReviewWalk&&Init){++WalkWork.Meshes;WalkWork.Vertices+=N;}
        if(!Playing&&GuestTables.IsValidIndex(G.Look)&&GuestTables[G.Look]){
            // Preserve the full topology, UVs, fabric mask and every key of
            // the CPU animation. Only the two row addresses, interpolation
            // weight and facing change during play. No per-frame mesh upload.
            if(Init){
                PoseVertices.SetNumUninitialized(N);
                PoseNormals.SetNumUninitialized(N);
                for(int32 J=0;J<N;J++){
                    const int16* V=Look.Frames.GetData()+J*Components;
                    PoseVertices[J]=FVector(V[0],V[1],V[2])*.01;
                    PoseNormals[J]=FVector(V[3],V[4],V[5]).GetSafeNormal();
                }
                Mesh->CreateMeshSection(0,PoseVertices,Look.Indices,PoseNormals,Look.UV,Look.Addresses,
                    TArray<FVector2D>(),TArray<FVector2D>(),Look.Cloth,TArray<FProcMeshTangent>(),false);
                Mesh->SetBoundsScale(1.65f);
                const FString Surface=FString::Printf(TEXT("Mapped_promenade%d"),G.Look);
                const FString Color=FString::Printf(TEXT("%06x"),G.Color);
                auto* TemplateMaterial=Tint(Color,Surface,81,1);
                auto* Animated=UMaterialInstanceDynamic::Create(Masters.FindChecked(Surface).Get(),this);
                Animated->CopyParameterOverrides(TemplateMaterial);
                Animated->SetTextureParameterValue(TEXT("PoseTable"),GuestTables[G.Look].Get());
                Palette.Add(G.Slot,Animated);
                Mesh->SetMaterial(0,Animated);
                if(bPrime){SetSlotVisible(*Mesh,false);G.NextPose=-1.;continue;}
            }
            const int32 First=Seated?2*Keys:Walking?Keys:0;
            const int32 Length=Seated?SeatKeys:Keys;
            const double At=FMath::Frac(Phase)*Length;
            const int32 Key=FMath::Clamp(int32(At),0,Length-1);
            const int32 Rows=FMath::DivideAndRoundUp(N,Columns);
            const FLinearColor Cursor(float((First+Key)*Rows),float((First+(Key+1)%Length)*Rows),float(At-Key),0.f);
            const FLinearColor Basis(float(FMath::Cos(Heading))*G.Scale,float(-FMath::Sin(Heading))*G.Scale,G.Scale,0.f);
            auto* Dynamic=Palette.FindChecked(G.Slot).Get();
            Dynamic->SetVectorParameterValue(TEXT("PoseRows"),Cursor);
            Dynamic->SetVectorParameterValue(TEXT("PoseBasis"),Basis);
            Dynamic->SetVectorParameterValue(TEXT("LastPoseRows"),G.NextPose<0.?Cursor:G.PreviousRows);
            Dynamic->SetVectorParameterValue(TEXT("LastPoseBasis"),G.NextPose<0.?Basis:G.PreviousBasis);
            G.PreviousRows=Cursor;G.PreviousBasis=Basis;
            G.NextPose=Time;
            continue;
        }
        // Windows and partitions can hide many distant guests. Keep their
        // root transforms current, but defer writing thousands of vertices
        // until the renderer needs the mesh for a view or shadow again.
        const bool Deferred=!Init&&Range>FMath::Square(1100.)&&!Mesh->WasRecentlyRendered(.22f);
        if(!Init&&Time<G.NextPose&&G.NextPose-Time<.2&&(Deferred||!G.bOffscreenPose))continue;
        G.bOffscreenPose=Deferred;
        const double Rate=Range<FMath::Square(2300.)?45.:Range<FMath::Square(4200.)?28.:15.;
        // The visitors used to share a deadline after spawning together.
        // Distribute uploads across the period at each original sample rate.
        // Sample the real walk clock below so this never offsets animation.
        const double Hz=Deferred?8.:(Walking||Playing)?Rate:FMath::Min(22.,Rate);
        const double Offset=FMath::Frac(.61803398875*(1+GuestIndex));
        const double Deadline=(FMath::FloorToDouble(Time*Hz+Offset)+1.-Offset)/Hz;
        G.NextPose=(!Deferred&&Range<FMath::Square(1200.))?Time:Deadline;
        const int32 FrameCount=Playing?PracticeKeys:Seated?SeatKeys:Keys;
        const double Sample=FMath::Frac(Phase)*FrameCount;
        const int32 Number=int32(Sample);
        const double Weight=Sample-Number;
        const int16* Base=Playing?G.Practice.GetData():Look.Frames.GetData()+(Seated?Keys*2:Walking?Keys:0)*N*Components;
        const int16* A=Base+Number*N*Components;
        const int16* B=Base+((Number+1)%FrameCount)*N*Components;
        PoseVertices.SetNumUninitialized(N);
        PoseNormals.SetNumUninitialized(N);
        for(int32 J=0;J<N;J++,A+=Components,B+=Components){
            auto Mix=[A,B,Weight](int32 I){return A[I]+(B[I]-A[I])*Weight;};
            PoseVertices[J]=FVector(Mix(0),Mix(1),Mix(2))*.01;
            PoseNormals[J]=FVector(Mix(3),Mix(4),Mix(5)).GetSafeNormal();
        }
        if(Init){
            Mesh->CreateMeshSection(0,PoseVertices,Look.Indices,PoseNormals,Look.UV,
                Look.Cloth,TArray<FProcMeshTangent>(),false);
            Mesh->SetMaterial(0,Tint(FString::Printf(TEXT("%06x"),G.Color),
                FString::Printf(TEXT("Mapped_promenade%d"),G.Look),81,1));
        }else{
            Mesh->UpdateMeshSection(0,PoseVertices,PoseNormals,Look.UV,Look.Cloth,TArray<FProcMeshTangent>());
        }
    }
    if(StartContacts){
        GuestContacts=NewObject<UProceduralMeshComponent>(this);
        GuestContacts->SetCanEverAffectNavigation(false);
        GuestContacts->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        GuestContacts->SetGenerateOverlapEvents(false);
        GuestContacts->SetHiddenInSceneCapture(true);
        GuestContacts->SetCastShadow(false);
        GuestContacts->CreateMeshSection(0,Shadow.Points,Shadow.Indices,Shadow.Normals,
            Shadow.UVs,Alpha,Shadow.Tangents,false);
        GuestContacts->SetMaterial(0,Tint(TEXT("000000"),TEXT("FootContact")));
        GuestContacts->RegisterComponent();
    }else GuestContacts->UpdateMeshSection(0,Shadow.Points,Shadow.Normals,Shadow.UVs,Alpha,Shadow.Tangents);
}
