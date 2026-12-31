"""Trees, shrubs, gardens, footpaths, road and parking markings, observed walls and props. Positions ESTIMATED."""
import bpy, math, random
from mathutils import Vector
from mathutils.geometry import intersect_point_tri_2d
from builder import Batch, Wall
import campus_layout as L
R = random.Random(11)
def inside(p, poly):
    x,y = p; c = False
    for (x0,y0),(x1,y1) in zip(poly, poly[1:]+poly[:1]):
        if (y0>y) != (y1>y) and x < (x1-x0)*(y-y0)/(y1-y0)+x0: c = not c
    return c
def segdist(p,a,b):
    p,a,b = Vector(p),Vector(a),Vector(b); e = b-a; t = max(0,min(1,(p-a).dot(e)/e.length_squared)); return (p-a-e*t).length
ROADS = { "Deva":([(390,1060),(1120,705)],12), "Main":([(528,985),(500,930),(470,840),(440,765),(400,720),(340,697),(290,665),(241,623),(190,565),(160,500)],14),
 "North":([(160,500),(140,430),(130,350),(95,270),(130,245),(170,235),(280,265)],8), "Canteen":([(322,690),(260,770),(190,840),(170,930),(210,970)],7),
 "Legal":([(355,708),(470,705)],6), "Access":([(325,690),(340,610),(365,595)],5), "Hostel":([(170,235),(188,150),(200,60)],5), "Workshop":([(160,498),(190,460),(230,410),(295,430)],5)}
def line(name): return [Vector((*L.ov(*p),0)) for p in ROADS[name][0]]
def along(name, step):
    carry = 0.0
    for a,b in zip(line(name), line(name)[1:]):
        e = b-a; u = e.normalized(); n = Vector((-u.y,u.x,0)); d = carry
        while d < e.length: yield a+u*d, u, n; d += step
        carry = d-e.length
def proto(name, kind, M):
    b = Batch("Vegetation_Prototypes")
    def cyl(r0,r1,z0,z1,m,seg=7):
        for i in range(seg):
            a0,a1 = 2*math.pi*i/seg, 2*math.pi*(i+1)/seg
            b.face([(r0*math.cos(a0),r0*math.sin(a0),z0),(r0*math.cos(a1),r0*math.sin(a1),z0),(r1*math.cos(a1),r1*math.sin(a1),z1),(r1*math.cos(a0),r1*math.sin(a0),z1)], m)
    def leaves(cz,rx,rz,count,size,m):
        for _ in range(count):
            while True:
                v = Vector((R.uniform(-1,1),R.uniform(-1,1),R.uniform(-1,1)))
                if 0.15 < v.length <= 1: break
            c = Vector((v.x*rx, v.y*rx, cz+v.z*rz))
            a = Vector((R.gauss(0,1),R.gauss(0,1),R.gauss(0,0.4))).normalized(); t = a.orthogonal().normalized()
            b.face([c+a*size, c+t*size*0.6, c-a*size, c-t*size*0.6], m)
    if kind == "round":
        cyl(0.25,0.14,0,3.4,M["bark"]); leaves(4.9,2.7,2.0,430,0.36,M["leaf1"]); leaves(5.6,2.0,1.4,170,0.32,M["leaf2"])
    elif kind == "tall":
        cyl(0.18,0.05,0,6,M["bark"])
        for i in range(6): leaves(2.0+i*0.95,1.25-i*0.17,0.8,85,0.26,M["leaf2" if i%2 else "leaf1"])
    elif kind == "palm":
        cyl(0.2,0.13,0,4.5,M["bark"])
        for k in range(10):
            a = 2*math.pi*k/10; d = Vector((math.cos(a),math.sin(a),0)); s = Vector((-d.y,d.x,0))
            P = lambda t: Vector((0,0,4.5)) + d*(3.0*t) + Vector((0,0,1.5*t-2.0*t*t))
            for i in range(6):
                t0,t1 = i/6,(i+1)/6; w0,w1 = 0.5*(1-t0),0.5*(1-t1)+0.02
                b.face([P(t0)-s*w0,P(t1)-s*w1,P(t1)+s*w1,P(t0)+s*w0], M["leaf1"])
    else:
        leaves(0.55,0.75,0.55,150,0.16,M["leaf1" if kind=="shrub" else "leaf2"])
        if kind == "flower": leaves(0.95,0.6,0.15,60,0.09,M["flower"])
    b.emit()
    objs = list(bpy.data.collections["Vegetation_Prototypes"].objects)
    new = [o for o in objs if not o.get("used")]
    bpy.ops.object.select_all(action="DESELECT")
    for o in new: o.select_set(True)
    bpy.context.view_layer.objects.active = new[0]
    if len(new) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = o.data.name = "PROTO_"+name; o["used"] = 1
    return o.data
def place(mesh, p, s, col="Vegetation"):
    c = bpy.data.collections.get(col)
    if not c: c = bpy.data.collections.new(col); bpy.context.scene.collection.children.link(c)
    o = bpy.data.objects.new(mesh.name.replace("PROTO_",""), mesh); c.objects.link(o)
    o.location = (p[0],p[1],0); o.scale = (s,s,s*R.uniform(0.85,1.15)); o.rotation_euler.z = R.uniform(0,6.28)
def build(M, footprints, fronts):
    T = {k: proto(k,k,M) for k in ("round","tall","palm","shrub","hedge","flower")}
    blocked = [[tuple(L.A(*p)) for p in P] for P in ([(940,330),(1052,322),(1062,434),(950,442)],[(510,455),(548,436),(580,505),(545,520)])]
    blocked += [[tuple(L.G(*p)) for p in P] for P in ([(100,45),(175,20),(225,120),(150,150)],[(930,190),(1000,135),(1095,175),(1065,230),(985,240)],[(640,240),(720,240),(850,410),(780,450),(630,390)])]
    def free(p, margin=4.0):
        for q in footprints:
            if inside(p,q) or min(segdist(p,a,b) for a,b in zip(q,q[1:]+q[:1])) < margin: return False
        if any(inside(p,q) for q in blocked): return False
        for n,(pts,w) in ROADS.items():
            l = line(n)
            if min(segdist(p,a.xy,b.xy) for a,b in zip(l,l[1:])) < w/2+2.0: return False
        for f in fronts:                        # keep building entrances visible
            d = Vector((p[0],p[1],0))-f.p0; u,v = d.dot(f.u), d.dot(f.n)
            if -14 < u < f.L+14 and 0 < v < 62: return False
        return True
    # tree belts visible in the map captures: (frame, polygon, number of trees)
    belts = [(L.G,[(230,240),(370,200),(370,300),(400,400),(520,430),(700,420),(830,430),(850,520),(820,640),(700,700),(560,680),(470,560),(330,470),(250,360)],130),
     (L.G,[(0,0),(110,0),(250,240),(180,300),(90,180)],35), (L.G,[(1130,60),(1200,60),(1330,480),(1240,520),(1160,320)],40),
     (L.G,[(700,680),(830,640),(900,700),(760,706)],14),
     (L.A,[(590,440),(610,400),(655,300),(645,285),(560,420)],12), (L.A,[(880,100),(960,30),(1000,80),(900,190),(820,260),(800,230)],45),
     (L.A,[(890,470),(1010,430),(1060,450),(940,540),(880,540)],30), (L.A,[(860,500),(930,500),(900,560),(850,530)],10),
     (L.A,[(400,590),(460,570),(500,600),(440,660)],18), (L.A,[(110,270),(200,290),(230,330),(140,420),(90,380)],25),
     (L.A,[(0,90),(90,40),(140,180),(60,330),(0,300)],25), (L.A,[(330,650),(560,690),(540,720),(330,720)],25),
     (L.H,[(300,420),(450,400),(640,470),(630,520),(480,480),(320,460)],55), (L.H,[(0,30),(120,0),(170,90),(60,200),(0,170)],45),
     (L.H,[(330,0),(520,0),(450,40),(300,60)],22), (L.H,[(670,640),(800,700),(860,690),(700,610)],18)]
    placed = []
    for f,P,n in belts:
        q = [tuple(f(*p)) for p in P]; xs,ys = [a for a,_ in q],[a for _,a in q]; got = 0
        for _ in range(n*40):
            if got >= n: break
            p = (R.uniform(min(xs),max(xs)), R.uniform(min(ys),max(ys)))
            if inside(p,q) and free(p) and all((p[0]-a)**2+(p[1]-c)**2 > 11 for a,c in placed):
                placed.append(p); got += 1
                place(T[R.choices(("round","tall","palm"),(8,2,1))[0]], p, R.uniform(0.8,1.25))
    b = Batch("Roads_Detail"); k = Batch("Footpaths"); med = Batch("Gardens")
    main = line("Main")
    for i,(p,u,n) in enumerate(along("Main",1.5)):
        w = lambda batch: Wall(batch,(p.x,p.y),((p+u).x,(p+u).y))
        wm = w(b)
        if i % 18 > 1 and i > 8:                     # planted median with yellow/black kerbs
            for d in (-0.9,0.7): wm.box(0,1.5,0.1,0.4,d,d+0.2,M["kerby" if i%2 else "kerbb"])
            wm.box(0,1.5,0.1,0.32,-0.7,0.7,M["grass"])
            if i % 6 == 0: place(T["shrub"], (p.x,p.y), 0.8)
        for side in ((-7.0,6.8) if i > 16 else ()):
            wm.box(0,1.5,0.1,0.34,side,side+0.2,M["kerby" if i%2 else "kerbb"])
        for side in (-3.9,3.8):
            if i % 4 < 2: wm.box(0,1.5,0.1,0.115,side,side+0.12,M["paint"])
        for side in ((-10.2,7.6) if i > 16 else ()): w(k).box(0,1.55,0,0.09,side,side+2.4,M["paver"])
    for i,(p,u,n) in enumerate(along("Main",9)):
        for side in (-12.0,11.5):
            q = p+n*side
            if i > 3 and free((q.x,q.y),3): place(T["tall" if i%3 == 0 else "round"], (q.x,q.y), R.uniform(0.55,0.8))
    for name in ("Canteen","North","Hostel","Deva"):
        for i,(p,u,n) in enumerate(along(name,3.0)):
            if i % 2 == 0: Wall(b,(p.x,p.y),((p+u).x,(p+u).y)).box(0,2.4,0.14,0.155,-0.07,0.07,M["paint"])
    dv = line("Deva"); u = (dv[1]-dv[0]).normalized(); c = dv[0].lerp(dv[1],0.31); z = Wall(b,(c.x,c.y),((c+u).x,(c+u).y))
    for i in range(10): z.box(-2.5,2.5,0.14,0.162,-5.5+i*1.15,-4.95+i*1.15,M["paint"])
    def bays(f, p0, p1, n):
        a,c = Vector((*f(*p0),0)), Vector((*f(*p1),0)); w = Wall(k,(a.x,a.y),(c.x,c.y))
        w.box(0,w.L,0,0.06,-6,6,M["paver"])
        for i in range(n+1): w.box(i*w.L/n-0.06,i*w.L/n+0.06,0.06,0.075,0.8,5.6,M["paint"]); w.box(i*w.L/n-0.06,i*w.L/n+0.06,0.06,0.075,-5.6,-0.8,M["paint"])
    bays(L.A,(470,690),(545,615),14); bays(L.G,(880,640),(1040,555),12)
    def path(f,a,c,width):
        p,q = Vector((*f(*a),0)), Vector((*f(*c),0)); w = Wall(k,(p.x,p.y),(q.x,q.y)); w.box(0,w.L,0.005,0.1,-width/2,width/2,M["paver"]); return w
    # formal garden (parterre) west of the grey-roofed shed, from capture 023209
    gq = [Vector((*L.A(*p),0)) for p in ((300,420),(370,355),(430,400),(360,480))]
    med.prism([(v.x,v.y) for v in gq],0,0.07,M["grass"])
    at = lambda s,t: gq[0].lerp(gq[1],s).lerp(gq[3].lerp(gq[2],s),t)
    for s in (0.02,0.34,0.66,0.98):
        a,c = at(s,0.02),at(s,0.98); Wall(k,a.xy,c.xy).box(0,(c-a).length,0.07,0.11,-0.9,0.9,M["paver"])
    for t in (0.02,0.5,0.98):
        a,c = at(0.02,t),at(0.98,t); Wall(k,a.xy,c.xy).box(0,(c-a).length,0.07,0.12,-0.9,0.9,M["paver"])
    for s in (0.18,0.5,0.82):
        for t in (0.26,0.74):
            for i in range(8):
                v = at(s,t)+Vector((math.cos(i*0.785),math.sin(i*0.785),0))*3.2; place(T["hedge"],(v.x,v.y),0.9)
    path(L.G,(690,330),(880,500),3); path(L.G,(650,560),(720,600),3)
    path(L.A,(690,490),(760,430),3); path(L.A,(640,470),(700,520),2.5)
    for r,n,kind in ((68,48,"shrub"),(56,36,"flower"),(30,20,"hedge")):
        for i in range(n):
            a = 2*math.pi*i/n; v = L.G(765+r*math.cos(a),510+r*math.sin(a)); place(T[kind],v,0.7)
    for i in range(14): a = 2*math.pi*i/14; place(T["palm"],L.G(600+55*math.cos(a),535+55*math.sin(a)),0.8)
    for key,w in fronts_named.items():
        for side in (-1,1):
            for i in range(9):
                u = -1.5-i*1.1 if side < 0 else w.L+1.5+i*1.1
                v = w.pt(u,0,7.0); place(T["flower" if i%2 else "shrub"],(v.x,v.y),0.9)
    # tennis chain-link fence, nets and courts' posts
    fence = Batch("Boundary_Walls_and_Fences")
    tq = [L.A(*p) for p in ((946,335),(1047,325),(1056,430),(955,438))]
    for a,c in zip(tq,tq[1:]+tq[:1]):
        w = Wall(fence,a,c)
        for z in (0.4,1.6,3.0): w.box(0,w.L,z,z+0.05,0,0.05,M["iron"])
        u = 0.0
        while u <= w.L: w.box(u,u+0.04 if int(u*2)%6 else u+0.12,0,3.0,0,0.04,M["iron"]); u += 0.5
    # site wall visible north of the Gargi cluster
    for a,c in (((215,75),(262,68)),((262,68),(418,200))):
        w = Wall(fence,L.H(*a),L.H(*c)); w.box(0,w.L,0,1.8,-0.12,0.12,M["weather"])
        for i in range(int(w.L//3)+1): w.box(i*3,i*3+0.35,0,2.0,-0.2,0.2,M["weather"])
    # volleyball posts and net, basketball hoops
    for a,c in (((140,48),(175,142)),):
        pass
    vc = [Vector((*L.G(*p),0)) for p in ((110,50),(165,30),(215,115),(160,140))]
    a,c = vc[0].lerp(vc[3],0.5), vc[1].lerp(vc[2],0.5); w = Wall(fence,a.xy,c.xy)
    for u in (0,w.L): w.box(u-0.07,u+0.07,0,2.55,-0.07,0.07,M["steel"])
    for z in (1.5,1.75,2.0,2.25,2.43): w.box(0,w.L,z,z+0.03,0,0.02,M["paint"])
    bc = [Vector((*L.A(*p),0)) for p in ((515,455),(545,440),(575,500),(545,515))]
    for a,c in ((bc[0].lerp(bc[1],0.5),bc[3].lerp(bc[2],0.5)),(bc[3].lerp(bc[2],0.5),bc[0].lerp(bc[1],0.5))):
        w = Wall(fence,a.xy,c.xy); w.box(0.5,0.65,0,3.3,-0.07,0.07,M["iron"]); w.box(1.3,1.4,2.8,3.9,-0.9,0.9,M["paint"]); w.box(0.6,1.3,3.0,3.1,-0.05,0.05,M["iron"])
    for x in (b,k,med,fence): x.emit()
    # Nescafe kiosk (photo); location assumed near Legal Studies from photo timestamps
    kb = Batch("Props_Kiosk_position_assumed"); a,c = L.A(878,500), L.A(890,497)
    w = Wall(kb,a,c); w.box(0,3.2,0,3.0,-2.4,0,M["nred"]); w.box(0,3.2,0,1.6,0,0.03,M["pink"]); w.box(0.7,2.5,1.3,2.4,0.03,0.08,M["glass"]); w.box(-0.3,3.5,3.0,3.4,-2.6,1.2,M["gold"])
    kb.emit(); w.text("NESCAFÉ",1.6,2.55,0.1,0.35,2.6,M["letter"],"Props_Kiosk_position_assumed")
    # curved red name wall (photo); placed beside the circular garden, position assumed
    nw = Batch("Props_Name_Wall_position_assumed")
    def arc(i): a = math.radians(195+i*9); return L.G(765+92*math.cos(a),510+92*math.sin(a))
    for i in range(10):
        w = Wall(nw,arc(i),arc(i+1)); w.box(0,w.L,0,0.9,-0.25,0.25,M["granite"]); w.box(0,w.L,0.9,3.1,-0.2,0.2,M["red"])
    nw.emit()
    mid = Vector((*arc(4),0)).lerp(Vector((*arc(6),0)),0.5); out = mid-Vector((*L.G(765,510),0))
    a,c = arc(3), arc(7); w = Wall(nw,a,c,out=(out.x,out.y))
    off = (mid-(w.p0+w.u*w.L/2)).dot(w.n)+0.75
    for j,t in enumerate(("SHRI RAMSWAROOP","MEMORIAL UNIVERSITY")): w.text(t,w.L/2,2.3-j*0.8,off,0.55,w.L*0.95,M["steel"],"Props_Name_Wall_position_assumed")
fronts_named = {}
