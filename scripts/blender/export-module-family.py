"""Cold-export the independently rooted scalar-only module family; never modify its source."""
import bpy
import hashlib
import json
import sys
import struct
from pathlib import Path
from mathutils import Vector

def require(ok,msg):
    if not ok: raise RuntimeError(msg)
def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
def contains_texture(value):
    if isinstance(value,dict):
        return any(k.lower().endswith('texture') or contains_texture(v) for k,v in value.items())
    return isinstance(value,list) and any(contains_texture(v) for v in value)
def guard_unused_uv(meshes):
    depsgraph=bpy.context.evaluated_depsgraph_get(); mats=set()
    for obj in meshes:
        for variant in (obj,obj.evaluated_get(depsgraph)):
            for mat in [*variant.data.materials,*(slot.material for slot in variant.material_slots)]:
                require(mat is not None,'Explicit scalar material required')
                mats.add(mat)
    require(mats,'No scalar material evidence')
    for mat in mats:
        require(mat.node_tree is not None and sorted(n.type for n in mat.node_tree.nodes)==['BSDF_PRINCIPLED','OUTPUT_MATERIAL'],'UV omission unsafe: '+mat.name)
        links=list(mat.node_tree.links)
        require(len(links)==1 and links[0].from_node.type=='BSDF_PRINCIPLED' and links[0].from_socket.name=='BSDF' and links[0].to_node.type=='OUTPUT_MATERIAL' and links[0].to_socket.name=='Surface','UV omission unsafe: '+mat.name)
    require(not any(i.type not in {'RENDER_RESULT','COMPOSITING'} for i in bpy.data.images),'UV omission unsafe: image present')

require(bpy.app.version==(5,2,2),'Expected Blender 5.2.2')
manifest_path,outdir=map(Path,sys.argv[sys.argv.index('--')+1:])
manifest_path=manifest_path.resolve()
m=json.loads(manifest_path.read_text())
root_dir=manifest_path.parents[2]
source=(root_dir/m['source']).resolve()
require(source==Path(bpy.data.filepath).resolve() and digest(source)==m['sourceSha256'],'Exact hydrated source required')
require(digest(Path(__file__).resolve())==m['exporterSha256'],'Exporter identity mismatch')
require(digest(root_dir/m['generator'])==m['generatorSha256'],'Generator identity mismatch')
require(m['blenderVersion']=='5.2.2' and m['exportTexcoords'] is False and not bpy.data.libraries,'Export contract mismatch')
require(bpy.context.scene.unit_settings.system=='METRIC' and bpy.context.scene.unit_settings.scale_length==1,'Metric source required')
outdir=outdir.resolve();require(outdir.is_dir() and not any(outdir.iterdir()),'Fresh export directory required')
for module in m['modules']:
    key=module['id'];objects=list(bpy.data.collections['Module - '+key].objects)
    root=bpy.data.objects[module['root']]
    require(root in objects and root.type=='EMPTY' and root.parent is None and all(abs(root.matrix_world[i][j]-(1 if i==j else 0))<1e-8 for i in range(3) for j in range(3)), 'Expected untranslated-axis root')
    markers={a['node'] for a in module['anchors']}
    meshes=[o for o in objects if o.type=='MESH']
    require(len(meshes)>0 and {o.name for o in objects if o.type=='EMPTY'}==markers|{root.name} and all(o==root or o.parent==root for o in objects),'Unexpected hierarchy')
    # Export in module-local coordinates; authoring source remains arranged in world space.
    original=root.location.copy()
    expected=Vector((module['origin'][0],-module['origin'][2],module['origin'][1]))
    require((original-expected).length<1e-6,'Module origin mismatch')
    root.location=(0,0,0)
    bpy.context.view_layer.update()
    guard_unused_uv(meshes)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects: obj.select_set(True)
    require(set(bpy.context.selected_objects)==set(objects),'Selection mismatch')
    output=outdir/Path(module['runtime']).name
    try:
        result=bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',use_selection=True,export_apply=True,export_texcoords=False)
        require(result=={'FINISHED'} and output.is_file(),'Export failed')
        data=output.read_bytes()
        magic,ver,size,jsonsize,jtype=struct.unpack_from('<4sIIII',data)
        require((magic,ver,size,jtype)==(b'glTF',2,len(data),0x4E4F534A),'GLB invalid')
        doc=json.loads(data[20:20+jsonsize])
        require({n['name'] for n in doc['nodes']}=={o.name for o in objects} and len(doc['nodes'])==len(objects),'Unexpected exported nodes')
        require(not(doc.get('textures') or doc.get('images') or doc.get('cameras') or contains_texture(doc.get('materials',[])) or 'KHR_lights_punctual' in doc.get('extensionsUsed',[]) or any('uri' in b for b in doc.get('buffers',[])) or any(name.startswith('TEXCOORD_') for mesh in doc['meshes'] for p in mesh['primitives'] for name in p['attributes'])),'Unexpected texture, UV or external/presentation data')
    except Exception:
        output.unlink(missing_ok=True)
        raise
    finally:
        root.location=original
        bpy.context.view_layer.update()
