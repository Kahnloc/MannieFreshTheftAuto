#include "PortPawn.h"
#include "PortDamage.h"

void FPortSection::BuildBasis(TConstArrayView<FIntPoint> NormalPairs)
{
    Normals.Init(FVector::ZeroVector,Points.Num());
    const bool Mapped=UVs.Num()==Points.Num()&&!UVs.IsEmpty();
    TArray<FVector> TangentU,TangentV;
    if(Mapped){
        TangentU.Init(FVector::ZeroVector,Points.Num());
        TangentV.Init(FVector::ZeroVector,Points.Num());
    }
    for(int32 I=0;I<Indices.Num();I+=3){
        const int32 A=Indices[I],B=Indices[I+1],C=Indices[I+2];
        const FVector AB=Points[B]-Points[A],AC=Points[C]-Points[A];
        const FVector Face=FVector::CrossProduct(AC,AB);
        Normals[A]+=Face;Normals[B]+=Face;Normals[C]+=Face;
        if(!Mapped)continue;
        const FVector2D UVB=UVs[B]-UVs[A],UVC=UVs[C]-UVs[A];
        const double Det=UVB.X*UVC.Y-UVB.Y*UVC.X;
        if(FMath::Abs(Det)<1.e-10)continue;
        const FVector U=(AB*UVC.Y-AC*UVB.Y)/Det;
        const FVector V=(AC*UVB.X-AB*UVC.X)/Det;
        TangentU[A]+=U;TangentU[B]+=U;TangentU[C]+=U;
        TangentV[A]+=V;TangentV[B]+=V;TangentV[C]+=V;
    }
    // Sum the incident face areas at UV boundaries before building
    // independent tangent frames for the two texture islands.
    for(const FIntPoint& Pair:NormalPairs)Normals[Pair.X]+=Normals[Pair.Y];
    for(const FIntPoint& Pair:NormalPairs)Normals[Pair.Y]=Normals[Pair.X];
    Tangents.Reset();
    if(Mapped)Tangents.Reserve(Points.Num());
    for(int32 I=0;I<Points.Num();I++){
        FVector& N=Normals[I];
        if(!N.Normalize())N=FVector::UpVector;
        if(!Mapped)continue;
        FVector Axis=TangentU[I]-N*FVector::DotProduct(TangentU[I],N);
        if(!Axis.Normalize()){
            FVector Other;
            N.FindBestAxisVectors(Axis,Other);
        }
        const bool Flipped=FVector::DotProduct(FVector::CrossProduct(N,Axis),TangentV[I])<0.;
        Tangents.Emplace(Axis,Flipped);
    }
}

void APortPawn::DamageVehicle(const FString& Slot,const FString& Model,
    const TSharedPtr<FJsonObject>& Car,const FVector& Size)
{
    const FPortDamage Damage=FPortDamage::Read(*Car);
    uint32& Applied=DamageState.FindOrAdd(Slot);
    if(Applied==Damage.Stamp)return;
    const auto* Parts=Models.Find(Model);
    if(!Parts||!Actors.Contains(Slot)||Size.GetMin()<=0.)return;
    Applied=Damage.Stamp;
    auto* Body=Actors[Slot].Get();
    for(int32 I=0;I<Parts->Num();I++){
        const FPortSection& Source=(*Parts)[I];
        if(!Applied){
            // Explicit white vertex colours restore an intact car after a
            // respawn or when a pool slot switches to a different vehicle.
            Wear.Init(FColor::White,Source.Points.Num());
            Body->UpdateMeshSection(I,Source.Points,Source.Normals,Source.UVs,Wear,Source.Tangents);
            continue;
        }
        FPortSection Bent=Source;
        Wear.SetNumUninitialized(Source.Points.Num());
        for(int32 J=0;J<Source.Points.Num();J++){
            Damage.Deform(Source.Points[J],Size,Bent.Points[J],Wear[J]);
        }
        Bent.BuildBasis();
        // Retain the same panel correction after the impact. Rotate the
        // newly deformed basis so dents still change both lobes of the coat.
        for(const auto& Patch:Source.PanelRotations){
            const int32 J=Patch.Key;
            Bent.Normals[J]=Patch.Value.RotateVector(Bent.Normals[J]);
            Bent.Tangents[J].TangentX=Patch.Value.RotateVector(Bent.Tangents[J].TangentX);
        }
        Body->UpdateMeshSection(I,Bent.Points,Bent.Normals,Bent.UVs,Wear,Bent.Tangents);
    }
}
