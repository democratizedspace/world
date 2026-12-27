"""Original World module design. Run Blender 4.3.2 background --python generate_homestead.py."""
import bpy, math
from mathutils import Vector
from pathlib import Path
out = Path(__file__).resolve().parent
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
for c in list(bpy.data.collections):
    if c.name == 'Collection': bpy.data.collections.remove(c)
s=bpy.context.scene
s.unit_settings.system='METRIC'; s.unit_settings.length_unit='METERS'; s.unit_settings.scale_length=1
def collection(name):
    c=bpy.data.collections.new(name); s.collection.children.link(c); return c
shell=collection('01 Room shell'); floor=collection('02 Floor and floating platform')
bed=collection('03 Bed'); desk=collection('04 Desk'); monitor=collection('05 Monitor')
nuc=collection('06 NUC mini computer'); peripherals=collection('07 Keyboard and mouse')
door=collection('08 Door and open wall'); lights=collection('09 Interior lighting')
plants=collection('10 Planters and studio details'); render=collection('90 Presentation (not exported)')
def mat(name,color,rough=.5,metal=0,em=0):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
    b=m.node_tree.nodes.get('Principled BSDF'); b.inputs['Base Color'].default_value=(*color,1)
    b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if em: b.inputs['Emission Color'].default_value=(*color,1); b.inputs['Emission Strength'].default_value=em
    return m
white=mat('Warm ceramic composite',(.72,.76,.68),.46); teal=mat('Petrol blue recycled aluminium',(.033,.16,.18),.37,.45)
dark=mat('Graphite powdercoat',(.025,.04,.044),.53,.2); rubber=mat('Soft rubber',(.075,.095,.09),.87)
wood=mat('Honey bamboo',(.58,.32,.13),.56); plank=[mat('Bamboo floor %02d'%i,(.43+i*.017,.25+i*.012,.112+i*.005),.68) for i in range(6)]
sheet=mat('Undyed cotton',(.86,.79,.65),.88); quilt=mat('Sage woven quilt',(.18,.36,.27),.94); orange=mat('Ochre accent textile',(.64,.28,.065),.9)
screen=mat('Dark display glass',(.017,.045,.058),.23,.2); cyan=mat('Screen active',(.08,.48,.51),.35,0,1.5)
warm=mat('Warm-white LED',(.95,.79,.51),.38,0,2.0); leaves=[mat('Leaf olive',(.09,.26,.07),.78),mat('Leaf spring',(.20,.42,.09),.7)]
pot=mat('Terracotta',(.44,.16,.07),.83); earth=mat('Soil',(.073,.044,.024),.95)
glass=mat('Sea-blue window glass',(.14,.42,.47),.28,.25)
water=mat('Presentation ocean',(.028,.18,.24),.28,.12)
def move(o,c):
    for q in list(o.users_collection): q.objects.unlink(o)
    c.objects.link(o)
def box(name,loc,size,m,c,bevel=.025,rot=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc); o=bpy.context.object
    o.name=name; o.dimensions=size; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.rotation_euler.z=rot; o.data.materials.append(m); move(o,c)
    if bevel:
        mod=o.modifiers.new('Rounded manufactured edges','BEVEL'); mod.width=bevel;mod.segments=3
        o.modifiers.new('Surface normals','WEIGHTED_NORMAL')
    return o
def cyl(name,loc,r,depth,m,c,vertices=32):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=r,depth=depth,location=loc);o=bpy.context.object
    o.name=name;o.data.materials.append(m);move(o,c)
    b=o.modifiers.new('Rim bevel','BEVEL');b.width=min(.02,r/6);b.segments=2
    o.modifiers.new('Weighted normals','WEIGHTED_NORMAL');return o
def ell(name,loc,scale,m,c):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,location=loc);o=bpy.context.object
    o.name=name;o.scale=scale;o.data.materials.append(m);move(o,c)
    for f in o.data.polygons:f.use_smooth=True
    return o
# Module occupied interior x[-3.2,3.2], y[-2.5,2.5]; walkable floor z=0.12.
box('Buoyant base visual', (0,0,-.45),(7.0,5.8,.72),teal,floor,.22)
box('Perimeter deck',(0,0,-.10),(7.32,6.12,.22),white,floor,.08)
box('Interior subfloor',(0,0,.025),(6.58,5.24,.17),dark,floor,.045)
for i in range(24):
    x=-3.20+i*.278
    box('Floor board %02d'%i,(x,0,.10),(.272,5.18,.05),plank[(i*7)%6],floor,.006)
# Back wall interrupted horizontally by a 2.2m daylight window and a full-height open doorway.
box('Back wall lower left',(-1.40,2.57,.62),(3.60,.22,1.0),white,shell,.035)
box('Back wall header', (0,2.57,2.78),(6.58,.22,.38),white,shell,.035)
box('Back wall west pier',(-2.98,2.57,1.81),(.42,.22,1.54),white,shell,.035)
box('Back wall central pier',(.63,2.57,1.52),(.46,.22,2.44),white,shell,.035)
box('Back wall east pier',(2.91,2.57,1.52),(.74,.22,2.44),white,shell,.035)
# Additional sill extends across the window to the pier.
box('Window sill',(-1.22,2.45,1.17),(3.20,.35,.12),wood,shell,.03)
for x in [-2.75,-1.22,.32]:
    box('Window mullion %.2f'%x,(x,2.54,1.95),(.07,.16,1.44),teal,shell,.01)
for z in [1.23,2.64]:
    box('Horizontal window frame %.2f'%z,(-1.22,2.54,z),(3.08,.16,.07),teal,shell,.01)
# Window intentionally open in game starter: clear daylight aperture, no transmission assets.
box('West wall base',(-3.23,0,.47),(.19,5.12,.76),white,shell,.03)
box('West wall upper beam',(-3.23,0,2.81),(.19,5.12,.33),white,shell,.03)
for y in [-2.45,.25,2.45]:
    box('West structural upright %.2f'%y,(-3.23,y,1.59),(.23,.23,2.54),teal,shell,.045)
box('West bed privacy panel',(-3.24,1.28,1.59),(.18,2.1,1.75),white,shell,.035)
for y in [-2.45,2.45]:
    box('East cutaway upright %.2f'%y,(3.23,y,1.46),(.19,.19,2.7),teal,door,.03)
box('Open facade header',(-.01,-2.45,2.81),(6.67,.23,.26),teal,door,.035)
# Door opening is 1.65m wide and remains clear. Editable panel parked open against adjacent pier.
for x in [.92,2.50]:box('Door jamb %.2f'%x,(x,2.47,1.35),(.1,.31,2.43),teal,door,.02)
box('Door lintel',(1.71,2.47,2.57),(1.68,.31,.11),teal,door,.02)
box('Threshold',(1.71,2.53,.18),(1.58,.32,.08),dark,door,.012)
box('Sliding door leaf parked open',(2.95,2.76,1.39),(.63,.10,2.35),teal,door,.03)
box('Door recessed grip',(2.78,2.69,1.4),(.05,.045,.30),dark,door,.01)
# Bed (single 1.18x2.10 m), separated from central spawning/traffic zone.
box('Bed platform',(-2.47,.66,.37),(1.25,2.20,.32),wood,bed,.075)
for x in [-2.98,-1.96]:
    for y in [-.23,1.55]:box('Bed leg', (x,y,.22),(.13,.14,.2),dark,bed,.02)
box('Mattress',(-2.47,.66,.65),(1.19,2.12,.26),sheet,bed,.12)
box('Headboard',(-2.47,1.79,.77),(1.25,.12,1.18),teal,bed,.06)
box('Pillow',(-2.47,1.36,.86),(.86,.49,.16),sheet,bed,.08)
box('Quilt',(-2.47,.20,.81),(1.16,1.22,.12),quilt,bed,.085)
box('Quilt folded foot band',(-2.47,-.26,.89),(1.15,.27,.055),orange,bed,.027)
for j in range(5):box('Quilt stitch band',(-2.47,-.22+j*.20,.881),(1.1,.012,.006),sheet,bed,.002)
# Desk near the east wall, with computer oriented toward interior (-x).
box('Desk top',(2.30,.55,.87),(.85,1.73,.085),wood,desk,.04)
for x in [1.96,2.62]:
    for y in [-.19,1.29]:box('Desk leg',(x,y,.48),(.08,.08,.72),teal,desk,.015)
box('Desk underframe',(2.30,.55,.72),(.72,1.6,.06),teal,desk,.018)
box('Monitor base',(2.50,.68,.948),(.34,.42,.05),dark,monitor,.04)
box('Monitor stand',(2.54,.68,1.18),(.07,.12,.43),dark,monitor,.018)
box('Monitor 24in body',(2.52,.68,1.42),(.09,.60,.36),dark,monitor,.025)
box('Monitor screen',(2.466,.68,1.42),(.009,.55,.31),screen,monitor,.008)
for z,w in [(1.51,.35),(1.46,.29),(1.41,.38),(1.32,.19)]:
    box('Screen abstract UI line',(2.459,.67,z),(.004,w,.013),cyan,monitor,.002)
box('NUC enclosure',(2.55,1.13,.986),(.20,.20,.105),dark,nuc,.025)
box('NUC top plate',(2.55,1.13,1.044),(.185,.185,.018),teal,nuc,.012)
for i in range(5):box('NUC vent %d'%i,(2.55,1.07+i*.025,1.056),(.105,.009,.005),dark,nuc,.002)
box('NUC status LED',(2.442,1.13,1.012),(.006,.011,.011),cyan,nuc,.003)
box('Keyboard base',(2.07,.56,.938),(.18,.43,.024),dark,peripherals,.009)
for row in range(5):
    for col in range(12):
        box('Key %02d-%02d'%(row,col),(2.00+row*.031,.38+col*.032,.957),(.025,.027,.012),sheet,peripherals,.003)
ell('Mouse',(2.065,.91,.953),(.065,.039,.025),dark,peripherals)
box('Mouse wheel',(2.065,.91,.979),(.025,.008,.008),rubber,peripherals,.003)
# Main open rectangle x[-1.75,1.75], y[-2.35,2.30] intentionally clear.
# Compact planter tucked against west wall away from bed and access.
def plant(name,x,y,z,r):
    cyl(name+' ceramic vessel',(x,y,z+.12),r,.24,pot,plants)
    cyl(name+' soil',(x,y,z+.24),r*.87,.02,earth,plants)
    for i in range(7):
        a=i*2.399; L=.12+.035*(i%3);o=ell(name+' leaf %d'%i,(x+math.cos(a)*r*.43,y+math.sin(a)*r*.43,z+.34+L),(.047,.024,L),leaves[i%2],plants)
        o.rotation_euler=(.45*math.sin(a),.45*math.cos(a),a)
        start=Vector((x,y,z+.241)); end=Vector((o.location.x,o.location.y,z+.35))
        stem=cyl(name+' stem %d'%i,(start+end)/2,.008,(end-start).length,leaves[0],plants,12)
        stem.rotation_euler=(end-start).to_track_quat('Z','Y').to_euler()
plant('Floor planter',-2.82,-1.89,.13,.20)
plant('Desk planter',2.61,-.13,.913,.088)
# Lighting mesh exports as self-emissive materials; analytical helpers stay in .blend scene.
for x in [-2.2,.0,2.2]:box('Wall wash strip',(x,2.43,2.74),(1.03,.10,.048),warm,lights,.014)
def area(name,loc,target,power,color,size,c):
    d=bpy.data.lights.new(name,'AREA'); d.energy=power; d.color=color;d.shape='DISK';d.size=size
    o=bpy.data.objects.new(name,d);c.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
area('Soft interior fill',(0,0,3.4),(0,0,0),200,(1,.82,.62),4.0,lights)
area('Sunlit front softbox',(3,-5,7),(0,0,.8),1600,(1,.83,.65),6.0,render)
area('Cool daylight',(-4,4,6),(0,0,.8),1400,(.55,.79,1),5.0,render)
# Presentation elements never included in engine GLB.
box('Ocean studio stage',(0,0,-.91),(2000,2000,.06),water,render,.0)
camd=bpy.data.cameras.new('Cutaway lens');cam=bpy.data.objects.new('Cutaway preview',camd);render.objects.link(cam)
cam.location=(8,-13,12);cam.rotation_euler=(Vector((0,0,.7))-cam.location).to_track_quat('-Z','Y').to_euler()
camd.type='ORTHO';camd.ortho_scale=11.5;s.camera=cam
s.world.color=(.26,.26,.26);s.render.engine='CYCLES';s.cycles.samples=96;s.cycles.use_denoising=False
s.render.resolution_x=1400;s.render.resolution_y=1050;s.render.resolution_percentage=100
s.view_settings.view_transform='AgX';s.render.image_settings.file_format='PNG'
s['asset_notes']='Original starter environment, metric Z up. Interior x[-3.2,3.2] y[-2.5,2.5]. Clear central spawn corridor x[-1.75,1.75]. Presentation collection excluded from GLB. Visual-only floating base—not marine engineering.'
bpy.ops.object.select_all(action='DESELECT')
for c in [shell,floor,bed,desk,monitor,nuc,peripherals,door,lights,plants]:
    for o in c.objects:
        if o.type=='MESH':o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(out/'floating_homestead.glb'),export_format='GLB',use_selection=True,export_apply=True)
bpy.ops.object.select_all(action='DESELECT')
s.render.filepath=str(out/'floating_homestead_preview.png')
bpy.ops.wm.save_as_mainfile(filepath=str(out/'floating_homestead.blend'))
bpy.ops.render.render(write_still=True)
