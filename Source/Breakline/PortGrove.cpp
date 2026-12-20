#include "PortPawn.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "MeshDescription.h"
#include "StaticMeshAttributes.h"
#include "StaticMeshResources.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/MemoryReader.h"

namespace PortGrove
{
    // Build one transient mesh per species. All trees use GPU instances. Far
    // views sample the same tree from the two orthogonal atlas directions.
    struct FLevel
    {
        FMeshDescription Geometry;
        FStaticMeshAttributes Attr;
        FLevel():Attr(Geometry){
            Attr.Register();
            Attr.GetVertexInstanceUVs().SetNumChannels(1);
        }
        FPolygonGroupID Section(FName Tag){
            const FPolygonGroupID Id=Geometry.CreatePolygonGroup();
            Attr.GetPolygonGroupMaterialSlotNames()[Id]=Tag;
            return Id;
        }
        FVertexInstanceID Add(const FVector3f& P,const FVector3f& N,const FVector2f& UV,const FVector4f& Tint){
            const FVertexID Id=Geometry.CreateVertex();
            Attr.GetVertexPositions()[Id]=P;
            const auto V=Geometry.CreateVertexInstance(Id);
            const FVector3f Axis=FMath::Abs(N.Z)>.9f?FVector3f(1,0,0):FVector3f(0,0,1);
            Attr.GetVertexInstanceNormals()[V]=N;
            Attr.GetVertexInstanceTangents()[V]=FVector3f::CrossProduct(Axis,N).GetSafeNormal();
            Attr.GetVertexInstanceBinormalSigns()[V]=1.f;
            Attr.GetVertexInstanceColors()[V]=Tint;
            Attr.GetVertexInstanceUVs().Set(V,0,UV);
            return V;
        }
        bool Read(FMemoryReader& Reader,FName Tag){
            const auto Part=Section(Tag);
            int32 Count,Elements;
            Reader<<Count<<Elements;
            if(Reader.IsError()||Count<1||Count>100000||Elements<=0||Elements>300000||Elements%3||
               Reader.TotalSize()-Reader.Tell()<36LL*Count+Elements*4LL)return false;
            TArray<FVertexInstanceID> Ids;
            Ids.Reserve(Count);
            Geometry.ReserveNewVertices(Count);
            Geometry.ReserveNewVertexInstances(Count);
            Geometry.ReserveNewTriangles(Elements/3);
            for(int32 I=0;I<Count;I++){
                float V[8];
                uint32 C;
                Reader.Serialize(V,32);Reader<<C;
                for(float F:V)if(!FMath::IsFinite(F))return false;
                const FVector3f Normal=FVector3f(V[3],V[4],V[5]).GetSafeNormal();
                if(Normal.IsNearlyZero())return false;
                Ids.Add(Add(FVector3f(V[0],V[1],V[2]),Normal,FVector2f(V[6],V[7]),
                    FVector4f(((C>>16)&255)/255.f,((C>>8)&255)/255.f,(C&255)/255.f,1.f)));
            }
            for(int32 I=0;I<Elements;I+=3){
                int32 A,B,C;
                Reader<<A<<B<<C;
                if(!Ids.IsValidIndex(A)||!Ids.IsValidIndex(B)||!Ids.IsValidIndex(C)||A==B||B==C||A==C)return false;
                const FVertexInstanceID Tri[]={Ids[A],Ids[B],Ids[C]};
                Geometry.CreateTriangle(Part,Tri);
            }
            return !Reader.IsError();
        }
        void Cards(int32 Species,FName Tag){
            auto Id=Section(Tag);
            for(int32 View=0;View<2;View++){
                FVertexInstanceID Corners[4];
                for(int32 K=0;K<4;K++){
                    const float U=float(K%2),V=float(K/2),Offset=(U-.5f)*1100.f;
                    const FVector3f P(View?Offset:0.f,View?0.f:Offset,1070.f-V*1100.f);
                    const FVector3f N=View?FVector3f(0,1,0):FVector3f(-1,0,0);
                    Corners[K]=Add(P,N,FVector2f(.5f*(View+U),.5f*(Species+V)),FVector4f(1,1,1,1));
                }
                const FVertexInstanceID T0[]={Corners[0],Corners[2],Corners[1]},T1[]={Corners[1],Corners[2],Corners[3]};
                Geometry.CreateTriangle(Id,T0);Geometry.CreateTriangle(Id,T1);
            }
        }
    };
}

bool APortPawn::BuildGrove()
{
    TArray<uint8> Bytes;
    if(!FFileHelper::LoadFileToArray(Bytes,*(FPaths::ProjectContentDir()/TEXT("City/Grove.bin"))))return false;
    FMemoryReader Reader(Bytes);
    uint32 Magic;
    Reader<<Magic;
    if(Magic!=0x33475350||!Data->HasField(TEXT("planting")))return false;
    UStaticMesh* Trees[4];
    for(int32 Kind=0;Kind<2;Kind++){
        UStaticMesh* Asset=Trees[Kind]=NewObject<UStaticMesh>(GetTransientPackage(),NAME_None,RF_Transient);
        PortGrove::FLevel Close,Far;
        const FName Stem(Kind?TEXT("OakBark"):TEXT("PalmBark"));
        const FName Crown(Kind?TEXT("Broadleaf"):TEXT("Fronds"));
        const FName Card(TEXT("GroveCard"));
        // Preserve the vertex-painted variation along the ribs. In the
        // native sunlight the upper palm leaves were bleaching to lime.
        for(const FName& Tag:{Stem,Crown,Card}){
            const TCHAR* Hue=Kind?TEXT("ffffff"):Tag==Crown?TEXT("8c9da3"):Tag==Stem?TEXT("c4b79f"):TEXT("bcc5cd");
            Asset->GetStaticMaterials().Emplace(Tint(Hue,Tag.ToString()),Tag);
        }
        if(!Close.Read(Reader,Stem)||!Close.Read(Reader,Crown))return false;
        Far.Cards(Kind,Card);
        UStaticMesh::FBuildMeshDescriptionsParams Options;
        Options.bFastBuild=true;
        Options.bBuildSimpleCollision=false;
        Options.bCommitMeshDescription=false;
        Options.bMarkPackageDirty=false;
        if(!Asset->BuildFromMeshDescriptions({&Close.Geometry,&Far.Geometry},Options))return false;
        // The far LOD's only section is section zero, but its material is
        // slot two. The fast build may otherwise bind the opaque trunk.
        auto& Distant=Asset->GetRenderData()->LODResources[1].Sections;
        if(Distant.Num()!=1)return false;
        UE_LOG(LogTemp,Display,TEXT("Port Sol tree %d far material slot %d, card slot 2"),Kind,Distant[0].MaterialIndex);
        Distant[0].MaterialIndex=2;
#if WITH_EDITOR
        auto Info=Asset->GetSectionInfoMap().Get(1,0);
        Info.MaterialIndex=2;
        Asset->GetSectionInfoMap().Set(1,0,Info);
#endif
        Asset->GetRenderData()->ScreenSize[1].Default=.061f;
    }
    // The low profile of the planting would disappear when seen from above
    // on upright cards. Keep the bent silhouette with fewer leaf segments.
    for(int32 Kind=2;Kind<4;Kind++){
        UStaticMesh* Asset=Trees[Kind]=NewObject<UStaticMesh>(GetTransientPackage(),NAME_None,RF_Transient);
        PortGrove::FLevel Close,Far;
        const FName Blade(TEXT("GardenBlade")),Sprig(TEXT("GardenSprig"));
        for(const FName& Tag:{Blade,Sprig}){
            Asset->GetStaticMaterials().Emplace(Tint(TEXT("ffffff"),Tag.ToString()),Tag);
        }
        for(PortGrove::FLevel* Level:{&Close,&Far}){
            if(!Level->Read(Reader,Blade)||!Level->Read(Reader,Sprig))return false;
        }
        UStaticMesh::FBuildMeshDescriptionsParams Options;
        Options.bFastBuild=true;
        Options.bBuildSimpleCollision=false;
        Options.bCommitMeshDescription=false;
        Options.bMarkPackageDirty=false;
        if(!Asset->BuildFromMeshDescriptions({&Close.Geometry,&Far.Geometry},Options))return false;
        Asset->GetRenderData()->ScreenSize[1].Default=.039f;
    }
    if(Reader.IsError()||Reader.Tell()!=Reader.TotalSize())return false;
    TArray<FTransform> Locations[4];
    for(const auto& Val:Data->GetArrayField(TEXT("planting"))){
        const auto& B=Val->AsArray();
        if(B.Num()!=6)return false;
        const FString Species=B[0]->AsString();
        const int32 Slot=Species==TEXT("palm")?0:Species==TEXT("oak")?1:Species==TEXT("border")?2:INDEX_NONE;
        if(Slot==INDEX_NONE||B[5]->AsNumber()<=0.)return false;
        Locations[Slot].Emplace(FRotator(0,-FMath::RadiansToDegrees(B[4]->AsNumber()),0),
            FVector(-B[3]->AsNumber(),B[1]->AsNumber(),B[2]->AsNumber())*100.,FVector(B[5]->AsNumber()));
    }
    Data->RemoveField(TEXT("planting"));
    for(const auto& Val:Data->GetArrayField(TEXT("palms"))){
        const auto& B=Val->AsArray();
        Locations[0].Emplace(FRotator(0,-FMath::RadiansToDegrees(B[3]->AsNumber()),0),
            FVector(-B[1]->AsNumber(),B[0]->AsNumber(),0)*100.,FVector(B[2]->AsNumber()/9.));
    }
    if(Data->HasField(TEXT("coast")))for(const auto& Val:Data->GetArrayField(TEXT("coast"))){
        const auto& B=Val->AsArray();
        if(B.Num()!=6)return false;
        const int32 Species=B[0]->AsString()==TEXT("palm")?0:1;
        Locations[Species].Emplace(FRotator(0,-FMath::RadiansToDegrees(B[4]->AsNumber()),0),
            FVector(-B[3]->AsNumber(),B[1]->AsNumber(),B[2]->AsNumber())*100.,FVector(B[5]->AsNumber()));
    }
    if(Data->HasField(TEXT("props")))for(const auto& Val:Data->GetArrayField(TEXT("props"))){
        const auto& B=Val->AsArray();
        if(B.Num()>=6&&(B[0]->AsString()==TEXT("oak")||B[0]->AsString()==TEXT("pink"))){
            Locations[B[0]->AsString()==TEXT("oak")?1:3].Emplace(FRotator(0,-FMath::RadiansToDegrees(B[4]->AsNumber()),0),
                FVector(-B[3]->AsNumber(),B[1]->AsNumber(),B[2]->AsNumber())*100.,FVector(B[5]->AsNumber()));
        }
    }
    for(int32 Kind=0;Kind<4;Kind++){
        auto* Group=NewObject<UInstancedStaticMeshComponent>(this);
        Group->SetCanEverAffectNavigation(false);
        Group->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Group->SetGenerateOverlapEvents(false);
        Group->SetStaticMesh(Trees[Kind]);
        Group->SetCullDistances(0,Kind>=2?16000:62000);
        Group->RegisterComponent();
        Group->AddInstances(Locations[Kind],false,true,false);
    }
    UE_LOG(LogTemp,Display,TEXT("Port Sol grove %d palms %d oaks %d perennial clumps %d flowering shrubs"),Locations[0].Num(),Locations[1].Num(),Locations[2].Num(),Locations[3].Num());
    return true;
}
