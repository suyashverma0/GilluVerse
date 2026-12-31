"""Places an authorised, ready-made statue model (FBX, GLB, GLTF or OBJ) on the platform. It does not create the figure.
  python Scripts/add_gillu_statue.py model.glb [--height 4.0] [--yaw 0] [--no-render] [--out file.blend]
  blender -b --factory-startup -P Scripts/add_gillu_statue.py -- model.glb
Reads SRMU_Campus_Stage3.blend (never written); saves SRMU_Campus_With_Gillu.blend. Safe to re-run."""
import sys, math, argparse
from pathlib import Path
import bpy
from mathutils import Vector, Matrix
ROOT = Path(__file__).resolve().parents[1]
ap = argparse.ArgumentParser()
ap.add_argument("model"); ap.add_argument("--height", type=float, default=4.0, help="metres, estimate")
ap.add_argument("--yaw", type=float, default=0.0, help="degrees, if the model does not face the gate")
ap.add_argument("--no-render", action="store_true")
ap.add_argument("--out", default=str(ROOT/"Blender_Project"/"SRMU_Campus_With_Gillu.blend"))
a = ap.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else sys.argv[1:])
src = Path(a.model).resolve()
loaders = {".fbx":lambda p: bpy.ops.import_scene.fbx(filepath=p), ".glb":lambda p: bpy.ops.import_scene.gltf(filepath=p),
           ".gltf":lambda p: bpy.ops.import_scene.gltf(filepath=p), ".obj":lambda p: bpy.ops.wm.obj_import(filepath=p)}
if not src.is_file() or src.suffix.lower() not in loaders: sys.exit(f"Need an existing FBX, GLB, GLTF or OBJ file, got: {src}")
bpy.ops.wm.open_mainfile(filepath=str(ROOT/"Blender_Project"/"SRMU_Campus_Stage3.blend"))
sc = bpy.context.scene
col = bpy.data.collections.new("GILLU_MASCOT"); sc.collection.children.link(col)
def move(o):
    for c in list(o.users_collection): c.objects.unlink(o)
    col.objects.link(o)
for n in ("Gillu_Platform","Gillu_Statue"):
    for o in list(bpy.data.collections[n].objects): move(o)
before = set(sc.objects)
loaders[src.suffix.lower()](str(src))
new = [o for o in sc.objects if o not in before]
for o in new: move(o)
bpy.context.view_layer.update()
def bounds():
    pts = [o.matrix_world @ Vector(c) for o in new if o.type == "MESH" for c in o.bound_box]
    if not pts: sys.exit("The file contains no mesh.")
    return Vector(map(min, zip(*pts))), Vector(map(max, zip(*pts)))
mount = bpy.data.objects["GILLU_STATUE_MOUNT"]
lo, hi = bounds()
pivot = Vector(((lo.x+hi.x)/2, (lo.y+hi.y)/2, lo.z))
T = (Matrix.Translation(mount.location) @ Matrix.Rotation(mount.rotation_euler.z+math.radians(a.yaw),4,"Z")
     @ Matrix.Scale(a.height/(hi.z-lo.z),4) @ Matrix.Translation(-pivot))
for o in [o for o in new if o.parent not in new]: o.matrix_world = T @ o.matrix_world
bpy.context.view_layer.update()
lo, hi = bounds()
print("PLACED height_m", round(hi.z-lo.z,2), "base_z", round(lo.z,2), "platform_top_z", round(mount.location.z,2))
c = mount.location.copy()
front = Matrix.Rotation(mount.rotation_euler.z,3,"Z") @ Vector((0,-1,0)); side = Vector((-front.y,front.x,0))
def cam(name, offset, target_z, lens):
    d = bpy.data.cameras.new(name); d.lens = lens; d.clip_end = 6000
    o = bpy.data.objects.new(name,d); col.objects.link(o); o.location = Vector((c.x,c.y,0))+offset
    o.rotation_euler = (Vector((c.x,c.y,target_z))-o.location).to_track_quat("-Z","Y").to_euler(); return o
up = lambda z: Vector((0,0,z)); mid = c.z+a.height/2
views = [("front",cam("G_front",front*13+up(3),mid,45)), ("side",cam("G_side",side*13+up(3),mid,45)), ("rear",cam("G_rear",-front*13+up(3),mid,45)),
         ("close",cam("G_close",front*7+side*2+up(c.z+a.height*0.6),c.z+a.height*0.7,60)), ("platform",cam("G_platform",front*10+side*5+up(8),1.5,40)),
         ("environment",cam("G_env",front*30+side*3+up(5),3.5,35))]
bpy.ops.wm.save_as_mainfile(filepath=a.out, compress=True)
print("SAVED", a.out)
if not a.no_render:
    out = ROOT/"Previews"/"Gillu"; out.mkdir(parents=True, exist_ok=True)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 16; sc.cycles.use_denoising = True
    sc.view_settings.view_transform = "Standard"; sc.view_settings.exposure = -0.2
    sc.render.resolution_x, sc.render.resolution_y = 900, 1100
    for n,o in views:
        sc.camera = o; sc.render.filepath = str(out/f"{n}.png"); bpy.ops.render.render(write_still=True); print("RENDERED", n)
