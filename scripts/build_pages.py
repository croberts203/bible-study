#!/usr/bin/env python3
"""Build one plain HTML page per entry (difficult passages, good ideas, manuscripts, prophecies, ...).

Why: the app lives at /app/#/..., and search engines and link previews treat every #-address as the
homepage. These pages give each entry its own address, title, description and preview picture, with the
full text readable without JavaScript, and a button that opens the same entry in the app.

Output: site/e/<kind>/<id>.html, site/e/index.html, the whole-topic pages in topics.py, and all of them added to site/sitemap.xml.
Run: python3 scripts/build_pages.py   (the deploy workflow runs it on every build)
"""
import json, os, re, html, urllib.parse, datetime
import topics

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site")
SITE = "https://biblestruth.com"
J = lambda f: json.load(open(os.path.join(ROOT, f), encoding="utf-8"))
esc = lambda s: html.escape(str(s or ""), quote=True)

BOOKS = {b["osis"]: b["name"] for b in J("books.json")}

def fmt_ref(r):
    """'Gen.19.4-8' -> 'Genesis 19:4–8'; 'Gen.6.5-9.17' -> 'Genesis 6:5–9:17'; 'Josh.1.1-Judg.2.3' -> 'Joshua 1:1 – Judges 2:3'"""
    if not r: return ""
    a, _, b = r.partition("-")
    pa = a.split(".")
    bk = BOOKS.get(pa[0], pa[0])
    left = f"{bk} {pa[1]}" + (f":{pa[2]}" if len(pa) > 2 else "") if len(pa) > 1 else bk
    if not b: return left
    pb = b.split(".")
    if pb[0] in BOOKS:  # other book
        return f"{left} – {fmt_ref(b)}"
    if len(pb) == 1: return f"{left}–{pb[0]}"
    if len(pb) == 2: return f"{left}–{pb[1]}" if len(pa) > 2 and pb[0] == pa[1] else f"{left}–{pb[0]}:{pb[1]}"
    return f"{left}–{b}"

def ref_link(r):
    pa = r.split("-")[0].split(".")
    href = f"/app/#/read/{pa[0]}/{pa[1]}" + (f"/{pa[2]}" if len(pa) > 2 else "") if len(pa) > 1 else f"/app/#/read/{pa[0]}/1"
    return f'<a href="{esc(href)}">{esc(fmt_ref(r))}</a>'

def refs_html(refs):
    return "; ".join(ref_link(r) for r in (refs or []) if r)

def commons_img(img, width=1200):
    if not img or not img.get("file"): return None
    return "https://commons.wikimedia.org/wiki/Special:FilePath/" + urllib.parse.quote(img["file"].replace(" ", "_")) + f"?width={width}"

def para(label, text):
    return f"<h2>{esc(label)}</h2><p>{esc(text)}</p>" if text else ""

def items_list(label, xs):
    xs = [x for x in (xs or []) if x]
    return f"<h2>{esc(label)}</h2><ul>" + "".join(f"<li>{esc(x)}</li>" for x in xs) + "</ul>" if xs else ""

VERIFY = " (please verify)"
def sources_html(sources, wiki=None, links=None, label="Sources"):
    out = []
    for s in sources or []:
        if isinstance(s, dict) and s.get("url"): out.append(f'<li><a href="{esc(s["url"])}" rel="noopener">{esc(s.get("label") or s["url"])}</a>{VERIFY if "wikipedia.org" in s["url"] else ""}</li>')
        elif isinstance(s, dict): out.append(f"<li>{esc(s.get('label') or s.get('name'))}</li>")
        elif isinstance(s, str) and s.startswith("http"): out.append(f'<li><a href="{esc(s)}" rel="noopener">{esc(s)}</a></li>')
        elif s: out.append(f"<li>{esc(s)}</li>")
    for l in links or []:
        if isinstance(l, dict): out.append(f'<li><a href="{esc(l.get("url"))}" rel="noopener">{esc(l.get("label") or l.get("url"))}</a>{VERIFY if "wikipedia.org" in (l.get("url") or "") else ""}</li>')
        elif l: out.append(f'<li><a href="{esc(l)}" rel="noopener">{"Wikipedia: " if "wikipedia.org" in l else ""}{esc(urllib.parse.unquote(l.rsplit("/", 1)[-1]).replace("_", " "))}</a>{VERIFY if "wikipedia.org" in l else ""}</li>')
    for w in wiki or []:
        out.append(f'<li><a href="{esc(w)}" rel="noopener">Wikipedia: {esc(urllib.parse.unquote(w.rsplit("/", 1)[-1]).replace("_", " "))}</a>{VERIFY}</li>')
    return f"<h2>{esc(label)}</h2><ul class=src>" + "".join(out) + "</ul>" if out else ""

def short(s, n=158):
    s = re.sub(r"\s+", " ", s or "").strip()
    return s if len(s) <= n else s[: n - 1].rsplit(" ", 1)[0] + "…"

CSS = """body{margin:0;font:17px/1.6 Georgia,'Times New Roman',serif;color:#1d2330;background:#faf8f3}
header,footer{background:#1f2a44;color:#fff}header a,footer a{color:#fff}header div,footer div{max-width:760px;margin:0 auto;padding:.7rem 1.1rem}
header a{text-decoration:none;font:600 1.05rem system-ui,sans-serif}main{max-width:760px;margin:0 auto;padding:1.2rem 1.1rem 2.5rem}
h1{font-size:1.75rem;line-height:1.25;margin:.4rem 0 .3rem}h2{font:600 1rem system-ui,sans-serif;margin:1.4rem 0 .3rem;color:#3b4660}
.crumb,.meta,.small{font:14px/1.5 system-ui,sans-serif;color:#5b6475}.crumb a{color:#5b6475}
.tag{display:inline-block;font:600 12px system-ui,sans-serif;padding:.15rem .5rem;border-radius:999px;background:#e8e4d8;color:#3b3526;margin:.2rem .3rem .2rem 0}
.btn{display:inline-block;margin:1rem .6rem .2rem 0;padding:.6rem 1rem;border-radius:8px;background:#1f2a44;color:#fff;text-decoration:none;font:600 15px system-ui,sans-serif}
.btn.alt{background:#fff;color:#1f2a44;border:1px solid #c9c3b3}figure{margin:1rem 0}figure img{max-width:100%;height:auto;border-radius:6px}
figcaption{font:13px system-ui,sans-serif;color:#5b6475}ul.src li{font:15px/1.5 system-ui,sans-serif;margin:.2rem 0}a{color:#1a4f8b}
.grid{columns:2 300px}.grid li{break-inside:avoid;margin:.15rem 0}footer div{font:14px system-ui,sans-serif}
@media (prefers-color-scheme:dark){body{background:#14171f;color:#e6e6e6}h2{color:#aab4cc}.crumb,.meta,.small,figcaption,.crumb a{color:#9aa3b5}
.tag{background:#2a2f3c;color:#ddd}a{color:#8ab4f8}.btn.alt{background:#1e2230;color:#ddd;border-color:#3a4050}}"""

def page(kind, kind_label, x_id, title, desc, body, img=None, img_caption=None, app_href=None):
    url = f"{SITE}/e/{kind}/{x_id}.html"
    og = img or f"{SITE}/share.jpg"
    app_href = app_href or f"/app/#/{kind}?open={urllib.parse.quote(x_id)}"
    ld = {"@context": "https://schema.org", "@type": "Article", "headline": title[:110], "description": desc, "url": url, "image": og,
          "inLanguage": "en", "isAccessibleForFree": True, "publisher": {"@type": "Organization", "name": "Bible Sources", "url": SITE + "/"},
          "isPartOf": {"@type": "CollectionPage", "name": kind_label, "url": f"{SITE}/e/#{kind}"}}
    fig = f'<figure><img src="{esc(commons_img({"file": img_caption[0]}, 900))}" alt="{esc(title)}" loading="lazy"><figcaption>{esc(img_caption[1])} — <a href="https://commons.wikimedia.org/wiki/File:{esc(urllib.parse.quote(img_caption[0].replace(" ", "_")))}" rel="noopener">photo on Wikimedia Commons</a></figcaption></figure>' if img_caption else ""
    tp = topics.KIND_TOPIC.get(kind)
    see = f'<p>Part of: <a href="/{tp}.html"><b>{esc(topics.TOPICS[tp][0])}</b></a></p>' if tp else ""
    mail = "mailto:chris@biblestruth.com?subject=" + urllib.parse.quote("Correction: " + title) + "&body=" + urllib.parse.quote("\n\nPage: " + url)
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)} — {esc(kind_label)} | Bible Sources</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="article"><meta property="og:site_name" content="Bible Sources">
<meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}"><meta property="og:image" content="{esc(og)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(desc)}"><meta name="twitter:image" content="{esc(og)}">
<link rel="icon" href="/icon.svg">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
<style>{CSS}</style></head>
<body><header><div><a href="/">📖 Bible Sources</a> <span class="small" style="color:#c9d2e6">· biblestruth.com</span></div></header>
<main><p class="crumb"><a href="/e/">All entries</a> › <a href="/e/#{kind}">{esc(kind_label)}</a></p>
<h1>{esc(title)}</h1>
{body}
{fig}
{see}
<p><a class="btn" href="{esc(app_href)}">Open in the Bible Sources app ›</a><a class="btn alt" href="{esc(mail)}">Suggest a correction</a></p>
<p class="small">Bible Sources is a free study site: the Hebrew Bible, Greek New Testament and Septuagint beside English, with what historians and scholars say about each passage. <a href="/">About the site</a> · <a href="/tour.html">Video tour</a></p>
</main><footer><div>© Bible Sources · <a href="mailto:chris@biblestruth.com">chris@biblestruth.com</a> · <a href="/privacy.html">Privacy</a></div><p data-amazon-disclosure style="margin:14px auto 0;padding:0 16px;text-align:center;font-size:14px">As an Amazon Associate I earn from qualifying purchases.</p></footer></body></html>
"""

def tags(*xs): return "<p>" + "".join(f'<span class="tag">{esc(x)}</span>' for x in xs if x) + "</p>"

pages = []  # (kind, kind_label, id, title, desc)
def emit(kind, kind_label, x_id, title, desc, body, img_file=None, img_caption=None, app_href=None):
    fid = re.sub(r"[^A-Za-z0-9_.-]", "-", x_id)
    os.makedirs(os.path.join(ROOT, "e", kind), exist_ok=True)
    cap = (img_file, img_caption) if img_file else None
    with open(os.path.join(ROOT, "e", kind, fid + ".html"), "w", encoding="utf-8") as f:
        f.write(page(kind, kind_label, fid, title, desc, body, commons_img({"file": img_file}) if img_file else None, cap, app_href or f"/app/#/{kind}?open={urllib.parse.quote(x_id)}"))
    pages.append((kind, kind_label, fid, title, desc))

# ---------------------------------------------------------------- each kind of entry
hard = J("hard-passages.json"); hard_ids = {x["id"]: x for x in hard["items"]}
for x in hard["items"]:
    body = tags(hard["categories"].get(x["cat"]), "How the text presents it: " + hard["stances"].get(x["stance"], x["stance"])) + \
        f'<p class="meta">{refs_html(x["refs"])}</p>' + para("What happens", x["what"]) + items_list("How readers interpret it", x.get("views")) + \
        sources_html(x.get("sources"), x.get("wiki"))
    emit("hard", "Difficult passages", x["id"], x["title"], short(f'{", ".join(fmt_ref(r) for r in x["refs"])}: {x["what"]}'), body)

firsts = J("bible-firsts.json")
for x in firsts["items"]:
    rl = firsts["ratings"].get(x["rating"], [x["rating"], ""])
    against = "".join(f'<li><a href="/e/hard/{esc(a)}.html">{esc(hard_ids[a]["title"])}</a> — {esc("; ".join(fmt_ref(r) for r in hard_ids[a]["refs"]))}</li>' for a in x.get("against", []) if a in hard_ids)
    if x.get("againstNote"):
        n = x["againstNote"]; against += f"<li>{esc(n[0] if isinstance(n, list) else n)}" + (f' ({esc("; ".join(fmt_ref(r) for r in n[1]))})' if isinstance(n, list) and len(n) > 1 else "") + "</li>"
    body = tags("Was it first? " + rl[0], "Hebrew Bible" if x.get("t") == "OT" else "New Testament") + f'<p class="meta">{refs_html(x["refs"])}</p>' + \
        para("What it says", x.get("says")) + para("Was it first?", x.get("first")) + para("What came before", x.get("before")) + para("What was new", x.get("new")) + \
        para("Its legacy", x.get("legacy")) + para("Its limits", x.get("limits")) + \
        (f"<h2>⚖ Where the Bible pulls the other way</h2><ul>{against}</ul>" if against else "") + sources_html(x.get("scholars"), label="Scholars")
    emit("firsts", "Good ideas the Bible introduced", x["id"], x["title"], short(f'Was it first? {rl[0]}. {x.get("says") or ""}'), body)

mss = J("manuscripts.json")
for m in mss["items"]:
    fnd = m.get("found") or {}
    body = tags(m.get("kind"), m.get("lang")) + f'<p class="meta"><b>{esc(m.get("catalog"))}</b> · {esc(m.get("date"))}</p>' + \
        (f'<h2>Contains</h2><p>{refs_html(m.get("contents")) or esc(", ".join(BOOKS.get(b, b) for b in m.get("books") or []))}</p>' if m.get("contents") or m.get("books") else "") + \
        para("Where it is today", m.get("location")) + para("Where it was found", fnd.get("where")) + para("When", fnd.get("when")) + para("By whom", fnd.get("who")) + \
        para("The story", fnd.get("context")) + para("Note", m.get("note")) + \
        ("<h2>How it's dated</h2><p>By handwriting alone — no dated colophon or securely dated find. Such estimates give a range, often a century or more.</p>" if str(m.get("kind", "")).startswith("Papyrus codex") and m.get("y", 0) > 0 else "") + \
        sources_html(m.get("sources"), links=m.get("links"))
    img = m.get("img") or {}
    emit("manuscripts", "The oldest copies", m["id"], m["name"], short(f'{m.get("catalog")}, {m.get("date")}. {fnd.get("context") or m.get("note") or ""}'), body,
         img.get("file"), " · ".join(x for x in [img.get("by"), img.get("lic")] if x))

proph = J("prophecies.json")
for x in proph["items"]:
    st = proph["statuses"].get(x["status"], {}); c = x.get("context") or {}
    body = tags(st.get("label"), proph["categories"].get(x["cat"])) + f'<p class="meta">Prophecy: {refs_html(x.get("prophecy"))}' + \
        (f' · Fulfilment claimed in: {refs_html(x.get("fulfil"))}' if x.get("fulfil") else "") + "</p>" + \
        para("What it says", x.get("says")) + para("Who spoke it", c.get("who")) + para("When", c.get("when")) + para("The setting", c.get("setting")) + \
        para("What happened", x.get("happened")) + para("What believers say", x.get("believers")) + para("What critics say", x.get("critics")) + para("Eastern Orthodox reading", x.get("orthodox")) + sources_html(None, x.get("wiki"))
    emit("prophecy", "Prophecies in context", x["id"], x["title"], short(f'{st.get("label", "")}. {x.get("says") or ""}'), body)

auth = J("authorship.json")
for x in auth["items"]:
    ev = "".join(f"<li><b>{esc(k)}:</b> {esc(v)}</li>" for k, v in (x.get("evidence") or []))
    sch = [f'{s["name"]} ({s.get("where", "")}), {s.get("work", "")}{", " + str(s["year"]) if s.get("year") else ""}' if isinstance(s, dict) else s for s in x.get("scholars") or []]
    body = tags(auth["consensus"].get(x.get("consensus")), "Old Testament" if x.get("testament") == "OT" else "New Testament") + \
        f'<p class="meta">{esc(", ".join(BOOKS.get(b, b) for b in x.get("books") or []))} · {esc(x.get("dates"))}</p>' + para("Summary", x.get("summary")) + \
        (f"<h2>The evidence</h2><ul>{ev}</ul>" if ev else "") + para("The other view", x.get("counter")) + items_list("Scholars", sch) + para("Note", x.get("notes")) + sources_html(None, x.get("wiki"))
    emit("authorship", "Who really wrote it?", x["id"], x["title"], short(x.get("summary")), body)

early = J("early-writings.json")
for x in early["items"]:
    ms = x.get("ms") or {}
    body = tags(early["categories"].get(x.get("cat"))) + f'<p class="meta">{esc(x.get("author"))} · {esc(x.get("date"))} · {esc(x.get("place"))}</p>' + \
        para("What it is", x.get("about")) + para("What it shows about the New Testament", x.get("nt")) + para("Why it matters", x.get("why")) + \
        (para("Oldest surviving copy", " · ".join(v for v in [ms.get("catalog"), ms.get("date"), ms.get("location"), ms.get("where")] if v)) if ms else "") + \
        sources_html(x.get("scholars"), links=x.get("links"), label="Scholars and further reading")
    img = x.get("img") or {}
    emit("early", "Early Christian writings", x["id"], x["title"], short(f'{x.get("date")}. {x.get("about")}'), body, img.get("file"), " · ".join(v for v in [img.get("by"), img.get("lic")] if v))

anc = J("ancient-sources.json")
for x in anc["items"]:
    rel = (anc["relations"].get(x.get("rel")) or {}).get("label"); tx = x.get("text") or {}
    body = tags(rel, x.get("kind")) + f'<p class="meta">{esc(x.get("source"))} · {esc(x.get("date"))} · Bible: {refs_html(x.get("refs"))}</p>' + \
        para("Where it is today", x.get("held")) + para("What it says", x.get("says")) + para("Note", x.get("note")) + \
        para("How the text survives", " ".join(v for v in [(anc["textStatus"].get(tx.get("status")) or {}).get("label"), tx.get("transmission"), tx.get("note")] if v)) + \
        sources_html(x.get("sources"), x.get("wiki"), x.get("links"))
    img = x.get("img") or {}
    emit("ancient", "History outside the Bible", x["id"], x["title"], short(f'{rel or ""}: {x.get("says") or ""}'), body, img.get("file"), " · ".join(v for v in [img.get("by"), img.get("lic")] if v))

ntc = J("nt-context.json")
for x in ntc["items"]:
    body = tags(ntc["methods"].get(x.get("method"))) + f'<p class="meta">New Testament: {ref_link(x["nt"])} · Hebrew Bible: {ref_link(x["ot"])}</p>' + \
        para("What the New Testament says", x.get("ntSays")) + para("The original context", x.get("original")) + para("Explanation", x.get("explanation")) + \
        para("Misunderstanding or method?", x.get("misread")) + sources_html(x.get("scholars"), links=x.get("links"), label="Scholars and further reading")
    emit("ntcontext", "Read out of context?", x["id"], x["title"], short(f'{fmt_ref(x["nt"])} uses {fmt_ref(x["ot"])}. {x.get("original") or ""}'), body)

lxx = J("septuagint.json")
for x in lxx["items"]:
    ty = (lxx["types"].get(x.get("type")) or {}).get("label")
    body = tags(ty) + f'<p class="meta">{ref_link(x["ref"])}' + (f' · Used in: {refs_html(x.get("nt"))}' if x.get("nt") else "") + "</p>" + \
        para("The Hebrew", x.get("hebrew")) + para("The Greek", x.get("greek")) + para("Effect", x.get("effect")) + para("Note", x.get("note")) + para("Eastern Orthodox reading", x.get("orthodox")) + sources_html(x.get("refs"))
    emit("septuagint", "Septuagint vs Hebrew", x["id"], f'{fmt_ref(x["ref"])}: {x["title"]}', short(f'{ty or ""}. Hebrew: {x.get("hebrew") or ""}'), body)

con = J("contradictions.json")
for x in con["items"]:
    ps = "".join(f'<li>{ref_link(p["ref"])}: {esc(p.get("says"))}</li>' for p in x.get("passages") or [])
    body = tags(con["categories"].get(x.get("cat"))) + (f"<h2>The passages</h2><ul>{ps}</ul>" if ps else "") + items_list("Explanations offered", x.get("explanations")) + \
        para("Note", x.get("note")) + sources_html(x.get("sources"), x.get("wiki"))
    emit("contradictions", "Apparent contradictions", x["id"], x["title"], short("; ".join(f'{fmt_ref(p["ref"])}: {p.get("says")}' for p in x.get("passages") or [])), body)

# ---------------------------------------------------------------- whole-topic pages (topics.py)
topic_pages = topics.build(ROOT, J, globals())

# ---------------------------------------------------------------- index page
groups = {}
for k, kl, i, t, d in pages: groups.setdefault((k, kl), []).append((i, t))
idx = "".join(f'<h2 id="{k}">{esc(kl)} <span class="small">({len(v)})</span></h2><ul class="grid">' + "".join(f'<li><a href="/e/{k}/{i}.html">{esc(t)}</a></li>' for i, t in sorted(v, key=lambda z: z[1].lower())) + "</ul>" for (k, kl), v in groups.items())
big = "".join(f'<li><a href="/{f}">{esc(l)}</a></li>' for f, l in topic_pages)
html_idx = page("e", "Bible Sources", "index", "Every entry on Bible Sources", f"All {len(pages)} entries: difficult passages, good ideas the Bible introduced, the oldest manuscripts, prophecies in context, authorship, early writings, ancient sources, the Septuagint and apparent contradictions.",
                f"<p>Each entry is also available inside the app, with links to the verses in Hebrew, Greek and English.</p><h2>Start with a big question</h2><ul>{big}<li><a href='/hebrew-bible-nt-quran.html'>Where the New Testament and the Quran differ from the Hebrew Bible</a></li></ul>{idx}", app_href="/app/#/study")
html_idx = html_idx.replace("<title>Every entry on Bible Sources — Bible Sources | Bible Sources", "<title>Every entry — difficult passages, manuscripts, prophecies and more | Bible Sources")
html_idx = html_idx.replace(f"{SITE}/e/e/index.html", f"{SITE}/e/").replace('<p class="crumb"><a href="/e/">All entries</a> › <a href="/e/#e">Bible Sources</a></p>', "")
with open(os.path.join(ROOT, "e", "index.html"), "w", encoding="utf-8") as f: f.write(html_idx)
try: os.remove(os.path.join(ROOT, "e", "e"))
except OSError: pass


# ---------------------------------------------------------------- must read
mr = json.load(open(os.path.join(ROOT, "must-read.json"), encoding="utf-8"))
def mr_book(b, who):
    q = urllib.parse.quote(f"{b['title']} {b.get('authors') or who}")
    href = b.get("url") or f"https://search.worldcat.org/search?q={q}"
    art = b.get("url") or (b.get("note") or "").lower().startswith("article")
    aq = urllib.parse.quote(f"{b['title'].split(':')[0]} {re.split(' and |,', b.get('authors') or who)[0]}")
    amz = '' if art else f' · <a href="https://www.amazon.com/s?i=stripbooks&amp;k={aq}&amp;tag=cdrstudios-20" rel="noopener sponsored nofollow">Amazon (paid link)</a>'
    return (f'<li><a href="{href}"><cite>{esc(b["title"])}</cite></a> — '
            f'{esc((b.get("authors") + ", ") if b.get("authors") else "")}{esc(b["publisher"])}{(", " + str(b["year"])) if b.get("year") else ""}' + amz
            + (f'<br><span class="muted">{esc(b["note"])}</span>' if b.get("note") else "") + "</li>")
f = mr["featured"]
body = (f"<p>{esc(mr['intro'])}</p><h2>★ {esc(f['name'])}</h2><p><em>{esc(f['role'])}</em></p><p>{esc(f['why'])}</p>"
        f"<ul>{''.join(mr_book(b, f['name']) for b in f['books'])}</ul><p><a href=\"{f['site']}\">His website and blog, Variant Readings ›</a></p>")
for g in mr["groups"]:
    body += f"<h2>{esc(g['title'])}</h2>"
    for a in g["authors"]:
        body += f"<h3>{esc(a['name'])}</h3>" + (f"<p><em>{esc(a['role'])}</em></p>" if a.get("role") else "") + f"<ul>{''.join(mr_book(b, a['name']) for b in a['books'])}</ul>"
html_mr = page("e", "Bible Sources", "must-read", "Must read: our favorite historians and authors on the Bible",
               "Brent Nongbri's God's Library and other books by historians of the Bible, its manuscripts, archaeology and the Septuagint.", body, app_href="/app/#/mustread")
os.makedirs(os.path.join(ROOT, "e"), exist_ok=True)
with open(os.path.join(ROOT, "e", "must-read.html"), "w", encoding="utf-8") as fh: fh.write(html_mr.replace(f"{SITE}/e/e/must-read.html", f"{SITE}/e/must-read.html").replace('<p class="crumb"><a href="/e/">All entries</a> › <a href="/e/#e">Bible Sources</a></p>', '<p class="crumb"><a href="/">Bible Sources</a> › <a href="/e/">All entries</a></p>').replace("on the Bible — Bible Sources | Bible Sources", "on the Bible | Bible Sources"))

# ---------------------------------------------------------------- sitemap
sm_path = os.path.join(ROOT, "sitemap.xml"); sm = open(sm_path, encoding="utf-8").read()
own = "|".join(["e/[^<]*", r"hebrew-bible-nt-quran\.html"] + [re.escape(f) for f, _ in topic_pages])  # everything added below
sm = re.sub(rf"\s*<url><loc>https://biblestruth\.com/(?:{own})</loc>.*?</url>", "", sm, flags=re.S)
today = datetime.date.today().isoformat()
add = "".join(f"\n  <url><loc>{SITE}/{f}</loc><lastmod>{today}</lastmod><priority>0.9</priority></url>" for f, _ in topic_pages) + f"\n  <url><loc>{SITE}/hebrew-bible-nt-quran.html</loc><lastmod>{today}</lastmod><priority>0.8</priority></url>" + f"\n  <url><loc>{SITE}/e/must-read.html</loc><lastmod>{today}</lastmod><priority>0.7</priority></url>" + f"\n  <url><loc>{SITE}/e/</loc><lastmod>{today}</lastmod><priority>0.7</priority></url>" + "".join(f"\n  <url><loc>{SITE}/e/{k}/{i}.html</loc><lastmod>{today}</lastmod><priority>0.6</priority></url>" for k, kl, i, t, d in pages)
sm = sm.replace("</urlset>", add + "\n</urlset>")
open(sm_path, "w", encoding="utf-8").write(sm)
print(f"Built {len(pages)} entry pages in {len(groups)} sections")
