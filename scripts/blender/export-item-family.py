"""Local cold exporter for physical item-family scaffolding; never saves the Blender source."""
import bpy
import hashlib
import json
import math
import os
from pathlib import Path
import struct
import sys
import tempfile


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def descendant_of(obj, root):
    parent = obj.parent
    while parent is not None:
        if parent == root:
            return True
        parent = parent.parent
    return False


def guard_unused_uv(meshes):
    # Same evaluated scalar-PBR boundary as the migrated starter, without a
    # blanket omission or arbitrary material-count requirement.
    depsgraph = bpy.context.evaluated_depsgraph_get()
    materials = set()
    for obj in meshes:
        # Object-linked slot overrides are not necessarily represented by
        # mesh.materials. Check both effective slots and mesh data on the
        # original and evaluated object before declaring UVs unused.
        for version in (obj, obj.evaluated_get(depsgraph)):
            for material in list(version.data.materials) + [slot.material for slot in version.material_slots]:
                require(material is not None, "Explicit scalar PBR material required")
                materials.add(material)
    require(materials, "No material evidence")
    for material in materials:
        tree = material.node_tree
        require(tree is not None and sorted(node.type for node in tree.nodes) ==
                ['BSDF_PRINCIPLED', 'OUTPUT_MATERIAL'],
                f"UV omission unsafe: {material.name}")
        links = list(tree.links)
        require(len(links) == 1 and links[0].from_node.type == 'BSDF_PRINCIPLED'
                and links[0].from_socket.name == 'BSDF'
                and links[0].to_node.type == 'OUTPUT_MATERIAL'
                and links[0].to_socket.name == 'Surface',
                f"UV omission unsafe: {material.name}")


def contains_texture(value):
    if isinstance(value, dict):
        return any(key.lower().endswith('texture') or contains_texture(child)
                   for key, child in value.items())
    return isinstance(value, list) and any(contains_texture(child) for child in value)


def verify_glb(file, names, omit):
    data = file.read_bytes()
    require(len(data) >= 28, 'GLB truncated')
    magic, version, size, json_size, json_type = struct.unpack_from('<4sIIII', data)
    require((magic, version, size, json_type) == (b'glTF', 2, len(data), 0x4E4F534A),
            'Invalid GLB')
    doc = json.loads(data[20:20 + json_size])
    emitted = [node.get('name') for node in doc['nodes']]
    require(len(emitted) == len(names) and set(emitted) == names,
            'Unexpected or missing exported nodes')
    require(not doc.get('cameras') and 'KHR_lights_punctual' not in doc.get('extensionsUsed', []),
            'Presentation objects leaked')
    require(not any('uri' in resource for resource in doc.get('buffers', []) + doc.get('images', [])),
            'External GLB resource')
    if omit:
        require(not (doc.get('images') or doc.get('textures') or contains_texture(doc.get('materials', []))
                     or any(name.startswith('TEXCOORD_') for mesh in doc['meshes']
                            for primitive in mesh['primitives'] for name in primitive['attributes'])),
                'UV omission unsafe: unexpected UV or texture in GLB')


def main():
    require(bpy.app.version == (5, 2, 2), 'Expected Blender 5.2.2')
    manifest_path, variant_id, output_name = sys.argv[sys.argv.index('--') + 1:]
    manifest_path = Path(manifest_path).resolve()
    manifest = json.loads(manifest_path.read_text())
    require(manifest['schemaVersion'] == 1, 'Unknown schema')
    root_dir = manifest_path.parents[2]
    source = (root_dir / manifest['source']['path']).resolve()
    require(source == Path(bpy.data.filepath).resolve() and source.is_file()
            and source == root_dir / 'assets' / 'blender' / (manifest['assetId'] + '.blend'),
            'Exact hydrated asset source required')
    require(digest(source) == manifest['source']['sha256'], 'Source hash mismatch')
    require(not bpy.data.libraries, 'Linked libraries are outside this scaffold')
    require(bpy.context.scene.unit_settings.system == 'METRIC'
            and bpy.context.scene.unit_settings.scale_length == 1, 'Expected meter source units')
    settings = manifest['export']
    require(settings['blenderVersion'] == '5.2.2', 'Manifest pin mismatch')
    require(settings['exporter']['path'] == 'scripts/blender/export-item-family.py'
            and digest(Path(__file__).resolve()) == settings['exporter']['sha256'],
            'Exporter hash mismatch')
    variants = [v for v in manifest['geometry']['variants'] if v['id'] == variant_id]
    require(len(variants) == 1, 'Unknown or duplicate variant')
    variant = variants[0]
    policy = settings.get('uvPolicy', 'retain')
    require(policy in {'retain', 'omit-unused'}, 'Unknown UV policy')
    runtime = bpy.data.collections[settings['runtimeCollection']]
    anchors = bpy.data.collections[settings['anchorCollection']]
    require(runtime != anchors and not runtime.children and not anchors.children,
            'Explicit flat export collections required')
    meshes = list(runtime.objects)
    markers = list(anchors.objects)
    require(meshes and all(obj.type == 'MESH' for obj in meshes), 'Runtime mesh collection required')
    require(markers and all(obj.type == 'EMPTY' for obj in markers), 'Anchor markers required')
    root = bpy.data.objects[settings['root']]
    bpy.context.view_layer.update()
    require(root in markers and root.parent is None and all(
        abs(root.matrix_world[i][j] - (1 if i == j else 0)) < 1e-9
        for i in range(4) for j in range(4)), 'Exact identity root required')
    intended = meshes + markers
    require(len(set(intended)) == len(intended)
            and all(obj == root or descendant_of(obj, root) for obj in intended),
            'Export hierarchy must descend from root')
    require(all(obj == root or obj.parent in intended for obj in intended),
            'Excluded intermediate parent would leak into runtime')
    require(all(bpy.data.objects.get(a['name']) in markers for a in variant['anchors']),
            'Missing declared marker')
    # Optional pose may rotate only an existing named anchor, never execute a
    # script or mutate the source. Local quaternion is Blender WXYZ.
    posed = set()
    for pose in variant.get('sourcePose', []):
        marker = bpy.data.objects.get(pose['anchor'])
        require(marker in markers and marker != root and pose['anchor'] in
                [a['name'] for a in variant['anchors']], 'Pose marker not declared')
        q = pose['quaternionWxyz']
        require(marker.name not in posed and len(q) == 4
                and all(type(v) in {int, float} and math.isfinite(v) for v in q)
                and abs(math.hypot(*q) - 1) < 1e-6, 'Invalid or duplicate pose quaternion')
        posed.add(marker.name)
        marker.rotation_mode = 'QUATERNION'
        marker.rotation_quaternion = q
    if policy == 'omit-unused':
        require(not manifest['provenance']['textureSources'], 'Declared textures require UV retention')
        guard_unused_uv(meshes)
        require(not any(image.type not in {'RENDER_RESULT', 'COMPOSITING'} for image in bpy.data.images),
                'UV omission unsafe: source contains images')
    else:
        # Packed images can be retained; external/linked resources require a
        # separately qualified source-specific workflow rather than guessing.
        declared = {row['name']: row['sha256'] for row in manifest['provenance']['textureSources']}
        actual = {}
        for image in bpy.data.images:
            if image.type in {'RENDER_RESULT', 'COMPOSITING'}:
                continue
            require(image.packed_file is not None, 'Pack texture source before cold export')
            actual[image.name] = hashlib.sha256(bytes(image.packed_file.data)).hexdigest()
        require(actual == declared, 'Packed texture provenance mismatch')
    bpy.ops.object.select_all(action='DESELECT')
    for obj in intended:
        require(not obj.hide_get() and not obj.hide_select, 'Export object unavailable')
        obj.select_set(True)
    require(set(bpy.context.selected_objects) == set(intended), 'Selection mismatch')
    output = Path(output_name).resolve()
    require(output.suffix == '.glb' and output.parent.is_dir() and not output.exists(),
            'Use a fresh GLB output path')
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        staged = Path(tmp) / 'candidate.glb'
        # The exporter can embed material/mesh names; stable staged basename
        # deliberately identical between independently cold invocations.
        result = bpy.ops.export_scene.gltf(filepath=str(staged), export_format='GLB',
                                           use_selection=True, export_apply=True,
                                           export_texcoords=policy == 'retain')
        require(result == {'FINISHED'} and staged.is_file(), 'Item-family export failed')
        verify_glb(staged, {obj.name for obj in intended}, policy == 'omit-unused')
        # Atomic no-overwrite install; failed validation leaves no usable GLB.
        os.link(staged, output)


main()
