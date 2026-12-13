"""Create Port Sol master materials using Unreal Editor's Python commandlet.

Tools/Package.ps1 runs this before the cook. Generated assets live under a
private game folder. The editor can regenerate them without touching any other
assets. Base colors are sRGB photos or linear tints passed by PortScene.cpp.
"""

from pathlib import Path
import json
import re

import unreal as ue


ROOT = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_dir()))
ART = ROOT / "Match" / "public" / "art"
MESH_ART = ROOT / "Content" / "ArtSources"
OUT = "/Game/PortSolGenerated"
LIB = ue.MaterialEditingLibrary
TOOLS = ue.AssetToolsHelpers.get_asset_tools()
ASSETS = ue.get_editor_subsystem(ue.EditorAssetSubsystem)
MP = ue.MaterialProperty
if not ASSETS.does_directory_exist(OUT):
    ASSETS.make_directory(OUT)


def asset_name(source):
    # Use the source's file stem for consistency with Interchange import.
    return re.sub("[^A-Za-z0-9_]", "_", Path(source).stem)


def texture(source, normal=False, directory=ART, masks=False, cube=False):
    file = (directory / source).resolve()
    if not file.is_file() or directory.resolve() not in file.parents:
        ue.log_warning("Port Sol texture missing, using procedural surface " + str(source))
        return None
    job = ue.AssetImportTask()
    job.filename = str(file)
    job.destination_path = OUT
    job.automated = True
    job.replace_existing = True
    job.save = True
    TOOLS.import_asset_tasks([job])
    imported = job.get_objects()
    if cube:
        if imported and isinstance(imported[0], ue.TextureCube):
            return imported[0]
        ue.log_warning("Cannot import HDR as a cubemap. Using the atmospheric sky.")
        return None
    if not imported or not isinstance(imported[0], ue.Texture2D):
        raise RuntimeError("Could not import Port Sol texture " + str(file))
    image = imported[0]
    image.set_editor_property("virtual_texture_streaming", False)
    if normal:
        image.set_editor_property("compression_settings", ue.TextureCompressionSettings.TC_NORMALMAP)
        image.set_editor_property("srgb", False)
        # Photo normal maps shared with the WebGL client use OpenGL +Y.
        image.set_editor_property("flip_green_channel", True)
    elif masks:
        image.set_editor_property("compression_settings", ue.TextureCompressionSettings.TC_MASKS)
        image.set_editor_property("srgb", False)
    else:
        image.set_editor_property("compression_settings", ue.TextureCompressionSettings.TC_DEFAULT)
        image.set_editor_property("srgb", True)
    if not ASSETS.save_loaded_asset(image, only_if_is_dirty=False):
        raise RuntimeError("Could not save " + image.get_path_name())
    return image


class Graph:
    def __init__(self, title):
        name = "M_" + title
        path = OUT + "/" + name
        if ASSETS.does_asset_exist(path):
            self.mat = ASSETS.load_asset(path)
            LIB.delete_all_material_expressions(self.mat)
        else:
            self.mat = TOOLS.create_asset(name, OUT, ue.Material, ue.MaterialFactoryNew())
        if not self.mat:
            raise RuntimeError("Cannot create " + path)
        self.nodes = 0

    def node(self, node_type, **props):
        obj = LIB.create_material_expression(self.mat, node_type, -1200, self.nodes * 230)
        self.nodes += 1
        for key, value in props.items():
            obj.set_editor_property(key, value)
        return obj

    def wire(self, src, dst, pin):
        if not LIB.connect_material_expressions(src, "", dst, pin):
            raise RuntimeError("Cannot connect " + pin + " in " + self.mat.get_name())

    def custom(self, text, n, **inputs):
        pins = []
        for name in inputs:
            pin = ue.CustomInput()
            pin.set_editor_property("input_name", ue.Name(name))
            pins.append(pin)
        expression = self.node(
            ue.MaterialExpressionCustom,
            inputs=pins,
            output_type=getattr(ue.CustomMaterialOutputType, "CMOT_FLOAT" + str(n)),
            code=text,
        )
        for name, src in inputs.items():
            self.wire(src, expression, name)
        return expression

    def bind(self, node, prop):
        if not LIB.connect_material_property(node, "", prop):
            raise RuntimeError("Cannot bind " + str(prop) + " in " + self.mat.get_name())

    def scalar(self, name, default):
        return self.node(ue.MaterialExpressionScalarParameter, parameter_name=name,
                         default_value=default)

    def tex(self, image, uv=None, normal=False, masks=False, parameter="Albedo"):
        sampler = (ue.MaterialSamplerType.SAMPLERTYPE_NORMAL if normal
                   else ue.MaterialSamplerType.SAMPLERTYPE_MASKS if masks
                   else ue.MaterialSamplerType.SAMPLERTYPE_COLOR)
        sample = self.node(ue.MaterialExpressionTextureSampleParameter2D,
                           parameter_name="NormalMap" if normal else "SurfaceMasks" if masks else parameter,
                           texture=image, sampler_type=sampler)
        if uv is not None:
            # First input is the texture coordinate pair.
            self.wire(uv, sample, "")
        return sample

    def save(self):
        LIB.set_material_usage(self.mat, ue.MaterialUsage.MATUSAGE_INSTANCED_STATIC_MESHES)
        LIB.layout_material_expressions(self.mat)
        LIB.recompile_material(self.mat)
        if not ASSETS.save_loaded_asset(self.mat, only_if_is_dirty=False):
            raise RuntimeError("Failed to save " + self.mat.get_path_name())


# World position is in centimetres. Project along the major face normal so
# thin architectural boxes have a fixed physical repeat scale on all sides.
FACES = """
float3 axisWeight = abs(Face.xyz);
float along = axisWeight.x > axisWeight.y ? WorldCM.y : -WorldCM.x;
float2 wall = float2(along, -WorldCM.z);
float2 ground = float2(WorldCM.y, -WorldCM.x);
return (axisWeight.z > 0.6 ? ground : wall) / SPAN;
"""

# Window grid and reveal shadows. Anti-alias the frames and fade the interior
# detail toward the horizon to avoid shimmering when driving past the skyline.
WINDOW = """
float3 axisWeight = abs(Face.xyz);
float along = axisWeight.x > axisWeight.y ? WorldCM.y : -WorldCM.x;
float2 panel = float2(along / WINDOW_WIDTH, (WorldCM.z - FLOOR_ZERO) / FLOOR_HEIGHT);
float2 tile = floor(panel);
float2 fp = abs(frac(panel) - .5);
float2 aa = max(fwidth(panel), .001);
float2 mask = 1.0 - smoothstep(float2(HALF_WIDTH, HALF_HEIGHT) - aa,
                               float2(HALF_WIDTH, HALF_HEIGHT) + aa, fp);
float fade = 1.0 - smoothstep(.08, .55, max(aa.x,aa.y));
float pane = lerp(AVG_PANE, mask.x * mask.y, fade);
float v = frac(sin(dot(tile, float2(12.4,78.9))) * 4258.667);
float stripe = .91 + .09 * smoothstep(.39,.52,frac(panel.y * 19.0));
float3 tint = TintColor.rgb;
float3 plaster = min(1., tint * (Photo.rgb * 1.22 + .56));
float3 sky = lerp(float3(.04,.085,.135),float3(.26,.44,.57),saturate(1. - Cam.z));
float3 reflection = lerp(sky, Photo.rgb * float3(.69,.88,1.),.48);
float fresnel = pow(saturate(1.-abs(dot(normalize(Face.xyz),normalize(Cam.xyz)))),4.);
float3 behind = lerp(float3(.013,.025,.029), float3(.155,.208,.229),v);
float3 daylight = lerp(behind,reflection,.41 + fresnel*.45);
float3 aperture = lerp(daylight, daylight * stripe + float3(.27,.154,.07) * step(.956,v), fade);
float reveal = smoothstep(.25,.48,fp.y);
float3 edge = FRAME_COLOR;
float3 facade = lerp(edge, aperture * (1.-.17*reveal), pane);
return axisWeight.z > .6 ? plaster : facade;
"""


def facade(kind):
    # World dimensions in cm, visual margin on each pane, parent wall tint.
    width, origin, height, x, y, edge = {
        "Office": (256, 460, 340, .375, .315, "plaster * (.90 - .12*reveal)"),
        "CurtainWall": (224, 460, 340, .487, .483, "tint * .18"),
        "Shopfront": (196, 0, 460, .477, .393, "tint * .68"),
    }[kind]
    values = dict(WINDOW_WIDTH=width, FLOOR_ZERO=origin, FLOOR_HEIGHT=height,
                  HALF_WIDTH=x, HALF_HEIGHT=y, AVG_PANE=x*y*4., FRAME_COLOR=edge)
    text = WINDOW
    for symbol, value in values.items():
        text = text.replace(symbol, str(value))
    return text


# A normal map in projected world UVs must use that same coordinate frame.
# Derive a geometric normal first. Reading the shaded PixelNormalWS here would
# feed the material's Normal output back into the texture coordinates.
GEOMETRIC_NORMAL = """
float3 n = cross(ddy(WorldCM.xyz),ddx(WorldCM.xyz));
n *= rsqrt(max(dot(n,n),1.e-12));
return dot(Cam.xyz,n) < 0. ? -n : n;
"""
PROJECT_NORMAL = """
float3 n = normalize(Face.xyz);
float3 axisWeight = abs(n);
float3 u = axisWeight.z > .6 || axisWeight.x > axisWeight.y ?
           float3(0,1,0) : float3(-1,0,0);
float3 v = axisWeight.z > .6 ? float3(-1,0,0) : float3(0,0,-1);
return normalize(n * max(.1,TexN.z) + (TexN.x*u + TexN.y*v)*Strength);
"""
ATLAS_UV = """
float3 w = abs(Face.xyz);
float along = w.x > w.y ? WorldCM.y : -WorldCM.x;
float plane = w.x > w.y ? WorldCM.x : WorldCM.y;
float2 block = float2(along / WIDTH_CM,(WorldCM.z - START_CM) / HEIGHT_CM);
float2 slot = floor(block);
float key = floor(plane * .01);
float choice = floor(16. * frac(sin(dot(float3(slot,key),float3(17.11,42.7,17.52))) * 392.87));
float2 cell = float2(fmod(choice,4.),floor(choice*.25));
float2 local = float2(frac(block.x),1.-frac(block.y));
return (cell + .004 + local * .992)*.25;
"""
# Vehicle vertex colour is written from the four server damage channels.
# Red holds intact paint, green holds unburnt finish and blue holds clear glass.
BODY = """
float wear = saturate(1.-Panel.r);
float ash = saturate(1.-Panel.g);
float glass = saturate(1.-Panel.b);
float2 q = UV.xy * float2(920,413);
float fade = 1. - smoothstep(1.2,4.8,length(fwidth(q)));
float grain = frac(52.982*frac(dot(floor(q),float2(.06711,.005838))));
float scratch = smoothstep(.73,.99,grain)*fade;
float score = abs(frac(q.y*.072 + sin(q.x*.091)*.16) - .5);
float chipped = (1.-smoothstep(.01,.07,score))*scratch;
float cracks = 1.-smoothstep(.005,.064,abs(frac(q.x*.041+sin(q.y*.18)*.09)-.5));
float3 paint = Base.rgb * (1.-wear*.54);
paint = lerp(paint,float3(.37,.32,.28),wear*(scratch*.42+chipped*.58));
paint = lerp(paint,float3(.42,.55,.61),glass*(.23 + cracks*fade*.62));
float3 soot = float3(.027,.025,.024) * (.85+.3*grain*fade);
return lerp(paint,soot,ash*.96);
"""
WAVES = """
float2 p = WorldCM.xy*.01;
float t = Seconds*.86;
float2 slope = float2(sin(p.x*.71+p.y*.44+t),cos(p.y*.83+t*.91))*.055;
slope += float2(cos(p.x*2.6+p.y*.28-t*1.2),sin(p.x*1.24+p.y*3.1+t*1.7))*.033;
float nearWeight = 1.-smoothstep(.08,.95,length(fwidth(p)));
slope += float2(cos(p.x*8.1-p.y*4.2+t*3.1),sin(p.y*8.2+t*3.3))*.023*nearWeight;
return normalize(float3(slope,1.));
"""
# UV-space filaments move with the skinned surface. A camera-facing rim keeps
# the silhouette legible at a distance after subpixel detail fades away.
CHARGE = """
float facing = saturate(abs(dot(normalize(Face.xyz),normalize(Cam.xyz))));
float rim = pow(1.-facing,2.1);
float2 q = UV.xy*float2(27.,19.);
float t = Seconds*3.5;
float swirl = sin(q.x*.67 + t) + cos(q.y*1.2 - t*.75);
float field = q.y + swirl*.75 + sin(q.x*3.2 + t*2.)*.19 + sin(q.x*8.5-t)*.067;
float d = abs(frac(field)-.5);
float aa = max(.005,fwidth(field));
float nearFade = 1.-smoothstep(.18,.65,aa);
float lineMask = (1.-smoothstep(.008,.025+aa,d))*nearFade;
float pulse = .76+.24*sin(t*2.8 + swirl*1.6);
float surge = smoothstep(.28,.92,.5+.5*sin(q.x*.37+q.y*.51-t*1.8));
float3 edge = float3(.075,.68,1.)*(.14+rim*2.75)*pulse;
float3 arcs = lerp(float3(.29,.21,1.),float3(.36,.97,1.),surge);
return edge + arcs*(.63+2.36*surge)*lineMask;
"""


def master(name, roughness, metal=0., use=None, span=400., glow=False, mesh=False,
           normal=None, orm=None, vehicle=False, surface_roughness=None, atlas=None):
    g = Graph(name)
    color = g.node(ue.MaterialExpressionVectorParameter, parameter_name="Color",
                   default_value=ue.LinearColor(1., 1., 1., 1.))
    base = color
    rough = g.scalar("Roughness", roughness)
    metallic = g.scalar("Metallic", metal)
    # Reset the flag on repeat builds so removing a projected map is safe.
    g.mat.set_editor_property("tangent_space_normal", True)
    if mesh:
        if use:
            base = g.custom("return Photo.rgb * TintColor.rgb;", 3,
                            Photo=g.tex(use), TintColor=color)
        if normal:
            g.bind(g.tex(normal, normal=True), MP.MP_NORMAL)
        if orm:
            maps = g.tex(orm, masks=True)
            rough = g.custom("return clamp(Masks.g,.075,1.);", 1, Masks=maps)
            metallic = g.custom("return saturate(Masks.b);", 1, Masks=maps)
            g.bind(g.custom("return Masks.r;", 1, Masks=maps), MP.MP_AMBIENT_OCCLUSION)
        if vehicle:
            panel = g.node(ue.MaterialExpressionVertexColor)
            base = g.custom(BODY, 3, Base=base, Panel=panel,
                            UV=g.node(ue.MaterialExpressionTextureCoordinate))
            rough = g.custom("return saturate(Finish+.38*(1.-Panel.r)+.65*(1.-Panel.g));",
                             1, Finish=rough, Panel=panel)
            metallic = g.custom("return Finish*Panel.g;", 1, Finish=metallic, Panel=panel)
            if name == "Windshield":
                g.mat.set_editor_property("blend_mode", ue.BlendMode.BLEND_TRANSLUCENT)
                g.mat.set_editor_property("translucency_lighting_mode",
                                          ue.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
                cam = g.node(ue.MaterialExpressionCameraVectorWS)
                surface = g.node(ue.MaterialExpressionPixelNormalWS)
                opacity = g.custom("""
                    float grazing = pow(1.-saturate(abs(dot(Cam.xyz,Face.xyz))),3.);
                    return saturate(.34+.41*grazing+.38*(1.-Panel.b)+.7*(1.-Panel.g));
                """, 1, Cam=cam, Face=surface, Panel=panel)
                g.bind(opacity, MP.MP_OPACITY)
    elif name == "Water":
        world = g.node(ue.MaterialExpressionWorldPosition)
        waves = g.custom(WAVES, 3, WorldCM=world, Seconds=g.node(ue.MaterialExpressionTime))
        g.mat.set_editor_property("tangent_space_normal", False)
        g.bind(waves, MP.MP_NORMAL)
        base = g.custom("""
            float fade = pow(1.-saturate(dot(Wave.xyz,Cam.xyz)),4.);
            return lerp(TintColor.rgb*.41,float3(.23,.47,.59),fade);
        """, 3, Wave=waves, TintColor=color, Cam=g.node(ue.MaterialExpressionCameraVectorWS))
    elif use or name in ("Office", "CurtainWall", "Shopfront"):
        point = g.node(ue.MaterialExpressionWorldPosition)
        cam = g.node(ue.MaterialExpressionCameraVectorWS)
        face = g.custom(GEOMETRIC_NORMAL, 3, WorldCM=point, Cam=cam)
        if name in ("Asphalt", "Paving", "Marking"):
            uv = g.custom("return float2(WorldCM.y,-WorldCM.x)/" + str(span) + ";", 2, WorldCM=point)
        else:
            uv = g.custom(FACES.replace("SPAN", str(span)), 2, WorldCM=point, Face=face)
        photo = g.tex(use, uv) if use else color
        if surface_roughness:
            rough = g.custom("return clamp(lerp(Finish,MapR.r,.68),.09,.97);", 1,
                             Finish=rough, MapR=g.tex(surface_roughness, uv, masks=True))
        if normal:
            power = dict(Asphalt=.76, Marking=.38, Paving=.63, Office=.18,
                         CurtainWall=.09, Shopfront=.13).get(name,.52)
            projected = g.custom(PROJECT_NORMAL, 3, Face=face, TexN=g.tex(normal, uv, normal=True),
                                 Strength=g.scalar("NormalStrength", power))
            g.mat.set_editor_property("tangent_space_normal", False)
            g.bind(projected, MP.MP_NORMAL)
        if name in ("Office", "CurtainWall", "Shopfront"):
            facade_code = facade(name)
            base = g.custom(facade_code, 3, WorldCM=point, Face=face, TintColor=color, Photo=photo, Cam=cam)
            # Match glossy window inserts to their antialiased borders.
            mask = facade_code.split("float v =")[0]
            rough = g.custom(mask + """
                return axisWeight.z > .6 ? .72 : lerp(max(.46,Finish),.16,pane);
            """, 1, WorldCM=point, Face=face, Finish=rough)
            if atlas:
                width, height, origin = (810,460,0) if name=="Shopfront" else (1400,1400,460)
                tile = ATLAS_UV.replace("WIDTH_CM",str(width)).replace(
                    "HEIGHT_CM",str(height)).replace("START_CM",str(origin))
                coords = g.custom(tile, 2, WorldCM=point, Face=face)
                wall = g.tex(atlas, coords, parameter="FacadeAtlas")
                base = g.custom("""
                    float3 plaster = Wall.rgb * (.78 + .26*TintColor.rgb);
                    float grazing = pow(1.-saturate(dot(Face.xyz,Cam.xyz)),3.);
                    float3 tint = float3(.14,.25,.33)*grazing;
                    return abs(Face.z)>.6 ? Fallback.rgb : plaster + tint;
                """, 3, Wall=wall, Face=face, Cam=cam, TintColor=color, Fallback=base)
                rough = g.custom("""
                    float brightness = dot(Wall.rgb,float3(.21,.72,.07));
                    float window = smoothstep(.01,.21,brightness);
                    return abs(Face.z)>.6 ? Fallback : lerp(.2,.71,window);
                """,1, Wall=wall,Face=face,Fallback=rough)
        elif name == "Asphalt":
            if patch:
                wide = g.custom("return float2(WorldCM.x+WorldCM.y*.16,WorldCM.y)/1780.;",
                                2, WorldCM=point)
                detail = g.tex(patch, wide, parameter="Wear")
                base = g.custom("return Photo.rgb * (.55 + .4*DetailMap.rgb);", 3,
                                Photo=photo, DetailMap=detail)
                rough = g.custom("return saturate(Finish + .16*(DetailMap.g-.4) + .13*(Photo.g-.22));",
                                 1, Finish=rough, DetailMap=detail, Photo=photo)
            else:
                base = g.custom("return Photo.rgb * .64;", 3, Photo=photo)
        elif name == "Marking":
            base = g.custom("return TintColor.rgb * (.54 + Photo.rgb * .56);", 3,
                            Photo=photo, TintColor=color)
        elif name == "Paving":
            base = g.custom("return lerp(Photo.rgb, Photo.rgb * TintColor.rgb, .35);", 3,
                            Photo=photo, TintColor=color)
        else:
            base = g.custom("return TintColor.rgb * (.53 + Photo.rgb * .87);", 3,
                            Photo=photo, TintColor=color)
    g.bind(base, MP.MP_BASE_COLOR)
    if name == "Electrified":
        light = g.custom(CHARGE, 3, Face=g.node(ue.MaterialExpressionPixelNormalWS),
                         Cam=g.node(ue.MaterialExpressionCameraVectorWS),
                         UV=g.node(ue.MaterialExpressionTextureCoordinate),
                         Seconds=g.node(ue.MaterialExpressionTime))
        g.bind(light, MP.MP_EMISSIVE_COLOR)
    elif glow:
        glow_inputs = {"TintColor": color}
        factor = "4."
        if vehicle:
            glow_inputs["Panel"] = panel
            factor = "(4.*Panel.g*Panel.r)"
        g.bind(g.custom("return TintColor.rgb * " + factor + ";", 3, **glow_inputs), MP.MP_EMISSIVE_COLOR)
    g.bind(rough, MP.MP_ROUGHNESS)
    g.bind(metallic, MP.MP_METALLIC)
    g.save()


def plume(name, fire):
    g = Graph(name)
    g.mat.set_editor_property("blend_mode", ue.BlendMode.BLEND_TRANSLUCENT)
    g.mat.set_editor_property("shading_model", ue.MaterialShadingModel.MSM_UNLIT)
    color = g.node(ue.MaterialExpressionVectorParameter, parameter_name="Color",
                   default_value=ue.LinearColor(1., 1., 1., 1.))
    point = g.node(ue.MaterialExpressionWorldPosition)
    cam = g.node(ue.MaterialExpressionCameraVectorWS)
    face = g.custom(GEOMETRIC_NORMAL, 3, WorldCM=point, Cam=cam)
    turbulence = g.custom("""
        float3 p = WorldCM.xyz*.046;
        p.z -= Seconds*5.;
        float n = sin(p.x+sin(p.y*1.8)+.8*p.z)*cos(p.y-.4*p.z);
        float fine = sin(p.z*3.+cos(p.x*2.6));
        return saturate(.51+.32*n+.17*fine);
    """, 1, WorldCM=point, Seconds=g.node(ue.MaterialExpressionTime))
    strength = "8.1" if fire else ".79"
    alpha = ".86" if fire else ".43"
    g.bind(g.custom("return TintColor.rgb*(.55+NoiseValue)*" + strength + ";", 3,
                    TintColor=color, NoiseValue=turbulence), MP.MP_EMISSIVE_COLOR)
    g.bind(g.custom("return saturate(dot(Face.xyz,Cam.xyz))*NoiseValue*" + alpha + ";", 1,
                    Face=face, Cam=cam, NoiseValue=turbulence), MP.MP_OPACITY)
    g.save()


def skyline(cube):
    if not cube:
        return
    g = Graph("Skyline")
    g.mat.set_editor_property("shading_model", ue.MaterialShadingModel.MSM_UNLIT)
    g.mat.set_editor_property("is_sky", True)
    g.mat.set_editor_property("two_sided", True)
    sky = g.node(ue.MaterialExpressionTextureSampleParameterCube, parameter_name="Daylight",
                 texture=cube, sampler_type=ue.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
    direction = g.custom("""
        float3 v = -Cam.xyz;
        return float3(-.971*v.x-.239*v.y,.239*v.x-.971*v.y,v.z);
    """, 3, Cam=g.node(ue.MaterialExpressionCameraVectorWS))
    g.wire(direction, sky, "")
    # The directional light supplies the sun. Bound its contribution to the
    # sky capture so very bright pixels do not overwhelm the ambient light.
    g.bind(g.custom("return min(Photo.rgb, 12.)*.89;", 3, Photo=sky), MP.MP_EMISSIVE_COLOR)
    g.save()


road = texture("asphalt.jpg")
road_normal = texture("asphalt_n.jpg", normal=True)
patch = texture("patch.jpg")
concrete = texture("concrete.jpg")
concrete_normal = texture("concrete_n.jpg", normal=True)
paver = texture("paver.jpg")
paver_normal = texture("paver_n.jpg", normal=True)
glazing = texture("facade.jpg")
glazing_normal = texture("facade_n.jpg", normal=True)
road_finish = texture("asphalt_r.jpg", masks=True)
paver_finish = texture("paver_r.jpg", masks=True)
concrete_finish = texture("concrete_r.jpg", masks=True)
glazing_finish = texture("facade_r.jpg", masks=True)
shops = texture("shops.jpg") if (ART / "shops.jpg").is_file() else None
homes = texture("homes.jpg") if (ART / "homes.jpg").is_file() else None
skyline(texture("sky.hdr", cube=True))
master("Paint", .49)
master("Glow", .24, glow=True)
master("Headlight", .21, mesh=True, glow=True, vehicle=True)
master("Bodywork", .36, mesh=True, vehicle=True)
master("Windshield", .11, .07, mesh=True, vehicle=True)
plume("Fire", True)
plume("Smoke", False)
master("Concrete", .82, use=concrete, span=490., normal=concrete_normal, surface_roughness=concrete_finish)
master("Asphalt", .79, use=road, span=480., normal=road_normal, surface_roughness=road_finish)
master("Marking", .64, use=road, span=480., normal=road_normal, surface_roughness=road_finish)
master("Paving", .83, use=paver or concrete, span=405., normal=paver_normal, surface_roughness=paver_finish)
master("CurtainWall", .19, .18, use=glazing, span=1536., normal=glazing_normal, surface_roughness=glazing_finish)
master("Shopfront", .24, .08, use=glazing, span=1120., normal=glazing_normal, surface_roughness=glazing_finish, atlas=shops)
master("Office", .57, use=concrete or glazing, span=530., normal=concrete_normal, surface_roughness=concrete_finish, atlas=homes)
master("Water", .14, .09)

# Optional mesh texture metadata is carried after each section's UVs.
# Read one mesh at a time, including when building from the editor commandlet.
city = ROOT / "Content" / "City"
data = json.loads((city / "PortSol.json").read_text(encoding="utf-8"))
sources = set()


def collect(sections):
    for row in sections:
        if len(row) >= 5 and isinstance(row[4], str) and row[4]:
            sources.add(row[4])


for key in data.get("meshKeys", []):
    if not re.fullmatch(r"[a-zA-Z0-9_-]+", key):
        raise ValueError("Invalid Port Sol mesh name")
    collect(json.loads((city / (key + ".json")).read_text(encoding="utf-8")))
for model in data.get("meshes", {}).values():
    collect(model)
for filename in sorted(sources):
    albedo = texture(filename, directory=MESH_ART)
    if albedo:
        stem = asset_name(filename)
        has_normal = (MESH_ART / (stem + "_n.jpg")).is_file()
        has_masks = (MESH_ART / (stem + "_orm.jpg")).is_file()
        normal = texture(stem + "_n.jpg", normal=True, directory=MESH_ART) if has_normal else None
        masks = texture(stem + "_orm.jpg", directory=MESH_ART, masks=True) if has_masks else None
        vehicle = bool(re.fullmatch(r"(v|motor)\d+|vector",stem))
        master("Mapped_" + stem, .6, use=albedo, mesh=True, normal=normal, orm=masks, vehicle=vehicle)
        if stem == "runner":
            master("Electrified", .6, use=albedo, mesh=True, normal=normal, orm=masks)

ue.log("Port Sol surface generation complete")
