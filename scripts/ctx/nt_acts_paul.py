"""Historical context: Acts and the letters attributed to Paul."""
BOOKS = {}
ACTS_W = "The second volume of Luke–Acts, usually dated c. AD 80–95 (some scholars argue for the early 2nd c.). The 'we' passages (16:10–17; 20:5–21:18; 27:1–28:16) may come from a travel diary or a companion of Paul."
UNDISPUTED = "One of the seven letters almost all scholars accept as Paul's own (Romans, 1–2 Corinthians, Galatians, Philippians, 1 Thessalonians, Philemon) — the earliest Christian writings that survive."
DISPUTED = "Its authorship is debated: many scholars think it was written in Paul's name by a follower after his death (c. AD 70–100), because of differences in vocabulary, style and theology; others defend Paul's authorship."
PASTORAL = "One of the three 'Pastoral Letters' (1–2 Timothy, Titus). Most critical scholars date them c. AD 100–130 and see them as written in Paul's name; they assume a settled church order of bishops, elders and deacons. A minority defend Paul's authorship near the end of his life."

BOOKS["Acts"] = {
 "sections": [
  {"ch": [1, 7], "title": "The Jerusalem church", "setting": "From the ascension and Pentecost to the death of Stephen, c. AD 30–34.",
   "written": ACTS_W,
   "then": "The apostles preach in the Temple's Solomon's Portico under the high priests Annas and Caiaphas. Gamaliel, the Pharisee teacher in 5:34, is known from rabbinic tradition. His speech mentions Theudas, whom Josephus places about ten years after the speech's setting — a likely anachronism.",
   "evidence": ["caiaphas", "theudas"]},
  {"ch": [8, 12], "title": "Spreading out: Samaria, Paul's call and Antioch", "setting": "Philip in Samaria, Paul's conversion near Damascus, Peter and Cornelius, the church in Antioch, c. AD 34–44.",
   "written": "Luke shapes the story around the commission in 1:8: Jerusalem, Judea and Samaria, the ends of the earth.",
   "then": "The famine under Claudius (11:28) and Herod Agrippa I's sudden death at Caesarea in AD 44 (12:20–23) are both described by Josephus, who gives a similar account of Agrippa's death. Paul's escape from Damascus (9:25; 2 Cor 11:32) involves an officer of the Nabataean king Aretas IV.",
   "evidence": ["famine", "agrippa", "aretas"]},
  {"ch": [13, 14], "title": "Paul's first journey", "setting": "Cyprus and southern Asia Minor (modern Turkey), c. AD 46–48.",
   "written": "From here Paul becomes the main figure of Acts.",
   "then": "Sergius Paulus, proconsul of Cyprus (13:7), may be named in an inscription. Pisidian Antioch and Lystra were Roman colonies; inscriptions and temples to Zeus and Hermes from the region fit 14:11–13."},
  {"ch": [15, 15], "title": "The Jerusalem council", "setting": "Leaders meet over whether Gentile believers must be circumcised, c. AD 48–49.",
   "written": "Compare Paul's own account in Galatians 2, which differs in several details.",
   "then": "James, the brother of Jesus, leads the Jerusalem church; Josephus later records his execution in AD 62.",
   "evidence": ["james"]},
  {"ch": [16, 20], "title": "Paul's second and third journeys", "setting": "Macedonia, Greece and Ephesus, c. AD 49–57.",
   "written": "The first 'we' passage begins at Troas (16:10).",
   "then": "The Gallio inscription at Delphi dates Gallio's proconsulship of Achaia to c. AD 51–52, the firmest anchor for Paul's chronology. Claudius' expulsion of Jews from Rome (18:2) is mentioned by Suetonius. Ephesus' theatre (19:29) and the Artemis cult are well attested.",
   "evidence": ["gallio", "claudius-expulsion"]},
  {"ch": [21, 26], "title": "Arrest in Jerusalem and trials in Caesarea", "setting": "Paul is arrested in the Temple and held at Caesarea under the governors Felix and Festus, c. AD 57–60.",
   "written": "Luke gives Paul three defence speeches before Roman officials and King Agrippa II.",
   "then": "A Temple warning inscription in Greek, forbidding Gentiles past the barrier on pain of death, has been found — the charge against Paul in 21:28. The tribune mistakes Paul for 'the Egyptian' (21:38), a rebel Josephus also describes. Felix, Drusilla, Festus, Agrippa II and Bernice are all known from Josephus.",
   "evidence": ["egyptian"]},
  {"ch": [27, 28], "title": "Voyage and shipwreck; Paul in Rome", "setting": "Sea voyage, shipwreck on Malta and two years under house arrest in Rome, c. AD 60–62.",
   "written": "Acts ends with Paul preaching in Rome, without telling of his death (tradition: under Nero, c. AD 64–67).",
   "then": "The voyage narrative matches ancient sailing conditions in the eastern Mediterranean in autumn; 'the Fast' (27:9) is the Day of Atonement, after which sailing was dangerous."},
 ],
 "chapters": {
  "1": "Ascension; Matthias chosen to replace Judas.",
  "2": "Pentecost: the Spirit comes, Peter's speech, three thousand baptized.",
  "3": "A lame man healed at the Beautiful Gate; Peter's speech in Solomon's Portico.",
  "4": "Peter and John before the council (Annas, Caiaphas); shared possessions.",
  "5": "Ananias and Sapphira; apostles arrested; Gamaliel's advice (naming Theudas and Judas the Galilean).",
  "6": "Seven chosen to serve Greek-speaking widows; Stephen accused.",
  "7": "Stephen's speech retelling Israel's history; he is stoned as Saul looks on.",
  "8": "Persecution; Philip in Samaria; Simon Magus; the Ethiopian eunuch.",
  "9": "Saul's conversion on the Damascus road; escape over the wall; Peter at Lydda and Joppa.",
  "10": "Peter's vision and the Roman centurion Cornelius at Caesarea.",
  "11": "Peter defends baptizing Gentiles; the church at Antioch, where believers are first called Christians; famine relief.",
  "12": "James son of Zebedee killed; Peter freed from prison; death of Herod Agrippa I (AD 44).",
  "13": "Barnabas and Saul sent out; Cyprus and Sergius Paulus; sermon at Pisidian Antioch.",
  "14": "Iconium, Lystra (hailed as Zeus and Hermes) and Derbe.",
  "15": "The Jerusalem council; Paul and Barnabas part company.",
  "16": "Timothy joins; the call to Macedonia; Lydia; prison and earthquake at Philippi.",
  "17": "Thessalonica, Berea and Athens: Paul at the Areopagus and the altar 'to an unknown god'.",
  "18": "Corinth with Aquila and Priscilla, expelled from Rome by Claudius; before Gallio.",
  "19": "Ephesus: disciples of John; the riot of the silversmiths for Artemis.",
  "20": "Through Macedonia; Eutychus falls from a window; farewell to the Ephesian elders at Miletus.",
  "21": "To Jerusalem; arrested in the Temple; mistaken for 'the Egyptian'.",
  "22": "Paul's defence speech; claims Roman citizenship.",
  "23": "Before the council; a plot; sent to Felix at Caesarea.",
  "24": "Trial before Felix, held for two years.",
  "25": "Festus; Paul appeals to Caesar; Agrippa II and Bernice arrive.",
  "26": "Paul's defence before Agrippa.",
  "27": "The voyage and shipwreck on Malta.",
  "28": "Malta; arrival in Rome; two years under house arrest.",
 }}

def letter(title, setting, written, then, chapters, evidence=None, sections=None):
    n = len(chapters)
    secs = sections or [{"ch": [1, n], "title": title, "setting": setting, "written": written, "then": then, **({"evidence": evidence} if evidence else {})}]
    return {"sections": secs, "chapters": {str(i + 1): c for i, c in enumerate(chapters)}}

BOOKS["Rom"] = letter("Paul's letter to the Romans", "", "", "", [
  "Greeting; the gospel as God's power for Jew and Greek; Gentile idolatry.",
  "God judges impartially; Jews also fall short.",
  "All have sinned; righteousness through faith.",
  "Abraham, justified by faith before circumcision.",
  "Peace with God; Adam and Christ.",
  "Baptism into Christ's death; slaves of righteousness.",
  "The Law and the struggle with sin ('I do not do what I want').",
  "Life in the Spirit; nothing can separate from God's love.",
  "Paul's anguish over Israel; God's choice.",
  "Righteousness from faith; 'how beautiful are the feet'.",
  "The olive tree; 'all Israel will be saved'.",
  "Living sacrifices; love in practice.",
  "Submit to governing authorities; pay taxes; love fulfils the Law.",
  "The strong and the weak over food and holy days.",
  "Christ for Jews and Gentiles; Paul's plans for Jerusalem and Spain.",
  "Greetings to some 26 people, including Phoebe, Prisca and Aquila, and Junia, 'prominent among the apostles'.",
 ], sections=[
  {"ch": [1, 8], "title": "The gospel for Jew and Gentile", "setting": "Paul writes from Corinth to a church he has not yet visited, c. AD 56–57.",
   "written": UNDISPUTED,
   "then": "Jews had been expelled from Rome under Claudius (c. AD 49) and allowed back under Nero (AD 54). The Roman church, largely Gentile by then, now had returning Jewish believers — a background to the letter's stress on Jew and Gentile together.",
   "evidence": ["claudius-expulsion"]},
  {"ch": [9, 11], "title": "Israel and God's promises", "setting": "Paul wrestles with why most of his fellow Jews have not accepted Jesus as Messiah.",
   "written": UNDISPUTED,
   "then": "These chapters became central to later Jewish–Christian relations; 11:29 ('the gifts and calling of God are irrevocable') was cited in the Catholic Church's 1965 Nostra Aetate."},
  {"ch": [12, 16], "title": "Living the gospel", "setting": "Ethics, the state, food disputes and Paul's travel plans.",
   "written": UNDISPUTED + " Chapter 16 may originally have been a separate note to Ephesus; some manuscripts end the letter at 15:33 or place the doxology elsewhere.",
   "then": "Romans 13's call to pay taxes fits the mid-50s, when there were protests in Rome over indirect taxes (Tacitus, Annals 13.50)."},
 ])

BOOKS["1Cor"] = letter("Paul's first letter to the Corinthians",
  "Paul writes from Ephesus to the church he founded in Corinth, answering reports and a letter from them, c. AD 53–55.",
  UNDISPUTED,
  "Corinth was a wealthy Roman colony, refounded by Julius Caesar in 44 BC, and capital of the province of Achaia. Its temples, meat markets (macellum), dining rooms and the Erastus inscription have been excavated. Issues such as food offered to idols, lawsuits and dinner divisions reflect Roman city life.",
  [
  "Divisions: 'I belong to Paul… to Apollos'; the message of the cross as foolishness.",
  "Paul came not with eloquence; God's hidden wisdom.",
  "God's field and building; the foundation is Christ.",
  "Apostles as servants; Paul as their father in Christ.",
  "A man living with his father's wife; expel the wrongdoer.",
  "Lawsuits among believers; the body as a temple.",
  "Marriage, celibacy and divorce in view of 'the present crisis'.",
  "Food offered to idols; knowledge and love.",
  "Paul's rights as an apostle, which he gives up.",
  "Israel in the wilderness as a warning; the Lord's table and the table of demons.",
  "Head coverings; divisions at the Lord's Supper.",
  "Spiritual gifts; one body, many parts.",
  "Love is patient, love is kind.",
  "Tongues and prophecy; 'women should be silent' (vv. 34–35, placed differently in some manuscripts).",
  "Resurrection: the earliest list of appearances (vv. 3–8); the resurrection body.",
  "The collection for Jerusalem; travel plans; greetings.",
  ], evidence=["gallio"])

BOOKS["2Cor"] = letter("Paul's second letter to the Corinthians",
  "After a painful visit and a 'tearful letter', Paul writes from Macedonia, c. AD 55–56.",
  UNDISPUTED + " Many scholars think it combines two or more letters (chapters 1–9 and 10–13 differ sharply in tone; 6:14–7:1 interrupts its context).",
  "Rival 'super-apostles' challenged Paul's authority in Corinth. His list of sufferings (11:23–33) includes his escape from Damascus under King Aretas, known from Nabataean history.",
  [
  "God of all comfort; Paul defends his change of travel plans.",
  "The tearful letter; forgive the offender.",
  "Ministers of a new covenant; the veil over Moses' face.",
  "Treasure in clay jars.",
  "The earthly tent; ambassadors for Christ, a new creation.",
  "Hardships of the ministry; 'do not be yoked with unbelievers'.",
  "Joy at Titus' news of the Corinthians' repentance.",
  "The Macedonians' generosity; the collection.",
  "Cheerful giving.",
  "Paul defends himself against those who say he is weak in person.",
  "Boasting as a fool; Paul's sufferings; escape from Damascus.",
  "Visions; the thorn in the flesh; 'my power is made perfect in weakness'.",
  "Warnings before a third visit; the threefold blessing.",
  ], evidence=["aretas"])

BOOKS["Gal"] = letter("Paul's letter to the Galatians",
  "Paul writes to churches in Galatia (central Asia Minor) where teachers insisted Gentile believers be circumcised, c. AD 48–55.",
  UNDISPUTED + " Whether 'Galatia' means the ethnic region in the north or the Roman province including Lystra and Iconium affects its date.",
  "Paul's own account of his life (1:13–2:14), including his visits to Jerusalem and the clash with Peter at Antioch, is the earliest first-hand source on the early church and can be compared with Acts 9–15.",
  [
  "No other gospel; Paul's call and early years.",
  "The Jerusalem meeting; Paul opposes Peter at Antioch; justified by faith.",
  "Abraham's faith; the Law as a guardian.",
  "Heirs, not slaves; Hagar and Sarah as an allegory.",
  "Freedom in Christ; the fruit of the Spirit.",
  "Bear one another's burdens; 'see what large letters I write with my own hand'.",
  ], evidence=["james"])

BOOKS["Eph"] = letter("The letter to the Ephesians",
  "Written as from Paul in prison, addressed to Christians in Ephesus (the earliest manuscripts lack 'in Ephesus' in 1:1, suggesting a circular letter).",
  DISPUTED + " It closely parallels Colossians.",
  "Ephesus was one of the great cities of the Roman East, home of the temple of Artemis. The letter's theme — Jew and Gentile made one body — reflects a church that was by now largely Gentile.",
  [
  "Blessings in Christ; prayer for wisdom.",
  "Saved by grace; the dividing wall between Jew and Gentile broken down.",
  "The mystery revealed to Paul; prayer for the readers.",
  "Unity, gifts and the new life.",
  "Walk in love; wives and husbands, Christ and the church.",
  "Children and parents, slaves and masters; the armor of God.",
  ])

BOOKS["Phil"] = letter("Paul's letter to the Philippians",
  "Paul writes from prison (Rome, Ephesus or Caesarea are all proposed), c. AD 54–62, to the first church he founded in Europe.",
  UNDISPUTED + " Some think it combines two or three short letters.",
  "Philippi was a Roman colony settled by veterans after the battle of 42 BC, proud of its citizenship — compare 3:20, 'our citizenship is in heaven'. The 'praetorian guard' (1:13) and 'Caesar's household' (4:22) point to imperial officials.",
  [
  "Thanks for partnership; to live is Christ, to die is gain.",
  "The Christ hymn: he emptied himself (vv. 6–11), probably an earlier hymn; Timothy and Epaphroditus.",
  "Paul's pedigree as a Pharisee counted as loss; citizenship in heaven.",
  "Rejoice; peace of God; thanks for the gift.",
  ])

BOOKS["Col"] = letter("The letter to the Colossians",
  "Written as from Paul in prison to a church in the Lycus valley he had not founded (Epaphras had).",
  DISPUTED,
  "Colossae, near Laodicea and Hierapolis, was hit by an earthquake c. AD 60–61 (Tacitus). The 'philosophy' opposed in ch. 2 mixed Jewish observances, angel worship and ascetic rules.",
  [
  "Prayer; the Christ hymn — 'image of the invisible God'.",
  "Warning against human philosophy and festival rules.",
  "Set your minds on things above; household code.",
  "Greetings, including Onesimus and Luke 'the beloved physician'; read the letter from Laodicea.",
  ])

BOOKS["1Thess"] = letter("Paul's first letter to the Thessalonians",
  "Paul writes from Corinth, soon after leaving Thessalonica, c. AD 50–51.",
  UNDISPUTED + " Probably the oldest surviving Christian writing.",
  "Thessalonica was the capital of Macedonia and a free city; inscriptions call its magistrates 'politarchs', the title Luke uses in Acts 17:6. Converts turned 'from idols' (1:9) — the church was mainly Gentile.",
  [
  "Thanks for their faith; they turned from idols.",
  "Paul's conduct among them; opposition (vv. 14–16, which some see as a later addition).",
  "Timothy's good report.",
  "Live to please God; the dead in Christ will rise; the Lord's coming.",
  "The day of the Lord like a thief; final instructions.",
  ], evidence=["gallio"])

BOOKS["2Thess"] = letter("The second letter to the Thessalonians",
  "Written as from Paul, correcting a belief that the day of the Lord had already come.",
  DISPUTED + " Its picture of the end differs from 1 Thessalonians, and 2:2 warns of letters forged in Paul's name.",
  "The 'man of lawlessness' who sits in God's temple (2:4) has been read against Caligula's attempt to set up his statue in the Jerusalem Temple (AD 40).",
  [
  "Encouragement in persecution; judgment at Jesus' coming.",
  "The day has not come: first the rebellion and the man of lawlessness.",
  "Work quietly; 'whoever will not work should not eat'.",
  ])

BOOKS["1Tim"] = letter("The first letter to Timothy",
  "Written as from Paul to Timothy, left in charge at Ephesus.",
  PASTORAL,
  "The letter sets out qualifications for bishops (overseers), deacons and enrolled widows — a stage of church order like that of Ignatius of Antioch's letters (c. 110).",
  [
  "Warning against false teachers; Paul as the foremost of sinners.",
  "Prayer for rulers; women to learn in silence.",
  "Qualifications for bishops and deacons.",
  "False asceticism; train in godliness.",
  "Widows, elders and slaves.",
  "Contentment; 'the love of money is a root of all kinds of evil'.",
  ])

BOOKS["2Tim"] = letter("The second letter to Timothy",
  "Written as Paul's last testament from prison in Rome, facing death.",
  PASTORAL + " Some scholars who doubt the other two think this one may contain genuine fragments of Paul's notes.",
  "Tradition holds that Paul was executed in Rome under Nero, c. AD 64–67 (1 Clement 5; Eusebius).",
  [
  "Do not be ashamed; guard the deposit.",
  "A good soldier; a worker approved.",
  "Difficult last days; all Scripture is God-breathed.",
  "Preach the word; 'I have finished the race'; personal requests.",
  ])

BOOKS["Titus"] = letter("The letter to Titus",
  "Written as from Paul to Titus, left in Crete to appoint elders.",
  PASTORAL,
  "1:12 quotes a Cretan poet (traditionally Epimenides) that 'Cretans are always liars' — a well-known Greek saying.",
  [
  "Appoint elders; silence rebellious teachers.",
  "Teaching for older and younger men and women, and slaves.",
  "Submit to rulers; saved by mercy, not works.",
  ])

BOOKS["Phlm"] = letter("Paul's letter to Philemon",
  "Paul, in prison, writes to Philemon about Onesimus, a slave who has become a Christian.",
  UNDISPUTED,
  "Slavery was everywhere in the Roman world. Roman law allowed a slave in trouble to seek out a friend of the master to plead for him (amicus domini), which may explain Onesimus coming to Paul. A letter of Pliny the Younger pleading for a freedman offers a close parallel.",
  ["Thanks; Paul appeals for Onesimus, 'no longer as a slave but more than a slave'."])
