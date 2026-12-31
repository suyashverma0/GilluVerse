"""SRMU Stage 2: one entry point. Loads Blender_Project/SRMU_Campus.blend (never written), builds
SRMU_Campus_Stage2.blend, FBX/GLB, and optional previews in Previews/Stage2/.
Needs Scripts/*.py, Scripts/stage2/*.py, Images/ and Pillow + numpy in the Python that runs it.
  blender -b --factory-startup -P Scripts/stage2_detailed_reconstruction.py -- --render
  python Scripts/stage2_detailed_reconstruction.py --render            (with the 'bpy' module)
  ... --render-only legal admin   renders chosen views from an existing Stage 2 file"""
import sys, math, runpy, random
from pathlib import Path
SCRIPTS = Path(__file__).resolve().parent; ROOT = SCRIPTS.parent
sys.path[:0] = [str(SCRIPTS/"stage2"), str(SCRIPTS)]
import bpy
from mathutils import Vector
ARGS = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else sys.argv[1:]
STAGE1 = ROOT/"Blender_Project"/"SRMU_Campus.blend"; STAGE2 = ROOT/"Blender_Project"/"SRMU_Campus_Stage2.blend"
VIEWS = dict(gate_front=("Cam_Gate_Front",1400,700), gate_angled=("Cam_Gate_Angled",1300,800), legal=("Cam_legal",1000,1100),
    grey=("Cam_grey",1200,950), gargi=("Cam_gargi",1200,850), admin=("Cam_admin",1300,800), road=("Cam_main_road",1300,800),
    aerial=("Cam_Aerial_Oblique",1400,950), overview=("Cam_TopDown_Plan",1000,1270))

def admin_details(front):
    """Features visible in the Administrative Block photo (…351758.webp). Sizes and positions ESTIMATED."""
    import textures
    from builder import Batch, Wall
    col = "BLD_Administrative_Block"; b = Batch(col); L = front.L; R = random.Random(3)
    m = lambda n: bpy.data.materials["S2_"+n]
    w = Wall(b,(front.p0.x,front.p0.y),((front.p0+front.u*L).x,(front.p0+front.u*L).y),out=(front.n.x,front.n.y))
    a0,a1 = L*0.16, L*0.78; mid = (a0+a1)/2
    w.box(a0,a1,4.8,9.0,0.12,0.2,m("glass"))                       # shaded first-floor gallery
    for u in (a0,mid-0.3,a1-0.6): w.box(u,u+0.6,3.6,12.4,0.2,2.3,m("plaster_yellow"))
    for s,e,d0,d1 in ((a0,mid,1.4,2.4),(mid,a1,2.4,1.4)):          # angled upper fascia
        for z0,z1 in ((8.9,11.7),):
            p = [w.pt(s,z0,d0),w.pt(e,z0,d1),w.pt(e,z1,d1),w.pt(s,z1,d0)]
            b.face(p,m("plaster_yellow"))
            b.face([w.pt(s,z1,d0),w.pt(e,z1,d1),w.pt(e,z1,0.1),w.pt(s,z1,0.1)],m("plaster_yellow"))
            b.face([w.pt(s,z0,0.1),w.pt(e,z0,0.1),w.pt(e,z0,d1),w.pt(s,z0,d0)],m("concrete"))
    w.box(a0+1,a1-1,11.7,12.3,0.0,0.6,m("green_roof_sheet"))
    w.box(L*0.84,L-0.1,9.0,10.3,0.3,0.42,m("letter_white")); w.box(L*0.84,L-0.1,8.75,9.0,0.3,0.43,m("red_panel"))
    # radio mast on the roof
    cu, base = L*0.42, 11.1
    for i in range(12):
        z, h0, h1 = base+i*1.3, 0.7-i*0.045, 0.7-(i+1)*0.045
        for su,sd in ((-1,-1),(1,-1),(1,1),(-1,1)):
            w.box(cu+su*h0-0.04,cu+su*h0+0.04,z,z+1.3,-6+sd*h0-0.04,-6+sd*h0+0.04,m("steel"))
        for s in (-1,1):
            w.box(cu-h0,cu+h0,z,z+0.05,-6+s*h0-0.02,-6+s*h0+0.02,m("steel")); w.box(cu+s*h0-0.02,cu+s*h0+0.02,z,z+0.05,-6-h0,-6+h0,m("steel"))
    # tiered semicircular flower bed beside the porch, and potted plants
    cx, cd = L*0.04, 9.0
    def ring(r,z0,z1,mat,n=14):
        pts = [w.pt(cx+r*math.cos(math.pi*i/n),0,cd+r*math.sin(math.pi*i/n)) for i in range(n+1)]
        b.prism([(p.x,p.y) for p in pts],z0,z1,mat)
    for r,h in ((4.2,0.35),(3.1,0.6),(2.0,0.85)):
        ring(r,0,h,m("stone_cladding")); ring(r-0.3,h,h+0.04,m("grass"))
    b.emit()
    def plant(kind,u,d,z,s):
        p = w.pt(u,z,d); o = bpy.data.objects.new("Admin_Plant",bpy.data.meshes["PROTO_"+kind])
        bpy.data.collections[col].objects.link(o); o.location = p; o.scale = (s,s,s); o.rotation_euler.z = R.uniform(0,6.28)
    for i in range(16):
        a = math.pi*(i+0.5)/16; plant("flower",cx+1.4*math.cos(a),cd+1.4*math.sin(a),0.85,0.55)
    for i in range(7): plant("shrub",L*0.3+i*1.5,6.6,0.0,0.45)
    pots = Batch(col)
    for i in range(7):
        p = Wall(pots,(w.p0.x,w.p0.y),((w.p0+w.u*L).x,(w.p0+w.u*L).y),out=(w.n.x,w.n.y))
        p.box(L*0.3+i*1.5-0.22,L*0.3+i*1.5+0.22,0,0.4,6.38,6.82,m("court_clay"))
    pots.emit()
    for j,t in enumerate(("SHRI RAMSWAROOP","MEMORIAL UNIVERSITY")):
        w.text(t,L*0.92-0.05,9.78-j*0.55,0.5,0.3,L*0.15,m("iron"),col)

def export():
    common = dict(use_visible=True)
    bpy.ops.export_scene.gltf(filepath=str(ROOT/"Exports"/"GLB"/"SRMU_Campus_Stage2.glb"), export_format="GLB", export_cameras=False, export_lights=False, **common)
    bpy.ops.export_scene.fbx(filepath=str(ROOT/"Exports"/"FBX"/"SRMU_Campus_Stage2.fbx"), object_types={"MESH","OTHER","EMPTY"},
        apply_scale_options="FBX_SCALE_ALL", path_mode="COPY", embed_textures=True, **common)

def render(names):
    bpy.ops.wm.open_mainfile(filepath=str(STAGE2)); sc = bpy.context.scene
    sc.render.engine = "CYCLES"; sc.cycles.samples = 20; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4
    sc.view_settings.view_transform = "Standard"; sc.view_settings.exposure = -0.2
    out = ROOT/"Previews"/"Stage2"; out.mkdir(parents=True, exist_ok=True)
    for n in names:
        cam,x,y = VIEWS[n]; sc.camera = bpy.data.objects[cam]; sc.render.resolution_x, sc.render.resolution_y = x,y
        sc.render.filepath = str(out/f"{n}.png"); bpy.ops.render.render(write_still=True); print("RENDERED",n,flush=True)

if __name__ == "__main__":
    if "--render-only" in ARGS:
        render(ARGS[ARGS.index("--render-only")+1:] or list(VIEWS))
    else:
        try: import PIL, numpy
        except ImportError as e: sys.exit(f"Missing dependency ({e.name}). Install pillow and numpy into this Python: {sys.executable}")
        if not STAGE1.exists(): sys.exit(f"Stage 1 file not found: {STAGE1}")
        g = runpy.run_path(str(SCRIPTS/"stage2"/"upgrade.py"), run_name="stage2_base")
        admin_details(g["fronts"]["admin"])
        bpy.ops.wm.save_as_mainfile(filepath=str(STAGE2), compress=True)
        export(); print("SAVED", STAGE2)
        if "--render" in ARGS: render(list(VIEWS))
