"""Main gate, traced from the frontal photo (…351757.webp, resized to 1500x1000, cropped y 200-850).
Scale 0.03 m/px comes from the people beside the guard cabin: dimensions are ESTIMATED (about +/-20 %)."""
import bpy, math
from geo import *
from materials import mat
S, C = 0.03, "Main_Gate"
def P(px, py, y): return ((px-1040)*S, y, (530-py)*S)
def shape(name, pts, y, depth, m): return prism(name, [P(a,b,y) for a,b in pts], (0,depth,0), C, m)
def rect(name, x0, y0, x1, y1, y, depth, m): return shape(name, [(x0,y0),(x1,y0),(x1,y1),(x0,y1)], y, depth, m)
def text(name, body, px, py, y, width, height, m):
    cu = bpy.data.curves.new(name, "FONT"); cu.body = body; cu.align_x = "CENTER"; cu.size = height*S/0.72
    cu.extrude = 0.06
    o = obj(name, cu, C, m); o.location = P(px,py,y); o.rotation_euler = (math.pi/2,0,0)
    bpy.context.view_layer.update()
    o.scale.x = width*S/o.dimensions.x
    return o
def build():
    white = mat("Gate_White",(225,220,208)); black = mat("Gate_Black_Granite",(28,28,32),0.25)
    stone = mat("Gate_Stone",(150,128,105),0.9); stone2 = mat("Gate_Stone_Dark",(112,95,80),0.9)
    steel = mat("Gate_Letters",(215,218,222),0.45,0.3); iron = mat("Gate_Iron",(30,26,24),0.5,0.6)
    cabin = mat("Cabin_Wall",(200,192,176)); glass = mat("Glass",(45,60,72),0.1)
    # right-hand pylon
    rect("Pylon_Stone",975,333,1112,532, 0.0,2.2, stone)
    for r in range(22):                      # stone coursing
        z = 530-r*9
        rect(f"Pylon_Course_{r:02d}",975,z-2,1112,z, -0.02,0.03, stone2)
    rect("Pylon_Black_Spine",1100,375,1135,532, 0.1,2.0, black)
    shape("Pylon_Black_Head",[(980,237),(1095,234),(1098,318),(1075,375),(1025,375),(988,318)], -0.15,1.6, black)
    shape("Canopy_Left",[(797,322),(955,316),(1116,532),(1070,532),(925,336),(797,340)], -0.6,1.6, white)
    shape("Canopy_Right",[(1077,308),(1290,303),(1290,321),(1118,325),(1100,388),(1060,388)], -0.6,1.6, white)
    rect("Fin_Right",1058,372,1126,387, -0.6,0.9, white)
    for i,(x0,y0) in enumerate([(935,372),(938,410),(940,450),(943,490)]):
        rect(f"Fin_Left_{i}",x0,y0,x0+88,y0+13, -0.45,0.8, white)
    rect("Sign_Rail",805,314,1275,321, -0.65,0.3, black)
    text("Sign_Name","SHRI RAMSWAROOP MEMORIAL UNIVERSITY",1040,312,-0.7,450,22, steel)
    # emblem: simplified ring only, no reliable logo artwork available
    for n,r,m,d in (("Emblem_Outer",22,white,-0.2),("Emblem_Inner",16,stone2,-0.24)):
        shape(n,[(1037+r*math.cos(t*math.pi/16), 258+r*math.sin(t*math.pi/16)) for t in range(32)], d,0.05, m)
    # guard cabin and its tower
    shape("Tower_Black",[(437,307),(487,305),(482,398),(455,400),(420,490),(420,440)], 0.2,1.2, black)
    for i in range(8):
        rect(f"Tower_Louvre_{i}",482,306+i*12,520,312+i*12, 0.2,1.2, white)
    rect("Cabin_Body",440,420,568,532, 0.3,3.0, cabin)
    shape("Cabin_Frame",[(410,532),(455,398),(590,394),(584,424),(470,426),(437,532)], -0.3,3.6, white)
    rect("Cabin_Window",458,463,492,503, 0.24,0.08, glass)
    rect("Cabin_Door",535,462,556,532, 0.24,0.08, iron)
    rect("Gate_Post",560,440,600,532, -0.1,0.6, iron)
    # sliding gate and railings
    for tag,x0,x1,top in (("Main",600,975,451),("East",1125,1460,446),("East2",1460,1700,446)):
        for j,py in enumerate((top,top+12,515,526)):
            rect(f"{tag}_Rail_{j}",x0,py,x1,py+3, 0.9,0.08, iron)
        for i,px in enumerate(range(x0,x1,9)):
            rect(f"{tag}_Bar_{i:02d}",px,top+(0 if i%5==0 else 8),px+(4 if i%5==0 else 2),528, 0.9,0.06, iron)
    # low white boundary wall west of the cabin
    rect("Wall_West",100,500,410,532, 0.5,0.35, white)
    for i,px in enumerate(range(100,411,77)):
        rect(f"Wall_West_Pier_{i}",px-6,470,px+6,532, 0.4,0.5, white)
