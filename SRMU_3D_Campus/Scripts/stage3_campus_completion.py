"""SRMU Stage 3. Loads SRMU_Campus_Stage2.blend (never written) and saves SRMU_Campus_Stage3.blend,
so re-running cannot duplicate objects. All new positions are ESTIMATED.
  blender -b --factory-startup -P Scripts/stage3_campus_completion.py
  python Scripts/stage3_campus_completion.py [--render-only view ...]"""
import sys, math, random
from pathlib import Path
SCRIPTS = Path(__file__).resolve().parent; ROOT = SCRIPTS.parent
sys.path[:0] = [str(SCRIPTS/"stage2"), str(SCRIPTS)]
import bpy
from mathutils import Vector
ARGS = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else sys.argv[1:]
BL = ROOT/"Blender_Project"; OUT = BL/"SRMU_Campus_Stage3.blend"
VIEWS = dict(aerial=("Cam_Aerial_Oblique",1200,815), gate_front=("Cam_Gate_Front",1200,600), gate_angled=("Cam_Gate_Angled",1100,680),
  platform_close=("Cam_S3_Platform",900,1000), platform_road=("Cam_S3_Platform_Road",800,1100), name_wall=("Cam_S3_NameWall",1200,700),
  new_blocks=("Cam_S3_NewBlocks",1200,800), roads=("Cam_main_road",1100,680), overview=("Cam_TopDown_Plan",900,1140))

def render(names):
    bpy.ops.wm.open_mainfile(filepath=str(OUT)); sc = bpy.context.scene
    sc.render.engine = "CYCLES"; sc.cycles.samples = 12; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3
    sc.view_settings.view_transform = "Standard"; sc.view_settings.exposure = -0.2
    d = ROOT/"Previews"/"Stage3"; d.mkdir(parents=True, exist_ok=True)
    for n in names:
        c,x,y = VIEWS[n]; sc.camera = bpy.data.objects[c]; sc.render.resolution_x, sc.render.resolution_y = x,y
        sc.render.filepath = str(d/f"{n}.png"); bpy.ops.render.render(write_still=True); print("RENDERED",n,flush=True)

# road centrelines traced from the map capture's road overlay (enlarged image pixels -> overview pixels x0.7381)
MAIN = [(712,1330),(690,1272),(672,1200),(645,1120),(612,1062),(575,1022),(530,992),(470,950),(437,930),(395,897),(340,852),(283,808),(245,770),(222,725),(205,672),(195,640)]
ROADS = dict(                      # name: (points, width in metres)
 SRMU_Main=(MAIN,14), SRMU_North=([(195,640),(178,575),(160,505),(137,440),(130,400),(145,362),(175,335),(232,320),(300,340),(378,358)],8),
 West_Spur=([(145,358),(95,325),(45,292)],5), Hostel_Lane=([(238,322),(262,260),(298,170),(318,120),(335,85)],6),
 North_Road=([(68,72),(115,105),(170,132),(215,128),(300,146),(375,156)],5), North_Stub=([(115,105),(55,155)],4),
 Workshop_Lane=([(214,672),(255,625),(295,565),(314,550),(350,582),(378,586),(405,570)],5),
 Block_Access=([(437,930),(452,868),(468,822),(495,805)],5), Legal_Access=([(445,940),(478,958),(640,955)],6),
 Canteen=([(437,930),(390,995),(330,1060),(262,1138),(245,1190),(230,1242),(238,1272),(280,1310)],7),
 Garden_Road=([(283,808),(190,912),(118,843)],5), West_Loop=([(190,912),(178,937),(130,967),(106,1010),(150,1056),(262,1138)],4),
 Admin_West_Path=([(390,998),(422,1085),(455,1132),(492,1180)],3),
 Entrance_Driveway=([(488,1148),(474,1188),(478,1240),(508,1268),(590,1268),(640,1250),(682,1262)],6),
 South_Road=([(322,1212),(535,1438)],5))

def build():
    import textures, campus_layout as L
    from builder import Batch, Wall
    import environment as ENV
    bpy.ops.wm.open_mainfile(filepath=str(BL/"SRMU_Campus_Stage2.blend"))
    for m in bpy.data.materials:
        k = m.name[3:]
        textures.TILE[m.name] = dict(plaster_white=3,plaster_weathered=13,asphalt=4,grass=7,paver=2.4,roof_concrete=6,concrete=3,granite=1.5,red_panel=4,stone_cladding=2).get(k,3)
    def M(n):
        m = bpy.data.materials.get("S2_"+n)
        if m: return m
        fallback = dict(dry_ground=(110,88,64), road_paint=(232,232,225), kerb_yellow=(225,180,35), kerb_black=(35,35,35),
            paver=(168,128,112), concrete=(165,163,156), steel=(190,194,200), iron=(34,30,28))
        print("FALLBACK_MATERIAL", n); return textures.plain(n, fallback.get(n,(160,160,155)))
    def newmat(n, rgb, rough=0.7):
        m = textures.plain(n, rgb, rough); return m
    beige = newmat("beige_paint",(205,188,162)); banner = newmat("banner_blue",(30,62,140),0.5)
    teal = newmat("banner_teal",(40,110,115),0.5); terra = newmat("terracotta",(172,70,45),0.8); black = newmat("platform_black",(32,32,34),0.5)
    R = random.Random(5); random.seed(5)
    paver_grey = textures.make("paver_grey",(152,144,136),8,14,pattern="paver",metres=2.4)
    def col(name):
        c = bpy.data.collections.get(name)
        if not c: c = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c)
        return c
    hidden = col("Stage2_Replaced_hidden")
    def retire(o):
        for c in list(o.users_collection): c.objects.unlink(o)
        hidden.objects.link(o)
    def plant(kind, xy, s, cname="Landscaping_Improvements", z=0.0):
        o = bpy.data.objects.new("S3_"+kind, bpy.data.meshes["PROTO_"+kind]); col(cname).objects.link(o)
        o.location = (xy[0],xy[1],z); o.scale = (s,s,s); o.rotation_euler.z = R.uniform(0,6.28); return o
    # ---------- road geometry ----------
    def spline(pts, step=2.0):
        P = [Vector((*L.ov(u*0.7381,v*0.7381),0)).xy for u,v in pts]
        P = [2*P[0]-P[1]] + P + [2*P[-1]-P[-2]]; out = []
        for p0,p1,p2,p3 in zip(P,P[1:],P[2:],P[3:]):
            n = max(1,int((p2-p1).length/step))
            for i in range(n):                                  # centripetal-like Catmull-Rom, damped tangents
                t = i/n; m1 = (p2-p0)*0.4; m2 = (p3-p1)*0.4
                m1 *= min(1,(p2-p1).length/max(m1.length,1e-6)); m2 *= min(1,(p2-p1).length/max(m2.length,1e-6))
                out.append((2*t**3-3*t*t+1)*p1+(t**3-2*t*t+t)*m1+(-2*t**3+3*t*t)*p2+(t**3-t*t)*m2)
        out.append(P[-2]); return out
    lines = {n:(spline(p),w) for n,(p,w) in ROADS.items()}
    dv = [Vector(L.ov(390,1060)), Vector(L.ov(1120,705))]
    lines["Deva_Road"] = ([dv[0].lerp(dv[1],i/300) for i in range(301)],12)
    def normals(l):
        for i,p in enumerate(l):
            d = (l[min(i+1,len(l)-1)]-l[max(i-1,0)]).normalized(); yield p, d, Vector((-d.y,d.x))
    def near_other(q, name, extra=0.0):
        for n,(l,w) in lines.items():
            if n == name: continue
            if any(ENV.segdist(q,a,b) < w/2+extra for a,b in zip(l,l[1:]) if abs(a.x-q.x) < 25 and abs(a.y-q.y) < 25): return True
        return False
    plaza_i = min(range(len(lines["SRMU_Main"][0])), key=lambda i:(lines["SRMU_Main"][0][i]-Vector(L.ov(500,900))).length)
    centre = lines["SRMU_Main"][0][plaza_i]
    d0 = (lines["SRMU_Main"][0][plaza_i+1]-lines["SRMU_Main"][0][plaza_i-1]).normalized()   # points away from the gate
    n0 = Vector((-d0.y,d0.x))
    for o in list(bpy.data.collections["Roads"].objects)+list(bpy.data.collections["Roads_Detail"].objects)+list(bpy.data.collections["Footpaths"].objects): retire(o)
    b = Batch("Road_Corrections")
    def quad(a,c,na,nc,o0,o1,z,m):
        b.face([(*(a+na*o0),z),(*(c+nc*o0),z),(*(c+nc*o1),z),(*(a+na*o1),z)], m)
    def kerb(a,c,na,nc,off,m,h=0.28):
        quad(a,c,na,nc,off,off+0.22,h,m)
        for o_ in (off,off+0.22): b.face([(*(a+na*o_),0),(*(c+nc*o_),0),(*(c+nc*o_),h),(*(a+na*o_),h)], m)
    for k,(name,(l,w)) in enumerate(lines.items()):
        S = list(normals(l))
        for i,((a,_,na),(c,_,nc)) in enumerate(zip(S,S[1:])):
            z = 0.10+k*0.002
            in_plaza = name == "SRMU_Main" and (a-centre).length < 20
            quad(a,c,na,nc,-w/2,w/2,z, paver_grey if in_plaza else M("asphalt"))
            stripe = M("kerb_yellow") if i%2 else M("kerb_black")
            for off in (-w/2-0.22, w/2):
                if not near_other(a+na*off, name, 0.3): kerb(a,c,na,nc,off, stripe if w >= 7 else M("concrete"), 0.28 if w >= 7 else 0.16)
            if w >= 12 and not in_plaza and (name=="Deva_Road" or i>10):
                if name == "SRMU_Main" and not near_other(a, name, 6) and i%20 > 1:
                    for off in (-0.9,0.7): kerb(a,c,na,nc,off,stripe)
                    quad(a,c,na,nc,-0.68,0.7,0.24,M("grass"))
                    if i%5 == 0: plant("shrub",a,0.7,"Road_Corrections")
                for off in ((-3.9,3.8) if name=="SRMU_Main" else (-0.07,)):
                    if i%4 < 2: quad(a,c,na,nc,off,off+0.14,z+0.02,M("road_paint"))
            elif not in_plaza and w >= 5.5 and i%4 < 2 and not near_other(a,name,1): quad(a,c,na,nc,-0.06,0.06,z+0.02,M("road_paint"))
            if name == "SRMU_Main" and i > 14:
                for off in (-w/2-2.9, w/2+0.6):
                    if not near_other(a+na*(off+1.1), name, 1.2): quad(a,c,na,nc,off,off+2.3,0.09,M("paver"))
    a,c = dv[0].lerp(dv[1],0.31), dv[0].lerp(dv[1],0.312); u = (c-a).normalized(); z = Wall(b,a,a+u)
    for i in range(10): z.box(-2.5,2.5,0.15,0.17,-5.5+i*1.15,-4.95+i*1.15,M("road_paint"))
    def bays(f,p0,p1,n):
        a,c = Vector(f(*p0)), Vector(f(*p1)); w = Wall(b,a,c); w.box(0,w.L,0,0.07,-5.5,5.5,M("paver"))
        for i in range(n+1):
            for d_ in (0.8,-5.4): w.box(i*w.L/n-0.06,i*w.L/n+0.06,0.07,0.09,d_,d_+4.6,M("road_paint"))
    bays(L.A,(478,692),(540,622),12); bays(L.G,(925,625),(1040,560),10)
    # ---------- Gillu platform (the mascot figure itself is deliberately not modelled) ----------
    for c_ in ("Gillu_Statue","Gillu_Platform"): col(c_)
    g = Batch("Gillu_Platform")
    def disc(batch,cx,cy,r,z0,z1,m,top=None,n=48):
        batch.prism([(cx+r*math.cos(i*math.tau/n),cy+r*math.sin(i*math.tau/n)) for i in range(n)],z0,z1,m,top)
    cx,cy = centre
    for i in range(48):                                             # black and white striped kerb ring
        a0,a1 = i*math.tau/48, (i+1)*math.tau/48
        ring = lambda r,a: (cx+r*math.cos(a), cy+r*math.sin(a))
        m = M("letter_white") if i%2 else black
        g.prism([ring(1.75,a0),ring(2.15,a0),ring(2.15,a1),ring(1.75,a1)],0.1,0.72,m,M("letter_white"))
    disc(g,cx,cy,1.75,0.1,0.66,M("dry_ground"))
    disc(g,cx,cy,1.5,0.66,1.85,black,M("granite"))                  # drum
    for i in range(64):
        a = i*math.tau/64; p = Vector((cx+1.5*math.cos(a), cy+1.5*math.sin(a))); t = Vector((-math.sin(a),math.cos(a)))
        Wall(g,p-t*0.03,p+t*0.03,out=(math.cos(a),math.sin(a))).box(0,0.06,0.7,1.8,0,0.05,M("iron"))
    disc(g,cx,cy,1.56,1.85,1.93,M("granite"))
    for ang in (200,250,290,340):                                   # terracotta planters on the drum
        a = math.radians(ang)+math.atan2(d0.y,d0.x)+math.radians(-90)
        px,py = cx+1.2*math.cos(a), cy+1.2*math.sin(a)
        disc(g,px,py,0.22,1.93,2.3,terra,M("dry_ground"),14); plant("shrub",(px,py),0.38,"Gillu_Platform",2.15)
    g.emit()
    mount = bpy.data.objects.new("GILLU_STATUE_MOUNT", None); col("Gillu_Statue").objects.link(mount)
    mount.location = (cx,cy,1.93); mount.empty_display_type = "ARROWS"; mount.empty_display_size = 1.5
    mount.rotation_euler.z = math.atan2(-d0.y,-d0.x)+math.pi/2     # -Y faces the gate
    mount["note"] = "Parent an authorised statue model here. Origin = base of figure."
    # twin-arm street light behind the platform, plain banners (event artwork not copied)
    p = centre + d0*4.2; s = Batch("Landscaping_Improvements"); w = Wall(s,p-n0*1.0,p+n0*1.0,out=(-d0.x,-d0.y))
    w.box(0.94,1.06,0,8.8,-0.06,0.06,M("steel"))
    for sgn in (-1,1):
        for i in range(8): w.box(1+sgn*i*0.2-0.1,1+sgn*i*0.2+0.1,8.7+i*0.1,8.8+i*0.1,-0.04,0.04,M("steel"))
        w.box(1+sgn*1.6-0.25,1+sgn*1.6+0.25,9.45,9.6,-0.12,0.18,M("concrete"))
    w.box(-0.25,0.92,4.6,8.2,0.02,0.07,teal); w.box(1.08,2.25,4.6,8.2,0.02,0.07,banner)
    for sgn in (-1,1):
        for i in range(-3,6):
            q = centre + d0*(i*7.0) + n0*(sgn*9.4)
            if abs(i) < 2 or i%2: plant("flower" if i%2 else "hedge", q, 0.9)
            else:
                v = Wall(s,q,q+d0); v.box(0,0.12,0,6.5,-0.06,0.06,M("iron")); v.box(-0.2,0.35,6.45,6.6,-sgn*0.8-0.15,-sgn*0.8+0.15,M("concrete"))
    s.emit()
    # ---------- entrance: circular driveway garden, name wall facing it, curved building, white house ----------
    for o in list(bpy.data.collections["Props_Name_Wall_position_assumed"].objects): retire(o)
    for o in list(bpy.data.collections["Sports_and_Open_Areas"].objects):
        if o.name.startswith("Circle_Garden"): retire(o)
    C = (765,510); e = Batch("Entrance_Improvements")
    P = lambda r,a: Vector(L.G(C[0]+r*math.cos(math.radians(a)), C[1]+r*math.sin(math.radians(a))))
    def arc(r0,r1,a0,a1,z0,z1,m,n=24,top=None):
        for i in range(n):
            s0,s1 = a0+(a1-a0)*i/n, a0+(a1-a0)*(i+1)/n
            e.prism([tuple(P(r0,s0)),tuple(P(r1,s0)),tuple(P(r1,s1)),tuple(P(r0,s1))],z0,z1,m,top)
    arc(0.01,34,0,360,0,0.12,M("concrete"),36); arc(34,37,0,360,0,0.42,M("letter_white"),48); arc(37,46,0,360,0,0.16,M("grass"),48); arc(46,49,0,360,0,0.38,M("letter_white"),48)
    arc(52,62,95,175,0,0.9,M("concrete"))                            # grey plinth
    arc(60,63,95,175,0.9,4.2,M("red_panel")); arc(59.6,63.4,95,175,4.2,4.4,M("concrete"))
    mid = P(59.4,135); inward = P(0,0)-mid; w = Wall(e,P(60,113),P(60,157),out=tuple(inward))
    arc(58,76,32,88,0,6.2,beige,14,M("roof_concrete"))              # curved two-storey building towards the gate
    arc(57,78,31,89,6.2,6.6,M("plaster_white"),14)
    for i in range(10):
        a = 34+i*5.4; p0,p1 = P(57.8,a+4), P(57.8,a+1); v = Wall(e,p0,p1,out=tuple(P(0,0)-p0))
        for z0 in (1.0,3.8): v.window(0.1,v.L-0.1,z0,z0+1.4,{k:M(n) for k,n in (("glass","glass"),("frame","window_frame"))},panes=2,d=0.12)
        v.box(-0.2,v.L+0.2,3.0,3.3,0,0.8,M("plaster_white"))
    for r,n,kind,s_ in ((41.5,44,"flower",0.55),(55,30,"shrub",0.55)):
        for i in range(n):
            a = (i*360/n) if r < 50 else 95+i*80/n
            plant(kind,P(r,a),s_,"Entrance_Improvements",0.1)
    for i in range(12): arc(50.5,51.5,97+i*6.6,98+i*6.6,0.9,1.5,terra,1)
    house = [L.G(*q) for q in ((572,612),(628,598),(645,655),(590,672))]
    e.prism(house,0,3.6,M("plaster_white"),M("roof_concrete"))
    for p0,p1 in zip(house,house[1:]+house[:1]):
        v = Wall(e,p0,p1,out=tuple((Vector(p0)+Vector(p1))/2-sum((Vector(q) for q in house),Vector((0,0)))/4))
        v.box(-0.2,v.L+0.2,3.6,4.0,-0.1,0.25,M("plaster_white"))
        for i in range(int(v.L//3)): v.window(i*3+0.9,i*3+2.1,1.0,2.4,{"glass":M("glass"),"frame":M("window_frame")},panes=2,d=0.02)
    e.emit()
    for j,t in enumerate(("SHRI RAMSWAROOP","MEMORIAL UNIVERSITY")): w.text(t,w.L/2,2.9-j*0.85,0.12,0.62,w.L*0.95,M("steel"),"Entrance_Improvements")
    # ---------- two buildings from the new drone frame (footprint match is LOW confidence) ----------
    W = {"glass":M("glass"),"frame":M("window_frame")}
    def footprint(pts):
        q = [L.A(*p) for p in pts]
        if sum(x0*y1-x1*y0 for (x0,y0),(x1,y1) in zip(q,q[1:]+q[:1])) < 0: q = q[::-1]
        return q
    mb = Batch("Missing_Buildings")
    def tower(q, floors, wallm, banded):
        H = floors*3.2; mb.prism(q,0,H,wallm,M("roof_concrete")); ws = [Wall(mb,p0,p1) for p0,p1 in zip(q,q[1:]+q[:1])]
        for v in ws:
            n = max(1,int(v.L//(4.2 if banded else 3.6))); bw = v.L/n
            for fl in range(floors):
                z = fl*3.2
                v.box(-0.1,v.L+0.1,z+3.05,z+3.25,0,0.7 if banded else 0.3,M("plaster_white") if banded else wallm)
                for i in range(n):
                    if banded: v.window(i*bw+0.2,(i+1)*bw-0.2,z+1.1,z+2.5,W,panes=4,d=0.02)
                    else:
                        v.window(i*bw+0.7,i*bw+bw-0.7,z+1.0,z+2.4,W,panes=2,d=0.02)
                        v.box(i*bw+0.5,i*bw+bw-0.5,z+2.5,z+2.65,0,0.45,wallm)
            if not banded:
                for i in range(n+1): v.box(i*bw-0.22,i*bw+0.22,0,H+0.4,0,0.4,wallm)
            v.box(-0.2,v.L+0.2,H,H+1.1,-0.25,0.2,wallm)
        return ws
    westmost = lambda ws: min((v for v in ws if v.L > 12), key=lambda v: (v.p0+v.u*v.L/2).x)
    q = footprint([(660,308),(725,335),(695,432),(630,395)]); ws = tower(q,8,beige,False); f = westmost(ws)
    f.box(f.L*0.70,f.L*0.70+1.8,11,25.4,0.45,0.6,banner)
    f.box(f.L*0.15,f.L*0.45,0,3.0,0.05,0.12,M("glass")); f.box(f.L*0.1,f.L*0.5,3.0,3.4,0,2.2,beige)
    ws = tower(footprint([(715,262),(783,292),(750,375),(690,345)]),7,M("plaster_white"),True); f2 = westmost(ws)
    f2.box(f2.L*0.2,f2.L*0.75,3.2,3.7,0,4.5,M("plaster_white"))
    for u_ in (f2.L*0.22,f2.L*0.72): f2.box(u_,u_+0.4,0,3.2,3.9,4.3,M("plaster_white"))
    f2.box(f2.L*0.3,f2.L*0.65,0,2.8,0.05,0.12,M("glass"))
    mb.emit()
    for o in list(bpy.data.collections["Buildings_Massing"].objects):
        if o.name in ("MASSING_Block_North_West","MASSING_Block_North_East"): retire(o)
    for o in list(bpy.data.collections["Buildings_Massing_Details"].objects): retire(o)
    md = Batch("Missing_Buildings")
    for o in bpy.data.collections["Buildings_Massing"].objects:   # keep parapets on the remaining plain blocks
        if "Red" in o.name or "Shed" in o.name: continue
        n = len(o.data.vertices)//2; q = [(v.co.x,v.co.y) for v in o.data.vertices[:n]]; h = max(v.co.z for v in o.data.vertices)
        for p0,p1 in zip(q,q[1:]+q[:1]): Wall(md,p0,p1).box(0,(Vector(p1)-Vector(p0)).length,h,h+0.8,-0.2,0.2,M("concrete"))
    md.emit()
    for o in bpy.data.collections["BLD_Administrative_Block"].objects:      # pots: white -> terracotta
        if o.type == "MESH" and o.name.endswith(".001") and "letter_white" in o.name: o.data.materials[0] = terra
    hidden.hide_viewport = hidden.hide_render = True
    # ---------- clear planting that now stands on roads, plaza or the new entrance ----------
    bpy.context.view_layer.update()
    circle = Vector(L.G(*C)); removed = 0
    for o in list(bpy.context.scene.objects):
        if o.type != "MESH" or not o.data.name.startswith("PROTO_"): continue
        cn = o.users_collection[0].name
        if cn not in ("Vegetation","Main_Gate_Planting","Gargi_Planting"): continue
        p = o.location.xy
        onroad = any(ENV.segdist(p,a,c_) < w_/2+1.2 for l,w_ in lines.values() for a,c_ in zip(l,l[1:]) if abs(a.x-p.x)<20 and abs(a.y-p.y)<20)
        if onroad or (p-centre).length < 14 or (p-circle).length < 14.5: retire(o); removed += 1
    # ---------- road / building overlap check ----------
    foots = {}
    for o in bpy.data.collections["Buildings_Massing"].objects:
        n = len(o.data.vertices)//2; foots[o.name] = [(v.co.x,v.co.y) for v in o.data.vertices[:n]]
    foots.update(NW=q, Legal=[L.A(*p) for p in ((752,408),(775,395),(905,405),(900,478),(860,480),(850,505),(752,480))],
      Grey=[L.A(*p) for p in ((550,565),(610,548),(640,605),(690,615),(695,660),(640,690),(600,660),(575,640))],
      Admin=[L.G(*p) for p in ((370,190),(440,185),(445,90),(690,75),(700,245),(635,255),(600,300),(650,380),(545,385),(500,415),(405,390),(400,295),(370,290))])
    clash = {}
    for n,(l,w_) in lines.items():
        for p,_,nn in normals(l):
            for off in (-w_/2,0,w_/2):
                for fn,poly in foots.items():
                    if ENV.inside(tuple(p+nn*off),poly): clash[(n,fn)] = clash.get((n,fn),0)+1
    b.emit()
    print("CLASH", clash or "none"); print("REMOVED_PLANTS", removed)
    print("PLATFORM", [round(v,1) for v in centre], "distance_from_gate_m", round((centre-Vector(L.gate_transform()[0]).xy).length))
    # ---------- cameras ----------
    def cam(name,pos,target,lens):
        c = bpy.data.cameras.new(name); c.lens = lens; c.clip_end = 6000; o = bpy.data.objects.new(name,c); col("Cameras").objects.link(o)
        o.location = pos; o.rotation_euler = (Vector(target)-Vector(pos)).to_track_quat("-Z","Y").to_euler()
    v3 = lambda v,z: (v.x,v.y,z)
    cam("Cam_S3_Platform", v3(centre-d0*8+n0*1.2,2.0), v3(centre,3.0), 34)
    cam("Cam_S3_Platform_Road", v3(centre-d0*24,3.2), v3(centre+d0*6,3.6), 34)
    cam("Cam_S3_NameWall", v3(P(150,-45),17), v3(P(35,115),0.5), 34)
    mid_ = f.pt(f.L*0.8,0,0); cam("Cam_S3_NewBlocks", tuple(mid_+f.n*62-f.u*18+Vector((0,0,20))), tuple(mid_+Vector((0,0,11))), 32)
    c = bpy.data.objects["Cam_main_road"]; l = lines["SRMU_Main"][0]; i = int(len(l)*0.35)
    c.location = v3(l[i],3.5); c.rotation_euler = (Vector(v3(l[i+25],3))-c.location).to_track_quat("-Z","Y").to_euler()
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(ROOT/"Exports"/"GLB"/"SRMU_Campus_Stage3.glb"), export_format="GLB", use_visible=True, export_cameras=False, export_lights=False)
    bpy.ops.export_scene.fbx(filepath=str(ROOT/"Exports"/"FBX"/"SRMU_Campus_Stage3.fbx"), use_visible=True, object_types={"MESH","OTHER","EMPTY"}, apply_scale_options="FBX_SCALE_ALL", path_mode="COPY", embed_textures=True)
    print("SAVED", OUT)

if "--render-only" in ARGS: render(ARGS[ARGS.index("--render-only")+1:] or list(VIEWS))
else: build()
