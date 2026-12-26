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
# Original rugged portable case; closed and open-empty visual states share one source.
# Source contains no interior equipment or wiring.
r.name='small-solar-enclosure-root'
box('Rugged base bottom',(0,0,.027),(.54,.36,.054),teal,.015)
box('Front wall',(0,-.166,.113),(.54,.028,.174),teal,.012)
box('Rear wall',(0,.166,.113),(.54,.028,.174),teal,.012)
for x in [-.255,.255]:
 box('Side wall',(x,0,.113),(.030,.334,.174),teal,.012)
 for y in [-.122,0,.122]:box('Molded corner reinforcement',(x+math.copysign(.012,x),y,.108),(.018,.038,.17),dark,.004)
# Interior is actually empty, only support surfaces.
box('Empty interior pad',(0,0,.060),(.476,.294,.014),rubber,.005)
for x in [-.245,.245]:box('Interior side lip',(x,0,.185),(.015,.315,.016),dark,.003)
for y in [-.157,.157]:box('Interior sealing lip',(0,y,.185),(.48,.015,.016),dark,.003)
for x in [-.20,.20]:
 for y in [-.12,.12]:box('Ground support foot',(x,y,.008),(.060,.043,.016),dark,.004)
for x in [-.17,.17]:
 box('Front clasp base',(x,-.19,.129),(.043,.025,.075),dark,.006)
 box('Clasp grip',(x,-.206,.142),(.034,.012,.045),metal,.003)
 cylinder('Back hinge barrel',(x,.184,.199),.013,.072,dark,(0,math.pi/2,0))
for x in [-.083,.083]:
 box('Front carry grip support',(x,-.196,.083),(.035,.060,.030),dark,.008)
box('Front carry grip',(0,-.228,.083),(.20,.032,.037),rubber,.008)
lid=anchor('lid-hinge-axis',(0,.178,.199))
# y extends forward from hinge; rotation around X raises the front rim.
box('Molded lid outer plate',(0,-.178,.021),(.552,.368,.043),teal,.014,parent=lid)
box('Lid recessed interior panel',(0,-.178,-.001),(.48,.298,.012),dark,.003,parent=lid)
for x in [-.255,.255]:
 box('Lid side impact ridge',(x,-.178,.042),(.025,.33,.013),dark,.004,parent=lid)
for y in [-.325,-.031]:
 box('Lid transverse ridge',(0,y,.042),(.49,.022,.013),dark,.004,parent=lid)
anchor('floor-contact',(0,0,0));anchor('carry-grip',(0,-.245,.083))
collider('closed-portable-body-proxy',(0,-.0265,.125),(.560,.448,.250))
collider('open-portable-body-proxy',(0,.02,.28),(.560,.55,.56))
box('Studio floor',(0,0,-.01),(1.6,1.6,.02),floor,0,stage,None)
focus=(0,-.015,.16);camera=(.72,-1.15,.85);scale=.76;lamp=1.0
for n,delta,power,color in [('Key',(-1,-1.5,2),5,(1,.83,.64)),('Fill',(1.4,-.5,1),3,(.64,.82,1)),('Rim',(.2,1,1.7),4,(.9,1,1))]:
 d=bpy.data.lights.new(n,'AREA');d.energy=power*lamp**2*35;d.shape='DISK';d.size=lamp
 o=bpy.data.objects.new(n,d);stage.objects.link(o);o.location=Vector(focus)+Vector(delta)*lamp;o.rotation_euler=(Vector(focus)-o.location).to_track_quat('-Z','Y').to_euler()
d=bpy.data.cameras.new('Studio lens');o=bpy.data.objects.new('Studio camera',d);stage.objects.link(o);o.location=camera;o.rotation_euler=(Vector(focus)-o.location).to_track_quat('-Z','Y').to_euler();d.type='ORTHO';d.ortho_scale=scale;d.clip_start=.001;s.camera=o
s.world=bpy.data.worlds.new('Studio ambient');s.world.use_nodes=True;s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.19,.23,.28,1);s.world.node_tree.nodes.get('Background').inputs[1].default_value=.5
s.render.engine='CYCLES';s.cycles.samples=40;s.cycles.use_denoising=False;s.render.resolution_x=1000;s.render.resolution_y=800;s.render.resolution_percentage=100;s.render.image_settings.file_format='PNG';s.view_settings.view_transform='AgX'
s['asset_family']='small-solar-enclosure';s['asset_scope']='Original portable empty visual enclosure; one editable source, two rigid lid states. No electrical engineering, measured waterproofing or fit claim.'
bpy.ops.object.select_all(action='DESELECT')
for ob in list(art.objects)+list(markers.objects):ob.select_set(True)
bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=str(out/'small-solar-enclosure.blend'),compress=True)
for variant in ['closed','open-empty']:
 lid.rotation_euler.x=0 if variant=='closed' else math.radians(-100)
 if variant=='open-empty':
  f=Vector((0,.015,.265));o.location=(.80,-1.22,.94);o.rotation_euler=(f-o.location).to_track_quat('-Z','Y').to_euler();d.ortho_scale=1.10
 s.render.filepath=str(out/('small-solar-enclosure-'+variant+'-studio.png'));bpy.ops.render.render(write_still=True)
