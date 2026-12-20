#include "PortPawn.h"
#include "Materials/MaterialInstanceDynamic.h"

namespace PortCharge
{
    // Resolve the limb endpoints in the bind pose once. Only consider vertices
    // referenced by triangles because the first-person mesh hides the torso.
    TArray<FIntPoint> Anchors(const FPortSection& Base,const FString& Model)
    {
        auto Closest=[&Base](const FVector& Target){
            double Best=1.e12;
            int32 Index=INDEX_NONE;
            for(int32 I:Base.Indices){
                const double D=FVector::DistSquared(Target,Base.Points[I]);
                if(D<Best){Best=D;Index=I;}
            }
            return Index;
        };
        TArray<FIntPoint> Pairs;
        auto Link=[&](const FVector& A,const FVector& B){
            const int32 Head=Closest(A),Tail=Closest(B);
            if(Head!=Tail)Pairs.Emplace(Head,Tail);
        };
        if(Model==TEXT("hands")||Model.StartsWith(TEXT("Sleeve"))){
            Link(FVector(-27,22,-22),FVector(-4,5,-9));
            Link(FVector(-5,-27,-18),FVector(21,-6,-7));
        }else{
            const bool Riding=Model==TEXT("rider");
            for(int32 Side:{-1,1}){
                Link(FVector(-5,Side*27,144),Riding?FVector(39,Side*29,108):
                    Side>0?FVector(20,21,128):FVector(38,5,131));
                Link(FVector(-8,Side*18,87),Riding?FVector(-7,Side*28,34):FVector(-5,Side*13,15));
            }
            Link(FVector(-8,21,149),FVector(-6,-21,149));
        }
        return Pairs;
    }
}

void APortPawn::ChargeSkin(const FString& Slot,int32 PlayerId,double Time)
{
    const bool Active=ChargedPlayers.Contains(PlayerId);
    if(!Active&&!ChargedSlots.Contains(Slot))return;
    const FString Model=ModelKeys.FindRef(Slot);
    const auto* Base=Models.Find(Model);
    if(!Base||Base->IsEmpty()||!Actors.Contains(Slot))return;
    auto* Body=Actors[Slot].Get();
    if(Active!=ChargedSlots.Contains(Slot)){
        // Each actor switches its material pointer. The plain material instance
        // stays unchanged for all other players using this same skin.
        for(int32 I=0;I<Base->Num();I++){
            const FPortSection& Sec=(*Base)[I];
            if(Sleeves.Contains(Model)){
                auto* Material=Tint(Sec.Color,Sec.Surface,Active?72:73,0);
                Material->SetScalarParameterValue(TEXT("LiveCharge"),Active?1.f:0.f);
                Body->SetMaterial(I,Material);
                continue;
            }
            const FString Surface=Active?FString(TEXT("Electrified")):Sec.Surface;
            Body->SetMaterial(I,Tint(Sec.Color,Surface,73,0));
        }
        if(Active)ChargedSlots.Add(Slot);
        else ChargedSlots.Remove(Slot);
    }
    if(!Active||FVector::DistSquared(Body->GetComponentLocation(),CameraPos)>FMath::Square(5400.))return;
    const auto* Section=Body->GetProcMeshSection(0);
    if(!Section)return;
    const auto& Live=Section->ProcVertexBuffer;
    if(!ChargeAnchors.Contains(Model))ChargeAnchors.Add(Model,PortCharge::Anchors((*Base)[0],Model));
    const auto& Paths=ChargeAnchors[Model];
    if(Paths.IsEmpty())return;

    // The ribbons live in mesh-local space and follow the current blended pose,
    // including jumps, flinches and reloads. They have no particle lifetime.
    const bool Hands=Slot==TEXT("forearms");
    const FVector Eye=Body->GetComponentTransform().InverseTransformPosition(CameraPos);
    const int32 Frame=int32(Time*17.);
    FRandomStream Noise(int32(uint32(PlayerId)*2719u+uint32(Frame)*71u));
    constexpr int32 Steps=7;
    TArray<FVector> RibbonVertices,Normals;
    TArray<int32> Indices;
    RibbonVertices.Reserve(Paths.Num()*Steps*4);
    Normals.Reserve(Paths.Num()*Steps*4);
    Indices.Reserve(Paths.Num()*Steps*6);
    for(const FIntPoint& Link:Paths){
        if(!Live.IsValidIndex(Link.X)||!Live.IsValidIndex(Link.Y))return;
        const auto& V0=Live[Link.X];
        const auto& V1=Live[Link.Y];
        const FVector Start=V0.Position+V0.Normal*(Hands?.5:1.5);
        const FVector End=V1.Position+V1.Normal*(Hands?.5:1.5);
        const FVector Outward=FVector(.15,Start.Y>0.?1.:-1.,.15);
        const double Radius=FMath::Min(Hands?4.:14.,FVector::Dist(Start,End)*.28);
        const double HalfWidth=Hands?.17:.58;
        FVector P=Start;
        for(int32 I=1;I<=Steps;I++){
            const double Alpha=double(I)/Steps;
            FVector Q=FMath::Lerp(Start,End,Alpha);
            if(I<Steps){
                const FVector Jitter(Noise.FRandRange(-.75f,.75f),Noise.FRandRange(-.62f,.62f),Noise.FRandRange(-.69f,.69f));
                Q+=(Outward+Jitter)*(Radius*FMath::Sin(PI*Alpha));
            }
            const FVector Face=(Eye-(P+Q)*.5).GetSafeNormal();
            const FVector Side=FVector::CrossProduct(Face,Q-P).GetSafeNormal()*HalfWidth;
            const int32 K=RibbonVertices.Num();
            RibbonVertices.Add(P-Side);RibbonVertices.Add(P+Side);RibbonVertices.Add(Q+Side);RibbonVertices.Add(Q-Side);
            for(int32 N=0;N<4;N++)Normals.Add(Face);
            Indices.Add(K);Indices.Add(K+1);Indices.Add(K+2);
            Indices.Add(K);Indices.Add(K+2);Indices.Add(K+3);
            P=Q;
        }
    }
    auto& Ribbon=ChargeRibbons.FindOrAdd(Slot);
    if(!Ribbon){
        Ribbon=NewObject<UProceduralMeshComponent>(this);
        Ribbon->SetupAttachment(Body);
        Ribbon->SetCanEverAffectNavigation(false);
        Ribbon->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Ribbon->SetGenerateOverlapEvents(false);
        Ribbon->SetCastShadow(false);
        Ribbon->RegisterComponent();
        Ribbon->CreateMeshSection(0,RibbonVertices,Indices,Normals,TArray<FVector2D>(),TArray<FColor>(),TArray<FProcMeshTangent>(),false);
        Ribbon->SetMaterial(0,Tint(TEXT("74ecff"),TEXT("Glow")));
    }else{
        Ribbon->UpdateMeshSection(0,RibbonVertices,Normals,TArray<FVector2D>(),TArray<FColor>(),TArray<FProcMeshTangent>());
    }
    VisibleRibbons.Add(Slot);
}
