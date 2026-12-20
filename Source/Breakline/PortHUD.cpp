#include "PortPawn.h"
#include "PortStatus.h"
#include "CanvasItem.h"
#include "GlobalRenderResources.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"

namespace
{
    // Match the browser's height-relative aperture and feather. Draw behind
    // the reticle and status overlays. Leave the centre entirely untouched.
    TSharedPtr<FCanvasTriangleItem> BuildScopeMask(float W,float H)
    {
        constexpr int32 Sides=192;
        const FVector2D Centre(W*.5,H*.5);
        const double Inner=H*.33,Outer=H*.334,Extent=Centre.Size()*1.01;
        const FLinearColor Rim=FLinearColor::FromSRGBColor(FColor(16,21,34,222));
        const FLinearColor Clear(Rim.R,Rim.G,Rim.B,0.f);
        TArray<FCanvasUVTri> Triangles;
        Triangles.Reserve(4*Sides);
        auto Triangle=[&](FVector2D A,FVector2D B,FVector2D C,FLinearColor CA,FLinearColor CB,FLinearColor CC){
            auto& T=Triangles.AddDefaulted_GetRef();
            T.V0_Pos=A;T.V1_Pos=B;T.V2_Pos=C;
            T.V0_UV=T.V1_UV=T.V2_UV=FVector2D::ZeroVector;
            T.V0_Color=CA;T.V1_Color=CB;T.V2_Color=CC;
        };
        FVector2D Axis(1.,0.);
        for(int32 I=1;I<=Sides;++I){
            const double Angle=2.*UE_DOUBLE_PI*I/Sides;
            const FVector2D Next=I==Sides?FVector2D(1.,0.):FVector2D(FMath::Cos(Angle),FMath::Sin(Angle));
            const FVector2D A=Centre+Inner*Axis,B=Centre+Inner*Next;
            const FVector2D C=Centre+Outer*Axis,D=Centre+Outer*Next;
            const FVector2D E=Centre+Extent*Axis,F=Centre+Extent*Next;
            Triangle(A,C,D,Clear,Rim,Rim);
            Triangle(A,D,B,Clear,Rim,Clear);
            Triangle(C,E,F,Rim,Rim,Rim);
            Triangle(C,F,D,Rim,Rim,Rim);
            Axis=Next;
        }
        // The K2 helper uses opaque blending. Honour the tint's alpha
        // across the whole mask as well as the thin transition band.
        auto Item=MakeShared<FCanvasTriangleItem>(Triangles,GWhiteTexture);
        Item->BlendMode=SE_BLEND_Translucent;
        return Item;
    }
}

void APortHUD::DrawHUD()
{
    Super::DrawHUD();
    APortPawn* PawnView=Cast<APortPawn>(GetOwningPlayerController()->GetPawn());
    if(!PawnView||!Canvas)return;
#if WITH_EDITOR
    if(PawnView->ReviewIndex>=0)return;
#endif
    const float W=Canvas->SizeX,H=Canvas->SizeY,X=W*.5f,Y=H*.5f;
    const FLinearColor Mint(.18f,1,.73f),Gold(1,.57f,.17f),White(1,1,1),Dim(.61f,.72f,.79f),Ink(.006f,.016f,.033f,.86f);
    auto Label=[&](const FString& Line,float L,float T,FLinearColor C,float Size=1.f){
        DrawText(Line,C,L,T,GEngine->GetMediumFont(),Size,false);
    };
    auto* P=PawnView;
    if(!P->Me.IsValid()){
        DrawRect(Ink,0,0,W,H);
        Label(TEXT("BREAKLINE   /   PORT SOL"),42,Y-70,Mint,2.f);
        Label(P->Status,42,Y,White,1.25f);
        return;
    }
    auto& Me=P->Me;
    if(P->bScopeView){
        const FIntPoint Size(Canvas->SizeX,Canvas->SizeY);
        if(!ScopeMask||ScopeSize!=Size){
            ScopeSize=Size;
            ScopeMask=BuildScopeMask(W,H);
        }
        Canvas->DrawItem(*ScopeMask);
    }
    const int32 HP=FMath::CeilToInt(Me->GetNumberField(TEXT("hp"))),Down=Me->GetIntegerField(TEXT("down")),Vehicle=Me->GetIntegerField(TEXT("car"));
    if(P->Red>0){
        FLinearColor Red(1,.06f,.02f,P->Red);
        DrawRect(Red,0,0,W,H*.064f);DrawRect(Red,0,.936f*H,W,H*.064f);
    }
    DrawRect(Ink,28,27,212,62);
    Label(TEXT("PORT SOL   /   FFA"),42,36,Mint,1.2f);
    Label(FString::Printf(TEXT("%d  KOs      %d  DEATHS"),Me->GetIntegerField(TEXT("kills")),Me->GetIntegerField(TEXT("deaths"))),42,61,White);
    // North rotates with the camera. Distant opponents stick to the edge.
    DrawRect(Ink,28,97,146,146);
    const double East=Me->GetNumberField(TEXT("x")),South=Me->GetNumberField(TEXT("z"));
    const double Cos=FMath::Cos(P->Yaw),Sin=FMath::Sin(P->Yaw);
    auto Blip=[&](double Xpos,double Zpos,FLinearColor Color,float Size,bool Edge){
        const double Dx=Xpos-East,Dz=Zpos-South;
        double Right=(Dx*Cos+Dz*Sin)*.67,Back=(Dz*Cos-Dx*Sin)*.67;
        const double Extent=FMath::Max(FMath::Abs(Right),FMath::Abs(Back));
        if(Extent>67.){
            if(!Edge)return;
            Right*=67./Extent;Back*=67./Extent;
        }
        DrawRect(Color,101.f+float(Right)-Size*.5f,170.f+float(Back)-Size*.5f,Size,Size);
    };
    for(const auto& Pair:P->Cars){
        const auto& C=Pair.Value;
        if(!C->GetIntegerField(TEXT("down"))&&!C->GetIntegerField(TEXT("driver")))
            Blip(C->GetNumberField(TEXT("x")),C->GetNumberField(TEXT("z")),FLinearColor(.16f,.72f,1),4.f,false);
    }
    for(const auto& Value:P->Snapshot->GetArrayField(TEXT("people"))){
        const auto& Q=Value->AsObject();
        if(Q->GetIntegerField(TEXT("id"))!=P->Self&&!Q->GetIntegerField(TEXT("down")))
            Blip(Q->GetNumberField(TEXT("x")),Q->GetNumberField(TEXT("z")),FLinearColor(1,.12f,.045f),6.f,true);
    }
    DrawLine(95,176,101,163,Mint,3);DrawLine(101,163,107,176,Mint,3);
    if(GetWorld()->GetTimeSeconds()-P->LastFeed<5){
        for(int I=0;I<P->Feed.Num();I++)Label(P->Feed[I],W-310,35+I*24,White);
    }
    if(!Down){
        DrawRect(Ink,28,H-105,267,75);
        Label(FString::Printf(TEXT("%03d    %s"),HP,Me->GetIntegerField(TEXT("shield"))?TEXT("PROTECTED"):TEXT("HP")),43,H-97,White,1.5f);
        DrawRect(Dim,43,H-56,230,7);DrawRect(HP>70?Mint:Gold,43,H-56,.92f*HP,7);
        const TCHAR* Tools[]={TEXT("DASH"),TEXT("LAUNCH"),TEXT("BARRICADE"),TEXT("SPRINGBOARD"),TEXT("TERSLA BULLETS")};
        const int32 Tool=FMath::Clamp(Me->GetIntegerField(TEXT("tool")),0,FPortTersla::Tool);
        const int32 Cool=Me->GetIntegerField(TEXT("cool"));
        const FPortTersla Charge=FPortTersla::Read(*Me);
        const FLinearColor Cyan(.18f,.84f,1.f),Violet(.78f,.58f,1.f);
        float StatusY=H-177;
        DrawRect(Ink,28,H-146,267,38);
        if(Tool==FPortSpringboard::Tool){
            const FPortSpringboard Spring=FPortSpringboard::Read(*Me);
            const bool RecentKO=!P->SpringCue.IsEmpty()&&GetWorld()->GetTimeSeconds()-P->SpringRefresh<1.65;
            const bool Available=Spring.Launches()>0&&Vehicle<0;
            const FString Count=FString::Printf(TEXT("F   SPRINGBOARD   %d/2"),Spring.Launches());
            Label(Count,43,H-137,Available?Mint:Dim);
            if(Spring.Cool)Label(FString::Printf(TEXT("%.1f s"),Spring.Cool/60.f),235,H-137,Gold,.9f);
            DrawRect(Dim,28,H-112,131,4);
            DrawRect(Cool?Gold:Mint,28,H-112,131.f*Spring.ReadyFraction(),4);
            DrawRect(Spring.Reserve?Cyan:FLinearColor(.11f,.18f,.24f),164,H-112,131,4);
            FString Hint;
            if(RecentKO)Hint=P->SpringCue;
            else if(Vehicle>=0)Hint=TEXT("EXIT VEHICLE TO LAUNCH");
            else if(Spring.Reserve)Hint=TEXT("USES RESERVE FIRST");
            else Hint=TEXT("KO RESETS   /   AIR KO +1");
            DrawRect(Ink,28,StatusY,267,28);
            Label(Hint,43,StatusY+5,RecentKO?Mint:Spring.Reserve?Cyan:White,.96f);
            StatusY-=31;
        }else{
            Label(FString::Printf(TEXT("F   %s   %s"),Tools[Tool],
                Cool?*FString::Printf(TEXT("%.1f s"),Cool/60.f):TEXT("READY")),43,H-137,Cool?Dim:Mint,Tool==4?.95f:1.f);
        }
        if(Tool==FPortTersla::Tool){
            DrawRect(Cool?Gold:Mint,28,H-111,267.f*Charge.ReadyFraction(),3);
            if(Charge.Active){
                const bool JustReset=Charge.Refreshed&&GetWorld()->GetTimeSeconds()-P->TerslaRefresh<1.55;
                DrawRect(Ink,28,StatusY,267,28);
                Label(FString::Printf(TEXT("TERSLA ACTIVE     %.1f s"),Charge.Active/60.f),43,StatusY+4,Cyan);
                DrawRect(Cyan,28,StatusY+25,267.f*Charge.ChargeFraction(),3);
                StatusY-=31;
                DrawRect(Ink,28,StatusY,267,28);
                const FString Progress=Charge.Refreshed?
                    FString(JustReset?TEXT("RESET TO 5 s"):TEXT("REFRESH USED")):
                    FString::Printf(TEXT("%d/%d KOs TO REFRESH"),Charge.Kills,FPortTersla::KillGoal);
                Label(Progress,43,StatusY+5,JustReset?Mint:Charge.Refreshed?Dim:White,.94f);
                for(int32 I=0;I<FPortTersla::KillGoal;I++){
                    const FLinearColor Fill=I<Charge.Kills?(Charge.Refreshed?Mint:Cyan):FLinearColor(.11f,.18f,.24f);
                    DrawRect(Fill,222+30*I,StatusY+10,24,7);
                }
                StatusY-=31;
            }
        }
        if(Charge.Slow){
            const FLinearColor Condition=Charge.SlowPercent>=50?Violet:Cyan;
            DrawRect(Ink,28,StatusY,267,28);
            DrawRect(Condition,28,StatusY,4,28);
            Label(FString::Printf(TEXT("SLOWED   %d%%     %.1f s"),Charge.SlowPercent,Charge.Slow/60.f),43,StatusY+5,Condition);
        }
        DrawRect(Ink,W-311,H-129,281,99);
        if(Vehicle<0){
            const int32 Kind=Me->GetIntegerField(TEXT("gun"));
            const auto& Gear=P->Data->GetArrayField(TEXT("gear"));
            if(!Gear.IsValidIndex(Kind))return;
            const auto& G=Gear[Kind]->AsArray();
            const bool Projectile=G.Num()>11&&G[11]->AsNumber()>0;
            const bool Comet=Kind==FPortGuide::Comet;
            const bool Throwing=Me->HasField(TEXT("preparing"))&&Me->GetBoolField(TEXT("preparing"));
            const bool Short=Throwing&&Me->GetBoolField(TEXT("underhand"));
            const int32 Grenades=Me->HasField(TEXT("grenades"))?Me->GetIntegerField(TEXT("grenades")):0;
            const int32 Other=Me->GetIntegerField(TEXT("second"));
            const int32 Ammo=Me->GetIntegerField(TEXT("ammo")),Capacity=int32(G[2]->AsNumber());
            const auto Cycle=FPortReload::Read(*Me,G[4]->AsNumber());
            const bool Reload=Cycle.Remaining>0;
            const TCHAR* Mode=Comet?TEXT("TAP"):Kind==10?TEXT("BURST"):Kind==1||Kind==2||Kind==7?TEXT("AUTO"):TEXT("REPEAT");
            const FString Delivery=Projectile?TEXT("PROJECTILE"):TEXT("HITSCAN");
            DrawRect(Ink,W-311,H-163,281,31);
            if(Throwing){
                Label(FString::Printf(TEXT("G   /   %d     HAND GRENADES"),Grenades),W-295,H-156,Gold);
                Label(Short?TEXT("SHORT TOSS"):TEXT("OVERHAND THROW"),W-295,H-119,Gold,1.17f);
                Label(TEXT("RELEASE G TO THROW"),W-295,H-92,White);
                Label(TEXT("RMB   SHORT     Q / E   CANCEL"),W-295,H-64,Dim,.91f);
            }else{
                if(Gear.IsValidIndex(Other)){
                    Label(FString::Printf(TEXT("Q   %s   %d"),*Gear[Other]->AsArray()[0]->AsString().ToUpper(),
                        Me->GetIntegerField(TEXT("spare"))),W-295,H-156,Dim,.94f);
                }
                Label(FString::Printf(TEXT("G   FRAG  %d"),Grenades),W-130,H-156,Grenades?Gold:Dim,.92f);
                Label(G[0]->AsString().ToUpper()+TEXT("   /   ")+G[1]->AsString(),W-295,H-120,White,1.1f);
                Label(Delivery+TEXT("    /    ")+Mode,W-295,H-96,Projectile?Gold:Mint,1.f);
                if(Comet){
                    Label(FString::Printf(TEXT("%d / %d"),Ammo,Capacity),W-295,H-75,Ammo?White:Gold,1.37f);
                    if(Cycle.Shell){
                        Label(FString::Printf(TEXT("+1 IN %.1f s"),Cycle.Shell/60.f),W-174,H-71,Gold);
                    }else{
                        Label((P->Held&128)?TEXT("TAP TO FIRE"):TEXT("RMB   ARC"),W-174,H-71,Dim,.95f);
                    }
                    const float Spacing=247.f/FMath::Max(1,Capacity);
                    for(int32 I=0;I<Capacity;I++){
                        const float L=W-295+I*Spacing;
                        DrawRect(I<Ammo?Gold:FLinearColor(.13f,.19f,.24f),L,H-43,Spacing-4,5);
                        if(Cycle.Shell&&I==Ammo)DrawRect(White,L,H-43,(Spacing-4)*Cycle.Phase(),5);
                    }
                }else if(Reload){
                    Label(FString::Printf(TEXT("RELOADING    %.1f s"),Cycle.Remaining/60.f),W-295,H-70,White,1.24f);
                    DrawRect(Dim,W-295,H-41,244,3);DrawRect(Mint,W-295,H-41,244*Cycle.Overall(),3);
                }else{
                    Label(FString::Printf(TEXT("%02d   /   %02d"),Ammo,Capacity),W-295,H-74,Ammo*5<Capacity?Gold:White,1.55f);
                    Label(Ammo<Capacity?TEXT("R  RELOAD"):TEXT("FULL"),W-150,H-65,Dim,.94f);
                }
            }

            float AimX=X,AimY=Y;
            if(P->Guide.ProjectSight){
                const FVector Point=Project(P->Guide.Sight);
                AimX=FMath::Clamp(float(Point.X),14.f,W-14.f);
                AimY=FMath::Clamp(float(Point.Y),14.f,H-14.f);
            }
            if(!P->Guide.Dots.IsEmpty()){
                // Trace marks are drawn from the same simulated path in both
                // cameras. Stop at the first contact, including live cover.
                const FLinearColor Ember(1.f,.44f,.08f,.92f);
                const FLinearColor Core(1.f,.86f,.46f,.96f);
                FVector Previous=FVector::ZeroVector;
                bool Started=false;
                const int32 Scroll=int32(GetWorld()->GetTimeSeconds()*19.);
                for(int32 I=0;I<P->Guide.Dots.Num();I++){
                    const FVector& Position=P->Guide.Dots[I];
                    if(FVector::DotProduct(Position-P->CameraPos,P->View.Vector())<=10.)continue;
                    const FVector Dot=Project(Position);
                    if(Dot.X<0||Dot.X>W||Dot.Y<0||Dot.Y>H){Started=false;continue;}
                    if(Started&&FVector::DistSquared2D(Previous,Dot)<16.&&I+1<P->Guide.Dots.Num())continue;
                    const bool Bright=(Scroll-I+400)%6==0;
                    const float Half=Bright?2.3f:1.45f;
                    if(Started){
                        DrawLine(Previous.X,Previous.Y,Dot.X,Dot.Y,FLinearColor(1.f,.38f,.06f,.38f),1.35f);
                    }
                    DrawRect(Ink,Dot.X-Half-1,Dot.Y-Half-1,2*Half+2,2*Half+2);
                    DrawRect(Bright?Core:Ember,Dot.X-Half,Dot.Y-Half,2*Half,2*Half);
                    Previous=Dot;Started=true;
                }
                if(Started&&P->Guide.Contact){
                    for(int32 I=0;I<20;I++){
                        const float A=I*PI*.1f,B=(I+1)*PI*.1f;
                        DrawLine(Previous.X+9*FMath::Cos(A),Previous.Y+9*FMath::Sin(A),
                            Previous.X+9*FMath::Cos(B),Previous.Y+9*FMath::Sin(B),Core,2.2f);
                    }
                }
            }

            // Project the angular spread onto the horizontal FOV. This mirrors
            // cone() in sim.mjs using the shared profile in the city manifest.
            const double Speed=FMath::Sqrt(FMath::Square(Me->GetNumberField(TEXT("vx")))+FMath::Square(Me->GetNumberField(TEXT("vz"))));
            const double Move=FMath::Min(1.,Speed/6.6),ADS=Me->GetNumberField(TEXT("ads"));
            const double Aim=ADS*ADS*(3.-2.*ADS);
            const int32 Chain=Me->GetIntegerField(TEXT("chain"));
            const bool Floor=Me->GetBoolField(TEXT("floor")),Slide=Me->GetIntegerField(TEXT("slide"))>0;
            const bool Settled=Aim>=1.&&!Chain&&Floor&&!Slide&&Move<.15&&G[7]->AsNumber()==1.;
            const TArray<TSharedPtr<FJsonValue>>* Handling=nullptr;
            P->Data->TryGetArrayField(TEXT("handling"),Handling);
            const double Stable=Handling&&Handling->IsValidIndex(Kind)?(*Handling)[Kind]->AsArray()[3]->AsNumber():.2;
            const double Bloom=.47*FMath::Min(1.,Chain/10.);
            const double Motion=(.44*Move+Bloom)*(1.-Aim*.64)+(Floor?0.:.74)+(Slide?.32:0.);
            const double Cone=Settled?0.:G[6]->AsNumber()*(1.-Aim*(1.-Stable))*(1.+Motion)*(Me->GetBoolField(TEXT("duck"))&&!Slide?.88:1.);
            // Lens is horizontal at the reference aspect. Scale its pixel
            // focal length with height when vertical FOV is maintained.
            const double ReferenceWidth=P->bVerticalLens?H*FPortAim::Aspect:W;
            const double Pixels=ReferenceWidth*.5*FMath::Tan(Cone)/FMath::Tan(FMath::DegreesToRadians(P->Lens*.5));
            const float R=FMath::Clamp(float(Pixels),2.f,H*.18f);
            for(int32 I=0;I<4;I++){
                const float A=I*HALF_PI,C=FMath::Cos(A),S=FMath::Sin(A);
                if(!Settled&&!Reload&&!Throwing&&!Projectile)
                    DrawLine(AimX+C*R,AimY+S*R,AimX+C*(R+6),AimY+S*(R+6),Charge.Active?Cyan:White,1.6f);
                if(P->Confirm>0){
                    const float U=FMath::Cos(A+PI*.25f),V=FMath::Sin(A+PI*.25f);
                    DrawLine(AimX+U*8,AimY+V*8,AimX+U*17,AimY+V*17,P->ContactColor,2.5f);
                }
            }
            if(!Throwing&&!Reload){
                const double Cooldown=Me->GetNumberField(TEXT("cd"));
                const double Total=G[3]->AsNumber();
                if(Cooldown>0.&&Total>=11.){
                    const int32 Segments=int32(24.*FMath::Clamp(1.-Cooldown/Total,0.,1.));
                    for(int32 I=0;I<Segments;I++){
                        const float A=-HALF_PI+I*PI/12.f,B=A+PI/12.f;
                        DrawLine(AimX+14*FMath::Cos(A),AimY+14*FMath::Sin(A),
                            AimX+14*FMath::Cos(B),AimY+14*FMath::Sin(B),Projectile?Gold:Dim,1.55f);
                    }
                }
            }
            DrawRect(Ink,AimX-2,AimY-2,4,4);
            DrawRect(Throwing?Gold:Charge.Active?Cyan:White,AimX-1,AimY-1,2,2);
            const double Age=GetWorld()->GetTimeSeconds()-P->ContactTime;
            if(Age<.59&&!P->Contact.IsEmpty()){
                FLinearColor Shade=P->ContactColor;
                Shade.A=FMath::Min(1.f,float((.59-Age)*5.));
                Label(P->Contact,AimX+23,AimY-42-float(Age*18.),Shade,1.23f);
            }
            const double SlowAge=GetWorld()->GetTimeSeconds()-P->SlowConfirmed;
            if(SlowAge<.84&&P->AppliedTicks>0){
                FLinearColor Shade=P->AppliedSlow>=50?Violet:Cyan;
                Shade.A=FMath::Min(1.f,float((.84-SlowAge)*5.));
                Label(FString::Printf(TEXT("%d%% SLOW  %.1f s"),P->AppliedSlow,P->AppliedTicks/60.f),AimX+23,AimY+17,Shade,.98f);
            }
        }else if(P->Cars.Contains(Vehicle)){
            auto& C=P->Cars[Vehicle];
            const auto& Fleet=P->Data->GetArrayField(TEXT("fleet"));
            const int32 Type=C->GetIntegerField(TEXT("t"));
            if(Fleet.IsValidIndex(Type)){
                const FString Name=Fleet[Type]->AsArray()[0]->AsString();
                float Width=0.f,Height=0.f;
                GetTextSize(Name,Width,Height,GEngine->GetMediumFont(),1.f);
                DrawRect(Ink,W-311,H-163,281,31);
                Label(Name,W-295,H-156,Mint,FMath::Min(1.f,249.f/FMath::Max(Width,1.f)));
            }
            const int32 Burn=C->HasField(TEXT("burn"))?C->GetIntegerField(TEXT("burn")):0;
            const int32 Body=C->GetIntegerField(TEXT("hp"));
            Label(FString::Printf(TEXT("%03d   km/h"),int32(FMath::Abs(C->GetNumberField(TEXT("s")))*3.6)),W-295,H-121,Mint,1.46f);
            Label(FString::Printf(TEXT("BODY  %d"),Body),W-147,H-117,Burn?Gold:White);
            const TArray<TSharedPtr<FJsonValue>>* Panels=nullptr;
            if(C->TryGetArrayField(TEXT("dmg"),Panels)&&Panels->Num()>=4){
                const TCHAR* Names[]={TEXT("FRONT"),TEXT("REAR"),TEXT("LEFT"),TEXT("RIGHT")};
                for(int32 I=0;I<4;I++){
                    const float L=W-295+I*63;
                    const float Wear=FMath::Clamp(float((*Panels)[I]->AsNumber())*.01f,0.f,1.f);
                    Label(Names[I],L,H-89,Dim,.85f);
                    DrawRect(FLinearColor(.55f,.05f,.03f),L,H-71,52,3);
                    DrawRect(Wear<.5f?Mint:Gold,L,H-71,52*(1.f-Wear),3);
                }
            }
            if(Burn)Label(FString::Printf(TEXT("E  EXIT NOW     FIRE   %.1f s"),Burn/60.f),W-295,H-60,Gold,1.1f);
            else {
                Label(TEXT("SPACE   DRIFT"),W-295,H-60,White);
                Label(TEXT("E   EXIT VEHICLE"),W-169,H-60,Gold);
            }
        }
        if(Vehicle<0&&!P->Prompt.IsEmpty()){
            // Keep interaction hints alongside the equipment stack, clear
            // of the optic and support hand while firing or reloading.
            float Width=0.f,Height=0.f;
            GetTextSize(P->Prompt,Width,Height,GEngine->GetMediumFont(),1.f);
            const float Scale=FMath::Min(1.1f,249.f/FMath::Max(Width,1.f));
            DrawRect(Ink,W-311,H-204,281,38);
            Label(P->Prompt,W-295,H-185-.5f*Height*Scale,Gold,Scale);
        }
    }else{
        DrawRect(Ink,0,Y-49,W,98);
        Label(FString::Printf(TEXT("BACK IN  %.1f"),Down/60.f),X-114,Y-23,Mint,2.f);
    }
    if(P->bScores){
        auto Rows=P->Snapshot->GetArrayField(TEXT("people"));
        Rows.Sort([](const TSharedPtr<FJsonValue>& A,const TSharedPtr<FJsonValue>& B){
            const auto& U=A->AsObject();const auto& V=B->AsObject();
            int32 D=U->GetIntegerField(TEXT("kills"))-V->GetIntegerField(TEXT("kills"));
            return D?D>0:U->GetIntegerField(TEXT("deaths"))<V->GetIntegerField(TEXT("deaths"));
        });
        float L=X-228,T=H*.12f,Spacing=FMath::Min(32.f,(H*.77f-60)/FMath::Max(1,Rows.Num()));
        DrawRect(Ink,L,T,456,68+Spacing*Rows.Num());
        Label(TEXT("DEATHMATCH"),L+19,T+16,Mint,1.4f);Label(TEXT("KO          D"),L+318,T+20,Dim);
        T+=52;
        for(const auto& Row:Rows){
            const auto& R=Row->AsObject();
            auto Color=R->GetIntegerField(TEXT("id"))==P->Self?Mint:White;
            Label(R->GetStringField(TEXT("name")),L+19,T,Color);
            Label(FString::FromInt(R->GetIntegerField(TEXT("kills"))),L+321,T,Color);
            Label(FString::FromInt(R->GetIntegerField(TEXT("deaths"))),L+393,T,Color);T+=Spacing;
        }
    }
}

