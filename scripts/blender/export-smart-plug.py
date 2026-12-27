"""Cold adapter for the exact maintainer-authored smart plug; never save or replace it."""
import bpy
import hashlib
import json
import math
import os
from pathlib import Path
import struct
import sys
import tempfile
from mathutils import Matrix, Vector

SOURCE_SHA = 'c99f82041cbac4c5a599baf7b7108b2cf36de480f8b9de1fac0580134deb1060'
RUNTIME = 'Smart plug runtime geometry'
ANCHORS = 'Smart plug runtime anchors'
ROOT = 'smart-plug-root'
ART = {
    'Housing_shell': 'Housing_WarmPolymer',
    'Plug_prongs': 'Prongs_Nickel',
    'Power_button': 'Button_Slate',
    'Status_LED': 'LED_Cyan',
}


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def mesh_signature(obj):
    # Preserve every source vertex, polygon index, and used material index.
    return (tuple(tuple(v.co) for v in obj.data.vertices),
            tuple((tuple(p.vertices), p.material_index) for p in obj.data.polygons))


def scalar_material(material):
    tree = material.node_tree
    require(tree is not None and sorted(n.type for n in tree.nodes) ==
            ['BSDF_PRINCIPLED', 'OUTPUT_MATERIAL'], 'Unexpected smart-plug material graph')
    links = list(tree.links)
    require(len(links) == 1 and links[0].from_node.type == 'BSDF_PRINCIPLED'
            and links[0].from_socket.name == 'BSDF'
            and links[0].to_node.type == 'OUTPUT_MATERIAL'
            and links[0].to_socket.name == 'Surface', 'Unexpected smart-plug material link')


def has_texture(value):
    if isinstance(value, dict):
        return any(k.lower().endswith('texture') or has_texture(v) for k, v in value.items())
    return isinstance(value, list) and any(has_texture(x) for x in value)


def main():
    require(bpy.app.version == (5, 2, 2), 'Expected Blender 5.2.2')
    manifest_name, variant, output_name = sys.argv[sys.argv.index('--') + 1:]
    manifest_path = Path(manifest_name).resolve()
    root_dir = manifest_path.parents[2]
    manifest = json.loads(manifest_path.read_text())
    source = (root_dir / manifest['source']['path']).resolve()
    require(manifest['assetId'] == 'smart-plug' and manifest['schemaVersion'] == 1
            and source == root_dir / 'assets/blender/smart-plug.blend'
            and source == Path(bpy.data.filepath).resolve()
            and source.stat().st_size == 124313 and sha(source) == SOURCE_SHA
            and manifest['source']['sha256'] == SOURCE_SHA, 'Exact original smart plug required')
    settings = manifest['export']
    require(settings == {'blenderVersion': '5.2.2',
                         'exporter': {'path': 'scripts/blender/export-smart-plug.py',
                                      'sha256': sha(Path(__file__).resolve())},
                         'runtimeCollection': RUNTIME, 'anchorCollection': ANCHORS,
                         'root': ROOT, 'uvPolicy': 'omit-unused'}, 'Exact adapter settings required')
    require(variant in {'mounted', 'loose'} and len([v for v in manifest['geometry']['variants']
                                                    if v['id'] == variant]) == 1,
            'Invalid smart-plug variant')
    require(not manifest['provenance']['textureSources'] and not bpy.data.libraries
            and not any(i.type not in {'RENDER_RESULT', 'COMPOSITING'} for i in bpy.data.images),
            'Original smart plug is scalar-only and self-contained')
    scene = bpy.context.scene
    require(scene.unit_settings.system == 'METRIC' and scene.unit_settings.scale_length == 1,
            'Original meter scale required')
    require(set(o.name for o in scene.objects) == set(ART) | {'Light', 'Camera', 'Outlet_mount', 'COLLISION_Housing'},
            'Unexpected original smart-plug scene objects')
    require(len(bpy.data.collections) == 1 and bpy.data.collections.get('Collection') is not None,
            'Unexpected original smart-plug collection')
    original = bpy.data.collections['Collection']
    require(not original.children and set(original.objects) == set(scene.objects), 'Original collection mismatch')
    require(bpy.data.objects['Light'].type == 'LIGHT' and bpy.data.objects['Camera'].type == 'CAMERA',
            'Unexpected presentation objects')
    collider = bpy.data.objects['COLLISION_Housing']
    require(collider.type == 'MESH' and collider.hide_render and collider.hide_get(),
            'Original collision reference must remain excluded')
    marker = bpy.data.objects['Outlet_mount']
    require(marker.type == 'EMPTY' and marker.parent is None and
            (marker.matrix_world.translation - Vector((-.008, .003, 0))).length < 1e-7,
            'Original attachment marker mismatch')
    old_anchor = marker.matrix_world.translation.copy()
    objects = [bpy.data.objects[n] for n in ART]
    signatures = {}
    for obj in objects:
        require(obj.type == 'MESH' and obj.parent is None and not obj.modifiers
                and not obj.hide_get() and not obj.hide_select and obj.matrix_world == Matrix.Identity(4),
                'Unexpected original art object transform or modifier')
        require(len(obj.material_slots) == (2 if obj.name == 'Housing_shell' else 1)
                and obj.material_slots[0].material.name == ART[obj.name]
                and all(slot.link == 'DATA' for slot in obj.material_slots)
                and all(p.material_index == 0 for p in obj.data.polygons),
                'Unexpected original material assignment')
        if obj.name == 'Housing_shell':
            require(obj.material_slots[1].material is None, 'Original second housing slot must be unused and empty')
        scalar_material(obj.material_slots[0].material)
        signatures[obj.name] = mesh_signature(obj)
    # The source has an unused null slot. Removing it in memory does not change
    # vertices, polygon assignment or appearance; never save the original file.
    bpy.data.objects['Housing_shell'].data.materials.pop(index=1)
    turn = Matrix.Rotation(math.pi / 2, 4, 'X')  # front faces -Y (glTF +Z)
    if variant == 'mounted':
        translation = -(turn @ old_anchor)
    else:
        # Rest on a broad housing side, not the prongs. Center the floor pivot
        # beneath the housing and derive its floor plane from actual vertices.
        shell = bpy.data.objects['Housing_shell']; points = [turn @ v.co for v in shell.data.vertices]
        all_points = [turn @ v.co for o in objects for v in o.data.vertices]
        translation = Vector((-(min(p.x for p in points)+max(p.x for p in points))/2,
                              -(min(p.y for p in points)+max(p.y for p in points))/2,
                              -min(p.z for p in all_points)))
        floor = min(p.z for p in all_points)
        require(sum(abs(p.z-floor) < 1e-6 for p in points) >= 3,
                'Loose pose must contact the housing side, not the prongs')
    transform = Matrix.Translation(translation) @ turn
    runtime = bpy.data.collections.new(RUNTIME); scene.collection.children.link(runtime)
    anchors = bpy.data.collections.new(ANCHORS); scene.collection.children.link(anchors)
    root = bpy.data.objects.new(ROOT, None); anchors.objects.link(root)
    for obj in objects:
        original.objects.unlink(obj); runtime.objects.link(obj); obj.parent = root; obj.matrix_world = transform
        require(mesh_signature(obj) == signatures[obj.name], 'Original mesh or material assignment changed')
    original.objects.unlink(marker); anchors.objects.link(marker); marker.parent = root
    marker.matrix_world = Matrix.Translation(transform @ old_anchor)
    markers = [root, marker]
    if variant == 'loose':
        floor_marker = bpy.data.objects.new('Floor_contact', None); anchors.objects.link(floor_marker)
        floor_marker.parent = root; markers.append(floor_marker)
    bpy.context.view_layer.update()
    require(root.matrix_world == Matrix.Identity(4), 'Runtime root must be identity')
    if variant == 'mounted':
        require(marker.matrix_world.translation.length < 1e-7, 'Mounted source anchor must align to root')
    intended = objects + markers
    bpy.ops.object.select_all(action='DESELECT')
    for obj in intended:
        obj.select_set(True)
    require(set(bpy.context.selected_objects) == set(intended), 'Unexpected object selection')
    output = Path(output_name).resolve()
    require(output.suffix == '.glb' and output.parent.is_dir() and not output.exists(), 'Fresh output required')
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        candidate = Path(tmp) / 'candidate.glb'
        result = bpy.ops.export_scene.gltf(filepath=str(candidate), export_format='GLB', use_selection=True,
                                           export_apply=True, export_texcoords=False)
        require(result == {'FINISHED'} and candidate.is_file(), 'Smart-plug export failed')
        data = candidate.read_bytes(); require(len(data) >= 28, 'Invalid GLB')
        magic, version, total, length, kind = struct.unpack_from('<4sIIII', data)
        require((magic, version, total, kind) == (b'glTF', 2, len(data), 0x4E4F534A), 'Invalid GLB header')
        doc = json.loads(data[20:20+length]); names = [n.get('name') for n in doc['nodes']]
        require(len(names) == len(intended) and set(names) == {o.name for o in intended}, 'Unexpected GLB nodes')
        require(not doc.get('cameras') and 'KHR_lights_punctual' not in doc.get('extensionsUsed', []),
                'Presentation objects leaked into runtime')
        require(not doc.get('images') and not doc.get('textures') and not has_texture(doc.get('materials', []))
                and not any('uri' in b for b in doc.get('buffers', []))
                and not any(a.startswith('TEXCOORD_') for m in doc['meshes'] for p in m['primitives'] for a in p['attributes']),
                'Unexpected UV or texture export')
        require(sha(source) == SOURCE_SHA, 'Original source bytes changed')
        os.link(candidate, output)


main()
