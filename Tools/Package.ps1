[CmdletBinding()]
param([string]$Engine=$env:UE_ROOT,[switch]$CheckOnly)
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
if ($CheckOnly) { Write-Host "Unreal Editor, build scripts and city found."; return }
$Archive = Join-Path $ProjectDir 'Dist\Unreal'
& $Build BreaklineEditor Win64 Development "-Project=$Project" -WaitMutex
if ($LASTEXITCODE) { throw 'Unreal editor target build failed' }
# Generate graph-based .uasset materials before cooking. Python runs only in
# the editor commandlet. The packaged client has no Python dependency.
& $Editor $Project -run=pythonscript "-script=$BuildMaterials" -unattended -nosplash -nop4 -nullrhi -stdout
if ($LASTEXITCODE) { throw 'Port Sol material generation failed. See Saved/Logs/Breakline.log.' }
foreach ($surface in 'Asphalt','Paving','CurtainWall','Office','Shopfront','Concrete','Marking','Paint','Glow','Bodywork','Headlight','Windshield','Fire','Smoke','Water','Mapped_runner','Electrified') {
    $material = Join-Path $ProjectDir "Content\PortSolGenerated\M_$surface.uasset"
    if (!(Test-Path -LiteralPath $material)) { throw "Missing generated material $material" }
}
& $UAT BuildCookRun "-project=$Project" -noP4 -platform=Win64 -clientconfig=Shipping -nodebuginfo -build -cook -stage -pak -archive "-archivedirectory=$Archive" -prereqs -map=/Engine/Maps/Entry -utf8output
if ($LASTEXITCODE) { throw 'Unreal packaging failed' }
$Windows = Join-Path $Archive 'Windows'
if (!(Test-Path -LiteralPath (Join-Path $Windows 'Breakline.exe'))) { throw "Expected Windows client missing. Inspect $Archive" }
& (Join-Path $PSScriptRoot 'Playtest.ps1')
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Join.ps1'),(Join-Path $PSScriptRoot 'Join.cmd'),(Join-Path $PSScriptRoot 'Play.cmd'),(Join-Path $PSScriptRoot 'Native.mjs'),(Join-Path $ProjectDir 'CREDITS.md') -Destination $Windows
$HostDir = Join-Path $Windows 'Match'
New-Item -ItemType Directory -Force -Path $HostDir | Out-Null
Copy-Item -Path (Join-Path $ProjectDir 'Match\*') -Destination $HostDir -Recurse -Force
$Zip = Join-Path $ProjectDir 'Dist\Breakline-Unreal-Win64.zip'
tar.exe -a -cf $Zip -C $Archive Windows
if ($LASTEXITCODE) { throw 'ZIP creation failed' }
Write-Host "Share $Zip with friends. Extract the Windows folder and run Play.cmd to practice, host or join."

