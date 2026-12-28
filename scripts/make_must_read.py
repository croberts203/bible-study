#!/usr/bin/env python3
"""Writes site/must-read.json: every historian and author the site cites, grouped by subject.
Edit the lists below (author, role, [(title, publisher, year, note, url-or-None, co-authors-or-None)])."""
import json, os

FEATURED = {
 "id": "nongbri", "name": "Brent Nongbri",
 "role": "Professor of History of Religions at MF Norwegian School of Theology, Religion and Society, Oslo",
 "why": "Nongbri treats the oldest Christian books as archaeological objects: where they were really found, how they were bought and sold, and how much their famous early dates depend on handwriting alone. His work is behind this site's dating notes on Papyrus 4, 64, 66 and 75.",
 "site": "https://brentnongbri.com/",
 "seeAlso": [["#/manuscripts", "Where we use his work: the oldest copies ›"]],
 "books": [
  {"title": "God's Library: The Archaeology of the Earliest Christian Manuscripts", "publisher": "Yale University Press", "year": 2018,
   "note": "Winner of the 2019 Biblical Archaeology Society award for best book on the New Testament and the 2019 DeLong Book History Prize. The best place to start."},
  {"title": "Working with Manuscripts", "authors": "Liv Ingeborg Lied and Brent Nongbri", "publisher": "Yale University Press", "year": 2025,
   "note": "A practical guide to studying the manuscripts themselves."},
  {"title": "Before Religion: A History of a Modern Concept", "publisher": "Yale University Press", "year": 2013,
   "note": "How the idea of 'religion' as a separate part of life is modern — and what that means for reading ancient texts."},
  {"title": "The Limits of Palaeographic Dating of Literary Papyri: Some Observations on the Date and Provenance of P.Bodmer II (P66)", "publisher": "Museum Helveticum 71", "year": 2014,
   "note": "Article — free PDF from the author.", "url": "https://brentnongbri.com/wp-content/uploads/2026/12/nongbri-pbodmer-2-mh-2014.pdf"},
  {"title": "Reconsidering the Place of Papyrus Bodmer XIV–XV (P75) in the Textual Criticism of the New Testament", "publisher": "Journal of Biblical Literature 135", "year": 2016,
   "note": "Article — free PDF from the author.", "url": "https://brentnongbri.com/wp-content/uploads/2020/01/nongbri-pbodmer-xiv-xv-jbl-2016-offprint.pdf"},
 ]}

def B(title, publisher, year, note="", url=None, authors=None):
    d = {"title": title, "publisher": publisher, "year": year}
    if note: d["note"] = note
    if url: d["url"] = url
    if authors: d["authors"] = authors
    return d

GROUPS = [
 ("Manuscripts and the text of the Bible", [
  ("Emanuel Tov", "Hebrew University of Jerusalem", [
    B("Textual Criticism of the Hebrew Bible", "Fortress Press", 2012, "Third edition. The standard guide to how the Hebrew text came down to us — and how numbers and words were miscopied."),
    B("The Text-Critical Use of the Septuagint in Biblical Research", "Eisenbrauns", 2015, "Third edition. How the Greek translation helps recover older Hebrew readings."),
    B("The Greek Minor Prophets Scroll from Naḥal Ḥever (8ḤevXIIgr)", "Clarendon Press", 1990, "Discoveries in the Judaean Desert VIII — the official edition of the scroll.")]),
  ("Ernst Würthwein", "University of Marburg", [B("The Text of the Old Testament", "Eerdmans", 2014, "Third edition, revised by Alexander Fischer. Introduction to the Hebrew manuscripts and versions.")]),
  ("Bruce M. Metzger", "Princeton Theological Seminary", [
    B("The Text of the New Testament: Its Transmission, Corruption, and Restoration", "Oxford University Press", 2005, "Fourth edition, with Bart D. Ehrman. The classic handbook.", authors="Bruce M. Metzger and Bart D. Ehrman"),
    B("The Bible in Translation: Ancient and English Versions", "Baker Academic", 2001, "A short history of Bible translation.")]),
  ("Kurt Aland and Barbara Aland", "Institute for New Testament Textual Research, Münster", [
    B("The Text of the New Testament", "Eerdmans", 1989, "Second edition. Introduction to the critical editions and the manuscripts, by the editors of the Nestle-Aland text.", authors="Kurt Aland and Barbara Aland"),
    B("Synopsis of the Four Gospels", "German Bible Society", None, "The four Gospels printed side by side.", authors="Kurt Aland (ed.)")]),
  ("Philip W. Comfort and David P. Barrett", "", [B("The Text of the Earliest New Testament Greek Manuscripts", "Tyndale House", 2001, "Transcriptions of the early papyri; its early dates are challenged by Nongbri.", authors="Philip W. Comfort and David P. Barrett")]),
  ("Larry W. Hurtado", "University of Edinburgh", [
    B("The Earliest Christian Artifacts: Manuscripts and Christian Origins", "Eerdmans", 2006, "What the physical features of early manuscripts reveal."),
    B("Lord Jesus Christ: Devotion to Jesus in Earliest Christianity", "Eerdmans", 2003, "How early Christians came to worship Jesus.")]),
  ("Roger S. Bagnall", "New York University", [B("Early Christian Books in Egypt", "Princeton University Press", 2009, "A short, sharp look at how early Christian papyri are dated.")]),
  ("D. C. Parker", "University of Birmingham", [B("Codex Sinaiticus: The Story of the World's Oldest Bible", "British Library", 2010, "The great 4th-century Bible and how it was found.")]),
  ("C. H. Roberts", "University of Oxford", [B("An Unpublished Fragment of the Fourth Gospel in the John Rylands Library", "Manchester University Press", 1935, "The first publication of Papyrus 52.")]),
  ("W. Andrew Smith", "", [B("A Study of the Gospels in Codex Alexandrinus", "Brill", 2014, "The 5th-century Codex Alexandrinus.")]),
  ("Hayim Tawil and Bernard Schneider", "", [B("Crown of Aleppo: The Mystery of the Oldest Hebrew Bible Codex", "Jewish Publication Society", 2010, "History of the Aleppo Codex.", authors="Hayim Tawil and Bernard Schneider")]),
  ("Matti Friedman", "Journalist", [B("The Aleppo Codex", "Algonquin Books", 2012, "The story of how much of the codex went missing.")]),
  ("David Noel Freedman", "University of Michigan; UC San Diego", [B("The Leningrad Codex: A Facsimile Edition", "Eerdmans", 1998, "Photographs of the oldest complete Hebrew Bible.", authors="David Noel Freedman et al. (eds.)")]),
  ("Bart D. Ehrman", "University of North Carolina at Chapel Hill", [
    B("Misquoting Jesus: The Story Behind Who Changed the Bible and Why", "HarperSanFrancisco", 2005, "Popular introduction to how the New Testament text changed."),
    B("Jesus, Interrupted", "HarperOne", 2009, "Popular summary of the differences between the Gospels."),
    B("How Jesus Became God", "HarperOne", 2014, "How belief in Jesus' divinity developed.")]),
 ]),
 ("The Septuagint", [
  ("Timothy Michael Law", "", [
    B("When God Spoke Greek: The Septuagint and the Making of the Christian Bible", "Oxford University Press", 2013, "Readable history of the Greek Bible the New Testament writers used."),
    B("The Oxford Handbook of the Septuagint", "Oxford University Press", 2021, "Reference work, edited with Alison G. Salvesen.", authors="Alison G. Salvesen and Timothy Michael Law (eds.)")]),
  ("Jennifer M. Dines", "", [B("The Septuagint", "T&T Clark", 2004, "Compact introduction.")]),
  ("Albert Pietersma and Benjamin G. Wright (eds.)", "", [B("A New English Translation of the Septuagint (NETS)", "Oxford University Press", 2007, "English translation of the Greek Old Testament — free PDFs of each book.", url="https://ccat.sas.upenn.edu/nets/edition/", authors="Albert Pietersma and Benjamin G. Wright (eds.)")]),
 ]),
 ("Archaeology, inscriptions and the ancient Near East", [
  ("Israel Finkelstein and Neil Asher Silberman", "Tel Aviv University", [B("The Bible Unearthed: Archaeology's New Vision of Ancient Israel and the Origin of Its Sacred Texts", "Free Press", 2001, "The critical archaeological view.", authors="Israel Finkelstein and Neil Asher Silberman")]),
  ("Kenneth A. Kitchen", "University of Liverpool", [
    B("On the Reliability of the Old Testament", "Eerdmans", 2003, "A conservative case from ancient Near Eastern evidence — read alongside Finkelstein."),
    B("The Third Intermediate Period in Egypt (1100–650 BC)", "Aris & Phillips", 1996, "Third edition; the chronology behind Shishak's campaign.")]),
  ("Lester L. Grabbe", "University of Hull", [B("Ancient Israel: What Do We Know and How Do We Know It?", "T&T Clark", 2017, "Second edition; a careful survey of the evidence.")]),
  ("William W. Hallo and K. Lawson Younger (eds.)", "", [B("The Context of Scripture", "Brill", 1997, "Four volumes (1997–2017) of translated inscriptions and texts.", authors="William W. Hallo and K. Lawson Younger (eds.)")]),
  ("James B. Pritchard (ed.)", "University of Pennsylvania", [B("Ancient Near Eastern Texts Relating to the Old Testament", "Princeton University Press", 1969, "Third edition; the classic collection of translations.")]),
  ("Martha T. Roth", "University of Chicago", [B("Law Collections from Mesopotamia and Asia Minor", "Scholars Press", 1997, "Hammurabi and other law codes to compare with the Bible.")]),
  ("Raymond Westbrook (ed.)", "Johns Hopkins University", [B("A History of Ancient Near Eastern Law", "Brill", 2003, "Reference work on ancient law.")]),
  ("Andrew George", "SOAS, University of London", [B("The Babylonian Gilgamesh Epic", "Oxford University Press", 2003, "Critical edition of Gilgamesh, including the flood story.")]),
  ("W. G. Lambert and A. R. Millard", "", [B("Atra-ḫasīs: The Babylonian Story of the Flood", "Clarendon Press", 1969, "The Babylonian flood story.", authors="W. G. Lambert and A. R. Millard")]),
  ("J. Hoftijzer and G. van der Kooij", "", [B("Aramaic Texts from Deir ʿAlla", "Brill", 1976, "The Balaam inscription.", authors="J. Hoftijzer and G. van der Kooij")]),
  ("Andrew Dearman (ed.)", "", [B("Studies in the Mesha Inscription and Moab", "Scholars Press", 1989, "The Mesha Stele.")]),
  ("Avraham Biran and Joseph Naveh", "", [B("An Aramaic Stele Fragment from Tel Dan", "Israel Exploration Journal 43", 1993, "Article — first publication of the 'House of David' inscription.", authors="Avraham Biran and Joseph Naveh")]),
  ("George Athas", "", [B("The Tel Dan Inscription: A Reappraisal and a New Interpretation", "Sheffield Academic Press", 2003, "")]),
  ("Hayim Tadmor and Shigeo Yamada", "", [B("The Royal Inscriptions of Tiglath-pileser III", "Eisenbrauns", 2011, "RINAP 1.", authors="Hayim Tadmor and Shigeo Yamada")]),
  ("David Ussishkin", "Tel Aviv University", [B("The Conquest of Lachish by Sennacherib", "Tel Aviv University", 1982, "The Lachish reliefs and the excavated city.")]),
  ("Ronny Reich and Eli Shukron", "", [B("The Date of the Siloam Tunnel Reconsidered", "Tel Aviv 38", 2011, "Article.", authors="Ronny Reich and Eli Shukron")]),
  ("A. Kirk Grayson", "University of Toronto", [B("Assyrian and Babylonian Chronicles", "Eisenbrauns", 2000, "First published 1975.")]),
  ("Harry Torczyner", "", [B("Lachish I: The Lachish Letters", "Oxford University Press", 1938, "")]),
  ("Ernst F. Weidner", "", [B("Jojachin, König von Juda, in babylonischen Keilschrifttexten", "Mélanges syriens offerts à René Dussaud II", 1939, "Article — the Jehoiachin ration tablets.")]),
  ("Irving Finkel (ed.)", "British Museum", [B("The Cyrus Cylinder: The Great Persian Edict from Babylon", "I.B. Tauris", 2013, "")]),
  ("Bezalel Porten", "Hebrew University of Jerusalem", [B("The Elephantine Papyri in English", "Brill", 1996, "")]),
  ("A. E. Cowley", "", [B("Aramaic Papyri of the Fifth Century B.C.", "Oxford University Press", 1923, "")]),
  ("Gabriel Barkay et al.", "", [B("The Amulets from Ketef Hinnom: A New Edition and Evaluation", "BASOR 334", 2004, "Article — the oldest biblical text, the priestly blessing on silver amulets.", authors="Gabriel Barkay et al.")]),
 ]),
 ("The Hebrew Bible: history, beliefs and difficult texts", [
  ("John J. Collins", "Yale Divinity School", [
    B("Introduction to the Hebrew Bible", "Fortress Press", 2004, "Mainstream scholarly introduction, book by book (later editions)."),
    B("Daniel", "Fortress Press", 1993, "Hermeneia commentary."),
    B("The Scepter and the Star", "Eerdmans", 2010, "Second edition; messiahs in the Dead Sea Scrolls and early Judaism.")]),
  ("Mark S. Smith", "Princeton Theological Seminary", [B("The Early History of God: Yahweh and the Other Deities in Ancient Israel", "Eerdmans", 2002, "Second edition; how belief in one God developed.")]),
  ("John Barton", "University of Oxford", [B("A History of the Bible: The Book and Its Faiths", "Viking", 2019, "")]),
  ("Sara Japhet", "Hebrew University of Jerusalem", [B("I & II Chronicles: A Commentary", "Westminster John Knox", 1993, "How Chronicles reworks Samuel–Kings.")]),
  ("Jon D. Levenson", "Harvard University", [
    B("The Death and Resurrection of the Beloved Son", "Yale University Press", 1993, ""),
    B("Resurrection and the Restoration of Israel", "Yale University Press", 2006, "")]),
  ("Francesca Stavrakopoulou", "University of Exeter", [B("King Manasseh and Child Sacrifice", "de Gruyter", 2004, "")]),
  ("Susan Niditch", "Amherst College", [B("War in the Hebrew Bible: A Study in the Ethics of Violence", "Oxford University Press", 1993, "")]),
  ("Phyllis Trible", "Union Theological Seminary", [B("Texts of Terror: Literary-Feminist Readings of Biblical Narratives", "Fortress Press", 1984, "")]),
  ("Susanne Scholz", "Southern Methodist University", [B("Sacred Witness: Rape in the Hebrew Bible", "Fortress Press", 2010, "")]),
  ("Thomas Römer", "Collège de France", [B("Dark God: Cruelty, Sex, and Violence in the Old Testament", "Paulist Press", 2013, "")]),
  ("Carol Meyers", "Duke University", [B("Rediscovering Eve: Ancient Israelite Women in Context", "Oxford University Press", 2013, "")]),
  ("Hector Avalos", "Iowa State University", [B("Fighting Words: The Origins of Religious Violence", "Prometheus Books", 2005, "")]),
  ("Gregory C. Chirichigno", "", [B("Debt-Slavery in Israel and the Ancient Near East", "Sheffield Academic Press", 1993, "")]),
  ("Alan F. Segal", "Barnard College", [B("Life After Death: A History of the Afterlife in Western Religion", "Doubleday", 2004, "")]),
  ("Michael E. Stone", "Hebrew University of Jerusalem", [B("Armenian Canon Lists", "Harvard Theological Review", 1973, "Articles (1973–2001) on the Armenian Bible's books.", url="https://www.bombaxo.com/?p=2120")]),
 ]),
 ("Jesus, Paul and the New Testament", [
  ("E. P. Sanders", "Duke University", [
    B("The Historical Figure of Jesus", "Penguin", 1993, "Jesus as a Jew of his time."),
    B("Paul and Palestinian Judaism", "Fortress Press", 1977, "The book that changed how scholars read Paul."),
    B("Studying the Synoptic Gospels", "SCM Press", 1989, "With Margaret Davies.", authors="E. P. Sanders and Margaret Davies")]),
  ("Paula Fredriksen", "Boston University; Hebrew University of Jerusalem", [B("Paul: The Pagans' Apostle", "Yale University Press", 2017, "Paul within first-century Judaism.")]),
  ("Amy-Jill Levine and Marc Zvi Brettler", "Vanderbilt University; Duke University", [
    B("The Jewish Annotated New Testament", "Oxford University Press", 2017, "Second edition; Jewish scholars annotate the New Testament.", authors="Amy-Jill Levine and Marc Zvi Brettler (eds.)"),
    B("The Bible With and Without Jesus", "HarperOne", 2020, "How Jews and Christians read the same passages differently.", authors="Amy-Jill Levine and Marc Zvi Brettler")]),
  ("Raymond E. Brown", "Union Theological Seminary", [
    B("An Introduction to the New Testament", "Doubleday", 1997, "Balanced, detailed, from a Catholic scholar."),
    B("The Birth of the Messiah", "Doubleday", 1993, "Updated edition; includes the census of Quirinius.")]),
  ("John P. Meier", "University of Notre Dame", [B("A Marginal Jew: Rethinking the Historical Jesus, vol. 1", "Doubleday", 1991, "Josephus and Tacitus on Jesus.")]),
  ("Richard Bauckham", "University of St Andrews", [B("Jesus and the Eyewitnesses: The Gospels as Eyewitness Testimony", "Eerdmans", 2006, "The case for eyewitness sources behind the Gospels.")]),
  ("Richard B. Hays", "Duke Divinity School", [B("Echoes of Scripture in the Gospels", "Baylor University Press", 2016, "")]),
  ("Steve Moyise", "University of Chichester", [B("The Old Testament in the New: An Introduction", "Bloomsbury", 2015, "Second edition.")]),
  ("Matthew V. Novenson", "University of Edinburgh", [B("The Grammar of Messianism", "Oxford University Press", 2017, "")]),
  ("Robert E. Van Voorst", "Western Theological Seminary", [B("Jesus Outside the New Testament", "Eerdmans", 2000, "")]),
  ("Joan E. Taylor", "King's College London", [B("The Immerser: John the Baptist within Second Temple Judaism", "Eerdmans", 1997, "")]),
  ("Helen K. Bond", "University of Edinburgh", [
    B("Pontius Pilate in History and Interpretation", "Cambridge University Press", 1998, ""),
    B("Caiaphas: Friend of Rome and Judge of Jesus?", "Westminster John Knox", 2004, "")]),
  ("Richard I. Pervo", "", [
    B("Acts", "Fortress Press", 2009, "Hermeneia commentary."),
    B("Dating Acts: Between the Evangelists and the Apologists", "Polebridge Press", 2006, "")]),
  ("Douglas A. Campbell", "Duke Divinity School", [
    B("Framing Paul: An Epistolary Biography", "Eerdmans", 2014, ""),
    B("An Anchor for Pauline Chronology: Paul's Flight from the Ethnarch of King Aretas", "Journal of Biblical Literature 121", 2002, "Article.")]),
  ("Jerome Murphy-O'Connor", "École Biblique, Jerusalem", [B("St. Paul's Corinth: Texts and Archaeology", "Liturgical Press", 2002, "Third edition.")]),
  ("John Painter", "", [B("Just James: The Brother of Jesus in History and Tradition", "University of South Carolina Press", 1997, "")]),
  ("Jennifer A. Glancy", "Le Moyne College", [B("Slavery in Early Christianity", "Oxford University Press", 2002, "")]),
 ]),
 ("Josephus, Rome and the world of the first century", [
  ("Steve Mason", "", [B("Josephus and the New Testament", "Hendrickson", 2003, "Second edition.")]),
  ("Martin Goodman", "University of Oxford", [B("Rome and Jerusalem: The Clash of Ancient Civilizations", "Allen Lane", 2007, "")]),
  ("Peter Richardson", "University of Toronto", [B("Herod: King of the Jews and Friend of the Romans", "University of South Carolina Press", 1996, "")]),
  ("Daniel R. Schwartz", "Hebrew University of Jerusalem", [B("Agrippa I: The Last King of Judaea", "Mohr Siebeck", 1990, "")]),
  ("Leonard Victor Rutgers", "Utrecht University", [B("Roman Policy towards the Jews: Expulsions from the City of Rome", "Classical Antiquity 13", 1994, "Article.")]),
  ("Brent D. Shaw", "Princeton University", [B("The Myth of the Neronian Persecution", "Journal of Roman Studies 105", 2015, "Article — and the replies to it.")]),
 ]),
 ("The Dead Sea Scrolls", [
  ("James C. VanderKam", "University of Notre Dame", [
    B("The Dead Sea Scrolls Today", "Eerdmans", 1994, "The clearest introduction (revised 2010)."),
    B("The Meaning of the Dead Sea Scrolls", "HarperCollins", 2002, "With Peter Flint.", authors="James C. VanderKam and Peter Flint")]),
  ("Geza Vermes", "University of Oxford", [B("The Complete Dead Sea Scrolls in English", "Penguin", 1997, "The scrolls themselves, translated.")]),
  ("Martin Abegg, Peter Flint and Eugene Ulrich", "", [B("The Dead Sea Scrolls Bible", "HarperCollins", 1999, "The biblical scrolls translated into English.", authors="Martin Abegg, Peter Flint and Eugene Ulrich")]),
  ("Peter W. Flint", "Trinity Western University", [B("The Dead Sea Psalms Scrolls and the Book of Psalms", "Brill", 1997, "")]),
  ("James A. Sanders", "Claremont School of Theology", [B("The Psalms Scroll of Qumrân Cave 11 (11QPsa)", "Clarendon Press", 1965, "Discoveries in the Judaean Desert IV — includes Psalm 151.")]),
 ]),
 ("Bible translation", [
  ("David Daniell", "University College London", [B("The Bible in English: Its History and Influence", "Yale University Press", 2003, "")]),
  ("Gordon D. Fee and Mark L. Strauss", "", [B("How to Choose a Translation for All Its Worth", "Zondervan", 2007, "", authors="Gordon D. Fee and Mark L. Strauss")]),
  ("Leland Ryken", "Wheaton College", [B("The Word of God in English", "Crossway", 2002, "The case for word-for-word translation.")]),
  ("Eugene A. Nida and Charles R. Taber", "", [B("The Theory and Practice of Translation", "Brill", 1969, "The case for meaning-based translation.", authors="Eugene A. Nida and Charles R. Taber")]),
  ("Jason BeDuhn", "Northern Arizona University", [B("Truth in Translation: Accuracy and Bias in English Translations of the New Testament", "University Press of America", 2003, "")]),
 ]),
]

out = {"intro": "Every historian and scholar this site draws on — the books behind it, grouped by subject. Book links open a library catalogue search (WorldCat) so you can borrow a copy near you. Amazon links are paid links.",
       "featured": FEATURED,
       "groups": [{"title": t, "authors": [{"name": n, **({"role": r} if r else {}), "books": bs} for n, r, bs in authors]} for t, authors in GROUPS]}
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
json.dump(out, open(os.path.join(root, "site", "must-read.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
na = sum(len(g["authors"]) for g in out["groups"]) + 1; nb = sum(len(a["books"]) for g in out["groups"] for a in g["authors"]) + len(FEATURED["books"])
print(f"must-read: {na} authors, {nb} works in {len(out['groups'])} groups")
