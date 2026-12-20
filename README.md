# Breakline — Port Sol

An original free-for-all prototype with an authoritative 60 Hz match server, a playable Three.js browser client and a native Unreal Engine 5.6 C++ client. The two clients use the same server. Both clients have joined local matches on Windows. The browser playtest ZIP and the Unreal Windows ZIP have separate launchers. Building the native client from source requires the Windows C++ toolchain and Unreal Editor. Playing the packaged client requires neither.

## Playtest 19

Start a fresh match and look for **PLAYTEST 19** in the lobby. To test online with friends, open **Host online with bots.cmd** and share the new invite link. An older host keeps its previous rules.

### Port Sol traffic

The seven city cars and two street bikes have new Meshy Pro models. Look for the Strada GT coupe, the boxy Mesa 4x4, the yellow City Cab, the low Vector R, the Outrider pickup, the PortPost Relay van and the number 07 Zip Sport. The Velo 900 has a forward riding position and the Drifter has a lower saddle and forward foot controls. The Mercedes, Ferrari, Aprilia and Ducati keep their original models. Handling, collision dimensions and damage rules are unchanged.

The 27 finished GLBs are included. To rebuild them, extract the separate Meshy vehicle source archive and run `node Tools/port-motors.mjs <raw-folder>` with sharp and meshoptimizer 1.3 installed. The importer validates each source against `Tools/port-motors.json`, fits the wheel assemblies and creates the mobile and distance meshes. Then run `node Tools/bake.mjs --traffic` to update those nine vehicles' native geometry and textures. The browser paints liveries at runtime. Run `node Tests/traffic-preview.cjs` with Playwright and Chrome to render the lineup. Optional arguments are `mobile`, `distant`, `rolling` and `rear`.

### Street cast and skyline

Choose any of the six new Meshy Pro characters beside your callsign. Press **V** to check the character and motion in third person. Each look has the same stats. The eleven equipment slots have new firing effects, weapon motion and reload gestures. Rush, Breaker, Torque and Echo also have new models. These changes apply to the browser build.

Look up from Sol Plaza for the stepped Tideline Hotel, copper fins behind Rio and the yellow tower crane near Helios. Eleven towers inspired by the Meshy scenes have rebuilt facades with recessed office windows, sunshades, planted terraces and rooftop equipment. Look for the red steel frame beneath the crane at Foundry and the bronze screens at Pacific. The three original streetscapes are on illuminated plinths inside **Helios Gallery**. The new upper floors are scenery. The three existing playable interiors, traffic and navigation are unchanged.

### Crashes and rider ejection

At the first Sol Plaza spawn, the Aprilia is on the left and the Ducati on the right. In the game, hit a parked car squarely at 90–115 km/h and compare that with a shallow scrape at the same speed. A sudden change of velocity can throw a rider. The camera follows the tumble, landing, slide and recovery. Each hard contact and the distance slid can cost health. Press **E** or tap **Drive** by a fallen motorcycle to get back on.

In a car, hard impacts can hurt you in the seat. Extreme frontal stops can send you through the windshield. A bent front axle can pull the steering toward the damaged corner. Engine damage reduces power and can produce smoke even while the body has plenty of durability left. See [the crash study and measurements](DRIVING.md#crash-response-in-playtest-13) for details.

### Driving and motorcycles

All thirteen vehicles have individual steering, braking, gearing and tyre behaviour. A small thumb movement steers gently on mobile. The gauge below the speed readout shows revs and changes colour near the next shift. Use **Space** to break rear grip and release it to let the tyres catch. On bikes, hold **Shift + W** or the mobile **Lift** button to raise the front wheel. Ease off before turning. The camera follows the slide and the engine note drops during upshifts.

See [the handling study and vehicle measurements](DRIVING.md) for the reference material, previous and current sprint times, stopping distances and repeatable tests.

### Sol Plaza interiors

The invisible perimeter is 140 metres from the central crossing in each direction. The 280 × 280 metre play area includes the four blocks, their perimeter roads, all 16 spawn points, 26 equipment pickups, 22 grenade refills and two fixed launch pads. Players, bots and occupied vehicles stay inside. You can slide along the boundary or reverse away without taking crash damage. Background traffic continues across the edge.

From the main crossing, look for the three illuminated entrances. The minimap shows each floor plan and the district label changes indoors. The northeast corner remains an outdoor plaza.

| Building | Position | Minimap | Routes and landmarks |
| --- | --- | --- | --- |
| Tideline Hotel | Northwest | Gold | Cut through reception, pass the lifts or flank through the two side lounges. |
| Río Club | Southwest | Pink | Cross the dance floor, jump onto the DJ stage or circle the bar through the booths. |
| Helios Gallery | Southeast | Aqua | Weave around the sculpture plinths and use the exhibition walls to approach from another angle. |

Each ground floor has four wide entrances, eight vaultable window bays and a pickup. Bots can enter from the street, switch to a window when a door is blocked, break line of sight behind furniture and return to street patrols. Window sills stop low shots. The upper floors and other storefronts remain scenery.

The browser adds new stone, plaster, wood and tile surfaces, planted balconies, fire escapes, more detailed street fronts and lit venue signs. Stationary light spill and contact shade complement dynamic shadows and a local light on moving actors. The portable build includes smaller mobile texture sets. Both clients now share the interior layouts and furnishings, detailed facade geometry and the tree placements through the native city exports. Materials, lighting and effects vary by client.

### Previous combat and networking changes

- All six characters are 6.5% larger on foot. A little extra sky light separates distant silhouettes from the street. The scale stays fixed at all distances. Riders keep their seat fit and first-person hands keep their camera rig.
- The server checks fourteen body regions from the animated joints, including crouched, sliding and airborne poses. Arms and boots count as regular hits. Only the head gives critical damage on eligible profiles. Cosmetic flinches do not move the critical zone. Characters still share the same 250 HP and movement speed, following the all-round role of the [Medium build](https://www.thefinals.wiki/wiki/Builds). The scale is a Port Sol tuning choice.
- The browser now draws other players between timestamped snapshots, corrects small local errors gradually and interpolates local movement between simulation ticks. Vehicle refreshes are spread across five seconds. Large teleports, vehicle transitions and respawns reset smoothing.
- The balance pass changes range, spread, recovery, timings and damage across the eleven profiles. **Meridian** now deals 42 at full damage. **Breaker** keeps a fixed pattern while moving and full pellet damage through 20 metres. **Halo** fires sooner but a critical hit does 227.5, leaving a full-health target alive. Slow follow-up hits can count toward the same damage number.

### Returning controls and equipment

- Tap **C** to toggle crouch. Press either **Shift** key to clear the toggle immediately, even while stationary. Holding Shift prevents C from latching. At sprint speed C still slides, then you stand. Either **Ctrl** key crouches while held independently of the toggle.
- All eleven equipment slots use individually textured 3D models with smaller mobile versions. First person, other players and street pickups share the same art. The in-world LCD has been removed. The HUD shows your remaining rounds. View the [asset credits](CREDITS.md) for each slot.
- The browser uses dedicated first-person poses on all eleven models. Each close-up has its own wrist angles, glove fit, sleeve framing and reload motion. Press **V** to switch to the full-body view.
- Walk through a gold **+2 FRAGS** pickup to restore up to two grenades, capped at three. Full players leave it for someone else. Gold plus signs on the minimap mark available pickups. Each of the 208 shared sites returns ten seconds after collection. Look near the crosswalk to the right of the starting position at Sol Plaza.
- Click the portrait by your callsign to choose Cruz, Jade, Miles, Rae, Stone or Noa. The browser remembers the choice and the room sees it after every respawn. All six use the same movement and 250 HP. In the Unreal launcher, use **Player outfit** to select the same on-foot characters. Press **V** on desktop or tap the camera button on touch to switch views.

### Vehicle impacts and explosions

- A fresh car takes **three direct hits** from Comet or Sunburst to destroy. A fresh motorcycle takes **two**. Both launchers count toward the same total. Splash and crashes can reduce the number of hits a damaged vehicle survives.
- Comet has a short amber flash and a curved smoke trail. Sunburst has a longer flame and a denser wake. Wrecks throw sparks through the expanding fireball, then burn and cast flickering light on the road.

- Parked and occupied vehicles can slide, turn and push one another through a pileup. A corner hit can spin a car. Traffic brakes and tries to return to its lane. The previous damage cap still applies.
- Bins, parking meters, hydrants and streetlights break away from their mounts. The server records 3,072 of these objects and sends each change to the room. After 28 seconds an object can return once the original spot is clear. Fallen props are visual debris. Buildings, large trees and fixed scenery stay in place.
- Explosions can shove vehicles and street furniture. The browser renders animated fire, drifting smoke, sparks, flying chips, dust and fading pavement marks. Vehicle wrecks have taller and longer-lived plumes. Mobile uses a smaller effects pool.
- The new Port Sol 03 skin, effects and falling street furniture are browser features. The native project's shared city data and trajectory guide have been updated. Check the evidence log for the native features tested in each build.

### Grenade reference and measurements

The damage curve follows Embark's published [165 maximum damage](https://www.reachthefinals.com/patchnotes/12-00), [2.75 m and 5.5 m radii](https://www.reachthefinals.com/patchnotes/900) and [linear falloff](https://www.reachthefinals.com/patchnotes/340). Ground bursts measure distance to the nearest height on the player's vertical centre line. A target at 4.125 m takes 83 damage after rounding. Cover blocks the blast. Each life starts with three charges. Only pickups restore charges before respawn.

The two throws, preview and delayed burst follow the [community description of in-game grenades](https://www.thefinals.wiki/wiki/Grenades). The 2.5-second timer, flight parameters and bounce strengths are Breakline estimates. The guide ends at the first contact or at the burst if it happens in midair. A wall redirects the throw more sharply than a vehicle or runner. Ground impacts turn into shorter hops and then a roll. Contact itself deals no damage.

| Standing on flat ground in Breakline | First contact | Burst distance from start |
| --- | ---: | ---: |
| Level overhand throw | 13.75 m | 27.81 m |
| Level short toss | 2.02 m | 3.61 m |
| Longest distance measured in each column | 44.70 m | 51.88 m |

The last row gives separate maxima from a sweep of 91 camera elevations. All distances are horizontal. Run `node --test Tests/frags.test.mjs Tests/momentum.test.mjs` to reproduce the checks. With Playwright and Chrome installed, `node Tests/visual-effects.cjs` captures the grenade, two explosion types and a streetlight collision in `Dist`.

### Vehicle preview and city

Use the two arrows in the upper-right of the lobby or the left and right arrow keys to preview the featured vehicles. Enter the match and walk to one of them to drive. The preview does not change your spawn or reserve a vehicle.

The new vehicle models depict an early Ferrari 348 TB, a 1990 Mercedes-Benz 190 E Evolution II and a red 1999 Ducati 748 Biposto. The Ducati has a lower riding pose in the browser. Both geometry levels are exported to the Unreal project. The Ferrari uses an original numeric badge.

Port Sol has café terraces, three-dimensional projecting signs, panoramic shop windows, scanned brick finishes, lower afternoon sunlight, contact shadows beneath the wheels and reflections made from a capture of the city centre. The reflections use a single fixed panorama with a position adjustment. They do not reproduce changing traffic or every street. Shop interiors and outdoor tables are scenery.

These city features and the lobby preview are browser-specific. The visual regression tools include `node Tests/showcase.cjs` for the four lobby views and `node Tests/vehicles-client.cjs` for wheel spacing and damage checks. With Sharp installed and the credited Poly Haven files available, `node Tools/storefront-art.cjs [folder]` packs the shop maps. With Chrome and Playwright installed, `node Tools/probe.cjs` rebuilds the city reflections. The finished assets are included.

### SXV 550 and Port Sol

The red and black 2008 street version inspired the rebuilt Aprilia. The full model has an approximately 1.491 m wheelbase, a 1.395 m mirror height, a red saddle, new frame and swingarm, V-twin, twin tail outlets, road tyres, wire spokes and wave rotors. The original 1.25 m collision height excludes the mirrors. Traffic and players now use a taller supermoto riding pose in the browser. Vehicle durability, speed, bot behaviour and the game rules are unchanged from 04.2.

The Chrome client adds parallax office interiors, reflections, varied rooflines, shop entrances and awnings, worn street paint, storm drains, a landscaped plaza, palms, mountain ridges and an animated shoreline. The beach beyond the seawall is scenery. High and Ultra add contact shading and highlight diffusion on supported GPUs. The lobby uses a shallow depth of field. The in-match camera keeps the full view in focus.

The native export includes both detail levels of the new motorcycle. The new city rendering and rider fit are browser features. See [credits and modeling references](CREDITS.md).

### Visual checks

With Playwright and Chrome installed, run `node Tests/city-preview.cjs hero ride boulevard gallery high water` for fixed camera views under `.work`. The preview overrides the lobby camera in memory and renders the same scene without the game HUD. Use `node Tests/screen.cjs --settings --actions --pair` to check the live client, all graphics profiles and two players.

### Bot behaviour

The six bots have individual reaction times, aim correction speeds and firing rhythms. They sample visible motion, hesitate before dodging, pause between strafes and sometimes miss a quick change in direction. Their field of view narrows while aiming. An occasional radar check or a nearby shot can give a bot a rough location to investigate. After losing sight they search the last observed position for up to 1.2 seconds and need time to line up a shot when the target reappears. Bots can spot opponents up to 70 metres away and fire the starter within 40 metres.

### Vehicle durability

A 21-point Tempest hit costs the vehicle 7 points. A fresh Aprilia SXV 550 takes 39 of these hits before it starts burning. Riders remain exposed and take normal player damage. A rider can be eliminated while the motorcycle survives.

Impacts at closing speeds of 10 m/s or less cause no collision damage. Only the strongest impact in a 0.75-second pileup counts, up to 15% of maximum durability. Repeated crashes still add up. At 10% remaining, a fire warning gives you up to eight seconds to exit with **E**. Further damage can destroy the vehicle sooner.

### Vehicles at Sol Plaza

The first player starts at the crosswalk. Look slightly ahead on the left for the Mercedes-Benz 190 E Evo II and on the right for the Ferrari 348 TB. The Aprilia SXV 550 is directly left and the Ducati 748 directly right. Walk beside one and press **E**. All four also appear in moving traffic. The open models are custom interpretations. Proportions, handling, paint, trim and collision are tuned for Port Sol. The models approximate the real vehicles.

| Vehicle | In-game feel |
| --- | --- |
| Mercedes-Benz 190 E Evo II | Sturdier sedan with progressive acceleration |
| Ferrari 348 TB | Lower, faster mid-engine coupe with less crash protection |
| Aprilia SXV 550 | Light supermoto with the quickest turn-in |
| Ducati 748 | Fastest bike on the straights with more measured steering |

### New abilities

Choose a special in the lobby and press **F** in a match. Everyone keeps 250 HP and the same base movement speed.

| Ability | Effect | Cooldown from activation |
| --- | --- | --- |
| Springboard | Launch with your current momentum. Every enemy KO restores the primary charge. An airborne KO also stores one extra launch, including during a regular jump. | 7 seconds |
| Tersla Bullets | For 5 seconds, direct hits slow the opponent by 35% for 3 seconds. Hit someone during a Springboard flight to slow them by 50% for 5 seconds. Score two enemy eliminations while charged to restore the full five seconds once. | 15 seconds |

For maximum range, sprint with **Shift + W**, jump with **Space**, hold **C** as you land and press **F** during the slide. Expect about 35 metres from a sprint or 39 metres with the combo on flat ground. Press **A** or **D** in flight to bank away from an opponent’s line of sight. Releasing the keys preserves momentum. Steering does not add speed. Each press of **F** spends one launch. The cyan reserve is used before the regular charge. The seven-second cooldown starts when you spend the last charge. The reserve survives landing, ground KOs and vehicle trips. You can hold one extra launch at a time, and lose it on elimination. The original Launch ability is also available.

Press **F** with Tersla Bullets equipped. For five seconds, electric filaments run over the character and arcs follow the limbs. Use **V** to see the full effect. The first-person gloves and a charged motorcycle rider carry the same effect. Other players see it too. The effect ends with the charge or on elimination. The counter beside your health shows progress toward two eliminations. The second one resets the active duration to five seconds. Any credited enemy KO counts while charged. A third or fourth KO will not extend it again. The original 15-second cooldown keeps running from activation.

Tersla affects horizontal movement. It preserves gravity and jump height. Repeat hits refresh the duration without multiplying the effect. The stronger penalty takes priority when both are active. Travelling projectiles retain the charge they had when fired. Splash damage alone does not apply the slow. The HUD displays the timers for the shooter and affected player.

### Combat and graphics

The opening **Comet** pickup is within reach of the first player's crosswalk spawn. Press **E**, hold **right mouse** for the impact preview and click once per shot. Its five rounds travel in an arc and explode on contact. A direct hit deals 105 once, with no extra splash to that target. Nearby splash falls from 79 at 0.5 m to 11 at 3 m and respects cover. Reload one round at a time with **R**. Click to interrupt once a round is ready. All eleven profiles have individual movement spread, firing feedback and recovery.

**Hand grenades** are separate from your weapons and special ability. Each life starts with three charges, with no cooldown. Tap **G** to throw, or hold **G** to preview the first bounce. Hold **right mouse** as well for a short toss. Release **G** to throw or press **Q** to cancel. The 2.5-second timer starts on release. The blast deals up to 165 inside 2.75 m and fades to zero by 5.5 m. Cover blocks it. You can hurt yourself. Respawning restores three charges.

The starting **Tempest is hitscan**. An instant trace and surface effects show each resolved shot. The two travelling profiles are Sunburst and Comet, which have visible trails and an in-flight indicator. The lower right of the HUD identifies the current mode and delivery. The sight shows the central aim direction. Spread still applies when moving, firing a sustained sequence or firing from the hip.

The browser responds to fire locally, then uses the host's results for damage, hit indicators, impacts and eliminations. Hitscan uses the displayed tick with up to 250 ms of player pose history, including interpolation time. Cover, spawn protection, life changes and travelling projectiles stay live. Hits against the same target in a short sequence accumulate into one number. Reloads can be interrupted with a fresh click if rounds remain. Swap and reload states stay synchronized, and switching weapons preserves their separate cooldowns.

All competitors use the same health and movement values. Practice bots choose between human and AI opponents, use cover and pickups, flank, evade traffic and use their abilities. They fight on foot. Civilian vehicles drive separately.

The browser uses HDR lighting, reflections, physical surface maps, 32 photographed facades, grates, street signs and directional building shadows. Twelve sampled clips drive player movement, jump and landing poses, flinches and elimination falls. Clothing, equipment and close vehicles use extra surface detail. Graphics defaults to High. Ultra raises the rendering resolution limit, shadow resolution and scenery distance. Performance lowers these for slower systems. Use **H** in the lobby or **Esc** during play. Visual quality varies by asset. Some traffic and scenery use simplified generated models, and buildings remain procedural.

## Play now

1. Extract the entire Windows playtest ZIP on one Windows PC. For an internet game, open [Host online.cmd](Match/Host%20online.cmd) or [Host online with bots.cmd](Match/Host%20online%20with%20bots.cmd) inside Match. The latter adds six bots. The first online launch downloads a 56 MB [Cloudflare helper](https://github.com/cloudflare/cloudflared/releases/tag/2026.12.0) into the adjacent `.work` folder and verifies its SHA-256 before use.
2. Keep the console and PC running. In the host's Chrome window choose **Copy invite link**, or copy the entire **Friend link** from the console, including the part after #. The **Play here** address only works on the host PC. You can host from the lobby and join on a phone without adding a PC player.
3. Send the link privately. Anyone with the complete link can join while the host is online. Guests open it directly in current Chrome or Safari with WebGL 2, JavaScript and first-party cookies enabled. No game download, Epic sign-in or VPN is required. Select a callsign and an ability, then **Enter match**. A Windows guest can use a mouse and keyboard in the same match.
4. Press **Ctrl+C** in the host console to shut down the game and tunnel. Restarting creates a fresh address and room key. Closing only the browser leaves the host running. A refreshed guest starts with a new score.

The game uses a temporary [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) for internet playtests. The local game listens on loopback and uses an HTTPS invitation and secure WebSocket for guests. Cloudflare handles the connection. The room key after # authorizes a session cookie. There is no public lobby. Performance depends on the host's upload speed, the devices and the route to the host. If a link expires or the tunnel stops, start the online launcher again and send the new link.

For offline practice on one PC use [Practice.cmd](Match/Practice.cmd). For trusted LAN play only, [Host.cmd](Match/Host.cmd) and [Host with bots.cmd](Match/Host%20with%20bots.cmd) use a local HTTP link. Press **Esc** in a shared match to copy the invite again.

### Phone controls

Touch devices default to **Touch** and **Auto** graphics. Auto adjusts resolution to sustained changes in frame rate. Open the pause menu to see the rendered dimensions, FPS and Reply time. Reply measures how long it took to receive a server update confirming an input, including simulation and transmission time. Choose High or Ultra for fixed higher resolution or Performance for lower load. For the widest field of view, play in landscape. Foldable displays can resize during a match. Release and reapply your thumbs after resizing. On-screen controls work in portrait too.

- Drag anywhere on the left half to walk or strafe. Push farther forward to sprint. The right half turns the camera. Each thumb keeps its role if it crosses the middle.
- Hold the large crosshair to fire and drag it to keep aiming. Tap **ADS** to toggle zoom. **Skill** activates the selected ability. Hold **Frag** to preview, release to throw, or tap **Cancel**.
- Use **Take** or **Drive** near a pickup or vehicle. Steer with the left thumb, hold **Gas** to accelerate, **Brake** to stop or reverse and **Drift** for the handbrake. On motorcycles hold **Lift** for a wheelie.
- Hold the chart for the scoreboard. The camera icon switches view. The pause icon opens settings, including swipe sensitivity and mild aim assist. Assist reduces swipe speed near a visible opponent by up to 18% normally or 24% while fully zoomed. It never turns the camera on its own.
- Mobile uses smaller textures and simplified traffic. Regenerate its texture variants with `node Tools/phone-textures.cjs` using Sharp. `node Tests/touch-client.cjs` checks Chrome and WebKit locally. Add `--internet` only to opt into a temporary public test.

## Controls

In desktop Chrome, click **Enter Match** or **Resume** to start fullscreen play with shortcut protection. [Chrome's Keyboard Lock API](https://developer.chrome.com/docs/capabilities/web-apis/keyboard-lock) requires the game to request fullscreen. Pressing F11 alone leaves the [Chrome close shortcuts](https://support.google.com/chrome/answer/157179?hl=en) active. During gameplay the client requests W, A, S, D and R. It releases them on pause or disconnect. Press **Esc** to reach the menu before intentionally closing the window.

To play in a window, turn off **Fullscreen shortcut protection** under **Controls**. Hold **Z** instead of Ctrl when playing in a window, over a plain HTTP LAN address or in a browser without keyboard capture. This avoids Ctrl+W and Ctrl+Shift+W. During active desktop play the game also requests a browser leave warning. Choose **Cancel** to stay if one appears. Browser support for the warning varies.

| Input | Action |
| --- | --- |
| WASD, mouse | Move or drive, look |
| Either Shift | Clear toggled crouch immediately. Hold while moving forward to sprint. On a bike, hold with W for a wheelie. |
| Ctrl or Z (hold) / C (toggle) | Crouch. Either mode starts a slide at sprint speed. Z is the windowed browser shortcut. |
| Space | Jump, vault low obstacles, handbrake |
| Left mouse, right mouse | Fire, aim or free look while driving |
| R, Q | Reload, swap carried weapons |
| G | Tap for a grenade, hold to preview, release to throw. Right mouse shortens the toss. Q cancels. |
| E | Take a pickup, commandeer a vehicle, exit |
| F | Use the chosen ability |
| V | Toggle shoulder and first-person views on foot |
| Tab | Hold for the live standings |
| Esc | Browser controls and invitation menu, or leave in Unreal |

The match continues during the menu. Blue map markers represent vehicles, red markers show opponents and pale markers show equipment. A cyan bar on an opponent indicates spawn protection.

## What to test

The visible city covers 1,500 × 2,000 metres. All match spawns stay in Sol Plaza. The three central venues have playable ground floors. The full city data includes 325 weapon pickups, 208 grenade refills and 335 vehicle slots across thirteen models. Only locations inside the central perimeter are playable. The 187 traffic vehicles follow crossing lanes with alternating priority. The other 148 start parked. Take over moving traffic with E. Occupied player vehicles cannot be stolen. Crashes use relative impact speed and vehicle mass. Direct hits and blasts can damage the front, rear and both sides. Damage reduces acceleration, traction and steering. At 10% durability or lower, a surviving vehicle burns for up to eight seconds. Press E to escape. A wreck is replaced after twelve seconds. Driving uses separate front and rear tyre forces, load transfer, automatic shifting, speed-dependent steering and surface grip. Traffic slows for moving queues and red lights. Traffic follows fixed streets and wraps at the bounds. Dents, cracked glass and wheel damage approximate the four replicated panel values. This is not a soft-body simulation. There are no pedestrians or building destruction.

All players have 250 HP, a 6.6 m/s sprint, the same movement and the same initial weapons. No class-specific stats. Dash gives a brief directional burst, Launch adds height, and Barricade creates cover for eight seconds when space allows. First shot or vehicle entry ends the two-second spawn shield. Healing starts after nine seconds without damage. Eliminations trigger a roughly three-second respawn. Play continues indefinitely. There is a 16-human connection limit, with optional bots, intended for small friend groups. That limit is not a measured capacity guarantee.

### Combat calibration

Timing tests use the server's firing loop with a stationary 250 HP target, full damage, body hits only and constant aim compensation. The clock starts on the first hit. Falloff, spread, recovery, movement, misses, projectiles and network delay all affect actual fights. These are tuning results for Breakline. The targets are informed by [published community comparisons](https://thefinalsloadout.com/ttk) and [the Season 12 balance notes](https://www.reachthefinals.com/patchnotes/12-00).

| Pickup | Role | Tested seconds |
| --- | --- | ---: |
| Rush | SMG | 0.900 |
| Vista | Sidearm | 1.000 |
| Tempest | Carbine | 1.100 |
| Monsoon | Heavy automatic | 1.200 |
| Echo | Burst | 1.217 |
| Torque | Hand cannon | 1.300 |
| Meridian | Marksman | 1.117 |
| Halo | Precision | 1.283 |
| Breaker | Scatter | 1.667 |
| Comet | Three direct impacts | 1.700 |
| Sunburst | Two direct impacts | 0.933 |

The full-damage and cadence references are the community game data for [Vista](https://www.thefinals.wiki/wiki/V9S), [Tempest](https://www.thefinals.wiki/wiki/AKM), [Rush](https://www.thefinals.wiki/wiki/M11), [Breaker](https://www.thefinals.wiki/wiki/Model_1887), [Meridian](https://www.thefinals.wiki/wiki/LH1), [Monsoon](https://www.thefinals.wiki/wiki/M60), [Halo](https://www.thefinals.wiki/wiki/SR-84), [Torque](https://www.thefinals.wiki/wiki/R.357), [Echo](https://www.thefinals.wiki/wiki/FAMAS) and [Comet](https://www.thefinals.wiki/wiki/CL-40). Falloff and handling are tuned to the longer streets here. Sunburst stays a three-round pickup with 125 direct damage, a different role from the [single-charge gadget](https://www.thefinals.wiki/wiki/RPG-7).

Run `node --test Tests/posed-combat.test.mjs Tests/net-motion.test.mjs` for the range, pose, interpolation and rolling refresh checks. With Playwright and Chrome installed, `node Tests/rig-preview.cjs` captures six poses and sights at 12, 30 and 55 metres. `node Tests/latency-client.cjs` tests two clients with delayed, uneven messages and replaces rendering with a position recorder to isolate network behaviour. Use `node Tests/latency-client.cjs --render` to run both WebGL scenes as well.

## Unreal client

To play, extract `Dist\Breakline-Unreal-Win64.zip` and open `Windows\Play.cmd`. Press Enter at each prompt for a private six-bot practice match with Springboard. For a LAN match choose 2 or 3, then send the printed friend link privately. A friend can use 4 to join in Unreal, or open the same address in Chrome. Keep the host game running. Exiting that game stops its server. Only host on a trusted local network or private VPN.

The native project includes the Win64 game target, editor target, native pawn, render components, effects, HUD, game mode and baked city data. It loads the engine Entry map and creates the environment at runtime. The editor viewport is blank until play. The game server simulates damage, traffic, movement and collisions. The Unreal client draws server state with local camera input and smoothed position. The browser also predicts movement and equipment state, animates full character rigs, projects the shoulder reticle, and provides graphics settings. The native client uses a separate material implementation, sampled poses and a simpler effects pass. Browser and native visuals differ. The Windows UE 5.6.1 editor game has run local matches with scripted movement and captured fixed views and gameplay. Packaged Windows tests join local matches and capture HUD walks. Manual play and physical phone testing are still needed. Both clients use the same match process. The launcher starts it for practice and hosting.

On foot, the third-person camera looks over the shoulder and pulls back with speed. The Unreal command-line options `-ThirdPerson` and `-LookId=0` start in this view as Cruz. The other indices are 1 for Jade, 2 for Miles, 3 for Rae, 4 for Stone and 5 for Noa. Leave out the outfit option for automatic selection.

After editing the playable models or poses, run `node Tools/bake-sleeves.mjs` and `node Tools/bake-looks.mjs` to regenerate `Content/City/Sleeves.bin` and `Content/City/Looks.bin`. Both commands accept `--verify` to check the existing data without writing. Run `node --test Tests/sleeves.test.mjs Tests/looks.test.mjs` to check the camera, mesh coordinates and animation samples. Rebuild the promenade data below if the underlying character art changes.

Use **L** in Unreal to cycle daylight, sunset and wet night. The launch arguments `-PortSky=dusk` and `-PortSky=night` select the initial sky. Use **Lighting** in the browser settings. Daylight is the default. The review cameras exercise all three presets.

The [photorealism evidence log](VisualReview/Progress.md) lists the remaining visual differences, platform coverage, bake steps and commands for reproducing captures. The original images, hashes, playable captures and offline comparison viewer stay private on the review machine.

The wooded point on the western breakwater lies beyond the match boundary. Both renderers use the shore and pavilion from `Match/public/headland.mjs`. After editing this scenery, run `node Tools/bake-district.cjs --shore` for the trees, then `node Tools/bake-venues.cjs` for the shared sand and pavilion meshes. Regenerate Unreal materials after changes to the water or sand shaders. The **Beach point** and **Pavilion** buttons in the private viewer open the two shoreline angles. **Coast flight** shows a staged camera route for inspecting water and foliage in motion.

Both clients show groups of guests outside the Tideline Hotel. These animated bystanders are scenery, with no collision or match state. To rebuild their movement tracks, textures and distance meshes after editing the six outfits or `promenade.mjs`, run `node Tools/bake-promenade.cjs` with Sharp and meshoptimizer 1.3.0 installed. Rebuild the window displays with `node Tools/bake-venues.cjs` and `@napi-rs/canvas`. The Unreal build also regenerates the materials. Run `node --test Tests/promenade.test.mjs` to check the guest paths, foot contact, display clearance and animation files.

1. To rebuild, use Unreal Engine 5.6 with the C++ headers, Visual Studio 2022 Build Tools with MSVC v143 and the Windows SDK. See [Epic's toolchain guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/setting-up-visual-studio-development-environment-for-cplusplus-projects-in-unreal-engine).
2. From PowerShell at the project root, run the following with the actual engine directory. The build uses the editor's Python plugin to create materials from the supplied textures before cooking. This step writes generated assets under Content/PortSolGenerated. No separate Python installation is required for the packaged client. The packaging script builds the editor and game with [Epic's automation tool](https://dev.epicgames.com/documentation/en-us/unreal-engine/build-operations-cooking-packaging-deploying-and-running-projects-in-unreal-engine).

```powershell
.\Tools\Package.ps1 -Engine 'C:\Program Files\Epic Games\UE_5.6'
```

For a numbered local build, add `-Checkpoint 039` with an unused number. This writes `Dist\Unreal-039\Windows` and `Dist\Breakline-Unreal-039-Win64.zip`, preserves the browser playtest ZIP and rejects existing Windows build numbers. Test it using the [capture procedure](VisualReview/Progress.md#reproduce-and-retain).

3. After packaging, share `Dist\Breakline-Unreal-Win64.zip`. `Windows\Play.cmd` starts the launcher. To connect manually to an existing browser or Unreal host, substitute the address and room code from the invitation.

```text
Breakline.exe -MatchHost=127.0.0.1:7777 -Room=YOUR_ROOM_CODE -Runner=Sol -Special=0
```

Special 0 selects Dash, 1 selects Launch, 2 selects Barricade, 3 selects Springboard and 4 selects Tersla Bullets. For a standalone editor run, pass the same arguments after `UnrealEditor.exe Breakline.uproject -game`.

## Project and verification

- The playtest includes the prepared GLBs. To regenerate the eleven props, use Node 24 with `sharp` and `meshoptimizer` 0.24.0 and run `node Tools/collection.mjs --fetch`. Source art from the [Objaverse collection](https://huggingface.co/datasets/allenai/objaverse) is cached under `.work/props17` and checked against `Tools/port-collection.json`. Future runs can omit `--fetch`. Use `node Tools/bake.mjs` to update the Unreal data afterwards.
- Run `node Tests/collection-preview.cjs` with or without `--mobile` for a studio lineup. Run `node Tests/collection-client.cjs` to inspect both camera fields of view for all eleven slots in Chrome.
- `node --test Tests/hand-fit.test.mjs` checks glove contact on the desktop and mobile models, reticle clearance and sleeve framing and arm continuity through reloads. Run `node Tests/hand-preview.cjs eye eye-aim-cruz body-reverse eye-load eye-orb body-wide-moving body-wide-load` for close-ups in `.work/fit-*.jpg`.

- The game ships ready-to-use character models, portraits and gallery miniatures. Rebuilding them requires Node 24, `sharp`, `meshoptimizer@1.3.0` and the `web` directory from the [pinned VRM Avatar Maker revision](https://github.com/ffunch/vrm-avatar-maker/tree/1435345c66da752e0e7a3b6cbae2c09bb1766c98/web). Extract the five original Meshy FBX 7.4 archives listed in [the credits](CREDITS.md) into `.work/meshy14/`, keeping the PNGs alongside their FBX files. The fit profiles use those specific exports. Run `node Tools/meshy-district.mjs .work/meshy14 district` and repeat with `block` and `works` as the final argument. For the glove template run `node Tools/street-cast.mjs path/to/web 0` and save the resulting desktop `cast0.glb` as `.work/gear17/gloves.glb`. Place the six original Meshy Pro exports listed in `Tools/port-cast.json` in that folder as `actor0.glb` through `actor5.glb`. Run `node Tools/port-cast.mjs`, then `node Tests/cast-preview.cjs --cards` with Playwright and Chrome. The builder verifies the avatar library files before loading them.
- `node Tests/cast-client.cjs` checks character selection, hold and toggle crouch, and an automatic refill in Chrome. It also captures the staged group portrait and third-person view. `node Tests/touch-client.cjs` exercises the picker on phone layouts and three players sharing one local room.

- `Match/public/city.mjs` defines the city and collision layout. `sim.mjs` defines mobility and the damage profiles. `Match/game.mjs` and `server.mjs` handle simulation and private rooms.
- `node Tools/bake.mjs` generates the native layout, mesh sections, UVs, textures and poses under `Content/City` and `Content/ArtSources` from the checked-in WebGL art. Rebuild these after editing models, geometry, equipment or handling. `Tools/prepare-art.cjs` and `Tools/concept.mjs` are optional conversion scripts for the original downloads. They use meshoptimizer 0.24 and sharp.
- `node --test Tests/*.test.mjs` runs layout, camera, motion, combat, bot and loopback multiplayer tests. Run `node --test Tests/bot-attention.test.mjs` to compare stationary and strafing targets across 80 trials each. Run `node Tests/bots.test.mjs --traffic` for the extended practice simulation.
- `Tools/motion.mjs`, `Tools/fronts.cjs` and `Tools/tevy.cjs` are optional offline imports for the animation library, facade photos and compressed models. Pass the extracted directory as the first argument. See the scripts and [credits](CREDITS.md) for filenames and sources. All generated content needed for play is included.
- `node Tests/fleet-preview.cjs` renders the new vehicles using the game renderer and lighting maps. `node Tests/launcher-client.cjs` checks Comet, grenades, cancellation and charges in Chrome.
- The new vehicle sources and license notes are in [CREDITS.md](CREDITS.md). Optional import tools are `Tools/mercedes.mjs`, `Tools/berlinetta.mjs` and `Tools/bikes.mjs`. After importing, run `node Tools/motor-lod.mjs` with meshoptimizer available before the normal city bake. All finished models are included.
- `node Tests/visual-effects.cjs --launchers` stages both launchers and a wreck in the local Chrome renderer and saves close-ups in `Dist`. `node --test Tests/damage.test.mjs Tests/launch-fx.test.mjs` checks direct hits, splash, prediction, effect cleanup and the particle limits.
- `node Tests/vehicles-client.cjs` checks the thirteen detailed vehicles through five damage and restoration cycles each. `node Tests/charge-client.cjs` captures the first-person, full-body and remote Tersla effects.
- `node Tests/spring-client.cjs` checks the ground reset, airborne reserve, double relaunch, slide bonus and recharge. `node Tests/tersla-client.cjs` checks both sides of a Tersla hit in Chrome.
- `node Tests/screen.cjs --settings --actions --pair` exercises graphics settings, driving and two clients. `node Tests/combat-client.cjs` checks predicted shots, confirmations, reloading, travel and explosions. These require Playwright and local Chrome. The screen test saves review images in .work.
- `python Tests/check-unreal.py` checks the native data and simulates material graph creation with a mock API. A real engine build and gameplay test remain necessary for native release.
- `Tools/Playtest.ps1` verifies or obtains the official Node Windows runtime and builds the portable ZIP. A source checkout without that binary can also use an installed Node 24 with `node Match/server.mjs --lan --bots=0 --open`.
- [Asset and software credits](CREDITS.md). The game is an independent prototype with original gameplay code and licensed art. The commercial games' source code, maps and art are not included.
