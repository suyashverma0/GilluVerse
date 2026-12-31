"""Stage 2: opens the Stage 1 .blend, upgrades it, saves a NEW file. Stage 1 is never written.
  python Scripts/stage2/upgrade.py          (build + export)"""
import sys, math
from pathlib import Path
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[1]
sys.path[:0] = [str(HERE), str(HERE.parent)]
import bpy
from mathutils import Vector
from PIL import Image, ImageDraw
import textures, buildings, environment, builder, campus_layout as L
bpy.ops.wm.open_mainfile(filepath=str(ROOT/"Blender_Project"/"SRMU_Campus.blend"))
M = textures.library()
def box_uv(o, m):
    me = o.data; uv = me.uv_layers.get("UVMap") or me.uv_layers.new(name="UVMap"); t = textures.TILE[m.name]
    for p in me.polygons:
        a = max(range(3), key=lambda i: abs(p.normal[i])); i,j = [k for k in range(3) if k != a]
        for li in p.loop_indices:
            co = o.matrix_world @ me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv = (co[i]/t, co[j]/t)
    me.materials.clear(); me.materials.append(m)
remap = dict(Ground_Grass="grass", Asphalt="asphalt", Paving="paver", Court_Clay="clay", Court_Blue="court", Court_Line="paint",
 Massing_Unknown="concrete", Massing_Yellow="yellow", Massing_Cream="white", Massing_RedRoof="clay", Shed_Blue="court", Shed_Grey="steel",
 Gate_White="white", Gate_Black_Granite="granite", Gate_Stone="stone", Gate_Stone_Dark="stone", Gate_Iron="iron", Cabin_Wall="white", Glass="glass", Gate_Letters="steel")
bpy.context.view_layer.update()
for o in list(bpy.context.scene.objects):
    if o.type in ("MESH","FONT") and o.data.materials:
        n = o.data.materials[0].name
        if n in remap:
            if o.type == "MESH": box_uv(o, M[remap[n]])
            else: o.data.materials[0] = M[remap[n]]
# keep replaced Stage 1 massing inside the file, hidden
old = bpy.data.collections.new("Stage1_Replaced_hidden"); bpy.context.scene.collection.children.link(old)
replaced = ("Admin_Block","Legal_Studies","HealthCentre_Block","Gargi_Hostel_South","Gargi_Hostel_North")
foot = []
for o in list(bpy.data.collections["Buildings_Massing"].objects):
    foot.append([(v.co.x,v.co.y) for v in o.data.vertices[:len(o.data.vertices)//2]])
    if o.name.replace("MASSING_","") in replaced:
        bpy.data.collections["Buildings_Massing"].objects.unlink(o); old.objects.link(o)
old.hide_render = True; old.hide_viewport = True
# unidentified buildings stay as massing; add only a parapet line
pb = builder.Batch("Buildings_Massing_Details")
for o in bpy.data.collections["Buildings_Massing"].objects:
    n = len(o.data.vertices)//2; q = [(v.co.x,v.co.y) for v in o.data.vertices[:n]]; h = max(v.co.z for v in o.data.vertices)
    if "Red" in o.name or "Shed" in o.name: continue
    if sum(x0*y1-x1*y0 for (x0,y0),(x1,y1) in zip(q,q[1:]+q[:1])) < 0: q = q[::-1]
    for a,c in zip(q,q[1:]+q[:1]): builder.Wall(pb,a,c).box(0,(Vector(c)-Vector(a)).length,h,h+0.8,-0.25,0.1,M["concrete"])
pb.emit()
fronts = buildings.build(M)
environment.fronts_named.update({k:fronts[k] for k in ("legal","admin")})
environment.build(M, foot, list(fronts.values()))
# ---------- gate upgrade: keep Stage 1 geometry, add detail ----------
gate = bpy.data.collections["Main_Gate"]
loc, rz = L.gate_transform()
o0 = Vector(loc); ux = Vector((math.cos(rz),math.sin(rz),0)); uy = Vector((-ux.y,ux.x,0))
gb = builder.Batch("Main_Gate_Detail")
W = builder.Wall(gb, (o0.x,o0.y), ((o0+ux).x,(o0+ux).y))     # u = gate local x, d = towards the viewer
S = 0.03
X = lambda px: (px-1040)*S
Z = lambda py: (530-py)*S
# official emblem cut from the university graphic in the user's images (low resolution)
src = Image.open(ROOT/"Images"/"images.jpg").convert("RGB").crop((22,19,61,58)).resize((512,512), Image.LANCZOS)
src.save(ROOT/"Textures"/"srmu_emblem.png")
em = textures.textured("emblem", ROOT/"Textures"/"srmu_emblem.png", rough=0.4)
for n in ("Emblem_Outer","Emblem_Inner"):
    e = gate.objects.get(n)
    if e: gate.objects.unlink(e); old.objects.link(e)
cu, cz, r = X(1037), Z(258), 0.82
ring = [(math.cos(i*math.tau/40), math.sin(i*math.tau/40)) for i in range(40)]
vs = [W.pt(cu+r*a, cz+r*b, 0.32) for a,b in ring]
me = bpy.data.meshes.new("Emblem_Disc"); me.from_pydata(vs,[],[list(range(40))])
uv = me.uv_layers.new(name="UVMap")
for l,(a,b) in zip(uv.data, ring): l.uv = (0.5+a*0.49, 0.5+b*0.49)
me.materials.append(em); gate.objects.link(bpy.data.objects.new("Emblem_SRMU", me))
for i in range(40):
    (a0,b0),(a1,b1) = ring[i], ring[(i+1)%40]
    gb.face([W.pt(cu+r*a0,cz+r*b0,0.34),W.pt(cu+r*1.08*a0,cz+r*1.08*b0,0.34),W.pt(cu+r*1.08*a1,cz+r*1.08*b1,0.34),W.pt(cu+r*a1,cz+r*b1,0.34)], M["steel"])
# railing finials and vertical panel frames
for x0,x1,top in ((600,975,451),(1125,1460,446),(1460,1700,446)):
    for i,px in enumerate(range(x0,x1,9)):
        if i%5 == 0: W.box(X(px)-0.02,X(px)+0.15,Z(top),Z(top)+0.14,-0.99,-0.87,M["iron"])
    for px in range(x0,x1+1,90): W.box(X(px)-0.06,X(px)+0.14,0,Z(top)+0.3,-1.0,-0.85,M["iron"])
# cabin: window bars and frames, door frame, plinth, lamps
W.box(X(456),X(494),Z(466),Z(464),-0.22,-0.14,M["iron"])
for px in (458,470,481,492): W.box(X(px)-0.03,X(px)+0.03,Z(503),Z(463),-0.22,-0.14,M["iron"])
W.box(X(437),X(568),0,0.25,-0.5,0.0,M["concrete"])
for px in (410,100,1135): 
    W.box(X(px)-0.06,X(px)+0.06,0,2.7,0.0,0.12,M["iron"]); W.box(X(px)-0.18,X(px)+0.18,2.7,3.1,-0.12,0.24,M["paint"])
# planting beds, kerbs, speed breaker, banner board seen in the dusk photo
W.box(X(100),X(405),0,0.45,0.9,1.9,M["concrete"])
for i in range(48): W.box(X(1040)-3+i*0.25,X(1040)-2.75+i*0.25,0,0.3,2.3,2.6,M["kerby" if i%2 else "kerbb"])
W.box(X(600),X(975),0,0.08,5.0,5.5,M["concrete"])
for i in range(24): W.box(X(600)+i*0.46,X(600)+i*0.46+0.23,0.08,0.095,5.0,5.5,M["kerby"])
gb.emit()
for i in range(14):
    p = W.pt(X(130)+i*0.65, 0, 1.4)
    environment.place(bpy.data.meshes["PROTO_shrub" if i%3 else "PROTO_flower"], (p.x,p.y), 0.55, "Main_Gate_Planting")
for dx,d in ((-13.5,-4),(-17,-5),(9,-5),(13,-4)):
    p = o0+ux*dx+uy*(-d); environment.place(bpy.data.meshes["PROTO_palm" if dx<0 else "PROTO_round"], (p.x,p.y), 0.9, "Main_Gate_Planting")
pc = bpy.data.collections["Vegetation_Prototypes"]; pc.hide_render = True; pc.hide_viewport = True
# ---------- cameras ----------
def cam(name,pos,target,lens=30):
    c = bpy.data.cameras.new(name); c.lens = lens; c.clip_end = 6000
    o = bpy.data.objects.new(name,c); bpy.data.collections["Cameras"].objects.link(o); o.location = pos
    o.rotation_euler = (Vector(target)-Vector(pos)).to_track_quat("-Z","Y").to_euler()
for key,dist,side,h,tz,lens in (("legal",46,-0.15,2.2,11,28),("grey",40,0.0,2.2,11,26),("gargi",72,0.1,14,10,32),("admin",42,-0.35,5,5,30)):
    w = fronts[key]; mid = w.pt(w.L/2,0,0)
    cam("Cam_"+key, mid+w.n*dist+w.u*(dist*side)+Vector((0,0,h)), mid+Vector((0,0,tz)), lens)
pts = environment.line("Main")
a,c = pts[2], pts[4]; d = (c-a).normalized(); n = Vector((-d.y,d.x,0))
cam("Cam_main_road", a+n*4.0+Vector((0,0,3.0)), a+d*60+Vector((0,0,4)), 28)
gw = fronts["gargi"]
for f_,s_ in ((0.38,0.9),(0.47,1.15),(0.56,0.8),(0.79,0.75),(0.87,0.7),(-0.03,1.0)):
    p = gw.pt(gw.L*f_,0,11.5); environment.place(bpy.data.meshes["PROTO_round"],(p.x,p.y),s_*0.8,"Gargi_Planting")
gp = Vector(loc).xy
for o in list(bpy.data.collections["Vegetation"].objects):
    if (o.location.xy-gp).length < 30: bpy.data.objects.remove(o)
# keep every ground-level camera clear of foliage
bpy.context.view_layer.update()
for o in [o for o in bpy.context.scene.objects if o.type=="MESH" and o.data.name.startswith("PROTO_") and o.users_collection[0].name in ("Vegetation","Main_Gate_Planting")]:
    for k in fronts:
        c = bpy.data.objects["Cam_"+k]; p0 = c.location.xy; q = fronts[k].pt(fronts[k].L/2,0,0).xy
        if o.data.name in ("PROTO_round","PROTO_tall","PROTO_palm") and environment.segdist(o.location.xy, p0, p0.lerp(q,0.8)) < 8:
            bpy.data.objects.remove(o); break
bg = bpy.context.scene.world.node_tree.nodes["Background"]; bg.inputs[1].default_value = 0.8
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"Blender_Project"/"SRMU_Campus_Stage2.blend"), compress=True)
bpy.ops.export_scene.gltf(filepath=str(ROOT/"Exports"/"GLB"/"SRMU_Campus_Stage2.glb"), export_format="GLB", use_visible=True, export_apply=False, export_cameras=False, export_lights=False)
bpy.ops.export_scene.fbx(filepath=str(ROOT/"Exports"/"FBX"/"SRMU_Campus_Stage2.fbx"), use_visible=True, object_types={"MESH","OTHER","EMPTY"}, apply_scale_options="FBX_SCALE_ALL", path_mode="COPY", embed_textures=True)
vis = [o for o in bpy.context.scene.objects if o.type=="MESH" and not o.hide_get() and o.visible_get()]
print("STATS objects",len(vis),"tris_instanced",sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in vis),
      "unique_tris",sum(sum(len(p.vertices)-2 for p in m.polygons) for m in {o.data for o in vis}))
