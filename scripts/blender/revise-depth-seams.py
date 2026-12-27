"""Narrow deterministic seam correction of exact original editable asset revisions.

This edits only the named geometry, preserving original mesh identities, pivots,
materials, anchor geometry, deck boundaries and panel angle. Run with Blender 5.2.2
on original hydrated source; export separately using existing guarded exporters.
"""
import bpy
import hashlib
import sys
from pathlib import Path
from mathutils import Vector
if bpy.app.version != (5, 2, 2): raise RuntimeError('Blender 5.2.2 required')
source, output = Path(bpy.data.filepath), Path(sys.argv[sys.argv.index('--')+1])
expected = {
 'floating_homestead.blend':'889cfd0fadacb8aa34b081b5fe06ca2168aae0d81a500b7dbaec6d0699095457',
 'homestead-module-family.blend':'ce0c97c92932d135e57129ebac2add43d74fbe189d30bdc9b8d97f29ffbe2c89',
 'battery-pack-200wh.blend':'52e3ffaea4ce824a0aad3d3efa8efbbd35579b4322ed2157b97a66f4f2698b33',
 'portable-solar-panel.blend':'ec600b51d11429ac0ec48fcc01e53b995e734e8a736cea217cdf48a3dbb70a5a',
 'small-solar-enclosure.blend':'460a3fa3af793519ca95b40c0fbdb672ca13b517d8a86a9a90e6a5c403d7e0e1',
}
assert source.name in expected and hashlib.sha256(source.read_bytes()).hexdigest() == expected[source.name]
assert not output.exists() and output.resolve()!=source.resolve()
assert not bpy.data.libraries
def mesh(n):
 o=bpy.data.objects[n];assert o.type=='MESH' and len(o.data.vertices)>0;return o
def prefix(n):
 return [o for o in bpy.data.objects if o.type=='MESH' and o.name.startswith(n)]
def resize_axis(o,axis,delta):
 """Symmetric local mesh relief; retain object pivot and transform."""
 vals=[v.co[axis] for v in o.data.vertices];lo,hi=min(vals),max(vals)
 assert hi-lo>abs(delta)
 center=(lo+hi)/2;factor=(hi-lo+delta)/(hi-lo)
 for v in o.data.vertices:v.co[axis]=center+(v.co[axis]-center)*factor
 o.data.update()
def clip_axis_end(o,axis,delta,upper):
 """Move one mesh end only; location/pivot, opposite end and other axes unchanged."""
 vals=[v.co[axis] for v in o.data.vertices];lo,hi=min(vals),max(vals)
 assert hi-lo>abs(delta)
 newlo,newhi=(lo,hi-delta) if upper else (lo+delta,hi)
 for v in o.data.vertices:v.co[axis]=newlo+(v.co[axis]-lo)*(newhi-newlo)/(hi-lo)
 o.data.update()
def notch(board,panel):
 # Apply a narrow planar trim around the landing footprint to the original
 # cube before rounded edge modifiers. Bare structural floor remains at the
 # original finished datum. Each board stays a named editable solid.
 # Coordinates are local to the same module root.
 bo=board.location;po=panel.location;bd=board.dimensions.copy();pd=panel.dimensions.copy()
 if abs(bo.x-po.x)>=bd.x/2+pd.x/2+.002 or abs(bo.y-po.y)>=bd.y/2+pd.y/2+.002:return
 bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,0))
 cut=bpy.context.object;cut.parent=board.parent;cut.location=(po.x,po.y,bo.z)
 cut.dimensions=(pd.x+.004,pd.y+.004,.5)
 cut.data.materials.append(board.data.materials[0])
 bpy.ops.object.select_all(action='DESELECT');cut.select_set(True);bpy.context.view_layer.objects.active=cut
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 bpy.context.view_layer.update()
 bpy.context.view_layer.objects.active=board;board.select_set(True);cut.select_set(False)
 mod=board.modifiers.new('Landing perimeter seam trim','BOOLEAN');mod.operation='DIFFERENCE';mod.solver='EXACT';mod.object=cut
 bpy.ops.object.modifier_move_to_index(modifier=mod.name,index=0)
 bpy.ops.object.modifier_apply(modifier=mod.name)
 bpy.data.objects.remove(cut,do_unlink=True)
 assert len(board.data.vertices)>=8

if source.name=='floating_homestead.blend':
 # Give the header and mullions distinct inset/reveal layers behind the wall
 # skin. Narrow joins physically seat inside each support instead of sharing
 # exposed coplanar faces.
 mesh('Back wall header').location.y+=.006
 resize_axis(mesh('Back wall west pier'),1,-.012)
 for o in prefix('Window mullion '):resize_axis(o,1,-.020)
 resize_axis(mesh('Door lintel'),0,-.012);resize_axis(mesh('Door lintel'),1,-.012)
 resize_axis(mesh('Desk underframe'),0,-.012)
 # Keep approved facade header exact footprint, uprights' centerline and
 # floor bounds; shorten upper ends to seat 15mm inside the header bevel.
 for n in ('West structural upright -2.45','East cutaway upright -2.45'):
  o=mesh(n);top=max(v.co.z for v in o.data.vertices)+o.location.z
  clip_axis_end(o,2,top-2.695,True)
elif source.name=='homestead-module-family.blend':
 for panel in [o for o in bpy.data.objects if o.type=='MESH' and '_landing_' in o.name and o.parent is not None and o.parent.name.endswith('_root')]:
  boards=[o for o in panel.parent.children if o.type=='MESH' and '_floor_board_' in o.name]
  for board in boards:notch(board,panel)
  side=panel.name.rsplit('_',1)[1]
  if side in ('west','east'):
   threshold=bpy.data.objects.get(panel.parent.name.removesuffix('_root')+'_'+side+'_threshold')
   if threshold:resize_axis(threshold,1,-.012)
 # The garage beam and jambs meet in the depth direction; a 6mm reveal on
 # the beam skin retains the approved silhouette and physical jamb width.
 resize_axis(mesh('garage_garage_beam'),1,-.012)
elif source.name=='battery-pack-200wh.blend':
 clip_axis_end(mesh('Graphite base'),2,.004,False)
elif source.name=='portable-solar-panel.blend':
 for side in ('Left','Right'):resize_axis(mesh(side+' rear diagonal compression brace'),0,-.008)
 for o in prefix('Corner protector'):resize_axis(o,0,-.004)
elif source.name=='small-solar-enclosure.blend':
 bottom=mesh('Rugged base bottom');clip_axis_end(bottom,2,.004,False)
 resize_axis(bottom,0,-.012);resize_axis(bottom,1,-.012)
else:raise RuntimeError('Unrecognized source')
bpy.ops.object.select_all(action='DESELECT')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(output.resolve()))
assert output.is_file()
