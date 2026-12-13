#include "PortPawn.h"
#include "PortDamage.h"

// Match the shared scene's box, runner and vehicle proxies in Unreal cm.
// This is a visual estimate of the current snapshot. A moving player or car
// can be elsewhere by the time a travelling Comet reaches that position.
double FPortGuide::BoxDistance(const FVector& Origin,const FVector& Direction,const FBox& Bounds,double Limit)
{
    if(Bounds.ComputeSquaredDistanceToPoint(Origin)>Limit*Limit)return Limit;
    double Entry=0.,Exit=Limit;
    for(int32 Axis=0;Axis<3;Axis++){
        if(FMath::Abs(Direction[Axis])<1.e-9){
            if(Origin[Axis]<Bounds.Min[Axis]||Origin[Axis]>Bounds.Max[Axis])return Limit;
            continue;
        }
        const double A=(Bounds.Min[Axis]-Origin[Axis])/Direction[Axis];
        const double B=(Bounds.Max[Axis]-Origin[Axis])/Direction[Axis];
        Entry=FMath::Max(Entry,FMath::Min(A,B));
        Exit=FMath::Min(Exit,FMath::Max(A,B));
        if(Entry>Exit)return Limit;
    }
    return Entry;
}

double FPortGuide::RunnerDistance(const FVector& Relative,const FVector& Direction,double Height,double Limit)
{
    constexpr double Radius=34.5;
    const double Low=Radius,High=Height-27.-Radius;
    const double RangeSq=Relative.SizeSquared2D();
    if(RangeSq>FMath::Square(Limit+Radius))return Limit;
    const double Projection=Relative.X*Direction.X+Relative.Y*Direction.Y;
    auto SphereDistance=[&](double Z,double R){
        const double V=Relative.Z-Z;
        const double Offset=RangeSq+V*V-R*R;
        if(Offset<=0.)return 0.;
        const double B=Projection+V*Direction.Z;
        const double D=B*B-Offset;
        return B<0.&&D>=0.?FMath::Min(Limit,-B-FMath::Sqrt(D)):Limit;
    };
    double Nearest=FMath::Min(SphereDistance(Low,Radius),SphereDistance(High,Radius));
    const double A=Direction.SizeSquared2D(),C=RangeSq-Radius*Radius;
    const double Disc=Projection*Projection-A*C;
    if(C<=0.&&Relative.Z>=Low&&Relative.Z<=High)return 0.;
    if(Disc>=0.&&A>1.e-9){
        const double T=(-Projection-FMath::Sqrt(Disc))/A;
        const double Z=Relative.Z+Direction.Z*T;
        if(T>=0.&&Z>=Low&&Z<=High)Nearest=FMath::Min(Nearest,T);
    }
    return FMath::Min(Nearest,SphereDistance(Height-19.,19.));
}

void APortPawn::UpdateSight(const FVector& Origin,const FVector& Forward)
{
    Guide.Dots.Reset();Guide.ProjectSight=false;Guide.Contact=false;
    const int32 Kind=Me->GetIntegerField(TEXT("gun"));
    const bool Throwing=Me->HasField(TEXT("preparing"))&&Me->GetBoolField(TEXT("preparing"));
    const bool ArcView=Throwing||(Kind==FPortGuide::Comet&&(Held&128)&&!Me->GetIntegerField(TEXT("load")));
    if((!ArcView&&!bThird)||Me->GetIntegerField(TEXT("down"))||Me->GetIntegerField(TEXT("car"))>=0)return;
    const auto& Gear=Data->GetArrayField(TEXT("gear"))[Kind]->AsArray();
    const double Range=Throwing?9000.:100.*Gear[8]->AsNumber();
    const TCHAR* Source=Throwing?TEXT("frag"):TEXT("comet");
    const auto Spec=Data->HasField(Source)?Data->GetObjectField(Source):TSharedPtr<FJsonObject>();
    const double Padding=Throwing&&Spec.IsValid()&&Spec->HasField(TEXT("radius"))?
        Spec->GetNumberField(TEXT("radius"))*100.:Throwing?9.5:0.;
    const auto& Fleet=Data->GetArrayField(TEXT("fleet"));
    struct FRoadProxy {FVector Origin;FQuat Turn;FBox Bounds;double Radius;};
    struct FRunnerProxy {FVector Feet;double Height;};
    TArray<FRoadProxy> Traffic;
    TArray<FRunnerProxy> Runners;
    TArray<FBox> Cover;
    for(const auto& Pair:Cars){
        const auto& C=Pair.Value;
        if(C->GetIntegerField(TEXT("down")))continue;
        const FVector Anchor(-100.*C->GetNumberField(TEXT("z")),100.*C->GetNumberField(TEXT("x")),0.);
        if(FVector::DistSquared(Origin,Anchor)>FMath::Square(Range+500.))continue;
        const int32 Type=C->GetIntegerField(TEXT("t"));
        if(!Fleet.IsValidIndex(Type))continue;
        const FVector Size=FPortVehicle::SizeCM(Fleet[Type]->AsArray());
        const FVector Corner(.5*Size.X,.5*Size.Y,0.);
        const FBox Local=FBox(-Corner,Size-Corner).ExpandBy(Padding);
        const FQuat Rotation(FVector::UpVector,C->GetNumberField(TEXT("a")));
        Traffic.Add(FRoadProxy{Anchor,Rotation,Local,Local.Max.Size()});
    }
    for(const auto& Value:Snapshot->GetArrayField(TEXT("people"))){
        const auto& P=Value->AsObject();
        if(P->GetIntegerField(TEXT("id"))==Self||P->GetIntegerField(TEXT("down")))continue;
        const int32 Ride=P->GetIntegerField(TEXT("car"));
        if(Ride>=0&&(Throwing||!Cars.Contains(Ride)||Cars[Ride]->GetIntegerField(TEXT("t"))<7))continue;
        const FVector Feet(-100.*P->GetNumberField(TEXT("z")),100.*P->GetNumberField(TEXT("x")),
            Ride>=0?72.:100.*P->GetNumberField(TEXT("y")));
        const double Height=Ride>=0?138.:P->GetBoolField(TEXT("duck"))?112.:182.;
        if(Throwing)Cover.Emplace(Feet-FVector(32.,32.,0.),Feet+FVector(32.,32.,Height));
        else Runners.Add(FRunnerProxy{Feet,Height});
    }
    for(const auto& Value:Snapshot->GetArrayField(TEXT("covers"))){
        const auto& C=Value->AsObject();
        Cover.Emplace(FVector(-C->GetNumberField(TEXT("f")),C->GetNumberField(TEXT("l")),C->GetNumberField(TEXT("b")))*100.,
                      FVector(-C->GetNumberField(TEXT("t")),C->GetNumberField(TEXT("r")),C->GetNumberField(TEXT("h")))*100.);
    }
    auto Clip=[&](const FVector& Start,const FVector& Axis,double Span){
        double Limit=Axis.Z<0.?FMath::Min(Span,FMath::Max(0.,(Padding-Start.Z)/Axis.Z)):Span;
        // Barriers are indexed in 130 m cells with 9 m of shared border.
        const FIntPoint Cell(FMath::FloorToInt(Start.X/13000.),FMath::FloorToInt(Start.Y/13000.));
        auto ClipWorld=[&](const FBox& SourceBox){
            const FBox Box=SourceBox.ExpandBy(Padding);
            if(!Throwing||!Box.IsInside(Start))Limit=FPortGuide::BoxDistance(Start,Axis,Box,Limit);
        };
        if(const auto* Nearby=Barriers.Find(Cell))for(const FBox& Box:*Nearby)ClipWorld(Box);
        for(const FBox& Box:Cover)ClipWorld(Box);
        for(const auto& Runner:Runners)Limit=FPortGuide::RunnerDistance(Start-Runner.Feet,Axis,Runner.Height,Limit);
        for(const auto& Car:Traffic){
            const FVector Offset=Start-Car.Origin;
            if(Offset.SizeSquared()>FMath::Square(Limit+Car.Radius))continue;
            const FVector Local=Car.Turn.UnrotateVector(Offset);
            if(!Throwing||!Car.Bounds.IsInside(Local))
                Limit=FPortGuide::BoxDistance(Local,Car.Turn.UnrotateVector(Axis),Car.Bounds,Limit);
        }
        return Limit;
    };

    if(bThird&&!Throwing){
        Guide.ProjectSight=true;
        double Distance=0.;
        while(Distance<Range){
            const double Span=FMath::Min(800.,Range-Distance);
            const double Hit=Clip(Origin+Forward*Distance,Forward,Span);
            Distance+=Hit;
            if(Hit<Span||Span<.0001)break;
        }
        Guide.Sight=Origin+Forward*Distance;
    }
    if(!ArcView||(!Throwing&&Gear.Num()<12))return;
    const bool Short=Throwing&&Me->GetBoolField(TEXT("underhand"));
    const double Speed=(Spec.IsValid()?Spec->GetNumberField(Short?TEXT("short"):TEXT("speed")):
        Throwing?(Short?5.6:28.):Gear[11]->AsNumber())*100.;
    const double Gravity=(Spec.IsValid()?Spec->GetNumberField(TEXT("gravity")):Throwing?18.:13.5)*100.;
    if(Speed<=0.)return;
    const int32 Duration=Throwing&&Spec.IsValid()?Spec->GetIntegerField(TEXT("life")):150;
    const TCHAR* BiasKey=Short?TEXT("shortBias"):TEXT("pitchBias");
    const double Bias=Throwing&&Spec.IsValid()&&Spec->HasField(BiasKey)?Spec->GetNumberField(BiasKey):0.;
    const double TossPitch=Pitch+Bias*FMath::Cos(Pitch);
    const FVector Direction=Throwing?FRotator(FMath::RadiansToDegrees(TossPitch),FMath::RadiansToDegrees(Yaw),0.).Vector():Forward;
    FVector Position=Origin,Velocity=Direction*Speed;
    for(int32 Frame=1;Frame<=Duration;Frame++){
        const FVector Delta=FPortGuide::Advance(Velocity,Gravity);
        const double Span=Delta.Size();
        const FVector Axis=Delta.GetSafeNormal();
        const double Hit=Clip(Position,Axis,Span+.00001);
        Position+=Axis*FMath::Min(Hit,Span);
        if(Hit<=Span||Frame==Duration){
            Guide.Dots.Add(Position);
            Guide.Contact=Hit<=Span;
            break;
        }
        if(Frame==1||Frame%2==0)Guide.Dots.Add(Position);
    }
}
