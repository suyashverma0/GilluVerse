"""Facades traced by eye from the user's photos. Photographed fronts are detailed; unseen sides repeat the
photographed window pattern and are ESTIMATED. No B-number is assigned to any building."""
import bpy
from mathutils import Vector
from builder import Batch, Wall
import campus_layout as L
def pts(f, P): 
    q = [f(*p) for p in P]
    a = sum(x0*y1-x1*y0 for (x0,y0),(x1,y1) in zip(q,q[1:]+q[:1]))
    return q if a > 0 else q[::-1]
def walls(b, q):
    for p0,p1 in zip(q,q[1:]+q[:1]):
        yield Wall(b,p0,p1)      # outward for counter-clockwise polygons
def same(w, f, p0, p1):
    a, c = Vector((*f(*p0),0)), Vector((*f(*p1),0)); e = w.p0 + w.u*w.L
    return min((w.p0-a).length+(e-c).length, (w.p0-c).length+(e-a).length) < 0.1
def parapet(b, q, h, M, m="white", th=1.0):
    for w in walls(b,q): w.box(-0.15,w.L+0.15,h,h+th,-0.25,0.2,M[m])
def solar(b, w, M, h, rows=3):
    for r in range(rows):
        u = 2.0
        while u+3.2 < w.L-2:
            d = -3.0-r*2.6
            b.face([w.pt(u,h+0.35,d),w.pt(u+3,h+0.35,d),w.pt(u+3,h+1.0,d-1.5),w.pt(u,h+1.0,d-1.5)], M["solar"])
            w.box(u+1.45,u+1.55,h,h+0.65,d-0.8,d-0.7,M["iron"]); u += 3.3
def steps(w,u0,u1,M):
    for i in range(3): w.box(u0,u1,0,0.6-i*0.2,i*0.4,(i+1)*0.4,M["concrete"])
def railing(w,u0,u1,d,z,M):
    w.box(u0,u1,z+1.0,z+1.07,d,d+0.07,M["steel"]); w.box(u0,u1,z+0.55,z+0.59,d,d+0.04,M["steel"])
    u = u0
    while u <= u1: w.box(u,u+0.06,z,z+1.05,d,d+0.06,M["steel"]); u += 1.6

# ---------------- Institute of Legal Studies: G+6, yellow with white ribbed pilasters ----------------
def legal(M):
    col = "BLD_Institute_of_Legal_Studies"; b = Batch(col); FH = 3.3; H = 7*FH
    q = pts(L.A,[(752,408),(775,395),(905,405),(900,478),(860,480),(850,505),(752,480)])
    b.prism(q,0,H,M["yellow"],M["roof"]); front = None
    for w in walls(b,q):
        is_front = same(w,L.A,(752,480),(850,505))
        core = (w.L*0.57, w.L*0.79) if is_front else None
        spans = [(0,core[0]),(core[1],w.L)] if core else [(0,w.L)]
        w.box(0,w.L,6*FH,H,0.02,0.12,M["white"])
        for a0,a1 in spans:
            n = max(1,round((a1-a0)/5.6)); bw = (a1-a0)/n
            for i in range(n+1):                              # ribbed pilaster
                u = min(max(a0+i*bw, a0+0.55), a1-0.55)
                w.box(u-0.55,u+0.55,0,H,0.1,0.3,M["white"])
                for k in (-0.35,0,0.35): w.box(u+k-0.07,u+k+0.07,0,H,0.3,0.42,M["white"])
            for i in range(n):
                u0,u1 = a0+i*bw+1.05, a0+(i+1)*bw-1.05
                if u1-u0 < 1: continue
                for fl in range(0 if not is_front else 1, 7):
                    z = fl*FH
                    w.window(u0,u1,z+1.15,z+2.45,M,d=0.02 if fl < 6 else 0.13)
                    if fl < 6: w.box(u0-0.5,u1+0.5,z+2.55,z+2.7,0,0.75,M["white"])
                    else:                                      # projecting boxes on the top floor
                        w.box(u0-0.25,u1+0.25,z+0.8,z+1.05,0.1,0.8,M["white"]); w.box(u0-0.25,u1+0.25,z+2.55,z+2.85,0.1,0.8,M["white"])
                        for s in (u0-0.25,u1+0.07): w.box(s,s+0.18,z+1.05,z+2.55,0.1,0.8,M["white"])
        if is_front: front = w
        elif w.L > 25: solar(b,w,M,H)
    parapet(b,q,H,M)
    w = front; c0,c1 = w.L*0.57, w.L*0.79
    w.box(c0,c1,0,H+1.5,0.0,0.08,M["white"])
    for fl in range(1,8):                                     # central balconies, sloped undersides
        z = fl*FH; m = M["yellow"] if fl < 5 else M["white"]
        b.face([w.pt(c0,z-0.55,0.1),w.pt(c1,z-0.55,0.1),w.pt(c1,z,1.7),w.pt(c0,z,1.7)], m)
        w.box(c0,c1,z,z+1.05,1.45,1.7,m)
        for u in (c0,c1-0.15):
            w.box(u,u+0.15,z,z+1.05,0.05,1.7,m)
        if fl < 7: w.window(c0+1.2,c0+2.6,z+0.1,z+2.3,M,panes=2,d=0.1)
    e0,e1 = w.L*0.34, w.L*0.90                                # entrance canopy
    w.box(e0,e1,3.7,4.7,0,5.0,M["yellow"]); w.box(e0+0.3,e1-1.5,4.7,6.2,4.8,5.05,M["red"])
    w.text("INSTITUTE OF LEGAL STUDIES",(e0+e1)/2-0.6,5.05,5.12,0.8,(e1-e0)-2.8,M["letter"],col) if False else None
    w.box(c0-0.3,c1+2.0,0.6,3.7,0.1,0.45,M["red"])
    w.box(c0-3.2,c0-0.8,0.6,3.0,0.02,0.08,M["glass"])
    for u in (c0-3.2,c0-2.0,c0-0.8): w.box(u-0.05,u+0.05,0.6,3.0,0.08,0.14,M["frame"])
    w.box(e1-2.0,e1-1.4,0,3.7,4.2,4.8,M["white"])
    steps(w,e0+1,e1-3,M); railing(w,1.0,e0,1.6,0.3,M); w.box(1.0,e0,0,0.3,0,1.8,M["concrete"])
    for u in (2.0,3.3,w.L*0.3): w.box(u,u+0.9,3.9,4.5,0.45,0.9,M["white"])
    b.emit()
    w2 = Wall(b, (w.p0.x,w.p0.y), ((w.p0+w.u*w.L).x,(w.p0+w.u*w.L).y), out=(w.n.x,w.n.y))
    w2.text("INSTITUTE OF LEGAL STUDIES",(e0+e1)/2-0.6,5.0,5.12,0.82,(e1-e0)-2.8,M["letter"],col)
    w2.text("B",(c0+c1)/2+0.6,2.35,0.52,0.9,None,M["letter"],col); w2.text("ACADEMIC",(c0+c1)/2+0.6,1.55,0.52,0.38,c1-c0,M["letter"],col)
    return front

# ---------------- Grey academic block: G+6, white concrete grid over grey panels, V-shaped front -------
def grey(M):
    col = "BLD_Grey_Academic_Block_B_number_unknown"; b = Batch(col); FH = 3.3; H = 7*FH
    P = [(550,565),(610,548),(640,605),(690,615),(695,660),(640,690),(600,660),(575,640)]
    q = pts(L.A,P); b.prism(q,0,H,M["grey"],M["roof"])
    corner = Vector(L.A(640,605)); fronts = []
    for w in walls(b,q):
        f1, f2 = same(w,L.A,(610,548),(640,605)), same(w,L.A,(640,605),(690,615))
        a0,a1 = 0.0, w.L
        if f1 or f2:
            if (Vector((w.p0.x,w.p0.y))-corner).length < 0.1: a0 = 4.0
            else: a1 = w.L-4.0
            fronts.append(w)
        n = max(1,round((a1-a0)/4.6)); bw = (a1-a0)/n
        for fl in range(8): w.box(a0,a1,fl*FH-0.14,fl*FH+0.14,0,0.55,M["white"])
        for i in range(n+1):
            u = a0+i*bw
            w.box(u-0.14,u+0.14,0,H+1.3,0,0.6,M["white"])
            if i < n:
                mid = u+bw*0.68                                  # wide window bay + narrow blank bay
                w.box(mid-0.1,mid+0.1,0,H,0,0.55,M["white"])
                for fl in range(7):
                    w.window(u+0.28,mid-0.2,fl*FH+1.35,fl*FH+2.85,M,panes=4,d=0.02)
                    if (i*3+fl) % 7 == 2: w.box(mid-1.2,mid-0.3,fl*FH+0.55,fl*FH+1.15,0.05,0.5,M["white"])
        if not (f1 or f2) and w.L > 18: solar(b,w,M,H)
    parapet(b,q,H,M,"grey",1.1)
    ends = []
    for w in fronts:
        near0 = (Vector((w.p0.x,w.p0.y))-corner).length < 0.1
        p = w.pt(4.0 if near0 else w.L-4.0,0,0.3); ends.append((p.x,p.y))
    out = sum((w.n for w in fronts), Vector((0,0,0))).normalized()
    core = Wall(b,ends[0],ends[1],out=(out.x,out.y))
    for fl in range(1,8):
        z = fl*FH
        core.box(0,core.L,z-0.25,z+0.35,-0.4,0.25,M["concrete"])
        if fl < 7:
            u = 0.15
            while u < core.L: core.box(u,u+0.05,z+0.35,z+FH-0.25,0.15,0.2,M["iron"]); u += 0.42
            for dz in (1.0,1.7,2.4): core.box(0,core.L,z+dz,z+dz+0.04,0.15,0.2,M["iron"])
    core.box(core.L*0.1,core.L*0.9,3.7,5.3,0,6.0,M["concrete"])   # entrance canopy
    core.box(core.L*0.74-0.25,core.L*0.74+0.25,0,3.7,5.2,5.7,M["concrete"])
    core.box(core.L*0.3,core.L*0.75,0.6,3.7,0.6,0.9,M["red"])
    core.box(core.L*0.08,core.L*0.28,0.6,3.0,0.5,0.56,M["glass"])
    steps(core,core.L*0.1,core.L*0.9,M); railing(core,-3,core.L*0.1,2.0,0.3,M)
    b.emit()
    core.text("B",core.L*0.52,2.4,0.95,0.95,None,M["letter"],col); core.text("ACADEMIC",core.L*0.52,1.55,0.95,0.4,core.L*0.4,M["letter"],col)
    return core

# ---------------- Gargi Girls Hostel: G+6, weathered white, two tall stair towers ----------------
def gargi(M):
    col = "BLD_Gargi_Girls_Hostel"; b = Batch(col); FH = 3.2; H = 7*FH
    S = [(120,275),(122,245),(150,232),(232,305),(285,228),(315,215),(340,240),(255,362),(225,355)]
    N = [(162,210),(235,118),(270,110),(378,200),(360,230),(268,155),(185,245)]
    front = None
    for P in (S,N):
        q = pts(L.H,P); b.prism(q,0,H,M["weather"],M["roof"])
        for w in walls(b,q):
            is_front = P is S and same(w,L.H,(340,240),(255,362))
            if is_front: front = w
            towers = [(0.17,0.32),(0.61,0.73)] if is_front else []
            n = int((w.L-1)//3.4)
            for i in range(n):
                u = (w.L-n*3.4)/2+i*3.4
                if any(t0*w.L-1.5 < u+1.7 < t1*w.L+1.5 for t0,t1 in towers): continue
                for fl in range(7):
                    z = fl*FH; w.window(u+0.9,u+2.4,z+1.0,z+2.4,M,panes=2,d=0.02)
                    w.box(u+0.75,u+2.55,z+0.82,z+0.98,0,0.3,M["weather"])
                    if i % 3 == 1: w.box(u+0.35,u+2.95,z+0.3,z+0.98,0,0.55,M["weather"])
            for t0,t1 in towers:
                top = H+(5.0 if t0 < 0.5 else 3.5)
                w.box(t0*w.L,t1*w.L,0,top,-1.0,1.5,M["weather"])
                for fl in range(7): w.window(t1*w.L-1.3,t1*w.L-0.5,fl*FH+1.1,fl*FH+2.3,M,panes=1,d=1.5)
            if w.L > 8:
                for i in range(int(w.L//9)):
                    w.box(4+i*9,5.4+i*9,H,H+1.3,-3.6,-2.2,M["white"])   # roof water tanks
        parapet(b,q,H,M,"weather",0.9)
    w = front
    w.box(w.L*0.07,w.L*0.27,3.0,3.5,0,4.0,M["white"]); w.box(w.L*0.08,w.L*0.26,3.5,4.6,3.8,4.05,M["red"])
    for u in (w.L*0.08,w.L*0.25): w.box(u,u+0.3,0,3.0,3.5,3.8,M["white"])
    u = -2.0                                                      # front wall and teal gate
    while u < w.L+2:
        if w.L*0.05 < u < w.L*0.27:
            w.box(u,u+0.12,0,2.2,9,9.08,M["iron"]); w.box(u,u+0.45,0.15,1.1,9.0,9.05,M["teal"]); u += 0.45
        else:
            w.box(u,u+1.0,0,1.5,9,9.3,M["white"]); w.box(u+0.45,u+0.55,1.5,2.0,9.1,9.2,M["iron"]); w.box(u,u+1,1.85,1.92,9.1,9.2,M["iron"]); u += 1.0
    b.emit()
    w.text("GARGI GIRLS HOSTEL",w.L*0.17,3.75,4.1,0.55,w.L*0.17,M["letter"],col)
    return front

# ---------------- Administrative Block: 3 storeys, yellow, red name canopy ----------------
def admin(M):
    col = "BLD_Administrative_Block"; b = Batch(col); FH = 3.7; H = 3*FH
    P = [(370,190),(440,185),(445,90),(690,75),(700,245),(635,255),(600,300),(650,380),(545,385),(500,415),(405,390),(400,295),(370,290)]
    q = pts(L.G,P); b.prism(q,0,H,M["yellow"],M["roof"]); front = None
    for w in walls(b,q):
        is_front = same(w,L.G,(600,300),(650,380))
        if is_front: front = w
        n = int(w.L//3.2)
        for i in range(n):
            u = (w.L-n*3.2)/2+i*3.2
            for fl in range(3):
                if is_front and fl == 0: continue
                z = fl*FH; w.window(u+0.8,u+2.4,z+1.1,z+2.7,M,panes=2,d=0.02)
                w.box(u+0.6,u+2.6,z+2.8,z+2.95,0,0.55,M["yellow"])
            if i % 2 == 0: w.box(u,u+0.45,0,H,0,0.3,M["yellow"])
        for fl in (1,2,3): w.box(0,w.L,fl*FH-0.12,fl*FH+0.1,0,0.18,M["yellow"])
    parapet(b,q,H,M,"yellow",0.9)
    w = front
    w.box(-1,w.L+1,3.6,4.0,0,5.5,M["yellow"]); w.box(-1,w.L+1,3.6,4.8,5.3,5.6,M["red"])
    for u in (-0.8,w.L*0.33,w.L*0.66,w.L+0.3): w.box(u,u+0.5,0,3.6,4.8,5.3,M["yellow"])
    w.box(1,w.L-1,0.3,3.2,0.02,0.1,M["glass"])
    u = 1.0
    while u <= w.L-1: w.box(u-0.05,u+0.05,0.3,3.2,0.1,0.16,M["frame"]); u += 1.5
    steps(w,1,w.L-1,M)
    # green barrel roof seen in the map capture
    c = [Vector((*L.G(*p),0)) for p in ((455,200),(545,195),(545,285),(455,285))]
    import math
    def arc(a,c2,t): p = a.lerp(c2,t); p.z = H+0.6+2.2*math.sin(math.pi*t); return p
    for i in range(10):
        b.face([arc(c[0],c[1],i/10),arc(c[0],c[1],(i+1)/10),arc(c[3],c[2],(i+1)/10),arc(c[3],c[2],i/10)][::-1], M["greenroof"])
    b.emit()
    w.text("ADMINISTRATIVE BLOCK",w.L/2,3.85,5.68,0.8,w.L,M["letter"],col)
    return front

def build(M):
    return dict(legal=legal(M), grey=grey(M), gargi=gargi(M), admin=admin(M))
