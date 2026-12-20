"""Builds site/chapter-context.json from scripts/ctx/*.py (historical context per Hebrew Bible chapter + groups of chapters that belong together)."""
import json, importlib, pkgutil, sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "ctx"))
books = {}
for m in sorted(pkgutil.iter_modules([os.path.join(os.path.dirname(__file__), "ctx")]), key=lambda m: m.name):
    mod = importlib.import_module(m.name)
    for k, v in getattr(mod, "BOOKS", {}).items(): books[k] = v
from groups import GROUPS
for b, v in books.items():
    covered = set()
    for s in v["sections"]: covered.update(range(s["ch"][0], s["ch"][1] + 1))
    missing = [c for c in map(int, v["chapters"]) if c not in covered]
    assert not missing, (b, missing)
out = {"intro": "Historical context for each chapter of the Hebrew Bible: when the story is set, when scholars think it was written, what was happening at the time, and the evidence outside the Bible. Chapters that belong together are cross-referenced.", "books": books, "groups": GROUPS}
json.dump(out, open("site/chapter-context.json", "w"), ensure_ascii=False, separators=(",", ":"))
print({b: len(v["chapters"]) for b, v in books.items()}, "groups", len(GROUPS), "bytes", os.path.getsize("site/chapter-context.json"))
