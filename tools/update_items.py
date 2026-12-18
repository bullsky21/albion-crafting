"""Perbarui items.json dari ao-bin-dumps (data file game Albion Online).
Jalankan setelah patch game:  python tools/update_items.py
Lalu upload ulang folder ke hosting.
"""
import json, re, sys, collections, datetime

import urllib.request, pathlib
BASE = "https://raw.githubusercontent.com/ao-data/ao-bin-dumps/master/"
OUT = pathlib.Path(__file__).resolve().parent.parent / "items.json"
def get(path):
    print("download", path)
    with urllib.request.urlopen(BASE + path) as r:
        return json.loads(r.read())
raw = get("items.json")["items"]
fmt = get("formatted/items.json")
COMMIT = "master (diunduh " + datetime.date.today().isoformat() + ")"
names = {}
for x in fmt:
    n = (x.get("LocalizedNames") or {}).get("EN-US")
    if n:
        names[x["UniqueName"]] = n

def L(x):
    if x is None: return []
    return x if isinstance(x, list) else [x]

def rid(uname, ench):
    ench = int(ench or 0)
    return f"{uname}@{ench}" if ench > 0 else uname

SKIP_GROUPS = {"mountskin", "killtrophy", "crystalleagueitem", "siegebanner", "rewardtoken",
               "trashitem", "hideoutitem", "shopcategories", "trackingitem"}

def category(group, it):
    sc = it.get("@shopcategory"); sub = it.get("@shopsubcategory1")
    if sc == "vanity": return None
    if group in ("weapon", "transformationweapon") and sc == "weapons": return "Weapons"
    if sc == "weapons": return "Weapons"
    if sc == "offhands": return "Off-Hand"
    if sc == "head": return "Helmets"
    if sc == "armors": return "Armor"
    if sc == "shoes": return "Shoes"
    if sc in ("capes", "bags"): return "Accessories"
    if sc == "mounts": return "Mounts"
    if sc == "consumables": return "Consumables"
    if sc == "crafting" and sub == "resources": return "Raw Resources"
    if sc == "crafting" and sub == "refinedresources": return "Refined Materials"
    if sc == "artefacts": return "Artifacts"
    if sc == "crafting": return "Crafting"
    if sc == "gathering": return "Gathering"
    if sc == "farming": return "Farming"
    if sc == "furniture": return "Furniture"
    return "Lainnya"

def valid_recipes(crs):
    out = []
    for cr in L(crs):
        if not isinstance(cr, dict): continue
        if cr.get("@swaptransaction") == "true": continue
        if "currency" in cr or "@gold" in cr or "@buildingfilter" in cr: continue
        if "TRANSMUTE" in (cr.get("@craftbuttonlocaoverride") or ""): continue
        res = L(cr.get("craftresource"))
        if not res: continue
        mats = []
        for r in res:
            m = rid(r["@uniquename"], r.get("@enchantmentlevel"))
            ret = 0 if r.get("@maxreturnamount") == "0" else 1
            mats.append([m, int(r["@count"]), ret])
        rec = {"m": mats, "o": int(cr.get("@amountcrafted", "1") or 1)}
        s = int(float(cr.get("@silver", "0") or 0))
        if s: rec["s"] = s
        out.append(rec)
    return out

items = []
itemvalue = {}
seen = set()
used_mats = set()

def add(group, it, uname, ench, crs):
    iid = rid(uname, ench)
    if iid in seen: return
    nm = names.get(iid) or names.get(uname)
    if not nm: return
    cat = category(group, it)
    if cat is None: return
    recs = valid_recipes(crs)
    if uname.startswith("UNIQUE_") and not recs: return
    tier = int(it.get("@tier", "0") or 0)
    sc = it.get("@shopcategory"); s1 = it.get("@shopsubcategory1") or "other"; s2 = it.get("@shopsubcategory2")
    if cat in ("Raw Resources", "Refined Materials", "Artifacts", "Crafting") and s2: fam = s2
    elif cat == "Accessories": fam = sc
    else: fam = s1
    rec = {"id": iid, "n": nm, "c": cat, "f": fam, "t": tier, "e": int(ench or 0), "r": recs}
    items.append(rec); seen.add(iid)
    for r in recs:
        for m in r["m"]: used_mats.add(m[0])

for group, lst in raw.items():
    if group in SKIP_GROUPS or not isinstance(lst, list): continue
    for it in lst:
        if not isinstance(it, dict) or "@uniquename" not in it: continue
        u = it["@uniquename"]
        base_ench = int(it.get("@enchantmentlevel", "0") or 0)
        if "@itemvalue" in it:
            itemvalue[rid(u, base_ench)] = float(it["@itemvalue"])
        add(group, it, u, base_ench, it.get("craftingrequirements"))
        for en in L((it.get("enchantments") or {}).get("enchantment")):
            lvl = int(en["@enchantmentlevel"])
            add(group, it, u, lvl, en.get("craftingrequirements"))

# names for every referenced material (even if not itself listed)
mat_names = {}
for m in used_mats:
    mat_names[m] = names.get(m) or names.get(m.split("@")[0]) or m


meta = {
    "source": "ao-data/ao-bin-dumps (items.json, formatted/items.json)",
    "commit": COMMIT,
    "extracted": datetime.date.today().isoformat(),
    "count": len(items),
}
json.dump({"meta": meta, "mn": mat_names, "items": items}, open(OUT, "w", encoding="utf-8"),
          separators=(",", ":"), ensure_ascii=False)

c = collections.Counter(i["c"] for i in items)
print(meta, dict(c))
print("with recipe:", sum(1 for i in items if i["r"]), "multi-recipe:", sum(1 for i in items if len(i["r"]) > 1))
