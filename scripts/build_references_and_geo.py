import json
import math
import os

with open("references/osm_data/srmu_geo_parsed.json", "r", encoding="utf-8") as f:
    data = json.load(f)

# Clip polylines cleanly to playable campus + Deva Road region
def clip_polyline(pts, min_x=-360, max_x=260, min_z=-580, max_z=220):
    segs = []
    cur = []
    for x, z in pts:
        inside = (min_x <= x <= max_x) and (min_z <= z <= max_z)
        if inside:
            cur.append([round(x, 2), round(z, 2)])
        else:
            if len(cur) >= 2:
                segs.append(cur)
            cur = []
    if len(cur) >= 2:
        segs.append(cur)
    return segs

mdr_ways = []
service_ways = []
other_ways = []

for h in data["highways"]:
    t = h["tags"]
    hw = t.get("highway", "")
    ref = t.get("ref", "")
    if ref == "MDR88C":
        for seg in clip_polyline(h["points_m"]):
            mdr_ways.append({"id": h["id"], "tags": t, "points": seg})
    elif hw == "service":
        for seg in clip_polyline(h["points_m"]):
            service_ways.append({"id": h["id"], "tags": t, "points": seg})
    else:
        for seg in clip_polyline(h["points_m"]):
            other_ways.append({"id": h["id"], "tags": t, "points": seg})

gate_nodes = [
    n for n in data["tagged_nodes"] if n["tags"].get("barrier") == "gate"
]
univ_node = next(
    n for n in data["tagged_nodes"] if n["tags"].get("amenity") == "university"
)

# Compute exact entrance geometry from real OSM gate nodes
g1, g2 = gate_nodes[0], gate_nodes[1]
gate_cx = round((g1["x"] + g2["x"]) / 2.0, 2)
gate_cz = round((g1["z"] + g2["z"]) / 2.0, 2)
gate_dx = g2["x"] - g1["x"]
gate_dz = g2["z"] - g1["z"]
gate_span_m = round(math.hypot(gate_dx, gate_dz), 2)
gate_angle_rad = round(math.atan2(gate_dz, gate_dx), 4)

# Compute exact central roundabout center from way 1362556683
roundabout_way = next(w for w in service_ways if w["id"] == 1362556683)
rb_xs = [p[0] for p in roundabout_way["points"]]
rb_zs = [p[1] for p in roundabout_way["points"]]
rb_cx = round((min(rb_xs) + max(rb_xs)) / 2.0, 2)
rb_cz = round((min(rb_zs) + max(rb_zs)) / 2.0, 2)
rb_diam = round(((max(rb_xs) - min(rb_xs)) + (max(rb_zs) - min(rb_zs))) / 2.0, 2)

# Export ES module consumed directly by the Three.js app
geo_export = {
    "origin": data["origin"],
    "attribution": "Data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)",
    "gate": {
        "nodes": gate_nodes,
        "center": [gate_cx, gate_cz],
        "span_m": gate_span_m,
        "angle_rad": gate_angle_rad,
    },
    "roundabout": {
        "osm_way_id": 1362556683,
        "center": [rb_cx, rb_cz],
        "diameter_m": rb_diam,
    },
    "mdr88c": mdr_ways,
    "service_roads": service_ways,
    "surrounding_roads": other_ways,
}

with open("src/srmu_geo_data.js", "w", encoding="utf-8") as f:
    f.write("// AUTO-GENERATED from references/osm_data/srmu_geo_parsed.json\n")
    f.write("// Data © OpenStreetMap contributors, ODbL 1.0\n")
    f.write("export const SRMU_GEO = ")
    json.dump(geo_export, f, indent=2)
    f.write(";\n")

# Generate accurate 1:1 metric SVG map of the real OSM skeleton
svg_w, svg_h = 900, 960
min_x, max_x = -340, 220
min_z, max_z = -570, 180
def to_svg(x, z):
    sx = ((x - min_x) / (max_x - min_x)) * svg_w
    sy = ((z - min_z) / (max_z - min_z)) * svg_h
    return sx, sy

svg_lines = [
    f'<svg xmlns="http://www.w3.org/2000/svg" width="{svg_w}" height="{svg_h}" viewBox="0 0 {svg_w} {svg_h}" style="background:#0f172a;font-family:sans-serif">',
    '<text x="20" y="30" fill="#f8fafc" font-size="18" font-weight="bold">SRMU Lucknow — Verified OpenStreetMap Road &amp; Gate Plan (ODbL 1.0)</text>',
    f'<text x="20" y="52" fill="#94a3b8" font-size="12">Origin (0,0): {data["origin"]["lat"]}°N, {data["origin"]["lon"]}°E (OSM node {data["origin"]["osm_node_id"]}) | Scale: 1 unit = 1 meter</text>',
]

def draw_ways(ways, stroke, width, label_ids=False):
    for w in ways:
        pts_str = " ".join(f"{to_svg(p[0], p[1])[0]:.1f},{to_svg(p[0], p[1])[1]:.1f}" for p in w["points"])
        svg_lines.append(f'<polyline points="{pts_str}" fill="none" stroke="{stroke}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>')
        if label_ids and len(w["points"]) >= 2:
            mid = w["points"][len(w["points"]) // 2]
            mx, my = to_svg(mid[0], mid[1])
            svg_lines.append(f'<text x="{mx+4:.1f}" y="{my-4:.1f}" fill="#cbd5e1" font-size="9">{str(w["id"])[-4:]}</text>')

draw_ways(other_ways, "#475569", 3)
draw_ways(mdr_ways, "#f59e0b", 8)
draw_ways(service_ways, "#38bdf8", 3.5, label_ids=True)

# Mark roundabout
rx, ry = to_svg(rb_cx, rb_cz)
svg_lines.append(f'<circle cx="{rx:.1f}" cy="{ry:.1f}" r="14" fill="none" stroke="#22c55e" stroke-width="2" stroke-dasharray="4,2"/>')
svg_lines.append(f'<text x="{rx+18:.1f}" y="{ry+4:.1f}" fill="#4ade80" font-size="11">Roundabout (way 1362556683, Ø{rb_diam}m)</text>')

# Mark gate nodes
gx, gy = to_svg(gate_cx, gate_cz)
for g in gate_nodes:
    px, py = to_svg(g["x"], g["z"])
    svg_lines.append(f'<circle cx="{px:.1f}" cy="{py:.1f}" r="5" fill="#ef4444" stroke="#fff" stroke-width="1"/>')
svg_lines.append(f'<text x="{gx+12:.1f}" y="{gy+16:.1f}" fill="#fca5a5" font-size="11" font-weight="bold">Main Gate Nodes (span {gate_span_m}m)</text>')

# Origin node
ox, oy = to_svg(0, 0)
svg_lines.append(f'<circle cx="{ox:.1f}" cy="{oy:.1f}" r="4" fill="#a855f7"/>')

# Legend
svg_lines.append('<rect x="20" y="900" width="520" height="40" rx="6" fill="#1e293b"/>')
svg_lines.append('<text x="34" y="924" fill="#f59e0b" font-size="12">━ MDR88C (Lucknow–Deva Rd)</text>')
svg_lines.append('<text x="215" y="924" fill="#38bdf8" font-size="12">━ SRMU Service Roads (OSM)</text>')
svg_lines.append('<text x="405" y="924" fill="#ef4444" font-size="12">● Gate Nodes</text>')
svg_lines.append('</svg>')

with open("references/osm_data/srmu_osm_plan.svg", "w", encoding="utf-8") as f:
    f.write("\n".join(svg_lines))

# Create reference folder for every building/zone
ZONES = {
    "main_gate": {
        "name": "SRMU Main Entrance Gate",
        "verification_status": "PARTIALLY_VERIFIED",
        "verified": {
            "osm_nodes": [g1["id"], g2["id"]],
            "coordinates_lat_lon": [[g1["lat"], g1["lon"]], [g2["lat"], g2["lon"]]],
            "local_center_m": [gate_cx, gate_cz],
            "carriageway_span_m": gate_span_m,
            "orientation_rad": gate_angle_rad,
            "road_connection": "MDR88C (Lucknow-Deva Road) via split oneway ways 1362556702 & 1362556703",
        },
        "unverified_approximations": [
            "Exact gate pillar height, width, and arch overhang profile",
            "Exact placement & color of SRMU crest/emblem plaque",
            "Security cabin footprint & boom barrier count",
            "Boundary wall height, railing pattern, and flanking landscaping",
        ],
        "photos_needed": [
            "Straight-on front photo of Main Gate from MDR88C (daylight)",
            "Close-up of university name lettering & logo/emblem on gate fascia",
            "Inside-looking-out photo showing security cabins & boom barriers",
        ],
    },
    "b1": {
        "name": "B1 Academic Block",
        "verification_status": "APPROXIMATION_NO_OSM_POLYGON",
        "verified": {
            "role": "Multidisciplinary hub: Civil, Mechanical, Electrical, Chemical Sciences, Natural Sciences & Humanities, Biosciences & Technology, lecture halls (e.g., B1-007), Centre for Energy Conservation",
            "source": "https://srmu.ac.in/",
        },
        "unverified_approximations": [
            "Exact building footprint polygon & rotation (missing in OSM)",
            "Exact height / floor count & facade color pattern",
            "Exact entrance portico geometry & relative offset from central roundabout",
        ],
        "photos_needed": ["Full front facade photo showing 'B1' signage", "Side angle showing depth & balconies"],
    },
    "b2": {
        "name": "B2 Academic Block",
        "verification_status": "APPROXIMATION_NO_OSM_POLYGON",
        "verified": {
            "role": "Centralized library hub space, classrooms, and academic departments",
            "source": "https://srmu.ac.in/",
        },
        "unverified_approximations": [
            "Exact building footprint polygon & rotation (missing in OSM)",
            "Exact height / floor count & facade color pattern",
            "Exact placement relative to B1 and central roundabout",
        ],
        "photos_needed": ["Front facade photo with B2 signage", "Entrance lobby angle"],
    },
    "b3": {
        "name": "B3 Academic Block",
        "verification_status": "APPROXIMATION_NO_OSM_POLYGON",
        "verified": {
            "role": "Pharmacy, Architecture & Planning, Education & Research, dedicated library setup",
            "source": "https://srmu.ac.in/",
        },
        "unverified_approximations": [
            "Exact building footprint polygon & rotation (missing in OSM)",
            "Exact height / floor count & window grid",
        ],
        "photos_needed": ["Front facade photo with B3 signage", "Courtyard/rear view"],
    },
    "b4": {
        "name": "B4 Academic Block",
        "verification_status": "APPROXIMATION_NO_OSM_POLYGON",
        "verified": {
            "role": "Humanities, Management, Commerce & Economics, Legal Studies (Moot Court), Media Studies (news studios), NCC/NSS & university club offices",
            "source": "https://srmu.ac.in/",
        },
        "unverified_approximations": [
            "Exact building footprint polygon & rotation (missing in OSM)",
            "Exact exterior elevation & entrance steps",
            "Exact Classroom 102 interior layout & window positions",
        ],
        "photos_needed": ["Front elevation of B4", "Example classroom interior photo"],
    },
    "b5": {
        "name": "B5 Academic Block",
        "verification_status": "APPROXIMATION_NO_OSM_POLYGON",
        "verified": {
            "role": "Institute of Agricultural Sciences & Technology, School of Polytechnic, workshops & labs (rooms up to 5th/6th floor referenced, e.g., B5605)",
            "source": "https://srmu.ac.in/",
        },
        "unverified_approximations": [
            "Exact building footprint polygon (missing in OSM)",
            "Exact floor count & agricultural farm plot boundaries",
        ],
        "photos_needed": ["Front facade of B5 showing number of storeys", "Adjacent agricultural research plots"],
    },
    "library": {
        "name": "Central Library",
        "verification_status": "APPROXIMATION_NO_OSM_POLYGON",
        "verified": {
            "role": "Fully AC, Wi-Fi, CCTV, KOHA ILMS, open-shelf DDC system, Circulation/Reference/Periodical/E-Zone sections",
            "source": "https://srmu.ac.in/",
        },
        "unverified_approximations": [
            "Whether housed inside B2 or as a standalone wing, and exact footprint",
            "Exact glass facade / signage design",
        ],
        "photos_needed": ["Exterior approach view of Central Library entrance"],
    },
    "canteen": {
        "name": "Campus Canteen / Cafeteria",
        "verification_status": "APPROXIMATION_NO_OSM_POLYGON",
        "verified": {
            "role": "Spacious central cafeteria/canteen & food kiosks serving students across campus",
            "source": "https://srmu.ac.in/",
        },
        "unverified_approximations": [
            "Exact building footprint, roof structure, and seating layout",
            "Exact signboard colors & adjacent food kiosk positions",
        ],
        "photos_needed": ["Wide exterior shot of Canteen building & seating area"],
    },
    "hostels": {
        "name": "Boys' & Girls' Hostels",
        "verification_status": "APPROXIMATION_NO_OSM_POLYGON",
        "verified": {
            "role": "Separate residential hostel complexes on campus with mess, Wi-Fi, common rooms, gym, and 24/7 security",
            "source": "https://srmu.ac.in/",
        },
        "unverified_approximations": [
            "Exact wing footprints along northern service roads (ways 1362556692–1362556701)",
            "Exact floor count, balcony layout, and perimeter wall gates",
        ],
        "photos_needed": ["Exterior photo of Boys' & Girls' hostel buildings"],
    },
    "sports": {
        "name": "Sports Complex & Grounds",
        "verification_status": "APPROXIMATION_NO_OSM_POLYGON",
        "verified": {
            "role": "Outdoor grounds for cricket/football, basketball, volleyball, badminton & indoor gaming",
            "source": "https://srmu.ac.in/",
        },
        "unverified_approximations": [
            "Exact pitch boundaries, court markings, and pavilion/bleacher locations",
        ],
        "photos_needed": ["Wide ground photo showing basketball court & cricket/football field"],
    },
    "transport": {
        "name": "Campus Bus / Transportation Area",
        "verification_status": "APPROXIMATION_NO_OSM_POLYGON",
        "verified": {
            "role": "University bus fleet covering Lucknow & Barabanki routes",
            "source": "https://srmu.ac.in/",
        },
        "unverified_approximations": [
            "Exact bus parking bay footprint & livery/color scheme of SRMU buses",
        ],
        "photos_needed": ["Photo of SRMU bus parking area & bus livery"],
    },
}

for folder, info in ZONES.items():
    p = os.path.join("references", folder)
    os.makedirs(p, exist_ok=True)
    with open(os.path.join(p, "reference.json"), "w", encoding="utf-8") as f:
        json.dump(info, f, indent=2)

print("Generated src/srmu_geo_data.js, references/osm_data/srmu_osm_plan.svg, and 11 reference folders.")
print(f"Gate center: ({gate_cx}, {gate_cz}), span: {gate_span_m}m, angle: {math.degrees(gate_angle_rad):.1f}°")
print(f"Roundabout center: ({rb_cx}, {rb_cz}), diameter: {rb_diam}m")
