[CmdletBinding()]
param([string]$Engine=$env:UE_ROOT,[switch]$CheckOnly,[ValidatePattern('^[0-9]{3,}$')][string]$Checkpoint,[string]$OutputDirectory)
$ErrorActionPreference='Stop'
$ProjectDir = Split-Path $PSScriptRoot -Parent
$Project = Join-Path $ProjectDir 'Breakline.uproject'
if (!$Engine) {
    $install = Get-ItemProperty 'HKLM:\SOFTWARE\EpicGames\Unreal Engine\5.6' -ErrorAction SilentlyContinue
    $Engine = $install.InstalledDirectory
}
if (!$Engine) { $Engine = 'C:\Program Files\Epic Games\UE_5.6' }
$UAT = Join-Path $Engine 'Engine\Build\BatchFiles\RunUAT.bat'
$Build = Join-Path $Engine 'Engine\Build\BatchFiles\Build.bat'
$Editor = Join-Path $Engine 'Engine\Binaries\Win64\UnrealEditor-Cmd.exe'
$BuildMaterials = Join-Path $PSScriptRoot 'UnrealMaterials.py'
$Content = Join-Path $ProjectDir 'Content\City\PortSol.json'
if (!(Test-Path -LiteralPath $Content)) { throw 'Missing baked PortSol.json' }
if (!(Test-Path -LiteralPath $UAT) -or !(Test-Path -LiteralPath $Build) -or !(Test-Path -LiteralPath $Editor)) {
    throw "Unreal 5.6 build tools not found in $Engine. Supply -Engine with your UE_5.6 installation path."
}
if (!(Test-Path -LiteralPath (Join-Path $Engine 'Engine\Source\Runtime\Core\Public\CoreMinimal.h'))) {
    throw 'Unreal C++ headers not found. Check the Engine Source option in Epic Games Launcher.'
}
if (!(Test-Path -LiteralPath $BuildMaterials)) { throw 'Missing Tools/UnrealMaterials.py' }
foreach ($Bake in 'District.bin','Grove.bin','Venues.bin','Promenade.bin','Sleeves.bin','Looks.bin') {
    if (!(Test-Path -LiteralPath (Join-Path $ProjectDir "Content\City\$Bake"))) { throw "Missing city data $Bake. See the Unreal client instructions in README.md." }
}
if ($CheckOnly) { Write-Host "Unreal Editor, build scripts and city found."; return }
$Suffix = if ($Checkpoint) { "-$Checkpoint" } else { '' }
if (!$OutputDirectory) { $OutputDirectory = Join-Path $ProjectDir 'Dist' }
elseif (!$Checkpoint -or ![System.IO.Path]::IsPathRooted($OutputDirectory)) {
    throw 'A custom output directory requires an absolute path and a new checkpoint.'
}
$Archive = Join-Path $OutputDirectory "Unreal$Suffix"
$Zip = Join-Path $OutputDirectory "Breakline-Unreal$Suffix-Win64.zip"
if ($Checkpoint -and ((Test-Path -LiteralPath $Archive) -or (Test-Path -LiteralPath $Zip))) {
    throw "Use a new checkpoint. Windows build $Checkpoint already exists."
}
& $Build BreaklineEditor Win64 Development "-Project=$Project" -WaitMutex
if ($LASTEXITCODE) { throw 'Unreal editor target build failed' }
# Generate graph-based .uasset materials before cooking. Python runs only in
# the editor commandlet. The packaged client has no Python dependency.
& $Editor $Project -run=pythonscript "-script=$BuildMaterials" -unattended -nosplash -nop4 -nullrhi -stdout
if ($LASTEXITCODE) { throw 'Port Sol material generation failed. See Saved/Logs/Breakline.log.' }
foreach ($surface in 'Asphalt','Paving','CurtainWall','Office','Shopfront','Concrete','Marking','Paint','Glow','Bodywork','Headlight','RearLens','Windshield','Fire','Smoke','Concert','Water','Mapped_runner','Electrified',
    'Sleeve0','Sleeve1','Sleeve2','Sleeve3','Sleeve4','Sleeve5',
    'Outfit0','Outfit1','Outfit2','Outfit3','Outfit4','Outfit5') {
    $material = Join-Path $ProjectDir "Content\PortSolGenerated\M_$surface.uasset"
    if (!(Test-Path -LiteralPath $material)) { throw "Missing generated material $material" }
}
# The cooker can return success after replacing a broken shader with the
# engine default. Inspect this cook's own stream before creating the ZIP.
$ShaderFailures = [System.Collections.Generic.List[string]]::new()
& $UAT BuildCookRun "-project=$Project" -noP4 -platform=Win64 -clientconfig=Shipping -nodebuginfo -build -cook -stage -pak -archive "-archivedirectory=$Archive" -prereqs -map=/Engine/Maps/Entry -utf8output 2>&1 |
    ForEach-Object {
        if ($_ -match 'Failed to compile Material|doesn.t have a valid ShaderMap|LogShaderCompilers: Error|LogMaterial: Error') {
            $ShaderFailures.Add([string]$_)
        }
        Write-Output $_
    }
if ($LASTEXITCODE) { throw 'Unreal packaging failed' }
if ($ShaderFailures.Count) {
    throw "Unreal substituted a material or failed to compile a shader. No ZIP was created. $($ShaderFailures[0])"
}
$Windows = Join-Path $Archive 'Windows'
if (!(Test-Path -LiteralPath (Join-Path $Windows 'Breakline.exe'))) { throw "Expected Windows client missing. Inspect $Archive" }
& (Join-Path $PSScriptRoot 'Playtest.ps1') -SkipZip:([bool]$Checkpoint)
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Join.ps1'),(Join-Path $PSScriptRoot 'Join.cmd'),(Join-Path $PSScriptRoot 'Play.cmd'),(Join-Path $PSScriptRoot 'Native.mjs'),(Join-Path $ProjectDir 'CREDITS.md') -Destination $Windows
$HostDir = Join-Path $Windows 'Match'
New-Item -ItemType Directory -Force -Path $HostDir | Out-Null
Copy-Item -Path (Join-Path $ProjectDir 'Match\*') -Destination $HostDir -Recurse -Force
tar.exe -a -cf $Zip -C $Archive Windows
if ($LASTEXITCODE) { throw 'ZIP creation failed' }
Write-Host "Share $Zip with friends. Extract the Windows folder and run Play.cmd to practice, host or join."

