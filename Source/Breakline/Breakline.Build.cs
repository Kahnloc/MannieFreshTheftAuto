using UnrealBuildTool;
public class Breakline : ModuleRules
{
    public Breakline(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PrivateDependencyModuleNames.Add("RenderCore");
        PublicDependencyModuleNames.AddRange(new[] {
            "Core", "CoreUObject", "Engine", "InputCore", "WebSockets", "Json", "ProceduralMeshComponent",
            "MeshDescription", "StaticMeshDescription"
        });
    }
}
