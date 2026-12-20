#include "PortPawn.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/MemoryReader.h"

namespace PortLooks
{
    // Layout shared with Tools/bake-looks.mjs. Each motion sample consists
    // of fourteen independent joint transforms and the carried prop frame.
    constexpr int32 Joints=14,Rows=(Joints+1)*3,Phases=69,Pitches=5;
    FString Key(int32 Id){return FString::Printf(TEXT("Outfit%d"),Id);}
    struct FBasis
    {
        FVector3f X,Y,Z,Origin;
        FORCEINLINE FVector3f Rotate(const FVector3f& P) const{return X*P.X+Y*P.Y+Z*P.Z;}
    };
}

bool APortPawn::LoadLooks()
{
    using namespace PortLooks;
    TArray<uint8> Raw;
    if(!FFileHelper::LoadFileToArray(Raw,*(FPaths::ProjectContentDir()/TEXT("City/Looks.bin"))))return false;
    FMemoryReader File(Raw);
    int32 Magic=0,Count=0,Slots=0,Frames=0,Angles=0,Bones=0;
    float Scale=0;
    File<<Magic<<Count<<Slots<<Frames<<Angles<<Bones<<Scale;
    if(Magic!=0x31545343||Count!=6||Slots!=SleeveSlots||Frames!=Phases||Angles!=Pitches||
       Bones!=Joints||!FMath::IsFinite(Scale)||Scale<.9f||Scale>1.2f)return false;
    OutfitScale=Scale;
    for(int32 Look=0;Look<Count;Look++){
        int32 N=0,Elements=0;
        File<<N<<Elements;
        if(N<1||N>65535||Elements<3||Elements>400000||Elements%3||
           File.TotalSize()-File.Tell()<N*72+Elements*4)return false;
        const FString Model=Key(Look);
        auto& Outfit=Sleeves.Add(Model);
        auto& Sec=Models.FindOrAdd(Model).AddDefaulted_GetRef();
        Sec.Surface=Model;Sec.Color=TEXT("ffffff");
        Sec.Points.Reserve(N);Sec.UVs.Reserve(N);Sec.Pigment.Reserve(N);
        Outfit.WristUV.Reserve(N);Outfit.ClothUV.Reserve(N);Outfit.FullBody.Reserve(N);
        for(int32 I=0;I<N;I++){
            float V[18]{};
            File.Serialize(V,sizeof(V));
            for(float A:V)if(!FMath::IsFinite(A))return false;
            auto& Point=Outfit.FullBody.AddDefaulted_GetRef();
            Point.Point=FVector3f(V[0],V[1],V[2]);Point.Normal=FVector3f(V[3],V[4],V[5]).GetSafeNormal();
            float Total=0;
            for(int32 J=0;J<4;J++){
                const float Weight=V[14+J],Bone=V[10+J];
                if(Bone<0||Bone>=Joints||int32(Bone)!=Bone||Weight<0||Weight>1)return false;
                if(Weight==0)continue;
                const int32 K=Point.Influences++;
                Point.Bones[K]=uint8(Bone);Point.Weights[K]=Weight;Total+=Weight;
            }
            if(FMath::Abs(Total-1.f)>.001f)return false;
            Sec.Points.Add(FVector(Point.Point));Sec.UVs.Emplace(V[6],V[7]);
            // Retain metre-space bind coordinates through the full animation.
            Outfit.WristUV.Emplace(-V[1]*.01,V[0]*.01);
            Outfit.ClothUV.Emplace(V[2]*.01,V[9]);
            // Negative fabric codes are rigidly bound bag surfaces.
            // R retains the garment mask. G identifies strap, shell or tab.
            const int32 Accessory=V[8]<0.f?FMath::RoundToInt(-V[8]):0;
            if(Accessory>3)return false;
            const int32 Cloth=Accessory?200:FMath::Clamp(FMath::RoundToInt(V[8]*255.f),0,255);
            Sec.Pigment.Emplace(uint8(Cloth),uint8(Accessory*85),0,255);
        }
        Sec.Indices.SetNumUninitialized(Elements);
        File.Serialize(Sec.Indices.GetData(),Elements*4);
        for(int32 I:Sec.Indices)if(!Sec.Points.IsValidIndex(I))return false;
        Sec.BuildBasis();
        for(int32 I=0;I<N;I++){
            auto& P=Outfit.FullBody[I];
            if(P.Normal.IsNearlyZero())P.Normal=FVector3f(Sec.Normals[I]);
            P.Tangent=FVector3f(Sec.Tangents[I].TangentX);
        }
    }
    const int32 Size=Slots*Pitches*Phases*Rows;
    if(File.TotalSize()-File.Tell()!=Size*16)return false;
    OutfitKeys.Reset(Size);
    for(int32 I=0;I<Size;I++){
        float V[4]{};
        File.Serialize(V,16);
        for(float A:V)if(!FMath::IsFinite(A))return false;
        OutfitKeys.Emplace(V[0],V[1],V[2],V[3]);
    }
    return !File.IsError()&&File.AtEnd();
}

void APortPawn::PoseOutfit(const TSharedPtr<FJsonObject>& Player,const FVector& Feet,
    const FRotator& Facing,double Time,float Dt,const FString& Slot,FPortAnimation& State)
{
    using namespace PortLooks;
    const int32 Id=Player->GetIntegerField(TEXT("id"));
    const int32 Look=Player->HasField(TEXT("lookId"))?FMath::Clamp(Player->GetIntegerField(TEXT("lookId")),0,5):0;
    const FString Model=Key(Look);
    const int32 Gun=Player->GetIntegerField(TEXT("gun"));
    if(Gun<0||Gun>=SleeveSlots-1)return;
    const bool Preparing=Player->HasField(TEXT("preparing"))&&Player->GetBoolField(TEXT("preparing"));
    const int32 HeldKey=Preparing?SleeveSlots-1:Gun;
    const bool InAir=!Player->GetBoolField(TEXT("floor"));
    const bool Sliding=Player->GetIntegerField(TEXT("slide"))>0;
    const double VX=Player->GetNumberField(TEXT("vx")),VZ=Player->GetNumberField(TEXT("vz"));
    const double Speed=FMath::Sqrt(VX*VX+VZ*VZ);
    const double Cadence=Speed/FMath::Clamp(.56*Speed+.61,1.5,3.88);
    State.Gait=FMath::Fmod(State.Gait+Dt*Cadence,1.);
    // Lock the feet to the simulation without snapping between network ticks.
    if(Player->HasField(TEXT("gait"))){
        const double Target=Player->GetNumberField(TEXT("gait"))/(2.*PI);
        const double Delta=Target-State.Gait;
        State.Gait=FMath::Fmod(1.+State.Gait+(Delta-FMath::RoundToDouble(Delta))*FMath::Min(1.,Dt*12.),1.);
    }
    if(State.WasAirborne&&!InAir)State.Landed=Time;
    State.WasAirborne=InAir;
    auto Ease=[Dt](double& V,bool Active,double Rate){
        V=FMath::FInterpConstantTo(V,Active?1.:0.,double(Dt),Rate);
    };
    Ease(State.Stride,Speed>.25,8.);
    Ease(State.Crouch,Player->GetBoolField(TEXT("duck"))&&!Sliding,8.);
    Ease(State.Slide,Sliding,12.);
    Ease(State.Air,InAir,12.);
    const bool NewMesh=ModelKeys.FindRef(Slot)!=Model;
    if(NewMesh||HeldKey!=State.HeldSlot||Time>=State.NextSample){
        const double D2=FVector::DistSquared(CameraPos,Feet);
        const double Rate=Id==Self?1000.:D2<1600.*1600.?60.:D2<5200.*5200.?33.:D2<10500.*10500.?19.:10.;
        State.NextSample=Time+1./Rate;State.HeldSlot=HeldKey;
        const double Elevation=(Id==Self?Pitch:Player->GetNumberField(TEXT("p")))+Player->GetNumberField(TEXT("climb"));
        const double HeightKey=FMath::Clamp(Elevation*2.+2.,0.,4.);
        const int32 Lower=FMath::Min(Pitches-2,int32(HeightKey));
        const float Angle=float(HeightKey-Lower);
        const FVector4f* Keys=OutfitKeys.GetData()+(HeldKey*Pitches+Lower)*Phases*Rows;
        float W[Phases]{};
        auto Cycle=[&](int32 Start,int32 Length,double At,double Strength){
            const int32 Frame=FMath::FloorToInt(At*Length);
            const double Mix=At*Length-Frame;
            W[Start+Frame%Length]+=float(Strength*(1.-Mix));
            W[Start+(Frame+1)%Length]+=float(Strength*Mix);
        };
        auto Overlay=[&](int32 Frame,double Strength){
            if(Strength<=0.)return;
            for(float& Weight:W)Weight*=float(1.-Strength);
            W[Frame]+=float(Strength);
        };
        const double Y=FMath::DegreesToRadians(Facing.Yaw);
        const double Right=-(VX*FMath::Cos(Y)+VZ*FMath::Sin(Y))/FMath::Max(.01,Speed);
        const double Forward=(VX*FMath::Sin(Y)-VZ*FMath::Cos(Y))/FMath::Max(.01,Speed);
        const double Side=FMath::Abs(Right)/(FMath::Abs(Right)+FMath::Abs(Forward)+1.e-6);
        const double Standing=1.-State.Crouch,Move=State.Stride*Standing;
        Cycle(0,4,FMath::Fmod(Time*.4,1.),Standing*(1.-State.Stride));
        Cycle(Right>=0?28:36,8,State.Gait,Side*Move);
        if(Forward<0.)Cycle(44,8,State.Gait,(1.-Side)*Move);
        else{
            const double Jog=FMath::SmoothStep(2.35,4.75,Speed);
            const double Run=FMath::SmoothStep(4.85,6.5,Speed);
            Cycle(4,8,State.Gait,(1.-Side)*Move*(1.-Jog));
            Cycle(12,8,State.Gait,(1.-Side)*Move*(Jog-Run));
            Cycle(20,8,State.Gait,(1.-Side)*Move*Run);
        }
        Cycle(52,8,State.Gait,State.Crouch*State.Stride);
        W[60]=float(State.Crouch*(1.-State.Stride));
        Overlay(61,State.Air);
        const double VY=Player->GetNumberField(TEXT("vy"));
        Overlay(62,State.Air*FMath::SmoothStep(.0,4.,4.-VY));
        Overlay(63,State.Air*FMath::SmoothStep(.0,5.,-VY));
        Overlay(64,.78*(1.-State.Crouch)*FMath::Sin(PI*FMath::Clamp((Time-State.Landed)/.24,0.,1.)));
        Overlay(65,State.Slide);

        // Add upper-body deltas relative to neutral so motion in the legs
        // continues during a flinch or when exchanging the active item.
        const auto& Profile=Data->GetArrayField(TEXT("gear"))[Gun]->AsArray();
        const float Load=float(FPortReload::Read(*Player,Profile[4]->AsNumber()).Pose());
        const float Hit=float(FMath::Clamp(1.-(Time-State.Hit)/.24,0.,1.));
        const float Pulse=float(FMath::Square(FMath::Clamp(1.-(Time-State.Shot)/.14,0.,1.)));
        FVector4f Blended[Rows];
        for(auto& R:Blended)R=FVector4f(0,0,0,0);
        for(int32 F=0;F<Phases;F++){
            const float Extra=F==66?Hit:F==67?Load:F==68?Pulse:F==0?-(Load+Hit+Pulse):0.f;
            if(W[F]==0.f&&Extra==0.f)continue;
            const auto* A=Keys+F*Rows;
            const auto* B=A+Phases*Rows;
            for(int32 J=0;J<Rows;J++){
                const bool Upper=J<15||(J>=24&&J<33)||J>=42;
                const float Weight=W[F]+(Upper?Extra:0.f);
                Blended[J]+=(A[J]+(B[J]-A[J])*Angle)*Weight;
            }
        }
        FBasis Bones[Joints+1];
        for(int32 J=0;J<=Joints;J++){
            const auto* C=Blended+3*J;
            Bones[J]={FVector3f(C[0].X,C[1].X,C[2].X),FVector3f(C[0].Y,C[1].Y,C[2].Y),
                      FVector3f(C[0].Z,C[1].Z,C[2].Z),FVector3f(C[0].W,C[1].W,C[2].W)};
        }
        State.Socket=FVector(Bones[Joints].Origin);
        State.Grip=FRotationMatrix::MakeFromXY(FVector(Bones[Joints].X),FVector(Bones[Joints].Y)).ToQuat();
        const auto& Outfit=Sleeves.FindChecked(Model);
        auto& Sec=Models.FindChecked(Model)[0];
        // Mesh buffers are staging storage only. Every actor owns its own
        // uploaded section, including two players wearing the same look.
        for(int32 I=0;I<Outfit.FullBody.Num();I++){
            const auto& Vertex=Outfit.FullBody[I];
            FBasis Joint=Bones[Vertex.Bones[0]];
            for(int32 K=1;K<Vertex.Influences;K++){
                const auto& B=Bones[Vertex.Bones[K]];
                const auto& A=Bones[Vertex.Bones[0]];
                const float T=Vertex.Weights[K];
                Joint.X+=(B.X-A.X)*T;Joint.Y+=(B.Y-A.Y)*T;Joint.Z+=(B.Z-A.Z)*T;Joint.Origin+=(B.Origin-A.Origin)*T;
            }
            Sec.Points[I]=FVector(Joint.Rotate(Vertex.Point)+Joint.Origin);
            const auto Normal=Joint.Rotate(Vertex.Normal).GetSafeNormal();
            const auto Axis=Joint.Rotate(Vertex.Tangent);
            Sec.Normals[I]=FVector(Normal);
            Sec.Tangents[I].TangentX=FVector((Axis-Normal*FVector3f::DotProduct(Normal,Axis)).GetSafeNormal());
        }
        if(!NewMesh)Actors.FindChecked(Slot)->UpdateMeshSection(0,Sec.Points,Sec.Normals,Sec.UVs,Outfit.WristUV,
            Outfit.ClothUV,TArray<FVector2D>(),Sec.Pigment,Sec.Tangents);
    }
    Show(Slot,Model,Feet,Facing,FVector(OutfitScale));
    if(!Preparing)Show(FString::Printf(TEXT("equip%d"),Id),FString::Printf(TEXT("g%d"),Gun),
        Feet+Facing.RotateVector(State.Socket*OutfitScale),(Facing.Quaternion()*State.Grip).Rotator(),FVector(OutfitScale));
}
