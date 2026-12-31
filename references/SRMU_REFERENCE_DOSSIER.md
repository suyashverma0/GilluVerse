# SRMU Lucknow — Geographic & Architectural Reference Dossier

> **Data Licensing & Attribution:** Road network, campus reference node, and entrance gate coordinates are sourced from **OpenStreetMap** (`Data © OpenStreetMap contributors, ODbL 1.0`, https://www.openstreetmap.org/copyright). Institutional role descriptions are referenced from official **Shri Ramswaroop Memorial University** public pages (`https://srmu.ac.in/`). No restricted Google Maps imagery or proprietary 3D building meshes were scraped or extracted.

---

## 1. Verified Geographic Anchor (Source: OpenStreetMap)

| Field | Verified Value | Source |
| :--- | :--- | :--- |
| Official Name | Shri Ramswaroop Memorial University (SRMU) | OSM Node `13040618502` / `srmu.ac.in` |
| Address | Village Hadauri, Post Tindola, Lucknow–Deva Road (MDR88C), Barabanki, UP 225003 | OSM / `srmu.ac.in` |
| **World Origin (0, 0)** | **`26.9515150° N, 81.0983170° E`** | OSM Node `13040618502` |
| Local Projection | Equirectangular tangent plane (`1 unit = 1 meter`, `+X = East`, `+Z = South`, `-Z = North`) | Computed from Origin |
| Main Road | **Lucknow–Deva Road (`ref=MDR88C`)**, `highway=secondary`, `lanes=2`, `surface=asphalt` | OSM Ways `214467365`, `214467369`, `214467370` |
| Bridge Segment | MDR88C Bridge (`bridge=yes`, `layer=1`) east of campus at `~(631, -238) m` | OSM Way `214467365` |
| Main Entrance Gate Nodes | `12615412733`: `26.9512732° N, 81.0987096° E` → `(38.96, 26.92) m`<br>`12615412734`: `26.9513238° N, 81.0988320° E` → `(51.10, 21.28) m` | OSM Nodes `12615412733`, `12615412734` |
| Gate Center / Span / Angle | Center **`(45.03, 24.10) m`**, Span **`13.39 m`**, Orientation **`-24.9°`** | Computed from Gate Nodes |
| Split Entry/Exit Ways | `1362556702` & `1362556703` (`oneway=yes`, linking MDR88C to gate nodes) | OSM |
| Central Divided Avenue | `1362556681` & `1362556682` (`oneway=yes`, dual carriageway NW from gate) | OSM |
| Central Roundabout | Center **`(-1.46, -4.79) m`**, Diameter **`18.54 m`** (`21 pts`, `oneway=yes`) | OSM Way `1362556683` |
| Internal Service Roads | **25 verified ways** (`1362556681` – `1362556705`) spanning `x: -296..+73 m`, `z: -549..+50 m` | OSM |

---

## 2. Official Visual Reference Sources (No Scraping Performed)

- **Primary YouTube Campus Tour (Official `@srmuofficial`):** `https://youtu.be/vs_TEm1_XS8` (*"Virtual Tour SRMU (Shri Ramswaroop Memorial University)"*)
- **Secondary YouTube Campus Vlog (`@shuklaparth`):** `https://youtu.be/g_ZnDDyLUTE` (*"Inside Shri Ramswaroop Memorial University | Hostel, Mess, Fees & Campus Life"*)
- **Extracted Public Preview Frames (`references/video_refs/`):**
  - `vs_TEm1_XS8_maxres.jpg` (1280×720) — **Curved terracotta-red mosaic wall**, black granite plinth, 3-line stacked mirror-chrome letters (`SHRI / RAMSWAROOP / MEMORIAL UNIVERSITY`).
  - `vs_TEm1_XS8_1.jpg` — **Drone overview of entrance from MDR88C:** front parking forecourt (2-wheelers left, cars right), white flanking curved wing walls, dark steel gates, **circular stepped lawn plaza** on inside left, **2-storey cream Admin/Reception building**, wide curved concrete avenue.
  - `vs_TEm1_XS8_2.jpg` — **Drone shot of Admin/Reception portico & rear blocks:** tall thick cream rectangular portico pillars, palm row, round stone planters; behind it: **white + pastel-green vertical-striped block**, **white + blue/slate block**, **tan/beige block**.
  - `vs_TEm1_XS8_3.jpg` — **Top-down drone shot of two ~6-storey academic blocks:** left **white block with recessed blue-window stairwell wing**; right **beige block with TWO long angled blue rooftop solar panel arrays**.
  - `g_ZnDDyLUTE_maxres.jpg` (1280×720) — **Exact SRMU Main Gate:** wide **V-shaped cream/beige concrete portal arms**, **stacked-stone central pier**, **tall dark-charcoal monolith** behind center, **raised 3D silver metallic lettering** on top of horizontal beam; inset photos show **Pharmacy (white + warm yellow alternating bays)** and **B.Tech (cool blue-grey concrete + stair core)**.
  - `g_ZnDDyLUTE_1.jpg`–`3.jpg` — **Dark-brown vertical-slat iron gates**, interior white corridor with black stair railings & maroon notice boards, **red-painted campus curbs**.
- **Official University Website:** `https://srmu.ac.in/`
- **Verified OSM Raw Data:** [`references/osm_data/srmu_overpass_raw.json`](osm_data/srmu_overpass_raw.json)
- **Parsed Local-Meter OSM Data:** [`references/osm_data/srmu_geo_parsed.json`](osm_data/srmu_geo_parsed.json)
- **1:1 Metric OSM Road & Gate Plan:** [`references/osm_data/srmu_osm_plan.svg`](osm_data/srmu_osm_plan.svg)

---

## 3. Building-by-Building Verification Matrix

> **Critical Gap Found in OpenStreetMap:** Zero (`0`) `building=*` polygons are currently mapped inside SRMU's OSM bounding box. Therefore, **roads, gate positions, roundabout, andMDR88C curvature are 100% verified**, whereas **individual building footprints, exact heights, and facade elevations are marked as `[APPROXIMATION]`** until surveyed footprints or ground-level reference photographs are supplied.

| Zone / Reference Folder | Status | Verified Facts | Unverified / Needs Photo |
| :--- | :--- | :--- | :--- |
| [`main_gate/`](main_gate/reference.json) | **PARTIALLY VERIFIED** | Exact GPS & local coords of both gate carriageways (`13.39 m` span, `-24.9°`), split `oneway=yes` entry/exit from MDR88C | Exact pillar height/width, overhead arch overhang, SRMU crest placement, exact color accents, guard cabin footprint, barrier count |
| [`b1/`](b1/reference.json) | **APPROXIMATION** | Houses Civil, Mech, Electrical, Chemical Sciences, Natural Sciences, Biosciences, lecture hall `B1-007` | Exact footprint polygon, floor count, exterior facade elevation & color bands |
| [`b2/`](b2/reference.json) | **APPROXIMATION** | Houses centralized library hub space & classrooms | Exact footprint polygon, floor count, exterior facade elevation |
| [`b3/`](b3/reference.json) | **APPROXIMATION** | Houses Pharmacy, Architecture & Planning, Education & Research, library setup | Exact footprint polygon, floor count, window grid |
| [`b4/`](b4/reference.json) | **APPROXIMATION** | Houses Humanities, Management, Commerce, Law (Moot Court), Media Studies, NCC/NSS, club offices | Exact footprint polygon, Classroom 102 interior & exterior steps |
| [`b5/`](b5/reference.json) | **APPROXIMATION** | Houses Agriculture Sciences & Polytechnic; upper-floor exam rooms referenced (e.g., `B5605`) | Exact footprint polygon, total storeys, agricultural plot boundaries |
| [`library/`](library/reference.json) | **APPROXIMATION** | AC, Wi-Fi, CCTV, KOHA ILMS, DDC open-shelf system, Circulation/Reference/Periodical/E-Zone | Standalone vs. B2 wing confirmation, exterior facade photo |
| [`canteen/`](canteen/reference.json) | **APPROXIMATION** | Central cafeteria & campus food kiosks | Exact footprint, roof design, seating & kiosk positions |
| [`hostels/`](hostels/reference.json) | **APPROXIMATION** | Separate Boys' & Girls' hostels with mess, Wi-Fi, gym, common rooms | Exact wing footprints along north/west service roads (`1362556692`–`1362556701`) |
| [`sports/`](sports/reference.json) | **APPROXIMATION** | Cricket/football ground, basketball, volleyball, badminton, indoor gaming | Exact field boundaries, court orientation, pavilion |
| [`transport/`](transport/reference.json) | **APPROXIMATION** | University bus fleet across Lucknow & Barabanki routes | Exact bus parking bay location & bus livery colors |

---

## 4. Reference Photographs Requested for Exact 1:1 Architectural Modelling

To replace the approximated building massing with exact architectural replicas, please share (or point to) properly licensed / user-taken photos of:
1. **Main Entrance Gate** — straight-on from MDR88C, close-up of SRMU lettering & crest/logo, and inside view showing security cabins & boom barriers.
2. **Academic Blocks B1–B5** — front & angled facade photos clearly showing block signage, floor counts, window/balcony patterns, and entrance porticoes.
3. **Central Library & Canteen** — exterior approach shots and signage.
4. **Hostels & Bus Parking Area** — building wings, balconies, boundary walls, and SRMU bus colors.
5. **Sports Complex** — wide ground view showing basketball court & field positions relative to adjacent blocks.
