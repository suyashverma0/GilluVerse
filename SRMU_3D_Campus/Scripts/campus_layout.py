"""Campus plan. Points are pixels read from the user's north-up map captures, converted to a common frame.
All positions are ESTIMATED (roughly +/-10 m). PROVISIONAL: replace with OpenStreetMap data before any public release."""
import bpy, math
from mathutils import Vector
from geo import *
from materials import mat
M = 0.649   # metres per overview pixel (tennis court = 23.77 m)
def ov(u,v): return ((u-400)*M, (650-v)*M)
def A(u,v): return ov(0.555*u-9, 0.555*v+418)        # capture 023209
def G(u,v): return ov(0.2775*u+264, 0.2775*v+818)    # capture 023107
def H(u,v): return ov(0.49*u-22, 0.49*v+51)          # capture 023233
def poly(name, f, pts, z0, z1, col, m):
    return prism(name, [(*f(*p), z0) for p in pts], (0,0,z1-z0), col, m)
def road(name, pts, width, m, z=0.1):
    p = [Vector(ov(*q)) for q in pts]
    for i,(a,b) in enumerate(zip(p,p[1:])):
        d = (b-a).normalized(); n = Vector((-d.y,d.x))*width/2; a2,b2 = a-d*width*0.3, b+d*width*0.3
        zz = z + i*0.001
        prism(f"{name}_{i:02d}", [(*(a2+n),zz-0.1),(*(b2+n),zz-0.1),(*(b2-n),zz-0.1),(*(a2-n),zz-0.1)], (0,0,0.1), "Roads", m)
def build():
    ground=mat("Ground_Grass",(96,112,66),0.95); asphalt=mat("Asphalt",(78,78,82),0.9); paving=mat("Paving",(160,128,112),0.9)
    grey=mat("Massing_Unknown",(172,170,166)); yellow=mat("Massing_Yellow",(224,170,85)); cream=mat("Massing_Cream",(214,210,198))
    roofred=mat("Massing_RedRoof",(140,66,55)); blue=mat("Shed_Blue",(80,105,160)); sheet=mat("Shed_Grey",(150,160,175),0.5,0.4)
    clay=mat("Court_Clay",(160,86,74)); court=mat("Court_Blue",(96,112,135)); line=mat("Court_Line",(235,235,230))
    box("Ground", *(ov(-20,0)[0], ov(720,0)[0]), ov(0,1100)[1], ov(0,20)[1], -0.4, -0.02, "Terrain", ground)
    road("Deva_Road",[(390,1060),(1120,705)],12,asphalt,0.14)
    road("SRMU_Road",[(528,985),(500,930),(470,840),(440,765),(400,720),(340,697),(290,665),(241,623),(190,565),(160,500)],14,asphalt)
    road("SRMU_Road_North",[(160,500),(140,430),(130,350),(95,270),(130,245),(170,235),(280,265)],8,asphalt)
    road("Canteen_Road",[(322,690),(260,770),(190,840),(170,930),(210,970)],7,asphalt,0.12)
    road("Legal_Access",[(355,708),(470,705)],6,asphalt,0.08)
    road("Block_Access",[(325,690),(340,610),(365,595)],5,asphalt,0.07)
    road("Hostel_Lane",[(170,235),(188,150),(200,60)],5,asphalt,0.09)
    road("Workshop_Lane",[(160,498),(190,460),(230,410),(295,430)],5,asphalt,0.06)
    B = "Buildings_Massing"   # footprints only: NOT detailed architecture
    def bld(n,f,pts,h,m): poly("MASSING_"+n,f,pts,0,h,B,m)
    bld("Admin_Block",G,[(370,190),(440,185),(445,90),(690,75),(700,245),(635,255),(600,300),(650,380),(545,385),(500,415),(405,390),(400,295),(370,290)],11,yellow)
    bld("Legal_Studies",A,[(752,408),(775,395),(905,405),(900,478),(860,480),(850,505),(752,480)],24,yellow)
    bld("Library_Block_number_unknown",A,[(355,505),(430,462),(470,468),(515,515),(495,565),(430,575),(405,550),(370,555)],24,grey)
    bld("HealthCentre_Block",A,[(550,565),(610,548),(640,605),(690,615),(695,660),(640,690),(600,660),(575,640)],24,grey)
    bld("Block_North_East",A,[(715,262),(783,292),(750,375),(690,345)],24,cream)
    bld("Block_North_West",A,[(660,308),(725,335),(695,432),(630,395)],23.6,cream)
    bld("RedRoof_Block",A,[(570,190),(600,150),(675,188),(650,262),(575,235)],18,roofred)
    bld("RedRoof_Annex",A,[(668,188),(690,140),(745,175),(715,250),(670,230)],18,grey)
    bld("GreyRoof_Shed",A,[(235,370),(295,305),(338,338),(278,405)],6,sheet)
    bld("Blue_Shed",A,[(775,370),(800,312),(818,318),(795,378)],4,blue)
    bld("Gargi_Hostel_South",H,[(120,275),(122,245),(150,232),(232,305),(285,228),(315,215),(340,240),(320,320),(255,362),(225,355)],23,cream)
    bld("Gargi_Hostel_North",H,[(162,210),(235,118),(270,110),(378,200),(360,230),(268,155),(185,245)],23,cream)
    bld("Hostel_East_South",H,[(462,355),(468,322),(578,345),(620,232),(658,240),(625,375),(600,405)],23,grey)
    bld("Hostel_East_North",H,[(482,270),(515,155),(560,135),(675,178),(668,215),(558,182),(522,285)],23,grey)
    bld("Workshop",H,[(392,575),(475,510),(585,590),(560,635),(520,640),(475,735),(385,665)],9,grey)
    bld("Workshop_RedRoof",H,[(430,625),(490,555),(515,575),(455,645)],10.5,roofred)
    bld("North_Small_Building",H,[(305,470),(370,470),(365,535),(305,530)],7,grey)
    bld("North_RedRoof_House",H,[(450,55),(500,65),(482,115),(442,100)],6,roofred)
    I = "Sports_and_Open_Areas"
    poly("Tennis_Surround",A,[(946,335),(1047,325),(1056,430),(955,438)],0,0.12,I,clay)
    for k,(x,y) in enumerate(((981,380),(1025,376))):
        cx,cy = x, y
        def rc(n,w,h,z,m):
            t = math.radians(-6)
            pts=[(cx+dx*math.cos(t)-dy*math.sin(t), cy+dx*math.sin(t)+dy*math.cos(t)) for dx,dy in ((-w,-h),(w,-h),(w,h),(-w,h))]
            poly(n,A,pts,0.1,z,I,m)
        rc(f"Tennis_Line_{k}",15.5,33.5,0.14,line); rc(f"Tennis_Court_{k}",14.8,32.8,0.15,court); rc(f"Tennis_Net_{k}",17,0.4,1.0,line)
    poly("Basketball_Court",A,[(515,455),(545,440),(575,500),(545,515)],0,0.12,I,clay)
    poly("Volleyball_Court",G,[(110,50),(165,30),(215,115),(160,140)],0,0.12,I,court)
    poly("Stage",G,[(935,190),(1000,140),(1085,175),(1060,225),(990,235)],0,0.8,I,paving)
    poly("Admin_Forecourt",G,[(650,250),(710,250),(830,400),(790,430),(640,385)],0,0.05,I,paving)
    poly("Parking_Entrance",G,[(850,570),(990,500),(1070,600),(920,680)],0,0.05,I,paving)
    for n,c,r,m,z in (("Circle_Garden_Rim",(765,510),68,paving,0.3),("Circle_Garden_Lawn",(765,510),56,ground,0.35),("Circle_Garden_Centre",(765,510),48,paving,0.4),("Round_Garden_West",(600,535),42,paving,0.1)):
        poly(n,G,[(c[0]+r*math.cos(i*math.pi/16),c[1]+r*math.sin(i*math.pi/16)) for i in range(32)],0,z,I,m)
def gate_transform():
    u,v = 920,535
    return (*G(u,v),0.12), math.radians(20)
