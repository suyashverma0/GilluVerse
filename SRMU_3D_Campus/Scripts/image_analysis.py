"""Inventory, duplicate check and classification manifest. Originals are only read and copied.
Categories were assigned by visual inspection (table below), not by a trained classifier.
Run: python image_analysis.py   (needs Pillow, numpy)"""
import csv, shutil, hashlib
from pathlib import Path
import numpy as np
from PIL import Image
ROOT = Path(__file__).resolve().parents[1]
# key (end of filename): category, identity, viewpoint, exterior/interior, confidence, same-subject group
T = {
"133958~2.webp": ("Other_Buildings","Gargi Girls Hostel (sign)","ground, front","exterior","VERIFIED","gargi"),
"133131.webp": ("Other_Buildings","Nescafe kiosk; position unknown","ground","exterior","VERIFIED",""),
"133355.webp": ("Other_Buildings","Volleyball court; which court unknown","ground","exterior","ESTIMATED",""),
"133442.webp": ("Unknown","Grey academic block, sign 'B?' (number hidden)","ground, entrance","exterior","UNKNOWN","block_grey"),
"12.23.49PM(1).webp": ("Main_Gate","Main gate","outside, angled, dusk","exterior","VERIFIED","gate"),
"175820.webp": ("Main_Gate","Curved red name wall; position near gate assumed","ground","exterior","ESTIMATED",""),
"132837.webp": ("Other_Buildings","Tennis courts","ground","exterior","VERIFIED","tennis"),
"133049.webp": ("Unknown","Institute of Legal Studies, sign 'B?' (number hidden)","ground, entrance","exterior","UNKNOWN","legal"),
"023013.png": ("Campus_Overview","Map capture: whole campus","top-down","exterior","VERIFIED","map"),
"023107.png": ("Campus_Overview","Map capture: gate and admin area","top-down","exterior","VERIFIED","map"),
"023136.png": ("Campus_Overview","Map capture: centre","top-down","exterior","VERIFIED","map"),
"023209.png": ("Campus_Overview","Map capture: centre, wider","top-down","exterior","VERIFIED","map"),
"023233.png": ("Campus_Overview","Map capture: hostels and workshop","top-down","exterior","VERIFIED","map"),
"023328.png": ("Other_Buildings","Gargi Girls Hostel","elevated, front","exterior","VERIFIED","gargi"),
"images (1).jpg": ("Campus_Overview","Low-resolution aerial with text overlay","aerial","exterior","ESTIMATED","aerial"),
"images.jpg": ("Campus_Overview","Promotional aerial graphic, may be retouched","aerial","exterior","ESTIMATED","aerial"),
"351756.webp": ("Unknown","Yellow block seen across a ground; probably Legal Studies","ground, distant","exterior","ESTIMATED","legal"),
"351757.webp": ("Main_Gate","Main gate","outside, front","exterior","VERIFIED","gate"),
"351758.webp": ("Other_Buildings","Administrative Block (sign)","ground, front","exterior","VERIFIED","admin"),
"351759.webp": ("Other_Buildings","Yellow 3-storey building, probably Administrative Block","ground, side","exterior","ESTIMATED","admin"),
}
def dhash(im):
    a = np.asarray(im.convert("L").resize((9, 8)), dtype=int); return (a[:,1:] > a[:,:-1]).ravel()
files = sorted(p for p in (ROOT/"Images").iterdir() if p.suffix.lower() in (".jpg",".jpeg",".png",".webp"))
rows, hashes, md5 = [], {}, {}
for p in files:
    im = Image.open(p)
    key = next((k for k in T if p.name.endswith(k)), None)
    cat, who, view, ie, conf, grp = T[key] if key else ("Unknown","not reviewed","","","UNKNOWN","")
    h = dhash(im); d = hashlib.md5(p.read_bytes()).hexdigest()
    dup = md5.get(d) or next((n for n, o in hashes.items() if (h != o).sum() <= 6), "")
    md5[d] = p.name; hashes[p.name] = h
    rows.append(dict(file=p.name, width=im.width, height=im.height, category=cat, identity=who,
                     viewpoint=view, interior_exterior=ie, confidence=conf, same_subject=grp, near_duplicate_of=dup))
    dest = ROOT/"References"/cat/p.name
    if not dest.exists(): shutil.copy2(p, dest)
doc = ROOT/"Documentation"
with open(doc/"Image_Inventory.csv","w",newline="",encoding="utf-8") as f:
    w = csv.DictWriter(f, rows[0].keys()); w.writeheader(); w.writerows(rows)
rep = ["# Image classification", f"{len(rows)} images. Near-duplicates found: {sum(bool(r['near_duplicate_of']) for r in rows)}."]
for c in sorted({r['category'] for r in rows}):
    rep += [f"\n## {c}"] + [f"- {r['file']}: {r['identity']} ({r['confidence']})" for r in rows if r['category']==c]
rep += ["\n## Not images", "- Instagram.pdf: one rotated screenshot of tall blocks; not used.", "- download.htm: saved admissions web page; not used.",
        "\n## Rights", "Files named shri-ramswaroop-..., images*.jpg, the Instagram PDF and the map captures appear to be third-party material. Use as reference only; do not ship them in a game."]
(doc/"Image_Classification_Report.md").write_text("\n".join(rep), encoding="utf-8")
(doc/"Uncertain_Images.md").write_text("# Uncertain images\n" + "\n".join(f"- {r['file']}: {r['identity']}" for r in rows if r['confidence']!="VERIFIED"), encoding="utf-8")
print(len(rows), "images;", sum(r['category']=="Unknown" for r in rows), "unknown;", sum(bool(r['near_duplicate_of']) for r in rows), "near-duplicates")
