import bpy
def export(root):
    g = str(root/"Exports"/"GLB"/"SRMU_Campus.glb"); f = str(root/"Exports"/"FBX"/"SRMU_Campus.fbx")
    bpy.ops.export_scene.gltf(filepath=g, export_format="GLB", export_cameras=False, export_lights=False, export_apply=True)
    bpy.ops.export_scene.fbx(filepath=f, object_types={"MESH","OTHER","EMPTY"}, apply_scale_options="FBX_SCALE_ALL")
    return g, f
