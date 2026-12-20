"""Historical context: the Book of the Twelve (Hosea–Malachi). English chapter numbering (Joel 3, Malachi 4)."""
BOOKS = {}
def one(title, setting, written, then, evidence=()):
    return [{"ch": [1, 99], "title": title, "setting": setting, "written": written, "then": then, "evidence": list(evidence)}]

def book(sections, chapters):
    last = max(map(int, chapters))
    for s in sections:
        if s["ch"][1] == 99: s["ch"][1] = last
    return {"sections": sections, "chapters": chapters}

BOOKS["Hos"] = book(
 [{"ch": [1, 3], "title": "Hosea's marriage", "setting": "The northern kingdom of Israel, c. 750–725 BC, from Jeroboam II to the last years before Samaria fell.",
   "written": "Hosea's oracles, the only writing prophet from the north; edited later in Judah (references to Judah were added).",
   "then": "After the prosperity of Jeroboam II, Israel had six kings in about 25 years, four of them murdered, while Assyria closed in. Hosea attacks the worship of Baal and the calf of Samaria.", "evidence": ["tp3"]},
  {"ch": [4, 14], "title": "Israel's unfaithfulness", "setting": "The same period.",
   "written": "Oracles collected after the fall of Samaria (722 BC).",
   "then": "Israel swung between Assyria and Egypt ('like a silly dove', 7:11); King Hoshea's appeal to Egypt led to the final siege.", "evidence": ["samaria"]}],
 {"1": "Hosea marries Gomer, a 'wife of whoredom', and names his children as signs; 'the blood of Jezreel' condemns Jehu's coup that Kings approves.",
  "2": "Israel as an unfaithful wife who credits Baal with her grain and wine.",
  "3": "Hosea buys back an adulterous woman.",
  "4": "No knowledge of God in the land; priests and cult prostitution.",
  "5": "Ephraim and Judah at war — the Syro-Ephraimite war (c. 734 BC).",
  "6": "'On the third day he will raise us up'; 'I desire mercy, not sacrifice' (quoted by Jesus).",
  "7": "Kings devoured; Ephraim like a silly dove, calling to Egypt and going to Assyria.",
  "8": "'They sow the wind and reap the whirlwind'; the calf of Samaria.",
  "9": "Days of punishment; prophets called fools.",
  "10": "Israel a luxuriant vine; the calf of Beth-aven (Bethel) carried to Assyria.",
  "11": "'Out of Egypt I called my son' — Israel as God's child (applied to Jesus in Matthew 2:15).",
  "12": "Jacob's story retold as a warning.",
  "13": "Ephraim's death; 'O death, where are your plagues?'",
  "14": "A call to return; a promise of healing — the hopeful ending may be a later addition."})

BOOKS["Joel"] = book(
 [{"ch": [1, 3], "title": "The locust plague and the day of the LORD", "setting": "Jerusalem, during a locust plague and drought; no king is mentioned, the temple stands.",
   "written": "Usually dated to the Persian period (5th–4th c. BC) because it presupposes the rebuilt temple and quotes earlier prophets; a minority favour an earlier date.",
   "then": "Locust swarms could devastate the Levant (a famous plague struck Jerusalem in 1915). Joel turns the disaster into a picture of the coming day of judgment and the outpouring of God's spirit.", "evidence": []}],
 {"1": "A locust plague and drought; the grain offering cut off from the temple.",
  "2": "The locust army as the day of the LORD; 'I will pour out my spirit on all flesh' (2:28–32, quoted by Peter at Pentecost, Acts 2). In the Hebrew text 2:28–32 is chapter 3.",
  "3": "Judgment on the nations in the Valley of Jehoshaphat; 'beat your ploughshares into swords' — reversing Isaiah 2 and Micah 4. Mentions selling Judeans to the Greeks (v. 6)."})

BOOKS["Amos"] = book(
 [{"ch": [1, 6], "title": "Oracles against Israel's injustice", "setting": "The northern kingdom under Jeroboam II, c. 760–750 BC.",
   "written": "Amos, a herdsman from Tekoa in Judah, preached in the north; his oracles were edited in Judah, with a hopeful ending added later.",
   "then": "Jeroboam II's reign was prosperous: ivory inlays from Samaria's palace (excavated) match Amos's 'houses of ivory'. Amos condemns the wealthy for crushing the poor. 'Two years before the earthquake' (1:1) — evidence of a major earthquake around 760 BC has been found at Hazor and other sites.", "evidence": []},
  {"ch": [7, 9], "title": "Visions and the conflict at Bethel", "setting": "Amos expelled from the royal sanctuary at Bethel.",
   "written": "Visions and a third-person narrative; 9:11–15 (restoring 'David's fallen booth') is widely seen as an addition after 587 BC.",
   "then": "Bethel was the northern kingdom's royal temple.", "evidence": []}],
 {"1": "Oracles against Damascus, Gaza, Tyre, Edom and Ammon — 'for three transgressions and for four'.",
  "2": "Against Moab, Judah and finally Israel: selling the righteous for silver and the needy for a pair of sandals.",
  "3": "'You only have I known … therefore I will punish you'; Samaria's luxury.",
  "4": "The 'cows of Bashan' who oppress the poor; disasters that did not bring repentance.",
  "5": "'Let justice roll down like waters'; God hates their festivals.",
  "6": "Woe to those at ease in Zion, lying on beds of ivory.",
  "7": "Visions of locusts, fire and a plumb line; Amaziah the priest expels Amos from Bethel.",
  "8": "A basket of summer fruit: the end; a famine of hearing God's word.",
  "9": "God at the altar; the restoration of David's fallen booth — quoted by James in Acts 15 from the Greek version."})

BOOKS["Obad"] = book(one("Against Edom", "After Jerusalem's fall in 587/586 BC, when Edom joined in plundering Judah.",
  "Shortly after 586 BC; verses 1–9 closely resemble Jeremiah 49.",
  "Edom moved into southern Judah after the Babylonian conquest; the region later became Idumea. Edom itself fell to the Arabs and Nabataeans by the 4th c. BC."),
 {"1": "Edom's pride brought down for gloating and looting on the day of Jerusalem's fall; Mount Zion will rule Mount Esau."})

BOOKS["Jonah"] = book(one("Jonah and Nineveh", "Set in the 8th c. BC: Jonah son of Amittai was a prophet under Jeroboam II (2 Kings 14:25).",
  "A post-exilic story (5th–4th c. BC), judging by its late Hebrew and Aramaic expressions; most scholars read it as a parable rather than history.",
  "Nineveh was the Assyrian capital from about 700 BC until its fall in 612 BC; it was large, but not 'three days' walk across', and no record mentions a mass repentance. The story challenges narrow views of God's mercy toward foreigners, a live debate in the time of Ezra and Nehemiah."),
 {"1": "Jonah flees to Tarshish; the storm; swallowed by a great fish.",
  "2": "Jonah's psalm from the fish's belly — a thanksgiving psalm likely inserted into the story.",
  "3": "Nineveh, from the king to the cattle, repents in sackcloth; God relents. The 'king of Nineveh' is not a title Assyrian kings used.",
  "4": "Jonah sulks over the plant; God's mercy on 120,000 people 'and many animals'."})

BOOKS["Mic"] = book(
 [{"ch": [1, 3], "title": "Judgment on Samaria and Jerusalem", "setting": "Judah, c. 735–700 BC, under Jotham, Ahaz and Hezekiah.",
   "written": "Micah of Moresheth, a village in the Shephelah; chapters 1–3 are mostly his.",
   "then": "Sennacherib's 701 BC campaign devastated the Shephelah towns Micah names (1:10–16), including Lachish. Jeremiah 26:18 quotes Micah 3:12, a century later.", "evidence": ["lachish-reliefs", "sennacherib-prism"]},
  {"ch": [4, 7], "title": "Hope and lament", "setting": "Restoration oracles and liturgy.",
   "written": "Largely later additions from the exile and after.",
   "then": "Chapter 4 refers to exile in Babylon (4:10), which fits the 6th c. BC.", "evidence": []}],
 {"1": "Judgment on Samaria; a lament over the towns of the Shephelah, with puns on their names.",
  "2": "Woe to land-grabbers.",
  "3": "Against corrupt rulers and prophets: 'Zion shall be ploughed as a field' (quoted in Jeremiah 26).",
  "4": "Swords into ploughshares (as Isaiah 2); 'you shall go to Babylon' (v. 10).",
  "5": "A ruler from Bethlehem Ephrathah, David's clan, who will defeat Assyria (5:2–6).",
  "6": "God's lawsuit: 'do justice, love kindness, walk humbly with your God'.",
  "7": "A son dishonours his father (quoted by Jesus); a closing psalm of trust."})

BOOKS["Nah"] = book(one("The fall of Nineveh", "Shortly before or after Nineveh fell to the Babylonians and Medes in 612 BC.",
  "Nahum of Elkosh, between the fall of Thebes (No-Amon, 663 BC, cited in 3:8) and Nineveh's fall (612 BC).",
  "Assyria had dominated and brutalised the region for over a century. The Babylonian Chronicle records Nineveh's capture in 612 BC; Nahum celebrates it."),
 {"1": "God the avenger; an acrostic hymn. Good news for Judah.",
  "2": "The siege and plunder of Nineveh; the river gates opened (v. 6).",
  "3": "Woe to the bloody city; like Thebes, sacked by Assyria in 663 BC, Nineveh will fall."})

BOOKS["Hab"] = book(one("Why do the wicked prosper?", "Judah as Babylon rises, c. 605–597 BC.",
  "Habakkuk's dialogue with God and a psalm (ch. 3) that may be older.",
  "Babylon defeated Egypt at Carchemish in 605 BC and became the new threat. The Qumran 'Habakkuk Commentary' (1QpHab) reinterpreted the Chaldeans as the Romans."),
 {"1": "Habakkuk complains of violence; God is raising up the Chaldeans (Babylonians).",
  "2": "The vision: 'the righteous shall live by his faithfulness' (v. 4), central to Paul; woes on the oppressor.",
  "3": "Habakkuk's prayer-psalm: God marches from Teman and Paran (the south, linked to Edom and Midian)."})

BOOKS["Zeph"] = book(one("The day of the LORD", "Judah under Josiah (640–609 BC), before his reform.",
  "Zephaniah's oracles with later additions of hope (3:14–20).",
  "Assyria was weakening; Judah's worship included Baal, the 'host of heaven' and Milcom (1:4–5), the practices Josiah's reform would remove."),
 {"1": "The great day of the LORD: 'dies irae', a day of wrath; against Baal-worship in Jerusalem.",
  "2": "Against Philistia, Moab, Ammon, Cush and Assyria — Nineveh will become a desolation.",
  "3": "Jerusalem's corrupt leaders; a humble remnant; 'sing, daughter of Zion'."})

BOOKS["Hag"] = book(one("Rebuild the temple", "Jerusalem, 520 BC, the second year of Darius I of Persia.",
  "Haggai's precisely dated oracles, from late August to December 520 BC.",
  "Returned exiles had not rebuilt the temple destroyed in 586 BC; drought and poor harvests followed. Under the governor Zerubbabel (a grandson of King Jehoiachin) and the high priest Joshua, work resumed; the Second Temple was completed in 515 BC (Ezra 6)."),
 {"1": "'Is it time for you to live in panelled houses while this house lies in ruins?' Work begins.",
  "2": "The new temple's glory; Zerubbabel as God's 'signet ring' — reversing the curse on Jehoiachin (Jeremiah 22:24). Zerubbabel then disappears from history."})

BOOKS["Zech"] = book(
 [{"ch": [1, 8], "title": "Zechariah's night visions", "setting": "Jerusalem, 520–518 BC, while the temple was being rebuilt.",
   "written": "Zechariah son of Berechiah son of Iddo, dated to the reign of Darius I.",
   "then": "Hopes centred on Zerubbabel (a Davidic heir) and Joshua the high priest as 'two anointed ones'; the Persian empire was stable after Darius crushed revolts in 522–521 BC.", "evidence": []},
  {"ch": [9, 14], "title": "'Second Zechariah'", "setting": "Undated oracles about a coming king, shepherds and the final battle for Jerusalem.",
   "written": "From a later hand or hands, often dated to the late Persian or early Greek period (mention of Greece, 9:13).",
   "then": "These chapters supplied the gospels with many passion texts: the king on a donkey, thirty pieces of silver, the pierced one, the struck shepherd.", "evidence": []}],
 {"1": "Return to me; horsemen patrol the earth; the seventy years of anger (as Jeremiah).",
  "2": "A man measuring Jerusalem; it will have no walls.",
  "3": "Joshua the high priest accused by 'the satan' (the accuser) in the heavenly court.",
  "4": "The lampstand and two olive trees — Zerubbabel and Joshua; 'not by might, nor by power'.",
  "5": "The flying scroll; a woman in a basket (Wickedness) carried to Babylon.",
  "6": "Four chariots; a crown for Joshua — the text may originally have named Zerubbabel.",
  "7": "Questions about fasting; justice and mercy.",
  "8": "Jerusalem restored; ten men will grasp the robe of a Jew.",
  "9": "Your king comes riding on a donkey (v. 9); 'your sons, O Zion, against your sons, O Greece' (v. 13).",
  "10": "The scattered gathered home.",
  "11": "The shepherd paid thirty pieces of silver, thrown to the 'potter' in the temple (applied in Matthew 27, credited to Jeremiah).",
  "12": "Jerusalem attacked by the nations; 'they shall look on me whom they pierced' (v. 10).",
  "13": "A fountain for cleansing; prophecy ends; 'strike the shepherd' (v. 7).",
  "14": "The final battle; the Mount of Olives split; living waters; the LORD king over all the earth."})

BOOKS["Mal"] = book(one("'My messenger'", "Jerusalem in the 5th c. BC, after the temple's rebuilding, under a Persian governor (1:8).",
  "An anonymous prophet ('Malachi' means 'my messenger', 3:1), around 500–450 BC, close to Ezra and Nehemiah.",
  "The restored community was disillusioned: priests offered blemished animals, tithes went unpaid and men divorced Judean wives to marry foreigners — the same issues Nehemiah tackled."),
 {"1": "'I have loved Jacob, but Esau I have hated' (quoted by Paul); blemished sacrifices.",
  "2": "Against careless priests; 'I hate divorce'.",
  "3": "'I send my messenger to prepare the way' (applied to John the Baptist); robbing God of tithes. In Hebrew Bibles chapter 3 continues to the end.",
  "4": "The day burning like an oven; Elijah sent before the great day (4:5–6, 3:23–24 in Hebrew) — the basis for expecting Elijah's return."})
