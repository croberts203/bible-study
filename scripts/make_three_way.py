"""Hebrew Bible vs New Testament vs Quran: one plain table of where the two later books differ from the Hebrew Bible.

Writes site/hebrew-bible-nt-quran.html in the Bible site, and the same page into the Quran site when that repo sits next to it
(../quran-study/site/), so both sites show one identical, sourced comparison.
Each row: what the Hebrew Bible says (the baseline), then the New Testament and the Quran, each marked
SAME / PARTLY / DIFFERENT / NOT ADDRESSED against the Hebrew Bible.
"""
import html, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BIBLE = "https://biblestruth.com/app/#/read/"
QURAN = "https://quransources.com/app/#/read/"

# verdicts against the Hebrew Bible
S, P, D, N, M = "same", "partly", "differs", "silent", "none"

ROWS = [
 # ---- God ----
 ("God", "Is God one?",
  "One God, and only one (the Shema).", ["Deut 6:4", "Isa 45:5"],
  (D, "One God, but Jesus is also called God, and Father, Son and Holy Spirit are named together. The Trinity was defined later, at Nicaea (325) and Constantinople (381).", ["John 1:1", "Matt 28:19", "John 20:28"]),
  (S, "One God, strictly. It rejects 'three' and says God has no son and no partner.", ["112:1-4", "4:171", "5:73"])),
 ("God", "Does God have a son?",
  "'Son of God' is a title for Israel, the king and angels. It never means a divine being equal to God.", ["Exod 4:22", "Ps 2:7", "Job 1:6"],
  (D, "Jesus is the one and only Son of God, who existed before creation.", ["John 3:16", "John 1:14", "Col 1:15-17"]),
  (D, "God has no son at all; saying so is a grave error. It also rejects Jews and Christians calling themselves God's children.", ["19:35", "19:88-92", "5:18"])),
 ("God", "Did God rest on the seventh day?",
  "Yes: God finished creation and rested on the seventh day, and was refreshed.", ["Gen 2:2-3", "Exod 31:17"],
  (S, "Accepts that God rested on the seventh day.", ["Heb 4:4"]),
  (D, "God created in six days and 'no weariness touched us': it denies that God needed rest.", ["50:38", "2:255"])),
 ("God", "Are humans made in God's image?",
  "Yes: male and female are made in the image of God.", ["Gen 1:27", "Gen 9:6"],
  (S, "Yes, and Jesus is 'the image of the invisible God'.", ["Jas 3:9", "Col 1:15"]),
  (P, "It never says so. It says 'nothing is like Him'. A hadith says God made Adam 'in his image', which Muslim scholars read in different ways.", ["42:11", "112:4"])),
 # ---- Messiah and Jesus ----
 ("Messiah and Jesus", "Who is the Messiah?",
  "A future human king from David's family who will rule Israel, gather the exiles and bring peace. He does not die for sins.", ["Jer 23:5-6", "Isa 11:1-12", "Ezek 37:24-28"],
  (D, "Jesus is the Messiah. He is divine, dies, rises, and will come back to finish the work.", ["Mark 8:29-31", "Acts 2:36", "Acts 1:11"]),
  (D, "Jesus is 'the Messiah' (al-Masīḥ), but only a human messenger of God, not a king of Israel and not divine.", ["3:45", "4:171", "5:75"])),
 ("Messiah and Jesus", "Is the Messiah born of a virgin?",
  "No such teaching. Isaiah 7:14 says a 'young woman' (almah) will have a son, as a sign to King Ahaz in his own time.", ["Isa 7:14"],
  (D, "Jesus is born of the virgin Mary. Matthew quotes Isaiah 7:14 from the Greek, which says 'virgin'.", ["Matt 1:18-23", "Luke 1:34-35"]),
  (D, "Jesus is born of the virgin Mary by God's command 'Be!'", ["19:16-22", "3:47"])),
 ("Messiah and Jesus", "Was Jesus crucified?",
  "Not addressed: the Hebrew Bible was finished long before Jesus. Isaiah 53's suffering servant is read by Jews as Israel.", ["Isa 53:3-5"],
  (N, "Yes: crucified, died and raised on the third day. This is the centre of the New Testament.", ["1Cor 15:3-4", "Mark 15:24-37"]),
  (N, "No: 'they did not kill him, nor crucify him, but it was made to appear so to them'; God raised him up to Himself.", ["4:157-158"])),
 ("Messiah and Jesus", "Can someone die for another person's sins?",
  "No: 'the one who sins is the one who will die'. Sins are dealt with by repentance and, for some sins, animal offerings.", ["Ezek 18:20", "Deut 24:16", "Lev 4:27-31"],
  (D, "Yes: Jesus' death pays for the sins of the world once for all.", ["Rom 3:25", "Heb 10:10", "1John 2:2"]),
  (S, "No: 'no bearer of burdens bears another's burden'. Forgiveness comes by repentance to God.", ["6:164", "35:18", "39:53"])),
 ("Messiah and Jesus", "Is everyone born with Adam's sin?",
  "No such teaching. Adam and Eve's disobedience brings pain, toil and death, but not inherited guilt.", ["Gen 3:16-19", "Ezek 18:20"],
  (D, "Sin and death came to all people through one man, Adam (the basis of 'original sin').", ["Rom 5:12-19", "1Cor 15:22"]),
  (S, "No: Adam repented and God forgave him. Everyone answers only for their own deeds.", ["2:37", "20:122", "53:38"])),
 ("Messiah and Jesus", "Will Jesus return?",
  "Not addressed (it does not name Jesus).", [],
  (N, "Yes: Jesus will come back in glory to judge the living and the dead.", ["Acts 1:11", "Matt 24:30", "1Thess 4:16"]),
  (N, "Hinted only: Jesus is 'a sign of the Hour'. The hadith collections say clearly that he will return.", ["43:61", "4:159"])),
 # ---- Law ----
 ("God's law", "Is the Law of Moses for ever?",
  "Yes: its commands are 'an everlasting covenant' and 'a statute for ever' for Israel.", ["Exod 31:16", "Lev 23:14", "Deut 29:29"],
  (D, "Mixed: Jesus says not one letter will pass away, but Paul and Hebrews say Christ ended the Law and the old covenant is obsolete.", ["Matt 5:17-18", "Rom 10:4", "Heb 8:13"]),
  (P, "The Torah came from God, but some of its laws were a punishment for Israel; Jesus made some forbidden things lawful, and the Quran now confirms and replaces it.", ["5:44", "4:160", "3:50"])),
 ("God's law", "Keep the Sabbath?",
  "Yes: the seventh day is holy, for ever, and working on it is punished by death.", ["Exod 20:8-11", "Exod 31:14-16"],
  (D, "Jesus is 'lord of the Sabbath'; Paul says no one should judge you over Sabbaths. Christians came to worship on Sunday.", ["Mark 2:27-28", "Col 2:16", "Rom 14:5"]),
  (D, "The Sabbath was laid only on the Jews, and those who broke it were punished. Muslims gather for prayer on Friday.", ["16:124", "2:65", "62:9"])),
 ("God's law", "Food laws (pork and other animals)",
  "Only certain animals may be eaten: no pork, no shellfish, no blood.", ["Lev 11:1-47", "Deut 14:3-21"],
  (D, "Jesus 'declared all foods clean'; Peter's vision allows all animals. Only food offered to idols, blood and strangled animals stay forbidden in Acts.", ["Mark 7:18-19", "Acts 10:9-16", "Acts 15:29"]),
  (P, "Pork, blood, dead animals and food offered to idols are forbidden, but many Jewish food laws are gone: they were a penalty on Israel.", ["2:173", "6:145-146", "4:160"])),
 ("God's law", "Circumcision",
  "Required: an everlasting covenant sign for every male, on the eighth day.", ["Gen 17:10-14", "Lev 12:3"],
  (D, "Not required for non-Jewish believers; Paul says it counts for nothing.", ["Acts 15:1-29", "Gal 5:2-6", "1Cor 7:19"]),
  (M, "Not mentioned at all. Muslims practise it from the prophet's example (hadith), not from the Quran.", [])),
 ("God's law", "An eye for an eye",
  "Yes: life for life, eye for eye, tooth for tooth.", ["Exod 21:23-25", "Lev 24:19-20"],
  (D, "Jesus overturns it: 'do not resist an evildoer'; turn the other cheek.", ["Matt 5:38-39"]),
  (P, "Repeats the Torah's law of equal retaliation, but adds that forgiving it is better.", ["5:45", "2:178"])),
 ("God's law", "Divorce and remarriage",
  "A man may divorce his wife. He may never take her back after she has married someone else.", ["Deut 24:1-4"],
  (D, "Divorce and remarriage is adultery (Matthew allows one exception, for sexual immorality).", ["Mark 10:11-12", "Matt 19:9"]),
  (D, "Divorce is allowed. After a third divorce a man may remarry his ex-wife only after she has married another man: the opposite of Deuteronomy.", ["2:229-230", "65:1"])),
 ("God's law", "How many wives?",
  "No limit: Jacob, David and Solomon have many wives; the Law regulates it.", ["Deut 21:15", "2Sam 5:13", "1Kgs 11:3"],
  (D, "One wife: 'the two shall become one flesh'; church leaders must be 'the husband of one wife'.", ["Mark 10:6-8", "1Tim 3:2"]),
  (P, "Up to four, only if a man can treat them fairly.", ["4:3", "4:129"])),
 ("God's law", "Lending at interest",
  "Not to a fellow Israelite, but allowed from a foreigner.", ["Deut 23:19-20", "Exod 22:25"],
  (P, "Lend without expecting anything back; a parable assumes interest from bankers.", ["Luke 6:35", "Matt 25:27"]),
  (D, "Interest (ribā) is forbidden to everyone, with no exception for outsiders.", ["2:275-279", "3:130"])),
 ("God's law", "Wine",
  "Allowed and praised ('wine that gladdens the heart'); priests on duty and Nazirites abstain.", ["Ps 104:15", "Lev 10:9", "Num 6:3"],
  (S, "Allowed: Jesus turns water into wine and uses it at the Last Supper; drunkenness is condemned.", ["John 2:1-11", "Mark 14:23-25", "Eph 5:18"]),
  (D, "Forbidden in this life (after earlier, milder verses), though paradise has rivers of wine.", ["5:90-91", "2:219", "47:15"])),
 ("God's law", "Do daughters inherit?",
  "Only when there are no sons.", ["Num 27:8"],
  (M, "No inheritance law.", []),
  (D, "Yes, always: a daughter receives half a son's share.", ["4:11"])),
 # ---- People and stories ----
 ("Stories", "Which son did Abraham offer?",
  "Isaac, 'your only son, whom you love'.", ["Gen 22:2"],
  (S, "Isaac.", ["Heb 11:17-18", "Jas 2:21"]),
  (P, "The son is not named. Early Muslim scholars were split; most later ones say Ishmael.", ["37:100-113"])),
 ("Stories", "Did Abraham build the Kaaba in Mecca?",
  "No: Abraham lives in Canaan and the Negev; Mecca is never mentioned.", ["Gen 12:5-9", "Gen 21:33"],
  (M, "Not mentioned.", []),
  (D, "Yes: Abraham and Ishmael raised the foundations of the House.", ["2:125-127", "3:96-97", "22:26"])),
 ("Stories", "Ishmael",
  "Blessed, but 'a wild donkey of a man'; God's covenant goes through Isaac, not Ishmael.", ["Gen 16:12", "Gen 17:20-21"],
  (S, "Paul uses Hagar and Ishmael as a picture of slavery under the Law.", ["Gal 4:22-31"]),
  (D, "A prophet and messenger, 'true to his promise'.", ["19:54-55", "2:136"])),
 ("Stories", "Who made the golden calf?",
  "Aaron made it.", ["Exod 32:1-6", "Exod 32:21-24"],
  (S, "'They made a calf'; the story is retold without excusing Aaron.", ["Acts 7:40-41"]),
  (D, "A man called al-Sāmirī made it; Aaron tried to stop the people.", ["20:85-94", "7:150"])),
 ("Stories", "Was all of Noah's family saved?",
  "Yes: Noah, his wife, his three sons and their wives.", ["Gen 7:7", "Gen 7:13"],
  (S, "Yes: eight people were saved.", ["1Pet 3:20", "2Pet 2:5"]),
  (D, "No: one of Noah's sons refused to board and drowned; Noah's wife was also unfaithful.", ["11:42-46", "66:10"])),
 ("Stories", "Who adopted baby Moses?",
  "Pharaoh's daughter.", ["Exod 2:5-10"],
  (S, "Pharaoh's daughter.", ["Acts 7:21", "Heb 11:24"]),
  (D, "Pharaoh's wife.", ["28:8-9"])),
 ("Stories", "Pharaoh at the sea",
  "Pharaoh's army drowns; Pharaoh is 'overthrown' with it. He never repents.", ["Exod 14:28", "Ps 136:15"],
  (S, "Retold briefly: the Egyptians drowned.", ["Heb 11:29"]),
  (D, "Pharaoh declares faith as he drowns, too late, and his body is kept as a sign.", ["10:90-92"])),
 ("Stories", "Solomon",
  "In old age his wives turned his heart to other gods.", ["1Kgs 11:4-10"],
  (M, "Mentions his wisdom and glory, but not his idolatry.", ["Matt 6:29", "Matt 12:42"]),
  (D, "A prophet who never disbelieved; it was the devils who taught magic, not Solomon.", ["2:102", "27:15-44", "38:30"])),
 ("Stories", "Do prophets sin?",
  "Yes, openly: Moses disobeys God, David commits adultery and murder, Aaron makes the calf.", ["Num 20:12", "2Sam 11:1-27"],
  (S, "Yes: David's sin is recalled; only Jesus is said to be without sin.", ["Matt 1:6", "Heb 4:15"]),
  (P, "Prophets ask forgiveness (Adam, Moses, David), but later Muslim doctrine holds them free of serious sin, and the stories of David and Solomon are told without their sins.", ["7:23", "28:16", "38:24-25"])),
 # ---- After death ----
 ("After death", "What happens after death?",
  "Most books: everyone goes down to Sheol, a shadowy place. Only Daniel (2nd century BC) clearly speaks of resurrection to everlasting life or shame.", ["Eccl 9:5-10", "Ps 6:5", "Dan 12:2"],
  (D, "Resurrection of the dead, eternal life with God, and eternal punishment in Gehenna (hell).", ["Matt 25:46", "John 5:28-29", "Rev 20:11-15"]),
  (D, "Resurrection, judgement, and a detailed paradise of gardens and a hell of fire.", ["56:1-56", "47:15", "4:56"])),
 ("After death", "Who is Satan?",
  "'The satan' (the adversary) is an accuser in God's court. The serpent in Eden is never called Satan.", ["Job 1:6-12", "Zech 3:1-2", "Gen 3:1"],
  (D, "Satan, the devil, is God's enemy and 'ruler of this world', and is identified with the serpent.", ["John 12:31", "2Cor 4:4", "Rev 12:9"]),
  (D, "Iblīs, who refused to bow to Adam, became the tempter of humanity.", ["2:34", "7:11-18", "18:50"])),
 ("Scripture", "What is 'the Gospel'?",
  "Not addressed.", [],
  (N, "The good news about Jesus; four Gospels written by his followers decades after his death.", ["Mark 1:1", "Luke 1:1-4"]),
  (N, "The Injīl, a book God gave to Jesus, as the Torah was given to Moses.", ["5:46-47", "57:27"])),
 ("Scripture", "A chosen people?",
  "Israel is God's chosen people for ever.", ["Deut 7:6-8", "Jer 31:35-37"],
  (P, "Believers in Jesus, Jews and non-Jews, become 'the Israel of God'; Paul still says Israel is beloved.", ["Gal 6:16", "1Pet 2:9", "Rom 11:28-29"]),
  (P, "God favoured the Children of Israel over the worlds, but the favour depends on faithfulness; the true heirs of Abraham are those who follow him.", ["2:47", "2:124", "3:68"])),
]

SOURCES = [
    ("Gabriel Said Reynolds", "The Qur'an and the Bible: Text and Commentary", "Yale University Press, 2018"),
    ("Sidney H. Griffith", "The Bible in Arabic: The Scriptures of the 'People of the Book' in the Language of Islam", "Princeton University Press, 2013"),
    ("John J. Collins", "Introduction to the Hebrew Bible", "Fortress Press, 3rd ed. 2018"),
    ("Michael D. Coogan", "The Old Testament: A Historical and Literary Introduction", "Oxford University Press, 4th ed. 2017"),
    ("Bart D. Ehrman", "The New Testament: A Historical Introduction to the Early Christian Writings", "Oxford University Press, 7th ed. 2019"),
    ("Paula Fredriksen", "When Christians Were Jews", "Yale University Press, 2018"),
    ("Jon D. Levenson", "Resurrection and the Restoration of Israel", "Yale University Press, 2006"),
]

LABEL = {S: ("✔", "SAME as the Hebrew Bible"), P: ("≈", "PARTLY the same"), D: ("✘", "DIFFERENT from the Hebrew Bible"), N: ("—", "Hebrew Bible silent"), M: ("○", "Not mentioned")}
BOOKS = set("Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev".split())
NAMES = {"Gen": "Genesis", "Exod": "Exodus", "Lev": "Leviticus", "Num": "Numbers", "Deut": "Deuteronomy", "Isa": "Isaiah", "Jer": "Jeremiah", "Ezek": "Ezekiel",
         "Ps": "Psalm", "Eccl": "Ecclesiastes", "Dan": "Daniel", "Zech": "Zechariah", "2Sam": "2 Samuel", "1Kgs": "1 Kings", "Matt": "Matthew", "Rom": "Romans",
         "1Cor": "1 Corinthians", "2Cor": "2 Corinthians", "Gal": "Galatians", "Col": "Colossians", "Heb": "Hebrews", "Jas": "James", "1Pet": "1 Peter", "2Pet": "2 Peter",
         "1John": "1 John", "1Thess": "1 Thessalonians", "1Tim": "1 Timothy", "Eph": "Ephesians", "Rev": "Revelation"}

def bref(r):
    b, cv = r.split(" ")
    assert b in BOOKS, r
    c, v = cv.split(":"); v1 = v.split("-")[0]
    return f'<a href="{BIBLE}{b}/{c}/{v1}" target="_blank" rel="noopener">{NAMES.get(b, b)} {cv}</a>'

def qref(r):
    s, v = r.split(":"); v1 = v.split("-")[0]
    assert 1 <= int(s) <= 114, r
    return f'<a href="{QURAN}{s}/{v1}" target="_blank" rel="noopener">Quran {r}</a>'

def refs(lst, f):
    return ('<div class="refs">' + " · ".join(f(r) for r in lst) + "</div>") if lst else ""

def cell(v, text, lst, f, who):
    icon, lab = LABEL[v]
    return (f'<td class="v-{v}" data-label="{who}"><span class="tag t-{v}">{icon} {lab}</span>'
            f'<p>{html.escape(text)}</p>{refs(lst, f)}</td>')

ORDER = "Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal".split()
FULL = {"Gen": "Genesis", "Exod": "Exodus", "Lev": "Leviticus", "Num": "Numbers", "Deut": "Deuteronomy", "2Sam": "2 Samuel", "1Kgs": "1 Kings", "Job": "Job", "Ps": "Psalms",
        "Eccl": "Ecclesiastes", "Isa": "Isaiah", "Jer": "Jeremiah", "Ezek": "Ezekiel", "Dan": "Daniel", "Zech": "Zechariah"}

# The full entries on each site, with Jewish, Christian, Muslim and academic views: (biblestruth NT-vs-Hebrew id, quransources Quran-and-Bible id)
ENTRY = {"Is God one?": ("shema", "trinity"), "Does God have a son?": (None, "son-of-god"), "Did God rest on the seventh day?": (None, "god-rests"),
 "Are humans made in God's image?": (None, "image"), "Who is the Messiah?": ("messiah-job", "messiah"), "Is the Messiah born of a virgin?": (None, "virgin-birth"),
 "Was Jesus crucified?": (None, "crucifixion"), "Can someone die for another person's sins?": ("atonement", "atonement"), "Is everyone born with Adam's sin?": (None, "original-sin"),
 "Will Jesus return?": (None, "return"), "Is the Law of Moses for ever?": ("new-covenant", None), "Keep the Sabbath?": ("sabbath", "sabbath"),
 "Food laws (pork and other animals)": ("food", "food"), "Circumcision": ("circumcision", None), "An eye for an eye": (None, "eye-for-eye"),
 "Divorce and remarriage": (None, "divorce"), "How many wives?": (None, "polygyny"), "Lending at interest": (None, "interest"), "Wine": (None, "wine"),
 "Do daughters inherit?": (None, "daughters-inherit"), "Which son did Abraham offer?": (None, "which-son"), "Did Abraham build the Kaaba in Mecca?": (None, "kaaba"),
 "Ishmael": (None, "ishmael"), "Who made the golden calf?": (None, "calf"), "Was all of Noah's family saved?": (None, "noah-family"),
 "Who adopted baby Moses?": (None, "moses-adopted"), "Pharaoh at the sea": (None, "pharaoh-drowns"), "Solomon": (None, "solomon"),
 "Do prophets sin?": (None, "sinless-prophets"), "What happens after death?": ("afterlife", "paradise"), "Who is Satan?": ("satan", None),
 "What is 'the Gospel'?": (None, "injil"), "A chosen people?": (None, "chosen")}

def entry_links(q):
    b, k = ENTRY.get(q, (None, None)); out = []
    if b: out.append(f'<a href="https://biblestruth.com/app/#/nthebrew?open={b}" target="_blank" rel="noopener">Bible Sources entry</a>')
    if k: out.append(f'<a href="https://quransources.com/app/#/t/quranbible?q={k}" target="_blank" rel="noopener">Quran Sources entry</a>')
    return ('<span class="more">Jewish, Christian, Muslim and scholars\' views: ' + " · ".join(out) + "</span>") if out else ""

def slug(q): return re.sub(r"[^a-z0-9]+", "-", q.lower()).strip("-")[:48]

def bible_pos(hbr):
    """Where a topic first appears in the Hebrew Bible, in the standard (Genesis to Malachi) order."""
    best = None
    for r in hbr:
        b, cv = r.split(" "); c, v = cv.split(":")
        k = (ORDER.index(b), int(c), int(v.split("-")[0]))
        best = k if best is None or k < best else best
    return best

def row_html(r, rid):
    cat, q, hb, hbr, nt, qu = r
    key = ("nt " if nt[0] in (D, P) else "") + ("qu " if qu[0] in (D, P) else "") + ("both" if nt[0] == D and qu[0] == D else "")
    pos = bible_pos(hbr)
    first = f'<span class="first">First in {FULL.get(ORDER[pos[0]], ORDER[pos[0]])}</span>' if hbr else '<span class="first">Not in the Hebrew Bible</span>'
    return (f'<tr data-k="{key}" id="{rid}"><th scope="row"><a class="anchor" href="#{rid}" title="Link to this topic">{html.escape(q)}</a>{first}{entry_links(q)}</th>'
            f'<td class="hb" data-label="Hebrew Bible"><span class="tag t-base">◆ Hebrew Bible</span><p>{html.escape(hb)}</p>{refs(hbr, bref)}</td>'
            + cell(nt[0], nt[1], nt[2], bref, "New Testament") + cell(qu[0], qu[1], qu[2], qref, "Quran") + "</tr>")

def page():
    nt_d = sum(1 for r in ROWS if r[4][0] in (D, P)); q_d = sum(1 for r in ROWS if r[5][0] in (D, P))
    both = sum(1 for r in ROWS if r[4][0] == D and r[5][0] == D)
    # Standard order: Genesis to Malachi, by where each topic first appears; topics the Hebrew Bible never raises come last.
    std, last = [], None
    for r in sorted(ROWS, key=lambda r: bible_pos(r[3]) or (99,)):
        pos = bible_pos(r[3]); sec = FULL.get(ORDER[pos[0]], ORDER[pos[0]]) if pos else "Not in the Hebrew Bible"
        if sec != last:
            std.append(f'<tr class="cat"><th colspan="4">{html.escape(sec)}</th></tr>'); last = sec
        std.append(row_html(r, slug(r[1])))
    bytopic, cats = [], []
    for r in ROWS:
        if r[0] not in cats:
            cats.append(r[0]); bytopic.append(f'<tr class="cat"><th colspan="4">{html.escape(r[0])}</th></tr>')
        bytopic.append(row_html(r, "t-" + slug(r[1])))
    body = "".join(std)
    body_topic = "".join(bytopic)
    src = "".join(f"<li>{html.escape(a)}, <i>{html.escape(t)}</i> ({html.escape(p)})</li>" for a, t, p in SOURCES)
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Where the New Testament and the Quran differ from the Hebrew Bible</title>
<meta name="description" content="A plain side-by-side table: {len(ROWS)} topics where the New Testament and the Quran agree with or depart from the Hebrew Bible, with every verse linked.">
<link rel="icon" href="/icon.svg">
<style>
:root{{--ink:#1d2330;--muted:#5b6478;--line:#e3ded2;--bg:#faf8f3;--card:#fff;--navy:#1f2a44;--gold:#c99a2e;
--same:#1e7a3c;--sameb:#e3f4e8;--part:#9a6200;--partb:#fff1d6;--diff:#b3261e;--diffb:#fde4e1;--sil:#5b6478;--silb:#eef0f4}}
@media (prefers-color-scheme:dark){{:root{{--ink:#e8e6e1;--muted:#a3a9b8;--line:#343a48;--bg:#14171f;--card:#1c202a;--sameb:#163524;--partb:#3a2d10;--diffb:#3d1a18;--silb:#262b36;--same:#6fd08f;--part:#f2b84b;--diff:#ff8a80;--sil:#a3a9b8}}}}
*{{box-sizing:border-box}} body{{margin:0;font:16px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:var(--ink);background:var(--bg)}}
header{{background:var(--navy);color:#fff;padding:22px 18px 26px}} header .in,main{{max-width:1180px;margin:0 auto}}
header a{{color:#fdd68c}} h1{{font:700 clamp(1.5rem,3.4vw,2.3rem)/1.2 Georgia,serif;margin:6px 0 8px}} .lead{{max-width:820px;color:#dfe4f0;margin:0}}
main{{padding:18px}} .how{{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin:0 0 16px}}
.how div{{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 12px;font-size:.92rem}}
.big{{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;margin:0 0 16px}}
.big div{{background:var(--card);border:2px solid var(--line);border-radius:12px;padding:12px 14px}} .big .n{{font-size:2rem;font-weight:800;display:block;line-height:1.1;color:var(--diff)}}
.filters{{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}} .filters button{{font:inherit;padding:7px 12px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer}}
.filters button[aria-pressed=true]{{background:var(--navy);color:#fff;border-color:var(--navy)}}
table{{width:100%;border-collapse:separate;border-spacing:0;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}}
thead th{{position:sticky;top:0;background:var(--navy);color:#fff;text-align:left;padding:10px;font-size:.95rem;z-index:1}}
th[scope=row]{{text-align:left;vertical-align:top;padding:12px 10px;width:17%;font:700 1rem Georgia,serif;border-top:1px solid var(--line)}}
td{{vertical-align:top;padding:10px;border-top:1px solid var(--line);width:27.6%}} td p{{margin:.35rem 0}}
tr.cat th{{background:var(--silb);color:var(--ink);text-align:left;padding:8px 10px;font:700 .85rem system-ui;letter-spacing:.06em;text-transform:uppercase}}
.tag{{display:inline-block;font-weight:800;font-size:.78rem;letter-spacing:.03em;padding:3px 8px;border-radius:6px;text-transform:uppercase}}
.t-base{{background:#e9ecf5;color:var(--navy)}} @media (prefers-color-scheme:dark){{.t-base{{background:#2a3350;color:#cdd6f4}}}}
.t-same{{background:var(--sameb);color:var(--same)}} .t-partly{{background:var(--partb);color:var(--part)}} .t-differs{{background:var(--diffb);color:var(--diff)}} .t-silent,.t-none{{background:var(--silb);color:var(--sil)}}
td.v-differs{{background:linear-gradient(90deg,var(--diffb),transparent 40%)}} td.v-differs{{border-left:5px solid var(--diff)}}
td.v-partly{{border-left:5px solid var(--part)}} td.v-same{{border-left:5px solid var(--same)}} td.v-silent,td.v-none{{border-left:5px solid var(--line)}} td.hb{{border-left:5px solid var(--gold)}}
.more{{display:block;font:400 .74rem system-ui;color:var(--muted);margin-top:6px}} .more a{{color:inherit}}
.first{{display:block;font:500 .75rem system-ui;color:var(--muted);margin-top:4px}} a.anchor{{color:inherit;text-decoration:none}} a.anchor:hover{{text-decoration:underline}}
tr.hit th,tr.hit td{{box-shadow:inset 0 0 0 9999px color-mix(in srgb,var(--gold) 12%,transparent)}}
@media print{{header{{background:none;color:#000}} header a,.filters,.how{{display:none}} .lead{{color:#000}} thead th{{position:static;background:#eee;color:#000}} td.v-differs{{background:none}} body{{font-size:11pt}} tr{{break-inside:avoid}} .big div{{border:1px solid #999}}}}
.refs{{font-size:.84rem;color:var(--muted)}} .refs a{{color:inherit}} footer{{max-width:1180px;margin:0 auto;padding:6px 18px 40px;font-size:.9rem;color:var(--muted)}}
@media (max-width:820px){{thead{{display:none}} table,tbody,tr,td,th{{display:block;width:100%!important}} tr{{border-top:6px solid var(--bg)}} th[scope=row]{{font-size:1.1rem}}
 td.hb .tag{{display:none}} td::before{{content:attr(data-label);display:block;font:700 .8rem system-ui;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin-bottom:2px}}}}
</style></head><body>
<header><div class="in"><a href="/">← Home</a>
<h1>Where the New Testament and the Quran differ from the Hebrew Bible</h1>
<p class="lead">The Hebrew Bible (the Jewish scriptures, the Christian Old Testament) came first. Both the New Testament and the Quran claim to continue it. This table takes {len(ROWS)} topics, says what the Hebrew Bible says, and then marks plainly whether the New Testament and the Quran say the <b>same</b>, something <b>partly</b> the same, or something <b>different</b>. Every verse is linked so you can read it yourself.</p></div></header>
<main>
<div class="big">
 <div><span class="n">{nt_d} of {len(ROWS)}</span>topics where the <b>New Testament</b> departs from the Hebrew Bible (fully or partly)</div>
 <div><span class="n">{q_d} of {len(ROWS)}</span>topics where the <b>Quran</b> departs from the Hebrew Bible (fully or partly)</div>
 <div><span class="n">{both}</span>topics where <b>both</b> depart from it, usually in different directions</div>
</div>
<div class="how">
 <div><span class="tag t-base">◆ Hebrew Bible</span><br>The starting point: what the Hebrew text says.</div>
 <div><span class="tag t-same">✔ Same</span><br>Says the same thing as the Hebrew Bible.</div>
 <div><span class="tag t-partly">≈ Partly</span><br>Keeps part of it and changes part.</div>
 <div><span class="tag t-differs">✘ Different</span><br>Says something the Hebrew Bible does not, or the opposite.</div>
</div>
<div class="filters" role="group" aria-label="Order">
 <button aria-pressed="true" data-o="std">Standard Bible order (Genesis → Malachi)</button>
 <button aria-pressed="false" data-o="topic">Grouped by topic</button>
 <button data-print onclick="print()">🖨 Print or save as PDF</button>
</div>
<div class="filters" role="group" aria-label="Show" id="show">
 <button aria-pressed="true" data-f="">All {len(ROWS)} topics</button>
 <button aria-pressed="false" data-f="nt">Where the New Testament differs</button>
 <button aria-pressed="false" data-f="qu">Where the Quran differs</button>
 <button aria-pressed="false" data-f="both">Where both differ</button>
</div>
<table id="tbl"><thead><tr><th>Topic</th><th>◆ Hebrew Bible (the baseline)</th><th>New Testament</th><th>Quran</th></tr></thead><tbody id="std">
{body}
</tbody><tbody id="topic" hidden>
{body_topic}
</tbody></table>
<p class="refs" style="margin-top:12px">This table describes what each text says, not which one is right. Believers read many of these passages differently: Jews, Christians and Muslims each have long traditions of interpretation, and the entries on <a href="https://biblestruth.com/app/#/nthebrew">biblestruth.com</a> and <a href="https://quransources.com/app/#/t/quranbible">quransources.com</a> give those views with sources.</p>
</main>
<footer><h2 style="font-size:1rem;color:var(--ink)">Academic sources</h2><ul>{src}</ul>
<p>Part of <a href="https://biblestruth.com">Bible Sources</a> and <a href="https://quransources.com">Quran Sources</a>. Found a mistake? <a href="mailto:chris@biblestruth.com">chris@biblestruth.com</a></p></footer>
<script>
let F="";
const apply=()=>{{ let cat=null;
 document.querySelectorAll("tbody tr").forEach(tr=>{{ if(tr.classList.contains("cat")){{cat=tr;tr.hidden=true;return;}}
  const show=!F||tr.dataset.k.split(" ").includes(F); tr.hidden=!show; if(show&&cat)cat.hidden=false; }}); }};
document.querySelectorAll("#show button").forEach(b=>b.onclick=()=>{{
 document.querySelectorAll("#show button").forEach(x=>x.setAttribute("aria-pressed",x===b)); F=b.dataset.f; apply(); }});
document.querySelectorAll("[data-o]").forEach(b=>b.onclick=()=>{{
 document.querySelectorAll("[data-o]").forEach(x=>x.setAttribute("aria-pressed",x===b));
 document.getElementById("std").hidden=b.dataset.o!=="std"; document.getElementById("topic").hidden=b.dataset.o==="std"; }});
// A link to one topic opens it in the order it was shared from, and highlights it.
const h=location.hash.slice(1); if(h){{ if(h.startsWith("t-")) document.querySelector('[data-o=topic]').click();
 const el=document.getElementById(h); if(el){{ el.classList.add("hit"); el.scrollIntoView({{block:"center"}}); }} }}
</script></body></html>"""

out = page()
targets = [os.path.join(ROOT, "site", "hebrew-bible-nt-quran.html")]
q = os.path.join(os.path.dirname(ROOT), "quran-study", "site")
if os.path.isdir(q): targets.append(os.path.join(q, "hebrew-bible-nt-quran.html"))
for t in targets:
    open(t, "w", encoding="utf-8").write(out); print("wrote", t)
print(len(ROWS), "topics")
