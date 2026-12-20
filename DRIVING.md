# Breakline driving study · Playtest 13

## Crash response in Playtest 13

The [GTA V metadata glossary](https://gtacars.net/gta5/glossary) lists separate settings for damage from collisions, body deformation and engine damage. The [community account of involuntary ejection](https://gta.fandom.com/wiki/Involuntary_Ejection) describes motorcycle dismounts, secondary injuries and a difference between single-player and online car crashes. [Cfx.re's windscreen documentation](https://github.com/citizenfx/fivem/blob/master/ext/native-decls/SetFlyThroughWindscreenParams.md) exposes speed and damage checks. [Traxion's GTA VI driving report](https://traxion.gg/gta-6s-vehicle-damage-sets-phenomenal-metal-crushing-new-standards/) describes local panel damage, wheel damage and continued movement with a functioning engine.

For Port Sol I chose the rarer single-player style of car ejection even in multiplayer. All thresholds and HP values below are original tuning choices for the game's 250 HP health pool. The server makes the decision for both vehicles from the same impact.

| Contact | Game response |
| --- | --- |
| Bike loses at least 15.5 m/s along the impact normal | Rider is thrown with pre-impact momentum. A side strike or a hit from behind can throw a stationary rider. The bike skids separately and can be ridden again. |
| Car takes a hard hit | Injury grows with the change in velocity above 13 m/s. A lateral hit affords less protection. |
| Near-frontal car crash | Ejection requires at least 38 m/s toward the struck surface and a change of at least 35 m/s along that direction. |
| Body hits a wall, lands or slides | Wall contact uses the speed into the surface. Landing considers the fall and remaining travel speed. Slide damage accumulates by distance until the player stops. |
| Vehicle takes damage | The impulse accounts for mass, closing speed and how much the contact rotates each vehicle. The struck panel folds toward the contact patch. A damaged engine reduces power. Axles lose grip independently, with off-centre front hits also affecting steering. |

These speed thresholds are components of the collision velocity. A speedometer reading alone cannot predict an ejection. Only the strongest structural damage counts in a 0.75-second pileup, capped at 15% of full durability. Impacts at or below 10 m/s closing speed, breakaway objects and the invisible perimeter do no crash damage.

### Reproducible examples

On a flat, clear test road with full health and no additional traffic, the 60 Hz host produced these outcomes.

| Approach | Outcome |
| --- | --- |
| Ducati 748 at 115 km/h into a stationary Strada | 55 HP lost landing, 22 HP over a roughly nine-metre slide. Rider finishes with 173 HP. The bike retains 313 of 330 durability. |
| Aprilia SXV 550 at 137 km/h, shallow wall scrape | Rider remains seated at 250 HP. |
| Strada at 115 km/h square into a wall | 53 HP lost in the seat. The front takes the damage. |
| Ferrari 348 at 155 km/h square into a wall | Driver is ejected, hits the wall, then lands and slides. |

Run `node --test Tests/crashes.test.mjs` for collision, recovery, scoring and network checks. With Playwright and Chrome available, run `node Tests/crash-client.cjs` for a live browser crash. The [crash simulation](Match/public/crashes.mjs) uses swept body movement and a procedural skeletal tumble. The same pose supplies server hit regions and visible joints. Vehicle shells use visual deformation with fixed collision hulls. Individual body parts do not run independent rigid-body physics.

## What changed behind the wheel

Take the Ferrari 348 TB from the main crossing. Accelerate along a straight, lift the throttle before the junction, then turn. Repeat in the Mercedes 190 E Evo II. The Ferrari pulls harder and changes direction sooner. The Mercedes allows more body movement and has a longer wheelbase. The Relay van needs earlier braking and a wider line.

Tap the handbrake during turn-in to let the rear step out. Release it and steer against the slide to straighten sooner. Holding the handbrake longer can rotate the car past a right angle. Driving at the invisible edge still cuts outward motion without a crash penalty.

On the Aprilia SXV 550 or Ducati 748, accelerate in a straight line and hold **Shift + W** to raise the front wheel. Ease off to bring it down. The bike turns less sharply with the front raised. On touchscreens, **Lift** includes throttle and only appears while riding. Small left-thumb movements now steer proportionally. Full deflection gives the same steering input as a held key.

## How the reference games informed the design

The target combines accessible steering with more weight and clear differences between vehicle classes. The [GTAMods handling reference](https://gtamods.com/wiki/Handling.meta) and the [GTACars GTA V glossary](https://gtacars.net/gta5/glossary) describe tunable parameters. [The Drive](https://www.thedrive.com/news/gta-vi-handles-better-because-actual-racing-drivers-made-it) and [Driven Car Guide](https://www.drivencarguide.co.nz/reviews/grand-theft-auto-vi-first-drive-a-new-chassis-but-familiar-fun) describe how GTA VI feels in play. The latter two are qualitative references. Breakline uses original constants and code. No proprietary handling files were imported.

| Area | Playtest 11 | Playtest 12 |
| --- | --- | --- |
| Acceleration | Constant thrust and a speed cap | A throttle ramp, 4–7 forward gears, a drop in torque during shifts, engine drag, resistance increasing with speed and a slower reverse gear |
| Cornering | Input directly turned the entire body | Steering moves toward a speed-dependent limit. Front and rear slip generate independent lateral forces and a turning moment |
| Grip | One lateral damping factor | Separate drive and brake bias, front and rear loads, and a gradual fall from peak grip to sliding grip. Hard acceleration or braking consumes part of the grip available to corner |
| Handbrake | Extra rotation and drag | Rear grip falls first. The front can continue steering. Momentum, brake release and countersteering determine recovery |
| Suspension | Body tilted with the controls | Damped pitch, roll and vertical movement respond to acceleration, braking, cornering and the height under the tyres. The vehicle body can move independently of the wheels |
| Surface | Same response everywhere | Street, kerb, paving and the outer plaza surface have different grip and drag. Off-road vehicles give up less grip on the plaza |
| Motorcycles | Car-style steering with a fixed visual lean | Shorter wheelbases, separate bank rates, speed-limited front lift, reduced steering during lift and a matching rider pose in the server hit checks |
| Feedback | Engine pitch from speed and a single camera distance | Engine note and rev meter follow shifts. Skid noise, bounded tyre marks, rear-wheel smoke, brake lamps, and a camera that follows the slide make loss of grip easier to judge |
| Traffic | Binary acceleration or braking | Approaching traffic chooses speed from its own braking ability, the gap, and the speed of the vehicle in front. Signal phases and lane routes are unchanged |

The force model uses the separation of longitudinal and lateral forces explained in [Marco Monster’s Car Physics for Games](https://rsms.me/etc/car-physics/). The independent [Realistic Driving V project](https://www.gta5-mods.com/misc/realistic-driving-v) informed the comparison of class-specific braking and grip. It changes the original game itself, so its tuning is a separate reference. [DeepGTAV-Revision](https://github.com/lyzMaster/DeepGTAV-Revision) is a driving research plugin and [Script Hook V](https://www.dev-c.com/gtav/scripthookv/) runs plugins inside GTA V. Neither is required to build or play Breakline.

## Measured performance

These are local Breakline simulations on a level, empty road. The old build needed **12.6 m** to brake from 100 km/h and coasted down to **12.8 km/h** after two seconds for every vehicle. Values below show both launch times. The remaining columns are from the new build.

| Model | Old 0–100 km/h (s) | New 0–100 km/h (s) | Stop from 100 (m) | Coast after 2 s (km/h) | Turn | Handbrake slip |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Strada GT | 2.30 | 4.37 | 30.7 | 86.1 | 45° | 35° |
| Mesa 4x4 | 3.05 | 6.58 | 37.0 | 85.0 | 37° | 26° |
| City Cab | 2.75 | 6.90 | 35.4 | 85.4 | 42° | 29° |
| Vector R | 1.85 | 3.22 | 27.1 | 86.1 | 43° | 38° |
| Outrider | 3.42 | 7.87 | 38.7 | 84.5 | 36° | 22° |
| Relay | 3.90 | 10.72 | 40.1 | 84.4 | 33° | 19° |
| Zip Sport | 2.50 | 5.33 | 31.9 | 85.6 | 37° | 33° |
| Velo 900 | 1.73 | 3.37 | 29.9 | 83.7 | 40° | 54° |
| Drifter | 2.12 | 4.73 | 35.5 | 83.0 | 37° | 47° |
| Mercedes-Benz 190 E Evo II | 2.33 | 4.43 | 30.3 | 86.2 | 44° | 35° |
| Ferrari 348 TB | 1.85 | 3.60 | 28.6 | 86.1 | 43° | 41° |
| Aprilia SXV 550 | 1.65 | 3.63 | 31.1 | 83.0 | 41° | 55° |
| Ducati 748 | 1.63 | 3.00 | 27.7 | 84.0 | 40° | 53° |

Run `node Tests/driving-bench.mjs` from the project root to repeat the new measurements. The script calls the same 60 Hz motion function used by the host and browser. It removes traffic and solid obstacles for the runs. The turn test starts at 72 km/h and measures heading after 1.2 seconds of full throttle and right steering. The slide test starts at the same speed and measures the largest difference between heading and travel direction during a 0.6-second right handbrake turn and 0.6 seconds of throttle recovery. Treat these as comparisons under controlled inputs. The map perimeter limits the distance available to reach top speed.

## Scope and checks

- The shared [handling module](Match/public/vehicle-dynamics.mjs) contains one setup per vehicle. The host decides collision outcomes. Browser prediction replays the same commands and physics. Newer touch clients send a validated steering fraction. Keyboard and older clients keep their original input format.
- `node --test Tests/driving.test.mjs` covers acceleration, reversals, cornering, surface differences, controlled slides, wheelies, state replay and traffic signals. `node Tests/driving-client.cjs` exercises real controls in Chrome with Playwright.
- This is an arcade two-axle simulation on a largely level city map. Suspension is modelled for load response and presentation. Cars retain planar collision bodies, so full airborne rollovers, independent suspension linkage simulation and deformable chassis remain outside this build. Traffic still follows assigned lanes.
- The browser client and server are the playtest targets. The native Unreal client has a separate renderer and has not been compiled for this update.
