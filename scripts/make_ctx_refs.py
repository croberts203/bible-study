#!/usr/bin/env python3
"""Write site/ctx-refs.json: reading links for every historical-context section, period and artifact.
Article titles come from ctx_refs_src.py; FIX maps titles that were checked against the Wikipedia API
(Dec 2026) to the article they resolve to (None = no such article, dropped)."""
import json, os, sys, urllib.parse
sys.path.insert(0, os.path.dirname(__file__))
from ctx_refs_src import SECTIONS, PERIODS, ARTIFACTS

FIX = {
    # missing or disambiguation pages
    "Amaziah (priest)": None, "Census of David": None, "Census of Israel": None, "Centralization of worship": None,
    "Death of Moses": "Moses", "Egyptian love poetry": "Ancient Egyptian literature", "Elohist psalter": None,
    "Enthronement psalms": None, "Hittite treaties": None, "Oracles against the nations": None,
    "Psalms Scroll": "Great Psalms Scroll", "Samaria ivories": None, "Siege of Samaria": None, "Song of David": None,
    "Song of Songs (Christian interpretation)": None, "Story of Two Brothers": "Tale of Two Brothers",
    "Superscription (Psalms)": None, "United monarchy": "Kingdom of Israel (united monarchy)",
    "Vassal Treaties of Esarhaddon": "Esarhaddon", "Asaph": "Asaph (biblical figure)",
    "City of David": "City of David (archaeological site)", "Gallio": "Lucius Junius Gallio Annaeanus", "Hebel": None,
    "Chronicler": None, "Deutero-Isaiah": "Book of Isaiah", "Trito-Isaiah": "Book of Isaiah", "Battle of Mount Gilboa": None,
    # redirects, to the article's own title
    "Apocalyptic literature": "Apocalypse", "Apostolic Age": "Christianity in the 1st century",
    "Assyrian captivity of Israel": "Assyrian captivity", "Battle of Gibeah": "Levite's concubine",
    "Battle of Jericho": "Fall of Jericho", "Biblical judges": "Hebrew Bible judges", "Bronze serpent": "Nehushtan",
    "Day of the Lord": "The Day of the Lord", "Deir Alla Inscription": "Deir Alla inscription",
    "Elephantine papyri": "Elephantine papyri and ostraca", "Elihu (Job)": "Elihu (biblical figure)",
    "Enûma Eliš": "Enūma Eliš", "Erastus Inscription": "Erastus of Corinth", "Eshet Chayil": "Proverbs 31",
    "Genealogies of the Bible": "Genealogies in the Bible", "Heresy of Peor": "Numbers 31", "Hezekiah's Tunnel": "Siloam tunnel",
    "Historicity of the Exodus": "Sources and parallels of the Exodus", "History of ancient Israel and Judah": "Ancient Israel and Judah",
    "Israelite conquest of Canaan": "Book of Joshua", "Josiah's reform": "Josiah", "Judea (Roman province)": "Judaea (Roman province)",
    "Lachish": "Tel Lachish", "Lady Wisdom": "Personification of wisdom", "Leviticus": "Book of Leviticus",
    "Middle Bronze Age": "Bronze Age", "Midianites": "Midian", "Nabonidus Cylinder": "Cylinders of Nabonidus",
    "Omride dynasty": "Omrides", "Samaria ostraca": "Samaria Ostraca", "Shema Yisrael": "Shema", "Song of Deborah": "Judges 5",
    "Songs of Ascents": "Song of Ascents", "Succession Narrative": "Court History of David",
    "Swords to ploughshares": "Swords into ploughshares", "Taylor Prism": "Sennacherib's Annals",
    "Twelve spies": "The Twelve Spies", "Valley of Dry Bones": "Vision of the Valley of Dry Bones",
    "Yehud Medinata": "Yehud (Persian province)",
    # New Testament titles checked Dec 2026
    "Antithesis of the Law": "Matthew 5", "Babylon (New Testament)": "Whore of Babylon", "Caesarea Philippi": "Banias",
    "Christ hymn": None, "Early centers of Christianity": "Early Christianity", "Edict of Claudius": "Claudius",
    "Ekklesia": "Church (congregation)", "Faith and works": "Sola fide", "Herod Agrippa I": "Herod Agrippa",
    "Herod's Temple": "Second Temple", "Hillel and Shammai": "Houses of Hillel and Shammai",
    "Imperial cult of ancient Rome": "Roman imperial cult", "Joanna (disciple)": "Joanna, wife of Chuza",
    "Junia": "Junia (New Testament person)", "Lazarus and Dives": "Rich man and Lazarus", "Markan priority": "Marcan priority",
    "Mashal": None, "Messianic secret": "Messianic Secret", "Nero redivivus legend": "Nero Redivivus", "Paul's shipwreck": "Acts 27",
    "Pisidian Antioch": "Antioch of Pisidia", "Raising of Lazarus": "Lazarus of Bethany",
    "Resurrection appearances of Jesus": "Resurrection of Jesus", "Temple warning inscription": "Temple Warning inscription",
    "Twelve Apostles": "Apostles in the New Testament",
}

def links(titles):
    out, seen = [], set()
    for t in titles:
        t = FIX.get(t, t)
        if not t or t in seen:
            continue
        seen.add(t)
        out.append({"t": t, "u": "https://en.wikipedia.org/wiki/" + urllib.parse.quote(t.replace(" ", "_"), safe="()_,'–")})
    return out

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
data = {"note": "Wikipedia is a starting point: each article's own references lead to the primary sources and the scholarship.",
        "sections": {k: links(v) for k, v in SECTIONS.items()},
        "periods": {k: links(v) for k, v in PERIODS.items()},
        "artifacts": {k: links(v) for k, v in ARTIFACTS.items()}}
with open(os.path.join(root, "site", "ctx-refs.json"), "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
n = sum(len(v) for d in ("sections", "periods", "artifacts") for v in data[d].values())
print(f"ctx-refs: {len(data['sections'])} sections, {len(data['periods'])} periods, {len(data['artifacts'])} artifacts, {n} links")
