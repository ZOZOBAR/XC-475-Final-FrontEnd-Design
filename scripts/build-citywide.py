"""Build slim citywide support files for the all-Boston listing-evidence join.
Reads RentSmart (parcels, coords, reports, owner, year) and Property Assessment (rich fields),
keeps only parcels near a listing, and writes two small JSON files the evidence script reads.
Run: python3 -I /home/claude/build_citywide.py <rentsmart.csv> <assessment.csv> <listings.json> <out_dir>
"""
import csv, json, sys, math
from collections import defaultdict, Counter

rentsmart, assessment, listings_path, outdir = sys.argv[1:5]
csv.field_size_limit(10_000_000)

listings = json.load(open(listings_path))["homes"]
CELL = 0.004  # ~0.3-0.4 km grid
def cell(lat, lon): return (round(lat / CELL), round(lon / CELL))
near = set()
for h in listings:
    la, lo = h["listing"]["latitude"], h["listing"]["longitude"]
    c = cell(la, lo)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            near.add((c[0] + dy, c[1] + dx))

# --- RentSmart -> parcel index (only near listings) ---
agg = defaultdict(lambda: {"slat":0.0,"slon":0.0,"n":0,"nb":Counter(),"zip":None,
                           "owner":None,"yr":None,"ptype":None,"v":0,"c":0,"s":0,"dates":[]})
with open(rentsmart, encoding="utf-8-sig") as f:
    for r in csv.DictReader(f):
        pid = (r.get("parcel") or "").strip()
        if not pid: continue
        try: la=float(r["latitude"]); lo=float(r["longitude"])
        except: continue
        if cell(la,lo) not in near: continue
        a=agg[pid]; a["slat"]+=la; a["slon"]+=lo; a["n"]+=1
        if r.get("neighborhood"): a["nb"][r["neighborhood"]]+=1
        a["zip"]=a["zip"] or (r.get("zip_code") or "").strip() or None
        a["owner"]=a["owner"] or (r.get("owner") or "").strip() or None
        a["yr"]=a["yr"] or (r.get("year_built") or "").strip() or None
        a["ptype"]=a["ptype"] or (r.get("property_type") or "").strip() or None
        vt=(r.get("violation_type") or "").lower()
        if "sanitation" in vt: a["s"]+=1
        elif "complaint" in vt: a["c"]+=1
        else: a["v"]+=1
        d=(r.get("date") or "")[:10]
        if d: a["dates"].append(d)

parcels={}
for pid,a in agg.items():
    if a["n"]==0: continue
    ds=sorted(a["dates"])
    parcels[pid]={
        "lon":round(a["slon"]/a["n"],6),"lat":round(a["slat"]/a["n"],6),
        "neighborhood":(a["nb"].most_common(1)[0][0] if a["nb"] else None),
        "zip":a["zip"],"owner":a["owner"],"yearBuilt":a["yr"],"propertyType":a["ptype"],
        "reports":{"total":a["v"]+a["c"]+a["s"],"violation":a["v"],"complaint":a["c"],
                   "sanitation":a["s"],"earliest":(ds[0] if ds else None),"latest":(ds[-1] if ds else None)},
    }
json.dump(parcels, open(f"{outdir}/citywide-parcels.json","w"))
print("citywide parcels near listings:", len(parcels))

# --- Assessment for those PIDs ---
want=set(parcels.keys())
def variants(x): return {x, x.lstrip("0"), x.zfill(10)}
wantset=set()
for p in want: wantset|=variants(p)
assess={}
with open(assessment, encoding="utf-8-sig") as f:
    for row in csv.DictReader(f):
        pid=str(row["PID"]).strip()
        key=None
        if pid in want: key=pid
        elif pid.lstrip("0") in want: key=pid.lstrip("0")
        elif pid.zfill(10) in want: key=pid.zfill(10)
        if not key: continue
        addr=" ".join(x for x in [row.get("ST_NUM",""),row.get("ST_ALPHA","").strip(),row.get("ST_NAME","")] if x and x.strip())
        assess[key]={
            "address":addr,"zip":row.get("ZIP_CODE"),"owner":row.get("OWNER"),
            "ownerOcc":row.get("OWN_OCC"),"luDesc":row.get("LU_DESC"),
            "yrBuilt":row.get("YR_BUILT"),"resUnits":row.get("RES_UNITS"),
            "livingArea":row.get("LIVING_AREA"),"totalValue":(row.get("TOTAL_VALUE") or "").strip(),
            "beds":row.get("BED_RMS"),"fullBath":row.get("FULL_BTH"),"halfBath":row.get("HLF_BTH"),
            "heatType":row.get("HEAT_TYPE"),"ac":row.get("AC_TYPE"),"parking":row.get("NUM_PARKING"),
        }
json.dump(assess, open(f"{outdir}/assessment-citywide.json","w"))
print("assessment rows for those parcels:", len(assess))
