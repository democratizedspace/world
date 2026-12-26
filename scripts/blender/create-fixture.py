"""Generate an original, deliberately small asset to qualify the pipeline."""
import bpy
from pathlib import Path
import sys

if bpy.app.version != (5, 2, 2):
    raise RuntimeError("Expected Blender 5.2.2 for the initial round-trip fixture")

target = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
target.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

def material(name, color, metallic, roughness):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = roughness
    return m

deck = material("Deck", (0.22, 0.38, 0.34), 0.15, 0.64)
frame = material("Frame", (0.62, 0.68, 0.72), 0.75, 0.32)
bpy.ops.object.empty_add(type='PLAIN_AXES', location=(0, 0, 0))
root = bpy.context.object
root.name = "FixtureRoot"
root["world_asset_id"] = "pipeline-fixture"

def box(name, size, location, mat):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    o = bpy.context.object
    o.name = name
    o.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(mat)
    o.parent = root

box("DeckPanel", (2, 1, 0.2), (0, 0, 0.1), deck)
box("Support", (0.2, 0.2, 0.6), (-0.65, 0, 0.5), frame)
box("SupportRight", (0.2, 0.2, 0.6), (0.65, 0, 0.5), frame)
bpy.ops.wm.save_as_mainfile(filepath=str(target))
