"""Whole-topic pages for the questions people type into a search engine, gathered from the site's own data files:

  /who-wrote-the-bible.html             book-intros.json, authorship.json, manuscripts.json
  /bible-contradictions.html            contradictions.json
  /septuagint-vs-masoretic-text.html    septuagint.json, differences.json, canons.json
  /apocrypha-and-lost-books.html        canons.json, early-writings.json

Called by build_pages.py (which runs on every deploy), so the tables always match the data. Edit the wording here and
the facts in the data files; never edit the built pages. TOPICS lists the pages; KIND_TOPIC says which one each kind of
entry page links back to.
"""
import json, os, re, html

SITE = "https://biblestruth.com"
esc = lambda s: html.escape(str(s or ""), quote=True)

# file name: (short link text, title, description)
TOPICS = {
    "who-wrote-the-bible": ("Who wrote the Bible, and when?", "Who Wrote the Bible? Author and Date of All 66 Books",
        "Who wrote each book of the Bible and when: the traditional author beside what historians conclude, for all 66 books, with the evidence and the other view."),
    "bible-contradictions": ("Bible contradictions, side by side", "Bible Contradictions: {n} Examples Side by Side, With Explanations",
        "{n} passages that appear to contradict each other, side by side with the explanations offered and academic sources. Search or filter by type and decide for yourself."),
    "septuagint-vs-masoretic-text": ("Septuagint vs Masoretic Text", "Septuagint vs Masoretic Text: What Differs and Why",
        "What the Septuagint and the Masoretic Text are, which is older, and {n} verses where the Greek and Hebrew Old Testament differ, with the Dead Sea Scrolls evidence."),
    "apocrypha-and-lost-books": ("The Apocrypha and lost books", "Apocrypha and Lost Books of the Bible: Which Church Reads What",
        "Every book found in some Bibles but not others: what it is, when it was written, and which churches read it, plus the gospels that never made it into any Bible."),
}
KIND_TOPIC = {"authorship": "who-wrote-the-bible", "manuscripts": "who-wrote-the-bible", "contradictions": "bible-contradictions",
              "septuagint": "septuagint-vs-masoretic-text", "early": "apocrypha-and-lost-books"}

CSS = """*{box-sizing:border-box}main.wide{max-width:1020px}main.wide>p,main.wide>ul,main.wide>details{max-width:760px}
.ans{background:#fff;border:1px solid #ddd6c6;border-left:5px solid #c99a2e;border-radius:10px;padding:.9rem 1.1rem;margin:1rem 0;max-width:760px}.ans p{margin:.3rem 0}
main.wide h2{font:700 1.35rem/1.3 Georgia,serif;color:inherit;margin:2.2rem 0 .5rem}main.wide h3{font:600 1.08rem/1.35 system-ui,sans-serif;margin:1.3rem 0 .2rem}
.toc{font:15px/1.7 system-ui,sans-serif;padding-left:1.2rem}.tools{display:flex;flex-wrap:wrap;gap:.5rem;margin:.8rem 0;font:15px system-ui,sans-serif}
.tools input,.tools select{font:16px system-ui,sans-serif;padding:.55rem .7rem;border:1px solid #8d8775;border-radius:8px;background:#fff;color:#1d2330;max-width:100%}.tools input{flex:1 1 220px;min-width:0}
.count{font:14px system-ui,sans-serif;color:#5b6475;margin:.2rem 0}.scroll{overflow-x:auto;border:1px solid #ddd6c6;border-radius:10px}
table{border-collapse:collapse;width:100%;font:15px/1.45 system-ui,sans-serif;background:#fff}th,td{text-align:left;vertical-align:top;padding:.55rem .65rem;border-top:1px solid #e6e0d2}
thead th{background:#1f2a44;color:#fff;border-top:0}tr.sec th{background:#efeadd;color:#3b3526}td .small{display:block}.he{color:#8a4b00}.gr{color:#1a4f8b}
.item{background:#fff;border:1px solid #ddd6c6;border-radius:10px;padding:.8rem 1rem;margin:.7rem 0;max-width:820px}main.wide .item h3{margin:.1rem 0 .4rem}.item ul{margin:.3rem 0;padding-left:1.2rem}.item p{margin:.35rem 0}
.item .lab{font:600 13px system-ui,sans-serif;color:#5b6475;margin:.5rem 0 0}
.mx{min-width:900px}.mx td.c,.mx thead th.c{text-align:center;padding:.5rem .2rem;font-size:14px}.mx tbody th{position:sticky;left:0;background:#fff;min-width:9.5rem}.mx thead th:first-child{position:sticky;left:0}
.y{color:#1b6b2f;font-weight:700}.p{color:#7a5200;font-weight:600}.no{color:#6b6b6b}[hidden]{display:none!important}
.more{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:.6rem;margin:.6rem 0}.more a{display:block;background:#fff;border:1px solid #ddd6c6;border-radius:10px;padding:.7rem .9rem;font:600 15px system-ui,sans-serif;text-decoration:none}
@media (max-width:700px){table.stack thead{display:none}table.stack,table.stack tbody,table.stack tr,table.stack td,table.stack th{display:block;width:100%}table.stack tr{border-top:1px solid #cfc8b6;padding:.4rem 0}
table.stack td,table.stack th{border:0;padding:.2rem .7rem}table.stack td::before{content:attr(data-l);display:block;font:600 12px system-ui,sans-serif;opacity:.75}table.stack tr.sec{padding:0}table.stack tr.sec th{padding:.5rem .7rem}table.stack tbody th[scope=row]{font-size:1.05rem}}
@media (prefers-color-scheme:dark){main.wide h2{color:inherit}.ans,.item,table,.mx tbody th,.more a{background:#1c202a;border-color:#343a48}.ans{border-left-color:#c99a2e}.scroll,th,td{border-color:#343a48}tr.sec th{background:#2a2f3c;color:#e6e6e6}
.tools input,.tools select{background:#1c202a;color:#e6e6e6;border-color:#7a8399}.count,.item .lab{color:#a3abbd}.he{color:#e9b36f}.gr{color:#8ab4f8}.y{color:#7bd694}.p{color:#f0c46a}.no{color:#a3a9b8}table.stack tr{border-color:#343a48}}
@media print{.tools,.count{display:none}}"""

# Search box and drop-down: rows carry data-g (group); section rows and headings hide when nothing under them is left.
JS = """(()=>{const q=document.getElementById("q"),g=document.getElementById("g"),n=document.getElementById("n");if(!q)return;
const rows=[...document.querySelectorAll("[data-g]")].map(e=>[e,e.textContent.toLowerCase()]),secs=[...document.querySelectorAll("[data-sec]")];
const run=()=>{const w=q.value.toLowerCase().split(/\\s+/).filter(Boolean),v=g.value;let c=0;
for(const [e,t] of rows){const ok=(!v||e.dataset.g===v)&&w.every(x=>t.includes(x));e.hidden=!ok;if(ok)c++}
for(const s of secs)s.hidden=!rows.some(([e])=>!e.hidden&&e.dataset.g===s.dataset.sec);
n.textContent=c?`Showing ${c} of ${rows.length}`:"Nothing matches. Try a shorter word or choose All."};
q.addEventListener("input",run);g.addEventListener("change",run);run()})()"""


def tools(label, placeholder, options, all_label):
    opts = "".join(f'<option value="{esc(k)}">{esc(v)}</option>' for k, v in options)
    return (f'<div class="tools"><input id="q" type="search" placeholder="{esc(placeholder)}" aria-label="{esc(label)}">'
            f'<select id="g" aria-label="Show"><option value="">{esc(all_label)}</option>{opts}</select></div><p class="count" id="n" role="status"></p>')

def faq_html(faq):
    return "<h2 id=\"faq\">Common questions</h2>" + "".join(f"<h3>{esc(q)}</h3><p>{a}</p>" for q, a in faq)

def plain(s): return html.unescape(re.sub(r"<[^>]+>", "", s))


def build(root, J, B):
    """root: site folder; J: json loader; B: build_pages' helpers (BOOKS, ref_link, refs_html, fmt_ref, CSS). Returns [(file, link text)]."""
    BOOKS, ref_link, refs_html, fmt_ref = B["BOOKS"], B["ref_link"], B["refs_html"], B["fmt_ref"]
    wiki = lambda url, name: f'<a href="{esc(url)}" rel="noopener">Wikipedia: {esc(name)}</a> (please verify)'
    built = []

    def write(name, body, faq, sources, n="", app="/app/#/study"):
        link, title, desc = (x.format(n=n) for x in TOPICS[name])
        url = f"{SITE}/{name}.html"
        ld = {"@context": "https://schema.org", "@graph": [
            {"@type": "Article", "headline": title, "description": desc, "url": url, "image": f"{SITE}/share.jpg", "inLanguage": "en", "isAccessibleForFree": True,
             "publisher": {"@type": "Organization", "name": "Bible Sources", "url": SITE + "/"}},
            {"@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": 1, "name": "Bible Sources", "item": SITE + "/"},
             {"@type": "ListItem", "position": 2, "name": link, "item": url}]},
            {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": plain(a)}} for q, a in faq]}]}
        more = "".join(f'<a href="/{k}.html">{esc(v[0])} ›</a>' for k, v in TOPICS.items() if k != name) + '<a href="/hebrew-bible-nt-quran.html">Hebrew Bible, New Testament and Quran compared ›</a><a href="/e/">Browse every entry ›</a>'
        out = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="article"><meta property="og:site_name" content="Bible Sources">
<meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}"><meta property="og:image" content="{SITE}/share.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icon.svg">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False).replace("</", "<\\/")}</script>
<style>{B["CSS"]}
{CSS}</style></head>
<body><header><div><a href="/">📖 Bible Sources</a> <span class="small" style="color:#c9d2e6">· biblestruth.com</span></div></header>
<main class="wide"><p class="crumb"><a href="/">Home</a> › {esc(link)}</p>
<h1>{esc(title)}</h1>
{body}
{faq_html(faq)}
<h2 id="sources">Sources</h2><ul class="src">{"".join(f"<li>{s}</li>" for s in sources)}</ul>
<p><a class="btn" href="{app}">Open in the Bible Sources app ›</a><a class="btn alt" href="mailto:chris@biblestruth.com?subject=Correction%3A%20{name}">Suggest a correction</a></p>
<h2>Keep reading</h2><div class="more">{more}</div>
<p class="small">Bible Sources is a free study site: the Hebrew Bible, Greek New Testament and Septuagint beside English, with what historians and scholars say about each passage.</p>
</main><footer><div>© Bible Sources · <a href="mailto:chris@biblestruth.com">chris@biblestruth.com</a> · <a href="/privacy.html">Privacy</a></div><p data-amazon-disclosure style="margin:14px auto 0;padding:0 16px;text-align:center;font-size:14px">As an Amazon Associate I earn from qualifying purchases.</p></footer>
<script>{JS}</script></body></html>
"""
        with open(os.path.join(root, name + ".html"), "w", encoding="utf-8") as f: f.write(out)
        built.append((name + ".html", link))

    # ------------------------------------------------------------ who wrote the Bible
    intro, auth = J("book-intros.json"), J("authorship.json")
    study = {}
    for x in auth["items"]:
        if x["id"] in ("mark-ending", "comma", "1cor-14", "1thess-2"): continue  # single passages, listed separately below
        for b in x["books"]: study.setdefault(b, x["id"])
    # fuller wording where the short introduction only points to a study
    say = {"2Thess": "Scholars are divided: Paul, or a later writer using his name.", "Col": "Probably a follower of Paul (majority view); some think Paul used a secretary.",
           "Eph": "Probably an admirer of Paul who drew on Colossians (majority view).", "Jas": "Debated: Jesus' brother, perhaps with a secretary, or a later writer using his name.",
           "Jude": "Debated: Jude himself, or a later writer using his name.", "Obad": "Nothing else is known of the author.", "Nah": "Nothing else is known of the author.",
           "Hab": "Nothing else is known of the author.", "Hag": "Haggai's dated speeches, told in the third person.", "2Chr": "The same anonymous writer as 1 Chronicles.",
           "Zeph": "Little else is known of the author; the heading gives him a four-generation family tree (1:1)."}
    for b in ("1Tim", "2Tim", "Titus"): say[b] = "A later writer using Paul's name (most critical historians)."
    groups = [("law", "The five books of Moses", "Gen Exod Lev Num Deut"), ("hist", "History books", "Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth"),
              ("poet", "Poetry and wisdom", "Job Ps Prov Eccl Song"), ("proph", "The prophets", "Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal"),
              ("gosp", "Gospels and Acts", "Matt Mark Luke John Acts"), ("paul", "Letters under Paul's name, and Hebrews", "Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb"),
              ("gen", "Other letters and Revelation", "Jas 1Pet 2Pet 1John 2John 3John Jude Rev")]
    assert sorted(b for g in groups for b in g[2].split()) == sorted(intro), "a book is missing from the table"
    rows = ""
    for k, label, books in groups:
        rows += f'<tr class="sec" data-sec="{k}"><th colspan="4">{esc(label)}</th></tr>'
        for b in books.split():
            i = intro[b]; c = say.get(b) or re.sub(r"\s*\(see Who wrote it\)", "", i["critical"])
            ev = f' <a href="/e/authorship/{study[b]}.html" aria-label="The evidence for {esc(BOOKS[b])}">The evidence ›</a>' if b in study else ""
            rows += f'<tr data-g="{k}" id="{b}"><th scope="row">{esc(BOOKS[b])}</th><td data-l="Tradition says">{esc(i["traditional"])}</td><td data-l="Historians say">{esc(c)}{ev}</td><td data-l="When written">{esc(i["date"])}</td></tr>'
    nt = [b for g in groups[4:] for b in g[2].split()]
    def first_year(b): return int(re.search(r"AD (\d+)", intro[b]["date"]).group(1))
    order = "".join(f'<li><b>{esc(BOOKS[b])}</b> <span class="small">{esc(intro[b]["date"])}</span></li>' for b in sorted(nt, key=first_year))
    studies = "".join(f'<details class="item"><summary><b>{esc(x["title"])}</b> <span class="small">({esc(auth["consensus"][x["consensus"]].lower())})</span></summary><p>{esc(x["summary"])}</p>'
                      + (f'<p class="lab">The other view</p><p>{esc(x["counter"])}</p>' if x.get("counter") else "") + f'<p><a href="/e/authorship/{x["id"]}.html">Read the evidence and the scholars ›</a></p></details>' for x in auth["items"])
    ms = {m["id"]: m for m in J("manuscripts.json")["items"]}
    old = "".join(f'<tr><th scope="row"><a href="/e/manuscripts/{m}.html">{esc(ms[m]["name"])}</a></th><td data-l="Date">{esc(ms[m]["date"])}</td><td data-l="What it holds">{what}</td><td data-l="Where it is">{esc(ms[m]["location"])}</td></tr>' for m, what in
                  [("ketef-hinnom", "Two tiny silver scrolls with words of the priestly blessing (Numbers 6)"), ("1QIsaa", "The whole book of Isaiah in Hebrew"), ("P52", "A scrap of John 18 in Greek"),
                   ("vaticanus", "Most of the Greek Bible"), ("sinaiticus", "Much of the Greek Old Testament and the oldest complete New Testament"), ("leningrad", "The oldest complete Hebrew Bible")])
    body = f"""<div class="ans"><p><b>Short answer.</b> No single person wrote the Bible. It is a library of 66 books (more in Catholic and Orthodox Bibles) written by many people over roughly a thousand years. Many of the books don't name their author, and many were edited more than once.</p>
<p><b>When?</b> Historians date most of the Hebrew Bible between about the 8th and 2nd centuries BC, with some older poems and sources, and the New Testament between about AD 50 and the early 2nd century.</p>
<p><b>Tradition</b> credits Moses, David, Solomon, the prophets, the apostles and their companions. Many believers still hold that view, and the table shows both.</p></div>
<ul class="toc"><li><a href="#books">All 66 books: author and date</a></li><li><a href="#order">The New Testament in the order it was written</a></li><li><a href="#evidence">The evidence, book by book</a></li><li><a href="#oldest">The oldest copies that survive</a></li><li><a href="#faq">Common questions</a></li></ul>
<h2 id="books">All 66 books: who wrote them and when</h2>
<p>“Tradition says” is the author named by Jewish or Christian tradition. “Historians say” is the usual view in university scholarship. Dates are estimates; “c.” means about.</p>
{tools("Search the books", "Search: Isaiah, Moses, Paul, anonymous…", [(k, l) for k, l, _ in groups], "All 66 books")}
<div class="scroll"><table class="stack"><thead><tr><th>Book</th><th>Tradition says</th><th>Historians say</th><th>When written</th></tr></thead><tbody>{rows}</tbody></table></div>
<h2 id="order">The New Testament in the order it was written</h2>
<p>The New Testament isn't printed in the order it was written. Paul's letters come first in time, before any of the Gospels. This list sorts the books by the earliest year in each date range, so books with overlapping ranges could change places.</p>
<ol class="grid">{order}</ol>
<h2 id="evidence">The evidence, book by book</h2>
<p>Each study gives the main conclusion, how widely it is held, and the other view. Open one to read it; the link inside goes to the full evidence and the scholars.</p>
{studies}
<h2 id="oldest">The oldest copies that survive</h2>
<p>No original of any biblical book has survived. What we have are copies, some made many centuries later.</p>
<div class="scroll"><table class="stack"><thead><tr><th>Copy</th><th>Date</th><th>What it holds</th><th>Where it is</th></tr></thead><tbody>{old}</tbody></table></div>
<p><a href="/guides/oldest-manuscripts.html">Read the free guide to the oldest manuscripts ›</a></p>"""
    faq = [("Did Moses write the first five books?", 'Jewish and Christian tradition says he did. The books themselves are anonymous. University scholars agree they were combined from several sources and edited over centuries, reaching roughly their final form in the 5th or 4th century BC. They still disagree about how many sources there were. <a href="/e/authorship/pentateuch.html">See the evidence.</a>'),
           ("Who wrote the four Gospels?", 'The Gospels don\'t name their authors. The titles “according to Matthew, Mark, Luke and John” are first clearly recorded by Irenaeus around AD 180. Most historians think Mark came first (about AD 66–70) and that Matthew and Luke used it. <a href="/e/authorship/synoptic.html">See the evidence.</a>'),
           ("Which letters did Paul really write?", 'Virtually all historians accept seven: Romans, 1 and 2 Corinthians, Galatians, Philippians, 1 Thessalonians and Philemon. The other six that carry his name are disputed to different degrees, and Hebrews never names its author. <a href="/e/authorship/paul-authentic.html">See the evidence.</a>'),
           ("How old is the Bible?", "Its oldest parts are nearly 3,000 years old and its youngest about 1,900. The oldest surviving scrap of biblical text, on the silver scrolls from Ketef Hinnom, dates from about 600 BC."),
           ("Who decided which books are in the Bible?", 'No single meeting did. The lists settled gradually, and churches still differ today. The first list with exactly the 27 New Testament books is a letter by Athanasius in AD 367. <a href="/apocrypha-and-lost-books.html">See which church reads which books.</a>')]
    seen, src = set(), []
    for x in auth["items"]:
        s = next((s for s in x["scholars"] if isinstance(s, dict) and (s.get("year") or 0) > 1980), None)
        if s and (s["name"], s["work"]) not in seen:
            seen.add((s["name"], s["work"])); src.append(f'{esc(s["name"])} ({esc(s["where"])}), <i>{esc(s["work"])}</i>, {s["year"]}')
    write("who-wrote-the-bible", body, faq, src + ["Every scholar and work is listed on each study's own page, linked above."], app="/app/#/authorship")

    # ------------------------------------------------------------ contradictions
    con = J("contradictions.json"); items = con["items"]; names = {"numbers": "Different numbers: Samuel and Kings vs Chronicles", "history": "Old Testament stories", "gospels": "The Gospels", "acts": "Acts", "teaching": "Teachings"}
    assert set(names) == set(con["categories"]), "a contradictions category has no heading"
    cards = ""
    for k, label in names.items():
        its = [x for x in items if x["cat"] == k]
        cards += f'<h2 id="{k}" data-sec="{k}">{esc(label)} <span class="small">({len(its)})</span></h2>'
        for x in its:
            cards += (f'<article class="item" data-g="{k}" id="{esc(x["id"])}"><h3>{esc(x["title"])}</h3><ul>' + "".join(f'<li><b>{ref_link(p["ref"])}:</b> {esc(p["says"])}</li>' for p in x["passages"]) + "</ul>"
                      + '<p class="lab">Explanations offered</p><ul>' + "".join(f"<li>{esc(e)}</li>" for e in x["explanations"]) + "</ul>" + (f'<p class="small"><b>Note:</b> {esc(x["note"])}</p>' if x.get("note") else "")
                      + f'<p class="small"><a href="/e/contradictions/{esc(x["id"])}.html">Sources for this one ›</a></p></article>')
    body = f"""<div class="ans"><p><b>Short answer.</b> The Bible does contain passages that disagree on the surface: different numbers for the same battle, different details in the four Gospels, and teachings that pull in different directions. This page sets {len(items)} of the best-known ones side by side.</p>
<p><b>What people make of them differs.</b> Many believers hold that each has an explanation, such as a copying slip, a rounded number or two witnesses telling one event. Most historians see separate authors and sources who did not always agree. The main explanations offered are listed under each one, so you can judge it yourself.</p></div>
<ul class="toc">{"".join(f'<li><a href="#{k}">{esc(l)}</a> ({sum(1 for x in items if x["cat"] == k)})</li>' for k, l in names.items())}<li><a href="#faq">Common questions</a></li></ul>
<h2 id="how">How to weigh one</h2>
<ul><li><b>Read both passages whole.</b> Every reference below opens the chapter, with the Hebrew or Greek beside the English.</li><li><b>Ask what kind of difference it is.</b> A different number, a different detail and a different teaching are three separate things.</li>
<li><b>Check the oldest copies.</b> Some differences come from copying or translation. <a href="/septuagint-vs-masoretic-text.html">The Greek and the Hebrew sometimes give different numbers.</a></li><li><b>Ask what each writer was doing.</b> Chronicles retells Samuel and Kings, and Matthew and Luke retell Mark, each for its own readers.</li></ul>
{tools("Search the list", "Search: Goliath, Judas, census, tomb…", list(names.items()), f"All {len(items)}")}
{cards}"""
    faq = [("How many contradictions are in the Bible?", f"There is no agreed number, because it depends on what you count. Long lists online often include differences in wording that few scholars would call contradictions. This page covers {len(items)} that are widely discussed."),
           ("Do the Gospels contradict each other?", 'They differ in many details, such as who went to the tomb, what the sign on the cross said, and the hour of the crucifixion. Some readers combine the accounts into one. Most historians treat them as four separate accounts, two of which (Matthew and Luke) used Mark. <a href="#gospels">See the Gospel examples.</a>'),
           ("Did early Christians notice these differences?", 'Yes. Around AD 170 Tatian wove the four Gospels into <a href="/e/early/tatian.html">one continuous story</a>. In a letter to Jerome in AD 405, <a href="https://www.newadvent.org/fathers/1102082.htm" rel="noopener">Augustine wrote</a> that when something in Scripture seemed opposed to truth, he assumed the manuscript was faulty, the translator had missed the meaning, or he himself had failed to understand it.'),
           ("Why do Samuel–Kings and Chronicles give different numbers?", "Chronicles was written later, using Samuel and Kings as its main source. Some differences look like copying errors, since numbers were easily miscopied; others may reflect a different way of counting or the later writer's own aims.")]
    seen, src = set(), []
    for x in items:
        for s in x.get("sources") or []:
            if s.get("kind") == "scholar" and s["url"] not in seen: seen.add(s["url"]); src.append(f'<a href="{esc(s["url"])}" rel="noopener">{esc(s["label"])}</a>')
    write("bible-contradictions", body, faq, src + ['Augustine, <a href="https://www.newadvent.org/fathers/1102082.htm" rel="noopener">Letter 82 to Jerome</a>, paragraph 3 (AD 405)'], n=len(items), app="/app/#/discrepancies")

    # ------------------------------------------------------------ Septuagint vs Masoretic
    lxx, diff = J("septuagint.json"), J("differences.json"); diff = {x["id"]: x for x in diff["items"]}
    types = lxx["types"]; shorter = {"misread": "The translator misread the Hebrew", "interpret": "The translator interpreted", "vorlage": "The Greek had a different Hebrew text", "mt-changed": "The Hebrew was probably changed later"}
    assert set(types) == set(shorter), "a Septuagint type has no heading"
    rows = ""
    for k, l in shorter.items():
        rows += f'<tr class="sec" data-sec="{k}"><th colspan="4">{esc(l)}<span class="small" style="display:block;font-weight:400;color:inherit">{esc(types[k]["desc"])}</span></th></tr>'
        for x in lxx["items"]:
            if x["type"] != k: continue
            used = f'<span class="small">Used in {refs_html(x["nt"])}</span>' if x.get("nt") else ""
            rows += f'<tr data-g="{k}" id="{x["id"]}"><th scope="row">{ref_link(x["ref"])}</th><td data-l="Hebrew (Masoretic)">{esc(x["hebrew"])}</td><td data-l="Greek (Septuagint)">{esc(x["greek"])}</td><td data-l="Why it matters">{esc(x["effect"])}{used} <a href="/e/septuagint/{x["id"]}.html" aria-label="More on {esc(fmt_ref(x["ref"]))}">More ›</a></td></tr>'
    big = "".join(f'<tr><th scope="row">{esc(diff[i]["title"])}</th><td data-l="Hebrew (Masoretic)">{esc(diff[i]["mt"])}</td><td data-l="Greek (Septuagint)">{esc(diff[i]["lxx"].replace("SP", "the Samaritan Pentateuch").replace("LXX", "Septuagint"))}</td><td data-l="Evidence">{esc((diff[i].get("note") or "").replace("SP", "Samaritan Pentateuch").replace("LXX", "Septuagint") or "—")}</td></tr>'
                  for i in ("1sam-17-4", "gen-5-11-ages", "gen-4-8", "isa-53-11", "jer-shorter", "job-shorter", "1sam-17-18", "esth-dan-additions"))
    psalms = "".join(f'<tr><td data-l="Greek number">{esc(g)}</td><td data-l="Hebrew number">{esc(h)}</td></tr>' for g, h in J("canons.json")["psalmTable"])
    body = f"""<div class="ans"><p><b>Short answer.</b> They are two forms of the Old Testament. The <b>Septuagint</b> (LXX) is the Greek translation Jews began in Egypt in the 3rd century BC. The <b>Masoretic Text</b> is the standard Hebrew text, whose vowels and accents were added by Jewish scribes called Masoretes between the 7th and 10th centuries AD.</p>
<p><b>Which is better?</b> Neither one always. The Hebrew is the original language, but the Greek was translated from Hebrew scrolls far older than any complete Hebrew Bible we have. Scholars weigh each verse, using the Dead Sea Scrolls as a third witness.</p></div>
<ul class="toc"><li><a href="#glance">At a glance</a></li><li><a href="#verses">{len(lxx["items"])} differences, verse by verse</a></li><li><a href="#books">Bigger differences: heights, ages and whole books</a></li><li><a href="#nt">Which one the New Testament quotes</a></li><li><a href="#psalms">Why Psalm numbers differ</a></li><li><a href="#timeline">Timeline</a></li><li><a href="#faq">Common questions</a></li></ul>
<h2 id="glance">At a glance</h2>
<div class="scroll"><table class="stack"><thead><tr><th></th><th>Septuagint</th><th>Masoretic Text</th></tr></thead><tbody>
<tr><th scope="row">Language</th><td data-l="Septuagint">Greek, translated from Hebrew and Aramaic</td><td data-l="Masoretic Text">Hebrew, with some Aramaic</td></tr>
<tr><th scope="row">Made</th><td data-l="Septuagint">3rd to about 1st century BC, beginning in Alexandria, Egypt</td><td data-l="Masoretic Text">An ancient consonant text; vowels and accents added in the 7th–10th centuries AD</td></tr>
<tr><th scope="row">Oldest nearly complete copies</th><td data-l="Septuagint"><a href="/e/manuscripts/vaticanus.html">Codex Vaticanus</a>, {esc(ms["vaticanus"]["date"])}</td><td data-l="Masoretic Text"><a href="/e/manuscripts/aleppo.html">Aleppo Codex</a>, {esc(ms["aleppo"]["date"])} (part now lost); <a href="/e/manuscripts/leningrad.html">Leningrad Codex</a>, {esc(ms["leningrad"]["date"])} (complete)</td></tr>
<tr><th scope="row">Books</th><td data-l="Septuagint">The Hebrew books plus others such as Tobit, Wisdom and Maccabees (<a href="/apocrypha-and-lost-books.html">see the list</a>)</td><td data-l="Masoretic Text">The books of the Jewish Bible, the same as the Protestant Old Testament</td></tr>
<tr><th scope="row">Used today by</th><td data-l="Septuagint">The Greek Orthodox Church, as its Old Testament</td><td data-l="Masoretic Text">Jewish communities, and the basis of Protestant and modern Catholic translations</td></tr></tbody></table></div>
<h2 id="verses">{len(lxx["items"])} differences, verse by verse</h2>
<p>Hebrew was written without vowels, and several letters look alike, so a translator could easily read a word another way. The table is grouped by the most likely reason for each difference.</p>
{tools("Search the differences", "Search: virgin, Isaiah, Hebrews 10…", list(shorter.items()), "All reasons")}
<div class="scroll"><table class="stack"><thead><tr><th>Verse</th><th>Hebrew (Masoretic)</th><th>Greek (Septuagint)</th><th>Why it matters</th></tr></thead><tbody>{rows}</tbody></table></div>
<h2 id="books">Bigger differences: heights, ages and whole books</h2>
<div class="scroll"><table class="stack"><thead><tr><th>What</th><th>Hebrew (Masoretic)</th><th>Greek (Septuagint)</th><th>Evidence</th></tr></thead><tbody>{big}</tbody></table></div>
<p><a href="/app/#/differences">See more differences in the app, with the texts beside each other ›</a></p>
<h2 id="nt">Which one the New Testament quotes</h2><p>{esc(lxx["ntuse"]["summary"])}</p>
<h2 id="psalms">Why Psalm numbers differ</h2><p>The Greek joins some psalms and splits others, so most Greek psalm numbers are one lower than the Hebrew ones. Psalm 23 in most English Bibles is Psalm 22 in the Septuagint.</p>
<div class="scroll" style="max-width:420px"><table><thead><tr><th>Greek number</th><th>Hebrew and most English Bibles</th></tr></thead><tbody>{psalms}</tbody></table></div>
<h2 id="timeline">Timeline</h2><ul>{"".join("<li><b>" + esc(h.split(": ", 1)[0]) + ":</b> " + esc(h.split(": ", 1)[1]) + "</li>" for h in lxx["ntuse"]["history"])}</ul>"""
    faq = [("What is the Septuagint?", 'The Septuagint is the ancient Greek translation of the Hebrew Bible, begun in Alexandria in the 3rd century BC. The name comes from the Latin for “seventy”, after the legend that 72 translators made it, and it is often shortened to LXX, the Roman numeral for 70.'),
           ("What is the Masoretic Text?", "It is the standard Hebrew text of the Jewish Bible. The Masoretes were Jewish scribes who, between the 7th and 10th centuries AD, added vowel signs, accents and notes to a consonant text that was already ancient."),
           ("Is the Septuagint older than the Masoretic Text?", "As a translation, yes: it was made about a thousand years before the Masoretes finished their work. But the Hebrew consonants they copied are much older than they were. Many Dead Sea Scrolls, from about 250 BC to AD 70, are close to the Masoretic Text, and a few match the Hebrew behind the Septuagint."),
           ("Which did Jesus and the apostles use?", 'The New Testament writers wrote in Greek and mostly quote the Septuagint, though not always: <a href="#zech-12-10">John follows the Hebrew in Zechariah 12:10</a>. What Jesus himself used is not known directly, because the Gospels report his words in Greek.'),
           ("Which one do modern Bibles translate?", "Protestant and modern Catholic Bibles translate the Hebrew Masoretic Text and note or adopt a Septuagint or Dead Sea Scrolls reading in some verses. Greek Orthodox Bibles use the Septuagint.")]
    src = [esc(s) for s in lxx["ntuse"]["scholars"]] + ["Alison G. Salvesen &amp; Timothy Michael Law (eds.), The Oxford Handbook of the Septuagint (Oxford University Press, 2021)",
           '<a href="https://ccat.sas.upenn.edu/nets/edition/" rel="noopener">A New English Translation of the Septuagint</a> (Oxford University Press, 2007)', '<a href="https://www.deadseascrolls.org.il/" rel="noopener">Leon Levy Dead Sea Scrolls Digital Library</a> (Israel Antiquities Authority)'] + \
          [wiki(h["url"], h["label"].split(" (")[0].split(":")[0]) for h in lxx["history"][:4]]
    write("septuagint-vs-masoretic-text", body, faq, src, n=len(lxx["items"]), app="/app/#/septuagint")

    # ------------------------------------------------------------ apocrypha, canon, lost books
    can, early = J("canons.json"), J("early-writings.json"); ch = {c["id"]: c for c in can["churches"]}
    slav = [c for c in ("russian", "ukrainian", "belarusian", "serbian", "bulgarian", "oldbelievers")]
    assert all(ch[c]["status"] == ch["russian"]["status"] for c in slav), "the Slavonic churches no longer share one list: give them separate columns"
    cols = [("protestant", "Protestant"), ("catholic", "Catholic"), ("greek", "Greek Orthodox"), ("russian", "Russian & Slavic Orthodox"), ("romanian", "Romanian Orthodox"), ("georgian", "Georgian Orthodox"),
            ("coptic", "Coptic"), ("armenian", "Armenian"), ("syriac", "Syriac"), ("ethiopian", "Ethiopian")]
    mark = {"c": ("y", "✓", "Part of its Bible"), "r": ("y", "✓ read", "Printed and read in church"), "n": ("p", "printed", "Printed and read, but labelled non-canonical"), "a": ("p", "appendix", "Printed in an appendix"),
            "m": ("p", "some", "In some historic editions or manuscripts"), "-": ("no", "–", "Not included")}
    assert set(mark) == set(can["statuses"]), "a canon status has no symbol"
    def cell(s): c, t, l = mark[s]; return f'<td class="c {c}" title="{l}">{t}</td>'
    matrix = "".join(f'<tr><th scope="row"><a href="#b-{b["id"]}">{esc(b["name"].split(" (")[0])}{" (Greek)" if "Greek" in b["name"] else ""}</a></th>' + "".join(cell(ch[c]["status"][b["id"]]) for c, _ in cols) + "</tr>" for b in can["books"])
    def grp(b): return "cath" if ch["catholic"]["status"][b["id"]] == "c" else "eth" if b["id"] in ("ENO", "JUB", "MEQ", "4BA") else "orth"
    gl = {"cath": "In Catholic and Orthodox Bibles", "orth": "In some Orthodox or Eastern Bibles", "eth": "In the Ethiopian Bible"}
    books = ""
    for k, l in gl.items():
        books += f'<h3 data-sec="{k}" style="font-size:1.2rem">{l}</h3>'
        for b in can["books"]:
            if grp(b) != k: continue
            who = [n for c, n in cols if ch[c]["status"][b["id"]] in "cr"]; part = [n for c, n in cols if ch[c]["status"][b["id"]] in "nam"]
            books += (f'<article class="item" data-g="{k}" id="b-{b["id"]}"><h3>{esc(b["name"])}</h3>' + (f'<p class="small">Also called: {esc(b["aka"])}</p>' if b.get("aka") else "") + f'<p>{esc(b["what"])}</p><p><b>Written:</b> {esc(b["written"])}</p>'
                      + (f'<p><b>Read as part of the Bible by:</b> {esc(", ".join(who))}</p>' if who else "") + (f'<p><b>Printed or known, with a lower status:</b> {esc(", ".join(part))}</p>' if part else "") + f'<p class="small">{wiki(b["wiki"], b["name"].split(" (")[0])}</p></article>')
    # notes are written for the app; leave out the sentences about which translations it can load
    trim = lambda s: " ".join(x for x in re.split(r"(?<=[.;])\s+(?=[A-Z])", s) if not re.search(r"available here|online library|text here has", x))
    notes = "".join(f"<li><b>{esc(n)}:</b> {esc(trim(ch[c]['note']))}</li>" for c, n in cols)
    ew = {x["id"]: x for x in early["items"]}
    lost = "".join(f'<tr><th scope="row"><a href="/e/early/{i}.html">{esc(ew[i]["title"])}</a></th><td data-l="Date">{esc(ew[i]["date"])}</td><td data-l="What it is">{esc(ew[i]["about"])}</td></tr>' for i in
                   ("thomas", "peter", "mary", "judas", "james-infancy", "egerton", "paul-thecla", "nag-hammadi", "didache", "1clement", "barnabas", "hermas"))
    steps = "".join(f'<li><b>{esc(ew[i]["date"])}, <a href="/e/early/{i}.html">{esc(ew[i]["title"])}</a>:</b> {esc(ew[i]["about"])}</li>' for i in ("marcion", "irenaeus", "muratorian", "eusebius", "athanasius"))
    body = f"""<div class="ans"><p><b>Short answer.</b> All the major churches share the Hebrew Bible and, today, nearly all use the same 27 New Testament books. They differ over a group of Jewish books that were in the Greek Bible but not the Hebrew one. Catholics call them <b>deuterocanonical</b>, Orthodox Christians often say <b>books to be read</b>, and Protestants call them the <b>Apocrypha</b>.</p>
<p><b>Protestant Bibles have 66 books, Catholic Bibles 73, and the Ethiopian Bible 81.</b> The “lost” gospels, such as Thomas and Judas, are a separate group and are in no church's Bible today.</p></div>
<ul class="toc"><li><a href="#table">Which church reads which books</a></li><li><a href="#each">What each book is</a></li><li><a href="#churches">Notes on each church</a></li><li><a href="#lost">Lost gospels and early writings outside the Bible</a></li><li><a href="#removed">Were books removed from the Bible?</a></li><li><a href="#nt">How the New Testament list was settled</a></li><li><a href="#faq">Common questions</a></li></ul>
<h2 id="table">Which church reads which books</h2>
<p class="small"><span class="y">✓</span> part of its Bible · <span class="y">✓ read</span> printed and read in church · <span class="p">printed</span> printed and read, but labelled non-canonical · <span class="p">appendix</span> in an appendix · <span class="p">some</span> in some old editions or manuscripts · <span class="no">–</span> not included. On a phone, slide the table sideways.</p>
<div class="scroll" tabindex="0" role="region" aria-label="Which church reads which books"><table class="mx"><thead><tr><th>Book</th>{"".join(f'<th class="c">{esc(n)}</th>' for _, n in cols)}</tr></thead><tbody>{matrix}</tbody></table></div>
<h2 id="each">What each book is</h2>
{tools("Search the books", "Search: Enoch, Maccabees, Tobit…", list(gl.items()), "All " + str(len(can["books"])) + " books")}
{books}
<h2 id="churches">Notes on each church</h2><ul>{notes}</ul>
<h2 id="lost">Lost gospels and early writings outside the Bible</h2>
<p>These early Christian writings are not in any church's Bible today. A few, such as the Shepherd of Hermas and Barnabas, were valued highly enough that some early Christians copied or listed them with Scripture.</p>
<div class="scroll"><table class="stack"><thead><tr><th>Writing</th><th>Date</th><th>What it is</th></tr></thead><tbody>{lost}</tbody></table></div>
<h2 id="removed">Were books removed from the Bible?</h2>
<p>It depends which Bible you start from. The Jewish Bible never included the Apocrypha. Greek and Latin Christian Bibles did, and Christians argued about its rank from early on.</p>
<ul><li><b>1534:</b> Luther's German Bible moved these books into their own section after Malachi, as “books that are not held equal to Holy Scripture, yet they are useful and good to read.”</li><li><b>1546:</b> The Council of Trent fixed the 73-book Catholic Bible, with seven of them as Scripture.</li><li><b>1611:</b> The first King James Bible printed the Apocrypha as a separate section between the Testaments. Many later printings leave it out.</li></ul>
<h2 id="nt">How the New Testament list was settled</h2><p>It took about three centuries, and no single council decided it.</p><ul>{steps}</ul>"""
    faq = [("What are the Apocrypha?", "The Apocrypha are Jewish books written mostly between about 300 BC and AD 100, such as Tobit, Judith, Wisdom, Sirach, Baruch and 1–2 Maccabees. They were in the Greek Bible used by early Christians but not in the Hebrew Bible."),
           ("Did the Council of Nicaea choose the books of the Bible?", f'No. No record from the council in AD 325 says so. The story first appears in the Synodicon Vetus, a Greek text usually dated to the late 9th century, more than 500 years later. {wiki("https://en.wikipedia.org/wiki/Synodicon_Vetus", "Synodicon Vetus")}'),
           ("Why isn't the Book of Enoch in most Bibles?", 'It was popular among Jews before and around the time of Jesus: Aramaic copies were found with the Dead Sea Scrolls, and the letter of Jude quotes it. But it was not in the Hebrew Bible, and most churches stopped using it. The Ethiopian and Eritrean Orthodox churches kept it. <a href="#b-ENO">More on 1 Enoch.</a>'),
           ("How is the Ethiopian Bible different?", 'It has 81 books, the most of any church. It includes Enoch, Jubilees, 1–3 Meqabyan and 4 Baruch, but not 1–2 Maccabees. <a href="#churches">See the note on each church.</a>'),
           ("Is the Gospel of Thomas a lost book of the Bible?", 'It was never part of a church\'s Bible as far as we know. It is a collection of 114 sayings of Jesus, and a complete Coptic copy was found near Nag Hammadi in Egypt in 1945. <a href="/e/early/thomas.html">More on the Gospel of Thomas.</a>')]
    used = []
    for c, _ in cols:
        for s in ch[c]["sources"]:
            if s not in used: used.append(s)
    src = ['Ariel Hessayon (Goldsmiths, University of London), <a href="https://research.gold.ac.uk/18588/1/Hessayon%2C%20A.%20%27Apocrypha%20in%20early%20modern%20England%27.pdf" rel="noopener">“The Apocrypha in Early Modern England”</a>, in The Oxford Handbook of the Bible in Early Modern England (Oxford University Press, 2015): Luther and the King James Bible']
    for s in used:
        l = can["sources"][s]; src.append(f'<a href="{esc(l["url"])}" rel="noopener">{esc(l["label"])}</a>' + (" (please verify)" if "wikipedia.org" in l["url"] else ""))
    write("apocrypha-and-lost-books", body, faq, src, app="/app/#/canon")
    return built
