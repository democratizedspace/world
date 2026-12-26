"""Export a hydrated .blend from a separate headless Blender session."""
import bpy
from pathlib import Path
import sys

if bpy.app.version != (5, 2, 2):
    raise RuntimeError("Expected Blender 5.2.2")
output = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
output.parent.mkdir(parents=True, exist_ok=True)
if not bpy.data.filepath or not Path(bpy.data.filepath).is_file():
    raise RuntimeError("A real Blender source file must be loaded")
result = bpy.ops.export_scene.gltf(
    filepath=str(output), export_format='GLB',
    export_yup=True, export_extras=True, export_texcoords=True, export_draco_mesh_compression_enable=False,
    export_animations=True, export_materials='EXPORT',
)
if result != {'FINISHED'} or output.stat().st_size < 20:
    raise RuntimeError("GLB export failed")
