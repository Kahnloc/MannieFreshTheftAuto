"""Local static and mocked graph consistency checks. Requires no Unreal installation."""
import re
import math
from pathlib import Path
import json
import runpy
import sys
import types

root=Path(__file__).resolve().parent.parent
src=root/'Source'/'Breakline'
header=(src/'PortPawn.h').read_text()
body='\n'.join(p.read_text() for p in src.glob('*.cpp'))
all_methods=re.findall(r'(?:\b(?:bool|void)|UMaterialInstanceDynamic\*|UStaticMeshComponent\*) +(\w+)\(',header)
for name in all_methods:
    methods=len(re.findall(r'::'+name+r'\(',body))
    assert methods>=1,(name,methods)
for path in [*src.glob('*.cpp'), *src.glob('*.h')]:
    code=re.sub(r'".*?"|//[^\r\n]*|/\*[\s\S]*?\*/','',path.read_text())
    stack=[]
    closing={'}':'{',']':'[',')':'('}
    for c in code:
        if c in '([{':stack.append(c)
        if c in closing:assert stack.pop()==closing[c],(path,c)
    assert not stack
assert 'UE_5.6' in (root/'Tools'/'Package.ps1').read_text()
project=json.loads((root/'Breakline.uproject').read_text())
assert any(p['Name']=='PythonScriptPlugin' and p['TargetAllowList']==['Editor'] for p in project['Plugins'])
join_script=(root/'Tools'/'Join.ps1').read_text()
special_rule=re.search(r"\$special -notmatch '([^']+)'",join_script)
assert special_rule and '4 for Tersla Bullets' in join_script
for selection in ('0','1','2','3','4','5','-1','14',''):
    accepted=re.fullmatch(special_rule.group(1),selection) is not None
    assert accepted==(selection in ('0','1','2','3','4')),selection
status=(src/'PortStatus.h').read_text()
assert 'Tool=4' in status and 'ActiveTicks=300' in status and 'RechargeTicks=900' in status
assert 'FMath::Clamp(Special,0,FPortTersla::Tool)' in body and 'TEXT("TERSLA BULLETS")' in body
print('Header/implementation names, delimiters, project plugin checks passed')
class GraphObject:
    def __init__(self):self.props={};self.links={}
    def set_editor_property(self,k,v):self.props[k]=v
class Texture2D(GraphObject):
    pass
class TextureCube(GraphObject):
    pass
class Task:
    def get_objects(self):return [self.tex]
class AssetTools:
    def import_asset_tasks(self, tasks):
        for t in tasks:
            path=Path(t.filename)
            assert path.exists() and path.stat().st_size
            t.tex=TextureCube() if path.suffix.lower()=='.hdr' else Texture2D()
            textures[path.stem]=t.tex
    def create_asset(self, name, folder, kind, factory):
        obj=GraphObject()
        obj.name=name
        obj.nodes=[]
        graphs[name]=obj
        return obj
class Assets:
    def make_directory(self,path):pass
    def does_directory_exist(self,path):return False
    def does_asset_exist(self,path):return path.split('/')[-1] in graphs
    def load_asset(self,path):return graphs[path.split('/')[-1]]
    def save_loaded_asset(self, obj, only_if_is_dirty):
        assert only_if_is_dirty==False
        if getattr(obj,'name','')=='M_Skyline':
            assert obj.props['two_sided'] and obj.props['is_sky']
            assert obj.props['shading_model']=='MSM_UNLIT'
            assert set(obj.links)=={'MP_EMISSIVE_COLOR'}
        elif getattr(obj,'name','') in {'M_Fire','M_Smoke'}:
            assert obj.props['blend_mode']=='BLEND_TRANSLUCENT' and obj.props['shading_model']=='MSM_UNLIT'
            assert set(obj.links)=={'MP_EMISSIVE_COLOR','MP_OPACITY'}
        elif getattr(obj,'name','')=='M_VehicleLens':
            assert obj.props['two_sided'] and obj.props['blend_mode']=='BLEND_ADDITIVE'
            assert obj.props['shading_model']=='MSM_UNLIT'
            assert not obj.props.get('disable_depth_test', False)
            assert set(obj.links)=={'MP_EMISSIVE_COLOR'}
            assert obj.links['MP_EMISSIVE_COLOR'].links['Lens'].kind=='MaterialExpressionVertexColor'
        elif getattr(obj,'name','')=='M_Concert':
            assert obj.props['two_sided'] and obj.props['blend_mode']=='BLEND_ADDITIVE'
            assert obj.props['shading_model']=='MSM_UNLIT'
            assert set(obj.links)=={'MP_WORLD_POSITION_OFFSET','MP_EMISSIVE_COLOR','MP_OPACITY'}
            tilt=obj.links['MP_OPACITY'].links['Tilt']
            assert tilt==obj.links['MP_WORLD_POSITION_OFFSET'].links['Tilt']
            assert tilt.links['Clock'].props['parameter_name']=='StrandTime'
            assert obj.links['MP_OPACITY'].links['Phase'].props['parameter_name']=='PortSky'
        elif getattr(obj,'name','')=='M_FootContact':
            assert obj.props['blend_mode']=='BLEND_TRANSLUCENT' and obj.props['shading_model']=='MSM_UNLIT'
            assert obj.props['two_sided'] and set(obj.links)=={'MP_OPACITY'}
            density=obj.links['MP_OPACITY'].links
            assert density['Density'].kind=='MaterialExpressionVertexColor'
            assert density['UV'].kind=='MaterialExpressionTextureCoordinate'
        elif hasattr(obj,'name'):
            assert set(['MP_BASE_COLOR','MP_ROUGHNESS','MP_METALLIC'])<=set(obj.links),obj.name
        return True
class Library:
    def delete_all_material_expressions(self,mat):mat.nodes=[];mat.links={}
    def create_material_expression(self,mat,kind,x,y):
        node=GraphObject()
        node.kind=kind
        mat.nodes.append(node)
        return node
    def connect_material_expressions(self,src,output,dst,pin):
        if dst.kind=='MaterialExpressionCustom':
            assert pin in [item.props['input_name'] for item in dst.props['inputs']],pin
        dst.links[pin]=src
        return True
    def connect_material_property(self,src,output,prop):
        graph=list(g for g in graphs.values() if src in g.nodes)[0]
        graph.links[prop]=src
        return True
    def set_material_usage(self,*a):pass
    def layout_material_expressions(self,*a):pass
    def recompile_material(self,mat):
        for node in mat.nodes:
            if node.kind=='MaterialExpressionCustom':
                code=node.props['code']
                assert 'return' in code
                for token in ['WINDOW_WIDTH','FLOOR_ZERO','FLOOR_HEIGHT','HALF_WIDTH','HALF_HEIGHT','AVG_PANE','FRAME_COLOR','SPAN']:
                    assert token not in code,(mat.name,token)
                assert code.count('(')==code.count(')'),mat.name
                for pin in [item.props['input_name'] for item in node.props['inputs']]:
                    assert pin in code and pin in node.links,(mat.name,pin,code)
class Enum:
    def __getattr__(self,name):return name
ue=types.ModuleType('unreal')
ue.Paths=types.SimpleNamespace(convert_relative_path_to_full=str,project_dir=lambda:str(root))
ue.MaterialEditingLibrary=Library()
ue.AssetToolsHelpers=types.SimpleNamespace(get_asset_tools=AssetTools)
ue.get_editor_subsystem=lambda x:Assets()
ue.AssetImportTask=Task
ue.Texture2D=Texture2D
ue.TextureCube=TextureCube
ue.CustomInput=GraphObject
ue.Name=str
ue.LinearColor=lambda *v:v
ue.MaterialFactoryNew=lambda:None
ue.log=print
ue.log_warning=print
for name in ['MaterialProperty','CustomMaterialOutputType','MaterialSamplerType','MaterialUsage','TextureCompressionSettings','BlendMode','MaterialShadingModel','TranslucencyLightingMode']:
    setattr(ue,name,Enum())
ue.__getattr__=lambda name:name
sys.modules['unreal']=ue
graphs={}
textures={}
for _ in range(2):
    result=runpy.run_path(str(root/'Tools'/'UnrealMaterials.py'))
    assert set(['M_Asphalt','M_Office','M_CurtainWall','M_Shopfront','M_Concrete','M_Marking','M_Paving','M_Water','M_Paint','M_Glow','M_Fire','M_Smoke','M_Bodywork','M_Headlight'])<=set(graphs)
    assert 'MP_NORMAL' in graphs['M_Asphalt'].links
    assert 'MP_OPACITY' in graphs['M_Windshield'].links
    assert 'MP_OPACITY' in graphs['M_Room_pane'].links
    assert 'MP_OPACITY' in graphs['M_Room_officeGlass'].links
    assert 'MP_EMISSIVE_COLOR' in graphs['M_Room_officeGlass'].links
    assert any(n.props.get('parameter_name')=='SuiteReflection' for n in graphs['M_Room_officeGlass'].nodes)
    assert 'M_Room_hours' in graphs
    hall=graphs['M_Room_coralHall'].links
    dye=hall['MP_BASE_COLOR']
    for pin in ('Wood','Stone','Cloth'):
        assert pin in dye.links
    for prop in ('MP_ROUGHNESS','MP_METALLIC'):
        assert hall[prop].links['T'] is dye.links['Tag']
    assert hall['MP_EMISSIVE_COLOR'].links['Sheen'].links['Tag'] is dye.links['Tag']
    assert 'Cabinet' in graphs['M_Room_coralLight'].links['MP_EMISSIVE_COLOR'].links
    for name in ('M_Room_coralLight','M_Room_coralHall'):
        for expression in graphs[name].nodes:
            assert not re.search(r'\b(mix|fract|vec[23])\b',expression.props.get('code',''))
    assert 'MP_WORLD_POSITION_OFFSET' in graphs['M_Room_spanCars'].links
    assert 'M_Room_launch' in graphs
    for key in ('M_Water','M_Room_spanCars'):
        assert any(n.props.get('parameter_name')=='StrandTime' for n in graphs[key].nodes)
    assert 'M_FootContact' in graphs
    assert 'M_VehicleLens' in graphs
    for i in range(6):
        fabric=graphs['M_Mapped_promenade'+str(i)].links['MP_BASE_COLOR'].links
        assert fabric['Mask'].kind=='MaterialExpressionVertexColor'
        assert fabric['Photo'].props['texture']==textures['promenade'+str(i)]
        actor=graphs['M_Mapped_promenade'+str(i)]
        switch=actor.links['MP_WORLD_POSITION_OFFSET']
        assert switch.kind=='MaterialExpressionPreviousFrameSwitch'
        for label,prefix in [('Current Frame',''),('Previous Frame','Last')]:
            shader=switch.links[label]
            assert shader.links['Address'].props['coordinate_index']==1
            for key,source in [('Cursor',prefix+'PoseRows'),('Basis',prefix+'PoseBasis'),('Atlas','PoseTable')]:
                assert shader.links[key].props['parameter_name']==source
            assert 'rotated*327.67' in shader.props['code']
        shading=actor.links['MP_NORMAL'].links['Direction']
        assert shading.kind=='MaterialExpressionVertexInterpolator' and not actor.props['tangent_space_normal']
        assert 'texel.x+1' in shading.links[''].props['code']
    plate=graphs['M_Registration']
    assert any(n.props.get('parameter_name')=='PlateRow' for n in plate.nodes)
    assert any(n.props.get('texture')==textures['registration'] for n in plate.nodes)
    for label in ('M_Asphalt','M_Marking','M_Paving'):
        params=[n.props.get('parameter_name') for n in graphs[label].nodes]
        assert params.count('StreetRadiance')==5
        radiance=graphs[label].links['MP_EMISSIVE_COLOR']
        if label=='M_Paving':
            assert 'bounceGlow' in radiance.props['code'] and 'Previous' in radiance.links
            radiance=radiance.links['Previous']
        assert {'PatchMap','Grit','Wet','Radiance'}<=radiance.links.keys(),label
        assert radiance.links['PatchMap'] is radiance.links['Wet'].links['PatchMap'],label
        assert radiance.links['Grit'] is radiance.links['Wet'].links['Grit'],label
        assert all(p in params for p in ('MirrorF','MirrorU','MirrorV','MirrorReady','PortSky'))
        assert 'MP_EMISSIVE_COLOR' in graphs[label].links
    for name in ('M_Room_joinery','M_Room_fitout'):
        assert 'MP_EMISSIVE_COLOR' in graphs[name].links
    for label in ('Room_quarry','Room_vinyl','Room_ceramic','Room_flat','Room_metal'):
        mat=graphs['M_'+label]
        assert 'MP_EMISSIVE_COLOR' in mat.links
        assert any(n.props.get('parameter_name')=='PortSky' for n in mat.nodes)
    for finish in ('M_Bodywork','M_Windshield','M_Headlight'):
        # Unmapped palette swatches keep their base colour in the material.
        # The mesh colour and UVs remain available for wear on both LODs.
        base=graphs[finish].links['MP_BASE_COLOR']
        assert base.links['Base'].props['parameter_name']=='Color'
        assert base.links['Panel'].kind=='MaterialExpressionVertexColor'
        assert base.links['UV'].kind=='MaterialExpressionTextureCoordinate'
    assert 'M_Skyline' in graphs
    switch=next(n for n in graphs['M_Skyline'].nodes if n.kind=='MaterialExpressionReflectionCapturePassSwitch')
    assert switch.links['Default'].props['r']==1. and switch.links['Reflection'].props['r']==0.
    for label in ['Skyline','TrimAlloy','TrimLamp','CurtainWall','Office','Asphalt','Paving','Shopfront','Bodywork','Water']:
        graph=graphs['M_'+label]
        assert 'MP_EMISSIVE_COLOR' in graph.links
        assert any(n.props.get('parameter_name')=='PortSky' for n in graph.nodes),label
    for label in ['Broadleaf','GroveCard']:
        graph=graphs['M_'+label]
        assert graph.props['two_sided'] and graph.props['blend_mode']=='BLEND_MASKED'
        assert 'MP_OPACITY_MASK' in graph.links
    charged=graphs['M_Electrified']
    normal=graphs['M_Mapped_runner']
    assert 'MP_EMISSIVE_COLOR' not in normal.links
    assert set(charged.links)==set(normal.links)|{'MP_EMISSIVE_COLOR'}
    assert {n.props['texture'] for n in charged.nodes if 'texture' in n.props}=={
        n.props['texture'] for n in normal.nodes if 'texture' in n.props}
    assert set(charged.links['MP_EMISSIVE_COLOR'].links)=={'Face','Cam','Seconds','UV'}
    for label,source in [('M_Office','homes'),('M_Shopfront','shops')]:
        if source in textures:
            assert any(n.props.get('parameter_name')=='FacadeAtlas' for n in graphs[label].nodes)
    for name in ('M_Concrete','M_Paving','M_Asphalt','M_CurtainWall','M_Shopfront','M_Office','M_Water'):
        assert 'MP_NORMAL' in graphs[name].links
        assert graphs[name].props['tangent_space_normal']==False
    for material in ('asphalt','paver','facade','concrete'):
        assert textures[material+'_r'].props['compression_settings']=='TC_MASKS'
        assert textures[material+'_n'].props['flip_green_channel']
    assert textures['asphalt_n'].props['flip_green_channel'] and not textures['asphalt_n'].props['srgb']
    assert all('M_Mapped_'+result['asset_name'](name) in graphs for name in result['sources'])
    for name in result['sources']:
        stem=result['asset_name'](name)
        surface=graphs['M_Mapped_'+stem]
        if (root/'Content'/'ArtSources'/(stem+'_n.jpg')).is_file():
            assert textures[stem+'_n'].props['flip_green_channel']
            assert 'MP_NORMAL' in surface.links
        if (root/'Content'/'ArtSources'/(stem+'_orm.jpg')).is_file():
            assert textures[stem+'_orm'].props['compression_settings']=='TC_MASKS'
            assert not textures[stem+'_orm'].props['srgb']
            assert 'MP_AMBIENT_OCCLUSION' in surface.links
        if re.fullmatch(r'(motor|v)\d+',stem):
            assert any(n.kind=='MaterialExpressionVertexColor' for n in surface.nodes)
    print(f"Mock editor call passed with {len(graphs)} materials and {len(textures)} textures")
data=result['data']
print('city',len(data.get('meshKeys',[])),'models',len(data.get('props',[])),'props')
if 'meshKeys' in data:
    assert len(data['handling'])==len(data['gear'])
    assert all(len(row)>=8 and 0<row[7]<=gear[4] for row,gear in zip(data['handling'],data['gear']))
    comet=data['gear'][6]
    assert comet[0]=='Comet' and comet[2]==5 and comet[4]==285 and comet[6]==0
    assert data['comet']['speed']==comet[11]==44 and data['comet']['gravity']==13.5
    assert data['frag']['life']==150 and data['frag']['short']<data['frag']['speed']
    def ground_preview(speed,gravity,radius=0,pitch=0):
        x,y,vy=0.,1.59,speed*math.sin(pitch)
        speed*=math.cos(pitch)
        for tick in range(1,151):
            vy-=gravity/60.
            if y+vy/60.<=radius:
                return tick,x+speed*(radius-y)/vy
            x+=speed/60.
            y+=vy/60.
        raise AssertionError('guide never meets the floor')
    for spec,key,ticks,distance in [(data['comet'],'speed',29,20.9885057471),
                                     (data['frag'],'speed',30,13.7525386851),
                                     (data['frag'],'short',22,2.0175189422)]:
        bias=spec.get('shortBias' if key=='short' else 'pitchBias',0.)
        n,landing=ground_preview(spec[key],spec['gravity'],spec.get('radius',0.),bias)
        assert n==ticks and abs(landing-distance)<1e-6
    print('Baked equipment timing and three preview paths match shared reference values')
    assert all(row[0] in data['meshKeys'] and len(row)==6 for row in data.get('props',[]))
    assert all(len(row)>=9 and re.fullmatch('[0-9a-fA-F]{6}',row[6]) for row in data['boxes'])
    keys=set(data['meshKeys'])
    fleet=data['fleet']
    assert len(fleet)==13,'Rebake Port Sol with all 13 vehicle profiles'
    assert [i for i,row in enumerate(fleet) if row[1]=='bike']==[7,8,11,12]
    assert [row[0].split()[0] for row in fleet[9:]]==['Mercedes-Benz','Ferrari','Aprilia','Ducati']
    assert all(len(row)>=9 and all(math.isfinite(x) and x>0 for x in row[2:9]) for row in fleet)
    distant={f'v{i}':i for i in range(len(fleet))}
    close={('vector' if i==3 else f'motor{i}'):i for i in range(len(fleet))}
    models={**distant,**close}
    assert set(models)|{'rider'}<=keys
    assert all('g'+str(i) in keys for i in range(len(data['gear'])))
    poses={}
    expected={f'runner{i}' for i in range(9)}|{'falling','jumping','flinch','sprinting','landing','sliding','crouching'}
    assert expected|{'hands','reloadHands'}<=keys
    vehicle_count=0
    for name in sorted(keys):
        mesh=json.loads((root/'Content'/'City'/(name+'.json')).read_text(encoding='utf-8'))
        assert mesh
        if name in distant and distant[name]>=9:
            assert all(len(row)==3 for row in mesh), (name,'expected untextured swatches')
            assert len({row[0] for row in mesh})>1,(name,'missing vehicle palette')
        for row in mesh:
            assert len(row)>=3 and len(row[1])%3==0 and len(row[2])%3==0
            if name in models:
                assert re.fullmatch('[0-9a-fA-F]{6}',row[0]),(name,row[0])
            assert min(row[2])>=0 and max(row[2])<len(row[1])//3
            assert all(math.isfinite(v) for v in row[1])
            if name.startswith('motor'):
                assert len(row)>=6 and isinstance(row[5],str) and row[5]
            if len(row)>=5 and row[4]:
                assert len(row[3])*3==2*len(row[1]),(name,len(row[3]),len(row[1]))
                assert all(math.isfinite(v) for v in row[3])
                assert (root/'Content'/'ArtSources'/row[4]).is_file()
                stem=Path(row[4]).stem
                # The custom motor0 paint and new close meshes can use a
                # single albedo. Validate any optional maps in the graph above.
                if stem!='motor0' and not (name in close and close[name]>=9 and stem==name):
                    assert stem+'_n' in textures and stem+'_orm' in textures,stem
        if name in models:
            spec=fleet[models[name]]
            coords=[v for row in mesh for v in row[1]]
            # The dent weights and ray boxes rely on these local axes.
            for axis,size in enumerate((spec[6],spec[5],spec[7])):
                col=coords[axis::3]
                assert abs((max(col)-min(col))-size*100)<1,(name,axis,max(col),min(col),size)
                assert abs(min(col)+(0 if axis==2 else size*50))<1,(name,axis,min(col),size)
            vehicle_count+=1
        if name in expected|{'hands','reloadHands'}:poses[name]=mesh
    for key,parts in poses.items():
        base='hands' if key in {'hands','reloadHands'} else 'runner0'
        reference=poses[base]
        assert len(parts)==len(reference)
        moved=False
        for pose,rest in zip(parts,reference):
            assert (pose[0],pose[2:])==(rest[0],rest[2:]),(key,'incompatible topology')
            assert len(pose[1])==len(rest[1])
            moved |= any(abs(pose[1][3*i+a]-rest[1][3*i+a])>.1 for i in pose[2] for a in range(3))
        if key!=base:assert moved,(key,'pose has no visible displacement')
    print('Shared pose topology and indexed motion passed on',len(poses),'poses')
    assert vehicle_count==2*len(fleet)
    print('Panel axes and bounds passed on',len(fleet),'vehicles at both detail levels')
    print('PASS',len(keys),'models', len(data['boxes']),'boxes',len(data['props']),'props')
