import json
import math
import os
import urllib.parse
import urllib.request

# Verified center from Nominatim OSM node 13040618502
LAT0 = 26.9515150
LON0 = 81.0983170
SOUTH, WEST, NORTH, EAST = LAT0 - 0.0065, LON0 - 0.0075, LAT0 + 0.0065, LON0 + 0.0075

os.makedirs("references/osm_data", exist_ok=True)

query = f"""
[out:json][timeout:40];
(
  node({SOUTH},{WEST},{NORTH},{EAST});
  way({SOUTH},{WEST},{NORTH},{EAST});
  relation({SOUTH},{WEST},{NORTH},{EAST});
);
out body;
>;
out skel qt;
"""

url = "https://overpass-api.de/api/interpreter"
data = urllib.parse.urlencode({"data": query}).encode("utf-8")
req = urllib.request.Request(
    url, data=data, headers={"User-Agent": "SRMU-Lucknow-Game-Ref/1.0"}
)

print(f"Fetching OSM bbox: ({SOUTH:.6f}, {WEST:.6f}) -> ({NORTH:.6f}, {EAST:.6f})")
with urllib.request.urlopen(req, timeout=45) as resp:
    raw = json.loads(resp.read().decode("utf-8"))

raw_path = "references/osm_data/srmu_overpass_raw.json"
with open(raw_path, "w", encoding="utf-8") as f:
    json.dump(raw, f, indent=2)

# Parse nodes & ways into local tangent-plane meters relative to (LAT0, LON0)
# +X = East, +Z = South (Three.js right-handed top-down matches North = -Z)
M_PER_DEG_LAT = 111320.0
M_PER_DEG_LON = 111320.0 * math.cos(math.radians(LAT0))

def to_local(lat, lon):
    return (
        round((lon - LON0) * M_PER_DEG_LON, 2),
        round(-(lat - LAT0) * M_PER_DEG_LAT, 2),
    )

nodes = {}
named_nodes = []
ways_buildings = []
ways_highways = []
ways_barriers = []
ways_landuse = []
ways_amenity = []
ways_leisure = []
ways_water = []
other_tagged = []

for el in raw.get("elements", []):
    t = el["type"]
    tags = el.get("tags", {})
    if t == "node":
        nodes[el["id"]] = (el["lat"], el["lon"])
        if tags:
            x, z = to_local(el["lat"], el["lon"])
            named_nodes.append({
                "id": el["id"],
                "lat": el["lat"],
                "lon": el["lon"],
                "x": x,
                "z": z,
                "tags": tags,
            })

def poly_stats(pts_m):
    if len(pts_m) < 3:
        return None
    xs = [p[0] for p in pts_m]
    zs = [p[1] for p in pts_m]
    w = max(xs) - min(xs)
    d = max(zs) - min(zs)
    cx = sum(xs[:-1]) / max(1, len(xs) - 1)
    cz = sum(zs[:-1]) / max(1, len(zs) - 1)
    # Shoelace area
    area = 0.0
    for i in range(len(pts_m) - 1):
        area += pts_m[i][0] * pts_m[i + 1][1] - pts_m[i + 1][0] * pts_m[i][1]
    area = abs(area) * 0.5
    return {
        "centroid": [round(cx, 2), round(cz, 2)],
        "bbox_w_m": round(w, 2),
        "bbox_d_m": round(d, 2),
        "area_m2": round(area, 1),
    }

for el in raw.get("elements", []):
    if el["type"] != "way":
        continue
    tags = el.get("tags", {})
    if not tags:
        continue
    coords_ll = [nodes[nid] for nid in el.get("nodes", []) if nid in nodes]
    if len(coords_ll) < 2:
        continue
    pts_m = [list(to_local(lat, lon)) for lat, lon in coords_ll]
    is_closed = el["nodes"][0] == el["nodes"][-1] and len(pts_m) >= 4
    item = {
        "id": el["id"],
        "tags": tags,
        "points_m": pts_m,
        "closed": is_closed,
        "stats": poly_stats(pts_m) if is_closed else None,
        "center_ll": [
            round(sum(c[0] for c in coords_ll) / len(coords_ll), 6),
            round(sum(c[1] for c in coords_ll) / len(coords_ll), 6),
        ],
    }
    if "building" in tags:
        ways_buildings.append(item)
    elif "highway" in tags:
        ways_highways.append(item)
    elif "barrier" in tags:
        ways_barriers.append(item)
    elif "leisure" in tags:
        ways_leisure.append(item)
    elif "natural" in tags and tags["natural"] in ("water", "wood", "scrub", "grassland"):
        ways_water.append(item)
    elif "amenity" in tags:
        ways_amenity.append(item)
    elif "landuse" in tags:
        ways_landuse.append(item)
    else:
        other_tagged.append(item)

summary = {
    "origin": {"lat": LAT0, "lon": LON0, "osm_node_id": 13040618502},
    "bbox": {"south": SOUTH, "west": WEST, "north": NORTH, "east": EAST},
    "counts": {
        "total_elements": len(raw.get("elements", [])),
        "tagged_nodes": len(named_nodes),
        "buildings": len(ways_buildings),
        "highways": len(ways_highways),
        "barriers": len(ways_barriers),
        "leisure": len(ways_leisure),
        "amenities": len(ways_amenity),
        "landuse": len(ways_landuse),
        "natural": len(ways_water),
        "other": len(other_tagged),
    },
    "tagged_nodes": named_nodes,
    "buildings": ways_buildings,
    "highways": ways_highways,
    "barriers": ways_barriers,
    "leisure": ways_leisure,
    "amenities": ways_amenity,
    "landuse": ways_landuse,
    "natural": ways_water,
}

with open("references/osm_data/srmu_geo_parsed.json", "w", encoding="utf-8") as f:
    json.dump(summary, f, indent=2)

print("COUNTS:", json.dumps(summary["counts"], indent=2))
print("\n--- TAGGED NODES ---")
for n in named_nodes:
    print(n["id"], n["lat"], n["lon"], f"({n['x']}, {n['z']})", n["tags"])
print("\n--- BUILDINGS ---")
for b in ways_buildings:
    print(b["id"], b["center_ll"], b["stats"], b["tags"])
print("\n--- HIGHWAYS ---")
for h in ways_highways:
    print(h["id"], len(h["points_m"]), "pts", h["tags"])
print("\n--- LEISURE / AMENITY / BARRIERS ---")
for x in ways_leisure + ways_amenity + ways_barriers:
    print(x["id"], x["center_ll"], x["stats"], x["tags"])
