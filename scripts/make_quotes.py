"""Builds site/nt-quotes.json: every direct quotation of the Hebrew Bible in the New Testament
(the list follows the standard indexes of quotations, e.g. the UBS Greek New Testament's index;
allusions without a quotation are not included). Each line: NT ref | OT ref(s) ; separated | optional flag | optional note.
Flags: textual (verse added to the text later), attrib (attributed to the wrong book), nosource (no matching
passage in the Hebrew Bible), outside (quotes a book outside the Hebrew Bible), composite (several passages merged)."""
import json, re

RAW = r"""
Matt.1.23|Isa.7.14
Matt.2.6|Mic.5.2;2Sam.5.2|composite|Micah's 'by no means least' reverses the Hebrew 'little among the clans'; the last line comes from 2 Samuel 5:2.
Matt.2.15|Hos.11.1
Matt.2.18|Jer.31.15
Matt.3.3|Isa.40.3
Matt.4.4|Deut.8.3
Matt.4.6|Ps.91.11-12
Matt.4.7|Deut.6.16
Matt.4.10|Deut.6.13
Matt.4.15-16|Isa.9.1-2
Matt.5.21|Exod.20.13
Matt.5.27|Exod.20.14
Matt.5.31|Deut.24.1
Matt.5.33|Lev.19.12;Num.30.2
Matt.5.38|Exod.21.24
Matt.5.43|Lev.19.18||'Hate your enemy' is not in the Hebrew Bible; only 'love your neighbour' is quoted.
Matt.8.17|Isa.53.4||Matthew applies the verse to healing illness, closer to the Hebrew 'sicknesses' than the Septuagint's 'sins'.
Matt.9.13|Hos.6.6
Matt.10.35-36|Mic.7.6
Matt.11.10|Mal.3.1||The Hebrew 'before me' (God) becomes 'before you'.
Matt.12.7|Hos.6.6
Matt.12.18-21|Isa.42.1-4
Matt.12.40|Jonah.1.17
Matt.13.14-15|Isa.6.9-10
Matt.13.35|Ps.78.2|attrib|Some early manuscripts say 'the prophet Isaiah'; the words come from a psalm of Asaph.
Matt.15.4|Exod.20.12;Exod.21.17
Matt.15.8-9|Isa.29.13
Matt.18.16|Deut.19.15
Matt.19.4|Gen.1.27
Matt.19.5|Gen.2.24
Matt.19.7|Deut.24.1
Matt.19.18-19|Exod.20.12-16;Lev.19.18
Matt.21.5|Zech.9.9;Isa.62.11|composite|Matthew has two animals, reading Zechariah's Hebrew parallelism ('a donkey, a colt') as two.
Matt.21.9|Ps.118.25-26
Matt.21.13|Isa.56.7;Jer.7.11|composite
Matt.21.16|Ps.8.2
Matt.21.42|Ps.118.22-23
Matt.22.24|Deut.25.5
Matt.22.32|Exod.3.6
Matt.22.37|Deut.6.5
Matt.22.39|Lev.19.18
Matt.22.44|Ps.110.1
Matt.23.39|Ps.118.26
Matt.24.15|Dan.9.27
Matt.24.29|Isa.13.10;Isa.34.4|composite
Matt.24.30|Dan.7.13
Matt.26.31|Zech.13.7
Matt.26.64|Ps.110.1;Dan.7.13|composite
Matt.27.9-10|Zech.11.12-13|attrib|Matthew says 'Jeremiah the prophet'; the words are from Zechariah, with ideas from Jeremiah 18–19 and 32.
Matt.27.35|Ps.22.18|textual|The quotation is in the King James Version but not in the earliest manuscripts.
Matt.27.43|Ps.22.8
Matt.27.46|Ps.22.1
Mark.1.2|Mal.3.1|attrib|Mark says 'in Isaiah the prophet', but this first line is from Malachi; only verse 3 is from Isaiah.
Mark.1.3|Isa.40.3
Mark.4.12|Isa.6.9-10
Mark.7.6-7|Isa.29.13
Mark.7.10|Exod.20.12;Exod.21.17
Mark.9.48|Isa.66.24
Mark.10.4|Deut.24.1
Mark.10.6|Gen.1.27
Mark.10.7-8|Gen.2.24
Mark.10.19|Exod.20.12-16||Mark adds 'do not defraud', which is not one of the Ten Commandments.
Mark.11.9-10|Ps.118.25-26
Mark.11.17|Isa.56.7;Jer.7.11|composite
Mark.12.10-11|Ps.118.22-23
Mark.12.19|Deut.25.5
Mark.12.26|Exod.3.6
Mark.12.29-30|Deut.6.4-5||Mark adds 'with all your mind' to the Hebrew's heart, soul and might.
Mark.12.31|Lev.19.18
Mark.12.32|Deut.4.35
Mark.12.36|Ps.110.1
Mark.13.14|Dan.9.27
Mark.13.24-25|Isa.13.10;Isa.34.4|composite
Mark.13.26|Dan.7.13
Mark.14.27|Zech.13.7||The Hebrew command 'Strike the shepherd' becomes God's own act: 'I will strike'.
Mark.14.62|Ps.110.1;Dan.7.13|composite
Mark.15.28|Isa.53.12|textual|This verse is in the King James Version but not in the earliest manuscripts.
Mark.15.34|Ps.22.1
Luke.2.23|Exod.13.2
Luke.2.24|Lev.12.8
Luke.3.4-6|Isa.40.3-5
Luke.4.4|Deut.8.3
Luke.4.8|Deut.6.13
Luke.4.10-11|Ps.91.11-12
Luke.4.12|Deut.6.16
Luke.4.18-19|Isa.61.1-2;Isa.58.6|composite|Luke inserts a line from Isaiah 58:6 and stops before 'the day of vengeance of our God'.
Luke.7.27|Mal.3.1
Luke.8.10|Isa.6.9
Luke.10.27|Deut.6.5;Lev.19.18|composite
Luke.13.35|Ps.118.26
Luke.18.20|Exod.20.12-16
Luke.19.38|Ps.118.26
Luke.19.46|Isa.56.7;Jer.7.11|composite
Luke.20.17|Ps.118.22
Luke.20.28|Deut.25.5
Luke.20.37|Exod.3.6
Luke.20.42-43|Ps.110.1
Luke.21.27|Dan.7.13
Luke.22.37|Isa.53.12
Luke.22.69|Ps.110.1
Luke.23.30|Hos.10.8
Luke.23.46|Ps.31.5
John.1.23|Isa.40.3
John.2.17|Ps.69.9
John.6.31|Ps.78.24
John.6.45|Isa.54.13
John.7.38|Isa.58.11|nosource|'As the scripture has said, out of his belly shall flow rivers of living water' matches no passage; Isaiah 58:11 and Zechariah 14:8 are the closest.
John.7.42|Mic.5.2;2Sam.7.12|composite
John.8.17|Deut.19.15
John.10.34|Ps.82.6
John.12.13|Ps.118.25-26
John.12.15|Zech.9.9
John.12.38|Isa.53.1
John.12.40|Isa.6.10
John.13.18|Ps.41.9
John.15.25|Ps.35.19;Ps.69.4
John.19.24|Ps.22.18
John.19.28|Ps.69.21
John.19.36|Exod.12.46;Num.9.12;Ps.34.20||In the Torah the rule is about the Passover lamb; Psalm 34 is about God protecting the righteous.
John.19.37|Zech.12.10||John follows the Hebrew 'they will look on me whom they pierced', not the Septuagint ('because they mocked').
Acts.1.20|Ps.69.25;Ps.109.8|composite
Acts.2.17-21|Joel.2.28-32||Peter's version adds 'in the last days' and 'and they shall prophesy'.
Acts.2.25-28|Ps.16.8-11||The argument depends on the Septuagint's 'corruption'; the Hebrew 'the pit' means the grave.
Acts.2.31|Ps.16.10
Acts.2.34-35|Ps.110.1
Acts.3.22-23|Deut.18.15;Deut.18.19;Lev.23.29|composite
Acts.3.25|Gen.22.18;Gen.12.3
Acts.4.11|Ps.118.22
Acts.4.25-26|Ps.2.1-2
Acts.7.3|Gen.12.1||Stephen places the call in Mesopotamia, before Haran; Genesis places it in Haran.
Acts.7.6-7|Gen.15.13-14;Exod.3.12|composite
Acts.7.27-28|Exod.2.14
Acts.7.32|Exod.3.6
Acts.7.33-34|Exod.3.5;Exod.3.7-8;Exod.3.10
Acts.7.35|Exod.2.14
Acts.7.37|Deut.18.15
Acts.7.40|Exod.32.1
Acts.7.42-43|Amos.5.25-27||Follows the Septuagint ('Moloch', 'Rephan') and changes 'beyond Damascus' to 'beyond Babylon'.
Acts.7.49-50|Isa.66.1-2
Acts.8.32-33|Isa.53.7-8||Follows the Septuagint, which differs sharply from the Hebrew in verse 8.
Acts.13.22|Ps.89.20;1Sam.13.14|composite
Acts.13.33|Ps.2.7
Acts.13.34|Isa.55.3
Acts.13.35|Ps.16.10
Acts.13.41|Hab.1.5||Follows the Septuagint's 'you scoffers'; the Hebrew has 'among the nations'.
Acts.13.47|Isa.49.6
Acts.15.16-17|Amos.9.11-12||The argument needs the Septuagint ('the rest of mankind may seek'); the Hebrew says Israel will 'possess the remnant of Edom'.
Acts.23.5|Exod.22.28
Acts.28.26-27|Isa.6.9-10
Rom.1.17|Hab.2.4||The Hebrew is 'the righteous shall live by his faithfulness'; Paul drops 'his'.
Rom.2.24|Isa.52.5||In Isaiah the name is blasphemed because of Israel's oppressors; Paul blames Israel itself.
Rom.3.4|Ps.51.4
Rom.3.10-12|Ps.14.1-3;Ps.53.1-3
Rom.3.13|Ps.5.9;Ps.140.3|composite
Rom.3.14|Ps.10.7
Rom.3.15-17|Isa.59.7-8
Rom.3.18|Ps.36.1
Rom.4.3|Gen.15.6
Rom.4.7-8|Ps.32.1-2
Rom.4.17|Gen.17.5
Rom.4.18|Gen.15.5
Rom.7.7|Exod.20.17
Rom.8.36|Ps.44.22
Rom.9.7|Gen.21.12
Rom.9.9|Gen.18.10;Gen.18.14|composite
Rom.9.12|Gen.25.23
Rom.9.13|Mal.1.2-3
Rom.9.15|Exod.33.19
Rom.9.17|Exod.9.16
Rom.9.25|Hos.2.23||In Hosea the words are about the northern kingdom of Israel; Paul applies them to Gentiles.
Rom.9.26|Hos.1.10
Rom.9.27-28|Isa.10.22-23
Rom.9.29|Isa.1.9
Rom.9.33|Isa.28.16;Isa.8.14|composite
Rom.10.5|Lev.18.5
Rom.10.6-8|Deut.30.12-14||Paul rewrites the passage; in Deuteronomy 'the word is near you' means the commandment, which is not too hard to keep.
Rom.10.11|Isa.28.16
Rom.10.13|Joel.2.32
Rom.10.15|Isa.52.7
Rom.10.16|Isa.53.1
Rom.10.18|Ps.19.4
Rom.10.19|Deut.32.21
Rom.10.20|Isa.65.1
Rom.10.21|Isa.65.2
Rom.11.3|1Kgs.19.10
Rom.11.4|1Kgs.19.18
Rom.11.8|Deut.29.4;Isa.29.10|composite
Rom.11.9-10|Ps.69.22-23
Rom.11.26-27|Isa.59.20-21;Isa.27.9|composite|The Hebrew says the redeemer comes 'to Zion'; Paul (with the Septuagint's 'for Zion's sake') has him come 'from Zion'.
Rom.11.34|Isa.40.13
Rom.11.35|Job.41.11
Rom.12.19|Deut.32.35
Rom.12.20|Prov.25.21-22
Rom.13.9|Exod.20.13-17;Lev.19.18|composite
Rom.14.11|Isa.45.23;Isa.49.18|composite
Rom.15.3|Ps.69.9
Rom.15.9|Ps.18.49
Rom.15.10|Deut.32.43||Follows the Septuagint; the Hebrew reads 'Rejoice, O nations, his people'.
Rom.15.11|Ps.117.1
Rom.15.12|Isa.11.10||Follows the Septuagint's 'in him the Gentiles will hope'; the Hebrew says the nations will seek him.
Rom.15.21|Isa.52.15
1Cor.1.19|Isa.29.14
1Cor.1.31|Jer.9.24
1Cor.2.9|Isa.64.4|nosource|No passage matches; Isaiah 64:4 is the nearest. Origen said it came from the lost Apocalypse of Elijah.
1Cor.2.16|Isa.40.13
1Cor.3.19|Job.5.13
1Cor.3.20|Ps.94.11||The psalm says the thoughts 'of man' are futile; Paul writes 'of the wise'.
1Cor.5.13|Deut.17.7
1Cor.6.16|Gen.2.24
1Cor.9.9|Deut.25.4
1Cor.10.7|Exod.32.6
1Cor.10.26|Ps.24.1
1Cor.14.21|Isa.28.11-12
1Cor.15.27|Ps.8.6
1Cor.15.32|Isa.22.13
1Cor.15.45|Gen.2.7||Paul adds 'first' and 'Adam' to Genesis's 'man became a living being'.
1Cor.15.54|Isa.25.8
1Cor.15.55|Hos.13.14||In Hosea God summons death's plagues against Ephraim; Paul turns it into a taunt of death defeated.
2Cor.4.13|Ps.116.10
2Cor.6.2|Isa.49.8
2Cor.6.16|Lev.26.12;Ezek.37.27|composite
2Cor.6.17|Isa.52.11
2Cor.6.18|2Sam.7.14|composite|'Sons' becomes 'sons and daughters'.
2Cor.8.15|Exod.16.18
2Cor.9.9|Ps.112.9
2Cor.10.17|Jer.9.24
2Cor.13.1|Deut.19.15
Gal.3.6|Gen.15.6
Gal.3.8|Gen.12.3
Gal.3.10|Deut.27.26||Paul's 'all things written in the book' follows the Septuagint's added 'all'.
Gal.3.11|Hab.2.4
Gal.3.12|Lev.18.5
Gal.3.13|Deut.21.23||The Torah law is about the body of an executed criminal hung on a tree.
Gal.3.16|Gen.12.7||Paul argues from the singular 'seed', which in Hebrew is a collective noun meaning descendants.
Gal.4.27|Isa.54.1
Gal.4.30|Gen.21.10
Gal.5.14|Lev.19.18
Eph.4.8|Ps.68.18||The psalm says God 'received gifts among men'; Ephesians says he 'gave gifts to men'.
Eph.4.26|Ps.4.4
Eph.5.31|Gen.2.24
Eph.6.2-3|Exod.20.12
1Tim.5.18|Deut.25.4
2Tim.2.19|Num.16.5
Heb.1.5|Ps.2.7;2Sam.7.14|composite
Heb.1.6|Deut.32.43||Follows the Septuagint's longer text; the Hebrew (Masoretic) has no such line, though a Dead Sea Scroll has one like it.
Heb.1.7|Ps.104.4
Heb.1.8-9|Ps.45.6-7
Heb.1.10-12|Ps.102.25-27
Heb.1.13|Ps.110.1
Heb.2.6-8|Ps.8.4-6||Follows the Septuagint's 'lower than the angels'; the Hebrew says 'a little lower than God (elohim)'.
Heb.2.12|Ps.22.22
Heb.2.13|Isa.8.17-18
Heb.3.7-11|Ps.95.7-11
Heb.4.4|Gen.2.2
Heb.5.5|Ps.2.7
Heb.5.6|Ps.110.4
Heb.6.14|Gen.22.17
Heb.8.5|Exod.25.40
Heb.8.8-12|Jer.31.31-34||Follows the Septuagint ('I disregarded them'); the Hebrew says 'though I was a husband to them'.
Heb.9.20|Exod.24.8
Heb.10.5-7|Ps.40.6-8||Follows the Septuagint's 'a body you prepared for me'; the Hebrew says 'ears you have dug for me'.
Heb.10.16-17|Jer.31.33-34
Heb.10.30|Deut.32.35-36
Heb.10.37-38|Hab.2.3-4||Follows the Septuagint, which turns Habakkuk's coming vision into a coming person ('he who is coming').
Heb.11.18|Gen.21.12
Heb.11.21|Gen.47.31||Follows the Septuagint's 'staff' (mattē); the Hebrew vowels read 'bed' (mittah).
Heb.12.5-6|Prov.3.11-12
Heb.12.20|Exod.19.12-13
Heb.12.21|Deut.9.19
Heb.12.26|Hag.2.6
Heb.13.5|Deut.31.6
Heb.13.6|Ps.118.6
Jas.2.8|Lev.19.18
Jas.2.11|Exod.20.13-14
Jas.2.23|Gen.15.6
Jas.4.5||nosource|'The scripture says, He yearns jealously over the spirit' matches no known passage.
Jas.4.6|Prov.3.34
1Pet.1.16|Lev.19.2
1Pet.1.24-25|Isa.40.6-8
1Pet.2.6|Isa.28.16
1Pet.2.7|Ps.118.22
1Pet.2.8|Isa.8.14
1Pet.2.22|Isa.53.9
1Pet.3.10-12|Ps.34.12-16
1Pet.4.18|Prov.11.31||Follows the Septuagint ('if the righteous is scarcely saved'); the Hebrew says the righteous are repaid on earth.
1Pet.5.5|Prov.3.34
2Pet.2.22|Prov.26.11
Jude.1.14-15||outside|Quotes 1 Enoch 1:9, a Jewish book outside the Hebrew Bible, as a prophecy of 'Enoch, the seventh from Adam'.
Rev.2.27|Ps.2.9||Follows the Septuagint's 'shepherd (rule) them'; the Hebrew vowels read 'break them'.
"""

items = []
for line in RAW.strip().splitlines():
    parts = (line.split("|") + ["", "", ""])[:4]
    nt, ot, flag, note = [p.strip() for p in parts]
    items.append({"id": re.sub(r"[^A-Za-z0-9]+", "-", nt).strip("-").lower(), "nt": nt, "ot": [o for o in ot.split(";") if o], "flag": flag or None, "note": note or None})
ids = [x["id"] for x in items]
assert len(ids) == len(set(ids)), [i for i in ids if ids.count(i) > 1]
FLAGS = {
    "composite": ["Several passages combined", "#6a1b9a"],
    "attrib": ["Credited to the wrong book", "#c62828"],
    "nosource": ["No matching passage", "#c62828"],
    "textual": ["Added to the text later", "#78909c"],
    "outside": ["Quotes a book outside the Hebrew Bible", "#ef6c00"],
}
out = {
    "intro": "Every direct quotation of the Hebrew Bible in the New Testament, following the standard indexes of quotations (such as the one in the UBS Greek New Testament). Allusions and echoes without a quotation are not included. For each one the site compares the New Testament's Greek with the Greek Septuagint automatically, and notes known differences from the Hebrew.",
    "flags": FLAGS, "items": items,
}
json.dump(out, open("site/nt-quotes.json", "w"), ensure_ascii=False, indent=1)
print(len(items), "quotations;", sum(1 for x in items if x["note"]), "with notes;", {k: sum(1 for x in items if x["flag"] == k) for k in FLAGS})
