"""Revise the original portable-panel support silhouette, visual game art only.

Run with the exact historical .blend (SHA below) opened in Blender 5.2.2.
The original panel leaves, photovoltaic art, hinge, grip, and named anchors
are retained unchanged. Output a new editable source; never save the input.
"""
import bpy
import hashlib
import math
from pathlib import Path
import sys
from mathutils import Vector

assert bpy.app.version == (5, 2, 2)
source = Path(bpy.data.filepath).resolve()
assert hashlib.sha256(source.read_bytes()).hexdigest() == '5ecf5e67b1f11d8c51df1ed335d5815e88d026f9574cfb5ec3b7628327f6c4fe'
out = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
assert out.suffix == '.blend' and out != source and not out.exists()
art = bpy.data.collections['01 Runtime geometry']
proxy = bpy.data.collections['90 Collision reference (excluded)']
root = bpy.data.objects['portable-solar-panel-root']
metal = bpy.data.materials['Brushed aluminium']
teal = bpy.data.materials['Petrol blue recycled aluminium']
dark = bpy.data.materials['Graphite powdercoat']
rubber = bpy.data.materials['Soft rubber']

old_names = {'Rear folding support', 'Rear folding support.001', 'Support foot',
             'Support foot.001', 'Front foot', 'Front foot.001'}
assert old_names <= {o.name for o in art.objects}
for name in old_names:
    bpy.data.objects.remove(bpy.data.objects[name], do_unlink=True)

def box(name, p, dims, material, bevel=.002):
    bpy.ops.mesh.primitive_cube_add(size=1, location=p)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    art.objects.link(obj)
    obj.parent = root
    obj.data.materials.append(material)
    if bevel:
        m = obj.modifiers.new('Manufactured edge radius', 'BEVEL')
        m.width = bevel
        m.segments = 2
        obj.modifiers.new('Surface normals', 'WEIGHTED_NORMAL')
    return obj

def extrusion(name, a, b, width, material=metal):
    """Decorative four-groove section; not a real structural profile spec."""
    a,b = Vector(a),Vector(b)
    # A shallow recessed channel on each face gives the visual vocabulary of
    # slotted aluminium. No attachment, strength or safety rating is implied.
    h=width/2; g=width*.14; d=width*.15
    section=[(-h,-h),(-g,-h),(-g,-h+d),(g,-h+d),(g,-h),(h,-h),
             (h,-g),(h-d,-g),(h-d,g),(h,g),(h,h),(g,h),(g,h-d),
             (-g,h-d),(-g,h),(-h,h),(-h,g),(-h+d,g),(-h+d,-g),(-h,-g)]
    n=len(section); ell=(b-a).length/2
    verts=[(x,y,z) for z in (-ell,ell) for x,y in section]
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    mesh=bpy.data.meshes.new(name+' mesh');mesh.from_pydata(verts,[],faces);mesh.update()
    obj=bpy.data.objects.new(name,mesh);art.objects.link(obj);obj.parent=root
    obj.location=(a+b)/2;obj.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    mesh.materials.append(material)
    bevel=obj.modifiers.new('Profile edge highlights','BEVEL');bevel.width=width*.025;bevel.segments=1
    obj.modifiers.new('Surface normals','WEIGHTED_NORMAL')
    return obj

def joint(name, a,b, dims):
    a,b=Vector(a),Vector(b)
    obj=box(name,(a+b)/2,dims,teal,.003)
    obj.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    return obj

def plane(x,y,z):
    # Exact authored 58-degree deployment transform. Do not alter panel pose.
    t=math.radians(58)
    return Vector((x,y*math.cos(t)-z*math.sin(t),.045+y*math.sin(t)+z*math.cos(t)))

# Triangulated sides. Each follows one panel leaf from the lower mounting
# point to the upper mounting point, then down to a joined footprint.
xs=(-.485,.485)
front_y=.078; rear_y=.645; rail_z=.047
for side,x in zip(('Left','Right'),xs):
    front=Vector((x,front_y,rail_z)); rear=Vector((x,rear_y,rail_z))
    lower=plane(x,.058,-.047); upper=plane(x,.65,-.047)
    extrusion(side+' longitudinal base rail',front,rear,.046)
    extrusion(side+' inclined panel chord',lower,upper,.040)
    extrusion(side+' rear diagonal compression brace',upper,rear,.046)
    # Lower foot and rail end connect the short space from panel chord to base.
    joint(side+' lower pivot bracket',front,lower,(.075,.047,.075))
    joint(side+' upper pivot bracket',plane(x,.636,-.029),plane(x,.675,-.051),(.063,.047,.080))
    joint(side+' rear base bracket',rear,rear.lerp(upper,.10),(.068,.052,.072))
    # Distinct replaceable anti-slip shoes; bottom plane is z=0.
    for label,y in (('front',front_y),('rear',rear_y)):
        box(side+' '+label+' rubber deck shoe',(x,y,.012),(.083,.084,.024),rubber,.004)
        box(side+' '+label+' rail end cap',(x,y+(-.021 if label=='front' else .021),rail_z),(.050,.009,.044),dark,.001)

front_a=Vector((xs[0],front_y,rail_z));front_b=Vector((xs[1],front_y,rail_z))
rear_a=Vector((xs[0],rear_y,rail_z));rear_b=Vector((xs[1],rear_y,rail_z))
extrusion('Front transverse base rail',front_a,front_b,.040)
extrusion('Rear transverse base rail',rear_a,rear_b,.040)
u_a=plane(xs[0],.65,-.047);u_b=plane(xs[1],.65,-.047)
m_a=rear_a.lerp(u_a,.48);m_b=rear_b.lerp(u_b,.48)
extrusion('Rear transverse tie',m_a,m_b,.036)
# Single diagonal creates a visible triangulated rear plane without crossing
# moving pieces or hiding the leaf hinge behind a monolithic solid cover.
extrusion('Rear lateral diagonal brace',rear_a.lerp(u_a,.16),rear_b.lerp(u_b,.79),.034)
for label,loc in (('Left front',front_a),('Right front',front_b),('Left rear',rear_a),('Right rear',rear_b)):
    box(label+' base corner connector',loc+Vector((0,0,.026)),(.063,.063,.018),teal,.002)

# Excluded conservative collision box matches the new complete footprint.
bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
points=[]
for obj in art.objects:
    evaluated=obj.evaluated_get(dg)
    points.extend(evaluated.matrix_world @ v.co for v in evaluated.data.vertices)
mins=Vector(tuple(min(p[i] for p in points) for i in range(3)))
maxs=Vector(tuple(max(p[i] for p in points) for i in range(3)))
assert abs(mins.z) < 1e-6, mins
lo=mins-Vector((.005,.005,0));hi=maxs+Vector((.005,.005,.005))
collider=proxy.objects['dynamic-deployed-bounds-proxy']
collider.location=(lo+hi)/2;collider.dimensions=hi-lo
bpy.context.scene['asset_scope']='Original visual panel revision; slotted-frame silhouette and conservative bounding proxy only. No engineering certification, folding animation, electrical behavior or gameplay.'
bpy.ops.object.select_all(action='DESELECT')
for obj in list(art.objects)+list(bpy.data.collections['02 Export anchors'].objects):
    obj.select_set(True)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
print('SOLAR_FRAME_EDITABLE',out,hashlib.sha256(out.read_bytes()).hexdigest(), 'blender_bounds',list(mins),list(maxs), 'proxy',list(lo),list(hi))
