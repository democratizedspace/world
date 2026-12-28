"""Seat floating maintenance cabinets on an authored, deck-to-header frame.

Preserve the exact original source, all existing furniture dimensions and
positions, materials and module roots; add only independent mounting solids
in the maintenance collection. Blender XYZ is metric (glTF x, -z, y).
"""
import bpy
import hashlib
import sys
from pathlib import Path
from mathutils import Vector

assert bpy.app.version == (5, 2, 2)
source = Path(bpy.data.filepath)
output = Path(sys.argv[sys.argv.index('--') + 1])
assert source.name == 'homestead-module-family.blend'
assert hashlib.sha256(source.read_bytes()).hexdigest() == '57faf55d9d2ffdfcf98f4142a452df97c421336443799d24da2517e0ab7b9ce9'
assert not output.exists() and source.resolve() != output.resolve()
assert not bpy.data.libraries
root = bpy.data.objects['maintenance_root']
collection = bpy.data.collections['Module - maintenance']
teal = bpy.data.materials['Petrol recycled aluminium']
graphite = bpy.data.materials['Graphite powder coat']
cabinets = sorted((o for o in root.children if o.type == 'MESH' and o.name.startswith('maintenance_utility_cabinet')), key=lambda o:o.location.x)
assert len(cabinets) == 3 and [round(o.location.x,4) for o in cabinets] == [-2,0,2]
assert all((o.location-Vector((o.location.x,1.99,1.73))).length < 1e-5 for o in cabinets)

def finish(obj,name,material,bevel):
    obj.name='maintenance_'+name
    for c in list(obj.users_collection):c.objects.unlink(obj)
    collection.objects.link(obj)
    obj.parent=root
    obj.data.materials.append(material)
    # Only visible upright edges receive a single flat chamfer; the long
    # rails and small gussets retain their simple crisp manufactured edges.
    # This preserves the dimensions and seating within the existing draw budget.
    if bevel:
        mod=obj.modifiers.new('Soft manufactured edges','BEVEL')
        mod.width=bevel;mod.segments=1
    obj.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    return obj

def box(name,position,dimensions,material,bevel=.008):
    bpy.ops.mesh.primitive_cube_add(size=1,location=position)
    obj=bpy.context.object;obj.dimensions=dimensions
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(obj,name,material,bevel)

# Four uprights physically penetrate the finished deck by 15mm and the
# existing north header/sill at the rear by ~30mm. They remain forward of
# the runtime infill plane (local Blender Y=2.55).
for i,x in enumerate((-2.70,-.90,.90,2.70)):
    box(f'cabinet_support_upright_{i}',(x,2.44,1.4075),(.14,.18,2.595),teal)
# Two continuous mounting rails span all three cabinet backs. Seated joints
# overlap in volume, not in exposed coplanar faces.
for name,z in (('lower',1.405),('upper',1.971)):
    box(f'cabinet_support_rail_{name}',(0,2.28,z),(5.60,.25,.13 if name=='lower' else .11),teal,bevel=0)
# Two gussets under each cabinet make the support readable even from the
# player's normal head-height. The triangular solids seat into the lower
# rail and the cabinet base; they do not touch the counter or obstruct a
# walkway. Crisp original graphite material, no new texture or rig.
for i,cabinet in enumerate(cabinets):
    for j,dx in enumerate((-.47,.47)):
        x=cabinet.location.x+dx
        cross=[(1.91,1.425),(2.365,1.425),(2.365,1.22)]
        verts=[(side*.035,y-2.14,z-1.325) for side in (-1,1) for y,z in cross]
        faces=[(0,1,2),(3,5,4),(0,3,4,1),(1,4,5,2),(2,5,3,0)]
        mesh=bpy.data.meshes.new(f'Cabinet gusset {i}-{j} mesh')
        mesh.from_pydata(verts,[],faces);mesh.update()
        obj=bpy.data.objects.new(f'cabinet_support_gusset_{i}_{j}',mesh)
        collection.objects.link(obj);obj.location=(x,2.14,1.325)
        finish(obj,f'cabinet_support_gusset_{i}_{j}',graphite,0)
# Recalculate normals for the custom wedges; no original mesh altered.
for o in root.children:
    if 'cabinet_support_gusset_' in o.name:
        import bmesh
        bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(o.data);bm.free()
bpy.ops.object.select_all(action='DESELECT')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(output.resolve()))
assert output.is_file()
