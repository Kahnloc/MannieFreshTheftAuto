#include "PortPawn.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Components/PointLightComponent.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/MemoryReader.h"

// The city collision solids are independent of the render meshes. Only omit
// the corresponding render boxes when the shared room geometry is present.
bool APortPawn::BuildVenues(int32 BoxCount,TSet<int32>& Replaced)
{
    TArray<uint8> Bytes;
    if(!FFileHelper::LoadFileToArray(Bytes,*(FPaths::ProjectContentDir()/TEXT("City/Venues.bin"))))return false;
    FMemoryReader Reader(Bytes);
    int32 Magic,Total,ProxyCount,SectionCount;
    Reader<<Magic<<Total<<ProxyCount<<SectionCount;
    if(Reader.IsError()||Magic!=0x31565350||Total!=BoxCount||ProxyCount<1||ProxyCount>BoxCount||
       SectionCount<1||SectionCount>128)return false;
    for(int32 I=0;I<ProxyCount;I++){
        int32 Id;
        Reader<<Id;
        if(Reader.IsError()||Id<0||Id>=Total||Replaced.Contains(Id))return false;
        Replaced.Add(Id);
    }
    for(int32 I=0;I<SectionCount;I++){
        ANSICHAR Tag[25]={};
        Reader.Serialize(Tag,24);
        int32 Vertices,Triangles;
        Reader<<Vertices<<Triangles;
        if(Reader.IsError()||Vertices<=0||Vertices>500000||Triangles<=0||Triangles>3000000||
           Triangles%3!=0||Reader.TotalSize()-Reader.Tell()<Vertices*24+Triangles*4)return false;
        FPortSection Part;
        Part.Points.Reserve(Vertices);Part.UVs.Reserve(Vertices);
        TArray<FColor> Colors;
        Colors.Reserve(Vertices);
        for(int32 J=0;J<Vertices;J++){
            float X,Y,Z,U,V;
            uint8 RedByte,GreenByte,BlueByte,Alpha;
            Reader<<X<<Y<<Z<<U<<V<<RedByte<<GreenByte<<BlueByte<<Alpha;
            Part.Points.Emplace(X,Y,Z);
            Part.UVs.Emplace(U,V);
            Colors.Emplace(RedByte,GreenByte,BlueByte,Alpha);
        }
        Part.Indices.SetNumUninitialized(Triangles);
        Reader.Serialize(Part.Indices.GetData(),Triangles*4);
        for(int32 Id:Part.Indices)if(!Part.Points.IsValidIndex(Id))return false;
        Part.BuildBasis();
        auto* Mesh=NewObject<UProceduralMeshComponent>(this);
        Mesh->SetCanEverAffectNavigation(false);
        Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Mesh->SetGenerateOverlapEvents(false);
        const FString Surface=FString(TEXT("Room_"))+ANSI_TO_TCHAR(Tag);
        const bool Span=Surface==TEXT("Room_spanCars");
        const bool Boat=Surface==TEXT("Room_launch");
        const bool Coast=Span||Boat||Surface==TEXT("Room_shoal")||Surface==TEXT("Room_strandClub");
        // The far bank is its own batch across the sound, more than
        // 840 m away. Other promenade meshes keep the original range.
        const bool OuterBank=Surface==TEXT("Room_strandClub") && Part.Points[0].Y>85000.;
        Mesh->SetCullDistance(OuterBank?230000.f:Coast?84000.f:19400.f);
        Mesh->SetCastShadow(!Span&&Surface!=TEXT("Room_lamp")&&Surface!=TEXT("Room_coralLight")&&Surface!=TEXT("Room_pane")&&Surface!=TEXT("Room_officeGlass"));
        Mesh->CreateMeshSection(0,Part.Points,Part.Indices,Part.Normals,Part.UVs,Colors,Part.Tangents,false);
        const bool Ball=Surface==TEXT("Room_basketball");
        const bool Club=Surface==TEXT("Room_court");
        auto* Finish=Tint(Club?TEXT("ada6aa"):TEXT("ffffff"),(Ball||Club)?FString(TEXT("Room_flat")):Surface);
        // The shopfront has two layers of glazing. Keep the street visible
        // through both and avoid lighting the pane with the room's sky fill.
        if(Finish&&Surface==TEXT("Room_pane"))Finish->SetScalarParameterValue(TEXT("Glazing"),.075f);
        if(Finish&&Surface==TEXT("Room_fitout"))OfficeActivity=Finish;
        if(Finish&&Surface==TEXT("Room_loungeGuests"))OfficeDetail=Finish;
        if(Ball){
            CourtBall=Mesh;
            Mesh->SetMobility(EComponentMobility::Movable);
            Mesh->SetCullDistance(10300.f);
            if(!CourtPath.IsEmpty())Mesh->SetWorldLocation(FVector(CourtPath[0]));
        }
        if(Span){
            SpanTraffic=Finish;
            Mesh->SetBoundsScale(1.08f);
        }
        if(Boat){
            ExcursionBoat=Mesh;
            Mesh->SetMobility(EComponentMobility::Movable);
            Mesh->SetWorldLocation(FVector(-137100.,-5500.,-32.));
        }
        Mesh->SetMaterial(0,Finish);
        Mesh->RegisterComponent();
    }
    if(Reader.IsError()||Reader.Tell()!=Reader.TotalSize())return false;
    // Local, non-shadowing fixture pools. The movable sun provides direct shadows.
    auto Fixture=[this](double X,double Z,float Height,float Radius,float Strength,FLinearColor Hue,bool SkyFill=false){
        auto* Lamp=NewObject<UPointLightComponent>(this);
        Lamp->SetMobility(EComponentMobility::Movable);
        Lamp->SetWorldLocation(FVector(-Z*100.,X*100.,Height*100.));
        Lamp->SetCastShadows(false);
        Lamp->SetAttenuationRadius(Radius*100.f);
        Lamp->SetSourceRadius(SkyFill?86.f:24.f);
        // Broad indirect daylight arrives through the whole opening.
        // Specular reflections should come from the window and fixtures.
        if(SkyFill){
            Lamp->SetSpecularScale(0.f);
            Lamp->SetAffectTranslucentLighting(false);
        }
        Lamp->SetIntensityUnits(ELightUnits::Candelas);
        Lamp->SetIntensity(Strength);
        Lamp->SetLightColor(Hue);
        Lamp->RegisterComponent();
        return Lamp;
    };
    for(int Sign:{-1,1}){
        for(int J=0;J<5;J++)
            Fixture(-39.5+Sign*11.94,30.5+J*4.02,2.58f,4.f,7.6f,FLinearColor(1.f,.65f,.35f));
        for(int Side:{-1,1}){
            Fixture(-39.5+Sign*14.42,39.5+Side*3.32,2.29f,3.75f,11.f,FLinearColor(1.f,.68f,.39f));
            Fixture(-39.5+Sign*11.86+Side*1.47,52.535+Side*1.88,2.59f,4.45f,10.5f,FLinearColor(1.f,.87f,.69f));
        }
        Fixture(-39.5+Sign*4.0,36.3,3.45f,6.2f,19.f,FLinearColor(1.f,.11f,.38f));
        Fixture(-39.5+Sign*6.4,-40.,3.75f,9.f,27.f,FLinearColor(1.f,.76f,.49f));
        Fixture(39.5+Sign*6.4,39.5,3.72f,9.f,23.f,FLinearColor(.81f,.91f,1.f));
    }
    // Diffuse sky over the parking court. Lift the centre away from the
    // entrance so the threshold still shows the pavement below the glass.
    CourtyardBounce=Fixture(-67.4,49.55,6.38f,16.9f,524.f,FLinearColor(.865f,.934f,1.f),true);
    // Diffuse skylight from the glazed diner entrance. The two lights
    // flank the opening, so the center of the aisle retains its sun patch.
    for(float Z:{51.12f,53.98f})
        Fixture(-55.8,Z,2.6f,7.1f,12.f,FLinearColor(.84f,.93f,1.f),true);
    return true;
}
