"""Adds an 'Eastern Orthodox reading' note to Septuagint entries and the messianic prophecy entries.

Run once after editing the notes below; it rewrites site/septuagint.json and site/prophecies.json in place (idempotent).
Sources (academic):
  P  = Eugen J. Pentiuc, The Old Testament in Eastern Orthodox Tradition (Oxford University Press, 2014)
  S  = Mikhail G. Seleznev, "Debates over the place of the Septuagint in the Orthodox tradition" (HSE working paper, 2021)
  E  = John F. Elwolde, "Relationships among the Russian Synodal Bible, the Slavonic text and the Septuagint", Folia Orientalia 47 (2010)
"""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = {
    "P": {"label": "Eugen J. Pentiuc, The Old Testament in Eastern Orthodox Tradition (Oxford University Press, 2014)",
          "url": "https://global.oup.com/academic/product/the-old-testament-in-eastern-orthodox-tradition-9780195331233"},
    "S": {"label": "Mikhail G. Seleznev, Debates over the Place of the Septuagint in the Orthodox Tradition (HSE working paper, 2021)",
          "url": "https://publications.hse.ru/pubs/share/direct/528747512.pdf"},
    "W": {"label": "Timothy (Kallistos) Ware, The Orthodox Church (Penguin, new edition 2015)",
          "url": "https://www.penguin.co.uk/books/14395/the-orthodox-church-by-ware-timothy/9780141980638"},
    "E": {"label": "John F. Elwolde, Relationships among the Russian Synodal Bible, the Slavonic Text and the Septuagint (Folia Orientalia 47, 2010)",
          "url": "https://journals.pan.pl/Content/125584/PDF/13_FOLIA_ORIENTALIA_47_2010_Elwolde_Relationships.pdf"},
}

INTRO = ("For Eastern Orthodox Christians the Septuagint is not a 'departure' from scripture: it is the Church's own Old Testament, "
         "used in Greek services and translated into Church Slavonic, Romanian, Georgian and other liturgical languages. "
         "No council has made it the only authority, and Orthodox scholars have always consulted the Hebrew too, but it remains the default text. "
         "The Russian Synodal Bible (1876) is the exception most readers meet: its Old Testament was translated mainly from the Hebrew, "
         "with many Septuagint and Slavonic readings added in square brackets.")
INTRO_SRC = ["P", "S", "E"]

LXX = {
    "isa-7-14": "The Orthodox Old Testament reads parthenos, 'virgin', so for Orthodox readers Matthew quotes their own Bible exactly. "
                "Early writers such as Justin Martyr (Dialogue with Trypho, c. 160) defended the Greek against Jewish readers who preferred 'young woman', "
                "and the verse underlies the title Theotokos and the Church's teaching on Mary's virginity.",
    "ps-40-6": "Psalm 39:7 in the Septuagint numbering reads 'a body you have prepared for me', the text Hebrews quotes. "
               "Orthodox readers see no tension between Hebrews and the psalm they sing; the Hebrew 'ears' reading is a variant they know of but do not use in worship.",
    "gen-47-31": "The Orthodox Bible reads 'the top of his staff', as Hebrews 11:21 does. Some Fathers read the staff as a figure of the Cross "
                 "or of Christ's rule.",
    "amos-9-12": "James's quotation in Acts 15 matches the Orthodox Old Testament word for word in sense, so Orthodox readers take the Jerusalem council as reading "
                 "the prophet's own text, not a translation that changed it.",
    "ps-16-10": "Psalm 15:10 in the Septuagint numbering ('you will not let your holy one see corruption') is the text Peter and Paul quote in Acts. "
                "Orthodox commentary reads it as a prophecy of Christ's body not decaying in the tomb.",
    "hos-13-14": "The Greek 'O death, where is your sting? O Hades, where is your victory?' is the form Orthodox Christians know best: "
                 "it is quoted in John Chrysostom's Paschal Homily, read at every Easter night service.",
    "jer-31-32": "Jeremiah 38:32 in the Septuagint reads 'I disregarded them', as Hebrews quotes. Orthodox commentary follows the Greek, "
                 "and Greek Orthodox Bibles use the Septuagint numbering of the book.",
    "zech-12-10": "Here John follows a text close to the Hebrew rather than the Septuagint. Orthodox scholars cite cases like this to show that the Church "
                  "never treated the Greek as the only witness: the Hebrew and other Greek versions were valued where they bore witness to Christ.",
    "isa-28-16": "The Orthodox Old Testament reads 'will not be put to shame', so Paul and Peter quote it as it stands in Orthodox Bibles.",
    "isa-61-1": "The Orthodox text includes 'recovery of sight to the blind', matching Luke 4:18, which is read in Orthodox services.",
    "isa-9-6": "In the Orthodox Bible the child is called 'Angel of Great Counsel'. The title is central in Orthodox worship and art: icons of "
               "'Christ the Angel of Great Counsel' show him with angel's wings, and the Fathers read the title against Arius as the uncreated Word. "
               "At Christmas and Epiphany Great Compline, Isaiah 8–9 is sung as the canticle 'God is with us', in a form that also keeps 'Mighty God'.",
    "ps-2-12": "Psalm 2:12 in the Orthodox text reads 'take hold of instruction' (Slavonic: приимите наказание). Orthodox interpreters do not use this verse "
               "for the Son; they find the Son in verse 7, 'You are my Son, today I have begotten you'.",
    "exod-21-22": "The Greek distinction between an unformed and a formed foetus appears in early Christian writers, but the Orthodox Church came to condemn "
                  "abortion at any stage (Basil the Great, Canon 2, set aside the formed/unformed distinction).",
    "exod-3-14": "The Greek 'I am the One who is' (ho ōn) is written in Greek letters (Ο ΩΝ) in the cross-shaped halo of Christ in Orthodox icons, "
                 "identifying Christ with the God who spoke to Moses.",
    "hab-2-4": "Orthodox teaching reads 'the just shall live by faith' together with works and grace (synergy), not in the Reformation sense of faith alone.",
    "ps-110-3": "Psalm 109:3 in the Septuagint ('from the womb, before the morning star, I begot you') is a key Orthodox text for the eternal birth of the Son "
                "from the Father, cited by Fathers such as Athanasius against Arius, and sung as the prokeimenon of Christmas Matins.",
    "num-24-7": "The Orthodox Bible has the messianic reading, 'a man shall come forth from his seed', and Orthodox commentary applies it to Christ.",
    "gen-2-2": "Greek Orthodox Bibles read 'the sixth day', so the difficulty of God working on the seventh day does not arise for them; "
               "the Synodal Russian follows the Hebrew 'seventh'.",
    "deut-32-8": "The Orthodox text reads 'according to the number of the angels of God', the older reading also found in the Dead Sea Scrolls. "
                 "It underlies the Orthodox teaching that nations have guardian angels.",
    "deut-32-43": "The Orthodox Old Testament contains the line Hebrews 1:6 quotes, 'let all the angels of God worship him', which is missing from the Hebrew. "
                  "The Song of Moses is sung as the second of the biblical odes of Orthodox Matins.",
    "ps-22-16": "Psalm 21:17 in the Septuagint ('they pierced my hands and my feet') is the Orthodox text, read in the Great and Holy Friday services as a prophecy of the crucifixion.",
    "1sam-1-24": "Greek Orthodox Bibles have the Greek reading ('a three-year-old bull'); the difference carries no doctrine.",
    "jeremiah": "Greek Orthodox Bibles follow the shorter Greek Jeremiah and its order, with Baruch, Lamentations and the Letter of Jeremiah beside it; "
                "the Russian Synodal follows the Hebrew. Orthodox scholars treat both editions as ancient.",
}

PROPH = {
    "isa-7-sign": "Orthodox Bibles read 'the virgin', and the passage is read in the Nativity services. The Orthodox reading takes the sign as fulfilled "
                  "in Christ's birth from the Theotokos, while Orthodox scholars also accept that it first addressed Ahaz.",
    "isa-9-6": "In the Septuagint the name is 'Angel of Great Counsel'. Orthodox worship sings these verses at Christmas Great Compline ('God is with us').",
    "ps-16-10": "Read in the Septuagint form, 'You will not give your holy one to see corruption', as a prophecy of Christ's incorrupt body in the tomb.",
    "ps-22": "Read in the Great and Holy Friday services; the Septuagint reading 'they pierced my hands and feet' is the Orthodox text.",
    "ps-110": "Psalm 109 in the Septuagint numbering. Its verse 3, 'before the morning star I begot you', is read as the eternal birth of the Son and sung at Christmas Matins.",
    "ps-2-7": "Read of the eternal Son by the Fathers, who took 'today' as God's eternal present.",
    "gen-3-15": "Called the 'first Gospel' (protoevangelium) by the Fathers. Orthodox reading applies 'he' to Christ, born of the Virgin, rather than to Mary.",
    "isa-53": "Isaiah 52:13–54:1 is read on Great and Holy Friday as the Church's prophecy of the Passion.",
    "mic-5-2": "Read in the Nativity services; the Orthodox text says his goings forth are 'from the beginning, from the days of eternity'.",
    "hos-6-2": "Orthodox commentary, following the Fathers, reads it as a prophecy of the Resurrection on the third day.",
    "seventy-weeks": "Orthodox commentators, from Hippolytus onward, generally counted the weeks to Christ, though the Fathers disagreed on the dates.",
}

NTH = {
    "shema": "Orthodox Christians confess the Nicene–Constantinopolitan Creed of 381 without the later Western 'and the Son' (filioque). "
             "They stress that the Father is the one source of the Son and the Spirit, which they see as how the Trinity keeps the Shema's 'one God'.",
    "food": "Orthodox Christians keep no kosher laws, but fast from meat, dairy, fish, wine and oil on many days of the year. "
            "The Apostolic Canons (canon 63) still forbid eating blood or strangled animals, following Acts 15.",
    "sabbath": "Sunday is the Lord's Day, but the Orthodox Church still honours Saturday: the Apostolic Canons (canon 66) forbid fasting on Saturdays "
               "except Holy Saturday, and Saturday is the day for remembering the dead.",
    "circumcision": "The Orthodox Church keeps the Circumcision of Christ as a feast on 1 January, but teaches that baptism replaces circumcision for Christians.",
    "atonement": "Orthodox teaching speaks less of paying a penalty and more of Christ's victory over death and of healing human nature, "
                 "so that people can share in God's life (theosis). Repentance and confession remain central.",
    "afterlife": "Orthodox teaching speaks of Hades as a waiting state before the Last Judgement, prays for the dead, and celebrates Christ's descent into Hades "
                 "in the Easter icon (the Anastasis), where he raises Adam and Eve.",
    "unknown-quotes": "Orthodox Bibles include books such as Wisdom and Sirach, so some 'unknown' allusions are in their Old Testament. "
                      "Jude's quotation of 1 Enoch is scripture only in the Ethiopian Orthodox Church.",
}

def merge(path, notes, key="id", srcs=None):
    d = json.load(open(path, encoding="utf-8"))
    n = 0
    for x in d["items"]:
        if x[key] in notes:
            x["orthodox"] = notes[x[key]]; n += 1
    d["orthodoxSources"] = [SRC[k] for k in (srcs or INTRO_SRC)]
    if not srcs: d["orthodoxIntro"] = INTRO
    json.dump(d, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    missing = set(notes) - {x[key] for x in d["items"]}
    print(path, n, "notes", "missing:" if missing else "", missing or "")

merge(os.path.join(ROOT, "site", "septuagint.json"), LXX)
merge(os.path.join(ROOT, "site", "prophecies.json"), PROPH)
merge(os.path.join(ROOT, "site", "nt-hebrew.json"), NTH, srcs=["W", "P"])
