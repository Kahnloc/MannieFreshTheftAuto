# Breakline credits

Port Sol, the match rules, procedural effects and the two clients are part of this prototype. No assets were extracted from commercial games.

## Port Sol traffic in Playtest 19

Nine new vehicle designs were generated through the project owner's Meshy Pro account. Each uses an original studio reference image, Meshy T3 preview geometry and an N1 texture. Reference and model task IDs and source checksums are in `Tools/port-motors.json`. The Strada GT, Mesa 4x4, City Cab, Vector R, Outrider, Relay, Zip Sport, Velo 900 and Drifter have separate wheel assemblies, fitted glass or chassis details as needed, three levels of detail and Port Sol paint treatments. The Mercedes, Ferrari, Aprilia and Ducati retain their previous assets.

## Street cast and motion in Playtest 17

Six original characters were generated through the project owner's Meshy Pro account using six new reference images, Meshy T2.5 geometry and N1 textures. The characters use a custom in-place rig, fitted gloves derived from the CC0 MakeHuman source below, and two texture sizes. The original task IDs and hashes are in `Tools/port-cast.json`.

The motion in this build is animated in code. Meshy's [standing](https://cdn.meshy.ai/webapp-assets/feature-demo/animation/preview/biped/Standing_Reload.gif), [running](https://cdn.meshy.ai/webapp-assets/feature-demo/animation/preview/biped/Running_Reload.gif) and [kneeling](https://cdn.meshy.ai/webapp-assets/feature-demo/animation/preview/biped/Kneeling_Reload.gif) previews served as timing references. No Meshy animation files are bundled.

## Street cast and downtown in Playtest 16

The following three creator posts were marked CC0 on Meshy. The project owner supplied their textured FBX exports. These are community sculptures. The post titles are provided for identification.

- [Armed Urban Gangster Trio Models](https://www.meshy.ai/posts/armed-urban-gangster-trio-models-01a1ed48-981d-7207-914f-c469ccae2007) by drifting_marten581. The Grove Street Legends export supplied the heads, trousers and shoes adapted for Miles and Stone.
- [Grand Theft Auto San Andreas](https://www.meshy.ai/posts/01997bad-c130-7f4a-af5a-7d1d367a0074) by Mia215. The streetscape is displayed in Helios Gallery. The three towers at Seabank, Pacific and Quay take their shapes from this diorama.
- [Armed GTA 6 Character](https://www.meshy.ai/posts/armed-gta-6-character-01a24b3f-499f-74fc-9299-e8c745fd1a17) by Opal Poe. The Gta 6 export supplied the head, cap, shorts, legs and shoes adapted for Cruz.

Two further Meshy archives supplied by the project owner appear as scale models in Helios Gallery. The Modern Urban City Block export dated 20261128 inspired four commercial and residential buildings. The Rising Skyline export dated 20261202 inspired three office buildings and the crane at Foundry. The full-size architecture uses the Port Sol building system. Their archives did not include separate license or creator information.

The static poses were separated and fitted to the existing game rig. Upper bodies and the remaining cast use the MakeHuman source listed below. Port Sol adds new cloth treatments, fitted neck geometry, skin weights, repacked texture atlases and portraits. The offline mesh preparation uses [meshoptimizer](https://github.com/zeux/meshoptimizer) by Arseny Kapoulkine (MIT).

## Browser equipment artwork in Playtest 17

These eleven game art assets are published under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/) by the artists linked below. The source GLBs were retrieved from [Objaverse](https://huggingface.co/datasets/allenai/objaverse). The game names in the first column identify local adaptations. The links point to the original art.

| Game slot | Source artwork and artist |
| --- | --- |
| Vista | [NanouJune](https://sketchfab.com/3d-models/d95901bd4dbf466cae5261f513dd6b56) |
| Tempest | [drcrazzie](https://sketchfab.com/3d-models/93a8617059be4a368377453bea900a7e) |
| Rush | [NanouJune](https://sketchfab.com/3d-models/3a23df833a0945c2bd1fc13c3c6c7887) |
| Breaker | [alx-tr-jr-LDN](https://sketchfab.com/3d-models/3670589e70d144ef9d5563adfe119a60) |
| Meridian | [eNse7en](https://sketchfab.com/3d-models/bb853e7e8bd44a08a9c6090c21000b26) |
| Sunburst | [AnilG](https://sketchfab.com/3d-models/625b550f52a04068b943837558b5a582) |
| Comet | [Leo_Newman](https://sketchfab.com/3d-models/c06031637904402c85179bfce8b73e28) |
| Monsoon | [DJMaesen](https://sketchfab.com/3d-models/8c24d7374ea64bdab1c30f49c69d5ed8) |
| Halo | [AlexFinsher](https://sketchfab.com/3d-models/bf79b7f1d4304123823bb345848de80f) |
| Torque | [LordCinn](https://sketchfab.com/3d-models/91bf2113275f4339ad97203478250778) |
| Echo | [AlexFinsher](https://sketchfab.com/3d-models/429b6ef8516b46dca8992e78c4bf7a55) |

Changes include removal of duplicate presentation geometry, orientation and scale adjustments, new surface colour grading, consolidation of normal and material maps, mobile mesh simplification, first-person material detailing and adaptation to the shared poses. The four replacements in the browser build are Rush, Breaker, Torque and Echo. The earlier Unreal bake retains [Drus](https://sketchfab.com/3d-models/9586ff6a08744cee9f89fd563bd0a277) with concept credit to Kris Thaler, [Nayo 3D](https://sketchfab.com/3d-models/f4dcc609a4794a17bc1b53245e9a9744), [javadbayat](https://sketchfab.com/3d-models/9d105a6c04c8479b9e05493551071380) and [Icaro Arrigoni](https://sketchfab.com/3d-models/ac375d2498bd4a59a23a878312b6ac43). The unmodified file hashes and object paths are in `Tools/port-collection.json`.

## Playtest 08 characters

Cruz, Jade, Miles, Rae, Stone and Noa use [MakeHuman community assets distributed with VRM Avatar Maker](https://github.com/ffunch/vrm-avatar-maker/blob/1435345c66da752e0e7a3b6cbae2c09bb1766c98/ASSETS.md) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The browser versions combine individual faces, hair, shoes and clothing with new colour treatments, a fitted gameplay rig, baked shading and desktop and mobile texture atlases. Their portraits are renders of the game meshes.

The offline builder uses [Flemming Funch’s VRM Avatar Maker](https://github.com/ffunch/vrm-avatar-maker/tree/1435345c66da752e0e7a3b6cbae2c09bb1766c98) (MIT, copyright 2026 Flemming Funch). The library is a development dependency fetched separately.

## Additional vehicles in Playtest 04

The four vehicle names identify styling references. These are independent game adaptations. No manufacturer affiliation or endorsement is implied.

- The 190 E Evo II adaptation uses [Mercedes Benz 190 by wallon](https://sketchfab.com/3d-models/mercedes-benz-190-f379fc4d8efb4754abbab933b4c94e3d), licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Retrieved through [Objaverse](https://huggingface.co/datasets/allenai/objaverse). Reworked geometry, headlamps, glazing, grille, wheels, rear wing, cabin, badges and finishes. Both levels of detail and the baked Unreal meshes retain this attribution.
- The 348 TB adaptation reuses parts from [Mid-Engine Supercar by Tevy](https://tevy.dev/models/supercar) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Changes include new exterior panels, intake strakes, glazing, lamps, wheels, a reshaped cockpit, chassis proportions, materials and distance meshes. Styling references include [348 TB dimensions](https://www.traumautoarchiv.de/html/2575.html) and [348 model history](https://sportscarfacts.com/cars/ferrari/308-to-f355/348-tb-ts-spider).
- The SXV 550 and 748 adaptations use Tevy’s [Dirt Bike](https://tevy.dev/models/dirt-bike) and [Sport Motorcycle](https://tevy.dev/models/sport-motorcycle) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The game changes proportions, tyres, lamps, exhausts, frames, fairings, colours, graphics and wheel groups. All four models use separate simplified meshes for traffic at a distance.

## Art

- The 1990 Evo II follows the [Mercedes-Benz Museum’s description](https://media.mercedes-benz.com/en/article/25dd00e4-5ef9-4c2f-b12c-55169f795d4d) and [W201 16V Club dimensions](https://w201-16v-club.de/clubinfo/typenatlas). The 1999 748 Biposto was checked against [specifications](https://www.moto-data.net/ducati/748-biposto-1999/m%3Aamp) and [side and bodywork photographs](https://images.collectingcars.com/073350/10-02-2025-AS-10.jpg?auto=format%2Ccompress&crop=edges&cs=srgb&fit=fillmax&q=85&w=1263). The 348 TB uses [Ferrari's 1992 manual, page A6](https://iacpfa.org/wp-content/uploads/2021/12/348-TB-1992-US-Version.pdf), [Swiss model data](https://typenscheine.ch/en/Info/1F1014-FERRARI348TB) and [photos of an original 1990 car](https://rmsothebys.com/auctions/lf14/lots/r130-1990-ferrari-348-tb-by-pininfarina/). The references guide proportions and details. The custom vehicle models are unofficial and use the licensed sources credited above. Manufacturer names and marks belong to their owners.
- The 2008 SXV 550 street design uses the [model specifications and chassis description](https://www.totalmotorcycle.com/photos/2008models/2008models-Aprilia-SXV45-55), [MCN side view](https://mcn-images.bauersecure.com/wp-images/52066/1440x960/466002.jpg) and [bodywork reference](https://www.race-styles.com/images/products-jpeg/2045.jpeg). These are reference images and technical data only. The frame, engine, swingarm, wheel and brake details, street trim, graphics, mirrors and under-tail outlets were built for this adaptation. The model is unofficial.
- Eight earlier traffic models, sunglasses and the sling bag adapt [Tevy’s CC0 library](https://tevy.dev/models). Assets include family-sedan, suv, yellow-taxi, pickup-truck, delivery-van, hatchback, sport-motorcycle, cruiser-motorcycle, safety-glasses and cash-duffel-bag. Converted from compressed glTF, rescaled and restyled in game. Vehicle parts are grouped for wheel motion and damage.
- [Free Urban Textures](https://lpc.opengameart.org/content/free-urban-textures-buildings-apartments-shop-fronts) by Scouser, CC0. Thirty-two photo textures are packed into two atlases. The source filenames are listed in `Tools/fronts.cjs`.
- [KinemIQ free game animations](https://github.com/Kinemiq/free-game-animations) based on Quaternius’ Universal Animation Library, CC0. Twelve clips sampled and retargeted to the Breakline player rigs, including locomotion, jump, impact and fall tracks.
- [Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate) by Rob Tuytel and [Denim Fabric 05](https://polyhaven.com/a/denim_fabric_05) by colormass and Rico Cilliers, Poly Haven CC0, adapted for the held items, gloves and clothing.

- The earlier Vector R used geometry adapted from [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH. Licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). The original concept was by Unity Fan, CC0. Changes for Breakline include exterior-only geometry, simplification, regrouped parts, new colours, glass, lights, wheel motion and an original Port Sol plate. Original textures, logos, decals and badges are omitted. No affiliation or endorsement is implied.
- Earlier traffic models, street furniture, vegetation, and male and female characters from [Mint’s public-domain model library](https://github.com/mintdotgg/free-3d-models) under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). These are AI-generated models. The project resizes textures, reduces mesh complexity, fits the models to game dimensions, rigs the characters, and adds animated details. The asset slugs are listed in `Tools/prepare-art.cjs`.

- The street windows use [Comfy Café](https://polyhaven.com/a/comfy_cafe) by Sergej Majboroda, [Boma](https://polyhaven.com/a/boma) by Greg Zaal and Jarod Guest, and [Poly Haven Studio](https://polyhaven.com/a/poly_haven_studio) by Greg Zaal. The façade maps use [Brick Wall 001](https://polyhaven.com/a/brick_wall_001) by Dimitrios Savva and Rob Tuytel. All are from Poly Haven under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The three panoramas are downsampled into an atlas. The reflection texture is a rendered capture of Port Sol.
- The browser coastline uses the diffuse, normal and roughness textures of [Sand 01](https://polyhaven.com/a/sand_01) by Rob Tuytel, Poly Haven, [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
- Poly Haven road surfaces under CC0 include [Asphalt 01](https://polyhaven.com/a/asphalt_01) by Charlotte Baglioni and Dario Barresi, and [Aerial Asphalt 01](https://polyhaven.com/a/aerial_asphalt_01) by Rob Tuytel.
- Poly Haven architecture under CC0 includes [Concrete Pavement 02](https://polyhaven.com/a/concrete_pavement_02) and [Concrete Tile Facade](https://polyhaven.com/a/concrete_tile_facade) by Charlotte Baglioni, and [Concrete Wall 007](https://polyhaven.com/a/concrete_wall_007) by Charlotte Baglioni, Dario Barresi and Rico Cilliers.
- Poly Haven vegetation textures under CC0 include [Palm Tree Bark](https://polyhaven.com/a/palm_tree_bark) by Dimitrios Savva and Rico Cilliers, and the branch, leaf and alpha maps from [Tree Small 02](https://polyhaven.com/a/tree_small_02) by Rico Cilliers.
- Poly Haven lighting under CC0 includes [Table Mountain 2 Pure Sky](https://polyhaven.com/a/table_mountain_2_puresky) by Greg Zaal and Jarod Guest, and [Urban Street 04](https://polyhaven.com/a/urban_street_04) by Andreas Mischok.
- [Anton](https://github.com/google/fonts/tree/main/ofl/anton), SIL Open Font License. License included with the typeface.

## Software

- [Three.js](https://github.com/mrdoob/three.js/tree/r170) r170, MIT. Includes GLTF and RGBE loaders and geometry utilities. See `Match/public/lib/THREE-LICENSE.txt`.
- The optional Tevy import uses the [Basis Universal transcoder](https://github.com/BinomialLLC/basis_universal) included in Three.js examples, Apache-2.0.
- The optional offline asset tools use [meshoptimizer](https://github.com/zeux/meshoptimizer), MIT, and [sharp](https://github.com/lovell/sharp), Apache-2.0.
- [ws](https://github.com/websockets/ws/tree/8.18.3), MIT. See `Match/vendor/ws/LICENSE`.
- [Node.js](https://nodejs.org/dist/v24.24.0/) v24.24.0 x64 Windows and its third-party notices are included in the portable build under `Match/runtime`.
- The separate native client source targets Epic's Unreal Engine. Unreal Engine is not included.

## Game balance references

Comet timing and splash references include [CL-40](https://www.thefinals.wiki/wiki/CL-40) and [Embark’s Season 10 patch notes](https://www.reachthefinals.com/patchnotes/10-00). The [Frag Grenade](https://www.thefinals.wiki/wiki/Frag_Grenade) informed the throw options and blast profile. Breakline gives each player three grenades per life, no cooldown and a 2.5-second timer from release. All implementation, visuals and sounds are independent.

The single shared health pool and damage timing targets use a Medium baseline from the [Season 12 overview](https://www.thefinals.wiki/wiki/Builds) and [community time-to-kill comparisons](https://thefinalsloadout.com/ttk). The [official balance update](https://www.reachthefinals.com/patchnotes/12-00) provided movement context. Timing, falloff, ability cooldowns and vehicle dynamics are tuned for this game. This project is independent of the studios behind the reference games.

## Sol Plaza ground floors and exterior materials

The surface sets below are [Poly Haven CC0](https://polyhaven.com/license) assets. Tools/venue-textures.cjs prepares the diffuse, OpenGL normal and roughness maps at separate desktop and mobile resolutions. The game adds tints, physical texture scale, lighting and surface wear.

- Rob Tuytel made [Large Sandstone Blocks](https://polyhaven.com/a/large_sandstone_blocks), [Marble 01](https://polyhaven.com/a/marble_01) and [White Plaster 02](https://polyhaven.com/a/white_plaster_02).
- Dimitrios Savva made [Wooden Panels](https://polyhaven.com/a/wooden_panels) and [Wood Floor](https://polyhaven.com/a/wood_floor).
- Amal Kumar made [Terrazzo Tiles](https://polyhaven.com/a/terrazzo_tiles).

The venues, signs, paintings and layouts were created for Port Sol. [Embark's Monaco update](https://www.reachthefinals.com/patchnotes/12-00) informed the focus on alternate entrances, sightlines and interior cover.
