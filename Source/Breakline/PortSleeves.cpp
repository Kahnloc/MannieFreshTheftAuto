#include "PortPawn.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/MemoryReader.h"

namespace PortSleeves
{
    constexpr int32 Joints=14,Steps=5,RowCount=Joints*3;
    FString Key(int32 Look){return FString::Printf(TEXT("Sleeve%d"),Look);}
    double Apply(const FVector4& R,const FVector4& P){
        return R.X*P.X+R.Y*P.Y+R.Z*P.Z+R.W;
    }

    // The sleeve bake stores independent affine joint rows in weapon
    // space. Rotate each arm around its wrist without changing the hand
    // transform, forearm length or the mesh's attachment to the grip.
    void Brace(FVector4* Rows,int32 Wrist,const FVector& TowardHand,double Weight)
    {
        const double Side=Wrist==10?1.:-1.;
        auto Joint=[Rows](int32 Index,const FVector4& Bind){
            const FVector4* M=Rows+Index*3;
            return FVector(Apply(M[0],Bind),Apply(M[1],Bind),Apply(M[2],Bind));
        };
        const FVector Pivot=Joint(Wrist,FVector4(Side*.731,1.407,-.05,1.));
        const FVector Elbow=Joint(Wrist-1,FVector4(Side*.49,1.43,-.079,1.));
        const FQuat Swing=FQuat::FindBetweenNormals((Pivot-Elbow).GetSafeNormal(),TowardHand.GetSafeNormal());
        const FQuat Bend=FQuat::Slerp(FQuat::Identity,Swing,Weight);
        for(int32 I=Wrist-2;I<Wrist;I++){
            FVector4* M=Rows+3*I;
            for(int32 K=0;K<4;K++){
                FVector V(M[0][K],M[1][K],M[2][K]);
                V=K==3?Pivot+Bend.RotateVector(V-Pivot):Bend.RotateVector(V);
                for(int32 Axis=0;Axis<3;Axis++)M[Axis][K]=V[Axis];
            }
        }
    }
}

// Fit geometry only once per costume. The joint rows are common to all six
// meshes. Bind coordinates are deliberately independent of the animated UVs.
bool APortPawn::LoadSleeves()
{
    using namespace PortSleeves;
    TArray<uint8> Raw;
    if(!FFileHelper::LoadFileToArray(Raw,*(FPaths::ProjectContentDir()/TEXT("City/Sleeves.bin"))))return false;
    FMemoryReader File(Raw);
    int32 Magic=0,Looks=0,Keys=0,Bones=0;
    File<<Magic<<Looks<<SleeveSlots<<Keys<<Bones;
    if(Magic!=0x31564c53||Looks!=6||Keys!=Steps||Bones!=Joints||
        SleeveSlots!=Data->GetArrayField(TEXT("gear")).Num()+1)return false;
    Sleeves.Reset();
    for(int32 Look=0;Look<Looks;Look++){
        int32 Count=0,Elements=0;
        File<<Count<<Elements;
        if(Count<1||Count>65535||Elements<3||Elements>400000||Elements%3||
           File.TotalSize()-File.Tell()<Count*60+Elements*4)return false;
        const FString Model=Key(Look);
        auto& Fabric=Sleeves.Add(Model);
        auto& Sections=Models.FindOrAdd(Model);
        Sections.Reset();
        auto& Sec=Sections.AddDefaulted_GetRef();
        Sec.Surface=Model;Sec.Color=TEXT("ffffff");
        Sec.Points.SetNumUninitialized(Count);
        Sec.UVs.Reserve(Count);Sec.Pigment.Reserve(Count);
        Fabric.WristUV.Reserve(Count);Fabric.ClothUV.Reserve(Count);
        Fabric.Vertices.Reserve(Count);
        TMultiMap<FVector,int32> Roots;
        for(int32 I=0;I<Count;I++){
            float V[15]{};
            File.Serialize(V,sizeof(V));
            for(float Value:V)if(!FMath::IsFinite(Value))return false;
            FPortSleevePoint& P=Fabric.Vertices.AddDefaulted_GetRef();
            P.Bind=FVector4(V[0],V[1],V[2],1.);
            double Sum=0;
            for(int32 K=0;K<4;K++){
                if(V[K+7]<0||V[K+7]>=Joints||V[K+11]<0||V[K+11]>1)return false;
                P.Joints[K]=int32(V[K+7])*3;P.Weights[K]=V[K+11];Sum+=P.Weights[K];
            }
            if(FMath::Abs(Sum-1.)>.001)return false;
            // Match cameraSleeves once at load. Do not connect different
            // materials or skin bindings when textures split at a seam.
            const FVector At(V[0],V[1],V[2]);
            int32 Parent=INDEX_NONE;
            for(auto It=Roots.CreateConstKeyIterator(At);It;++It){
                const int32 Index=It.Value();
                if(Sec.Pigment[Index].R!=FMath::RoundToInt(V[5]*255.f))continue;
                const FPortSleevePoint& Root=Fabric.Vertices[Index];
                int32 K=0;
                while(K<4&&Root.Joints[K]==P.Joints[K]&&Root.Weights[K]==P.Weights[K])K++;
                if(K==4){Parent=Index;break;}
            }
            if(Parent==INDEX_NONE)Roots.Add(At,I);
            else Fabric.NormalPairs.Emplace(Parent,I);
            Sec.UVs.Emplace(V[3],V[4]);
            Fabric.WristUV.Emplace(FMath::Abs(V[0])-.731,V[2]+.05);
            Fabric.ClothUV.Emplace(V[1]-1.407,V[6]);
            Sec.Pigment.Emplace(uint8(FMath::Clamp(FMath::RoundToInt(V[5]*255.f),0,255)),0,0,255);
        }
        Sec.Indices.SetNumUninitialized(Elements);
        File.Serialize(Sec.Indices.GetData(),Elements*sizeof(int32));
        for(int32 Id:Sec.Indices)if(!Sec.Points.IsValidIndex(Id))return false;
    }
    const int32 NumRows=SleeveSlots*Steps*2*RowCount;
    if(File.TotalSize()-File.Tell()!=NumRows*16)return false;
    SleeveRows.Reset(NumRows);
    for(int32 I=0;I<NumRows;I++){
        float V[4]{};
        File.Serialize(V,sizeof(V));
        for(float Value:V)if(!FMath::IsFinite(Value))return false;
        SleeveRows.Emplace(V[0],V[1],V[2],V[3]);
    }
    LastHandPose=-1;
    return !File.IsError()&&File.AtEnd();
}

void APortPawn::DrawSleeves(int32 Look,int32 Slot,double Stage,double Focus,const FVector& Origin,const FRotator& Facing)
{
    using namespace PortSleeves;
    if(Slot<0||Slot>=SleeveSlots)return;
    Look=FMath::Clamp(Look,0,5);
    const FString Model=Key(Look),Part=TEXT("forearms");
    const auto& Fabric=Sleeves.FindChecked(Model);
    auto& Sec=Models.FindChecked(Model)[0];
    const int32 Phase=FMath::Clamp(FMath::RoundToInt(Stage*64.),0,64);
    const int32 Zoom=FMath::Clamp(FMath::RoundToInt(Focus*32.),0,32);
    const bool Braced=Slot==3&&BreakerLift>0.;
    const int32 PoseId=Braced?-1:((Look*SleeveSlots+Slot)*65+Phase)*33+Zoom;
    if(Braced||PoseId!=LastHandPose||!GripShift.Equals(LastGripShift,.005)){
        LastGripShift=GripShift;
        // The ordinary walk only changes the root transform. Interpolate
        // the small joint palette before applying weights to the close mesh.
        const double Sample=Phase*(Steps-1)/64.;
        const int32 Frame=FMath::Min(Steps-2,FMath::FloorToInt(Sample));
        const int32 Offset=(Slot*Steps+Frame)*2*RowCount;
        FVector4 Rows[RowCount];
        for(int32 J=0;J<RowCount;J++){
            const FVector4* P=SleeveRows.GetData()+Offset+J;
            const FVector4 A=P[0]+(P[RowCount]-P[0])*(Zoom/32.);
            const FVector4 B=P[2*RowCount]+(P[3*RowCount]-P[2*RowCount])*(Zoom/32.);
            Rows[J]=A+(B-A)*(Sample-Frame);
            // Rows are already in the gun's local centimetres. Only the
            // support chain follows the magazine, with less elbow travel.
            const int32 Joint=J/3;
            if(Slot==1&&Joint>=8&&Joint<=10)Rows[J].W+=GripShift[J%3]*(Joint==8?.48:1.);
            if(Slot==6&&Joint>=8&&Joint<=10)Rows[J].W+=GripShift[J%3];
        }
        if(Braced){
            const FQuat ToWeapon=Facing.Quaternion().Inverse()*View.Quaternion();
            Brace(Rows,4,ToWeapon.RotateVector(FVector(.54,-.43,.73)),BreakerLift);
            const FVector Support=FMath::Lerp(FVector(.72,.25,.655),FVector(.52,.35,.777),BreakerLift);
            Brace(Rows,10,ToWeapon.RotateVector(Support),1.-FMath::Square(FMath::Square(1.-BreakerLift)));
        }
        for(int32 I=0;I<Fabric.Vertices.Num();I++){
            const auto& P=Fabric.Vertices[I];
            FVector Pos=FVector::ZeroVector;
            for(int32 K=0;K<4;K++){
                if(P.Weights[K]<=0)continue;
                const FVector4* Bone=Rows+P.Joints[K];
                Pos+=FVector(Apply(Bone[0],P.Bind),Apply(Bone[1],P.Bind),Apply(Bone[2],P.Bind))*P.Weights[K];
            }
            Sec.Points[I]=Pos;
        }
        Sec.BuildBasis(Fabric.NormalPairs);
        if(ModelKeys.FindRef(Part)==Model&&Actors.Contains(Part)){
            Actors[Part]->UpdateMeshSection(0,Sec.Points,Sec.Normals,Sec.UVs,Fabric.WristUV,Fabric.ClothUV,
                TArray<FVector2D>(),Sec.Pigment,Sec.Tangents);
        }
        LastHandPose=PoseId;
    }
    Show(Part,Model,Origin,Facing);
}
