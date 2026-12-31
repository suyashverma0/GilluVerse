"""Batched geometry: one mesh per (collection, material), world-scaled box UVs."""
import bpy, math
from mathutils import Vector
import textures
class Batch:
    def __init__(s, col): s.col, s.d = col, {}
    def face(s, pts, m):
        v,f,uv = s.d.setdefault(m.name, ([],[],[]))
        p = [Vector(q) for q in pts]; n = (p[1]-p[0]).cross(p[2]-p[0])
        a = max(range(3), key=lambda i: abs(n[i])); i,j = [k for k in range(3) if k != a]
        t = textures.TILE[m.name]
        f.append(list(range(len(v), len(v)+len(p)))); v.extend(p); uv.extend((q[i]/t, q[j]/t) for q in p)
    def prism(s, pts, z0, z1, m, top=None):
        a = sum(x0*y1-x1*y0 for (x0,y0),(x1,y1) in zip(pts, pts[1:]+pts[:1]))
        if a < 0: pts = pts[::-1]
        for (x0,y0),(x1,y1) in zip(pts, pts[1:]+pts[:1]): s.face([(x0,y0,z0),(x1,y1,z0),(x1,y1,z1),(x0,y0,z1)], m)
        s.face([(x,y,z1) for x,y in pts], top or m); s.face([(x,y,z0) for x,y in pts[::-1]], m)
    def emit(s):
        c = bpy.data.collections.get(s.col)
        if not c: c = bpy.data.collections.new(s.col); bpy.context.scene.collection.children.link(c)
        for name,(v,f,uv) in s.d.items():
            me = bpy.data.meshes.new(f"{s.col}_{name}"); me.from_pydata(v, [], f)
            layer = me.uv_layers.new(name="UVMap")
            for i,l in enumerate(layer.data): l.uv = uv[i]
            me.materials.append(bpy.data.materials[name]); me.update()
            c.objects.link(bpy.data.objects.new(me.name, me))
        s.d = {}
class Wall:
    """Local frame on a wall: u along it, z up, d outwards."""
    def __init__(s, batch, p0, p1, out=None):
        s.b = batch; s.p0 = Vector((*p0,0)); e = Vector((*p1,0))-s.p0; s.L = e.length; s.u = e/s.L
        s.n = Vector((s.u.y,-s.u.x,0))
        if out is not None and s.n.dot(Vector((*out,0))) < 0:
            s.p0 = Vector((*p1,0)); s.u = -s.u; s.n = -s.n
    def pt(s,u,z,d): return s.p0 + s.u*u + s.n*d + Vector((0,0,z))
    def box(s,u0,u1,z0,z1,d0,d1,m):
        c = lambda u,z,d: s.pt(u,z,d)
        F = [[c(u0,z0,d1),c(u1,z0,d1),c(u1,z1,d1),c(u0,z1,d1)], [c(u1,z0,d0),c(u0,z0,d0),c(u0,z1,d0),c(u1,z1,d0)],
             [c(u0,z0,d0),c(u0,z0,d1),c(u0,z1,d1),c(u0,z1,d0)], [c(u1,z0,d1),c(u1,z0,d0),c(u1,z1,d0),c(u1,z1,d1)],
             [c(u0,z1,d1),c(u1,z1,d1),c(u1,z1,d0),c(u0,z1,d0)], [c(u0,z0,d0),c(u1,z0,d0),c(u1,z0,d1),c(u0,z0,d1)]]
        for f in F: s.b.face(f,m)
    def window(s,u0,u1,z0,z1,M,frame="frame",panes=3,d=0.0):
        s.box(u0,u1,z0,z1,d,d+0.03,M["glass"])
        for i in range(panes+1):
            u = u0+(u1-u0)*i/panes; s.box(u-0.04,u+0.04,z0,z1,d,d+0.09,M[frame])
        for z in (z0,z1,z0+(z1-z0)*0.72): s.box(u0-0.04,u1+0.04,z-0.04,z+0.04,d,d+0.1,M[frame])
    def text(s,body,u,z,d,height,width,m,col):
        cu = bpy.data.curves.new(body,"FONT"); cu.body = body; cu.align_x = "CENTER"; cu.size = height/0.72; cu.extrude = 0.04
        cu.materials.append(m)
        o = bpy.data.objects.new("Sign_"+body, cu); bpy.data.collections[col].objects.link(o)
        o.location = s.pt(u,z,d)
        o.rotation_euler = (math.pi/2, 0, math.atan2(s.u.y, s.u.x))
        bpy.context.view_layer.update()
        if width and o.dimensions.x > width: o.scale.x = width/o.dimensions.x
        return o
