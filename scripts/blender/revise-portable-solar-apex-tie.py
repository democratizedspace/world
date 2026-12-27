"""Replace the crossing rear accents with one clean apex tie (visual art only).

Input must be the exact approved v0.4.1 .blend. Preserve other geometry,
anchors and collision metadata. Do not overwrite the input.
"""
import bpy
from mathutils import Matrix, Vector
import hashlib
from pathlib import Path
import sys

assert bpy.app.version == (5, 2, 2)
source = Path(bpy.data.filepath).resolve()
assert hashlib.sha256(source.read_bytes()).hexdigest() == 'b7d749cb33bc5379516de575181afdd0290474e5c0b06b2170a949173c6d7f39'
out = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
assert out.suffix == '.blend' and out != source and not out.exists()
art = bpy.data.collections['01 Runtime geometry']
removed = {'Rear transverse tie', 'Rear lateral diagonal brace'}
assert removed <= {o.name for o in art.objects}
dg = bpy.context.evaluated_depsgraph_get()

def vertices(obj):
    evaluated = obj.evaluated_get(dg)
    return [evaluated.matrix_world @ v.co for v in evaluated.data.vertices]

def bounds(points):
    return tuple(Vector(tuple(fn(v[i] for v in points) for i in range(3))) for fn in (min, max))

original_bounds = bounds([v for obj in art.objects for v in vertices(obj)])
left, right = (bpy.data.objects[f'{side} upper pivot bracket'] for side in ('Left', 'Right'))
left_bounds, right_bounds = bounds(vertices(left)), bounds(vertices(right))
# Seat each end on the inward face of the corresponding existing bracket.
# The slight offset along its rearward axis clears the original center hinge.
# This is fictional visual geometry, not engineering or component dimensions.
a, b = left_bounds[1].x, right_bounds[0].x
yz_mid = (left.location + right.location) / 2
bracket_z = left.matrix_world.to_3x3().col[2].normalized()
bracket_y = left.matrix_world.to_3x3().col[1].normalized()
center = yz_mid + bracket_z * .018
center.x = (a + b) / 2
assert b > a
for name in removed:
    bpy.data.objects.remove(bpy.data.objects[name], do_unlink=True)

# Reuse the exact visual extrusion profile from the existing transverse base
# member, narrowed and shortened to seat on the bracket faces.
template = bpy.data.objects['Front transverse base rail']
tie = template.copy()
tie.data = template.data.copy()
tie.name = 'Rear apex transverse tie'
tie.data.name = tie.name + ' mesh'
art.objects.link(tie)
tie.location = center
tie.rotation_mode = 'QUATERNION'
u, v, w = -bracket_y, bracket_z, Vector((1, 0, 0))
# Ignore tiny roundoff on the bracket's local X-alignment.
u.x = v.x = 0
u.normalize(); v.normalize()
tie.rotation_quaternion = Matrix((u, v, w)).transposed().to_quaternion()
old_len = max(v.co.z for v in tie.data.vertices) - min(v.co.z for v in tie.data.vertices)
for pt in tie.data.vertices:
    pt.co.x *= .85
    pt.co.y *= .85
    pt.co.z *= (b-a) / old_len
tie.data.update()
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
points = vertices(tie)
lo, hi = bounds(points)
assert abs(lo.x-a) < 1e-6 and abs(hi.x-b) < 1e-6
# The tie section is fully within the bracket face (up to numerical epsilon).
for bracket, side in ((left, 0), (right, 1)):
    inv = bracket.matrix_world.inverted()
    near = [inv @ p for p in points if abs(p.x-(a,b)[side]) < .003]
    assert near and all(abs(p.y) < .0235 and abs(p.z) < .040 for p in near)
# A non-overlapping visual clearance from the center folding hinge.
hinge = bpy.data.objects['Covered folding hinge.001']
assert lo.y > bounds(vertices(hinge))[1].y + .001
# Backing and collector art lie in front of the added tie.
normal = bpy.data.objects['Foldable leaf backing'].matrix_world.to_3x3().col[2].normalized()
panel_meshes = [obj for obj in art.objects if obj.name.startswith(('Foldable leaf backing','Solar laminate','Solar frame','left photovoltaic','right photovoltaic','left collector','right collector'))]
assert max(normal.dot(p) for p in points) < min(normal.dot(p) for obj in panel_meshes for p in vertices(obj))
assert all((a-b).length < 1e-6 for a,b in zip(original_bounds, bounds([v for obj in art.objects for v in vertices(obj)])))
bpy.context.scene['asset_scope'] = 'Original visual panel revision; seated apex tie, no crossing rear accents. No engineering certification, folding animation, electrical behavior or gameplay.'
bpy.ops.object.select_all(action='DESELECT')
for obj in list(art.objects) + list(bpy.data.collections['02 Export anchors'].objects):
    obj.select_set(True)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
print('SOLAR_APEX_TIE_EDITABLE', hashlib.sha256(out.read_bytes()).hexdigest(), out.stat().st_size, 'tie_bounds', list(lo), list(hi))
