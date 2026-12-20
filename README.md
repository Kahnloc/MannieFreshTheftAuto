# Breakline · Browser playtest 20

[Download the portable browser game for Windows](https://github.com/Kahnloc/MannieFreshTheftAuto/releases/download/browser-playtest-20/Breakline-Browser-20-Win64.zip) or [get native Unreal build 118](https://github.com/Kahnloc/MannieFreshTheftAuto/releases/tag/unreal-118-win64).

## Play on Windows

1. Extract the whole browser ZIP.
2. Open **Match → Practice.cmd** and keep the launcher window open.
3. Enter a callsign and choose **Enter Match** to play with six bots. If the game window does not open, paste the local address shown by the launcher into Chrome or Edge.

The ZIP includes the local match server and its Windows x64 Node.js runtime. This is a browser game that uses a live server for game rules and motion. Opening an HTML file directly will not start a match. Earlier in-game labels may still say Playtest 19.

## Run from source

With Node.js 24 installed, run these commands from the project root.

```sh
node Match/server.mjs --bots=6
```

Open the local address printed by the server. Stop the match with Ctrl+C. The server binds to the local computer by default.

## Test or build

Run the standalone tests from PowerShell.

```powershell
node --test (Get-ChildItem -LiteralPath Tests -Filter '*.test.mjs').FullName
```

On Windows, `./Tools/Playtest.ps1` obtains and verifies the Windows runtime, runs the tests, and creates the portable ZIP under Dist. The browser client lives in Match/public and the game simulation in Match/game.mjs. See [credits](CREDITS.md) and [driving controls](DRIVING.md).

