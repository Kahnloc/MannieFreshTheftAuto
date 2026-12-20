#include "PortPawn.h"
#include "IWebSocket.h"
#include "HAL/FileManager.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"
#include "UnrealClient.h"
#if WITH_EDITOR
#include "ShaderCompiler.h"
#endif

// Explicit local sessions only. The editor can also visit fixed cameras.
// A packaged walk keeps the normal player view and records the game viewport.
void APortPawn::BeginReview()
{
    FString Name;
    if(!FParse::Value(FCommandLine::Get(),TEXT("PortReview="),Name)||Name.IsEmpty())return;
    if(Name.Len()>64)return;
    for(TCHAR C:Name)if(!FChar::IsAlnum(C)&&C!='-')return;
#if WITH_EDITOR
    FString Text;
    const FString Root=FPaths::ConvertRelativePathToFull(FPaths::ProjectDir());
    ReviewFolder=Root/TEXT(".work/visual-review")/Name;
    TSharedPtr<FJsonObject> Views;
    if(!FPaths::DirectoryExists(ReviewFolder)||
       !FFileHelper::LoadFileToString(Text,*(Root/TEXT("VisualReview/cameras.json")))||
       !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text),Views)||!Views.IsValid())return;
    Views->Values.GetKeys(ReviewKeys);
    ReviewKeys.Sort();
    for(const FString& Key:ReviewKeys){
        for(TCHAR C:Key)if(!FChar::IsAlnum(C)&&C!='-')return;
        if(Views->GetArrayField(Key).Num()!=7)return;
    }
    ReviewViews=Views;
    bReviewWalk=FParse::Param(FCommandLine::Get(),TEXT("PortWalk"));
    bReviewStand=bReviewWalk&&FParse::Param(FCommandLine::Get(),TEXT("PortStand"));
    bReviewWindow=bReviewStand&&FParse::Param(FCommandLine::Get(),TEXT("PortWindow"));
    if(bReviewWalk)ReviewFrame=-90;
    if(!bReviewWalk&&FParse::Param(FCommandLine::Get(),TEXT("PortWardrobe")))WardrobeLight=0;
    UE_LOG(LogTemp,Display,TEXT("Port review ready for %d shots"),ReviewKeys.Num());
#else
    if(!FParse::Param(FCommandLine::Get(),TEXT("PortWalk"))||
       !FParse::Param(FCommandLine::Get(),TEXT("RenderOffscreen"))||
       !Name.StartsWith(TEXT("walk-")))return;
    ReviewFolder=FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir()/TEXT("BreaklineChecks")/Name);
    if(FPaths::DirectoryExists(ReviewFolder)||
       !IFileManager::Get().MakeDirectory(*ReviewFolder,true))return;
    bReviewWalk=true;
    ReviewFrame=-90;
    ReviewViews=MakeShared<FJsonObject>();
#endif
}

void APortPawn::CaptureReview(float Dt)
{
    if(!bReviewWalk&&ReviewFrame>60&&!FScreenshotRequest::IsScreenshotRequested()){
        ReviewFrame=0;
#if WITH_EDITOR
        if(WardrobeLight>=0){
            if(++WardrobeLight>=3){
                ReviewViews.Reset();
                FPlatformMisc::RequestExit(false);
                return;
            }
            SetLighting(WardrobeLight);
        }else
#endif
        {
            if(++ReviewIndex>=ReviewKeys.Num()){
                ReviewIndex=-1;
                ReviewViews.Reset();
                FPlatformMisc::RequestExit(false);
                return;
            }
            const FString& MoodKey=ReviewKeys[ReviewIndex];
            SetLighting(MoodKey.StartsWith(TEXT("R08"))?2:
                (MoodKey.StartsWith(TEXT("R02"))||MoodKey.StartsWith(TEXT("R03")))?1:0);
        }
    }
    // Keep the real server simulation and snapshot path running offscreen.
    // For the motion run use normal movement inputs and the player camera.
    const double Now=FPlatformTime::Seconds();
    const double Phase=ReviewFrame<30?ReviewSeconds:SampleStart>0.?FMath::Fmod(Now-SampleStart,3.):0.;
    const int32 Buttons=!bReviewWalk||bReviewStand||(ReviewFrame>=30&&SampleStart==0.)?0:Phase<1.175?1:Phase<1.495?0:Phase<2.67?2:0;
    Debt=FMath::Min(.1,Debt+Dt);
    while(Debt>=1./60.){
        Debt-=1./60.;
        Socket->Send(FString::Printf(TEXT("[%d,%d,%.6f,%.6f,%d]"),++Sequence,ReviewFrame<0?0:Buttons,Yaw,Pitch,Snapshot->GetIntegerField(TEXT("tick"))));
    }
    Present(Dt);
    bool bCompiling=false;
#if WITH_EDITOR
    bCompiling=GShaderCompilingManager&&GShaderCompilingManager->IsCompiling();
#endif
    if(bCompiling&&!bReviewWalk){
        ReviewFrame=0;
        return;
    }
    if(bReviewWalk){
        if(ReviewFrame<0){
            if(!bCompiling)++ReviewFrame;
            return;
        }
#if WITH_EDITOR
        // A stationary third-person check waits for the next crossing. No
        // actors or clocks are repositioned. Timing still follows readback.
        if(bReviewStand&&bThird&&ReviewFrame==0&&PromenadeClock<2.46)return;
#endif
        double Spacing=.1;
#if WITH_EDITOR
        if(bReviewWindow)Spacing=.19;
#endif
        if(ReviewFrame<30&&ReviewSeconds>=Spacing*ReviewFrame&&!FScreenshotRequest::IsScreenshotRequested()){
            const FString Shot=FString::Printf(TEXT("walk%02d.png"),ReviewFrame++);
            FScreenshotRequest::RequestScreenshot(ReviewFolder/Shot,false,false);
            WalkPhotos.Emplace(ReviewSeconds,-CameraPos.X/100.,CameraPos.Y/100.);
            UE_LOG(LogTemp,Display,TEXT("Port walk %s time %.4f y %.3f x %.3f"),*Shot,ReviewSeconds,-CameraPos.X/100.,CameraPos.Y/100.);
        }
        ReviewSeconds+=Dt;
        // Follow the photographic walk with a separate timed interval.
        // No screen readback, logging or file writes during the sample.
        if(ReviewFrame<30||FScreenshotRequest::IsScreenshotRequested())return;
        if(ReviewFrame++<120)return;
        if(SampleStart==0.){
            WalkSamples.Reserve(6000);
            SceneSamples.Reserve(6000);
            SampleStart=LastSample=Now;
            return;
        }
        WalkSamples.Emplace((Now-LastSample)*1000.,-CameraPos.X/100.,CameraPos.Y/100.);
        SceneSamples.Add(WalkWork);
        LastSample=Now;
        if(Now-SampleStart>=12.){
            FString CSV;
            for(const FVector& Sample:WalkSamples)CSV+=FString::Printf(TEXT("%.5f,%.3f,%.3f\n"),Sample.X,Sample.Y,Sample.Z);
            FFileHelper::SaveStringToFile(CSV,*(ReviewFolder/TEXT("cadence.csv")),FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
            FString Work=TEXT("vehiclesMs,streetsMs,guestsMs,presentMs,newMeshes,newVertices,hidden,shown,resident\n");
            for(const FWalkWork& Row:SceneSamples)Work+=FString::Printf(TEXT("%.5f,%.5f,%.5f,%.5f,%d,%d,%d,%d,%d\n"),
                Row.Cars,Row.Streets,Row.Guests,Row.Total,Row.Meshes,Row.Vertices,Row.Hidden,Row.Shown,bResidentScene?1:0);
            FFileHelper::SaveStringToFile(Work,*(ReviewFolder/TEXT("scene.csv")),FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
            CSV.Reset();
            for(const FVector& Sample:WalkPhotos)CSV+=FString::Printf(TEXT("%.5f,%.3f,%.3f\n"),Sample.X,Sample.Y,Sample.Z);
            FFileHelper::SaveStringToFile(CSV,*(ReviewFolder/TEXT("photos.csv")),FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
            ReviewViews.Reset();
            FPlatformMisc::RequestExit(false);
        }
        return;
    }
    if(++ReviewFrame==60){
        FString Key=ReviewIndex<0?TEXT("live"):ReviewKeys[ReviewIndex];
#if WITH_EDITOR
        if(WardrobeLight>=0){
            if(!Me.IsValid()){ReviewFrame=59;return;}
            Key=FString::Printf(TEXT("outfit%d-%d"),Me->GetIntegerField(TEXT("lookId")),LightingPreset);
        }
#endif
        FScreenshotRequest::RequestScreenshot(ReviewFolder/(Key+TEXT(".png")),false,false);
        UE_LOG(LogTemp,Display,TEXT("Port review capture %s"),*Key);
    }
}
