#!/usr/bin/env python3
"""Builds the free subscriber guide site/guides/oldest-manuscripts.pdf from site/manuscripts.json.
Writes the HTML to site/guides/oldest-manuscripts.html; run `node scripts/guide_pdf.mjs` (Playwright) to print the PDF."""
import html, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
esc = lambda s: html.escape(str(s or ""), quote=True)
m = json.load(open(os.path.join(ROOT, "site", "manuscripts.json"), encoding="utf-8"))
books = {b["osis"]: b["name"] for b in (lambda x: x if isinstance(x, list) else x["books"])(json.load(open(os.path.join(ROOT, "site", "books.json"))))}

def contents(x):
    out = []
    for c in x.get("contents", []):
        mm = re.match(r"(\w+)\.(\d+)\.(\d+)(?:-(?:\w+\.)?(\d+)\.(\d+))?", c)
        if mm:
            b, c1, v1, c2, v2 = mm.groups()
            r = f"{books.get(b, b)} {c1}:{v1}" + ((f"–{v2}" if c2 == c1 else f"–{c2}:{v2}") if c2 else "")
        else:
            r = books.get(c, c)
        if r not in out: out.append(r)
    for b in x.get("books", []):
        n = books.get(b, b)
        if n not in out: out.append(n)
    return "; ".join(out[:8]) + (" …" if len(out) > 8 else "")

def era(y): return "Hebrew Bible and Greek Old Testament" if y < 30 or "Codex" in "" else ""

ot = [x for x in m["items"] if not x["id"].startswith("P") and x["id"] not in ("vaticanus", "sinaiticus", "alexandrinus")]
nt = [x for x in m["items"] if x["id"].startswith("P")]
great = [x for x in m["items"] if x["id"] in ("vaticanus", "sinaiticus", "alexandrinus")]

def card(x):
    f = x.get("found") or {}
    return (f'<div class="ms"><h3>{esc(x["name"])}</h3><p class="meta">{esc(x.get("catalog", ""))} · {esc(x.get("kind", ""))} · {esc(x.get("lang", ""))}</p>'
            f'<table><tr><th>Date</th><td>{esc(x["date"])}</td></tr><tr><th>Contains</th><td>{esc(contents(x)) or "—"}</td></tr>'
            f'<tr><th>Held at</th><td>{esc(x.get("location", ""))}</td></tr>'
            + (f'<tr><th>Found</th><td>{esc(f.get("where", ""))}{(" — " + esc(f.get("when", ""))) if f.get("when") else ""}</td></tr>' if f.get("where") else "")
            + "</table>" + (f'<p class="story">{esc(f.get("context", ""))}</p>' if f.get("context") else "") + "</div>")

HTML = f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>The Oldest Bible Manuscripts: A Field Guide — Bible Sources</title>
<style>
@page {{ size: Letter; margin: 0.7in 0.75in; }}
body {{ font: 11pt/1.45 Georgia, 'Times New Roman', serif; color: #1d2330; }}
.cover {{ height: 9.2in; display: flex; flex-direction: column; justify-content: center; page-break-after: always; border-left: 8px solid #c9a227; padding-left: .5in; }}
.cover h1 {{ font-size: 32pt; line-height: 1.15; margin: 0 0 .2in; }} .cover p {{ font-size: 13pt; color: #3b4660; max-width: 5.2in; }}
.brand {{ font: 600 12pt system-ui, sans-serif; color: #1f2a44; letter-spacing: .03em; }}
h2 {{ font: 600 15pt system-ui, sans-serif; color: #1f2a44; border-bottom: 2px solid #c9a227; padding-bottom: 3pt; margin-top: 18pt; page-break-after: avoid; }}
.ms {{ page-break-inside: avoid; border: 1px solid #ddd6c6; border-radius: 6px; padding: 8pt 10pt; margin: 8pt 0; }}
.ms h3 {{ margin: 0; font: 600 12.5pt Georgia, serif; }} .meta {{ margin: 1pt 0 4pt; color: #6b7385; font: 9pt system-ui, sans-serif; }}
table {{ border-collapse: collapse; width: 100%; font-size: 10pt; }} th {{ text-align: left; width: 0.9in; color: #5a4d2e; font: 600 9pt system-ui, sans-serif; vertical-align: top; padding: 1pt 0; }} td {{ padding: 1pt 0; }}
.story {{ font-size: 10pt; color: #3b4660; margin: 4pt 0 0; }}
.box {{ background: #fbf6e6; border-left: 4px solid #c9a227; padding: 8pt 12pt; margin: 10pt 0; }}
.small {{ font-size: 9pt; color: #6b7385; }}
</style></head><body>
<section class="cover"><p class="brand">📖 BIBLE SOURCES · biblestruth.com</p><h1>The Oldest Bible Manuscripts:<br>A Field Guide</h1>
<p>{len(m["items"])} of the earliest surviving copies of the Bible — from silver amulets of the 7th century BC to the great 4th-century codices — with what they contain, where they are kept, how they were found and how their dates are worked out.</p>
<p class="small">A free guide for subscribers. Data from the Bible Sources manuscript list, with sources at biblestruth.com/app/#/manuscripts.</p></section>
<h2>How these dates are worked out</h2>
<p>{esc(m["intro"])}</p>
<div class="box"><b>Reading a date.</b> "c. AD 200" usually means an estimate from handwriting. Where scholars disagree, the date shows the range — for example, Papyrus 66 is traditionally dated around 200, but the handwriting also fits the 4th century. Treat early dates as ranges, not points. For more, see Brent Nongbri, <i>God's Library: The Archaeology of the Earliest Christian Manuscripts</i> (Yale University Press, 2018).</div>
<h2>Hebrew Bible and Greek Old Testament</h2>{"".join(card(x) for x in ot)}
<h2>New Testament papyri</h2>{"".join(card(x) for x in nt)}
<h2>The great codices</h2>{"".join(card(x) for x in great)}
<h2>Keep exploring</h2>
<p>Every verse in the Bible Sources reader shows its oldest surviving copy — tap a verse number. The interactive timeline at <b>biblestruth.com/app/#/manuscripts</b> lets you drag through the centuries and see which books had survived in copies by any year.</p>
<p class="small">© Bible Sources. Free to share for personal and teaching use. Corrections: chris@biblestruth.com</p>
</body></html>"""
os.makedirs(os.path.join(ROOT, "site", "guides"), exist_ok=True)
open(os.path.join(ROOT, "site", "guides", "oldest-manuscripts.html"), "w", encoding="utf-8").write(HTML)
print("guide html written", len(m["items"]), "manuscripts")
