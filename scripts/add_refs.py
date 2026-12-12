"""Attach external references (primary texts + scholarship) to hard-passages.json and contradictions.json."""
import json, urllib.parse
BOOKS = {b["osis"]: b for b in json.load(open("site/books.json"))}
wc = lambda q: "https://search.worldcat.org/search?q=" + urllib.parse.quote(q)
ROMAN = {"1": "I", "2": "II", "3": "III"}
SEF_FIX = {"Song": "Song_of_Songs", "Ps": "Psalms"}
def sefaria(osis):
    b, *rest = osis.split("-")[0].split(".")
    name = SEF_FIX.get(b) or BOOKS[b]["name"]
    if name[0] in "123" and name[1] == " ": name = ROMAN[name[0]] + " " + name[2:]
    name = name.replace(" ", "_")
    loc = rest[0] if (b == "Ps" or len(rest) < 2) else f"{rest[0]}.{rest[1]}"
    return f"https://www.sefaria.org/{name}.{loc}"
def gateway(osis):
    b, *rest = osis.split("-")[0].split(".")
    end = osis.split("-")[1].split(".")[-1] if "-" in osis else None
    loc = rest[0] + (f":{rest[1]}" if len(rest) > 1 else "") + (f"-{end}" if end and len(rest) > 1 else "")
    return "https://www.biblegateway.com/passage/?search=" + urllib.parse.quote(f"{BOOKS[b]['name']} {loc}") + "&version=NRSVUE"
def fmt(osis):
    b, *rest = osis.split("-")[0].split(".")
    s = BOOKS[b]["name"] + (" " + rest[0] if rest else "") + (":" + rest[1] if len(rest) > 1 else "")
    if "-" in osis: s += "–" + osis.split("-")[1].split(".")[-1]
    return s
def primary(refs):
    out = []
    for r in refs[:3]:
        b = r.split(".")[0]
        if b not in BOOKS: continue
        if BOOKS[b]["t"] == "OT":
            out.append({"label": f"{fmt(r)} in Hebrew with English (Sefaria)" + (" — Psalm verse numbers there follow the Hebrew" if b == "Ps" else ""), "url": sefaria(r), "kind": "primary"})
        else:
            out.append({"label": f"{fmt(r)} in the NRSV Updated Edition (Bible Gateway)", "url": gateway(r), "kind": "primary"})
    return out
S = lambda label, q: {"label": label, "url": wc(q), "kind": "scholar"}
HARD = {
 "massacre": [S("Susan Niditch (Amherst College), War in the Hebrew Bible: A Study in the Ethics of Violence (Oxford University Press, 1993)", "Niditch War in the Hebrew Bible Ethics of Violence"),
              S("John J. Collins (Yale), \"The Zeal of Phinehas: The Bible and the Legitimation of Violence,\" Journal of Biblical Literature 122 (2003)", "Collins Zeal of Phinehas Bible Legitimation of Violence")],
 "sexual":   [S("Phyllis Trible, Texts of Terror: Literary-Feminist Readings of Biblical Narratives (Fortress, 1984)", "Trible Texts of Terror"),
              S("Susanne Scholz (Southern Methodist University), Sacred Witness: Rape in the Hebrew Bible (Fortress, 2010)", "Scholz Sacred Witness Rape in the Hebrew Bible")],
 "children": [S("Jon D. Levenson (Harvard), The Death and Resurrection of the Beloved Son (Yale University Press, 1993)", "Levenson Death and Resurrection of the Beloved Son"),
              S("Francesca Stavrakopoulou (University of Exeter), King Manasseh and Child Sacrifice (de Gruyter, 2004)", "Stavrakopoulou King Manasseh and Child Sacrifice")],
 "slavery":  [S("Gregory C. Chirichigno, Debt-Slavery in Israel and the Ancient Near East (Sheffield Academic Press, 1993)", "Chirichigno Debt-Slavery in Israel and the Ancient Near East"),
              S("Jennifer A. Glancy (Le Moyne College), Slavery in Early Christianity (Oxford University Press, 2002)", "Glancy Slavery in Early Christianity")],
 "law":      [S("Martha T. Roth (University of Chicago), Law Collections from Mesopotamia and Asia Minor (Scholars Press, 1997) — the Hammurabi and other law codes to compare", "Roth Law Collections from Mesopotamia and Asia Minor"),
              S("Raymond Westbrook (ed.), A History of Ancient Near Eastern Law (Brill, 2003)", "Westbrook History of Ancient Near Eastern Law")],
 "women":    [S("Carol Meyers (Duke), Rediscovering Eve: Ancient Israelite Women in Context (Oxford University Press, 2013)", "Meyers Rediscovering Eve Ancient Israelite Women in Context")],
 "god":      [S("Thomas Römer (Collège de France), Dark God: Cruelty, Sex, and Violence in the Old Testament (Paulist, 2013)", "Römer Dark God Cruelty Sex and Violence in the Old Testament")],
 "harm":     [S("Hector Avalos (Iowa State University), Fighting Words: The Origins of Religious Violence (Prometheus, 2005)", "Avalos Fighting Words Origins of Religious Violence")],
}
HARD_ALL = S("Thomas Römer, Dark God: Cruelty, Sex, and Violence in the Old Testament (Paulist, 2013)", "Römer Dark God Cruelty Sex and Violence in the Old Testament")
CONTRA = {
 "numbers":  [S("Sara Japhet (Hebrew University of Jerusalem), I & II Chronicles: A Commentary (Westminster John Knox, 1993) — how Chronicles reworks Samuel–Kings", "Japhet I & II Chronicles commentary"),
              S("Emanuel Tov, Textual Criticism of the Hebrew Bible, 3rd ed. (Fortress, 2012) — how numbers were miscopied", "Textual Criticism of the Hebrew Bible Tov 2012")],
 "gospels":  [S("E. P. Sanders & Margaret Davies, Studying the Synoptic Gospels (SCM / Trinity Press International, 1989)", "Sanders Davies Studying the Synoptic Gospels"),
              S("Kurt Aland (ed.), Synopsis of the Four Gospels — the four accounts printed side by side (German Bible Society)", "Aland Synopsis of the Four Gospels"),
              S("Bart D. Ehrman (UNC Chapel Hill), Jesus, Interrupted (HarperOne, 2009) — popular summary of the differences", "Ehrman Jesus Interrupted")],
 "teaching": [S("John Barton (Oxford), A History of the Bible: The Book and Its Faiths (Viking, 2019)", "Barton A History of the Bible Book and Its Faiths")],
 "history":  [S("Israel Finkelstein (Tel Aviv University) & Neil Asher Silberman, The Bible Unearthed (Free Press, 2001)", "Finkelstein Silberman The Bible Unearthed")],
 "acts":     [S("Richard I. Pervo, Dating Acts: Between the Evangelists and the Apologists (Polebridge, 2006)", "Pervo Dating Acts")],
}
for path, key, table in (("site/hard-passages.json", "hard", HARD), ("site/contradictions.json", "contra", CONTRA)):
    d = json.load(open(path))
    for x in d["items"]:
        refs = x.get("refs") if key == "hard" else [p["ref"] for p in x.get("passages", [])]
        out = primary(refs or [])
        for s in table.get(x.get("cat"), []):
            if s not in out: out.append(s)
        if key == "hard" and len([o for o in out if o["kind"] == "scholar"]) < 2 and HARD_ALL not in out: out.append(HARD_ALL)
        x["sources"] = out
    json.dump(d, open(path, "w"), ensure_ascii=False, indent=1)
    n = [len(x["sources"]) for x in d["items"]]
    print(path, "items", len(n), "sources per item min", min(n), "avg", round(sum(n) / len(n), 1))
