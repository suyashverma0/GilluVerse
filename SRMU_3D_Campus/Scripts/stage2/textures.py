"""Procedural tileable textures (colour + normal) and textured PBR materials. Nothing is taken from map imagery."""
import bpy, numpy as np
from PIL import Image
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; TEX = ROOT/"Textures"
rng = np.random.default_rng(7); N = 512
TILE = {}
def noise(cells):
    g = rng.random((cells,cells))
    im = Image.fromarray((np.tile(g,(3,3))*255).astype(np.uint8)).resize((3*N,3*N), Image.BICUBIC)
    return np.asarray(im,float)[N:2*N,N:2*N]/255-0.5
def make(name, rgb, amp=18, grain=10, stain=0, pattern=None, rough=0.85, metres=3.0, bump=2.0, metal=0.0):
    h = noise(8)*0.6 + noise(64)*0.4; fine = noise(256)
    col = np.array(rgb,float) + (h*amp*2 + fine*grain*2)[...,None]
    height = h*0.3 + fine
    if stain: col -= (np.clip(noise(5)+noise(23),0,1)*stain*2)[...,None]
    y,x = np.mgrid[0:N,0:N]
    if pattern == "paver":
        row = y//64; xx = (x + (row%2)*64 + (8*np.sin(y/10)).astype(int))%N
        joint = ((y%64)<4)|((xx%128)<4)
        tone = ((row*3 + xx//128)%3)
        col[tone==1] *= np.array([0.78,0.78,0.8]); col[tone==2] *= np.array([1.08,0.92,0.88])
        col[joint] *= 0.6; height[joint] -= 0.8
    if pattern == "stone":
        row = y//42; xx = (x + row*97)%N; joint = ((y%42)<4)|((xx%170)<3)
        col *= (1 + 0.16*np.sin(row*2.3 + (xx//170)*4.1))[...,None]; col[joint] *= 0.6; height[joint] -= 1
    Image.fromarray(np.clip(col,0,255).astype(np.uint8)).save(TEX/f"{name}_color.png")
    dx = (np.roll(height,-1,1)-np.roll(height,1,1))*bump; dy = (np.roll(height,1,0)-np.roll(height,-1,0))*bump
    n = np.dstack((-dx,-dy,np.ones_like(dx))); n /= np.linalg.norm(n,axis=2,keepdims=True)
    Image.fromarray(((n*0.5+0.5)*255).astype(np.uint8)).save(TEX/f"{name}_normal.png")
    return textured(name, TEX/f"{name}_color.png", TEX/f"{name}_normal.png", rough, metres, metal)
def textured(name, color, normal=None, rough=0.8, metres=1.0, metal=0.0):
    m = bpy.data.materials.new("S2_"+name); m.use_nodes = True; nt = m.node_tree
    b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(str(color)); t.image.pack()
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    if normal:
        tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = bpy.data.images.load(str(normal)); tn.image.pack()
        tn.image.colorspace_settings.name = "Non-Color"
        nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = 0.6
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    TILE[m.name] = metres
    return m
def plain(name, rgb, rough=0.6, metal=0.0):
    m = bpy.data.materials.new("S2_"+name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = tuple((c/255)**2.2 for c in rgb)+(1,)
    b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    TILE[m.name] = 1.0
    return m
def library():
    TEX.mkdir(exist_ok=True)
    return dict(
        white=make("plaster_white",(218,216,208),7,5,stain=14), weather=make("plaster_weathered",(208,207,200),10,6,stain=28,metres=13),
        yellow=make("plaster_yellow",(232,172,84),8,5,stain=10), grey=make("plaster_grey",(160,162,168),7,6,stain=10),
        concrete=make("concrete",(165,163,156),18,14,stain=35), roof=make("roof_concrete",(150,146,136),16,14,stain=40,metres=6),
        asphalt=make("asphalt",(82,82,86),8,28,metres=4,rough=0.92), grass=make("grass",(92,116,54),30,34,metres=7,rough=0.95),
        soil=make("dry_ground",(150,132,98),20,25,metres=8,rough=0.95), paver=make("paver",(168,128,112),10,14,pattern="paver",metres=2.4),
        stone=make("stone_cladding",(150,130,108),18,16,pattern="stone",metres=2.0), granite=make("granite",(34,34,38),6,26,rough=0.22,bump=0.3,metres=1.5),
        red=make("red_panel",(196,32,34),4,3,rough=0.4,metres=4), clay=make("court_clay",(166,88,74),8,16,metres=5),
        court=make("court_blue",(94,112,138),6,12,metres=5), bark=make("bark",(96,80,62),25,30,metres=1,bump=4),
        glass=plain("glass",(48,66,82),0.08,0.35), frame=plain("window_frame",(70,52,44),0.45,0.4), iron=plain("iron",(34,30,28),0.45,0.7),
        steel=plain("steel",(190,194,200),0.3,0.9), letter=plain("letter_white",(238,238,232),0.5), paint=plain("road_paint",(232,232,225),0.6),
        kerby=plain("kerb_yellow",(225,180,35),0.6), kerbb=plain("kerb_black",(35,35,35),0.6), teal=plain("teal_paint",(30,140,135),0.5),
        solar=plain("solar_panel",(28,40,70),0.2,0.5), greenroof=plain("green_roof_sheet",(70,120,105),0.35,0.4),
        leaf1=plain("leaf_dark",(58,98,40),0.7), leaf2=plain("leaf_light",(100,140,52),0.7), flower=plain("flowers",(200,60,110),0.7),
        pink=plain("kiosk_pink",(214,60,100),0.4), nred=plain("kiosk_red",(170,20,30),0.4), gold=plain("kiosk_yellow",(232,185,40),0.5))
