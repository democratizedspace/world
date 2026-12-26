"""Cold-export the authored starter module; presentation geometry stays excluded."""
import bpy
from pathlib import Path
import sys

if bpy.app.version != (4, 3, 2):
    raise RuntimeError("Expected Blender 4.3.2")
if not bpy.data.filepath or not Path(bpy.data.filepath).is_file():
    raise RuntimeError("Hydrated Blender source required")
names = [
    '01 Room shell', '02 Floor and floating platform', '03 Bed', '04 Desk',
    '05 Monitor', '06 NUC mini computer', '07 Keyboard and mouse', '08 Door and open wall',
    '09 Interior lighting', '10 Planters and studio details',
]
bpy.ops.object.select_all(action='DESELECT')
for name in names:
    collection = bpy.data.collections[name]
    for obj in collection.objects:
        if obj.type == 'MESH':
            obj.select_set(True)
if len(bpy.context.selected_objects) != 188:
    raise RuntimeError("Unexpected starter mesh count")
if bpy.context.scene.unit_settings.system != 'METRIC' or bpy.context.scene.unit_settings.scale_length != 1:
    raise RuntimeError("Unexpected source unit scale")
output = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
result = bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', use_selection=True, export_apply=True)
if result != {'FINISHED'} or output.stat().st_size < 20:
    raise RuntimeError("Starter GLB export failed")
