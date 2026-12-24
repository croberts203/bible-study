#!/usr/bin/env python3
"""Writes site/canons.json: the Old Testament books beyond the Hebrew Bible, and each church's position on them.
Status codes: c = part of the church's Bible (canonical / deuterocanonical)
              r = 'anagignoskomena' — read in church and printed in the Bible, ranked below the Hebrew-canon books
              n = printed in the Bible and read, but labelled 'non-canonical' (Russian/Slavonic usage)
              a = printed as an appendix
              m = found in historic editions or manuscripts; its standing today varies or is unclear
              - = not in this church's Bible
"""
import json, os
W = "https://en.wikipedia.org/wiki/"
books = [
 # id, name, other names, what, written, read-here (WEB with Deuterocanon id, Brenton Greek id), wiki
 ("TOB", "Tobit", "Tobias (Latin)", "A devout exile in Nineveh, his son Tobias, the angel Raphael and the rescue of Sarah — a story about charity, burial of the dead and prayer.", "c. 225–175 BC; Aramaic and Hebrew fragments were found at Qumran", ["TOB", 14], ["TOB", 14], "Book_of_Tobit"),
 ("JDT", "Judith", "", "A widow saves her town by killing the Assyrian general Holofernes; a theological novel rather than history (its kings and dates are deliberately mixed).", "c. 150–100 BC", ["JDT", 16], ["JDT", 16], "Book_of_Judith"),
 ("ESG", "Esther (Greek, with the additions)", "Additions to Esther", "The Greek Esther adds six passages — Mordecai's dream, royal letters and prayers — giving the book the explicit references to God that the Hebrew lacks.", "2nd–1st century BC", ["ESG", 10], ["ESG", 10], "Additions_to_Esther"),
 ("WIS", "Wisdom of Solomon", "Wisdom", "A Greek meditation on wisdom, immortality and God's justice, written in Solomon's name by a Jew of Alexandria.", "1st century BC (some say early 1st century AD)", ["WIS", 19], ["WIS", 19], "Book_of_Wisdom"),
 ("SIR", "Sirach", "Ecclesiasticus; Wisdom of Jesus son of Sirach", "Proverbs and teaching by Jesus ben Sira of Jerusalem, translated into Greek by his grandson. Large parts of the Hebrew original were found in the Cairo Genizah and at Masada.", "c. 180 BC; Greek translation c. 132 BC", ["SIR", 51], ["SIR", 51], "Sirach"),
 ("BAR", "Baruch", "1 Baruch", "Confession, a poem on wisdom and words of comfort, presented as written by Jeremiah's secretary in Babylon.", "2nd–1st century BC", ["BAR", 5], ["BAR", 5], "Book_of_Baruch"),
 ("LJE", "Letter of Jeremiah", "Epistle of Jeremiah; Baruch chapter 6 in Latin and some English Bibles", "A satire on idols, presented as a letter from Jeremiah to the exiles.", "c. 300 BC; a small Greek fragment was found at Qumran (7Q2)", ["BAR", 6, 6], ["LJE", 1], "Letter_of_Jeremiah"),
 ("DAG", "Daniel (Greek, with the additions)", "Prayer of Azariah and Song of the Three Young Men; Susanna; Bel and the Dragon", "The Greek Daniel adds a prayer and hymn in the fiery furnace (ch. 3), and the stories of Susanna and of Bel and the Dragon.", "2nd–1st century BC", ["DAG", 14], ["DAG", 12], "Additions_to_Daniel"),
 ("1MA", "1 Maccabees", "", "History of the Jewish revolt against the Seleucid king Antiochus IV and the Hasmonean leaders, 175–134 BC; the main source for the origin of Hanukkah.", "c. 135–103 BC, probably in Hebrew", ["1MA", 16], ["1MA", 16], "1_Maccabees"),
 ("2MA", "2 Maccabees", "", "A separate, more theological account of the revolt's early years, with martyr stories, prayer for the dead (12:43–45) and belief in bodily resurrection.", "c. 150–120 BC, in Greek", ["2MA", 15], ["2MA", 15], "2_Maccabees"),
 ("3MA", "3 Maccabees", "Ptolemaica", "Not about the Maccabees: Ptolemy IV of Egypt tries to have the Jews of Egypt trampled by elephants and is thwarted by God.", "1st century BC, in Greek", ["3MA", 7], ["3MA", 7], "3_Maccabees"),
 ("4MA", "4 Maccabees", "", "A philosophical sermon that devout reason masters the passions, illustrated by the martyrs of 2 Maccabees 6–7.", "1st century AD, in Greek", ["4MA", 18], ["4MA", 18], "4_Maccabees"),
 ("1ES", "1 Esdras", "Esdras A (Greek); 2 Esdras (Slavonic); 3 Esdras (Latin Vulgate appendix)", "A Greek retelling of the end of Chronicles, Ezra and part of Nehemiah, with the added story of the three bodyguards' contest at the Persian court.", "2nd century BC", ["1ES", 9], ["1ES", 9], "1_Esdras"),
 ("2ES", "2 Esdras (4 Ezra)", "3 Esdras (Slavonic); 4 Esdras (Latin); Ezra Sutuel (Ethiopian)", "An apocalypse: Ezra wrestles with God over the destruction of Jerusalem in seven visions (chapters 3–14, written by a Jew); chapters 1–2 and 15–16 are later Christian additions.", "c. AD 100; survives in Latin, Syriac, Ethiopic, Georgian, Armenian and Arabic, not in Greek", ["2ES", 16], None, "2_Esdras"),
 ("MAN", "Prayer of Manasseh", "", "A short prayer of repentance put in the mouth of King Manasseh (compare 2 Chronicles 33:12–13).", "2nd–1st century BC", ["MAN", 1], ["MAN", 1], "Prayer_of_Manasseh"),
 ("PS151", "Psalm 151", "", "A short psalm of David about his anointing and his victory over Goliath. A longer Hebrew form was found in the Great Psalms Scroll from Qumran (11QPsᵃ).", "Hebrew original before the 1st century BC", ["PS2", 1], ["PSA", 1, 151], "Psalm_151"),
 ("ODES", "Odes", "Biblical canticles", "Fourteen songs gathered from the Bible (the songs of Moses, Hannah, Habakkuk, Mary and others) and printed after the Psalms in Greek Bibles; the Prayer of Manasseh is among them.", "collection 5th century AD or earlier", None, None, "Odes_(Bible)"),
 ("ENO", "1 Enoch", "Mets'hafe Henok", "Visions of Enoch about fallen angels (the Watchers), the heavens, the calendar and the coming judgment; quoted in Jude 14–15.", "3rd century BC – 1st century AD; Aramaic fragments found at Qumran; complete only in Ge'ez", None, None, "Book_of_Enoch"),
 ("JUB", "Jubilees", "Mets'hafe Kufale", "Genesis and the first half of Exodus retold as revealed to Moses on Sinai, arranged in 'jubilee' periods of 49 years.", "c. 160–150 BC; Hebrew fragments found at Qumran; complete only in Ge'ez", None, None, "Book_of_Jubilees"),
 ("MEQ", "1–3 Meqabyan", "Ethiopian Maccabees", "Three Ethiopian books of martyrdom and exhortation; despite the name, they are different works from 1–4 Maccabees.", "date uncertain; preserved only in Ge'ez", None, None, "Meqabyan"),
 ("4BA", "4 Baruch", "Paralipomena of Jeremiah; Rest of the Words of Baruch", "Jeremiah, Baruch and Abimelech at the fall of Jerusalem and the return from exile.", "early 2nd century AD", None, None, "Paralipomena_of_Jeremiah"),
 ("2BA", "2 Baruch", "Syriac Apocalypse of Baruch", "An apocalypse responding to the destruction of the Temple in AD 70, set at the fall of Jerusalem in 587 BC.", "c. AD 100; preserved complete in one Syriac manuscript (Codex Ambrosianus)", None, None, "2_Baruch"),
 ("3CO", "3 Corinthians", "", "An exchange of letters between Paul and the Corinthians against early Gnostic teaching; part of the 2nd-century Acts of Paul (New Testament).", "late 2nd century AD", None, None, "Third_Epistle_to_the_Corinthians"),
]
def S(**kw):  # status map, default '-'
    return {b[0]: kw.get(b[0].replace("1", "one_").replace("2", "two_").replace("3", "three_").replace("4", "four_"), "-") for b in books}
def st(d): return {b[0]: d.get(b[0], "-") for b in books}

GREEK = {k: "r" for k in ["TOB", "JDT", "ESG", "WIS", "SIR", "BAR", "LJE", "DAG", "1MA", "2MA", "3MA", "1ES", "MAN", "PS151", "ODES"]} | {"4MA": "a"}
SLAV = {k: "n" for k in ["TOB", "JDT", "ESG", "WIS", "SIR", "BAR", "LJE", "DAG", "1MA", "2MA", "3MA", "1ES", "2ES", "MAN", "PS151"]}
ROM = {k: "r" for k in ["TOB", "JDT", "ESG", "WIS", "SIR", "BAR", "LJE", "DAG", "1MA", "2MA", "3MA", "1ES", "MAN", "PS151"]}
CATH = {k: "c" for k in ["TOB", "JDT", "ESG", "WIS", "SIR", "BAR", "LJE", "DAG", "1MA", "2MA"]}

SRC = {
 "ow": {"label": "OrthodoxWiki: Old Testament Canon", "url": "https://orthodoxwiki.org/Old_Testament_Canon"},
 "ceeol": {"label": "'The Orthodox Bible and the Anaginoskomena Books of the Old Testament', Romanian Orthodox Old Testament Studies (Presa Universitară Clujeană)", "url": "https://ceeol.com/search/article-detail?id=953170"},
 "nrsv": {"label": "NRSV Apocrypha: introduction (which churches recognise which books)", "url": "https://bible.oremus.org/nrsvae/apocrypha-intro.html"},
 "syn": {"label": "Wikipedia: Russian Synodal Bible (its non-canonical books)", "url": W + "Russian_Synodal_Bible"},
 "slav": {"label": "Wikipedia: Bible translations into Church Slavonic (Gennadian, Ostrog and Elizabeth Bibles)", "url": W + "Bible_translations_into_Church_Slavonic"},
 "ostrog": {"label": "Encyclopedia of Ukraine: Ostroh Bible (1580–81)", "url": "https://www.encyclopediaofukraine.com/pages%5CO%5CS%5COstrohBible.htm"},
 "eth": {"label": "Wikipedia: Orthodox Tewahedo biblical canon", "url": W + "Orthodox_Tewahedo_biblical_canon"},
 "ethbg": {"label": "Bible Gateway: The Ethiopian Bible — complete list of books", "url": "https://www.biblegateway.com/learn/?p=8571"},
 "copt": {"label": "Coptic Orthodox Diocese of Los Angeles: The Deuterocanonical Books", "url": "https://www.lacopts.org/orthodoxy/our-faith/the-holy-bible/the-deuterocanonical-books/"},
 "geo4": {"label": "SBL paper: the Georgian Orthodox Bible and 4 Maccabees", "url": "https://sbl-site.org/Meetings/abstract.aspx?id=51634"},
 "gipp": {"label": "Jost Gippert, 'Georgian' (on 4 Ezra, Wisdom and Sirach in Georgian manuscripts), Frankfurt 2019", "url": "https://titus.uni-frankfurt.de/personal/jg/pdf/jg2018g.pdf"},
 "arm": {"label": "Michael E. Stone's 'Armenian Canon Lists' (Harvard Theological Review, 1973–2001), via a canon comparison table", "url": "https://www.bombaxo.com/?p=2120"},
 "brit": {"label": "Encyclopaedia Britannica: Biblical literature — the Christian canon (Syriac Peshitta, Codex Ambrosianus)", "url": "https://www.britannica.com/topic/biblical-literature/The-Christian-canon"},
 "dc": {"label": "Wikipedia: Deuterocanonical books", "url": W + "Deuterocanonical_books"},
 "ps": {"label": "Orthodox Church in America: Septuagint numbering of the Psalms", "url": "https://oca.org/liturgics/outlines/septuagint-numbering-psalms"},
 "psw": {"label": "Wikipedia: Psalms — numbering in the Eastern Orthodox and Eastern Catholic churches", "url": W + "Psalms"},
}
churches = [
 dict(id="greek", group="Eastern Orthodox", name="Greek Orthodox", also="Ecumenical Patriarchate, Church of Greece, Cyprus, Alexandria, Jerusalem, Antioch (Antiochian) and the Albanian Church",
      psalms="lxx", bibles=["ao:grc_bre", "ao:grc_byz", "ao:arb_vdv"], status=st(GREEK),
      note="The Synod of Jerusalem (1672) listed the extra books as Scripture. Greek Bibles print them among the other books, with 4 Maccabees in an appendix; Psalm 151 follows Psalm 150 and the Odes follow the Psalter. Orthodox writers usually call them anagignoskomena, 'books to be read'. The Antiochian Church reads the same Bible in Greek and Arabic.",
      sources=["ow", "ceeol", "nrsv"]),
 dict(id="russian", group="Eastern Orthodox", name="Russian Orthodox", also="Moscow Patriarchate and the Russian Orthodox Church Outside Russia",
      psalms="lxx", bibles=["ao:rus_syn"], status=st(SLAV),
      note="The Church Slavonic Elizabeth Bible (1751) and the Russian Synodal Bible (1876) print eleven extra books, and since the 1968 Moscow edition they are marked 'non-canonical' (неканонические) with an asterisk. They are still read in services. Slavonic Bibles number Ezra–Nehemiah as 1 Esdras, so Greek 1 Esdras becomes '2 Esdras' and 4 Ezra becomes '3 Esdras'. The online Russian Synodal text here has the 66 shared books only.",
      sources=["syn", "nrsv", "ceeol"]),
 dict(id="ukrainian", group="Eastern Orthodox", name="Ukrainian Orthodox", also="Orthodox Church of Ukraine and the Ukrainian Orthodox Church",
      psalms="lxx", bibles=["ao:ukr_pan"], status=st(SLAV),
      note="Follows the Church Slavonic Bible tradition, which began with the Ostrog Bible printed in Ukraine in 1580–81. The Ukrainian Bible available here (Kulish–Puluj–Nechuy-Levytsky) contains the 66 shared books.",
      sources=["ostrog", "slav", "nrsv"]),
 dict(id="belarusian", group="Eastern Orthodox", name="Belarusian Orthodox", also="Belarusian Exarchate of the Moscow Patriarchate",
      psalms="lxx", bibles=["ao:bel_jfc"], status=st(SLAV),
      note="Uses the Church Slavonic and Russian Synodal Bibles in church. The Belarusian translation available here has the 66 shared books.", sources=["syn", "slav"]),
 dict(id="serbian", group="Eastern Orthodox", name="Serbian Orthodox", also="including the Montenegrin and Macedonian Orthodox communities",
      psalms="lxx", bibles=["ao:srp_dkc"], status=st(SLAV),
      note="Uses the Church Slavonic Bible in services. The classic Serbian translation (Daničić–Karadžić, available here) has the 66 shared books; later church editions add the extra books.", sources=["slav", "nrsv"]),
 dict(id="bulgarian", group="Eastern Orthodox", name="Bulgarian Orthodox", also="",
      psalms="lxx", bibles=[], status=st(SLAV),
      note="Follows the Slavonic tradition; the Synodal Bulgarian Bible includes the extra books. No Bulgarian Bible is available in the online library yet.", sources=["slav", "nrsv"]),
 dict(id="romanian", group="Eastern Orthodox", name="Romanian Orthodox", also="including Moldova",
      psalms="lxx", bibles=["ao:ron_btf"], status=st(ROM),
      note="The Romanian Synod Bible prints the extra books, called 'books good to read'. Romanian scholars count ten books beyond the Hebrew canon — eight shared with Catholics plus 3 Maccabees and 1 Esdras ('3 Ezra') — with the Prayer of Manasseh and Psalm 151 also printed. The Romanian Bible available here (BTF) is not the Orthodox Synod translation, which is not in the online library.",
      sources=["ceeol", "ow"]),
 dict(id="georgian", group="Eastern Orthodox", name="Georgian Orthodox", also="",
      psalms="lxx", bibles=[], status=st(GREEK | {"4MA": "c", "2ES": "m"}),
      note="The first complete printed Georgian Bible (1743) follows the Greek book list; its Maccabees and Sirach were translated from the Russian Bible because the old Georgian versions had been lost. It is the only Orthodox Bible that places 4 Maccabees among the books rather than in an appendix. 4 Ezra survives in old Georgian manuscripts. No Georgian Bible is available in the online library yet.",
      sources=["geo4", "gipp", "ow"]),
 dict(id="oldbelievers", group="Eastern Orthodox", name="Old Believers", also="Russian Old Rite communities (priestly and priestless)",
      psalms="lxx", bibles=[], status=st(SLAV),
      note="Use the pre-1650s Church Slavonic texts, especially the Ostrog Bible of 1580–81 and its Moscow reprint of 1663, with the same books as the later Slavonic Bible. No Church Slavonic Bible is available in the online library yet.",
      sources=["ostrog", "slav"]),
 dict(id="eastcath", group="Eastern Catholic", name="Eastern Catholic (Byzantine rite)", also="Ukrainian Greek Catholic, Ruthenian, Melkite, Romanian Greek Catholic and others",
      psalms="lxx", bibles=["ao:ukr_pan"], status=st(CATH),
      note="In communion with Rome, so their Bible is the 73-book Catholic canon, but their worship follows the Byzantine liturgy and its Psalter, numbered in the Greek way.",
      sources=["dc", "psw"]),
 dict(id="coptic", group="Oriental Orthodox", name="Coptic Orthodox", also="Egypt and the diaspora",
      psalms="lxx", bibles=["ao:arb_vdv", "ao:cop_bhc"], status=st(CATH | {"PS151": "c"}),
      note="The Coptic Church's list of deuterocanonical books is Tobit, Judith, the additions to Esther and Daniel, Wisdom, Sirach, Baruch, 1–2 Maccabees and Psalm 151. Services use Coptic (Bohairic) and Arabic; the Arabic Van Dyck Bible and the Bohairic New Testament are available here.",
      sources=["copt", "dc"]),
 dict(id="ethiopian", group="Oriental Orthodox", name="Ethiopian & Eritrean Orthodox Tewahedo", also="",
      psalms="lxx", bibles=["ao:amh_amh"], status=st({k: "c" for k in ["TOB", "JDT", "ESG", "WIS", "SIR", "BAR", "LJE", "DAG", "1ES", "2ES", "MAN", "PS151", "ENO", "JUB", "MEQ", "4BA"]}),
      note="At 81 books, the largest Bible of any church. It contains the Catholic deuterocanon except 1–2 Maccabees, and adds Enoch, Jubilees, 1–3 Meqabyan and 4 Baruch; a 'broader canon' adds church-order books (Sinodos, Book of the Covenant, Clement, Didascalia) and Josippon. The 1962 Amharic Bible is available here; the extra books are not yet in the online library.",
      sources=["eth", "ethbg"]),
 dict(id="armenian", group="Oriental Orthodox", name="Armenian Apostolic", also="",
      psalms="lxx", bibles=[], status=st(CATH | {"3MA": "c", "PS151": "c", "1ES": "m", "2ES": "m", "MAN": "m", "3CO": "m"}),
      note="The Armenian canon grew over centuries and was never fixed by one council. The 1805 Zohrab Bible prints the deuterocanonical books; some manuscripts and canon lists also include 4 Ezra, the Prayer of Manasseh, the Testaments of the Twelve Patriarchs, and 3 Corinthians in the New Testament. No Armenian Bible is available in the online library yet.",
      sources=["arm", "dc"]),
 dict(id="syriac", group="Oriental Orthodox", name="Syriac Orthodox", also="and the Assyrian Church of the East, which shares the Peshitta",
      psalms="heb", bibles=[], status=st(CATH | {"TOB": "m", "3MA": "m", "4MA": "m", "2ES": "m", "2BA": "m", "PS151": "c"}),
      note="Reads the Syriac Peshitta. Its 6th-century Codex Ambrosianus also contains 3–4 Maccabees, 4 Ezra, 2 Baruch and Josephus' Jewish War book 7; Tobit entered later. Syriac Psalters add Psalms 151–155. The Peshitta New Testament originally had 22 books, without 2 Peter, 2–3 John, Jude and Revelation. No Syriac Bible is available in the online library yet.",
      sources=["brit", "dc"]),
 dict(id="catholic", group="For comparison", name="Roman Catholic", also="", psalms="heb", bibles=[], status=st(CATH),
      note="The Council of Trent (1546) fixed a 73-book Bible: 46 Old Testament books including seven deuterocanonical books and the additions to Esther and Daniel.", sources=["dc"]),
 dict(id="protestant", group="For comparison", name="Protestant", also="", psalms="heb", bibles=[], status=st({}),
      note="Follows the 39-book Hebrew canon for the Old Testament. Luther, the Anglican and early Reformed Bibles printed the extra books in a separate 'Apocrypha' section between the Testaments, as useful but not Scripture.", sources=["dc"]),
]
out = {
 "intro": "Every church shares the books of the Hebrew Bible and the 27 books of the New Testament. They differ over the Jewish books that were in the Greek Septuagint but not in the Hebrew canon, and over a few others preserved by individual churches. This table shows each church's position, with the sources behind it.",
 "statuses": {"c": ["Part of its Bible", "#2e7d32"], "r": ["Read in church (anagignoskomena)", "#558b2f"], "n": ["Printed and read; labelled non-canonical", "#9e9d24"],
              "a": ["Appendix", "#8d6e63"], "m": ["In historic editions or manuscripts", "#90a4ae"], "-": ["Not included", "transparent"]},
 "psalmTable": [["1–8", "1–8"], ["9", "9–10"], ["10–112", "11–113"], ["113", "114–115"], ["114–115", "116"], ["116–145", "117–146"], ["146–147", "147"], ["148–150", "148–150"]],
 "books": [dict(id=b[0], name=b[1], aka=b[2], what=b[3], written=b[4], en=b[5], gr=b[6], wiki=W + b[7]) for b in books],
 "churches": churches, "sources": SRC,
}
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site", "canons.json")
json.dump(out, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("wrote", p, len(books), "books,", len(churches), "churches")
