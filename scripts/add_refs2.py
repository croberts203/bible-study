"""Add `sources` (primary texts + scholarship) to manuscripts, ancient sources, NT-vs-Hebrew teachings,
and a further-reading list to the translations guide. Books are linked as WorldCat catalogue searches."""
import json, urllib.parse, re
S = "site/"
def wc(title): return "https://search.worldcat.org/search?q=" + urllib.parse.quote(title)
def book(label, q=None): return {"label": label, "url": wc(q or label), "kind": "scholarship"}
def prim(label, url): return {"label": label, "url": url, "kind": "primary"}

# ---------------- manuscripts
NT_TEXT = [book("Bruce M. Metzger & Bart D. Ehrman, The Text of the New Testament, 4th ed. (Oxford University Press, 2005)", "Metzger Ehrman The Text of the New Testament"),
           book("Kurt Aland & Barbara Aland, The Text of the New Testament (Eerdmans, 2nd ed. 1989)", "Aland The Text of the New Testament")]
NT_PAP = NT_TEXT + [book("Brent Nongbri, God's Library: The Archaeology of the Earliest Christian Manuscripts (Yale University Press, 2018) — on how these papyri are dated", "Nongbri God's Library"),
                    book("Philip W. Comfort & David P. Barrett, The Text of the Earliest New Testament Greek Manuscripts (2001)", "Comfort Barrett Text of the Earliest New Testament Greek Manuscripts")]
OT_TEXT = [book("Emanuel Tov, Textual Criticism of the Hebrew Bible, 3rd ed. (Fortress, 2012)", "Tov Textual Criticism of the Hebrew Bible"),
           book("Ernst Würthwein, The Text of the Old Testament, 3rd ed. (Eerdmans, 2014)", "Wurthwein The Text of the Old Testament")]
DSS = [book("Martin Abegg, Peter Flint & Eugene Ulrich, The Dead Sea Scrolls Bible (HarperCollins, 1999)", "Abegg Flint Ulrich Dead Sea Scrolls Bible"),
       book("James C. VanderKam & Peter Flint, The Meaning of the Dead Sea Scrolls (HarperCollins, 2002)", "VanderKam Flint Meaning of the Dead Sea Scrolls")]
NTVMR = lambda doc, name: prim(f"{name} in the official New Testament manuscript register, with images where available (INTF, Münster)", f"https://ntvmr.uni-muenster.de/manuscript-workspace?docID={doc}")
MS_EXTRA = {
    "ketef-hinnom": [book("Gabriel Barkay et al., 'The Amulets from Ketef Hinnom: A New Edition and Evaluation', BASOR 334 (2004) 41–71", "Barkay Amulets from Ketef Hinnom New Edition and Evaluation"),
                     prim("The priestly blessing (Numbers 6:24–26) in Hebrew and English (Sefaria)", "https://www.sefaria.org/Numbers.6.24-26")] + OT_TEXT[:1],
    "1QIsaa": [prim("The Great Isaiah Scroll, photographed in full (The Digital Dead Sea Scrolls, Israel Museum)", "https://dss.collections.imj.org.il/isaiah")] + DSS + OT_TEXT[:1],
    "nash": [prim("The Ten Commandments (Exodus 20) in Hebrew and English (Sefaria)", "https://www.sefaria.org/Exodus.20"), prim("The Shema (Deuteronomy 6:4–9) in Hebrew and English (Sefaria)", "https://www.sefaria.org/Deuteronomy.6.4-9")] + OT_TEXT,
    "1QpHab": [prim("The Habakkuk Commentary, photographed in full (The Digital Dead Sea Scrolls, Israel Museum)", "https://dss.collections.imj.org.il/habakkuk"),
               prim("Leon Levy Dead Sea Scrolls Digital Library (Israel Antiquities Authority)", "https://www.deadseascrolls.org.il/")] + DSS[1:],
    "11QPsa": [prim("Leon Levy Dead Sea Scrolls Digital Library (Israel Antiquities Authority)", "https://www.deadseascrolls.org.il/"),
               book("James A. Sanders, The Psalms Scroll of Qumrân Cave 11 (11QPsa), DJD IV (Clarendon, 1965)", "Sanders Psalms Scroll of Qumran Cave 11"),
               book("Peter W. Flint, The Dead Sea Psalms Scrolls and the Book of Psalms (Brill, 1997)", "Flint Dead Sea Psalms Scrolls and the Book of Psalms")],
    "dss-books": DSS + OT_TEXT[:1],
    "rylands458": [book("Emanuel Tov, The Text-Critical Use of the Septuagint in Biblical Research, 3rd ed. (2015)", "Tov Text-Critical Use of the Septuagint"),
                   book("Jennifer M. Dines, The Septuagint (T&T Clark, 2004)", "Dines The Septuagint")],
    "8HevXIIgr": [book("Emanuel Tov, The Greek Minor Prophets Scroll from Naḥal Ḥever (8ḤevXIIgr), DJD VIII (Clarendon, 1990)", "Tov Greek Minor Prophets Scroll from Nahal Hever"),
                  prim("Leon Levy Dead Sea Scrolls Digital Library (Israel Antiquities Authority)", "https://www.deadseascrolls.org.il/")],
    "aleppo": [prim("The Aleppo Codex, photographed in full (aleppocodex.org)", "https://www.aleppocodex.org/"),
               book("Hayim Tawil & Bernard Schneider, Crown of Aleppo: The Mystery of the Oldest Hebrew Bible Codex (JPS, 2010)", "Tawil Schneider Crown of Aleppo"),
               book("Matti Friedman, The Aleppo Codex (Algonquin, 2012)", "Friedman The Aleppo Codex")] + OT_TEXT[:1],
    "leningrad": [book("David Noel Freedman et al. (eds.), The Leningrad Codex: A Facsimile Edition (Eerdmans, 1998)", "Leningrad Codex Facsimile Edition Freedman"),
                  prim("The Westminster Leningrad Codex: the Leningrad Codex transcribed (Tanach.us)", "https://tanach.us/Tanach.xml")] + OT_TEXT,
    "vaticanus": [prim("Codex Vaticanus (Vat. gr. 1209), photographed in full (Vatican Library DigiVatLib)", "https://digi.vatlib.it/view/MSS_Vat.gr.1209"), NTVMR(20003, "GA 03 (Codex Vaticanus)")] + NT_TEXT,
    "sinaiticus": [NTVMR(20001, "GA 01 (Codex Sinaiticus)"), book("D. C. Parker, Codex Sinaiticus: The Story of the World's Oldest Bible (British Library, 2010)", "Parker Codex Sinaiticus Story of the World's Oldest Bible")] + NT_TEXT,
    "alexandrinus": [NTVMR(20002, "GA 02 (Codex Alexandrinus)"), book("W. Andrew Smith, A Study of the Gospels in Codex Alexandrinus (Brill, 2014)", "Smith Study of the Gospels in Codex Alexandrinus")] + NT_TEXT,
}
m = json.load(open(S + "manuscripts.json"))
for x in m["items"]:
    src = list(MS_EXTRA.get(x["id"], []))
    pm = re.match(r"P(\d+)$", x["id"])
    if pm:
        n = int(pm.group(1))
        src = [NTVMR(10000 + n, f"𝔓{n}")] + NT_PAP
        if x["id"] == "P52": src.append(book("C. H. Roberts, An Unpublished Fragment of the Fourth Gospel in the John Rylands Library (Manchester, 1935)", "Roberts Unpublished Fragment of the Fourth Gospel John Rylands"))
    x["sources"] = src
json.dump(m, open(S + "manuscripts.json", "w"), ensure_ascii=False, indent=1)

# ---------------- ancient sources
COS = book("William W. Hallo & K. Lawson Younger (eds.), The Context of Scripture, 4 vols. (Brill, 1997–2017) — translations of the inscriptions", "Hallo Younger The Context of Scripture")
ANET = book("James B. Pritchard (ed.), Ancient Near Eastern Texts Relating to the Old Testament, 3rd ed. (Princeton, 1969)", "Pritchard Ancient Near Eastern Texts Relating to the Old Testament")
ARCH = book("Israel Finkelstein & Neil Asher Silberman, The Bible Unearthed (Free Press, 2001)", "Finkelstein Silberman The Bible Unearthed")
KITCH = book("K. A. Kitchen, On the Reliability of the Old Testament (Eerdmans, 2003)", "Kitchen On the Reliability of the Old Testament")
GRABBE = book("Lester L. Grabbe, Ancient Israel: What Do We Know and How Do We Know It? (T&T Clark, 2nd ed. 2017)", "Grabbe Ancient Israel What Do We Know and How Do We Know It")
ROME = [book("E. P. Sanders, The Historical Figure of Jesus (Penguin, 1993)", "Sanders The Historical Figure of Jesus"),
        book("John P. Meier, A Marginal Jew, vol. 1 (Doubleday, 1991) — on Josephus and Tacitus", "Meier A Marginal Jew volume 1")]
JOS = book("Steve Mason, Josephus and the New Testament, 2nd ed. (Hendrickson, 2003)", "Mason Josephus and the New Testament")
BM = lambda kw: prim(f"British Museum collection search: {kw}", "https://www.britishmuseum.org/collection/search?keyword=" + urllib.parse.quote(kw))
LOUVRE = lambda kw: prim(f"Louvre collections search: {kw}", "https://collections.louvre.fr/en/recherche?q=" + urllib.parse.quote(kw))
AS_EXTRA = {
    "flood-tablet": [book("Andrew George, The Babylonian Gilgamesh Epic (Oxford, 2003)", "George Babylonian Gilgamesh Epic"), book("W. G. Lambert & A. R. Millard, Atra-ḫasīs: The Babylonian Story of the Flood (1969)", "Lambert Millard Atrahasis Babylonian Story of the Flood"), ANET],
    "merneptah": [COS, ANET, KITCH, GRABBE],
    "deir-alla": [book("J. Hoftijzer & G. van der Kooij, Aramaic Texts from Deir ʿAlla (Brill, 1976)", "Hoftijzer van der Kooij Aramaic Texts from Deir Alla"), COS],
    "shishak": [book("K. A. Kitchen, The Third Intermediate Period in Egypt (1100–650 BC), 3rd ed. (1996)", "Kitchen Third Intermediate Period in Egypt"), COS, GRABBE],
    "mesha": [LOUVRE("Mesha"), book("Andrew Dearman (ed.), Studies in the Mesha Inscription and Moab (Scholars Press, 1989)", "Dearman Studies in the Mesha Inscription and Moab"), COS, ANET],
    "kurkh": [COS, ANET, GRABBE],
    "tel-dan": [book("Avraham Biran & Joseph Naveh, 'An Aramaic Stele Fragment from Tel Dan', Israel Exploration Journal 43 (1993) 81–98", "Biran Naveh Aramaic Stele Fragment from Tel Dan"), book("George Athas, The Tel Dan Inscription: A Reappraisal and a New Interpretation (2003)", "Athas Tel Dan Inscription Reappraisal"), COS],
    "black-obelisk": [COS, ANET, GRABBE],
    "tp3": [book("Hayim Tadmor & Shigeo Yamada, The Royal Inscriptions of Tiglath-pileser III (RINAP 1, Eisenbrauns, 2011)", "Tadmor Yamada Royal Inscriptions of Tiglath-pileser III"), COS],
    "lachish-reliefs": [book("David Ussishkin, The Conquest of Lachish by Sennacherib (Tel Aviv University, 1982)", "Ussishkin Conquest of Lachish by Sennacherib"), COS],
    "siloam": [book("Ronny Reich & Eli Shukron, 'The Date of the Siloam Tunnel Reconsidered', Tel Aviv 38 (2011)", "Reich Shukron Date of the Siloam Tunnel Reconsidered"), COS, ANET],
    "megiddo-609": [book("A. Kirk Grayson, Assyrian and Babylonian Chronicles (1975; repr. Eisenbrauns, 2000)", "Grayson Assyrian and Babylonian Chronicles"), BM("Babylonian Chronicle")],
    "lachish-letters": [book("Harry Torczyner, Lachish I: The Lachish Letters (Oxford, 1938)", "Torczyner Lachish Letters"), COS, ANET],
    "jehoiachin-tablets": [book("Ernst F. Weidner, 'Jojachin, König von Juda, in babylonischen Keilschrifttexten', Mélanges syriens offerts à René Dussaud II (1939) 923–935", "Weidner Jojachin Konig von Juda babylonischen Keilschrifttexten"), ANET, GRABBE],
    "cyrus-cylinder": [book("Irving Finkel (ed.), The Cyrus Cylinder: The Great Persian Edict from Babylon (I.B. Tauris, 2013)", "Finkel The Cyrus Cylinder Great Persian Edict"), COS],
    "elephantine": [book("Bezalel Porten, The Elephantine Papyri in English (Brill, 1996)", "Porten Elephantine Papyri in English"), book("A. E. Cowley, Aramaic Papyri of the Fifth Century B.C. (Oxford, 1923)", "Cowley Aramaic Papyri of the Fifth Century"), COS],
    "antiochus-death": [prim("1 Maccabees 6 (Sefaria / NRSV via Bible Gateway)", "https://www.biblegateway.com/passage/?search=1+Maccabees+6&version=NRSVUE"), book("John J. Collins, Daniel (Hermeneia, Fortress, 1993)", "Collins Daniel Hermeneia")],
    "herod": [JOS, book("Peter Richardson, Herod: King of the Jews and Friend of the Romans (1996)", "Richardson Herod King of the Jews and Friend of the Romans")],
    "quirinius": [JOS, book("Raymond E. Brown, The Birth of the Messiah, updated ed. (Doubleday, 1993) — appendix on the census", "Brown The Birth of the Messiah")],
    "baptist": [JOS, book("Joan E. Taylor, The Immerser: John the Baptist within Second Temple Judaism (Eerdmans, 1997)", "Taylor The Immerser John the Baptist")],
    "pilate": [JOS, book("Helen K. Bond, Pontius Pilate in History and Interpretation (Cambridge, 1998)", "Bond Pontius Pilate in History and Interpretation")],
    "caiaphas": [JOS, book("Helen K. Bond, Caiaphas: Friend of Rome and Judge of Jesus? (Westminster John Knox, 2004)", "Bond Caiaphas Friend of Rome")],
    "tacitus": ROME + [book("Robert E. Van Voorst, Jesus Outside the New Testament (Eerdmans, 2000)", "Van Voorst Jesus Outside the New Testament")],
    "theudas": [JOS, book("Richard I. Pervo, Acts (Hermeneia, Fortress, 2009)", "Pervo Acts Hermeneia")],
    "agrippa": [JOS, book("Daniel R. Schwartz, Agrippa I: The Last King of Judaea (Mohr Siebeck, 1990)", "Schwartz Agrippa I Last King of Judaea")],
    "claudius-expulsion": [book("Robert E. Van Voorst, Jesus Outside the New Testament (Eerdmans, 2000)", "Van Voorst Jesus Outside the New Testament"), book("Leonard Victor Rutgers, 'Roman Policy towards the Jews: Expulsions from the City of Rome', Classical Antiquity 13 (1994)", "Rutgers Roman Policy towards the Jews Expulsions")],
    "gallio": [book("Jerome Murphy-O'Connor, St. Paul's Corinth: Texts and Archaeology, 3rd ed. (Liturgical Press, 2002)", "Murphy-O'Connor St. Paul's Corinth Texts and Archaeology"), book("Douglas A. Campbell, Framing Paul: An Epistolary Biography (Eerdmans, 2014)", "Campbell Framing Paul")],
    "james": [JOS, book("John Painter, Just James: The Brother of Jesus in History and Tradition (1997)", "Painter Just James Brother of Jesus")],
    "temple-70": [JOS, book("Martin Goodman, Rome and Jerusalem: The Clash of Ancient Civilizations (2007)", "Goodman Rome and Jerusalem Clash of Ancient Civilizations")],
    "aretas": [JOS, book("Douglas A. Campbell, 'An Anchor for Pauline Chronology: Paul's Flight from the Ethnarch of King Aretas', JBL 121 (2002)", "Campbell Anchor for Pauline Chronology Aretas")],
    "nero": ROME[:1] + [book("Brent D. Shaw, 'The Myth of the Neronian Persecution', Journal of Roman Studies 105 (2015) — and the replies to it", "Shaw Myth of the Neronian Persecution")],
}
a = json.load(open(S + "ancient-sources.json"))
for x in a["items"]:
    if x["id"] in AS_EXTRA: x["sources"] = AS_EXTRA[x["id"]]
    elif len(x.get("links", [])) < 2: x["sources"] = [COS, GRABBE]
json.dump(a, open(S + "ancient-sources.json", "w"), ensure_ascii=False, indent=1)

# ---------------- NT vs Hebrew teachings: Jewish and Christian scholarship, both sides
NTH_COMMON = [book("Amy-Jill Levine & Marc Zvi Brettler (eds.), The Jewish Annotated New Testament, 2nd ed. (Oxford, 2017)", "Levine Brettler Jewish Annotated New Testament"),
              book("Amy-Jill Levine & Marc Zvi Brettler, The Bible With and Without Jesus (HarperOne, 2020)", "Levine Brettler The Bible With and Without Jesus")]
NTH_CAT = {
    "god": [book("Larry W. Hurtado, Lord Jesus Christ: Devotion to Jesus in Earliest Christianity (Eerdmans, 2003)", "Hurtado Lord Jesus Christ Devotion"), book("Bart D. Ehrman, How Jesus Became God (HarperOne, 2014)", "Ehrman How Jesus Became God")],
    "messiah": [book("John J. Collins, The Scepter and the Star, 2nd ed. (Eerdmans, 2010)", "Collins The Scepter and the Star"), book("Matthew V. Novenson, The Grammar of Messianism (Oxford, 2017)", "Novenson Grammar of Messianism")],
    "law": [book("E. P. Sanders, Paul and Palestinian Judaism (Fortress, 1977)", "Sanders Paul and Palestinian Judaism"), book("Paula Fredriksen, Paul: The Pagans' Apostle (Yale, 2017)", "Fredriksen Paul The Pagans' Apostle")],
    "afterlife": [book("Alan F. Segal, Life After Death: A History of the Afterlife in Western Religion (Doubleday, 2004)", "Segal Life After Death History of the Afterlife"), book("Jon D. Levenson, Resurrection and the Restoration of Israel (Yale, 2006)", "Levenson Resurrection and the Restoration of Israel")],
    "sin": [book("Gary A. Anderson, Sin: A History (Yale, 2009)", "Anderson Sin A History"), book("Jon D. Levenson, The Death and Resurrection of the Beloved Son (Yale, 1993)", "Levenson Death and Resurrection of the Beloved Son")],
    "quote": [book("Steve Moyise, The Old Testament in the New: An Introduction, 2nd ed. (Bloomsbury, 2015)", "Moyise The Old Testament in the New Introduction"), book("Richard B. Hays, Echoes of Scripture in the Gospels (Baylor, 2016)", "Hays Echoes of Scripture in the Gospels")],
    "detail": [book("Steve Moyise, The Old Testament in the New: An Introduction, 2nd ed. (Bloomsbury, 2015)", "Moyise The Old Testament in the New Introduction"), book("Bart D. Ehrman, Jesus, Interrupted (HarperOne, 2009)", "Ehrman Jesus Interrupted")],
    "satan": [book("Elaine Pagels, The Origin of Satan (Random House, 1995)", "Pagels The Origin of Satan"), book("Henry Ansgar Kelly, Satan: A Biography (Cambridge, 2006)", "Kelly Satan A Biography")],
}
n = json.load(open(S + "nt-hebrew.json"))
for x in n["items"]:
    x["sources"] = NTH_CAT.get(x.get("cat"), []) + NTH_COMMON
json.dump(n, open(S + "nt-hebrew.json", "w"), ensure_ascii=False, indent=1)
print("nt-hebrew cats:", sorted({x.get("cat") for x in n["items"]}))

# ---------------- translations guide: further reading
t = json.load(open(S + "translations-guide.json"))
t["reading"] = [
    book("Bruce M. Metzger, The Bible in Translation: Ancient and English Versions (Baker, 2001)", "Metzger The Bible in Translation Ancient and English Versions"),
    book("Gordon D. Fee & Mark L. Strauss, How to Choose a Translation for All Its Worth (Zondervan, 2007)", "Fee Strauss How to Choose a Translation for All Its Worth"),
    book("Eugene A. Nida & Charles R. Taber, The Theory and Practice of Translation (Brill, 1969)", "Nida Taber Theory and Practice of Translation"),
    book("David Daniell, The Bible in English: Its History and Influence (Yale, 2003)", "Daniell The Bible in English History and Influence"),
    book("Leland Ryken, The Word of God in English (Crossway, 2002) — the case for word-for-word translation", "Ryken The Word of God in English"),
    book("Jason BeDuhn, Truth in Translation: Accuracy and Bias in English Translations of the New Testament (2003)", "BeDuhn Truth in Translation Accuracy and Bias"),
    prim("Compare English translations of any verse side by side (Bible Gateway)", "https://www.biblegateway.com/"),
]
json.dump(t, open(S + "translations-guide.json", "w"), ensure_ascii=False, indent=1)
print("done")
