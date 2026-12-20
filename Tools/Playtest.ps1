[CmdletBinding()]
param([switch]$SkipZip)
$ErrorActionPreference='Stop'
$Root=Split-Path $PSScriptRoot -Parent
$Match=Join-Path $Root 'Match'
$Dist=Join-Path $Root 'Dist'
$Runtime=Join-Path $Match 'runtime'
$Binary=Join-Path $Runtime 'node.exe'
$Expected='48D1892809AC34D21AED7B21B3FBF6D6A4273B34A6637215E02F2D8FCEFCB38E'
New-Item -ItemType Directory -Force -Path $Dist,$Runtime | Out-Null
if (!(Test-Path -LiteralPath $Binary)) {
    Invoke-WebRequest -Uri 'https://nodejs.org/dist/v24.24.0/win-x64/node.exe' -OutFile $Binary
}
if ((Get-FileHash -LiteralPath $Binary -Algorithm SHA256).Hash -ne $Expected) { throw 'Incorrect Windows Node runtime hash' }
$License=Join-Path $Runtime 'LICENSE.txt'
if (!(Test-Path -LiteralPath $License)) {
    Invoke-WebRequest -Uri 'https://raw.githubusercontent.com/nodejs/node/v24.24.0/LICENSE' -OutFile $License
}
& $Binary --test (Get-ChildItem -LiteralPath (Join-Path $Root 'Tests') -Filter '*.test.mjs').FullName
if ($LASTEXITCODE) { throw 'Tests failed' }
Copy-Item -LiteralPath (Join-Path $Root 'CREDITS.md') -Destination (Join-Path $Match 'public\credits.txt')
if ($SkipZip) { return }
$Zip=Join-Path $Dist 'Breakline-Playtest-Win64.zip'
tar.exe -a -cf $Zip -C $Root Match CREDITS.md
if ($LASTEXITCODE) { throw 'Could not build playtest bundle' }
Write-Host "Extract $Zip and open Match\Host.cmd"

