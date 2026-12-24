"""Historical context: Hebrews, the general letters and Revelation."""
from nt_acts_paul import letter
BOOKS = {}

BOOKS["Heb"] = letter("The letter to the Hebrews",
  "An anonymous sermon-letter to Jewish-Christian readers tempted to fall back; it closes with greetings from 'those from Italy'.",
  "Anonymous. Early on it was attributed to Paul (and placed among his letters), but its style differs and even ancient writers doubted it; Origen said 'who wrote it, only God knows'. Dated c. AD 60–95 — it speaks of the Temple's sacrifices in the present tense, which some take as written before AD 70.",
  "It reads the Hebrew Bible through the Greek Septuagint, sometimes depending on Greek wording (10:5 quotes Psalm 40 in the Septuagint's 'a body you prepared for me'). Its picture of a heavenly sanctuary resembles ideas in Philo of Alexandria.",
  [
  "God has spoken through a Son, superior to the angels.",
  "Do not drift away; Jesus made like his brothers.",
  "Greater than Moses; 'today, if you hear his voice'.",
  "A Sabbath rest remains; the word of God is sharper than a sword.",
  "Jesus as high priest after the order of Melchizedek.",
  "Warning against falling away; God's oath to Abraham.",
  "Melchizedek, king of Salem, greater than Levi.",
  "A new covenant (quoting Jeremiah 31).",
  "The earthly tabernacle and Christ's offering.",
  "Once for all; do not abandon meeting together.",
  "The hall of faith, from Abel to the prophets.",
  "Run the race; discipline; Mount Sinai and Mount Zion.",
  "Hospitality, marriage, leaders; greetings from Italy.",
  ])

BOOKS["Jas"] = letter("The letter of James",
  "A letter of moral instruction 'to the twelve tribes in the dispersion'.",
  "Traditionally by James, brother of Jesus and leader of the Jerusalem church (executed AD 62, according to Josephus). Many scholars think it was written in his name later in the 1st c. because of its polished Greek; others defend an early date.",
  "Its sayings echo Jesus' teaching in the Sermon on the Mount and Jewish wisdom literature. Its 'faith without works is dead' (2:17) seems to answer a slogan drawn from Paul; Luther called it 'an epistle of straw'.",
  [
  "Trials and wisdom; be doers of the word.",
  "No favoritism to the rich; faith without works is dead.",
  "Taming the tongue; wisdom from above.",
  "Friendship with the world; 'if the Lord wills'.",
  "Warning to the rich; patience; prayer for the sick.",
  ], evidence=["james"])

BOOKS["1Pet"] = letter("The first letter of Peter",
  "Addressed to 'exiles' in five provinces of Asia Minor, sent from 'Babylon' — a code name for Rome.",
  "Written in Peter's name; many scholars date it c. AD 70–95 and see it as by a follower (its Greek is fluent, it quotes the Septuagint, and 'Babylon' for Rome became common after AD 70). Others hold that Peter wrote it through Silvanus (5:12) before his death in the 60s.",
  "Christians were suspected and slandered as a strange new group. About AD 112 Pliny the Younger, governor of Bithynia — one of the provinces named in 1:1 — wrote to Trajan asking how to try Christians.",
  [
  "A living hope; holy as God is holy.",
  "Living stones; honor the emperor; Christ's example in suffering.",
  "Wives and husbands; be ready to give an answer; Christ preached to the spirits in prison.",
  "The fiery trial; suffering as a Christian.",
  "Elders as shepherds; your adversary the devil; greetings from Babylon.",
  ], evidence=["nero"])

BOOKS["2Pet"] = letter("The second letter of Peter",
  "Written as Peter's farewell testament, warning against false teachers and scoffers who deny Christ's return.",
  "Widely regarded by scholars as the latest New Testament book, c. AD 100–150, written in Peter's name. It reuses most of Jude, refers to Paul's letters as 'scripture' (3:16), and was slow to be accepted into the canon.",
  "The scoffers' complaint — 'where is the promise of his coming?' (3:4) — reflects a time when the first generation had died.",
  [
  "Make your calling sure; Peter as eyewitness of the transfiguration.",
  "False teachers like the angels who sinned and Balaam (drawing on Jude).",
  "The day of the Lord; 'with the Lord one day is as a thousand years'; Paul's letters hard to understand.",
  ])

BOOKS["1John"] = letter("The first letter of John",
  "A sermon-like letter to a community split by a group that has left.",
  "Anonymous, traditionally by the apostle John; it shares the language of John's Gospel and is usually dated c. AD 90–110, from the same 'Johannine' circle.",
  "Those who left 'deny that Jesus Christ has come in the flesh' — perhaps an early form of docetism, the view that Christ only seemed human. The 'Johannine Comma' (5:7–8, about three witnesses in heaven) is absent from all early Greek manuscripts and entered later Latin copies.",
  [
  "What we have seen and touched; walk in the light.",
  "Christ our advocate; do not love the world; antichrists have gone out from us.",
  "Children of God; love one another.",
  "Test the spirits; God is love.",
  "Faith overcomes the world; the testimony; the Johannine Comma (vv. 7–8).",
  ])

BOOKS["2John"] = letter("The second letter of John",
  "'The elder' writes to 'the elect lady and her children' — probably a church.",
  "By 'the elder', from the same circle as 1 John, c. AD 90–110.",
  "Travelling teachers depended on hospitality; the letter forbids receiving those who deny Christ came in the flesh.",
  ["Walk in love; do not welcome deceivers."])

BOOKS["3John"] = letter("The third letter of John",
  "'The elder' writes to Gaius about Diotrephes, a local leader who refuses his messengers.",
  "By 'the elder', from the same circle as 1 and 2 John.",
  "A rare glimpse of a power struggle in an early church over hospitality to travelling missionaries.",
  ["Praise for Gaius; Diotrephes; Demetrius commended."])

BOOKS["Jude"] = letter("The letter of Jude",
  "A short, fierce warning against intruders in the community.",
  "Written in the name of Jude, 'brother of James' (and so of Jesus); dated anywhere from c. AD 50 to 100. 2 Peter later reused most of it.",
  "Jude quotes 1 Enoch (vv. 14–15) as prophecy and alludes to the Assumption of Moses (v. 9, Michael disputing over Moses' body) — books outside most Bibles, though 1 Enoch is canonical in the Ethiopian church.",
  ["Contend for the faith; examples of judgment; Michael and the devil; the prophecy of Enoch; doxology."])

BOOKS["Rev"] = {
 "sections": [
  {"ch": [1, 3], "title": "Letters to seven churches", "setting": "John, exiled on the island of Patmos, sees the risen Christ and writes to seven churches in the Roman province of Asia.",
   "written": "Most scholars date Revelation c. AD 95, late in Domitian's reign (Irenaeus' date); some argue for c. 68–70, after Nero. The author calls himself John; since antiquity many have doubted he is the author of John's Gospel because the Greek is so different.",
   "then": "The seven cities (Ephesus, Smyrna, Pergamum, Thyatira, Sardis, Philadelphia, Laodicea) lay on a circuit road; local details fit — Laodicea's wealth and its lukewarm water piped from hot springs, Pergamum's great altar and imperial temple ('where Satan's throne is'). The emperor cult was strong in Asia."},
  {"ch": [4, 11], "title": "Heavenly throne, seals and trumpets", "setting": "The throne room of heaven; the Lamb opens a scroll with seven seals, then seven trumpets sound.",
   "written": "Apocalyptic literature, a genre of symbolic visions known from Daniel, 1 Enoch, 4 Ezra and 2 Baruch.",
   "then": "The images draw heavily on Ezekiel, Daniel and Zechariah. 11:1–2 speaks of measuring the Temple, which some take as written before AD 70 and others as symbolic."},
  {"ch": [12, 14], "title": "The dragon and the two beasts", "setting": "A woman and a dragon; a beast from the sea and a beast from the land who enforces its worship.",
   "written": "The center of the book, interpreting Rome's power as a satanic counterfeit.",
   "then": "The number of the beast, 666 (616 in some early manuscripts), matches the Hebrew letters of 'Nero Caesar' (Greek-based and Latin-based spellings give 666 and 616). The legend that Nero would return (Nero redivivus) was widespread after his death in AD 68.",
   "evidence": ["nero"]},
  {"ch": [15, 18], "title": "Bowls of wrath and the fall of Babylon", "setting": "Seven bowls poured out; the great prostitute seated on seven hills, Babylon, falls.",
   "written": "'Babylon' is a code name for Rome, the city of seven hills (17:9).",
   "then": "The cargo list of 18:11–13 (gold, ivory, silk, slaves) reflects Rome's luxury trade. Jewish writers after AD 70 (4 Ezra, 2 Baruch) also called Rome 'Babylon', because it too destroyed Jerusalem's Temple.",
   "evidence": ["temple-70"]},
  {"ch": [19, 22], "title": "Victory, the thousand years and the new Jerusalem", "setting": "Christ's victory, the thousand-year reign, final judgment and a new heaven and earth.",
   "written": "The closing visions echo Isaiah 65–66 and Ezekiel 40–48.",
   "then": "Revelation was among the last books accepted as Scripture; it was long disputed in the Greek East and is still not read in the Orthodox liturgy."},
 ],
 "chapters": {
  "1": "John on Patmos; vision of one like a son of man among seven lampstands.",
  "2": "Letters to Ephesus, Smyrna, Pergamum ('where Satan's throne is') and Thyatira.",
  "3": "Letters to Sardis, Philadelphia and lukewarm Laodicea.",
  "4": "The throne in heaven; four living creatures and twenty-four elders.",
  "5": "The scroll and the Lamb who was slain.",
  "6": "The first six seals: the four horsemen, martyrs, a great earthquake.",
  "7": "144,000 sealed from the tribes of Israel; a great multitude from every nation.",
  "8": "The seventh seal; silence in heaven; the first four trumpets.",
  "9": "Locusts from the abyss; an army of two hundred million from the Euphrates.",
  "10": "An angel with a little scroll that John eats.",
  "11": "Measuring the Temple; the two witnesses; the seventh trumpet.",
  "12": "A woman clothed with the sun, a dragon and war in heaven.",
  "13": "The beast from the sea; the beast from the land; the mark and the number 666.",
  "14": "The Lamb on Mount Zion; three angels; the harvest of the earth.",
  "15": "Song of Moses and the Lamb; seven angels with the last plagues.",
  "16": "Seven bowls of wrath; the gathering at Armageddon (Har-Megiddo, 'mountain of Megiddo').",
  "17": "The woman on the scarlet beast, Babylon the great, seated on seven hills.",
  "18": "The fall of Babylon; laments of kings and merchants.",
  "19": "Hallelujah; the marriage supper of the Lamb; the rider on the white horse.",
  "20": "Satan bound for a thousand years; the last judgment.",
  "21": "A new heaven and new earth; the new Jerusalem.",
  "22": "The river of life; 'I am coming soon'; warning not to add to or take away from the book.",
 }}
