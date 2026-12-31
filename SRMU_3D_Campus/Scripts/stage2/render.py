"""python Scripts/stage2/render.py <name> [name...]   names: aerial overview gate_front gate_angled legal grey gargi admin road"""
import sys
from pathlib import Path
import bpy
ROOT = Path(__file__).resolve().parents[2]
bpy.ops.wm.open_mainfile(filepath=str(ROOT/"Blender_Project"/"SRMU_Campus_Stage2.blend"))
S = dict(aerial=("Cam_Aerial_Oblique","Aerial_View",(1400,950)), overview=("Cam_TopDown_Plan","Aerial_View",(1000,1270)),
 gate_front=("Cam_Gate_Front","Entrance_View",(1400,700)), gate_angled=("Cam_Gate_Angled","Entrance_View",(1300,800)),
 legal=("Cam_legal","Building_Views",(1000,1100)), grey=("Cam_grey","Building_Views",(1200,950)), gargi=("Cam_gargi","Building_Views",(1200,850)),
 admin=("Cam_admin","Building_Views",(1300,800)), road=("Cam_main_road","Building_Views",(1300,800)))
sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.samples = 20; sc.cycles.use_denoising = True
sc.cycles.max_bounces = 4; sc.view_settings.view_transform = "Standard"; sc.view_settings.exposure = -0.2
for n in sys.argv[1:]:
    c,folder,(x,y) = S[n]; sc.camera = bpy.data.objects[c]; sc.render.resolution_x, sc.render.resolution_y = x,y
    sc.render.filepath = str(ROOT/"Previews"/folder/f"stage2_{n}.png"); bpy.ops.render.render(write_still=True); print("DONE",n)
