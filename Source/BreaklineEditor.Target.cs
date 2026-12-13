using UnrealBuildTool;
public class BreaklineEditorTarget : TargetRules
{
    public BreaklineEditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.V5;
        IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_6;
        ExtraModuleNames.Add("Breakline");
    }
}
