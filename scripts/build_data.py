#!/usr/bin/env python3
"""
Build the static data files for the Bible study app.

Downloads open-licensed sources, converts them into small JSON files under
site/data/, and writes site/data/manifest.json describing what was built.
Runs in GitHub Actions (see .github/workflows/deploy.yml); stdlib only.

  python scripts/build_data.py                 # download + build
  python scripts/build_data.py --fixtures tests/fixtures   # offline test build

Every source is optional: if one fails, the build logs a warning, records it
in the manifest, and keeps going. The app hides features whose data is missing.
"""
import argparse
import html
import io
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
import zipfile
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BOOKS = json.load(open(os.path.join(ROOT, "site", "books.json"), encoding="utf-8"))
BOOK_INDEX = {b["osis"]: i for i, b in enumerate(BOOKS)}

# ---------------------------------------------------------------- sources
MV = "https://raw.githubusercontent.com/midvash/bible-data/main/versions/{lang}/{slug}/{slug}.json"
EB = "https://ebible.org/Scriptures/{id}_vpl.zip"
# id, label, language code, license, kind ("mv" = midvash JSON, "vpl" = eBible VPL zip), source slug
TRANSLATIONS = [
    ("kjv", "King James Version (1769)", "en", "Public domain", "mv", "kjv"),
    ("bsb", "Berean Standard Bible", "en", "Public domain", "vpl", "engbsb"),
    ("lsv", "Literal Standard Version", "en", "© 2020 Covenant Press, CC BY-SA 4.0", "vpl", "englsv"),
    ("asv", "American Standard Version (1901)", "en", "Public domain", "mv", "asv"),
    ("web", "World English Bible", "en", "Public domain", "mv", "web"),
    ("jps", "JPS Tanakh (1917) — Jewish translation of the Hebrew Bible", "en", "Public domain", "vpl", "engjps"),
    ("met", "Masoretic English Tanakh (BSB conformed to the Leningrad Codex)", "en", "Public domain", "vpl", "engmet"),
    ("ylt", "Young's Literal Translation (1898)", "en", "Public domain", "vpl", "engylt"),
    ("webster", "Webster Bible (1833)", "en", "Public domain", "vpl", "engwebster"),
    ("msb", "Majority Standard Bible", "en", "Public domain", "vpl", "engmsb"),
    ("oeb", "Open English Bible (US)", "en", "Public domain", "vpl", "engoebus"),
    ("ulb", "Unlocked Literal Bible", "en", "© 2017 Door43 World Missions Community, CC BY-SA 4.0", "vpl", "engULB"),
    ("t4t", "Translation for Translators", "en", "© 2008–2017 Ellis W. Deibler Jr., CC BY-SA 4.0", "vpl", "eng-t4t"),
    ("wmb", "World Messianic Bible", "en", "Public domain", "vpl", "engwmb"),
    ("fbv", "Free Bible Version (New Testament & Psalms)", "en", "© 2018 Jonathan Gallagher, CC BY-SA 4.0", "vpl", "engfbv"),
    ("rv", "Revised Version (1885, with Apocrypha 1895)", "en", "Public domain", "vpl", "eng-rv"),
    ("darby", "Darby Translation (1890)", "en", "Public domain", "vpl", "engDBY"),
    ("bbe", "Bible in Basic English (1965)", "en", "Public domain", "vpl", "engBBE"),
    ("emtv", "English Majority Text Version (New Testament)", "en", "© 2014 Paul W. Esposito, CC BY-NC-ND 4.0", "vpl", "engemtv"),
    ("wyc", "Wycliffe's Bible, modern spelling (1380s translation)", "en", "© Terry Noble, CC BY-NC-ND 4.0", "vpl", "engwyc2018"),
    ("geneva", "Geneva Bible (1599)", "en", "Public domain", "mv", "geneva1599"),
    ("dra", "Douay-Rheims (Catholic)", "en", "Public domain", "mv", "dra"),
    ("wlc", "Westminster Leningrad Codex (Hebrew, AD 1008)", "he", "Public domain (per eBible.org)", "vpl", "hboWLC"),
    ("aleppo", "Aleppo Codex (Hebrew, c. 930 AD)", "he", "Public domain", "mv", "aleppo"),
    ("tr", "Textus Receptus (Greek, Stephanus 1550)", "gr", "Public domain", "mv", "tr"),
    ("clem", "Clementine Vulgate (Latin)", "la", "Public domain", "mv", "clem"),
    ("svd", "Smith-Van Dyck (Arabic)", "ar", "Public domain", "mv", "svd"),
    ("cuv", "Chinese Union Version (Traditional)", "zh", "Public domain", "mv", "cuv"),
    ("cuvs", "Chinese Union Version (Simplified)", "zh", "Public domain", "mv", "cuvs"),
    ("bkr", "Bible kralická (Czech)", "cs", "Public domain", "mv", "bkr"),
    ("dutch1917", "De Heilige Schrift 1917 (Dutch)", "nl", "Public domain", "mv", "dutch1917"),
    ("lsb", "La Sankta Biblio (Esperanto)", "eo", "Public domain", "mv", "lsb"),
    ("lsg", "Louis Segond 1910 (French)", "fr", "Public domain", "mv", "lsg"),
    ("darby-fr", "Bible Darby (French)", "fr", "Public domain", "mv", "darby-fr"),
    ("martin1744", "Bible David Martin 1744 (French)", "fr", "Public domain", "mv", "martin1744"),
    ("luth1912", "Lutherbibel 1912 (German)", "de", "Public domain", "mv", "luth1912"),
    ("elb1905", "Elberfelder 1905 (German)", "de", "Public domain", "mv", "elb1905"),
    ("kar", "Károli Biblia (Hungarian)", "hu", "Public domain", "mv", "kar"),
    ("diodati", "Diodati 1649 (Italian)", "it", "Public domain", "mv", "diodati"),
    ("riveduta", "Riveduta 1927 (Italian)", "it", "Public domain", "mv", "riveduta"),
    ("bg", "Biblia Gdańska (Polish)", "pl", "Public domain", "mv", "bg"),
    ("almeida-livre", "Bíblia Livre (Portuguese)", "pt", "CC BY", "mv", "almeida-livre"),
    ("vdc", "Biblia Cornilescu (Romanian)", "ro", "Public domain", "mv", "vdc"),
    ("synodal", "Synodal Translation (Russian)", "ru", "Public domain", "mv", "synodal"),
    ("sv1917", "Bibeln 1917 (Swedish)", "sv", "Public domain", "mv", "sv1917"),
    ("kp", "Kulish-Puliui 1905 (Ukrainian)", "uk", "Public domain", "mv", "kp"),
    ("vi1934", "Kinh Thánh 1934 (Vietnamese)", "vi", "Public domain", "mv", "vi1934"),
]
MV_LANG = {"gr": "gr", "he": "he"}

LXX_SOURCES = [
    ("lxx", "Septuagint – Greek (Brenton ed., Codex Vaticanus based)", "Public domain",
     ["https://ebible.org/Scriptures/grcbrent_vpl.zip"]),
    ("lxx2", "Septuagint – Greek (Greek Orthodox text)", "Public domain",
     ["https://ebible.org/Scriptures/grclxx_vpl.zip"]),
    ("lxxeng2", "Septuagint – English (Updated Brenton, 2020)", "Public domain; updates CC0",
     ["https://ebible.org/Scriptures/englxxup_vpl.zip"]),
    ("lxxeng", "Septuagint – English (Brenton)", "Public domain",
     ["https://ebible.org/Scriptures/eng-Brenton_vpl.zip",
      "https://ebible.org/Scriptures/englxxup_vpl.zip",
      "https://ebible.org/Scriptures/eng-lxx2012_vpl.zip"]),
]
XREF_URLS = ["https://a.openbible.info/data/cross-references.zip"]
HELLOAO = "https://bible.helloao.org/api"
# Commentaries to include, in the order offered in the app (id, short description of its tradition).
COMMENTARIES = [
    ("tyndale", "Tyndale Open Study Notes (2022) — modern evangelical study notes: history, culture, meaning"),
    ("keil-delitzsch", "Keil & Delitzsch (1860s–90s) — classic Hebrew-based scholarly commentary on the Old Testament"),
    ("john-gill", "John Gill (1746–66) — Baptist Hebraist who draws heavily on Jewish and rabbinic sources"),
    ("jamieson-fausset-brown", "Jamieson, Fausset & Brown (1871) — concise critical and explanatory notes"),
    ("matthew-henry", "Matthew Henry (1706–14) — devotional Puritan commentary"),
    ("adam-clarke", "Adam Clarke (1810–26) — Methodist scholar's commentary with language notes"),
    ("john-calvin", "John Calvin (16th century) — Reformation commentary"),
]
STEP_REPO = "STEPBible/STEPBible-Data"

ATTRIBUTION = {
    "step": "Hebrew & Greek tagged texts and lexicons: STEPBible.org, based on work at "
            "Tyndale House Cambridge (CC BY 4.0).",
    "xref": "Cross references: OpenBible.info (CC BY), derived from the Treasury of Scripture Knowledge.",
    "lxx": "Septuagint Greek and English: Sir Lancelot C. L. Brenton (public domain), via eBible.org.",
    "commentary": "Commentaries and Tyndale Open Study Notes (CC BY-SA 4.0, Tyndale House Publishers) via the HelloAO Free Use Bible API (bible.helloao.org).",
    "history": "People, places and events per verse: Theographic Bible Metadata by Robert Rouse (CC BY-SA 4.0); "
               "place identifications: OpenBible.info Bible Geocoding Data (CC BY 4.0). Event dates follow a traditional biblical chronology.",
    "translations": "Translations via midvash/bible-data and eBible.org; licenses listed per translation. "
                    "LSV © 2020 Covenant Press (CC BY-SA 4.0).",
}

# ---------------------------------------------------------------- helpers
def norm_key(s):
    s = s.lower().strip()
    s = re.sub(r"^(iii|third)\s+", "3", s)
    s = re.sub(r"^(ii|second)\s+", "2", s)
    s = re.sub(r"^(i|first)\s+", "1", s)
    return re.sub(r"[^a-z0-9]", "", s)

ALIASES = {
    "psalm": "Ps", "psalms": "Ps", "psa": "Ps", "pss": "Ps",
    "songofsongs": "Song", "songofsolomon": "Song", "canticles": "Song", "sng": "Song", "sos": "Song",
    "revelationofjohn": "Rev", "revelations": "Rev", "theRevelation": "Rev",
    "ezk": "Ezek", "eze": "Ezek", "jhn": "John", "jn": "John", "joh": "John",
    "mrk": "Mark", "mk": "Mark", "luk": "Luke", "lk": "Luke", "mt": "Matt", "mat": "Matt",
    "phm": "Phlm", "php": "Phil", "jol": "Joel", "nam": "Nah", "oba": "Obad",
    "jdg": "Judg", "rut": "Ruth", "jud": "Jude", "jas": "Jas", "est": "Esth", "esg": "Esth",
    "dag": "Dan", "1kingdoms": "1Sam", "2kingdoms": "2Sam", "3kingdoms": "1Kgs", "4kingdoms": "2Kgs",
    "1paralipomenon": "1Chr", "2paralipomenon": "2Chr", "qoheleth": "Eccl",
    # BibleWorks-style codes used in eBible VPL files
    "sol": "Song", "eze": "Ezek", "joe": "Joel", "mar": "Mark", "joh": "John", "phi": "Phil",
    "1jo": "1John", "2jo": "2John", "3jo": "3John", "jam": "Jas", "jdg": "Judg", "rth": "Ruth",
    "dng": "Dan", "pra": None, "1sm": "1Sam", "2sm": "2Sam", "1kg": "1Kgs", "2kg": "2Kgs", "ezk": "Ezek", "jnh": "Jonah", "zph": "Zeph",
}
RESOLVE = {}
for b in BOOKS:
    for k in (b["osis"], b["sil"], b["name"]):
        RESOLVE[norm_key(k)] = b["osis"]
for k, v in ALIASES.items():
    if v:
        RESOLVE.setdefault(norm_key(k), v)

def resolve_book(name):
    return RESOLVE.get(norm_key(name)) if name else None

STRONG_RE = re.compile(r"([HG])0*(\d{1,5})([A-Za-z]?)")

def norm_strong(s):
    m = STRONG_RE.search(s or "")
    return f"{m.group(1)}{int(m.group(2)):04d}" if m else None

def strip_html(s):
    s = re.sub(r"<br\s*/?>", "\n", s or "", flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    return html.unescape(s).strip()

def log(*a):
    print("[build]", *a, flush=True)

class Fetcher:
    def __init__(self, cache_dir, fixtures=None):
        self.cache_dir = cache_dir
        self.fixtures = fixtures
        os.makedirs(cache_dir, exist_ok=True)

    def get(self, url, key=None):
        if self.fixtures:
            path = os.path.join(self.fixtures, key or os.path.basename(urllib.parse.urlparse(url).path))
            if not os.path.exists(path):
                raise FileNotFoundError(f"fixture missing: {path}")
            return open(path, "rb").read()
        fname = re.sub(r"[^A-Za-z0-9._-]", "_", url)[-180:]
        cpath = os.path.join(self.cache_dir, fname)
        if os.path.exists(cpath) and os.path.getsize(cpath) > 0:
            return open(cpath, "rb").read()
        headers = {"User-Agent": "bible-study-app-build/1.0"}
        tok = os.environ.get("GITHUB_TOKEN")
        if tok and "api.github.com" in url:
            headers["Authorization"] = f"Bearer {tok}"
        last = None
        for attempt in range(3):
            try:
                req = urllib.request.Request(url, headers=headers)
                with urllib.request.urlopen(req, timeout=120) as r:
                    data = r.read()
                open(cpath, "wb").write(data)
                log(f"downloaded {url} ({len(data)//1024} KB)")
                return data
            except Exception as e:  # noqa: BLE001
                last = e
                time.sleep(2 * (attempt + 1))
        raise last

    def first(self, urls, key=None):
        errs = []
        for u in urls:
            try:
                return self.get(u, key), u
            except Exception as e:  # noqa: BLE001
                errs.append(f"{u}: {e}")
        raise RuntimeError("; ".join(errs))

def write_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))

# ---------------------------------------------------------------- translations
def parse_midvash(data):
    """Return {osis: [[verse texts of ch1], [ch2], ...]}."""
    doc = json.loads(data.decode("utf-8-sig"))
    books = doc.get("books", doc if isinstance(doc, list) else [])
    out = {}
    unmapped = []
    for i, bk in enumerate(books):
        name = bk.get("book") or bk.get("name") or bk.get("osis") or ""
        osis = resolve_book(name) or resolve_book(str(bk.get("osis", "")))
        if not osis and len(books) == 66:
            osis = BOOKS[i]["osis"]
        if not osis:
            unmapped.append(name)
            continue
        chapters = []
        for ch in bk.get("chapters", []):
            verses = ch.get("verses", [])
            arr = []
            for j, v in enumerate(verses):
                n = v.get("number") or v.get("verse") or (j + 1)
                try:
                    n = int(n)
                except (TypeError, ValueError):
                    n = j + 1
                while len(arr) < n:
                    arr.append("")
                arr[n - 1] = (v.get("text") or "").strip()
            chapters.append(arr)
        expected = next(b["ch"] for b in BOOKS if b["osis"] == osis)
        extended = osis in ("Esth", "Dan") and len(chapters) > expected  # Catholic Bibles include the Greek additions
        if abs(len(chapters) - expected) > 1 and not extended:
            unmapped.append(f"{name} ({len(chapters)} ch, expected {expected} for {osis})")
            continue
        out[osis] = chapters
    if unmapped:
        log("  skipped books (not in 66-book canon):", ", ".join(unmapped[:20]))
    return out

def parse_vpl_books(data):
    """VPL zip -> {osis: [[verse texts ch1], ...]} in the edition's own numbering."""
    z = zipfile.ZipFile(io.BytesIO(data))
    names = [n for n in z.namelist() if n.lower().endswith("_vpl.txt")] or \
            [n for n in z.namelist() if n.lower().endswith(".txt")]
    if not names:
        raise RuntimeError("no VPL text file in zip")
    text = z.read(names[0]).decode("utf-8-sig", errors="replace")
    books = defaultdict(lambda: defaultdict(dict))
    unknown = set()
    for line in text.splitlines():
        m = VPL_RE.match(line.strip())
        if not m:
            continue
        code = m.group(1).upper()
        osis = None if code in ("ESG", "DAG") else resolve_book(code)
        if osis:
            books[osis][int(m.group(2))][int(m.group(3))] = m.group(4).strip()
        else:
            unknown.add(code)
    if unknown:
        log("  skipped book codes (not in 66-book canon):", " ".join(sorted(unknown)))
    out = {}
    for osis, chs in books.items():
        arr = []
        for c in range(1, max(chs) + 1):
            vs = chs.get(c, {})
            arr.append([vs.get(v, "") for v in range(1, (max(vs) if vs else 0) + 1)])
        out[osis] = arr
    return out

def lxx_psalms_to_hebrew(ps, kjv_ps):
    """Renumber a Psalter that follows the Greek/Slavonic numbering (Synodal: Psalm 50 = Hebrew 51) to the
    Hebrew/English numbering the rest of the app uses, and fold heading verses into verse 1 so verses line up."""
    def g(c, a=None, b=None):
        ch = ps[c - 1] if c - 1 < len(ps) else []
        return ch[a - 1:b] if a else list(ch)
    out = []
    for c in range(1, 151):
        if c <= 8 or c >= 148: v = g(c)
        elif c == 9: v = g(9, 1, 21)
        elif c == 10: v = g(9, 22, 39)
        elif c <= 113: v = g(c - 1)
        elif c == 114: v = g(113, 1, 8)
        elif c == 115: v = g(113, 9, 26)
        elif c == 116: v = g(114) + g(115)
        elif c <= 146: v = g(c - 1)
        else: v = g(146) + g(147)
        k = len(kjv_ps[c - 1]) if kjv_ps and c - 1 < len(kjv_ps) else 0
        if k and len(v) > k:
            n = len(v) - k + 1
            v = [" ".join(x for x in v[:n] if x)] + v[n:]
        out.append(v)
    return out


def build_translations(F, out, manifest):
    kjv_ps = None
    for vid, label, lang, lic, kind, slug in TRANSLATIONS:
        try:
            if kind == "mv":
                url = MV.format(lang=MV_LANG.get(lang, lang), slug=slug)
                data, used = F.first([url], key=f"{vid}.json")
                books = parse_midvash(data)
            else:
                data, used = F.first([EB.format(id=slug)], key=f"{vid}_vpl.zip")
                books = parse_vpl_books(data)
            if len(books) < 20:
                raise RuntimeError(f"only {len(books)} books parsed")
            if vid == "kjv":
                kjv_ps = books.get("Ps")
            ps = books.get("Ps")
            if ps and len(ps) >= 10 and len(ps[8]) > 30 and kjv_ps:   # Psalm 9 holds Hebrew 9 and 10: Greek numbering
                books["Ps"] = lxx_psalms_to_hebrew(ps, kjv_ps)
                log(f"translation {vid}: Psalms renumbered from the Greek/Slavonic numbering")
            search = []
            for osis, chs in books.items():
                write_json(os.path.join(out, "texts", vid, f"{osis}.json"), chs)
                bi = BOOK_INDEX[osis]
                for c, verses in enumerate(chs, 1):
                    for v, t in enumerate(verses, 1):
                        if t:
                            search.append([bi, c, v, t])
            search.sort()
            write_json(os.path.join(out, "search", f"{vid}.json"), search)
            manifest["translations"].append({"id": vid, "label": label, "lang": lang, "license": lic,
                                             "rtl": lang in ("he", "ar"), "books": len(books),
                                             "ot": any(BOOK_INDEX[b] < 39 for b in books),
                                             "nt": any(BOOK_INDEX[b] >= 39 for b in books), "source": used})
            log(f"translation {vid}: {len(books)} books, {len(search)} verses")
        except Exception as e:  # noqa: BLE001
            manifest["errors"].append(f"translation {vid}: {e}")
            log(f"WARNING translation {vid} failed: {e}")

# ---------------------------------------------------------------- septuagint (VPL)
VPL_RE = re.compile(r"^([1-4A-Za-z]{3})\s+(\d+):(\d+)\s+(.*)$")

def parse_vpl_zip(data):
    """Return {osis: {ch: {v: text}}} using the edition's own (LXX) numbering."""
    z = zipfile.ZipFile(io.BytesIO(data))
    names = [n for n in z.namelist() if n.lower().endswith("_vpl.txt")] or \
            [n for n in z.namelist() if n.lower().endswith(".txt")]
    if not names:
        raise RuntimeError("no VPL text file in zip")
    text = z.read(names[0]).decode("utf-8-sig", errors="replace")
    books = defaultdict(lambda: defaultdict(dict))
    alt = defaultdict(lambda: defaultdict(dict))  # ESG/DAG fallbacks
    seen = defaultdict(int)
    for line in text.splitlines():
        m = VPL_RE.match(line.strip())
        if not m:
            continue
        code, c, v, t = m.group(1).upper(), m.group(2), m.group(3), m.group(4).strip()
        seen[code] += 1
        if code in ("ESG", "DAG", "DNG"):
            alt[resolve_book(code)][c][v] = t
            continue
        if code == "4ES":   # some Orthodox texts file 'Esdras B' (Ezra) under this code
            alt["Ezra?"][c][v] = t
            continue
        osis = resolve_book(code)
        if osis and BOOK_INDEX[osis] < 39:
            books[osis][c][v] = t
    for osis, chs in alt.items():
        if osis == "Ezra?":
            # only if it looks like Ezra (10 chapters, or 23 for Ezra+Nehemiah), not the 16-chapter apocalypse 4 Ezra
            if "Ezra" not in books and len(chs) in (10, 23):
                books["Ezra"] = chs
            continue
        if osis and osis not in books:
            books[osis] = chs
    out = {k: {c: dict(vs) for c, vs in v.items()} for k, v in books.items()}
    split_ezra_nehemiah(out)
    out["__codes"] = dict(seen)
    return out

def split_ezra_nehemiah(books):
    """The Septuagint's '2 Esdras' is Ezra + Nehemiah in one book (23 chapters). Split it."""
    for whole, missing in (("Ezra", "Neh"), ("Neh", "Ezra")):
        chs = books.get(whole)
        if chs and missing not in books and len(chs) >= 20:
            ezra = {c: v for c, v in chs.items() if int(c) <= 10}
            neh = {str(int(c) - 10): v for c, v in chs.items() if int(c) > 10}
            books["Ezra"], books["Neh"] = ezra, neh
            return

USFM_V = re.compile(r"\\v\s+(\d+)\S*\s*(.*)")
def parse_usfm_zip(data, want):
    """Fallback: read whole books from an eBible USFM zip. want = set of OSIS ids. Returns {osis: {ch: {v: text}}}."""
    z = zipfile.ZipFile(io.BytesIO(data))
    out = {}
    for name in z.namelist():
        if not name.lower().endswith((".usfm", ".sfm")):
            continue
        text = z.read(name).decode("utf-8-sig", errors="replace")
        m = re.search(r"\\id\s+(\w{3})", text)
        osis = m and resolve_book(m.group(1))
        if not osis or osis not in want:
            continue
        chs, c, cur = defaultdict(dict), None, None
        for line in text.splitlines():
            if line.startswith("\\c "):
                c = line.split()[1]
                cur = None
                continue
            vm = USFM_V.match(line)
            if vm and c:
                cur = vm.group(2)
                chs[c][vm.group(1)] = cur
            elif c and cur is not None and line.strip() and not re.match(r"\\(s|ms|mt|r|d|c|p\b|q\d?\s*$|b\b)", line):
                last = list(chs[c])[-1]
                chs[c][last] += " " + line
        clean = lambda t: re.sub(r"\s+", " ", re.sub(r"\\f .*?\\f\*|\\x .*?\\x\*", "", re.sub(r"\|[^\\]*?(?=\\w\*)", "", t)).replace("\\w*", "")).strip()
        out[osis] = {cc: {vv: re.sub(r"\\[a-z0-9+]+\*?\s?", "", clean(tt)).strip() for vv, tt in vs.items()} for cc, vs in chs.items()}
    return out

def build_lxx(F, out, manifest):
    for vid, label, lic, urls in LXX_SOURCES:
        try:
            data, used = F.first(urls, key=f"{vid}_vpl.zip")
            books = parse_vpl_zip(data)
            codes = books.pop("__codes", {})
            missing = {b["osis"] for b in BOOKS[:39]} - set(books)
            if missing and "_vpl.zip" in used:
                try:
                    udata = F.get(used.replace("_vpl.zip", "_usfm.zip"), key=f"{vid}_usfm.zip")
                    extra = parse_usfm_zip(udata, missing | {"Ezra", "Neh"})
                    for osis, chs in extra.items():
                        if osis not in books:
                            books[osis] = chs
                    split_ezra_nehemiah(books)
                    log(f"  {vid}: filled {sorted(set(extra) & missing)} from USFM")
                except Exception as e:  # noqa: BLE001
                    log(f"  {vid}: USFM fallback failed: {e}")
            still = sorted({b["osis"] for b in BOOKS[:39]} - set(books))
            if still:
                manifest["errors"].append(f"septuagint {vid}: missing {' '.join(still)}; codes in file: {' '.join(sorted(codes))}")
            if len(books) < 30:
                raise RuntimeError(f"only {len(books)} OT books parsed")
            for osis, chs in books.items():
                write_json(os.path.join(out, "lxx", vid, f"{osis}.json"), chs)
            manifest["lxx"].append({"id": vid, "label": label, "license": lic,
                                    "books": len(books), "source": used})
            log(f"septuagint {vid}: {len(books)} books")
        except Exception as e:  # noqa: BLE001
            manifest["errors"].append(f"septuagint {vid}: {e}")
            log(f"WARNING septuagint {vid} failed: {e}")

# ---------------------------------------------------------------- STEPBible
# Negation words in the original languages (Strong's numbers): Hebrew lo', 'al, 'ayin, beli, bilti, bal;
# Greek ou, me, oudeis, oude, medeis, oute, mede, oukete, meketi.
NEG = {"H3808", "H0408", "H0369", "H1097", "H1115", "H1077", "G3756", "G3361", "G3762", "G3761", "G3367",
       "G3777", "G3366", "G3765", "G3371", "G3383"}
REF_RE = re.compile(r"^([1-3]?[A-Za-z]{2,5})\.(\d+)\.(\d+)[^#\t]*#(\d+)")

def step_file_list(F):
    info = json.loads(F.get(f"https://api.github.com/repos/{STEP_REPO}", key="step_repo.json"))
    branch = info.get("default_branch", "master")
    tree = json.loads(F.get(f"https://api.github.com/repos/{STEP_REPO}/git/trees/{branch}?recursive=1",
                            key="step_tree.json"))
    files = {}
    for item in tree.get("tree", []):
        p = item.get("path", "")
        base = os.path.basename(p)
        if item.get("type") != "blob" or not base.lower().endswith(".txt"):
            continue
        if re.search(r"(^|/)(old|archive|older)[^/]*/", p, re.I):
            continue
        for prefix in ("TAHOT", "TAGNT", "TBESH", "TBESG"):
            if base.upper().startswith(prefix):
                files.setdefault(prefix, {})
                # keep the shortest path for each distinct file name
                if base not in files[prefix] or len(p) < len(files[prefix][base]):
                    files[prefix][base] = p
    return branch, files

def step_download(F, branch, path):
    url = f"https://raw.githubusercontent.com/{STEP_REPO}/{branch}/" + urllib.parse.quote(path)
    return F.get(url, key="step/" + os.path.basename(path)).decode("utf-8-sig", errors="replace")

def col_index(header, *keys, default=None):
    for i, h in enumerate(header):
        hl = h.lower()
        if all(k in hl for k in keys):
            return i
    return default

def parse_tagged(text, kind):
    """Parse TAHOT (kind='heb') or TAGNT (kind='grk').
    Yields (osis, ch, v, word) where word = [text, translit, gloss, strong, morph, extra]."""
    header = None
    for raw in text.splitlines():
        if not raw.strip():
            continue
        cols = raw.split("\t")
        first = cols[0].strip()
        if first.lower().startswith(("eng (heb) ref", "word & type", "ref")) and len(cols) > 3:
            header = [c.strip() for c in cols]
            continue
        m = REF_RE.match(first)
        if not m:
            continue
        osis = resolve_book(m.group(1))
        if not osis:
            continue
        c, v = int(m.group(2)), int(m.group(3))
        g = lambda i: cols[i].strip() if i is not None and i < len(cols) else ""  # noqa: E731
        h = header or []
        if kind == "heb":
            word = g(col_index(h, "hebrew", default=1))
            translit = g(col_index(h, "transliteration", default=2))
            gloss = g(col_index(h, "translation", default=3))
            dstr = g(col_index(h, "dstrong", default=4))
            morph = g(col_index(h, "grammar", default=5))
            braces = re.findall(r"\{([^}]*)\}", dstr)
            cands = [norm_strong(x) for x in (braces or re.findall(r"[HG]\d+[A-Za-z]?", dstr))]
            cands = [x for x in cands if x and not x.startswith("H9")]
            strong = cands[-1] if cands else norm_strong(dstr)
            extra = ""
        else:
            gk = g(col_index(h, "greek", default=1))
            mm = re.match(r"^(.*?)\s*\((.*)\)\s*$", gk)
            word, translit = (mm.group(1), mm.group(2)) if mm else (gk, "")
            gloss = g(col_index(h, "english", default=2))
            sg = g(col_index(h, "dstrong", default=3))
            parts = sg.split("=", 1)
            strong = norm_strong(parts[0])
            morph = parts[1].strip() if len(parts) > 1 else ""
            ed = g(col_index(h, "edition", default=None))
            extra = ed if ed and not all(x in ed for x in ("NA28", "TR", "Byz")) else ""
        if not word:
            continue
        yield osis, c, v, [word, translit, gloss, strong or "", morph, extra]

def parse_lexicon(text):
    out = {}
    for raw in text.splitlines():
        cols = [c.strip() for c in raw.split("\t")]
        if not cols or not re.match(r"^[HG]\d{4}", cols[0]):
            continue
        key = norm_strong(cols[0])
        if not key or key in out:
            continue
        lemma_i = next((i for i, c in enumerate(cols[1:], 1)
                        if re.search(r"[֐-׿Ͱ-Ͽἀ-῿]", c)), None)
        if lemma_i is None:
            continue
        lemma = cols[lemma_i]
        translit = cols[lemma_i + 1] if lemma_i + 1 < len(cols) else ""
        rest = cols[lemma_i + 2:]
        morph = rest[0] if rest and ":" in rest[0] and len(rest[0]) < 20 else ""
        tail = rest[1:] if morph else rest
        gloss = tail[0] if tail else ""
        meaning = max(tail[1:], key=len) if len(tail) > 1 else ""
        out[key] = [lemma, translit, morph, strip_html(gloss), strip_html(meaning)[:4000]]
    return out

def build_step(F, out, manifest):
    try:
        branch, files = step_file_list(F)
    except Exception as e:  # noqa: BLE001
        manifest["errors"].append(f"STEPBible file list: {e}")
        log(f"WARNING STEPBible listing failed: {e}")
        return
    log("STEPBible files:", {k: sorted(v) for k, v in files.items()})
    occ = defaultdict(set)
    for prefix, kind, tag in (("TAHOT", "heb", "hebrew"), ("TAGNT", "grk", "greek")):
        chapters = defaultdict(lambda: defaultdict(list))
        count = 0
        for base, path in sorted(files.get(prefix, {}).items()):
            try:
                text = step_download(F, branch, path)
            except Exception as e:  # noqa: BLE001
                manifest["errors"].append(f"{base}: {e}")
                continue
            for osis, c, v, word in parse_tagged(text, kind):
                chapters[(osis, c)][str(v)].append(word)
                count += 1
        # occurrences; "!" marks a use with a negation word just before it (for topic polarity)
        for (osis, c), verses in chapters.items():
            for v, ws in verses.items():
                for j, w in enumerate(ws):
                    if w[3]:
                        neg = any(ws[k][3] in NEG for k in range(max(0, j - 3), j))
                        occ[w[3]].add(("!" if neg else "") + f"{osis}.{c}.{v}")
        for (osis, c), verses in chapters.items():
            write_json(os.path.join(out, "interlinear", osis, f"{c}.json"), verses)
        if count:
            manifest["original"][tag] = {"words": count, "chapters": len(chapters)}
            log(f"{prefix}: {count} words in {len(chapters)} chapters")
        else:
            manifest["errors"].append(f"{prefix}: no words parsed")
    # occurrence index, grouped by first 3 chars (H00 .. G56)
    groups = defaultdict(dict)
    def ref_key(r):
        b, c, v = r.lstrip("!").split(".")
        return (BOOK_INDEX.get(b, 99), int(c), int(v))
    for s, refs in occ.items():
        groups[s[:3]][s] = sorted(refs, key=ref_key)
    for gname, d in groups.items():
        write_json(os.path.join(out, "occ", f"{gname}.json"), d)
    lexcount = 0
    lexindex = []
    for prefix in ("TBESH", "TBESG"):
        lex = {}
        for base, path in sorted(files.get(prefix, {}).items()):
            try:
                lex.update({k: v for k, v in parse_lexicon(step_download(F, branch, path)).items()
                            if k not in lex})
            except Exception as e:  # noqa: BLE001
                manifest["errors"].append(f"{base}: {e}")
        lg = defaultdict(dict)
        for k, v in lex.items():
            lg[k[:3]][k] = v
            lexindex.append([k, v[0], v[1], v[3][:80], len({r.lstrip("!") for r in occ.get(k, ())})])
        for gname, d in lg.items():
            write_json(os.path.join(out, "lex", f"{gname}.json"), d)
        lexcount += len(lex)
    manifest["original"]["lexicon_entries"] = lexcount
    if lexindex:
        write_json(os.path.join(out, "lexindex.json"), lexindex)

# ---------------------------------------------------------------- cross references
def parse_ref(s):
    """'Gen.1.1' or 'Prov.8.22-Prov.8.30' -> normalized 'Prov.8.22-Prov.8.30' with OSIS books."""
    parts = s.strip().split("-")
    outp = []
    for p in parts:
        m = re.match(r"^([1-3]?[A-Za-z]+)\.(\d+)\.(\d+)$", p.strip())
        if not m:
            return None
        b = resolve_book(m.group(1))
        if not b:
            return None
        outp.append(f"{b}.{int(m.group(2))}.{int(m.group(3))}")
    return "-".join(outp)

def build_xrefs(F, out, manifest):
    try:
        data, used = F.first(XREF_URLS, key="cross-references.zip")
        z = zipfile.ZipFile(io.BytesIO(data))
        name = next(n for n in z.namelist() if n.lower().endswith(".txt"))
        text = z.read(name).decode("utf-8-sig", errors="replace")
        per_book = defaultdict(lambda: defaultdict(list))
        n = 0
        for line in text.splitlines():
            cols = line.split("\t")
            if len(cols) < 3 or cols[0].lower().startswith("from"):
                continue
            fr, to = parse_ref(cols[0]), parse_ref(cols[1])
            if not fr or not to or "-" in fr:
                continue
            try:
                votes = int(cols[2])
            except ValueError:
                votes = 0
            b, c, v = fr.split(".")
            per_book[b][f"{c}.{v}"].append([to, votes])
            n += 1
        for b, verses in per_book.items():
            trimmed = {}
            for k, lst in verses.items():
                lst.sort(key=lambda x: -x[1])
                trimmed[k] = [x for x in lst if x[1] >= 0][:40]
            write_json(os.path.join(out, "xref", f"{b}.json"), trimmed)
        manifest["xref"] = {"count": n, "source": used}
        log(f"cross references: {n}")
    except Exception as e:  # noqa: BLE001
        manifest["errors"].append(f"cross references: {e}")
        log(f"WARNING cross references failed: {e}")

# ---------------------------------------------------------------- commentaries (HelloAO Free Use Bible API)
def flatten_content(items):
    out = []
    for it in items or []:
        if isinstance(it, str):
            out.append(it)
        elif isinstance(it, dict):
            if it.get("text"):
                out.append(str(it["text"]))
            elif it.get("lineBreak"):
                out.append("\n")
            elif it.get("heading"):
                out.append(str(it["heading"]) + "\n")
    return strip_html(" ".join(out)).replace(" \n ", "\n").strip()

def build_commentaries(F, out, manifest, workers=8):
    from concurrent.futures import ThreadPoolExecutor
    try:
        avail = json.loads(F.get(f"{HELLOAO}/available_commentaries.json", key="helloao_available.json"))
        avail_list = avail.get("commentaries", avail if isinstance(avail, list) else [])
        info = {c.get("id"): c for c in avail_list}
    except Exception as e:  # noqa: BLE001
        log(f"WARNING commentary list failed ({e}); trying the default ids")
        info = {}
    manifest["commentaries"] = []
    for cid, desc in COMMENTARIES:
        if info and cid not in info:
            manifest["errors"].append(f"commentary {cid}: not offered by the API")
            continue
        try:
            books = json.loads(F.get(f"{HELLOAO}/c/{cid}/books.json", key=f"helloao_{cid}_books.json"))
            book_list = books.get("books", books if isinstance(books, list) else [])
            jobs = []
            for b in book_list:
                osis = resolve_book(b.get("id", "")) or resolve_book(b.get("commonName", "") or b.get("name", ""))
                if not osis:
                    continue
                n = b.get("numberOfChapters") or next(x["ch"] for x in BOOKS if x["osis"] == osis)
                for c in range(1, int(n) + 1):
                    jobs.append((b["id"], osis, c))

            def one(job):
                bid, osis, c = job
                try:
                    d = json.loads(F.get(f"{HELLOAO}/c/{cid}/{bid}/{c}.json", key=f"helloao_{cid}_{bid}_{c}.json"))
                except Exception:  # noqa: BLE001
                    return 0
                ch = d.get("chapter", {})
                verses = {}
                for item in ch.get("content", []):
                    if item.get("type") == "verse" and item.get("number"):
                        t = flatten_content(item.get("content"))
                        if t:
                            verses[str(item["number"])] = t
                intro = strip_html(ch.get("introduction") or "")
                if verses or intro:
                    write_json(os.path.join(out, "commentary", cid, osis, f"{c}.json"), {"i": intro, "v": verses})
                    return 1
                return 0

            with ThreadPoolExecutor(max_workers=workers) as ex:
                written = sum(ex.map(one, jobs))
            meta = info.get(cid, {})
            manifest["commentaries"].append({
                "id": cid, "name": meta.get("englishName") or meta.get("name") or cid, "about": desc,
                "license": meta.get("licenseUrl") or "", "licenseNotes": meta.get("licenseNotes") or "",
                "chapters": written, "ot": any(BOOK_INDEX[j[1]] < 39 for j in jobs), "nt": any(BOOK_INDEX[j[1]] >= 39 for j in jobs)})
            log(f"commentary {cid}: {written} chapters")
            if not written:
                manifest["errors"].append(f"commentary {cid}: no chapters downloaded")
        except Exception as e:  # noqa: BLE001
            manifest["errors"].append(f"commentary {cid}: {e}")
            log(f"WARNING commentary {cid} failed: {e}")

# ---------------------------------------------------------------- main

# ---------------------------------------------------------------- people, places and events per verse
THEO = "https://raw.githubusercontent.com/robertrouse/theographic-bible-metadata/master/json/{name}.json"
OB_GEO = "https://raw.githubusercontent.com/openbibleinfo/Bible-Geocoding-Data/main/data/ancient.jsonl"

def _clip(s, n):
    s = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", " ".join(s) if isinstance(s, list) else (s or "")).strip()
    return s if len(s) <= n else s[: n - 1].rsplit(" ", 1)[0] + "…"

def build_history(F, out, manifest):
    """Who, where and what happened in each verse (Theographic + OpenBible.info geocoding)."""
    try:
        load = lambda n: json.loads(F.get(THEO.format(name=n), key=f"theo_{n}.json").decode("utf-8-sig"))
        verses, people, places, events = load("verses"), load("people"), load("places"), load("events")
    except Exception as e:  # noqa: BLE001
        manifest["errors"].append(f"history (Theographic): {e}")
        log("history skipped:", e)
        return
    geo = {}
    try:
        for line in F.get(OB_GEO, key="openbible_ancient.jsonl").decode("utf-8").splitlines():
            if not line.strip():
                continue
            a = json.loads(line)
            ld = a.get("linked_data") or {}
            wd = next((v.get("id") for v in ld.values() if re.fullmatch(r"Q\d+", str(v.get("id", "")))), None)
            pl = next((v.get("url") for v in ld.values() if "pleiades.stoa.org" in str(v.get("url", ""))), None)
            ident = ", ".join(json.loads(a.get("extra") or "{}").get("identifications", [])[:2]) if a.get("extra") else ""
            geo[a["id"]] = {"wd": wd, "pl": pl, "id": ident}
    except Exception as e:  # noqa: BLE001
        manifest["errors"].append(f"history (OpenBible geocoding): {e}")
    rec = {}
    P = {}
    for x in people:
        f = x["fields"]; rec[x["id"]] = ("p", f["personID"])
        P[f["personID"]] = [f.get("displayTitle") or f.get("name"), f.get("minYear"), f.get("maxYear"),
                             _clip(f.get("dictText") or f.get("dictionaryText") or "", 420), f.get("gender", "")[:1]]
    L = {}
    for x in places:
        f = x["fields"]; rec[x["id"]] = ("l", f["placeID"])
        uri = f.get("openBibleUri") or ""
        g = geo.get(uri.rstrip("/").split("/")[-1], {}) if uri else {}
        lat, lon = f.get("latitude") or f.get("openBibleLat"), f.get("longitude") or f.get("openBibleLong")
        L[f["placeID"]] = [f.get("displayTitle") or f.get("kjvName"), f.get("featureType", ""),
                           float(lat) if lat else None, float(lon) if lon else None, uri, g.get("wd"), g.get("pl"),
                           g.get("id", ""), _clip(f.get("dictText") or "", 320)]
    E = {}
    for x in events:
        f = x["fields"]; rec[x["id"]] = ("e", f["eventID"])
        E[f["eventID"]] = [f.get("title"), f.get("startDate"), f.get("duration"), _clip(f.get("notes") or "", 400)]
    per_book = defaultdict(dict)
    for x in verses:
        f = x["fields"]
        m = re.match(r"^([1-3]?[A-Za-z]+)\.(\d+)\.(\d+)$", f.get("osisRef", ""))
        if not m or m[1] not in BOOK_INDEX:
            continue
        ent = {}
        for key, field in (("p", "people"), ("l", "places"), ("e", "event")):
            ids = [rec[r][1] for r in f.get(field, []) or [] if r in rec and rec[r][0] == key]
            if ids:
                ent[key] = ids
        if f.get("yearNum") is not None:
            ent["y"] = f["yearNum"]
        if ent:
            per_book[m[1]].setdefault(m[2], {})[m[3]] = ent
    for b, data in per_book.items():
        write_json(os.path.join(out, "hist", f"{b}.json"), data)
    write_json(os.path.join(out, "hist", "people.json"), P)
    write_json(os.path.join(out, "hist", "places.json"), L)
    write_json(os.path.join(out, "hist", "events.json"), E)
    manifest["history"] = {"books": len(per_book), "people": len(P), "places": len(L), "events": len(E)}
    log(f"history: {len(P)} people, {len(L)} places, {len(E)} events across {len(per_book)} books")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(ROOT, "site", "data"))
    ap.add_argument("--cache", default=os.path.join(ROOT, ".cache"))
    ap.add_argument("--fixtures", default=None, help="offline test: read sources from this folder")
    ap.add_argument("--skip-commentary", action="store_true", help="don't download commentaries")
    args = ap.parse_args()
    F = Fetcher(args.cache, args.fixtures)
    manifest = {"built": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "translations": [], "lxx": [], "original": {}, "xref": None,
                "attribution": ATTRIBUTION, "errors": []}
    build_translations(F, args.out, manifest)
    build_lxx(F, args.out, manifest)
    build_step(F, args.out, manifest)
    build_xrefs(F, args.out, manifest)
    build_history(F, args.out, manifest)
    if not args.skip_commentary:
        build_commentaries(F, args.out, manifest)
    write_json(os.path.join(args.out, "manifest.json"), manifest)
    if manifest["errors"]:
        log("finished with warnings:\n  " + "\n  ".join(manifest["errors"]))
    else:
        log("finished with no errors")
    if not manifest["translations"]:
        log("FATAL: no translation could be built")
        sys.exit(1)

if __name__ == "__main__":
    main()
