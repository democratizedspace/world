"""Original World energy-family prototypes. Blender 4.3.2, meter scale, no gameplay."""
import bpy, math, sys
from pathlib import Path
from mathutils import Vector
assert bpy.app.version == (4,3,2)
family, out_name = sys.argv[sys.argv.index('--')+1:]
out=Path(out_name).resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene;s.unit_settings.system='METRIC';s.unit_settings.scale_length=1
def coll(n):
 c=bpy.data.collections.new(n);s.collection.children.link(c);return c
art=coll('01 Runtime geometry'); markers=coll('02 Export anchors'); proxy=coll('90 Collision reference (excluded)'); stage=coll('99 Studio (excluded)')
def move(o,c):
 for p in list(o.users_collection):p.objects.unlink(o)
 c.objects.link(o)
def mat(n,c,r=.5,m=0,e=0):
 x=bpy.data.materials.new(n);x.diffuse_color=(*c,1);x.use_nodes=True
 p=x.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=r;p.inputs['Metallic'].default_value=m
 if e:p.inputs['Emission Color'].default_value=(*c,1);p.inputs['Emission Strength'].default_value=e
 return x
teal=mat('Petrol blue recycled aluminium',(.033,.16,.18),.37,.45)
dark=mat('Graphite powdercoat',(.025,.04,.044),.53,.2)
white=mat('Warm ceramic composite',(.72,.76,.68),.46)
rubber=mat('Soft rubber',(.075,.095,.09),.87)
metal=mat('Brushed aluminium',(.47,.55,.55),.35,.72)
blue=mat('Photovoltaic midnight blue',(.014,.045,.12),.24,.42)
trace=mat('Cell collector silver',(.41,.58,.65),.35,.65)
cyan=mat('Quiet status indicator',(.08,.48,.51),.35,0,1.2)
amber=mat('Ochre safety accent',(.64,.28,.065),.65)
floor=mat('Studio backdrop',(.08,.13,.15),.8)
def root(n,c=markers):
 o=bpy.data.objects.new(n,None);c.objects.link(o);o.empty_display_size=.018;return o
r=root(family+'-root')
def box(n,p,d,m,bevel=.003,c=art,parent=r,rotation=None):
 bpy.ops.mesh.primitive_cube_add(size=1,location=p);o=bpy.context.object;o.name=n;o.dimensions=d;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if rotation:o.rotation_euler=rotation
 if m:o.data.materials.append(m)
 if bevel:
  b=o.modifiers.new('Manufactured edge radius','BEVEL');b.width=bevel;b.segments=2
  o.modifiers.new('Surface normals','WEIGHTED_NORMAL')
 move(o,c);o.parent=parent;return o
def cylinder(n,p,rad,depth,m,rotation=None,c=art,parent=r):
 bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=rad,depth=depth,location=p);o=bpy.context.object;o.name=n
 if rotation:o.rotation_euler=rotation
 o.data.materials.append(m);move(o,c);o.parent=parent
 b=o.modifiers.new('Edge radius','BEVEL');b.width=min(.0015,rad*.2);b.segments=2;o.modifiers.new('Surface normals','WEIGHTED_NORMAL');return o
def anchor(n,loc):
 o=root(n);o.parent=r;o.location=loc;return o
def collider(n,p,d):
 o=box(n,p,d,None,0,proxy,None);o.display_type='WIRE';o.hide_render=True;return o
def line(n,a,b,width,depth,m):
 a,b=Vector(a),Vector(b);o=box(n,(a+b)/2,(width,depth,(b-a).length),m,min(width,depth)*.15)
 o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler();return o
def label(n,string,loc,size,m,rotation=(math.pi/2,0,0)):
 cu=bpy.data.curves.new(n,'FONT');cu.body=string;cu.align_x='CENTER';cu.size=size;cu.extrude=0
 o=bpy.data.objects.new(n,cu);art.objects.link(o);o.parent=r;o.location=loc;o.rotation_euler=rotation;cu.materials.append(m)
 bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.convert(target='MESH');return o
if family=='wall-outlet':
 # Wall plane y=0; face toward -Y, center at origin.
 box('Recessed mounting plate',(0,-.004,0),(.078,.008,.128),white,.004)
 box('Inset face surround',(0,-.009,0),(.056,.014,.098),teal,.005)
 for z in [-.026,.026]:
  box('Ceramic socket face',(0,-.017,z),(.044,.008,.043),white,.003)
  for x in [-.008,.008]:box('Socket shadow aperture',(x,-.0214,z+.004),(.004,.0008,.012),dark,.0004)
  cylinder('Socket ground shadow',(0,-.0215,z-.012),.0035,.0008,dark,(math.pi/2,0,0))
 cylinder('Flush status indicator',(0,-.0175,.047),.002,.001,cyan,(math.pi/2,0,0))
 anchor('wall-attachment',(0,0,0));anchor('socket-upper-visual',(0,-.022,.026));anchor('socket-lower-visual',(0,-.022,-.026))
 collider('static-wall-fixture-proxy',(0,-.011,0),(.078,.022,.128))
 box('Studio wall',(0,.025,0),(.34,.05,.34),floor,.0,stage,None)
 focus=(0,-.01,0);camera=(.18,-.41,.15);scale=.20;lamp=.35
elif family=='battery-pack-200wh':
 box('Impact resistant body',(0,0,.087),(.215,.145,.154),teal,.013)
 box('Graphite base',(0,0,.014),(.22,.15,.028),dark,.007)
 box('Top cap',(0,0,.163),(.22,.15,.018),dark,.005)
 for x in [-.079,.079]:
  for y in [-.05,.05]:box('Anti-slip foot',(x,y,.003),(.035,.028,.006),rubber,.002)
 for x in [-.095,.095]:
  box('Handle mount',(x,0,.181),(.022,.05,.027),metal,.004)
 box('Carry handle',(0,0,.202),(.18,.027,.022),rubber,.007)
 box('Front display recess',(0,-.075,.115),(.093,.004,.034),dark,.003)
 label('Capacity mark','200 Wh',(0,-.078,.112),.018,white)
 for i in range(4):box('Charge status segment',(-.03+i*.02,-.077,.099),(.014,.001,.004),cyan,.0005)
 for x in [-.071,.071]:box('Protective terminal cap',(x,-.020,.184),(.032,.032,.023),amber,.004)
 for j in range(7):box('Side cooling flute',(.107,-.045+j*.015,.075),(.003,.007,.061),dark,.001)
 label('Body mark','STORAGE',(0,-.073,.056),.013,white)
 anchor('floor-contact',(0,0,0));anchor('carry-handle',(0,0,.213));anchor('visual-connection-zone',(0,-.02,.195))
 collider('dynamic-body-proxy',(0,-.0015,.107),(.221,.154,.214))
 box('Studio ground',(0,0,-.008),(.8,.8,.016),floor,0,stage,None)
 focus=(0,0,.11);camera=(.40,-.63,.39);scale=.36;lamp=.6
elif family=='portable-solar-panel':
 # Two foldable leaves deployed side by side, tilted on visual support legs.
 tilt=math.radians(58)
 def plane(x,y,z):
  return Vector((x,y*math.cos(tilt)-z*math.sin(tilt),.045+y*math.sin(tilt)+z*math.cos(tilt)))
 def flat(n,x,y,z,d,m,b=.002):
  return box(n,plane(x,y,z),d,m,b,rotation=(tilt,0,0))
 def combine(objects,name):
  bpy.ops.object.select_all(action='DESELECT')
  for o in objects:o.select_set(True)
  bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();bpy.context.object.name=name
 for side in [-1,1]:
  cells=[];ribbons=[]
  cx=.31*side
  flat('Foldable leaf backing',cx,.38,-.008,(.60,.76,.032),dark,.008)
  flat('Solar frame',cx,.38,.013,(.594,.752,.018),metal,.004)
  flat('Solar laminate',cx,.38,.025,(.559,.708,.006),blue,.001)
  for i in range(4):
   for j in range(6):
    xx=cx-.206+i*.137;yy=.095+j*.114
    cells.append(flat('Monocrystalline cell',xx,yy,.03,(.128,.105,.004),blue,0))
    for dx in [-.035,0,.035]:
     ribbons.append(flat('Cell collector ribbon',xx+dx,yy,.033,(.0016,.098,.001),trace,0))
  side_name='left' if side<0 else 'right'
  combine(cells,side_name+' photovoltaic cell array');combine(ribbons,side_name+' collector ribbon array')
  # two colored corner guards per leaf
  for x in [cx-.286,cx+.286]:
   for y in [.013,.746]:flat('Corner protector',x,y,.023,(.022,.035,.026),rubber,.004)
  a=plane(cx,.65,-.035);b=(cx,.65,0.017)
  line('Rear folding support',a,b,.027,.024,teal)
  box('Support foot',b,(.064,.065,.034),rubber,.004)
  f=plane(cx,.015,-.024);box('Front foot',(f.x,f.y,.017),(.065,.055,.034),rubber,.005)
 for y in [.13,.63]:flat('Covered folding hinge',0,y,-.01,(.035,.075,.026),rubber,.005)
 flat('Transport grip',0,.755,-.032,(.18,.034,.04),teal,.008)
 anchor('floor-contact',(0,0,0));anchor('visual-hinge-axis',(0,.20,.35));anchor('visual-grip',(0,.42,.69))
 collider('dynamic-deployed-bounds-proxy',(0,.325,.365),(1.24,.73,.73))
 box('Studio ground',(0,.1,-.012),(3,3,.024),floor,0,stage,None)
 focus=(0,.18,.32);camera=(1.65,-2.2,1.8);scale=1.75;lamp=2.5
else:raise ValueError(family)
for n,delta,power,color in [('Key',(-1,-1.5,2),5,(1,.83,.64)),('Fill',(1.4,-.5,1),3,(.64,.82,1)),('Rim',(.2,1,1.7),4,(.9,1,1))]:
 d=bpy.data.lights.new(n,'AREA');d.energy=power*lamp**2*35;d.shape='DISK';d.size=lamp
 o=bpy.data.objects.new(n,d);stage.objects.link(o);o.location=Vector(focus)+Vector(delta)*lamp;o.rotation_euler=(Vector(focus)-o.location).to_track_quat('-Z','Y').to_euler()
d=bpy.data.cameras.new('Studio inspection lens');o=bpy.data.objects.new('Studio inspection camera',d);stage.objects.link(o);o.location=camera;o.rotation_euler=(Vector(focus)-o.location).to_track_quat('-Z','Y').to_euler();d.type='ORTHO';d.ortho_scale=scale;d.clip_start=.001;s.camera=o
s.world=bpy.data.worlds.new('Studio ambient');s.world.use_nodes=True;s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.19,.23,.28,1);s.world.node_tree.nodes.get('Background').inputs[1].default_value=.5
s.render.engine='CYCLES';s.cycles.samples=40;s.cycles.use_denoising=False;s.render.resolution_x=1000;s.render.resolution_y=800;s.render.resolution_percentage=100;s.render.image_settings.file_format='PNG';s.view_settings.view_transform='AgX'
s['asset_family']=family;s['asset_scope']='Original visual prototype only; no wiring or electrical implementation. Metric with named pivot and nonexport collider.'
bpy.ops.object.select_all(action='DESELECT')
for o in list(art.objects)+list(markers.objects):o.select_set(True)
bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=str(out/(family+'.blend')),compress=True)
s.render.filepath=str(out/(family+'-studio.png'));bpy.ops.render.render(write_still=True)
