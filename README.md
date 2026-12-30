# Bible Sources

A Bible study web app and landing page:

- **`site/index.html`**: the public webpage
- **`site/app/`**: the app (installable on Android and iPhone from the browser, and works offline for chapters you've read)

## What the app does

The tabs are Read, Study (the research tools), Search, Plans, Saved and More. On phones they sit at the bottom like a normal app. First-time users get a short welcome, and you can swipe to change chapter.

- **Translations:** about 35 freely licensed Bibles in 20 languages. English: KJV, BSB, LSV, ASV, WEB, JPS Tanakh 1917, Masoretic English Tanakh, Webster, Geneva, Douay-Rheims. Plus the Aleppo Codex (Hebrew), the Textus Receptus (Greek) and the Latin Vulgate, and Arabic, Chinese, Czech, Dutch, Esperanto, French, German, Hungarian, Italian, Polish, Portuguese, Romanian, Russian, Swedish, Ukrainian and Vietnamese. You choose separately for the Old and New Testament, and any number show side by side.
- **Every other translation:** the translation picker can search the HelloAO Free Use Bible API's library of about 1,500 Bibles in more than 1,100 languages and add any of them as a column. These are loaded a chapter at a time, so they need an internet connection and aren't part of search.
- **Hebrew in its historical scripts:** switch the Hebrew between Paleo-Hebrew (First Temple era), consonants only (as in the Dead Sea Scrolls), vowels only, and the full Masoretic text.
- **Listen:** the full chapter in Hebrew or Greek, read aloud with the verse lit up as it's read. Modern Hebrew and modern Greek use the phone's own voices. Ancient pronunciation (Biblical Hebrew, Erasmian Greek) is a reconstruction read by a Spanish voice, for its clear vowels.
- **Explanations:** verse-by-verse context notes as footnotes, plus an introduction to each chapter. The default is the Tyndale Open Study Notes; you can switch to Keil & Delitzsch (Hebrew scholarship on the Old Testament), John Gill (Jewish and rabbinic background), Jamieson-Fausset-Brown, Matthew Henry, Adam Clarke or John Calvin. All come from the HelloAO Free Use Bible API.
- **Footnotes:** small letters in the text open notes. Key Hebrew and Greek words (YHWH, nephesh, ḥesed, Sheol, aiōnios…) get what the original means, its ancient setting, and the scholars who've written on it. History checks, archaeology, textual differences, contradictions and hard passages are footnoted too.
- **History:** a timeline with traditional and scholarly dates, background for all 66 books, 22 archaeological finds tied to passages, and 39 biblical claims rated against the historical record (confirmed / partly / debated / no evidence / conflicts).
- **Topic:** type any subject and the app gathers the Hebrew and Greek words for it and every verse that uses them, plus a text search in any translation and language. Verses are sorted into "affirms" and "negates" (negation detected in the Hebrew and Greek as well as the translation), and the closest pairs are offered as possible contradictions.

- **Read:** English (KJV, ASV, WEB, Geneva) beside the Hebrew OT and Greek NT, with English glosses under each word, plus the Septuagint in Greek and English. Septuagint psalm numbers are converted automatically.
- **Tap a word:** see its transliteration, grammar in plain English, Strong's number, lexicon entry, and every verse that uses it. Greek words that are missing from some editions (e.g. not in the Textus Receptus) are flagged.
- **Tap a verse number:** cross references (OpenBible.info, ranked by votes), highlight, bookmark, note, copy.
- **Differences:** a cross-section table of places where the Hebrew (MT), the Septuagint and New Testament quotations differ. Each entry has a factual summary, Dead Sea Scroll evidence where relevant, and the actual texts. You can record your own verdict on each one. Entries live in `site/differences.json`, so you can add more.
- **Hebrew ↔ Septuagint highlighting:** every Old Testament verse is compared automatically, with words only in the Hebrew shown in orange and words only in the Septuagint in green. Each verse gets a rating (major or smaller difference, not in the Septuagint), and Septuagint-only verses are listed. "Scan whole book" ranks every difference in a book. The comparison runs through two literal English translations (KJV from the Hebrew, Brenton from the Greek), because the Septuagint data isn't word-tagged, so a few highlights are only word choices.
- **Contradictions:** 49 passages that appear to conflict (Samuel/Kings vs Chronicles numbers, Gospel parallels, Genesis, Acts). Each shows the passages side by side with the differing words highlighted, plus common explanations and manuscript evidence, and you can record your verdict. Entries live in `site/contradictions.json`.
- **Hard passages:** 53 entries in seven groups: sexual violence, mass killing, violence against children and child sacrifice, slavery, harsh laws, treatment of women, and texts later used to justify harm. Each says what happens without graphic detail, whether the text commands, approves, condemns or only reports it, and how readers interpret it. Verses are marked in red in the reader, with a chapter warning; a toggle turns this off. Cross references into them are flagged too. Entries live in `site/hard-passages.json`.
- **Cross-reference problems:** each cross reference is checked and flagged if it's a weak link (few votes), touches a known difference or contradiction, lands where the Septuagint differs or is missing, or points to a verse that doesn't exist in the chosen translation. "Compare wording" highlights how the two passages differ.
- **Search:** words, phrases in "quotes", references (`John 3:16`), or Strong's numbers (`H7225`, `G26`).
- **Prophecies in context (new):** 56 prophecies, each with the original Hebrew passage explained — who said it, to whom, what was happening, when, why, and what it meant then — with the whole passage to read (JPS, BSB, KJV, WEB…) and links to the history behind it. Then what actually happened, how believers read it, and how critical and Jewish scholars read it. Colour-coded verdicts: matches history, written after the event, partly happened, disputed, not fulfilled as written, called off, reinterpreted by the New Testament, still expected. Entries live in `site/prophecies.json`.
- **New Testament vs the Hebrew Bible (new):** teachings (God, the Law, the Messiah, Satan, the afterlife), quotations and details where the New Testament departs from the Hebrew Bible, with the reasons. `site/nt-hebrew.json`.
- **Septuagint vs Hebrew (new):** 23 places where the Greek translators misread the Hebrew, reinterpreted it, followed a different Hebrew text (Dead Sea Scrolls), or preserved a reading the Hebrew later lost — each labelled and colour-coded, with the New Testament verses that rely on the Greek. `site/septuagint.json`.
- **People, places and events under every verse (new):** coloured chips link to Wikipedia, OpenBible.info maps and the Pleiades gazetteer.
- **Which translation? (new):** every translation rated from word-for-word to paraphrase, with recommendations. `site/translations-guide.json`.
- **Colour key (new):** the stripe beside each verse and the footnote letters use one colour per kind of note (contradiction, NT vs Hebrew, prophecy, Septuagint, text difference…).
- **Who really wrote it? (new):** 28 authorship studies — sources of the Pentateuch (J, E, P, D, with verse-level labels in Genesis 1–11), the Deuteronomistic History, the three Isaiahs, Daniel's 2nd-century date, Second Zechariah, Job, Proverbs and Amenemope, the seven authentic letters of Paul vs. the disputed and pseudonymous ones (2 Thessalonians, Colossians, Ephesians, the Pastorals), 1–2 Peter, Hebrews, Revelation, and later insertions (Mark 16:9–20, John 7:53–8:11, 1 John 5:7–8, 1 Cor 14:34–35). Each gives the evidence (vocabulary statistics, style, theology, anachronisms, manuscripts, ancient testimony), the level of agreement, the dissenting view, and the university historians and their published works. A small tag beside each verse number shows the source or author. `site/authorship.json`.
- **The oldest copies (new):** the earliest surviving manuscript of every verse — catalogue number, date, where it is held, and how and where it was found (Ketef Hinnom silver scrolls, Dead Sea Scrolls, Nash Papyrus, 𝔓52, 𝔓46, 𝔓66, 𝔓75, Codex Sinaiticus…). `site/manuscripts.json`.
- **Early Christian writings & Dead Sea Scrolls (new):** 34 writings — Apostolic Fathers, other gospels (Thomas, Peter, Mary, Judas, Nag Hammadi), the formation of the canon (Marcion, Irenaeus, Muratorian list, Eusebius, Athanasius), Josephus, Tacitus and Pliny, and the Dead Sea sect's own scrolls — each with its oldest manuscript and discovery story. `site/early-writings.json`.
- **Compare tab (new):** any verse in Hebrew/Greek word by word, the Septuagint, and every English translation side by side; plus the Bias watch — 26 documented places where English Bibles depart from or slant the original (Isaiah 7:14, Psalm 22:16, Junia, Sheol as 'hell', 2 Samuel 21:19…). `site/translation-bias.json`.
- **Hebrew → Septuagint → New Testament (new):** every quotation chain, showing which text the New Testament follows and why the Greek differs, with the history of how the Septuagint became the Christian Old Testament.
- **History outside the Bible (new):** 38 ancient inscriptions, chronicles and historians keyed to the passages they describe (Mesha Stele, Tel Dan, Sennacherib's annals, the Jerusalem Chronicle, Cyrus Cylinder, Josephus, Tacitus, Suetonius…), each marked confirms / adds / conflicts, with where the object is held and links to the source text (LacusCurtius, Project Gutenberg, Livius, ORACC, British Museum). Every entry says how its text reached us and flags interpolations and disputed wording (e.g. the Testimonium Flavianum, the Tacitus manuscript, Suetonius' "Chrestus"). `site/ancient-sources.json`.
- **Introductions to all 66 books (new):** date, traditional vs. scholarly authorship, setting and purpose. `site/book-intros.json`.
- **Modern forgeries and disputed finds (new):** the James ossuary, the "Gospel of Jesus's Wife", Secret Mark, the Museum of the Bible fragments.
- **References:** scholars' books link to library catalogue (WorldCat) records; Wikipedia links remain as background reading, marked "⚠ verify".
- **Ask (new):** a question-answering assistant. It searches the app's own research and the Hebrew/Greek/English text first, then answers with numbered links to the entries it used. Works as a smart library search with no key; with an Anthropic API key (kept in the visitor's browser) it writes full answers using Claude. Optional shared proxy: `supabase/functions/ask` + `aiProxyUrl` in `config.js`.
- **Differences from the original, highlighted (new):** in the reader (Display → "Highlight where each English translation differs from the Hebrew / Greek") and in the Compare tab, every English translation is compared word by word with a literal gloss of the Hebrew or Greek: added or changed words are highlighted, and original words left without an equivalent are listed. The Compare tab can also load every English translation in the online library.
- **Where the New Testament reads the Hebrew Bible out of context (new):** 23 passages (plus the 21 reapplied prophecies) — original setting, what the New Testament writer does with it, and whether historians see a misunderstanding or a deliberate Jewish interpretive method. Shown on the verses in the reader. `site/nt-context.json`.
- **Bias watch expanded to 46 entries,** including added verses (Acts 8:37, the doxology of Matt 6:13), Erasmus' back-translation in Rev 22:19, harmonized numbers (2 Chr 22:2, 1 Kgs 4:26), "kill" vs "murder", "only begotten", "for ever" in Psalm 23, and the "faith of Christ" debate.
- **NT vs Hebrew tab (new):** every place the New Testament quotes, retells or interprets the Hebrew Bible differently — 85 entries side by side (Hebrew Bible → New Testament), filterable by type (quoted from the Greek, out of context, prophecy reinterpreted, teaching, facts, untraceable quotations) and by book, each with the reason and both passages one tap away.
- **How faithful is my translation? (new):** translations ranked by whether they keep the original meaning in the 45 documented problem passages, tested automatically on each translation's own text at build time (`scripts/accuracy.mjs`, run in the deploy workflow), with a secondary "how literal" score from a verse-by-verse comparison with the Hebrew/Greek. Copyrighted translations (NIV, ESV, NASB, NRSV…) are rated on hand-checked passages. The Compare tab shows the meaning verdict on every translation row, including the online library.
- **Cleaner layout (new):** one "About this chapter" bar, people/places chips optional, Study page organised into five questions with a search box and a how-to guide, panels that open with a short summary and fold the detail, and a simpler tab bar (Search, Plans and Saved are under More).
- **Reading plans:** six built-in plans with progress tracking.
- **Saved:** notes, bookmarks, highlights, verdicts, and backup/restore.
- **Sync:** optional sign-in with Supabase so your data follows you across devices.

## Setup (one time)

### 1. Put it on GitHub

1. Create a new repository, for example `bible-study`.
2. Upload everything in this folder, including the hidden `.github` folder. With git:
   `git init && git add . && git commit -m "Bible Sources" && git branch -M main && git remote add origin https://github.com/<you>/bible-study.git && git push -u origin main`
3. In the repo, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
4. Go to **Actions → Build data and deploy → Run workflow**. The first run downloads the Bible data (Hebrew, Greek, Septuagint, lexicons, cross references), converts it, and publishes the site. It takes a few minutes.
5. The site will be at `https://<you>.github.io/bible-study/`, with the app at `/app/`.

**Check the first build.** Open the run log and look at the "Show build summary" step. It lists what was built and any warnings. If a source failed (for example, a file got renamed upstream), the site still deploys without that feature, and you'll see the warning there and on the app's About page.

### 2. Custom domain (optional)

Add a `CNAME` file inside `site/` containing your domain, and point the domain's DNS at GitHub Pages. This is the same setup as fishforecast.net.

### 3. Sync across devices (optional)

1. In Supabase, open the SQL editor and run `supabase/schema.sql`. It creates one `user_data` table protected by row-level security.
2. Go to **Authentication → URL Configuration** and add your site URL (e.g. `https://<you>.github.io/bible-study/app/`) to the Redirect URLs.
3. Put your project URL and anon (publishable) key in `site/app/config.js`, then commit.

Without step 3, everything is saved in the browser only. Saved → Download backup lets you move it.

## Pages for search engines

`scripts/build_pages.py` runs on every deploy and writes one page per entry (`site/e/`). It also calls `scripts/topics.py`, which gathers the data files into whole-topic pages for the questions people search: `/who-wrote-the-bible.html`, `/bible-contradictions.html`, `/septuagint-vs-masoretic-text.html` and `/apocrypha-and-lost-books.html`. These pages are not kept in git: change the wording in `topics.py` and the facts in the JSON files. Entry pages link back to their topic page, and the sitemap is updated in the same step.

## Testing locally without downloading data

```
python scripts/build_data.py --fixtures tests/fixtures --out site/data
cd site && python -m http.server 8000     # open http://localhost:8000/app/
```

The fixtures are tiny placeholder texts used to check that the parsers and the app work.

## Data sources and licenses

| Data | Source | License |
|---|---|---|
| Hebrew OT (TAHOT) and Greek NT (TAGNT), word-tagged; brief lexicons (TBESH/TBESG) | STEPBible.org / Tyndale House Cambridge | CC BY 4.0 (attribution shown in app) |
| Cross references | OpenBible.info (from the Treasury of Scripture Knowledge) | CC BY |
| Septuagint Greek and English | Brenton; Greek Orthodox text; Updated Brenton (via eBible.org) | Public domain |
| Hebrew Bible | Westminster Leningrad Codex (eBible.org), Aleppo Codex (midvash) | Public domain |
| Explanations and commentaries | Tyndale Open Study Notes (CC BY-SA 4.0) and public-domain commentaries, via bible.helloao.org | As listed in the app |
| KJV, ASV, WEB, Geneva 1599 | midvash/bible-data | Public domain |
| People, places, events per verse | Theographic Bible Metadata (Robert Rouse); OpenBible.info Bible Geocoding Data | CC BY-SA 4.0; CC BY 4.0 |
| Textual differences and contradictions | Written for this app (`site/differences.json`, `site/contradictions.json`, `site/hard-passages.json`, `site/prophecies.json`, `site/septuagint.json`, `site/nt-hebrew.json`) | Yours |

Licensed modern translations (NIV, ESV, NASB) can't be bundled. They would need a publisher license or an API key.
