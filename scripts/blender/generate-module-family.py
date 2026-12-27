"""Original metric cutaway module family. Author with Blender 5.2.2; separate source from starter."""
import bpy
import math
import json
import sys
from pathlib import Path
from mathutils import Vector

if bpy.app.version != (5, 2, 2):
    raise RuntimeError("Expected Blender 5.2.2")
manifest, output = map(Path, sys.argv[sys.argv.index("--")+1:])
manifest = json.loads(manifest.read_text())
if output.exists():
    raise RuntimeError("Use a fresh source path; never overwrite editable art")
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for collection in list(bpy.data.collections):
    bpy.data.collections.remove(collection)
s = bpy.context.scene
s.unit_settings.system = 'METRIC'
s.unit_settings.scale_length = 1
s.unit_settings.length_unit = 'METERS'
def blender(p):
    return (p[0], -p[2], p[1])
def mat(name, color, rough=.55, metal=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    return m

teal = mat('Petrol recycled aluminium',(.033,.16,.18),.37,.45)
ceramic = mat('Warm ceramic composite',(.72,.76,.68),.46)
graphite = mat('Graphite powder coat',(.025,.04,.044),.53,.2)
wood = mat('Honey bamboo',(.58,.32,.13),.56)
plank = [mat('Bamboo floor %02d'%i,(.43+i*.017,.25+i*.012,.112+i*.005),.68) for i in range(6)]
sage = mat('Sage woven upholstery',(.18,.36,.27),.94)
cotton = mat('Undyed cotton',(.86,.79,.65),.88)
orange = mat('Burnished ochre',(.64,.28,.065),.69)
terracotta = mat('Terracotta',(.44,.16,.07),.83)
soil = mat('Soil',(.073,.044,.024),.95)
green = [mat('Leaf olive',(.09,.26,.07),.78),mat('Leaf spring',(.20,.42,.09),.7)]

def group(name):
    c = bpy.data.collections.new(name)
    s.collection.children.link(c)
    return c

def parent_local(obj, root, c):
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    c.objects.link(obj)
    obj.parent = root
    return obj

def box(name, pos, dims, material, root, c, bevel=.018):
    """Coordinates are Blender-local XYZ metres. Root placement translates the authoring scene."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
    obj = bpy.context.object
    obj.name = root.name.removesuffix('_root') + '_' + name
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    parent_local(obj, root, c)
    if bevel:
        mod = obj.modifiers.new('Soft manufactured edges','BEVEL')
        mod.width = bevel
        mod.segments = 2
        obj.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    return obj

def leaf(name,pos,dims,material,root,c):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=6,location=pos)
    obj=bpy.context.object
    obj.name=root.name.removesuffix('_root')+'_'+name
    obj.scale=dims
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    obj.data.materials.append(material)
    parent_local(obj,root,c)
    for face in obj.data.polygons: face.use_smooth=True
    return obj

def empty(name, p, collection, root=None):
    obj=bpy.data.objects.new(name,None)
    collection.objects.link(obj)
    obj.parent=root; obj.location=p
    obj.empty_display_type='ARROWS';obj.empty_display_size=.18
    return obj

def edge_segments(root,c,side,opened,wall):
    # Low cutaway boundary and/or posts. Open ports have a 1.6m doorway with
    # no collision claim. GlTF north is Blender +Y.
    nx = side in ('west','east')
    sign = -1 if side in ('west','south') else 1
    half = 3.32 if nx else 3.0
    run = 2.46 if nx else 3.22
    t=.17
    def strip(name,start,end,z,height,material):
        span=end-start
        if span < .03: return
        along=(start+end)/2
        p=(sign*half,along,z) if nx else (along,sign*2.58,z)
        ds=(t,span,height) if nx else (span,t,height)
        box(side+'_'+name,p,ds,material,root,c)
    segments=[(-run,-.80),(.80,run)] if opened else [(-run,run)]
    for i,(a,b) in enumerate(segments):
        if wall:
            strip(f'sill_{i}',a,b,.52,.78,ceramic)
            strip(f'beam_{i}',a,b,2.76,.21,teal)
        else:
            strip(f'rail_{i}',a,b,.83,.10,teal)
        for j,along in enumerate((a+.12,b-.12)):
            p=(sign*half,along,1.47 if wall else .52) if nx else (along,sign*2.58,1.47 if wall else .52)
            box(side+f'_post_{i}_{j}',p,(.14,.14,2.66 if wall else .8),teal,root,c)
    if opened:
        strip('threshold',-.74,.74,.126,.08,graphite)
        if wall: strip('open_door_header',-.8,.8,2.62,.18,teal)
def furnished(key, root, c):
    def b(n,p,d,m,bevel=.024):return box(n,p,d,m,root,c,bevel)
    if key=='common':
        # Keep all four cardinal routes open; furnished corner seating and table.
        b('sofa_base',(-2.3,1.65,.34),(1.35,.82,.36),wood)
        b('sofa_seat',(-2.3,1.65,.57),(1.32,.80,.18),sage,.08)
        b('sofa_back',(-2.3,2.0,.84),(1.39,.16,.63),sage,.07)
        for x in [-2.94,-1.66]: b('sofa_arm',(x,1.63,.74),(.17,.78,.34),sage,.05)
        b('coffee_table',(-2.1,1.02,.54),(.80,.56,.09),wood,.045)
        for x in [-2.38,-1.82]: b('coffee_table_leg',(x,1.02,.32),(.09,.09,.38),graphite)
        b('sideboard',(2.38,1.7,.53),(1.25,.52,.80),wood)
        b('sideboard_counter',(2.38,1.7,.95),(1.33,.58,.07),ceramic)
        b('sideboard_handle',(2.38,1.40,.71),(.42,.05,.06),teal)
        b('accent_rug',(-2.1,1.38,.135),(1.72,1.16,.02),orange,.008)
    elif key=='garage':
        b('work_surface',(-.85,1.74,.88),(2.75,.62,.09),wood)
        for x in [-2.12,.42]: b('station_leg',(x,1.74,.47),(.09,.48,.73),teal)
        for i in range(3):
            x=1.32+i*.57;b('storage_bin',(x,1.78,.36),(.48,.54,.46),graphite)
            b('bin_label',(x,1.48,.43),(.32,.025,.08),orange)
        b('garage_beam',(0,-2.64,2.74),(4.7,.23,.32),teal)
        for x in [-2.24,2.24]:b('garage_jamb',(x,-2.64,1.46),(.31,.23,2.69),ceramic)
        for i in range(4):b('parked_open_door_panel',(0,-2.43,2.48+i*.10),(4.14,.16,.08),teal)
        b('marked_work_mat',(0,-1.25,.135),(2.05,1.11,.02),graphite,.008)
    elif key=='garden':
        for j,y in enumerate([-1.44,1.44]):
            for i,x in enumerate([-1.95,-.35,1.25]):
                b(f'planter_{j}_{i}',(x,y,.41),(1.12,1.05,.54),terracotta)
                b(f'soil_{j}_{i}',(x,y,.68),(1.02,.94,.035),soil,.006)
                for k in range(4):
                    dx=(-.22 if k%2==0 else .22)
                    dy=(-.19 if k<2 else .19)
                    for h in range(3):
                        ang=h*2.094+k*.49
                        o=leaf(f'plant_{j}_{i}_{k}_{h}',(x+dx+.06*math.cos(ang),y+dy+.06*math.sin(ang),.81),(.075,.16,.048),green[(k+h)%2],root,c)
                        o.rotation_euler=(.40*math.cos(ang),.4*math.sin(ang),ang)
        # Open garden trellis, perimeter walkways.
        for x in [-2.96,2.96]:
            for y in [-2.42,2.42]:b('trellis_upright',(x,y,1.34),(.11,.11,2.40),teal)
        for i,x in enumerate([-2.96,-1.48,0,1.48,2.96]):b('trellis_batten',(x,0,2.55),(.08,4.95,.08),teal)
    elif key=='maintenance':
        b('counter',(0,1.74,.91),(4.8,.73,.09),wood)
        for x in [-2.28,0,2.28]:b('counter_leg',(x,1.74,.48),(.12,.58,.76),teal)
        for x in [-2,0,2]:
            b('utility_cabinet',(x,1.99,1.73),(1.45,.45,.68),ceramic)
            b('cabinet_pull',(x,1.74,1.60),(.38,.055,.06),graphite)
        for i in range(3):b('sorting_tray',(-1.7+i*.72,1.65,1.02),(.53,.40,.13),orange)
        b('equipment_stand',(2.49,-1.09,.48),(.89,1.02,.69),teal)
        b('equipment_stand_top',(2.49,-1.09,.86),(.91,1.04,.09),wood)
    elif key=='dock':
        for x in [-2.65,2.65]:
            for y in [-1.96,1.96]:
                b('dock_bollard',(x,y,.42),(.24,.24,.58),graphite,.035)
                b('dock_bollard_head',(x,y,.72),(.43,.28,.09),teal,.025)
        for y in [-1.45,1.45]:
            b('dock_storage',(2.24,y,.36),(1.06,.74,.46),ceramic)
            b('dock_storage_lid',(2.24,y,.60),(1.12,.78,.08),wood)
        for x in [-.75,.0,.75]:b('front_landing_mark',(x,2.23,.132),(.37,.13,.016),orange,.004)

for module in manifest['modules']:
    key=module['id']; c=group('Module - '+key)
    root=empty(module['root'],blender(module['origin']),c)
    box('visual_base',(0,0,-.45),(7.0,5.8,.72),teal,root,c,.14)
    box('perimeter_deck',(0,0,-.10),(7.32,6.12,.22),ceramic,root,c,.06)
    box('subfloor',(0,0,.025),(7.28,6.08,.17),graphite,root,c,.035)
    for i in range(25):
        x=-3.48+i*.29
        box('floor_board_%02d'%i,(x,0,.10),(.282,6.06,.05),plank[(i*7)%6],root,c,.005)
    ports={a['id'] for a in module['anchors']}
    for side in ['south','north','east','west']:
        edge_segments(root,c,side,side in ports,key not in ('garden','dock') and not (key=='garage' and side=='south'))
    for anchor in module['anchors']:
        empty(anchor['node'],blender(anchor['position']),c,root)
        # A small visual transition panel covers the floorboard/deck seam.
        # The starter's original door threshold sits inside its deck edge:
        # the common south panel reaches toward it without altering that .blend.
        pos=Vector(blender(anchor['position']))
        outward=Vector(blender(anchor['normal']))
        extension=.37 if key=='common' and anchor['id']=='south' else 0
        span=.28+extension
        pos+=outward*((extension-.28)/2)
        pos.z=.105
        dims=(span,1.48,.04) if abs(outward.x)>0 else (1.48,span,.04)
        box('landing_'+anchor['id'],pos,dims,wood,root,c,.002)
    furnished(key,root,c)
s['asset_notes']='Metric cutaway scenery family separate from unchanged starter. Local module roots and named port anchors exported independently; no real marine engineering, physical validation, item ownership or collision simulation.'
bpy.ops.object.select_all(action='DESELECT')
# Set a useful authoring viewport view if the source is opened interactively.
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            region=area.spaces.active.region_3d
            region.view_location=Vector((4,6,.3))
            region.view_distance=28
            region.view_rotation=Vector((8,-12,16)).to_track_quat('Z','Y')
bpy.ops.wm.save_as_mainfile(filepath=str(output.resolve()))
