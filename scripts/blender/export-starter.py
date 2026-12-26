"""Cold-export the authored starter module; presentation geometry stays excluded."""
import bpy
import json
import struct
from pathlib import Path
import sys

if bpy.app.version != (5, 2, 2):
    raise RuntimeError("Expected Blender 5.2.2")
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
# Blender 5.2.2's evaluated bevel UVs vary by float32 ULPs across independent
# cold exports on the same official Linux binary. Only this known untextured
# scalar-PBR starter opts out; the editable source retains all UV maps.
# Reject any future texture/attribute/node-group dependency rather than
# silently discarding UVs. Inspect original and evaluated material slots.
depsgraph = bpy.context.evaluated_depsgraph_get()
materials = set()
for obj in bpy.context.selected_objects:
    for candidate in (obj, obj.evaluated_get(depsgraph)):
        # Object-linked slots can override the data-linked mesh's materials.
        # Both are checked, including evaluated slots after modifiers.
        for material in (*candidate.data.materials, *(slot.material for slot in candidate.material_slots)):
            if material is None:
                raise RuntimeError("Starter requires explicit scalar PBR materials")
            materials.add(material)
for material in materials:
    tree = material.node_tree
    if tree is None or sorted(node.type for node in tree.nodes) != ['BSDF_PRINCIPLED', 'OUTPUT_MATERIAL']:
        raise RuntimeError(f"Starter requires only scalar PBR nodes; UV omission unsafe: {material.name}")
    links = list(tree.links)
    if len(links) != 1 or not (
        links[0].from_node.type == 'BSDF_PRINCIPLED' and links[0].from_socket.name == 'BSDF'
        and links[0].to_node.type == 'OUTPUT_MATERIAL' and links[0].to_socket.name == 'Surface'
    ):
        raise RuntimeError(f"Starter requires only scalar PBR links; UV omission unsafe: {material.name}")
if len({material.name for material in materials}) != 21:
    raise RuntimeError("Starter requires exactly 21 scalar PBR materials")

output = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
result = bpy.ops.export_scene.gltf(
    filepath=str(output), export_format='GLB', use_selection=True, export_apply=True,
    export_texcoords=False,
)
if result != {'FINISHED'} or output.stat().st_size < 20:
    raise RuntimeError("Starter GLB export failed")
# Fail closed if the exporter produces texture resources/references or UV attributes
# despite the guard and explicit export setting. No usable rejected GLB remains.
try:
    data = output.read_bytes()
    magic, version, size, json_size, json_type = struct.unpack_from('<4sIIII', data)
    if (magic, version, size, json_type) != (b'glTF', 2, len(data), 0x4E4F534A):
        raise RuntimeError("Invalid starter GLB")
    document = json.loads(data[20:20 + json_size])

    def contains_texture(value):
        if isinstance(value, dict):
            return any(key.lower().endswith('texture') or contains_texture(child)
                       for key, child in value.items())
        if isinstance(value, list):
            return any(contains_texture(child) for child in value)
        return False

    if (document.get('textures') or document.get('images')
        or contains_texture(document.get('materials', []))
        or any(name.startswith('TEXCOORD_') for mesh in document['meshes']
               for primitive in mesh['primitives'] for name in primitive['attributes'])):
        raise RuntimeError("Unexpected texture reference or UV attribute in untextured starter export")
except Exception:
    output.unlink(missing_ok=True)
    raise
