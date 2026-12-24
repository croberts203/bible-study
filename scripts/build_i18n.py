#!/usr/bin/env python3
"""Build site/app/lang/<code>.json from i18n-src/.

i18n-src/keys.json         the English interface strings, in a fixed order
i18n-src/<code>.txt, <code>_2.txt ...   lines "index|translation" (index into keys.json)
i18n-src/extras.json       {"English": {"es": "...", "ru": "...", ...}} for newer strings
i18n-src/patterns.json     {"<code>": [[regex, template], ...]}; template uses $1.. for groups,
                           {b1}.. for a group run through the book-name dictionary
"""
import json, glob, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "i18n-src")
OUT = os.path.join(ROOT, "site", "app", "lang")
keys = json.load(open(os.path.join(SRC, "keys.json"), encoding="utf-8"))
extras = json.load(open(os.path.join(SRC, "extras.json"), encoding="utf-8"))
patterns = json.load(open(os.path.join(SRC, "patterns.json"), encoding="utf-8"))
os.makedirs(OUT, exist_ok=True)

codes = sorted({re.sub(r"_\d+$", "", os.path.basename(p)[:-4]) for p in glob.glob(os.path.join(SRC, "*.txt"))})
bad = 0
for code in codes:
    d = {}
    for p in sorted(glob.glob(os.path.join(SRC, f"{code}.txt")) + glob.glob(os.path.join(SRC, f"{code}_*.txt"))):
        for ln, line in enumerate(open(p, encoding="utf-8"), 1):
            line = line.rstrip("\n")
            if not line.strip():
                continue
            i, _, tr = line.partition("|")
            if not i.isdigit() or int(i) >= len(keys):
                print(f"{p}:{ln}: bad index {i!r}"); bad += 1; continue
            k = keys[int(i)]
            # keep a leading/trailing space the English key has
            if k.startswith(" ") and not tr.startswith(" "): tr = " " + tr
            if k.endswith(" ") and not tr.endswith(" "): tr = tr + " "
            d[k] = tr
    for k, v in extras.items():
        if code in v: d[k] = v[code]
    ex = os.path.join(SRC, f"{code}.extras")   # "index|translation", index into extras.json order
    if os.path.exists(ex):
        ek = list(extras)
        for line in open(ex, encoding="utf-8"):
            i, _, tr = line.rstrip("\n").partition("|")
            if i.isdigit() and int(i) < len(ek): d[ek[int(i)]] = tr
    missing = [k for k in keys if k not in d]
    if missing:
        print(f"{code}: {len(missing)} keys untranslated, e.g. {missing[:3]}")
    for rx, _ in patterns.get(code, []):
        re.compile(rx.replace("\\p{L}", "a"))
    json.dump({"dict": d, "patterns": patterns.get(code, [])}, open(os.path.join(OUT, f"{code}.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"{code}: {len(d)} strings, {len(patterns.get(code, []))} patterns")
json.dump(codes, open(os.path.join(OUT, "index.json"), "w"))
sys.exit(1 if bad else 0)
