"""Audits and completes building materials. Reads SRMU_Campus_Stage3.blend (never written), saves SRMU_Campus_Textured.blend.
Existing material datablocks are upgraded in place. Geometry and positions are not changed.
  python Scripts/apply_campus_materials.py [--render]"""
import sys, hashlib, csv
from pathlib import Path
import numpy as np
from PIL import Image
import bpy
ROOT = Path(__file__).resolve().parents[1]; TEX = ROOT/"Textures"; DOC = ROOT/"Documentation"
SRC = ROOT/"Blender_Project"/"SRMU_Campus_Stage3.blend"; OUT = ROOT/"Blender_Project"/"SRMU_Campus_Textured.blend"
ARGS = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else sys.argv[1:]
rng = np.random.default_rng(3)
def noise(n, cells):
    g = (rng.random((cells,cells))*255).astype(np.uint8)
    im = Image.fromarray(np.tile(g,(3,3))).resize((3*n,3*n), Image.BICUBIC)
    return np.asarray(im,float)[n:2*n,n:2*n]/255-0.5

def buildings():
    """building name -> mesh objects (visible ones only)"""
    out = {}
    for c in bpy.context.scene.collection.children:
        if c.hide_viewport: continue
        for o in c.objects:
            if o.type != "MESH" or o.data.name.startswith("PROTO_"): continue
            if c.name.startswith("BLD_"): key = c.name[4:]
            elif c.name == "Buildings_Massing": key = o.name.replace("MASSING_","")
            elif c.name in ("Missing_Buildings","Entrance_Improvements","Main_Gate","Main_Gate_Detail","Props_Kiosk_position_assumed"): key = c.name
            else: continue
            out.setdefault(key, []).append(o)
    return out
def has_tex(m, socket="Base Color"):
    return bool(m and m.use_nodes and m.node_tree.nodes.get("Principled BSDF") and m.node_tree.nodes["Principled BSDF"].inputs[socket].is_linked)
def audit():
    rows = {}
    for name, objs in buildings().items():
        faces = plain = nomat = nouv = baduv = 0; mats = set()
        for o in objs:
            me = o.data; uv = me.uv_layers.active
            for p in me.polygons:
                faces += 1
                m = me.materials[p.material_index] if me.materials else None
                if not m: nomat += 1; continue
                mats.add(m.name)
                if not has_tex(m): plain += 1
                if not uv: nouv += 1
                elif p.area > 0.01:
                    q = [uv.data[i].uv for i in p.loop_indices]
                    if abs(sum(a.x*b.y-b.x*a.y for a,b in zip(q,q[1:]+q[:1]))) < 1e-7: baduv += 1
        rows[name] = dict(faces=faces, untextured_faces=plain, no_material=nomat, no_uv=nouv, collapsed_uv=baduv, materials=" ".join(sorted(mats)))
    return rows

def maps(m, color=None, amp=6, grain=4, rough=0.7, pattern=None, size=256):
    """Give an existing material colour (if it has none), roughness and normal maps."""
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]; key = "tx_"+m.name.replace("S2_","")
    h = noise(size,8)*0.6 + noise(size,48)*0.4; f = noise(size,128); y,x = np.mgrid[0:size,0:size]; height = h*0.4 + f*0.6
    ridge = None
    if pattern == "corrugated": ridge = np.sin(x/size*2*np.pi*8); height = height*0.2 + ridge*1.5
    if pattern == "panel": ridge = ((x % (size//4)) < 3) | ((y % (size//2)) < 3); height = np.where(ridge, 1.0, height*0.1)
    def node(arr, suffix, data):
        p = TEX/f"{key}_{suffix}.png"; Image.fromarray(np.clip(arr,0,255).astype(np.uint8)).save(p)
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(str(p), check_existing=True); t.image.pack()
        if data: t.image.colorspace_settings.name = "Non-Color"
        return t
    if color is not None and not b.inputs["Base Color"].is_linked:
        col = np.array(color,float) + (h*amp*2 + f*grain*2)[...,None]
        if pattern == "corrugated": col += ridge[...,None]*14
        if pattern == "panel": col[ridge] = (150,160,175)
        nt.links.new(node(col,"color",False).outputs["Color"], b.inputs["Base Color"])
    if not b.inputs["Roughness"].is_linked:
        r = np.clip(rough + h*0.18 + f*0.08, 0.04, 1)*255
        nt.links.new(node(r,"roughness",True).outputs["Color"], b.inputs["Roughness"])
    if not b.inputs["Normal"].is_linked:
        dx = (np.roll(height,-1,1)-np.roll(height,1,1))*1.2; dy = (np.roll(height,1,0)-np.roll(height,-1,0))*1.2
        n = np.dstack((-dx,-dy,np.ones_like(dx))); n /= np.linalg.norm(n,axis=2,keepdims=True)
        t = node((n*0.5+0.5)*255,"normal",True); nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = 0.4
        nt.links.new(t.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
def srgb(m):
    c = m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value
    return [255*max(c[i],0)**(1/2.2) for i in range(3)]
TILE = dict(S2_plaster_white=3, S2_plaster_weathered=13, S2_roof_concrete=6, S2_concrete=3, S2_court_clay=5, S2_steel=1)
def box_uv(o, faces=None):
    me = o.data; uv = me.uv_layers.active or me.uv_layers.new(name="UVMap")
    for p in (faces if faces is not None else me.polygons):
        a = max(range(3), key=lambda i: abs(p.normal[i])); i,j = [k for k in range(3) if k != a]
        t = TILE.get(me.materials[p.material_index].name, 1.0)
        for li in p.loop_indices:
            co = o.matrix_world @ me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv = (co[i]/t, co[j]/t)
def geometry_hash():
    h = hashlib.md5()
    for o in sorted(bpy.context.scene.objects, key=lambda o:o.name):
        h.update(o.name.encode()); h.update(np.array(o.matrix_world,dtype="f4").round(3).tobytes())
        if o.type == "MESH":
            v = np.empty(len(o.data.vertices)*3,dtype="f4"); o.data.vertices.foreach_get("co",v); h.update(v.tobytes())
    return h.hexdigest()

def build():
    bpy.ops.wm.open_mainfile(filepath=str(SRC)); bpy.context.view_layer.update()
    TEX.mkdir(exist_ok=True); geo0 = geometry_hash(); before = audit()
    D = bpy.data.materials
    # 1. unidentified blocks: same plaster walls and concrete roof as the textured buildings
    for o in [o for o in bpy.data.collections["Buildings_Massing"].objects if o.type == "MESH"]:
        n = o.name
        if "Shed" in n: wall, top = D["S2_steel"], D["S2_steel"]
        elif "RedRoof" in n: wall, top = D["S2_concrete"], D["S2_court_clay"]
        else: wall, top = D["S2_plaster_white"], D["S2_roof_concrete"]
        o.data.materials.clear(); o.data.materials.append(wall); o.data.materials.append(top)
        o.data.update()
        for p in o.data.polygons: p.material_index = 1 if p.normal.z > 0.9 else 0
        box_uv(o)
    # 2. every other plain material on a building gets maps (in place)
    spec = dict(S2_glass=dict(amp=10,grain=1,rough=0.16), S2_window_frame=dict(rough=0.5), S2_iron=dict(rough=0.5), S2_steel=dict(rough=0.38,pattern="corrugated"),
        S2_solar_panel=dict(rough=0.3,pattern="panel"), S2_green_roof_sheet=dict(rough=0.45,pattern="corrugated"), S2_letter_white=dict(rough=0.6))
    used = set()
    for objs in buildings().values():
        for o in objs:
            used.update(m for m in o.data.materials if m)
    for m in sorted(used, key=lambda m:m.name):
        if m.name == "S2_emblem": continue
        kw = dict(spec.get(m.name, {}))
        kw.setdefault("rough", m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value)
        maps(m, None if has_tex(m) else srgb(m), **kw)
    # 3. UVs where missing
    for objs in buildings().values():
        for o in objs:
            if not o.data.uv_layers: box_uv(o)
    missing = [i.name for i in bpy.data.images if i.source == "FILE" and not i.packed_file and not Path(bpy.path.abspath(i.filepath)).is_file()]
    for i in bpy.data.images:
        if i.source == "FILE" and not i.packed_file and i.name not in missing: i.pack()
    after = audit()
    assert geometry_hash() == geo0, "geometry or positions changed"
    with open(DOC/"Material_Audit.csv","w",newline="") as f:
        w = csv.writer(f); w.writerow(["building","faces","untextured_before","untextured_after","no_material","no_uv","collapsed_uv","materials_after"])
        for k,r in after.items():
            w.writerow([k,r["faces"],before[k]["untextured_faces"],r["untextured_faces"],r["no_material"],r["no_uv"],r["collapsed_uv"],r["materials"]])
    for k,r in after.items(): print("AUDIT",k,r["faces"],before[k]["untextured_faces"],"->",r["untextured_faces"],r["no_material"],r["no_uv"],r["collapsed_uv"])
    print("MISSING_IMAGES", missing, "IMAGES", len(bpy.data.images), "MAX_PX", max(max(i.size) for i in bpy.data.images), "MATERIALS", len(bpy.data.materials), "GEOMETRY unchanged")
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(ROOT/"Exports"/"GLB"/"SRMU_Campus_Textured.glb"), export_format="GLB", use_visible=True, export_cameras=False, export_lights=False)
    bpy.ops.export_scene.fbx(filepath=str(ROOT/"Exports"/"FBX"/"SRMU_Campus_Textured.fbx"), use_visible=True, object_types={"MESH","OTHER","EMPTY"}, apply_scale_options="FBX_SCALE_ALL", path_mode="COPY", embed_textures=True)
    print("SAVED", OUT)

def render():
    out = ROOT/"Previews"/"Textured"; out.mkdir(parents=True, exist_ok=True)
    def shot(blend, name, cam, size):
        bpy.ops.wm.open_mainfile(filepath=str(blend)); sc = bpy.context.scene
        if cam == "plain":                      # view over the previously plain blocks in the north
            from mathutils import Vector
            o = bpy.data.objects["MASSING_Workshop"]; c = sum((o.matrix_world@v.co for v in o.data.vertices),Vector())/len(o.data.vertices)
            d = bpy.data.cameras.new("p"); d.lens = 32; d.clip_end = 6000; k = bpy.data.objects.new("p",d); sc.collection.objects.link(k)
            k.location = c+Vector((75,-95,55)); k.rotation_euler = (c+Vector((-15,35,0))-k.location).to_track_quat("-Z","Y").to_euler()
        else: k = bpy.data.objects[cam]
        sc.camera = k; sc.render.engine = "CYCLES"; sc.cycles.samples = 12; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3
        sc.view_settings.view_transform = "Standard"; sc.view_settings.exposure = -0.2
        sc.render.resolution_x, sc.render.resolution_y = size; sc.render.filepath = str(out/f"{name}.png")
        bpy.ops.render.render(write_still=True); print("RENDERED", name, flush=True)
    for n in ARGS[1:]:
        if n == "plain_before": shot(SRC,n,"plain",(900,620))
        if n == "plain_after": shot(OUT,n,"plain",(900,620))
        if n == "textured_reference": shot(OUT,n,"Cam_grey",(900,620))
        if n == "final_campus": shot(OUT,n,"Cam_Aerial_Oblique",(1200,815))

if "--render" in ARGS: render()
else: build()
