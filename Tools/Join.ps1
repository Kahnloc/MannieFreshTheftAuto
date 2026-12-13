$ErrorActionPreference = 'Stop'
$invite = Read-Host 'Paste the Breakline link from Host.cmd'
if ($invite.Trim() -notmatch '^http://([A-Za-z0-9.-]+:[0-9]{1,5})/#([0-9a-f]{12})$') { throw 'Use the complete link including the room code.' }
$address = $Matches[1]
$room = $Matches[2]
$runner = (Read-Host 'Callsign').Trim() -replace '[^A-Za-z0-9_.-]', ''
if (!$runner) { $runner = 'Runner' }
Write-Host 'Springboard launches you farther at speed. Every KO refreshes it. An aerial KO also stores one extra launch.'
Write-Host 'With Tersla Bullets, press F to charge shots for 5s and start a 15s cooldown. Hits slow targets by 35% for 3s, or 50% for 5s during Springboard flight.'
Write-Host 'Get two enemy KOs while charged to reset the active timer to 5s once per use. The cooldown continues.'
$special = Read-Host 'Enter 0 for Dash, 1 for Launch, 2 for Barricade, 3 for Springboard or 4 for Tersla Bullets'
if ($special -notmatch '^[01234]$') { $special = 0 }
$game = Join-Path $PSScriptRoot 'Breakline.exe'
if (!(Test-Path -LiteralPath $game)) { throw 'Join.cmd belongs next to the packaged Breakline.exe.' }
& $game "-MatchHost=$address" "-Room=$room" "-Runner=$runner" "-Special=$special"

