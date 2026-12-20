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
FLEET = json.loads((ROOT / "Content/City/PortSol.json").read_text("utf-8"))["fleet"]


def hand_tone(name):
    source = (ART.parent / "visitor-hands.mjs").read_text("utf-8")
    swatches = json.loads(re.search(r"export const handTones=([^;]+);", source).group(1))
    rgb = swatches[int(name.removeprefix("Mapped_promenade"))]
    return "float3(%s)" % ",".join("%.8f" % (((v / 255 + .055) / 1.055) ** 2.4) for v in rgb)


def cafe_fragment(name, filename="cafe-finish.mjs"):
    """Translate the shared operations in the street and pavilion materials."""
    source = (ART.parent / filename).read_text("utf-8")
    match = re.search(r"export const " + re.escape(name) + r"=`([^`]+)`;", source)
    if not match:
        raise RuntimeError("Missing fragment " + name + " in " + filename)
    dialect = {"mix": "lerp", "fract": "frac", "vec4": "float4", "vec3": "float3", "vec2": "float2"}
    return re.sub(r"\b(mix|fract|vec[234])\b", lambda m: dialect[m.group()], match.group(1))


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

    def tex(self, image, uv=None, normal=False, masks=False, parameter="Albedo", linear=False):
        sampler = (ue.MaterialSamplerType.SAMPLERTYPE_NORMAL if normal
                   else ue.MaterialSamplerType.SAMPLERTYPE_MASKS if masks or linear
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


# Intersect the transmitted camera ray with a room in metres behind the
# window. The cell origin and blind height are fixed in world coordinates.
OFFICE_LIGHT = """
float3 n = normalize(Face.xyz);
float3 ray = -normalize(Cam.xyz);
float3 tangent = float3(-n.y,n.x,0.);
float width = BAY_WIDTH;
float2 span = float2(width,3.4);
float2 field = float2(dot(WorldCM.xyz,tangent),WorldCM.z-460.)*.01 / span;
float2 cell = floor(field);
float2 uv = frac(field);
float2 aa = clamp(fwidth(field),.001,.16);
float2 edge = min(uv,1.-uv);
float2 border = smoothstep(float2(.016,.044)-aa,float2(.028,.068)+aa,edge);
float mullion = smoothstep(.006-aa.x,.013+aa.x,abs(uv.x-.5));
float pane = border.x*border.y*mullion*(1.-smoothstep(.78-aa.y,.811+aa.y,uv.y));
float3 h = frac(float3(cell,floor(dot(WorldCM.xyz,n)*.008+.22))*float3(.1031,.1099,.13787));
h += dot(h,h.yzx+18.37);
float3 key = frac((h.xxy+h.yzz)*h.zyx);
float lit = smoothstep(.34,.65,key.r*.68+key.b*.32);
float2 slope = float2(dot(ray,tangent),ray.z)/(max(.055,-dot(n,ray))*span);
float2 travel = abs(step(0.,slope)-uv)/max(.0001,abs(slope));
float depth = min(min(travel.x,travel.y),5.35);
float2 endUV = saturate(uv+slope*depth);
float ceiling = step(.999,endUV.y);
float floorHit = step(endUV.y,.001);
float endWall = step(5.349,depth);
float2 overhead = abs(frac(float2(endUV.x*2.,depth*.46))-.5);
float fixtures = (1.-smoothstep(.074,.104,overhead.x))*(1.-smoothstep(.24,.29,overhead.y));
float partition = smoothstep(.014,.024,abs(frac(depth*.62)-.5));
float furniture = step(.09,endUV.y)*step(endUV.y,.36)*step(.25,frac(endUV.x*2.+key.g));
float shade = lerp(.53,1.,endWall)*lerp(.22,1.,partition)*(1.-.83*furniture);
shade = lerp(shade,.13,floorHit);
shade = lerp(shade,.73+2.8*fixtures,ceiling);
float blindUV = uv.y+.125*slope.y;
float blind = smoothstep(.32,.93,key.g)*smoothstep(.02,.06,blindUV-.21-key.b*.4);
float slat = .8+.19*sin(blindUV*154.)*(1.-smoothstep(.008,.033,aa.y));
shade = lerp(shade,slat*.51,blind);
float fade = 1.-smoothstep(.04,.36,max(aa.x,aa.y));
shade = lerp(.55,shade,fade);
float3 light = lerp(float3(1.,.565,.255),float3(.58,.82,1.),smoothstep(.61,.93,key.b));
float power = lerp(.095,.117+.531*key.g,step(.5,Phase));
if(Phase>.5){
    // Share the lighting schedule within a floor. Neighboring hotels and
    // offices differ in tenancy, lamp color and the hours they stay open.
    float2 block=floor(float2(WorldCM.y,-WorldCM.x)/6250.);
    float address=frac(dot(block,float2(.75487766,.56984029))+.351);
    float mint=1.-smoothstep(.036,.086,abs(address-.083));
    float nightShift=smoothstep(.37,.86,address);
    float row=frac((cell.y+1.)*.381966+address*7.27);
    row=frac(row*(row+9.57));
    float available=.14*nightShift+.18*mint;
    lit=smoothstep(.426,.657,key.r*.57+row*.25+key.b*.18+available);
    light=lerp(float3(1.,.534,.244),float3(.565,.789,1.),smoothstep(.35,.69,row*.43+key.b*.22+address*.35));
    light=lerp(light,float3(.54,1.,.779),mint*(.55+.38*row));
    power=(.075+.71*key.g)*(.36+.79*nightShift+.93*mint)*(.51+.98*row);
    if(Phase<1.5){
        float3 P=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;
        float suite=frac(floor((P.x+P.z)/10.2)*.618+floor((P.y-4.6)/3.4)*.331+address*4.287);
        float warm=smoothstep(.64,.9,suite);
        power*=.52+.79*smoothstep(.13,.83,suite)+.64*warm;
        light=lerp(light,float3(1.,.659,.341),warm*.58);
        if(P.z>1056.&&P.z<1106.&&P.x>144.&&P.x<222.){
            lit=max(lit,.31+.46*row);
            power*=1.52;
            light=lerp(light,float3(.53,1.,.787),P.x<184.?.69:.18);
        }
    }
    // Pale blue floors had merged into long white bars by night. Retain
    // occasional bright ceilings and vary the lamps across room clusters.
    if(Phase>1.5){
        float suite=frac((floor(cell.x*.333)+address*5.39)*.75487766+cell.y*.391);
        float halfLight=smoothstep(.18,.57,suite);
        power*=.39+.53*halfLight;
        light=lerp(light,float3(1.,.603,.32),.51*smoothstep(.63,.94,suite));
    }
}
float2 bayPitch=slope,bayUV=uv,bayID=cell,bayFootprint=aa;
float baySeed=floor(dot(WorldCM.xyz,n)*.008+.22)*.73;
OFFICE_DETAIL
float3 emission = light*shade*power*lit*pane*bayShade*bayRecess;
emission+=bayStrip*pane*lerp(.32,.51+lit*1.14,step(.5,Phase));
float grazing = pow(saturate(1.-abs(dot(n,ray))),3.);
emission += min(Probe.rgb,float3(1.,1.,1.))*(.071+.39*grazing)*lerp(1.,.26,step(.5,Phase))*pane;
return emission*(1.-step(.55,abs(n.z)));
"""

COAST_SKY = """
float3 ray = -normalize(Cam.xyz);
float3 sky = min(Photo.rgb,10.);
float ht = saturate(ray.z);
float3 lightProbe=lerp(sky*float3(.74,.85,.975),float3(.6,.785,1.),.24*(1.-smoothstep(0.,.19,ht)));
if(Phase<.5 && DirectView<.5) return lightProbe;
float density = dot(sky,float3(.21,.72,.07));
if(Phase<.5){
    // Tangent-plane cumulus. Derive the light-facing slope from each
    // noise cell analytically so its shading is independent of resolution.
    float2 q=ray.xy*1.76/(ht+.137)+float2(3.47,1.76);
    float2 towardLight=normalize(float2(-.68,-.85));
    float weight=.405;
    float billow=0.;
    float relief=0.;
    float textureDetail=0.;
    for(int i=0;i<7;i++){
        float2 ij=floor(q);
        float2 f=frac(q);
        float2 t=f*f*(3.-2.*f);
        float4 cx=ij.x+float4(0.,1.,0.,1.);
        float4 cy=ij.y+float4(0.,0.,1.,1.);
        float4 v=frac(cx*.1031+cy*.2137);
        v*=v+19.19;
        v=frac(v*(v+3.24));
        float a=lerp(v.x,v.y,t.x);
        float b=lerp(v.z,v.w,t.x);
        float h=lerp(a,b,t.y);
        float2 slope=6.*f*(1.-f)*float2(lerp(v.y-v.x,v.w-v.z,t.y),b-a);
        billow+=weight*h;
        relief-=sqrt(weight)*dot(slope,towardLight);
        if(i>=2)textureDetail+=weight*(.53-abs(2.*h-1.));
        q=float2(q.x*1.86-q.y*.92,q.x*.92+q.y*1.86);
        towardLight=float2(towardLight.x*.896-towardLight.y*.443,
                           towardLight.x*.443+towardLight.y*.896);
        weight*=.61;
    }
    float coast=smoothstep(.015,.09,ht)*(1.-smoothstep(.34,.68,ht));
    float depth=billow+.62*textureDetail-.542-.091*smoothstep(.17,.38,ht);
    float coverage=smoothstep(-.061,.071,depth)*coast;
    float edge=1.-smoothstep(.018,.075,depth);
    float brightness=saturate(.105+.68*ht+.29*relief+.184*edge+
                              1.46*textureDetail-.36*smoothstep(.07,.25,depth));
    float3 white=lerp(float3(.424,.508,.657),float3(1.47,1.475,1.512),brightness);
    // The low marine layer scatters more light than the zenith. Only
    // change direct daylight. Keep the ambient probe and sunset separate.
    float marine=1.-smoothstep(.09,.52,ht);
    float3 blue=lerp(float3(.29,.487,.815),float3(.019,.09,.263),smoothstep(.022,.248,ht));
    blue=lerp(blue,float3(.522,.665,.871),marine*.61);
    float3 clearSky=lerp(lightProbe,blue,(.42+.53*smoothstep(.04,.25,ht))*(1.-smoothstep(1.18,3.,density)));
    float shoreZ=-Observer.x*.01;
    float3 highBay=float3(.031,.073,.185);
    float3 directSky=clearSky;
    float3 daylight=lerp(clearSky,white,coverage*.965);
    BAY_DAYLIGHT
    return daylight;
}
float2 p = ray.xy/(ht+.07);
float cumulus = 0.;
float weight = .546;
for(int ix=0;ix<4;ix++){
    float2 ij = floor(p);
    float2 f = frac(p);
    f = f*f*(3.-2.*f);
    // Compute shared corners identically on both sides of a cell. Adding
    // phase offsets after the hash introduced visible seams over the moon.
    float4 cx = ij.x+float4(0.,1.,0.,1.);
    float4 cy = ij.y+float4(0.,0.,1.,1.);
    float4 v = frac(cx*.1031+cy*.2137);
    v *= v+19.19;
    v = frac(v*(v+3.24));
    cumulus += weight * lerp(lerp(v.x,v.y,f.x),lerp(v.z,v.w,f.x),f.y);
    weight *= .49;
    p = float2(p.x*2.08-p.y*.65,p.x*.65+p.y*2.08);
}
float vapor = smoothstep(.406,.714,cumulus+.057*saturate(density))*smoothstep(.009,.058,ht);
float sundown = pow(saturate(dot(ray,normalize(float3(.86,.47,.08)))),6.);
if(Phase<1.5){
    // Low marine layer, lit on the upper edge, under a warm clear belt.
    // Anchor its undulations to the sight direction, independent of FOV.
    float altitude=ht+.042*(cumulus-.48);
    float bank=.5+.28*sin(ray.y*8.6-ray.x*3.3)+.19*cos(ray.x*14.+ray.y*11.);
    float shelf=.026+.059*bank+.03*(cumulus-.5);
    float shade=1.-smoothstep(shelf-.023,shelf+.012,ht);
    float edge=exp(-abs(ht-shelf)*81.)*(.25+.75*sundown);
    float3 ember=lerp(float3(1.03,.162,.265),float3(2.32,.73,.3),sundown);
    float3 zenith=lerp(float3(.135,.047,.22),float3(.54,.245,.286),sundown);
    float3 twilight=lerp(ember,zenith,smoothstep(.088,.37,altitude));
    twilight*=lerp(float3(.77,.29,.71),float3(1.,1.,1.),smoothstep(.021,.142,altitude));
    float3 backlit=lerp(float3(.115,.046,.214),float3(.314,.069,.173),sundown);
    twilight=lerp(twilight,backlit,.76*vapor);
    twilight=lerp(twilight,float3(.066,.026,.115)+float3(.127,.038,.067)*cumulus,.95*shade);
    twilight+=float3(.42,.075,.063)*edge*(1.-vapor*.69);
    float inland=1.-smoothstep(545.,1020.,-Observer.x*.01);
    float3 afterglow=lerp(float3(1.56,.661,1.71),float3(.64,.348,1.34),smoothstep(.05,.48,ht));
    afterglow=lerp(afterglow,float3(.49,.19,.69),vapor*.79);
    afterglow+=float3(.21,.103,.25)*edge-.12*shade;
    float glow=smoothstep(.05,.136,altitude)*(1.-smoothstep(.165,.34,altitude));
    twilight+=float3(.68,.43,.21)*glow*(.7+.3*sundown)*(1.-.72*vapor)*(1.-inland)*DirectView;
    return lerp(twilight,afterglow,.85*inland*DirectView);
}
float3 nightRay=float3(ray.y,ray.z,-ray.x);
MOON_DETAIL
return midnight;
"""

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
ATLAS_FACE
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
float2 swells=float2(sin(p.x*.13+p.y*.21+t*.39),cos(p.y*.26-p.x*.19+t*.34));
float2 offset=swells*1.9+float2(Chop.r, Ripple.r)*6.1;
float2 slope=float2(sin(p.x*.71+p.y*.44+t+offset.x),cos(p.y*.83+t*.91+offset.y))*.012;
slope+=.48*float2(Chop.r-Ripple.r,Ripple.g-.31);
float nearWeight = 1.-smoothstep(.08,.95,length(fwidth(p)));
slope+=float2(cos(p.x*8.1-p.y*4.2+t*3.1),sin(p.y*8.2+t*3.3))*.013*nearWeight;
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


def guest_motion(g):
    """Interpolate the native signed pose table in the vertex shader."""
    address = g.node(ue.MaterialExpressionTextureCoordinate, coordinate_index=1)
    atlas = g.node(ue.MaterialExpressionTextureObjectParameter,
                   parameter_name="PoseTable", texture=road_finish,
                   sampler_type=ue.MaterialSamplerType.SAMPLERTYPE_MASKS)
    def vector(name):
        return g.node(ue.MaterialExpressionVectorParameter,parameter_name=name,
                      default_value=ue.LinearColor(0.,0.,0.,0.))
    rows, basis = vector("PoseRows"), vector("PoseBasis")
    read = """
        int2 texel=int2(round(Address.xy));
        int3 a=int3(texel.x+CHANNEL,texel.y+int(Cursor.x),0);
        int3 b=int3(texel.x+CHANNEL,texel.y+int(Cursor.y),0);
        float3 delta=lerp(Atlas.Load(a).rgb,Atlas.Load(b).rgb,Cursor.z);
        float3 rotated=float3(delta.x*Basis.x-delta.y*Basis.y,
                              delta.x*Basis.y+delta.y*Basis.x,delta.z*Basis.z);
    """
    def position(frame, turn):
        return g.custom("if(Basis.z<.01)return float3(0.,0.,0.);"+
                        read.replace("CHANNEL","0")+"return rotated*327.67;",3,
                        Address=address,Atlas=atlas,Cursor=frame,Basis=turn)
    # Provide last frame's offset to velocity rendering. Without this, temporal
    # AA trails a walking hand even when the root motion is correct.
    switch = g.node(ue.MaterialExpressionPreviousFrameSwitch)
    g.wire(position(rows,basis),switch,"Current Frame")
    g.wire(position(vector("LastPoseRows"),vector("LastPoseBasis")),switch,"Previous Frame")
    g.bind(switch,MP.MP_WORLD_POSITION_OFFSET)
    vertex_normal = g.custom("if(Basis.z<.01)return Rest.xyz;"+
                             read.replace("CHANNEL","1")+"return normalize(rotated);",3,
                             Address=address,Atlas=atlas,Cursor=rows,Basis=basis,
                             Rest=g.node(ue.MaterialExpressionVertexNormalWS))
    interp = g.node(ue.MaterialExpressionVertexInterpolator)
    g.wire(vertex_normal,interp,"")
    g.mat.set_editor_property("tangent_space_normal",False)
    g.bind(g.custom("return normalize(Direction.xyz);",3,Direction=interp),MP.MP_NORMAL)


def master(name, roughness, metal=0., use=None, span=400., glow=False, mesh=False,
           normal=None, orm=None, vehicle=False, surface_roughness=None, atlas=None, venue=False):
    g = Graph(name)
    color = g.node(ue.MaterialExpressionVectorParameter, parameter_name="Color",
                   default_value=ue.LinearColor(1., 1., 1., 1.))
    base = color
    rough = g.scalar("Roughness", roughness)
    metallic = g.scalar("Metallic", metal)
    emission = None
    # Reset the flag on repeat builds so removing a projected map is safe.
    g.mat.set_editor_property("tangent_space_normal", True)
    if mesh:
        if name == "DistanceTraffic":
            base = g.custom("return pow(max(Swatch.rgb,0.),2.2);",3,
                            Swatch=g.node(ue.MaterialExpressionVertexColor))
        elif name == "Registration":
            coords = g.custom("""
                float2 localUV=clamp(UV.xy,.005,.995);
                return float2(localUV.x,(Serial+localUV.y)*.0625);
            """,2,UV=g.node(ue.MaterialExpressionTextureCoordinate),Serial=g.scalar("PlateRow",0.))
            base = g.tex(use,coords)
        elif name.startswith("Outfit"):
            # Full body atlases use the same metre-space garment masks as the browser.
            pair = g.node(ue.MaterialExpressionTextureCoordinate, coordinate_index=1)
            cloth = g.node(ue.MaterialExpressionTextureCoordinate, coordinate_index=2)
            dye = g.node(ue.MaterialExpressionVertexColor)
            coord = g.custom("return float2(Pair.x+.57*Pair.y,Cloth.x+.43*Pair.y)*2.15;",2,Pair=pair,Cloth=cloth)
            yarn = g.tex(texture("weave.jpg"),coord,parameter="ClothMap")
            grain = g.tex(texture("weave_n.jpg",normal=True),coord,normal=True)
            surface = """
                float3 bind=float3(Pair.x,Cloth.x,Pair.y);
                float coat=Mask.r;
                float3 ink=pow(max(Photo.rgb,.0001),.91)*.94;
                float ao=lerp(1.,saturate(Cloth.y),.46+.24*coat);
                if(abs(Pair.x)>.609 && coat<.01)ink=float3(.019,.023,.029);
            """+cafe_fragment("outfitDetail","cast.mjs")+(cafe_fragment("cruzDetail","cast.mjs") if name == "Outfit0" else "")+"""
                ink*=lerp(ao,ao*ao,.38);
                ink*=lerp(1.,clamp(.74+Weave.g*1.55,.56,1.36),.7*textile);
                return ink*lerp(.74,.91,textile);
            """
            # A single material section follows the character and courier bag.
            # The green vertex channel reserves thirds for strap, shell and tag.
            params = dict(Pair=pair, Cloth=cloth, Mask=dye, Photo=g.tex(use), Weave=yarn)
            if name in ("Outfit1", "Outfit5"):
                surface = """
                    if(Mask.g>.84)return float3(.89,.44,.027);
                    if(Mask.g>.5)return Pouch.rgb;
                    if(Mask.g>.16)return float3(.010,.015,.021);
                """ + surface
                params["Pouch"] = g.tex(texture("shoulder-bag.jpg", directory=MESH_ART))
            base = g.custom(surface,3,**params)
            rough = g.custom("return lerp(.57,.75+.08*Weave.g,smoothstep(.08,.56,Mask.r));",1,Mask=dye,Weave=yarn)
            g.bind(g.custom("return normalize(float3(Fine.xy*(.046+.53*Mask.r),1.));",
                            3,Fine=grain,Mask=dye), MP.MP_NORMAL)
            charge = g.custom(CHARGE,3,Face=g.node(ue.MaterialExpressionPixelNormalWS),
                              Cam=g.node(ue.MaterialExpressionCameraVectorWS),UV=coord,
                              Seconds=g.node(ue.MaterialExpressionTime))
            house = g.custom("""
                float3 P=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;
                float3 N=normalize(float3(Face.y,Face.z,-Face.x));
                float3 V=normalize(float3(Cam.y,Cam.z,-Cam.x));
                float3 Pigment=Base.rgb;
            """+cafe_fragment("houseFill","house-light.mjs"),3,
                WorldCM=g.node(ue.MaterialExpressionWorldPosition),Base=base,
                Face=g.node(ue.MaterialExpressionPixelNormalWS),Cam=g.node(ue.MaterialExpressionCameraVectorWS),
                Phase=g.scalar("PortSky",0.))
            edge_light = g.custom("""
                float3 P=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;
                float3 N=normalize(float3(Face.y,Face.z,-Face.x));
                float3 V=normalize(float3(Cam.y,Cam.z,-Cam.x));
                float3 Pigment=Base.rgb;
                float3 restP=float3(Pair.x,Cloth.x,Pair.y);
                float weaveMask=Mask.g>.16?0.:Mask.r;
            """+cafe_fragment("garmentLight","cast.mjs").replace("dFdx(", "ddx(").replace("dFdy(", "ddy("),3,
                Pair=pair,Cloth=cloth,Mask=dye,
                WorldCM=g.node(ue.MaterialExpressionWorldPosition),Base=base,
                Face=g.node(ue.MaterialExpressionPixelNormalWS),Cam=g.node(ue.MaterialExpressionCameraVectorWS),
                Phase=g.scalar("PortSky",0.))
            emission = g.custom("""
                float night=saturate(Phase-1.);
                float daylight=1.-saturate(Phase);
                float3 sky=Base.rgb*float3(.75,.83,1.)*(.014+.017*night);
                // Diffuse reflection off pale concrete lifts shaded skin. Model
                // the return light as a warm, low-contrast hemisphere.
                float3 pavement=(Base.rgb*.037+.006)*float3(1.,.714,.50);
                float midtone=saturate(1.-abs(dot(Base.rgb,float3(.21,.72,.07))-.135)*5.9);
                sky+=pavement*daylight+float3(.020,.013,.009)*midtone*daylight;
                sky+=Base.rgb*float3(.038,.031,.04)*saturate(1.-abs(Phase-1.));
                return House.rgb*.46+sky+EdgeLight.rgb*lerp(.82,.39,saturate(Phase))+Arcs.rgb*Live*.72;
            """,3,House=house,Base=base,EdgeLight=edge_light,Phase=g.scalar("PortSky",0.),
                Arcs=charge,Live=g.scalar("LiveCharge",0.))
            base = g.custom("""
                float bright=smoothstep(.16,.53,dot(Base.rgb,float3(.213,.715,.072)));
                return Base.rgb*lerp(1.-.17*bright,.61,saturate(Phase));
            """,3,Base=base,Phase=g.scalar("PortSky",0.))
        elif name.startswith("Sleeve"):
            # The UVs follow the garment through motion. Each look reuses
            # its existing street character atlas. Use the same stitching
            # and glove panels as the browser in undeformed coordinates.
            wrist = g.node(ue.MaterialExpressionTextureCoordinate, coordinate_index=1)
            cloth = g.node(ue.MaterialExpressionTextureCoordinate, coordinate_index=2)
            dye = g.node(ue.MaterialExpressionVertexColor)
            phase = g.scalar("PortSky",0.)
            coord = g.custom("return float2(Wrist.x,Wrist.y+Cloth.x*.57)*4.45;",2,Wrist=wrist,Cloth=cloth)
            yarn = g.tex(texture("weave.jpg"),coord,parameter="ClothMap")
            grain = g.tex(texture("weave_n.jpg",normal=True),coord,normal=True)
            mask = g.custom("return max(Mask.r,smoothstep(-.101,-.051,Wrist.x));",1,Mask=dye,Wrist=wrist)
            surface = """
                float3 bind=float3(Wrist.x+.731,Cloth.x+1.407,Wrist.y-.05);
                float coat=Mask.r,x=bind.x;
                float3 diffuseColor=Photo.rgb;
                float3 ink=pow(max(diffuseColor,.0001),.91)*.94;
                float ao=lerp(1.,saturate(Cloth.y),.46+.24*coat);
                if(x>=.609 && coat<.008)ink=float3(.019,.023,.029);
            """+cafe_fragment("gloveFinish","cast.mjs")+cafe_fragment("sleeveFinish","cast.mjs")+"""
                ink*=lerp(ao,ao*ao,.38);
                ink*=lerp(1.,clamp(.74+Weave.g*1.55,.56,1.36),Cover);
                float night=step(1.5,Phase);
                float gain=lerp(.63,.50,step(.5,Phase));
                return ink*lerp(gain,1.0,Cover)*lerp(1.,.91,night);
            """
            base = g.custom(surface,3,Wrist=wrist,Cloth=cloth,Mask=dye,Photo=g.tex(use),
                            Cover=mask,Weave=yarn,Phase=phase)
            rough = g.custom("return lerp(.56,.71+.08*Weave.g,Cover);",1,Cover=mask,Weave=yarn)
            g.bind(g.custom("return normalize(float3(Fine.xy*lerp(.048,.36,Cover),1.));",
                            3,Fine=grain,Cover=mask), MP.MP_NORMAL)
            charge = g.custom(CHARGE,3,Face=g.node(ue.MaterialExpressionPixelNormalWS),
                              Cam=g.node(ue.MaterialExpressionCameraVectorWS),UV=coord,
                              Seconds=g.node(ue.MaterialExpressionTime))
            emission = g.custom("""
                float edge=1.-saturate(abs(dot(normalize(Face.xyz),normalize(Cam.xyz))));
                float dusk=step(.5,Phase);
                float3 fill=Base.rgb*float3(.96,.91,.82)*(.115+.24*edge*edge+.22*dusk);
                float3 rim=Cover*float3(.013,.017,.024)*(.22+edge*edge);
                return fill+rim+Arcs.rgb*Live*.72;
            """,3,Base=base,Cover=mask,Face=g.node(ue.MaterialExpressionPixelNormalWS),
                Cam=g.node(ue.MaterialExpressionCameraVectorWS),Phase=phase,
                Arcs=charge,Live=g.scalar("LiveCharge",0.))
        elif name.startswith("Mapped_promenade"):
            guest_motion(g)
            dye = """
                float3 Textile=Photo.rgb;
                float3 Hue=TintColor.rgb;
                float Code=Mask.r;
                float3 Skin=HAND_RGB;
                float Style=GUEST_STYLE;
            """
            dye = dye.replace("HAND_RGB", hand_tone(name)).replace("GUEST_STYLE", str(float(name.removeprefix("Mapped_promenade"))))
            base = g.custom(dye+cafe_fragment("wardrobe","guest-wardrobe.mjs").replace("Photo","Textile"),3,
                Photo=g.tex(use),TintColor=color,Mask=g.node(ue.MaterialExpressionVertexColor))
            house = g.custom("""
                float3 P=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;
                float3 N=normalize(float3(Face.y,Face.z,-Face.x));
                float3 V=normalize(float3(Cam.y,Cam.z,-Cam.x));
                float3 Pigment=Base.rgb;
            """+cafe_fragment("houseFill","house-light.mjs"),3,
                WorldCM=g.node(ue.MaterialExpressionWorldPosition),Base=base,
                Face=g.node(ue.MaterialExpressionPixelNormalWS),Cam=g.node(ue.MaterialExpressionCameraVectorWS),
                Phase=g.scalar("PortSky",0.))
            # The illuminated soffit turns the corner at (-21.54,-24.55).
            # Approximate its diffuse bounce on the moving crowd without
            # attaching a new light or a shadow pass to every person.
            emission = g.custom("""
                float3 p=WorldCM.xyz*.01;
                float2 d=max(float2(p.y,-p.x)+float2(21.54,24.55),0.);
                float fall=(1.-smoothstep(2.,10.,length(d)))*step(.5,Phase);
                float3 n=normalize(Face.xyz);
                float3 warm=normalize(float3(d.y,-d.x,4.-p.z));
                float3 strip=normalize(float3(-d.y,d.x,.72));
                float3 amber=float3(1.08,.65,.32)*(.095+.69*saturate(dot(n,warm)));
                float3 rose=float3(.87,.066,.30)*pow(saturate(dot(n,strip)),2.);
                float rim=pow(1.-saturate(abs(dot(n,Cam.xyz))),3.);
                float2 plaza=float2(p.y,-p.x)-float2(14.,-36.);
                float east=(1.-smoothstep(2.,8.,abs(plaza.x)))*(1.-smoothstep(21.,27.,abs(plaza.y)));
                float3 lamp=normalize(float3(-.37,-.46,.73));
                float3 gold=float3(1.,.61,.29)*(.18+.72*saturate(dot(lamp,n)));
                float3 blue=float3(.039,.55,1.)*(.06+.43*saturate(-n.y));
                float2 bar=abs(float2(p.y,-p.x)-float2(19.96,-32.88));
                float table=(1.-smoothstep(1.7,3.27,bar.x))*(1.-smoothstep(8.71,10.,bar.y));
                float light=.21+.91*saturate(dot(n,normalize(float3(-.23,-.46,.74))));
                float3 cafe=table*(Base.rgb*float3(.80,.49,.36)*light+float3(.96,.11,.28)*rim*.126);
                float underSeat=table*smoothstep(6.69,7.04,bar.y)*(1.-smoothstep(.13,1.36,p.z));
                float3 guestWS=float3(p.y,p.z,-p.x),faceWS=float3(n.y,n.z,-n.x);
                float3 wardrobeColor=Base.rgb,crowdLight=float3(0.,0.,0.);
                """ + cafe_fragment("arcadeCrowd","avenue-light.mjs") + """
                return House.rgb+step(.5,Phase)*crowdLight+fall*(Base.rgb*(amber+rose)+rim*(.087*amber+.14*rose))+
                    step(.5,Phase)*(1.-.76*underSeat)*(cafe+east*(Base.rgb*(gold+blue)+rim*(.12*gold+.08*blue)));
            """,3,House=house,WorldCM=g.node(ue.MaterialExpressionWorldPosition),Base=base,
                Face=g.node(ue.MaterialExpressionPixelNormalWS),Cam=g.node(ue.MaterialExpressionCameraVectorWS),
                Phase=g.scalar("PortSky",0.))
        elif use:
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
            scan = re.fullmatch(r"Mapped_(?:motor([01245678])|vector)", name)
            if scan:
                # The nine city scans have a single texture for paint, glass,
                # rubber and lights. Use exactly the web client's zone masks.
                index = int(scan.group(1) or 3)
                width, length, height = FLEET[index][5:8]
                code = f"""
                    const int fleetSlot={index};
                    float3 bodyDims=float3({width},{height},{length});
                    float3 p=float3(AcrossHeight.xy,Along.x);
                    float3 src=Atlas.rgb;
                """ + cafe_fragment("trafficZones", "coachwork.mjs") + "return layer;"
                layers = g.custom(code, 4, Atlas=base,
                                  AcrossHeight=g.node(ue.MaterialExpressionTextureCoordinate,coordinate_index=1),
                                  Along=g.node(ue.MaterialExpressionTextureCoordinate,coordinate_index=2))
                rough = g.custom("return lerp(lerp(.47,.204,Zones.x),.103,Zones.y);", 1, Zones=layers)
                metallic = g.custom("return lerp(lerp(.15,.54,Zones.x),.26,Zones.y);", 1, Zones=layers)
                base = g.custom("return lerp(Atlas.rgb,Atlas.rgb*float3(.38,.55,.68)+float3(.009,.018,.03),Zones.y*.8);",
                                3, Atlas=base, Zones=layers)
                if index == 0:
                    # Deep cherry under the clear coat. Suppress the baked
                    # sky on the glass when the night probe is also active.
                    base = g.custom("""
                        float night=step(1.5,Phase);
                        float3 dye=lerp(float3(1.,1.,1.),float3(.44,.24,.35),Zones.x);
                        return Colour.rgb*dye*(1.-.78*night*Zones.y);
                    """,3,Colour=base,Zones=layers,Phase=g.scalar("PortSky",0.))
                    g.bind(g.custom("return .5-.31*Zones.y;",1,Zones=layers),MP.MP_SPECULAR)
            base = g.custom(BODY, 3, Base=base, Panel=panel,
                            UV=g.node(ue.MaterialExpressionTextureCoordinate))
            rough = g.custom("return saturate(Finish+.38*(1.-Panel.r)+.65*(1.-Panel.g));",
                             1, Finish=rough, Panel=panel)
            metallic = g.custom("return Finish*Panel.g;", 1, Finish=metallic, Panel=panel)
            if name == "RearLens":
                emission = g.custom("""
                    float2 faceM=Coord.xy;
                    float lampKind=Kind;
                    float brake=Stop;
                    float rangeM=.01*Gap;
                    float cosView=abs(dot(Face.xyz,Cam.xyz));
                    float power=lerp(lerp(.27,2.3,brake),lerp(1.87,5.4,brake),step(.5,Phase));
                """ + cafe_fragment("rearOptics","rear-lens.mjs") + """
                    return tailLight*Panel.r*Panel.g*Active;
                """,3,Coord=g.node(ue.MaterialExpressionTextureCoordinate),Panel=panel,
                   Kind=g.scalar("LampKind",9.),Stop=g.scalar("Brake",0.),Active=g.scalar("Powered",1.),
                   Phase=g.scalar("PortSky",0.),Gap=g.node(ue.MaterialExpressionPixelDepth),
                   Cam=g.node(ue.MaterialExpressionCameraVectorWS),Face=g.node(ue.MaterialExpressionPixelNormalWS))
            elif not glow and name != "Registration":
                # Local, roughness-filtered bands on painted and glazed
                # panels complement screen-space reflections off screen.
                face = g.node(ue.MaterialExpressionPixelNormalWS)
                cam = g.node(ue.MaterialExpressionCameraVectorWS)
                world = g.node(ue.MaterialExpressionWorldPosition)
                phase = g.scalar("PortSky",0.)
                uv = g.custom("""
                    float3 ray=reflect(-normalize(Cam.xyz),normalize(Face.xyz));
                    float3 centre=WorldCM.xyz*.01;
                    ray=normalize(ray+float3(.32*sin(centre.xy*.05026548),.003*centre.z));
                    return float2(.5+.15915494*atan2(-ray.x,ray.y),.5-.31830989*asin(clamp(ray.z,-1.,1.)));
                """,2,Cam=cam,Face=face,WorldCM=world)
                panorama = g.tex(city_probe, uv, parameter="DistrictReflection")
                emission = g.custom("""
                    float3 n = normalize(Face.xyz);
                    float3 r = reflect(-normalize(Cam.xyz),n);
                    float3 panelM=float3(AcrossHeight.xy,Along.x);
                    float3 bounceRay=float3(r.y,r.z,-r.x);
                """ + cafe_fragment("panelCurve","coachwork.mjs") + """
                    r=float3(-bounceRay.z,bounceRay.x,bounceRay.y);
                    float2 cell = frac(WorldCM.xy/12500.+.5)*125.-62.5;
                    // The crossing is open in both directions. A ray can
                    // also meet the row of shops on its current block
                    // before crossing the next junction.
                    float2 distances = (18.-sign(r.xy)*cell) / max(abs(r.xy),.001);
                    float reach = max(0.,max(distances.x,distances.y));
                    float2 crossAt = cell.yx+r.yx*distances;
                    if(distances.x>0. && abs(crossAt.x)>18.)reach=min(reach,distances.x);
                    if(distances.y>0. && abs(crossAt.y)>18.)reach=min(reach,distances.y);
                    float3 positionM = WorldCM.xyz*.01+r*reach;
                    float edge = min(abs(positionM.z-4.38),abs(positionM.z-5.56));
                    float3 strip = lerp(float3(.018,.58,1.),float3(1.,.009,.225),
                                        smoothstep(-.46,.4,sin(positionM.y*.043-positionM.x*.031)));
                    // Warm panes and dark piers roll over the clear finish
                    // with the reflected ray. Average subpixel window bays.
                    float bay=(abs(reach-distances.x)<.01?positionM.y:positionM.x)*.41;
                    float softness=min(.31,Finish*.37+fwidth(bay)*.24);
                    float pane=1.-smoothstep(.39-softness,.47+softness,abs(frac(bay)-.5));
                    float shop=smoothstep(-.55,.72,positionM.z)*(1.-smoothstep(2.6,4.5,positionM.z));
                    float3 windowLight=float3(.86,.39,.17)*pane*shop;
                    float elevation=positionM.z,polish=Finish,wetFilm=step(1.5,Phase);
                    float3 bodyP=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;
                """ + cafe_fragment("reflectedRooms","coachwork.mjs") + """
                    float facing=saturate(abs(dot(n,Cam.xyz)));
                    float fresnel = .135+.8*pow(1.-facing,3.);
                    float coat = (1.-smoothstep(.26,.56,Finish))*Panel.g*Panel.r;
                    float3 radiance=strip*ribbon*2.74+wetFilm*windowLight*paneTint+rooms*(.72+.28*pow(1.-facing,2.));
                    float3 sky=min(2.4,.785*Panorama.rgb/max(.04,1.-Panorama.rgb));
                    float night=step(.5,Phase);
                    float3 ambient=sky*lerp(float3(.41,.45,.52),float3(.21,.22,.34),night);
                    // The native clear coat already receives the sky and road
                    // from its reflection pass. Reduce the broad second return
                    // while allowing highlights to reach the clear coat.
                    float3 reflectedLight=ambient+radiance*night*(1.-smoothstep(32.,84.,reach))+wetRoad;
                    float localPeak=max(reflectedLight.r,max(reflectedLight.g,reflectedLight.b));
                    float weight=1.-panelWet*.61*(1.-smoothstep(.69,2.63,localPeak));
                    // Translucent side windows receive less of the native
                    // screen-space return than opaque lacquer.
                    return reflectedLight*weight*fresnel*coat+RAIN_GLASS;
                """.replace("RAIN_GLASS","(rainGlass-.62*wetFilm*inLane*skyGlass)*Panel.g*Panel.b" if name=="Windshield" else "0."),3,
                     Face=face,Cam=cam,WorldCM=world,Finish=rough,Panel=panel,Phase=phase,Panorama=panorama,
                     AcrossHeight=g.node(ue.MaterialExpressionTextureCoordinate,coordinate_index=1),
                     Along=g.node(ue.MaterialExpressionTextureCoordinate,coordinate_index=2))
                if scan:
                    emission = g.custom("""
                        float night=step(.5,Phase);
                        float3 lens=Zones.w*float3(.91,1.09,1.33)*(1.+night*2.);
                        lens+=Zones.z*float3(.85,.005,.002)*(.21+.55*night);
                        float3 coat=Reflection.rgb*(.24+.76*Zones.x+1.26*Zones.y*Panel.b);
                        if (Strada>.5){
                            float guide=smoothstep(.24,1.73,Zones.z);
                            lens+=Zones.z*guide*float3(1.8,.135,.043)*(.21+.79*night);
                            // Side panels receive diffuse light returned by
                            // the pavement. Keep the narrower specular peaks
                            // and the upward-facing boot lid out of the lift.
                            float side=smoothstep(.74,.875,abs(PanelM.x));
                            float low=side*smoothstep(.19,.34,PanelM.y)*(1.-smoothstep(.68,.86,PanelM.y));
                            float lift=low*(1.-smoothstep(.06,.37,max(coat.r,max(coat.g,coat.b))));
                            coat*=lerp(1.,.55+.88*lift,night*Zones.x)*lerp(1.,.24,night*Zones.y);
                        }
                        return coat+Panel.g*Panel.r*lens;
                    """,3,Reflection=emission,Panel=panel,Zones=layers,Phase=phase,Strada=g.scalar("Strada",1. if index==0 else 0.),
                         PanelM=g.node(ue.MaterialExpressionTextureCoordinate,coordinate_index=1))
            if name == "Registration":
                emission = g.custom("return Ink.rgb*lerp(.04,.31,step(.5,Phase));",3,
                                    Ink=base,Phase=g.scalar("PortSky",0.))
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
    elif name == "PoolWater":
        # A small sheltered pool needs much finer ripples than open water.
        world = g.node(ue.MaterialExpressionWorldPosition)
        clock = g.node(ue.MaterialExpressionTime)
        field = g.tex(surf,g.custom("return float2(M.y,-M.x)*float2(.0021,.0033)+Seconds*float2(.017,.009);",2,M=world,Seconds=clock),masks=True)
        cross = g.tex(surf,g.custom("return float2(-M.x,M.y)*float2(.0041,.0027)-Seconds*float2(.011,.014);",2,M=world,Seconds=clock),masks=True)
        wave = g.custom(cafe_fragment("poolSlope","pool-finish.mjs"),2,Current=field,Crosswind=cross)
        g.mat.set_editor_property("tangent_space_normal",False)
        g.bind(g.custom("return normalize(float3(-Slope.y,Slope.x,1.));",3,Slope=wave),MP.MP_NORMAL)
        wet = g.custom("""
            float3 P=float3(M.y,M.z,-M.x)*.01;
            float3 V=normalize(float3(Eye.y,Eye.z,-Eye.x));
        """+cafe_fragment("poolFinish","pool-finish.mjs"),3,
            M=world,Eye=g.node(ue.MaterialExpressionCameraVectorWS),Slope=wave,Phase=g.scalar("PortSky",0.))
        base = g.custom("return Wet.rgb*.61;",3,Wet=wet)
        emission = g.custom("return Wet.rgb*lerp(.085,.43,saturate(Phase));",3,Wet=wet,Phase=g.scalar("PortSky",0.))
    elif name == "Water":
        world = g.node(ue.MaterialExpressionWorldPosition)
        time = g.node(ue.MaterialExpressionTime)
        chop = g.tex(concrete, g.custom("return WorldCM.xy*float2(.00027,.000095)+Seconds*.008;",2,
                                       WorldCM=world,Seconds=time))
        ripple = g.tex(concrete, g.custom("return WorldCM.yx*float2(.000054,.00019)-Seconds*.004;",2,
                                         WorldCM=world,Seconds=time))
        waves = g.custom(WAVES, 3, WorldCM=world, Seconds=time,Chop=chop,Ripple=ripple)
        g.mat.set_editor_property("tangent_space_normal", False)
        g.bind(waves, MP.MP_NORMAL)
        base = g.custom("""
            float fade = pow(1.-saturate(dot(Wave.xyz,Cam.xyz)),4.);
            float2 q=float2(WorldCM.y,-WorldCM.x)*.01;
            float shore=1.-smoothstep(0.,78.,abs(q.y-1060.)+8.*sin(q.x*.2));
            float3 water=lerp(float3(.006,.057,.092),TintColor.rgb*.58,shore)*(.31+Chop.r);
            float2 v=q+float2(238.,-1270.);
            float a=34.*(length(float2(dot(v,float2(.8,.6))/79.,dot(v,float2(-.6,.8))/34.))-1.);
            float b=47.*(length((q+float2(164.,-1304.))/float2(88.,47.))-1.);
            float bay=min(a,b)-pow(max(0.,16.-abs(a-b)),2.)/64.;
            float tide=bay+1.25*sin(q.x*.14+q.y*.13)+.66*sin(q.x*.39-q.y*.15)+.42*cos(q.y*.75);
            float depth=tide+5.*sin(q.x*.06+q.y*.17)+3.*sin(q.x*.16-q.y*.04);
            float shelf=1.-smoothstep(-7.,42.,depth+Chop.g*11.+Ripple.r*9.);
            float sandbar=clamp(.66+Grain.g*1.28+.62*(Ripple.r-Chop.g),.53,1.46);
            water=lerp(water,float3(.009,.198,.202)*sandbar,shelf);
            float wash=.5+.5*cos(tide*2.13+Drift.g*5.+Choplet.g*1.7+Seconds*1.78);
            float foam=.54*(1.-smoothstep(.2,4.,tide))*wash*smoothstep(.75,1.26,Choplet.b+Drift.b);
            water*=.73+.39*Drift.r+.16*Choplet.r;
            float2 bayPoint=q;
            float bayClock=Seconds,surge=Drift.r+Choplet.b-1.;
            float2 qp=bayPoint;
            """+cafe_fragment("tideGaps","estuary.mjs")+cafe_fragment("eastWater","east-bay.mjs")+"""
            float2 p=q-float2(12.,1371.);
            if(abs(p.x)<105.&&abs(p.y)<105.){
                float turn=.115*(Strand-15.)-.59;
                float2 axis=float2(-cos(turn),sin(turn));
                float aft=67.*atan2(dot(p,float2(-axis.y,axis.x)),dot(p,axis)+.0001);
                float radial=abs(length(p)-67.);
                float age=max(aft-5.,0.);
                float displacement=(Drift.r-.5)*min(age*.16+1.,6.)+(Choplet.g-.5)*1.31;
                float broken=smoothstep(.18,.85,Drift.g*.49+Choplet.g*.33+Choplet.b*.18);
                float wake=(1.-smoothstep(.45,2.36+age*.073,abs(radial+displacement*.51-.62)))*smoothstep(3.,8.,aft);
                float ridge=abs(radial-1.47-.251*aft+displacement);
                float bow=(1.-smoothstep(.063,1.09+age*.041,ridge))*smoothstep(-6.,-1.,aft);
                float churn=saturate(wake*.84*exp(-age*.048)+bow*.74*exp(-age*.035));
                foam+=churn*(.14+.86*broken)*(1.-smoothstep(29.,64.,aft));
                water+=float3(.018,.14,.163)*churn;
                water*=.51+.49*smoothstep(1.,4.,length(float2(radial,aft*.36)));
            }
            float daylight=(1.-step(.5,Phase))*smoothstep(975.,1100.,q.y);
            float3 glint=lerp(float3(.105,.225,.33),float3(.052,.11,.205),daylight);
            water*=lerp(float3(1.,1.,1.),float3(.77,.59,.72),daylight*(1.-.48*shelf));
            return lerp(lerp(water,glint,fade*.71),float3(.87,.94,.89),foam);
        """, 3, Wave=waves, TintColor=color, Cam=g.node(ue.MaterialExpressionCameraVectorWS),WorldCM=world,
            Phase=g.scalar("PortSky",0.),
            Drift=g.tex(surf,g.custom("return float2(WorldCM.y,-WorldCM.x)*float2(.00024,.00039)+Seconds*float2(.00076,.00228);",2,WorldCM=world,Seconds=time),masks=True),
            Choplet=g.tex(surf,g.custom("return float2(-WorldCM.x,WorldCM.y)*float2(.00117,.00079)-Seconds*float2(.00364,.01092);",2,WorldCM=world,Seconds=time),masks=True),
            Chop=chop,Ripple=ripple,Seconds=time,Strand=g.scalar("StrandTime",0.),Grain=g.tex(concrete,
                g.custom("return float2(WorldCM.y,-WorldCM.x)*.00071+Seconds*float2(.002,.006);",2,WorldCM=world,Seconds=time)))
        # Break up the light reflected under the actual 24 m spans.
        emission = g.custom("""
            float2 q=float2(WorldCM.y,-WorldCM.x)*.01;
            float3 horizon=lerp(float3(.063,.015,.062),float3(.008,.013,.044),step(1.5,Phase));
            float3 glow=horizon*(.31+Chop.r);
            {
                float2 sea=q;
                float3 bayEye=float3(Eye.y,Eye.z,-Eye.x);
                float flicker=Wave.x+(Chop.r-Ripple.g);
                float grains=smoothstep(.18,.86,.53*Ripple.r+.47*Chop.r+flicker);
                float3 bayGlow=glow;
                float2 qp=sea;
                BAY_GLINTS
                glow=bayGlow;
            }
            if(Phase>.5 && abs(q.x)<335. && q.y>1010. && q.y<1435.){
                float2 slope=clamp(float2(Eye.y,-Eye.x)/max(Eye.z,.001),-6.,6.);
                float2 jitter=float2(Wave.y*38.+(Chop.r-Ripple.r)*8.,Wave.x*85.);
                float glint=smoothstep(.15,.79,.44+Wave.x*1.47+(Chop.r-Ripple.r)*.8);
                float2 sea=q;
                HARBOR_GLINTS
                float3 lights=lamps;
                float2 hall=q-15.*slope+jitter*1.4-float2(67.,1134.);
                float rim=exp(-abs(length(hall*float2(.75,1.))-40.)*.064);
                float2 wheel=q-32.*slope+jitter*1.8-float2(-170.,1120.);
                float fair=exp(-.091*abs(abs(wheel.x)-22.)-.025*abs(wheel.y));
                float facet=.5+.5*sin(atan2(hall.y,hall.x+.0001)*10.);
                lights+=lerp(float3(.25,.043,.27),float3(.48,.17,.065),facet)*rim+float3(.32,.42,.58)*fair;
                glow+=lights*(.05+glint*glint*.87);
            }
            return glow*step(.5,Phase);
        """.replace("HARBOR_GLINTS",cafe_fragment("harborGlints","harbor-light.mjs").replace("return lamps;",""))
           .replace("BAY_GLINTS",cafe_fragment("tideGaps","estuary.mjs")+cafe_fragment("eastGlints","east-bay.mjs")),
            3,Wave=waves,Chop=chop,Ripple=ripple,WorldCM=world,Phase=g.scalar("PortSky",0.),
            Eye=g.node(ue.MaterialExpressionCameraVectorWS))
    elif use or name in ("Office", "CurtainWall", "Shopfront"):
        point = g.node(ue.MaterialExpressionWorldPosition)
        cam = g.node(ue.MaterialExpressionCameraVectorWS)
        face = g.custom(GEOMETRIC_NORMAL, 3, WorldCM=point, Cam=cam)
        if name in ("Asphalt", "Paving", "Marking", "Sand", "Room_shoal"):
            uv = g.custom("return float2(WorldCM.y,-WorldCM.x)/" + str(span) + ";", 2, WorldCM=point)
        else:
            uv = g.custom(FACES.replace("SPAN", str(span)), 2, WorldCM=point, Face=face)
        photo = g.tex(use, uv) if use else color
        if surface_roughness:
            rough = g.custom("return clamp(lerp(Finish,MapR.r,.68),.09,.97);", 1,
                             Finish=rough, MapR=g.tex(surface_roughness, uv, masks=True))
        if normal:
            power = dict(Asphalt=.41, Marking=.28, Paving=.63, Office=.18,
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
                # UV increases screen-right on each outward shop face. Preserve
                # the existing bay index so reversing lettering never swaps shops.
                tile = tile.replace("ATLAS_FACE",
                    "if((w.x>w.y?Face.x:Face.y)>0.) local.x=1.-local.x;" if name=="Shopfront" else "")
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
            phase = g.scalar("PortSky", 0.)
            if name == "Shopfront":
                emission = g.custom("""
                    float3 n = abs(Face.xyz);
                    float h = WorldCM.z*.01;
                    float u = (n.x>n.y ? WorldCM.y : -WorldCM.x)*.01;
                    float band = abs(h-3.43);
                    float tubeCore = 1.-smoothstep(.036,.093+min(.19,fwidth(h)),band);
                    float shift = smoothstep(-.6,.5,sin(floor(u/16.2)*3.3+.91));
                    float3 tube = lerp(float3(.018,.68,1.),float3(1.,.013,.282),shift);
                    float3 counter = Base.rgb*float3(1.3,.91,.52)*1.7;
                    float3 trim = tube*(tubeCore*5.5+.52*exp(-band*2.6));
                    float bay=frac(floor(u/7.5)*.618+floor(dot(WorldCM.xyz,Face.xyz)/1800.)*.47);
                    float late=lerp(.16,1.,smoothstep(.29,.73,bay));
                    return (counter*late+trim)*step(.5,Phase)*(1.-step(.5,n.z));
                """, 3, Base=base, WorldCM=point, Face=face, Phase=phase)
            else:
                refl_uv = g.custom("""
                    float3 r = reflect(-normalize(Cam.xyz),normalize(Face.xyz));
                    return float2(.5+.15915494*atan2(-r.x,r.y),.5-.31830989*asin(clamp(r.z,-1.,1.)));
                """, 2, Cam=cam, Face=face)
                probe = g.tex(city_probe, refl_uv, parameter="DistrictReflection")
                office_code = OFFICE_LIGHT.replace("BAY_WIDTH","4.48" if name=="CurtainWall" else "5.12")
                emission = g.custom(office_code.replace("OFFICE_DETAIL",cafe_fragment("officeDetail","office-detail.mjs")),
                                    3, WorldCM=point, Cam=cam, Face=face, Phase=phase, Probe=probe)
                if name == "CurtainWall":
                    base = g.custom("""
                        return abs(Face.z)>.6 ? Base.rgb*.64 : Base.rgb*float3(.28,.37,.49);
                    """, 3, Face=face, Base=base)
        elif name in ("Sand", "Room_shoal"):
            base = g.custom("return TintColor.rgb*clamp(.55+1.25*Photo.rgb,.57,1.38);",3,
                            Photo=photo,TintColor=color)
        elif name == "Asphalt":
            def road_uv(expression, **inputs):
                return g.custom("float2 p=float2(WorldCM.y,-WorldCM.x)*.01;return "+expression+";",
                                2, WorldCM=point, **inputs)

            def road_source(name):
                return cafe_fragment(name, "pavement.mjs")

            # Share the actual paint, polish and damage calculations with WebGL.
            # Material custom nodes require local methods inside a struct.
            code = "struct FPortRoad {" + road_source("roadFilter") + "}; FPortRoad roadLib;\n"
            code += "float2 world=float2(WorldCM.y,-WorldCM.x)*.01;" + road_source("roadAxes")
            code += """
                float3 aggregate=Photo.rgb;
                float grit=GritMap.g,tar=Tar.g,fines=Fine.g,weather=Weather.g;
                float3 wear=Scars.rgb;
                float roughnessFactor=Finish;
            """
            code += re.sub(r"\b(band|cycleM|wheelPath)\(", r"roadLib.\1(", road_source("streetSurface"))
            code += road_source("roadFinish") + "return float4(base,roughnessFactor);"
            tar = g.tex(patch,road_uv("p*.067"),parameter="TarMap")
            fine = g.tex(patch,road_uv("p.yx*.41"),parameter="FineMap")
            scars = road_uv("(p+float2(13.,6.)+(float2(Fine.g,Tar.g)-.124)*.128)/32.",Fine=fine,Tar=tar)
            surface = g.custom(code,4,WorldCM=point,Photo=photo,Finish=rough,Tar=tar,Fine=fine,
                               GritMap=g.tex(road,road_uv("p.yx*.71"),parameter="GritMap"),
                               Weather=g.tex(concrete,road_uv("p*.032"),parameter="RoadWeather"),
                               Scars=g.tex(road_wear,scars,parameter="Repairs",linear=True))
            base = g.custom("return Road.rgb;",3,Road=surface)
            rough = g.custom("return Road.a;",1,Road=surface)
        elif name == "Marking":
            base = g.custom("return TintColor.rgb * (.54 + Photo.rgb * .56);", 3,
                            Photo=photo, TintColor=color)
        elif name == "Paving":
            base = g.custom("return lerp(Photo.rgb, Photo.rgb * TintColor.rgb, .35);", 3,
                            Photo=photo, TintColor=color)
        else:
            base = g.custom("return TintColor.rgb * (.53 + Photo.rgb * .87);", 3,
                            Photo=photo, TintColor=color)
        if name in ("Asphalt", "Marking", "Paving"):
            phase = g.scalar("PortSky",0.)
            if name == "Asphalt":
                # Trace the returned image through exactly the same surface
                # relief used to decide where the asphalt holds water.
                wear, grain = tar, fine
                puddle = g.custom("""
                    float2 asphaltXZ=float2(WorldCM.y,-WorldCM.x)*.01;
                    float relief=PatchMap.g,stoneGrain=Grit.g;
                """ + cafe_fragment("roadWater","coastal-light.mjs") + """
                    return coverage*step(1.5,Phase);
                """, 1, WorldCM=point, PatchMap=wear, Grit=grain, Phase=phase)
            else:
                moisture_uv = g.custom("return WorldCM.xy/1060.;", 2, WorldCM=point)
                wear = g.tex(patch, moisture_uv, parameter="Moisture")
                fine_uv = g.custom("return WorldCM.yx*float2(.0091,.0066);", 2, WorldCM=point)
                grain = g.tex(patch, fine_uv, parameter="Moisture")
                puddle = g.custom("""
                    float film = smoothstep(.089,.174,PatchMap.g+.24*(Grit.g-.12)+.12*Photo.g);
                    return (.29+.71*film)*step(1.5,Phase);
                """, 1, PatchMap=wear, Photo=photo, Grit=grain, Phase=phase)
            rough = g.custom("return lerp(Dry,.145,Wet);",1,Dry=rough,Wet=puddle)
            metallic = g.custom("return lerp(Dry,.085,Wet);",1,Dry=metallic,Wet=puddle)
            base = g.custom("return Base.rgb*(1.-.55*Wet);",3,Base=base,Wet=puddle)
            # A reflected camera at street level supplies linear scene color.
            # Read from a linear placeholder until the first capture is bound.
            axes = [g.node(ue.MaterialExpressionVectorParameter, parameter_name="Mirror"+axis,
                           default_value=ue.LinearColor(0.,0.,0.,0.)) for axis in "FUV"]
            projected = g.custom("""
                float3 ray = float3(-Eye.xy,Eye.z);
                float depth = dot(ray,Front.xyz);
                float2 uv = .5+float2(dot(ray,Across.xyz),dot(ray,Down.xyz))/max(.01,depth);
                float2 error = clamp(float2(Grit.g-.128,PatchMap.g-.128),-.122,.122);
                uv+=error*float2(.047,.142)*(1.28-.71*Wet);
                float2 edge = min(uv,1.-uv);
                return float3(saturate(uv),smoothstep(.002,.038,min(edge.x,edge.y))*step(.04,depth));
            """,3,Eye=cam,Front=axes[0],Across=axes[1],Down=axes[2],Grit=grain,PatchMap=wear,Wet=puddle)
            def street_sample(offset):
                coords = g.custom("return clamp(Hit.xy + float2(.00074,.0075)*"+str(offset)+
                                  "*(1.56-Wet),.001,.999);",2, Hit=projected,Wet=puddle)
                return g.tex(road_finish, coords, parameter="StreetRadiance",linear=True)
            street = g.custom("""
                // Filter toward the vanishing point. The outer samples
                // retain glints from small sources across broken pavement.
                float3 rgb = max(0.,Core.rgb*.38+(Above.rgb+Below.rgb)*.20+(High.rgb+Low.rgb)*.11);
                float peak=max(rgb.r,max(rgb.g,rgb.b));
                return rgb*(Ready*Hit.z/(1.+.19*max(0.,peak-1.6)));
            """,3,Core=street_sample(0.),Above=street_sample(1.),Below=street_sample(-1.),
                High=street_sample(3.35),Low=street_sample(-3.35),
                Hit=projected,Ready=g.scalar("MirrorReady",0.))
            emission = g.custom("""
                float2 cell = frac(WorldCM.xy/12500.+.5)*125.-62.5;
                float2 road = abs(cell.x)>abs(cell.y)?cell.yx:cell;
                float2 gap = float2(abs(road.x)-10.4,frac(road.y/27.+.5)*27.-13.5);
                float pool = exp(-.031*dot(gap,gap));
                float3 neon = lerp(float3(.008,.36,.86),float3(.852,.016,.234),
                                   smoothstep(-.66,.69,sin(road.y*.089+sign(road.x)*1.6)));
                float spill = exp(-.26*abs(abs(road.x)-12.));
                float3 light = step(1.5,Phase)*Base.rgb*(float3(.72,.421,.21)*pool+neon*spill*.41);
                if(Phase>.5&&Phase<1.5&&Face.z>.8){
                    float2 streetPoint=float2(WorldCM.y,-WorldCM.x)*.01;
                    float3 streetEye=float3(Eye.y,Eye.z,-Eye.x);
                    float3 pavement=Base.rgb,bouncedLamp;
                    EVENING_STREET
                    // Shadowed asphalt receives diffuse skylight between
                    // the warm lamps. Keep the blue dusk fill inland.
                    float inland=1.-smoothstep(545.,1020.,streetPoint.y);
                    float3 skyReturn=(.033+min(Base.rgb,1.)*.8)*float3(.045,.162,.195);
                    light+=bouncedLamp*.79+skyReturn*inland;
                }
                if(Phase>1.5){
                    float facing=.104+.87*pow(1.-saturate(Eye.z),2.45);
                    float breakup=.47+.53*smoothstep(.054,.16,Grit.g);
                    float3 bright=max(Radiance.rgb-.095,0.);
                    // Preserve the neon hues. Neutral HDR glare from the
                    // opposing lane should not turn the road into a white bar.
                    float white=min(Radiance.r,min(Radiance.g,Radiance.b));
                    float neutral=white/max(.02,max(Radiance.r,max(Radiance.g,Radiance.b)));
                    float lens=smoothstep(.24,.79,white)*smoothstep(.43,.84,neutral);
                    float3 highlight=(Radiance.rgb*1.07+bright*.57)/(1.+1.36*lens*white);
                    float coat=Wet*(1.42-.42*Wet);
                    light+=coat*facing*breakup*highlight*smoothstep(.68,.96,Face.z);
                    // Secondary spread from the plaza's rose fascia. Trace
                    // the reflected ray against the actual length of tube.
                    float2 p=float2(WorldCM.y,-WorldCM.x)*.01;
                    float3 eyeM=float3(Eye.y,-Eye.x,Eye.z);
                    if(abs(p.x-8.)<34. && abs(p.y+32.88)<51. && Face.z>.8){
                        float rim=length(float2(p.x-17.38,max(0.,abs(p.y+32.88)-5.09)));
                        float3 rose=float3(1.,.013,.235);
                        light+=rose*.087*exp(-.54*abs(rim-4.98));
                        if(eyeM.x<-.015 && eyeM.z>0. && p.x<12.40){
                            float2 dir=-normalize(eyeM.xy);
                            float2 lamp=float2(12.40,clamp(p.y+dir.y*(12.40-p.x)/dir.x,-37.97,-27.79));
                            float2 offset=lamp-p;
                            float reach=max(0.,dot(offset,dir));
                            float skew=dot(offset,float2(dir.y,-dir.x));
                            float miss=reach*eyeM.z-5.24*length(eyeM.xy);
                            float alignment=smoothstep(.05,.31,dir.x)*smoothstep(2.,12.,reach)*(1.-smoothstep(54.,94.,reach));
                            float2 slopes=clamp((float2(Grit.g,PatchMap.g)-.128)*9.,-1.,1.);
                            float lateral=skew/(.18+.025*reach)+slopes.x*.66;
                            float spread=miss/(.28+.044*reach)+slopes.y*.79;
                            float glow=exp(-abs(lateral)*1.48-abs(spread)*1.22);
                            light+=rose*glow*alignment*(.24+.76*coat)*breakup*1.34;
                        }
                    }
                    {
                        float3 eye=eyeM.xzy;
                        float2 grain=clamp((float2(Grit.g,PatchMap.g)-.128)*9.,-1.,1.);
                        float3 shine=float3(0.,0.,0.);
                        float spanPower=.59;
                        AVENUE_GLINTS
                        light+=shine*breakup*(.24+.76*coat)*smoothstep(.68,.96,Face.z);
                        shine=float3(0.,0.,0.);
                        LANTERN_SPREAD
                        light+=shine*breakup*(.19+.81*coat)*smoothstep(.68,.96,Face.z)*.48;
                    }
                }else if(Phase<.5){
                    float3 P=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;
                    float3 ObserverM=float3(Observer.y,Observer.z,-Observer.x)*.01;
                    float3 Albedo=Base.rgb;
                    SUN_COURT
                }
                return light;
            """.replace("SUN_COURT",cafe_fragment("sunCourt","diner-finish.mjs").replace("Eye.","ObserverM.").replace("return ","light+="))
               .replace("EVENING_STREET",cafe_fragment("eveningStreet","coastal-light.mjs"))
               .replace("AVENUE_GLINTS",cafe_fragment("avenueGlints","avenue-light.mjs"))
               .replace("LANTERN_SPREAD",cafe_fragment("lanternSpread","avenue-light.mjs")),
                3,WorldCM=point,Observer=g.node(ue.MaterialExpressionCameraPositionWS),Phase=phase,Base=base,Eye=cam,Wet=puddle,Grit=grain,PatchMap=wear,Face=face,Radiance=street)
    if name in ("TrimAlloy", "Louvres", "TrimLamp", "Windbreak", "Planting", "Marquee"):
        point = g.node(ue.MaterialExpressionWorldPosition)
        phase = g.scalar("PortSky",0.)
        if name == "Louvres":
            base = g.custom("""
                float y=WorldCM.z/15.7;
                float slot = smoothstep(.069,.11,abs(frac(y)-.5));
                return TintColor.rgb*lerp(.69,.29+.71*slot,1.-smoothstep(.08,.61,fwidth(y)));
            """,3,TintColor=color,WorldCM=point)
        if name == "Planting":
            coords = g.custom("""
                float u=(WorldCM.x+WorldCM.y)/543.;
                return float2(frac(u),.756+.201*frac(-WorldCM.z/120.));
            """,2,WorldCM=point)
            base = g.tex(frontage,coords)
        if name == "Marquee":
            g.mat.set_editor_property("two_sided",True)
            base = g.tex(frontage)
            emission = g.custom("return Base.rgb*lerp(.52,1.91,step(.5,Phase));",3,Base=base,Phase=phase)
        elif name == "TrimLamp":
            emission = g.custom("return Base.rgb*lerp(1.22,5.1,step(.5,Phase));",3,Base=base,Phase=phase)
        elif name in ("TrimAlloy","Louvres"):
            emission = g.custom("""
                float h=WorldCM.z*.01;
                float spacing=min(abs(h-4.38),abs(h-5.56));
                float strip=1.-smoothstep(.034,.091+min(fwidth(h),.048),spacing);
                float3 hue=lerp(float3(.013,.68,1.),float3(1.,.014,.25),
                                smoothstep(-.41,.29,sin(WorldCM.y*.00043-WorldCM.x*.00031)));
                return hue*(3.6*strip+.17*exp(-.94*spacing))*step(.5,Phase)*step(-105500.,WorldCM.x);
            """,3,WorldCM=point,Phase=phase)
    if venue:
        if name in ("Room_strandClub","Room_launch"):
            g.mat.set_editor_property("two_sided",True)
        tint = "Dye.rgb"
        if name == "Room_loungeGuests":
            tint = "(Dye.b<.002 ? float3(.94,.89,.828) : Dye.rgb)"
        base = g.custom("return Albedo.rgb * "+tint+";", 3, Albedo=base,
                        Dye=g.node(ue.MaterialExpressionVertexColor))
        if name == "Room_strandClub":
            coords = g.custom("return float2(T.x,1.-T.y);",2,T=g.node(ue.MaterialExpressionTextureCoordinate))
            timber = g.tex(texture("timber.jpg"),coords,parameter="WoodMap")
            base = g.custom("""
                float grain=clamp(.91+(Wood.r-.24)*2.44,.43,1.51);
                float3 clubPoint=float3(M.y,M.z,-M.x)*.01;
                float3 extent=abs(clubPoint-float3(-142.,0.,1310.));
                float eave=(1.-smoothstep(5.6,9.2,extent.z))*(1.-smoothstep(12.6,16.2,extent.x));
                float deck=1.-smoothstep(1.75,4.61,clubPoint.y);
                float3 finish=Dye.rgb*lerp(1.,grain,step(8.,T.x)*(1.-step(76.,T.x)));
                float grassTag=T.x;
                float3 grassTint=finish;
                """+cafe_fragment("quayGrass","estuary.mjs")+cafe_fragment("outerRooms","outer-bank.mjs")+"""
                finish=grassTint;
                if(T.x>86. && T.y>.067 && T.y<.22)finish=lerp(finish,float3(.94,.84,.64),.73);
                return finish*(1.-.17*eave*deck);
            """,3,Wood=timber,T=coords,Dye=base,M=g.node(ue.MaterialExpressionWorldPosition))
            emission = g.custom("""
                float3 clubPoint=float3(M.y,M.z,-M.x)*.01;
                float3 extent=abs(clubPoint-float3(-142.,0.,1310.));
                float eave=(1.-smoothstep(5.6,9.2,extent.z))*(1.-smoothstep(12.6,16.2,extent.x));
                float2 tableDelta=abs(extent.xz-float2(4.96,3.77));
                tableDelta.x=min(tableDelta.x,abs(extent.x-9.92));
                float lamp=step(76.,T.x)*(1.-step(86.,T.x));
                float pool=exp(-dot(tableDelta,tableDelta)*.48)*step(clubPoint.y,3.92);
                float shelf=(1.-smoothstep(.1,1.22,extent.z))*smoothstep(2.6,3.17,clubPoint.y);
                return float3(1.,.69,.37)*(lamp*2.3+Dye.rgb*eave*(.24+shelf*.55+pool*.68));
            """,3,T=coords,Dye=base,M=g.node(ue.MaterialExpressionWorldPosition))
        elif name == "Room_coralLight":
            point = g.node(ue.MaterialExpressionWorldPosition)
            local = g.custom("return float3(M.y,M.z,-M.x)*.01;",3,M=point)
            cabinet = g.custom(cafe_fragment("cabinet"),3,Dye=base,P=local)
            emission = g.custom("""
                float drum=(1.-step(9000.,WorldCM.y))*(1.-smoothstep(.50,.61,abs(WorldCM.z*.01-6.79)));
                float bay=floor(atan2(WorldCM.y*.01-17.38,27.79-WorldCM.x*.01)*7.63944);
                float shade=.46+.29*cos(bay*1.87)+.17*sin(bay*.63);
                float h=WorldCM.z*.01;
                float brightness=h<3.4?1.16:h<4.69?1.86:h<5.8?3.91:3.38;
                float3 bulb=WorldCM.y>2191. && WorldCM.y<2197. && h<3.06?Cabinet.rgb:Dye.rgb;
                return bulb*lerp(.82,brightness,step(.5,Phase))*lerp(1.,max(.07,shade),drum);
            """,3,Dye=base,Phase=g.scalar("PortSky",0.),WorldCM=point,Cabinet=cabinet)
        elif name == "Room_coralHall":
            point = g.node(ue.MaterialExpressionWorldPosition)
            local = g.custom("return float3(M.y,M.z,-M.x)*.01;",3,M=point)
            def to_scene(pin):
                return g.custom("return normalize(float3(M.y,M.z,-M.x));",3,M=g.node(pin))
            face = to_scene(ue.MaterialExpressionPixelNormalWS)
            view = to_scene(ue.MaterialExpressionCameraVectorWS)
            tag = g.custom("return float2(T.x,1.-T.y);",2,T=g.node(ue.MaterialExpressionTextureCoordinate))
            coords = g.custom(cafe_fragment("coordinates"),2,P=local,N=face)
            wood = g.tex(texture("timber.jpg"),coords,parameter="WoodMap")
            stone = g.tex(texture("marble.jpg"),coords,parameter="StoneMap")
            fabric = g.tex(texture("weave.jpg"),coords,parameter="ClothMap")
            cloth = g.custom("return pow(abs(C.rgb),.454545);",3,C=fabric)
            base = g.custom(cafe_fragment("albedo"),3,Dye=base,Tag=tag,P=local,
                            Wood=wood,Stone=stone,Cloth=cloth)
            sheen = g.custom(cafe_fragment("highlights"),3,Dye=base,Tag=tag,P=local,N=face,V=view,
                             Seconds=g.node(ue.MaterialExpressionTime))
            rough = g.custom("float k=floor(T.x+.5);return k==2.? .245:k==3.? .23:k==4.? .74:k>=5.? .115:.51;",1,T=tag)
            metallic = g.custom("return abs(T.x-2.)<.5? .66:.042;",1,T=tag)
            emission = g.custom("""
                float height=WorldCM.z*.01;
                float3 rose=float3(.98,.009,.16)*exp(-abs(height-5.28)*1.88);
                float3 aqua=float3(.006,.62,.97)*exp(-abs(height-7.72)*2.3);
                float ceiling=1.-smoothstep(.048,.06,abs(height-4.632));
                float2 d=float2(abs(WorldCM.y*.01-17.72)-3.18,frac((34.715-WorldCM.x*.01)/3.67)*3.67-1.835);
                float pool=exp(-1.1*dot(d,d));
                float edge=smoothstep(2.7,5.,abs(WorldCM.y*.01-17.38));
                float3 light=lerp(.053+(rose+aqua)*.64,float3(1.,.53,.23)*(.148+1.08*pool)+float3(.49,.016,.16)*edge,ceiling);
                float cabinet=smoothstep(19.36,20.12,WorldCM.y*.01)*(1.-smoothstep(3.9,4.46,height));
                light+=cabinet*float3(.25,.126,.052);
                // Preserve the hotel response and keep its cabinet, rim
                // and downlights off the separate eastern venue.
                if(WorldCM.y>9000.) {
                    float lowerFace=1.-smoothstep(.02,.08,abs(height-4.62));
                    return Dye.rgb*.046+step(.5,Phase)*Sheen.rgb*lerp(.86,.69,lowerFace);
                }
                return Dye.rgb*.086+step(.5,Phase)*Dye.rgb*light+max(step(.5,Phase),.54*step(6.5,Style.x))*Sheen.rgb;
            """,3,Dye=base,WorldCM=point,Phase=g.scalar("PortSky",0.),Sheen=sheen,Style=tag)
        elif name == "Room_spanCars":
            g.mat.set_editor_property("two_sided", True)
            lane = g.node(ue.MaterialExpressionTextureCoordinate)
            motion = g.custom("""
                float rate=sign(1.-Lane.y)*fmod(abs(1.-Lane.y),32.);
                float along=frac((Lane.x+Clock*rate+236.)/472.)*472.-236.;
                float3 P=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;
                float origin=Lane.x;
                ROAD_OFFSET
                return float3(-shiftWorld.z,shiftWorld.x,shiftWorld.y)*100.;
            """.replace("ROAD_OFFSET",cafe_fragment("spanOffset","harbor-light.mjs").replace("return float3","float3 shiftWorld=float3")),3,Lane=lane,Clock=g.scalar("StrandTime",0.),WorldCM=g.node(ue.MaterialExpressionWorldPosition))
            g.bind(motion,MP.MP_WORLD_POSITION_OFFSET)
            emission = g.custom("""
                return Surface.rgb*step(32.,abs(1.-Lane.y))*lerp(.21,6.8,step(.5,Phase));
            """,3,Lane=lane,Surface=base,Phase=g.scalar("PortSky",0.))
        elif name in ("Room_pane", "Room_officeGlass"):
            g.mat.set_editor_property("two_sided", True)
            g.mat.set_editor_property("blend_mode", ue.BlendMode.BLEND_TRANSLUCENT)
            g.mat.set_editor_property("translucency_lighting_mode",
                                      ue.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
            if name == "Room_officeGlass":
                cam = g.node(ue.MaterialExpressionCameraVectorWS)
                face = g.node(ue.MaterialExpressionPixelNormalWS)
                phase = g.scalar("PortSky",0.)
                source = "suite-finish.mjs"
                point = g.custom("return float3(M.y,M.z,-M.x)*.01;",3,M=g.node(ue.MaterialExpressionWorldPosition))
                ray = g.custom("""
                    float3 r=reflect(-normalize(Cam.xyz),normalize(Face.xyz));
                    return float3(r.y,r.z,-r.x);
                """,3,Cam=cam,Face=face)
                coords = g.custom(cafe_fragment("parallax",source)+"""
                    return float2(.5+.15915494*atan2(suiteRay.z,suiteRay.x),
                                .25-.15915494*asin(clamp(suiteRay.y,-1.,1.))+.5*step(.5,Phase));
                """,2,RoomPoint=point,Ray=ray,Phase=phase)
                probe = g.tex(texture("suite-probe.jpg"),coords,parameter="SuiteReflection")
                grazing = g.custom("return pow(1.-saturate(abs(dot(Cam.xyz,Face.xyz))),3.);",1,Cam=cam,Face=face)
                coating = cafe_fragment("coating",source)
                exterior = g.custom("return RGB.rgb;",3,RGB=probe)
                inputs = dict(Exterior=exterior,Phase=phase,RoomPoint=point,Grazing=grazing,
                              Pane=g.node(ue.MaterialExpressionTextureCoordinate))
                emission = g.custom(coating+"return film;",3,**inputs)
                # The calibrated panorama already supplies the main reflected
                # sky. Limit the second specular sky response on the suites.
                g.bind(g.custom("""
                    bool suite=P.y>10.12 && ((abs(P.x+18.519)<.087 && abs(P.z+39.5)<8.65 && P.y<44.12)
                        || (abs(P.z+21.533)<.087 && abs(P.x+39.5)<10.35 && P.y<37.32));
                    return suite ? .12 : .5;
                """,1,P=point),MP.MP_SPECULAR)
                base = g.custom("return Tint.rgb*.058;",3,Tint=base)
                g.bind(g.custom(coating+"return paneAmount;",1,**inputs),MP.MP_OPACITY)
            else:
                g.bind(g.scalar("Glazing", .18), MP.MP_OPACITY)
        elif name == "Room_joinery":
            point=g.custom("return float3(M.y,M.z,-M.x)*.01;",3,M=g.node(ue.MaterialExpressionWorldPosition))
            emission = g.custom(cafe_fragment("conferenceWall","suite-finish.mjs")+
                                "return Surface.rgb*(conferenceBay ? .477 : 1.27)*wingLight;",3,Surface=base,RoomPoint=point)
        elif name == "Room_lamp":
            point = g.custom("return float3(M.y,M.z,-M.x)*.01;",3,M=g.node(ue.MaterialExpressionWorldPosition))
            transmission=g.custom(cafe_fragment("diffuser","diner-finish.mjs"),1,RoomPoint=point)
            lamp_shade=g.custom(cafe_fragment("aisleLamp","rio-material.mjs"),1,P=point)
            emission = g.custom(cafe_fragment("fixture","suite-finish.mjs")+"return Surface.rgb*drive*4.6*Fabric*Shade;",
                                3,RoomPoint=point,Phase=g.scalar("PortSky",0.),Surface=base,Fabric=transmission,Shade=lamp_shade)
        elif name in ("Room_fitout","Room_loungeGuests"):
            if name == "Room_fitout":
                # The shared bake flips texture V for Unreal. Recover the
                # figure's local Z before evaluating the common guest pose.
                anchor = "float2 Stance=float2(Sheet.x,1.-Sheet.y);"
                packed = dict(Sheet=g.node(ue.MaterialExpressionTextureCoordinate))
            else:
                anchor = cafe_fragment("officeAnchor","suite-finish.mjs")
                packed = dict(Dye=g.node(ue.MaterialExpressionVertexColor))
            office = g.custom("""
                float3 RoomPoint=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;
            """+anchor+cafe_fragment("officePose","suite-finish.mjs")+"""
                return float3(-officeShift.z,officeShift.x,officeShift.y)*100.;
            """,3,Clock=g.scalar("StrandTime",0.),
                WorldCM=g.node(ue.MaterialExpressionWorldPosition),**packed)
            g.bind(office,MP.MP_WORLD_POSITION_OFFSET)
            emission = g.custom("""
                float level=frac((WorldCM.z*.01-10.12)/3.4)*3.4;
                float pool=.65+.35*smoothstep(.2,1.8,level);
                float beam=.82+.18*dot(Face.xyz,float3(-.49,.56,.66));
                float3 RoomPoint=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;
            """+cafe_fragment("conferenceWall","suite-finish.mjs")+"""
                float3 shelfBase=Surface.rgb;
            """+cafe_fragment("cabinetLight","suite-finish.mjs")+"""
                return shelfGlow+Surface.rgb*float3(.94,.79,.63)*beam*pool*wingLight*(conferenceBay ? .635 : 1.);
            """,3,Surface=base,Face=g.node(ue.MaterialExpressionPixelNormalWS),WorldCM=g.node(ue.MaterialExpressionWorldPosition))
        elif name == "Room_stone":
            emission=g.custom("""
                float3 P=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;
                if(Phase>=.5 || P.x> -57. || P.y>.21)return float3(0.,0.,0.);
                float3 Eye=float3(Observer.y,Observer.z,-Observer.x)*.01;
                float3 Albedo=Surface.rgb;
            """+cafe_fragment("sunCourt","diner-finish.mjs"),3,
                WorldCM=g.node(ue.MaterialExpressionWorldPosition),Surface=base,
                Observer=g.node(ue.MaterialExpressionCameraPositionWS),Phase=g.scalar("PortSky",0.))
        elif name == "Room_fan":
            # Match the reflection origins and physical dimensions of
            # the pendants, aisle strips and bronze partition in WebGL.
            emission = g.custom("""
                float2 aisleP=float2(WorldCM.y,-WorldCM.x)*.01-float2(-39.5,39.5);
                float3 aisleEye=float3(Cam.y,Cam.z,-Cam.x);
                float3 stone=Surface.rgb;
            """+cafe_fragment("inlayLight","rio-material.mjs"),3,WorldCM=g.node(ue.MaterialExpressionWorldPosition),Surface=base,
                Cam=g.node(ue.MaterialExpressionCameraVectorWS))
        elif name == "Room_timber":
            base = g.custom("""
                float2 p=abs(float2(WorldCM.y,-WorldCM.x)*.01-float2(-39.5,39.5))-float2(14.42,3.32);
                float2 chair=float2(abs(p.x)-.887,p.y);
                float2 foot=abs(chair)-float2(.208,.218);
                float shade=.7*(1.-smoothstep(.26,.72,length(p)))+
                    .34*(1.-smoothstep(.09,.58,length(chair)))+
                    .47*(1.-smoothstep(.029,.138,length(foot)));
                return Surface.rgb*(1.-min(.85,shade)*step(WorldCM.z,10.));
            """,3,WorldCM=g.node(ue.MaterialExpressionWorldPosition),Surface=base)
        elif name in ("Room_quarry", "Room_ceramic", "Room_vinyl", "Room_flat", "Room_metal"):
            if name=="Room_quarry":
                contact=g.custom("float3 P=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;"+
                    cafe_fragment("contact","diner-finish.mjs"),1,WorldCM=g.node(ue.MaterialExpressionWorldPosition))
                base=g.custom("return Surface.rgb*Shade*float3(.76,.83,.925);",3,Surface=base,Shade=contact)
            if name=="Room_ceramic":
                recess=g.custom("float3 P=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;"+
                    cafe_fragment("dinerTile","diner-finish.mjs"),3,WorldCM=g.node(ue.MaterialExpressionWorldPosition))
                base=g.custom("return Surface.rgb*Shade.rgb;",3,Surface=base,Shade=recess)
            # Match the west aperture and track in dining.mjs. Height and
            # transom occlusion apply to the actual receiving surfaces.
            emission = g.custom("""
                float3 p=float3(WorldCM.y,-WorldCM.x,WorldCM.z)*.01;
                float run=max(0.,p.x+56.864);
                float side=abs(p.y-52.55+run*.34);
                float y=p.z+run*1.04;
                float edge=.024+run*.016;
                float beam=(1.-smoothstep(1.-edge,1.+edge,side))*
                     (1.-smoothstep(3.26-edge,3.26+edge,y))*smoothstep(.038,.038+edge,abs(y-2.887));
                float spill=(1.-smoothstep(0.,6.8,run))*(1.-smoothstep(2.67,4.12,side));
                float day=step(-57.12,p.x)*(1.-step(.5,Phase))*smoothstep(48.5,49.8,p.y);
                float dining=(1.-smoothstep(7.7,10.,abs(p.y-39.5)))*smoothstep(6.,9.,abs(p.x+39.5));
                float fade=1.-smoothstep(16.,18.,abs(p.x+39.5));
                float3 bounce=float3(.24,.18,.12)*dining*fade*(1.-smoothstep(2.2,4.3,p.z));
                return Surface.rgb*.075+(Surface.rgb+.025)*bounce+day*(Surface.rgb+.03)*
                    (float3(.235,.34,.425)*spill+float3(5.64,5.28,4.77)*beam);
            """,3,WorldCM=g.node(ue.MaterialExpressionWorldPosition),Surface=base,Phase=g.scalar("PortSky",0.))
            if name=="Room_quarry":
                emission=g.custom("""
                    float3 P=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;
                    float3 V=normalize(float3(Cam.y,Cam.z,-Cam.x));
                    float3 Stone=Surface.rgb;
                    float SunScale=15.3;
                """+cafe_fragment("dinerSun","diner-finish.mjs"),3,
                    WorldCM=g.node(ue.MaterialExpressionWorldPosition),Surface=base,Phase=g.scalar("PortSky",0.),
                    Cam=g.node(ue.MaterialExpressionCameraVectorWS))
            if name == "Room_metal":
                glints=g.custom("""
                    float3 P=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;
                    float3 N=normalize(float3(Face.y,Face.z,-Face.x));
                    float3 V=normalize(float3(Cam.y,Cam.z,-Cam.x));
                    float3 Pigment=Base.rgb;
                """+cafe_fragment("brassFill","house-light.mjs"),3,
                    WorldCM=g.node(ue.MaterialExpressionWorldPosition),Base=base,
                    Face=g.node(ue.MaterialExpressionPixelNormalWS),Cam=g.node(ue.MaterialExpressionCameraVectorWS))
                steel=g.custom("""
                    float3 P=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;
                    float3 N=normalize(float3(Face.y,Face.z,-Face.x));
                    float3 V=normalize(float3(Cam.y,Cam.z,-Cam.x));
                    float3 Pigment=Base.rgb;
                """+cafe_fragment("suiteFrame","suite-finish.mjs")+cafe_fragment("metalwork","diner-finish.mjs"),3,
                    WorldCM=g.node(ue.MaterialExpressionWorldPosition),Base=base,Phase=g.scalar("PortSky",0.),
                    Face=g.node(ue.MaterialExpressionPixelNormalWS),Cam=g.node(ue.MaterialExpressionCameraVectorWS))
                patina=g.custom("""
                    float3 P=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;
                    float3 N=normalize(float3(Face.y,Face.z,-Face.x));
                    float3 V=normalize(float3(Cam.y,Cam.z,-Cam.x));
                """+cafe_fragment("aisleMetal","rio-material.mjs"),1,
                    WorldCM=g.node(ue.MaterialExpressionWorldPosition),
                    Face=g.node(ue.MaterialExpressionPixelNormalWS),Cam=g.node(ue.MaterialExpressionCameraVectorWS))
                emission=g.custom("return (Fill.rgb+Glints.rgb+Steel.rgb)*Wear;",3,Fill=emission,Glints=glints,Steel=steel,Wear=patina)
                base=g.custom("return Surface.rgb*Wear;",3,Surface=base,Wear=patina)
    if name in ("Room_timber","Room_metal"):
        opal=g.custom("float3 P=float3(M.y,M.z,-M.x)*.01;"+
            cafe_fragment("screenBounce","rio-material.mjs"),3,M=g.node(ue.MaterialExpressionWorldPosition))
        prior=emission if emission is not None else g.custom("return Surface.rgb*.075;",3,Surface=base)
        emission=g.custom("return Previous.rgb+Opal.rgb;",3,Previous=prior,Opal=opal)
    if name in ("Concrete","TrimAlloy","CurtainWall"):
        # Unreal's exposure lifts the warm penumbra much more than the
        # small, bright lamp centres. Roll off only the roadway spill.
        wash = cafe_fragment("harborWash", "harbor-light.mjs")
        if wash.count("return light;") != 1:
            raise RuntimeError("Expected one shared waterfront light result")
        wash = wash.replace("return light;", """
            if(P.z>1207.&&P.y>2.8&&light.r>light.b*2.){
                float centre=smoothstep(.26,.54,light.r);
                light*=lerp(float3(.34,.39,.54),float3(1.23,1.44,1.94),centre);
            }
            return light;
        """)
        spill = g.custom("""
            float3 P=float3(M.y,M.z,-M.x)*.01;
            if(Phase<.5 || P.z<=1030. || P.z>=1260. || P.y>=25.)return float3(0.,0.,0.);
            float3 baseTint=Base.rgb;
            LANDING_WASH
        """.replace("LANDING_WASH",wash),
            3,M=g.node(ue.MaterialExpressionWorldPosition),Base=base,Phase=g.scalar("PortSky",0.))
        if emission is None:
            emission = spill
        else:
            emission = g.custom("return Source.rgb+Spill.rgb;",3,Source=emission,Spill=spill)
    if name in ("Concrete","TrimAlloy","CurtainWall","Shopfront","Office"):
        court=g.custom("""
            float3 P=float3(M.y,M.z,-M.x)*.01;
            if(Phase>.5||abs(P.x+68.)>=13.||abs(P.z-49.55)>=17.||P.y>=7.2)
                return float3(0.,0.,0.);
            float3 Eye=float3(Observer.y,Observer.z,-Observer.x)*.01;
            float3 N=normalize(float3(Face.y,Face.z,-Face.x));
            float3 Albedo=Surface.rgb;
        """+cafe_fragment("courtBounce","diner-finish.mjs"),3,
            M=g.node(ue.MaterialExpressionWorldPosition),Observer=g.node(ue.MaterialExpressionCameraPositionWS),
            Face=g.node(ue.MaterialExpressionPixelNormalWS),Surface=base,Phase=g.scalar("PortSky",0.))
        emission=g.custom("return Previous.rgb+Court.rgb;",3,Previous=emission,Court=court)
    if name in ("OakBark","PalmBark","Fronds","Broadleaf","GroveCard","GardenBlade","GardenSprig"):
        g.mat.set_editor_property("two_sided", True)
        dye = g.node(ue.MaterialExpressionVertexColor)
        gain = {"Broadleaf":"float3(1.58,1.39,1.13)",
                "Fronds":"float3(.37,.50,.34)"}.get(name,"float3(1.,1.,1.)")
        base = g.custom("return Pigment.rgb * Dye.rgb * "+gain+";",3,Pigment=base,Dye=dye)
        if name in ("GardenBlade","GardenSprig"):
            # The UE 5.6 fast mesh builder packs linear vertex tints into
            # sRGB bytes. Undo the transfer before lighting. Do not apply
            # it to the already linear texture or to mature tree materials.
            detail = cafe_fragment("gardenVeins","border.mjs") if name=="GardenBlade" else ""
            base = g.custom("""
                float3 enc=max(Dye.rgb,float3(.004,.004,.004));
                float3 lin=lerp(enc/12.92,pow((enc+.055)/1.055,2.4),step(.04045,enc));
                float3 pigment=Surface.rgb*lin/enc;
                float2 leafUV=Coord.xy;
                LEAF_DETAIL
                return pigment;
            """.replace("LEAF_DETAIL",detail),3,Surface=base,Dye=dye,
                Coord=g.node(ue.MaterialExpressionTextureCoordinate))
        if name in ("Broadleaf","GroveCard","GardenSprig"):
            g.mat.set_editor_property("blend_mode",ue.BlendMode.BLEND_MASKED)
            g.mat.set_editor_property("opacity_mask_clip_value",.25 if name=="GroveCard" else .31)
            coverage = card_alpha if name=="GroveCard" else leaf_alpha
            g.bind(g.custom("return Coverage.g;",1,Coverage=g.tex(coverage,masks=True,parameter="CoverageMap")),
                   MP.MP_OPACITY_MASK)
        if name in ("GardenBlade","GardenSprig"):
            emission = g.custom("""
                float3 pointM=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;
                float3 N=normalize(float3(Face.y,Face.z,-Face.x));
                float3 pigment=Base.rgb;
                if(Phase<.5)return pigment*.19;
                BORDER_FILL
                return addLight;
            """.replace("BORDER_FILL",cafe_fragment("borderFill","border.mjs")),
                3,WorldCM=g.node(ue.MaterialExpressionWorldPosition),Face=g.node(ue.MaterialExpressionPixelNormalWS),
                Base=base,Phase=g.scalar("PortSky",0.))
        if name in ("PalmBark","Fronds"):
            emission = g.custom("""
                float3 pointM=float3(WorldCM.y,WorldCM.z,-WorldCM.x)*.01;
                float3 N=normalize(float3(Face.y,Face.z,-Face.x));
                float3 bark=Base.rgb;
                float leaves=IS_LEAF;
                float3 addLight=float3(0.,0.,0.);
                if(Phase>.5){ PALM_LIGHT }
                return addLight*lerp(.39,1.,step(1.5,Phase))+leaves*Base.rgb*lerp(.25,.037,step(.5,Phase));
            """.replace("IS_LEAF","1." if name=="Fronds" else "0.").replace("PALM_LIGHT",cafe_fragment("palmFill","avenue-light.mjs")),
                3,WorldCM=g.node(ue.MaterialExpressionWorldPosition),Face=g.node(ue.MaterialExpressionPixelNormalWS),
                Base=base,Phase=g.scalar("PortSky",0.))
        if name in ("Broadleaf","GroveCard"):
            emission = g.custom("""
                float amount=lerp(.25,.037,step(.5,Phase));
                return Base.rgb*amount;
            """,3,Base=base,Phase=g.scalar("PortSky",0.))
    if name in ("Room_shoal","Room_strandClub","Paving"):
        # Evaluate with the same metre coordinates as the shared shore mesh.
        prior=emission if emission is not None else g.custom("return Albedo.rgb*.075;",3,Albedo=base)
        emission=g.custom("""
            float3 shoreP=float3(Point.y,Point.z,-Point.x)*.01;
            float3 shoreTone=Albedo.rgb,bounceGlow=float3(0.,0.,0.);
            if(Phase>.5){
                SHORE_BOUNCE
            }
            return Previous.rgb+bounceGlow;
        """.replace("SHORE_BOUNCE",cafe_fragment("shoreBounce","east-bay.mjs")),3,
            Point=g.node(ue.MaterialExpressionWorldPosition),Albedo=base,Previous=prior,Phase=g.scalar("PortSky",0.))
    g.bind(base, MP.MP_BASE_COLOR)
    if emission is not None:
        g.bind(emission, MP.MP_EMISSIVE_COLOR)
    elif name == "Electrified":
        light = g.custom(CHARGE, 3, Face=g.node(ue.MaterialExpressionPixelNormalWS),
                         Cam=g.node(ue.MaterialExpressionCameraVectorWS),
                         UV=g.node(ue.MaterialExpressionTextureCoordinate),
                         Seconds=g.node(ue.MaterialExpressionTime))
        g.bind(light, MP.MP_EMISSIVE_COLOR)
    elif venue:
        # A small amount of diffuse fill keeps indirect light legible on
        # machines running without Lumen. Preserve the tint of every fixture.
        multiplier = "4.6" if glow else (".25" if name=="Room_fan" else ".075")
        g.bind(g.custom("return Surface.rgb * " + multiplier + ";", 3, Surface=base), MP.MP_EMISSIVE_COLOR)
    elif glow:
        glow_inputs = {"TintColor": color}
        factor = "4."
        if vehicle:
            glow_inputs["Panel"] = panel
            glow_inputs["Phase"] = g.scalar("PortSky",0.)
            glow_inputs["UV"] = g.node(ue.MaterialExpressionTextureCoordinate)
            factor = """(lerp(1.52,5.2,step(.5,Phase))*Panel.g*Panel.r*
                lerp(1.,.16+.26*smoothstep(.09,.44,TintColor.r)+.13*abs(cos(UV.y*305.)),
                1.-smoothstep(.025,.086,TintColor.g)))"""
        g.bind(g.custom("return TintColor.rgb * " + factor + ";", 3, **glow_inputs), MP.MP_EMISSIVE_COLOR)
    g.bind(rough, MP.MP_ROUGHNESS)
    g.bind(metallic, MP.MP_METALLIC)
    g.save()


def foot_contact():
    g = Graph("FootContact")
    g.mat.set_editor_property("blend_mode", ue.BlendMode.BLEND_TRANSLUCENT)
    g.mat.set_editor_property("two_sided", True)
    g.mat.set_editor_property("shading_model", ue.MaterialShadingModel.MSM_UNLIT)
    g.bind(g.custom("""
        float2 v=UV.xy*2.-1.;
        float falloff=saturate(1.-dot(v,v));
        return Density.r*falloff*falloff;
    """,1, UV=g.node(ue.MaterialExpressionTextureCoordinate),
       Density=g.node(ue.MaterialExpressionVertexColor)), MP.MP_OPACITY)
    g.save()


def vehicle_lens():
    g = Graph("VehicleLens")
    g.mat.set_editor_property("blend_mode", ue.BlendMode.BLEND_ADDITIVE)
    g.mat.set_editor_property("two_sided", True)
    g.mat.set_editor_property("shading_model", ue.MaterialShadingModel.MSM_UNLIT)
    g.bind(g.custom("""
        float2 p=UV.xy*2.-1.;
        float radius=length(p);
        float core=exp(-dot(p*p,float2(81.,215.)));
        float soft=exp(-radius*5.8)*(1.-smoothstep(.72,1.,radius));
        float streak=exp(-abs(p.x)*4.3-abs(p.y)*39.);
        float3 tint=lerp(float3(1.,.018,.005),float3(1.,.90,.74),Lens.g);
        float gain=lerp(1.,.56,Lens.g);
        return tint*Lens.r*gain*(6.8*core+.68*soft+.42*streak);
    """, 3, UV=g.node(ue.MaterialExpressionTextureCoordinate),
       Lens=g.node(ue.MaterialExpressionVertexColor)), MP.MP_EMISSIVE_COLOR)
    g.save()


def concert_lights():
    g = Graph("Concert")
    g.mat.set_editor_property("blend_mode", ue.BlendMode.BLEND_ADDITIVE)
    g.mat.set_editor_property("two_sided", True)
    g.mat.set_editor_property("shading_model", ue.MaterialShadingModel.MSM_UNLIT)
    polar = g.node(ue.MaterialExpressionTextureCoordinate)
    clock = g.scalar("StrandTime", 0.)
    slope = g.custom("""
        float side=Polar.x>1.5?1.:-1.;
        return float2(-side*(.39+.14*sin(Clock*.52+side*.56)),.08*cos(Clock*.42+side));
    """, 2, Polar=polar, Clock=clock)
    g.bind(g.custom("""
        return float3(-Tilt.y,Tilt.x,0.)*Polar.y*14600.;
    """, 3, Tilt=slope, Polar=polar), MP.MP_WORLD_POSITION_OFFSET)
    g.bind(g.custom("""
        float2 axis=float2(cos(Polar.x*6.2831853),sin(Polar.x*6.2831853));
        float3 face=normalize(float3(-axis.y,axis.x,-dot(axis,Tilt.xy)-8.6/146.));
        float path=abs(dot(face,Eye.xyz));
        return step(.5,Phase)*.49*pow(path,3.)*pow(saturate(1.-Polar.y),1.54);
    """, 1, Polar=polar, Tilt=slope, Eye=g.node(ue.MaterialExpressionCameraVectorWS),
       Phase=g.scalar("PortSky", 0.)), MP.MP_OPACITY)
    g.bind(g.custom("""
        return Polar.x>1.5?float3(.14,.055,1.):float3(.046,.68,1.);
    """, 3, Polar=polar), MP.MP_EMISSIVE_COLOR)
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
    # A cubemap is captured at the inland sky light's origin even if the
    # player is offshore. Keep the local dusk haze out of that global light.
    view_switch = g.node(ue.MaterialExpressionReflectionCapturePassSwitch)
    g.wire(g.node(ue.MaterialExpressionConstant,r=1.),view_switch,"Default")
    g.wire(g.node(ue.MaterialExpressionConstant,r=0.),view_switch,"Reflection")
    sky_code = COAST_SKY.replace("BAY_DAYLIGHT",cafe_fragment("bayDaylight","coast.mjs"))
    sky_code = sky_code.replace("MOON_DETAIL",cafe_fragment("moonlight","coast.mjs"))
    g.bind(g.custom(sky_code, 3, Photo=sky, Phase=g.scalar("PortSky",0.),DirectView=view_switch,
                    Observer=g.node(ue.MaterialExpressionCameraPositionWS),
                    Cam=g.node(ue.MaterialExpressionCameraVectorWS)), MP.MP_EMISSIVE_COLOR)
    g.save()


road = texture("asphalt.jpg")
road_normal = texture("asphalt_n.jpg", normal=True)
patch = texture("patch.jpg")
concrete = texture("concrete.jpg")
surf = texture("surf.jpg",masks=True)
concrete_normal = texture("concrete_n.jpg", normal=True)
paver = texture("paver.jpg")
paver_normal = texture("paver_n.jpg", normal=True)
glazing = texture("facade.jpg")
glazing_normal = texture("facade_n.jpg", normal=True)
road_finish = texture("asphalt_r.jpg", masks=True)
road_wear = texture("RoadWear.png",directory=MESH_ART,masks=True)
paver_finish = texture("paver_r.jpg", masks=True)
concrete_finish = texture("concrete_r.jpg", masks=True)
glazing_finish = texture("facade_r.jpg", masks=True)
shops = texture("shops.jpg") if (ART / "shops.jpg").is_file() else None
city_probe = texture("port-reflection.jpg")
frontage = texture("port_frontage.png",directory=MESH_ART)
leaf_alpha = texture("leaves_alpha.jpg", masks=True)
card_alpha = texture("grove_mask.png", directory=MESH_ART, masks=True)
master("PalmBark",.91,use=texture("palm_bark.jpg"),mesh=True)
master("OakBark",.93,use=texture("branch_diff.jpg"),mesh=True)
master("Fronds",.74,mesh=True)
master("GardenBlade",.57,mesh=True)
master("GardenSprig",.74,use=texture("leaves_diff.jpg"),mesh=True)
master("Broadleaf",.85,use=texture("leaves_diff.jpg"),mesh=True)
master("GroveCard",.91,use=texture("grove_silhouette.png",directory=MESH_ART),mesh=True)
homes = texture("homes.jpg") if (ART / "homes.jpg").is_file() else None
skyline(texture("sky.hdr", cube=True))
master("Paint", .49)
master("Glow", .24, glow=True)
for kind, roughness, metal in (
        ("TrimAlloy",.29,.56),("Louvres",.47,.34),("Windbreak",.157,.43),
        ("TrimLamp",.24,.18),("Planting",.88,0.),("Marquee",.33,.09)):
    master(kind,roughness,metal)
master("Headlight", .21, mesh=True, glow=True, vehicle=True)
master("RearLens", .155, metal=.14, mesh=True, vehicle=True)
master("Registration", .43, mesh=True, use=texture("registration.png", directory=MESH_ART), vehicle=True)
master("Bodywork", .36, mesh=True, vehicle=True)
master("DistanceTraffic", .38, .21, mesh=True)
master("Windshield", .11, .07, mesh=True, vehicle=True)
plume("Fire", True)
plume("Smoke", False)
concert_lights()
master("Concrete", .82, use=concrete, span=490., normal=concrete_normal, surface_roughness=concrete_finish)
master("Asphalt", .79, use=road, span=100./.285, normal=road_normal, surface_roughness=road_finish)
master("Marking", .64, use=road, span=480., normal=road_normal, surface_roughness=road_finish)
master("Paving", .83, use=paver or concrete, span=405., normal=paver_normal, surface_roughness=paver_finish)
master("CurtainWall", .19, .18, use=glazing, span=1536., normal=glazing_normal, surface_roughness=glazing_finish)
master("Shopfront", .24, .08, use=glazing, span=1120., normal=glazing_normal, surface_roughness=glazing_finish, atlas=shops)
master("Office", .57, use=concrete or glazing, span=530., normal=concrete_normal, surface_roughness=concrete_finish, atlas=homes)
master("Water", .14, .09)
master("PoolWater", .145, .035)
beach_sand = texture("sand.jpg")
beach_n = texture("sand_n.jpg",normal=True)
beach_r = texture("sand_r.jpg",masks=True)
for key in ("Sand", "Room_shoal"):
    master(key,.89,use=beach_sand,span=555.56,normal=beach_n,surface_roughness=beach_r,venue=key=="Room_shoal")
master("Room_strandClub",.85,mesh=True,venue=True)
master("Room_coralLight",.22,mesh=True,venue=True)
master("Room_coralHall",.38,.32,mesh=True,venue=True)
master("Room_spanCars",.42,.23,mesh=True,venue=True)
master("Room_launch",.37,.17,mesh=True,venue=True)

# Furniture, signs and stonework share the UVs of the browser asset bake.
for finish in ("stone", "marble", "plaster", "terrazzo", "panel", "timber", "weave"):
    master("Room_" + finish, .46 if finish in ("terrazzo", "marble", "timber") else .72,
           use=texture(finish + ".jpg"), normal=texture(finish + "_n.jpg", normal=True),
           mesh=True, venue=True)
for finish in ("fan", "quarry", "ceramic"):
    master("Room_" + finish, .19 if finish=="fan" else .31, use=texture("room_" + finish + ".png", directory=MESH_ART),
           mesh=True, venue=True)
for finish, roughness, metal in (("vinyl", .38, 0.), ("metal", .31, .61), ("flat", .76, 0.), ("lamp", .24, 0.)):
    master("Room_" + finish, roughness, metal, mesh=True, venue=True, glow=finish == "lamp")
master("Room_pane", .11, .29, mesh=True, venue=True)
master("Room_officeGlass", .16, .12, mesh=True, venue=True)
master("Room_fitout", .56, .09, mesh=True, venue=True)
master("Room_loungeGuests", .74, use=texture("lounge-guests.jpg"), mesh=True, venue=True)
foot_contact()
vehicle_lens()
master("Room_joinery", .71, use=texture("room_joinery.png", directory=MESH_ART), mesh=True, venue=True)
master("Room_hours", .54, use=texture("room_hours.png", directory=MESH_ART), mesh=True, venue=True)
for room in ("hotel", "gallery", "rio"):
    atlas = texture("room_" + room + ".png", directory=MESH_ART)
    master("Room_print_" + room, .42, use=atlas, mesh=True, venue=True, glow=True)
    master("Room_painting_" + room, .62, use=atlas, mesh=True, venue=True)

# Optional mesh texture metadata is carried after each section's UVs.
# Read one mesh at a time, including when building from the editor commandlet.
city = ROOT / "Content" / "City"
data = json.loads((city / "PortSol.json").read_text(encoding="utf-8"))
sources = {"promenade%d.jpg" % i for i in range(6)}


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
        if re.fullmatch(r"promenade[0-5]", stem):
            master("Sleeve" + stem[-1], .71, use=albedo, mesh=True)
            master("Outfit" + stem[-1], .73, use=albedo, mesh=True)
        if stem == "runner":
            master("Electrified", .6, use=albedo, mesh=True, normal=normal, orm=masks)

ue.log("Port Sol surface generation complete")
