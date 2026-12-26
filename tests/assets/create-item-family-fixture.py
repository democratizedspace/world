"""Synthetic test-only fixture; no DSPACE entity or actual item art."""
import bpy
import hashlib
import sys
from pathlib import Path
assert bpy.app.version==(5,2,2)
output,style=sys.argv[sys.argv.index('--')+1:]
assert style in {'scalar','packed'}
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC';scene.unit_settings.scale_length=1
art=bpy.data.collections.new('Runtime');anchors=bpy.data.collections.new('Anchors');stage=bpy.data.collections.new('Presentation')
for c in [art,anchors,stage]:scene.collection.children.link(c)
root=bpy.data.objects.new('qualification-fixture-root',None);anchors.objects.link(root)
marker=bpy.data.objects.new('floor-contact',None);anchors.objects.link(marker);marker.parent=root
hinge=bpy.data.objects.new('hinge-anchor',None);anchors.objects.link(hinge);hinge.parent=root
m=bpy.data.materials.new('Synthetic scalar PBR');m.use_nodes=True
bsdf=m.node_tree.nodes.get('Principled BSDF');bsdf.inputs['Base Color'].default_value=(.12,.24,.3,1)
if style=='packed':
 image=bpy.data.images.new('Synthetic packed image',width=2,height=2)
 image.pixels[:]=[.1,.3,.6,1.]*4;image.pack()
 node=m.node_tree.nodes.new('ShaderNodeTexImage');node.image=image
 m.node_tree.links.new(node.outputs['Color'],bsdf.inputs['Base Color'])
 print('PACKED_TEXTURE_SHA='+hashlib.sha256(bytes(image.packed_file.data)).hexdigest())
bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,.05));o=bpy.context.object;o.name='Synthetic box';o.dimensions=(.2,.12,.10)
bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m);o.parent=hinge
for c in list(o.users_collection):c.objects.unlink(o)
art.objects.link(o)
bpy.ops.mesh.primitive_cube_add(size=1,location=(3,0,0));p=bpy.context.object;p.name='Synthetic proxy excluded'
for c in list(p.users_collection):c.objects.unlink(p)
stage.objects.link(p)
bpy.ops.wm.save_as_mainfile(filepath=str(Path(output).resolve()))
