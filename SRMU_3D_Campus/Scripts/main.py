"""Build the scene from scratch (safe to re-run).
  blender -b -P Scripts/main.py -- --render
or with the bpy module:  python Scripts/main.py --render"""
import sys, math, logging
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from mathutils import Vector, Matrix
import geo, campus_layout, entrance_gate, export
ROOT = Path(__file__).resolve().parents[1]
logging.basicConfig(level=logging.INFO, format="%(message)s"); log = logging.getLogger("srmu")
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.unit_settings.system = "METRIC"
campus_layout.build(); entrance_gate.build()
loc, rz = campus_layout.gate_transform()
T = Matrix.Translation(loc) @ Matrix.Rotation(rz,4,"Z")
bpy.context.view_layer.update()
for o in geo.collection("Main_Gate").objects: o.matrix_world = T @ o.matrix_world
bpy.context.view_layer.update()
sun = bpy.data.lights.new("Sun","SUN"); sun.energy = 3.2; sun.angle = 0.02
so = geo.obj("Sun",sun,"Lighting"); so.rotation_euler = (math.radians(45),0,math.radians(25))
w = bpy.data.worlds.new("Sky"); sc.world = w; w.use_nodes = True
bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.45,0.62,0.85,1); bg.inputs[1].default_value = 0.7
def cam(name, pos, target, lens=35, ortho=None):
    c = bpy.data.cameras.new(name); c.lens = lens; c.clip_end = 5000
    if ortho: c.type = "ORTHO"; c.ortho_scale = ortho
    o = geo.obj(name,c,"Cameras"); o.location = pos
    o.rotation_euler = (Vector(target)-Vector(pos)).to_track_quat("-Z","Y").to_euler()
    return o
cx, cy = campus_layout.ov(340,540)
shots = [
 (cam("Cam_TopDown_Plan",(cx,cy,900),(cx,cy+0.001,0),ortho=720), "Aerial_View/top_down_plan.png", (1100,1400)),
 (cam("Cam_Aerial_Oblique",(cx+330,cy-690,500),(cx,cy-60,0),lens=42), "Aerial_View/aerial_oblique.png", (1400,950)),
 (cam("Cam_Gate_Front",T @ Vector((-4,-30,1.7)),T @ Vector((-4,0,4.3)),lens=33), "Entrance_View/gate_front.png", (1400,700)),
 (cam("Cam_Gate_Angled",T @ Vector((13,-23,2.2)),T @ Vector((-3,0,3.8)),lens=33), "Entrance_View/gate_angled.png", (1400,850)),
]
(ROOT/"Blender_Project").mkdir(exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Blender_Project"/"SRMU_Campus.blend"))
log.info("objects: %d", len(sc.objects))
g,f = export.export(ROOT); log.info("exported %s %s", g, f)
if "--render" in sys.argv:
    sc.render.engine = "CYCLES"; sc.cycles.samples = 24; sc.cycles.use_denoising = True
    sc.view_settings.view_transform = "Standard"; sc.view_settings.exposure = -0.2
    for c,path,(rx,ry) in shots:
        sc.camera = c; sc.render.resolution_x, sc.render.resolution_y = rx, ry
        sc.render.filepath = str(ROOT/"Previews"/path); bpy.ops.render.render(write_still=True); log.info("rendered %s", path)
