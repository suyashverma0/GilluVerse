import bpy, bmesh
def collection(name):
    c = bpy.data.collections.get(name)
    if not c:
        c = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c)
    return c
def obj(name, data, col, m=None):
    o = bpy.data.objects.new(name, data); collection(col).objects.link(o)
    if m: data.materials.append(m)
    return o
def prism(name, bottom, offset, col, m):
    """Extrude a planar polygon (list of xyz) by offset vector."""
    bm = bmesh.new()
    a = [bm.verts.new(p) for p in bottom]
    b = [bm.verts.new([p[i]+offset[i] for i in range(3)]) for p in bottom]
    n = len(a)
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(n): bm.faces.new((a[i], a[(i+1)%n], b[(i+1)%n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return obj(name, me, col, m)
def box(name, x0, x1, y0, y1, z0, z1, col, m):
    return prism(name, [(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0)], (0,0,z1-z0), col, m)
