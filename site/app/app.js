import { CONFIG } from "./config.js";
import { renderHebrew, hebNum, noAccents } from "./hebrew.js";
import { MODES, speak, stop as stopSpeech, speakable, availability } from "./speech.js";
import { store } from "./store.js";
import { setUiLang, uiLangDefault, initUiLangs } from "./i18n.js";
let UI_LANGS = [["en", "English"]];
import { decode } from "./morph.js";
import { compareChapter, chapterStats, level, LEVEL_LABEL, compareTexts } from "./compare.js";
import { rateVerse, LEVEL_SCORE } from "./biastest.js";
import {
  BOOKS, setBooks, book, parseOsis, fmtRef, parseUserRef, lxxChapters, lxxNote, planDays, PLANS,
} from "./refs.js";

// ---------------------------------------------------------------- tiny DOM helper
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "html") throw new Error("no raw html");
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
const $ = (s) => document.querySelector(s);
function fill(el, ...kids) {
  el.replaceChildren(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}
const main = () => $("#main");

// ---------------------------------------------------------------- data loading
const cache = new Map();
// Replaced with the commit id by the build, so every deploy fetches fresh data files.
const BUILD = "dev";
const bust = (path) => (/^https?:/.test(path) || BUILD === "dev" ? path : path + (path.includes("?") ? "&" : "?") + "b=" + BUILD);
function getJSON(path) {
  if (!cache.has(path)) {
    cache.set(path, fetch(bust(path)).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  }
  return cache.get(path);
}
const D = "../data/";
let manifest = { translations: [], lxx: [], original: {}, xref: null, errors: [] };
let diffs = { items: [], categories: {} };
let contra = { items: [], categories: {} };
let hard = { items: [], categories: {}, stances: {} };
let history = { periods: [], books: {}, artifacts: [], scripts: [], claims: [] };
let KEYWORDS = {};
let proph = { items: [], statuses: {}, categories: {} };
let lxxd = { items: [], types: {}, history: [] };
let nth = { items: [], categories: {} };
let tguide = { approaches: {}, recommend: [], items: [], outside: [] };
let curHist = null;
let curGloss = null;
let ntctx = { items: [], methods: {} };   // literal word-by-word gloss of the original, per verse, for the chapter being read
let auth = { items: [], sources: {}, consensus: {} };
let mss = { items: [] };
let intros = {};
let anc = { items: [], relations: {}, textStatus: {} };
let bias = { items: [], levels: {}, themes: {}, translations: {} };
let early = { items: [], categories: {}, dss: {} };   // people/places/events for the book being read

const textBook = (ver, b) => getJSON(`${D}texts/${ver}/${b}.json`);
const lxxBook = (id, b) => getJSON(`${D}lxx/${id}/${b}.json`);
const interlinear = (b, c) => getJSON(`${D}interlinear/${b}/${c}.json`);
const xrefBook = (b) => getJSON(`${D}xref/${b}.json`);
const lexGroup = (s) => getJSON(`${D}lex/${s.slice(0, 3)}.json`);
const occGroup = (s) => getJSON(`${D}occ/${s.slice(0, 3)}.json`);
const commentaryCh = (cid, b, c) => getJSON(`${D}commentary/${cid}/${b}/${c}.json`);
const comms = (t) => (manifest.commentaries || []).filter((x) => x.chapters && (!t || x[t.toLowerCase()]));
const noteSource = (t) => { const list = comms(t); return list.find((x) => x.id === settings.noteSource) || list[0] || null; };
/** Occurrence refs without the "!" negation marker, de-duplicated, in order. */
const occRefs = (list) => [...new Set((list || []).map((r) => r.replace(/^!/, "")))];

const verseIndex = new Map(); // ver -> Promise<Map("bi.c.v" -> text)>
function verseMap(ver) {
  if (!verseIndex.has(ver)) {
    verseIndex.set(ver, getJSON(`${D}search/${ver}.json`).then((rows) => {
      const m = new Map();
      for (const [bi, c, v, t] of rows || []) m.set(`${bi}.${c}.${v}`, t);
      m.rows = rows || [];
      return m;
    }));
  }
  return verseIndex.get(ver);
}
async function verseText(ver, ref) {
  const r = typeof ref === "string" ? parseOsis(ref) : ref;
  const b = r && book(r.b);
  if (!b) return "";
  const m = await verseMap(ver);
  if (!r.v) return m.get(`${b.i}.${r.c}.1`) || "";
  const end = r.v2 && (!r.c2 || r.c2 === r.c) ? Math.min(r.v2, r.v + 6) : r.v;
  const parts = [];
  for (let v = r.v; v <= end; v++) { const t = m.get(`${b.i}.${r.c}.${v}`); if (t) parts.push(t); }
  const out = parts.join(" ");
  if (!out && ver !== "kjv" && manifest.translations.some((t) => t.id === "kjv")) return verseText("kjv", r);
  return out;
}

// ---------------------------------------------------------------- settings
const SKEY = "bible-study:settings:v1";
const settings = Object.assign(
  { versionsOT: ["kjv"], versionsNT: ["kjv"], histLayer: false, vsOrig: false, aiModel: "claude-sonnet-5-5", original: true, gloss: true, lxx: false, lxxeng: false, compare: false, hard: true, footnotes: true, explain: true, noteSource: "tyndale",
    script: "masoretic", rate: 0.85, size: 18, theme: "auto" },
  (() => { try { return JSON.parse(localStorage.getItem(SKEY)) || {}; } catch { return {}; } })(),
);
if (settings.versions) { settings.versionsOT = settings.versionsNT = settings.versions; delete settings.versions; }
function saveSettings() { try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch {} applySettings(); }
function applySettings() {
  document.documentElement.style.setProperty("--fs", settings.size + "px");
  document.documentElement.dataset.theme = settings.theme;
}
// ---- the online library: every translation served by the HelloAO Free Use Bible API, loaded a chapter at a time
const AO = "https://bible.helloao.org/api";
let library = [];          // [{id, label, lang, langName, license, rtl, ...}]
const libById = new Map();
async function loadLibrary() {
  if (library.length) return library;
  try {
    const j = await getJSON(`${AO}/available_translations.json`);
    library = (j?.translations || []).map((t) => ({
      id: "ao:" + t.id, aoId: t.id, label: `${t.englishName || t.name}${t.name && t.englishName && t.name !== t.englishName ? ` — ${t.name}` : ""}`,
      short: t.shortName || t.id, lang: t.language, langName: t.languageEnglishName || t.languageName || t.language,
      license: t.license?.publicDomain ? "Public domain" : (t.licenseUrl ? "Open license" : ""), licenseUrl: t.licenseUrl,
      rtl: t.textDirection === "rtl", ot: true, nt: true, remote: true, books: t.numberOfBooks,
    }));
    for (const t of library) libById.set(t.id, t);
  } catch { library = []; }
  return library;
}
function flattenAO(items) {
  return (items || []).map((it) => typeof it === "string" ? it : it?.text ? it.text : it?.lineBreak ? " " : "").join(" ").replace(/\s+/g, " ").trim();
}
async function remoteRaw(id, sil, c) {
  const d = await getJSON(`${AO}/${id}/${sil}/${c}.json`);
  const arr = [];
  for (const it of d?.chapter?.content || []) if (it.type === "verse" && it.number) arr[it.number - 1] = flattenAO(it.content);
  return Array.from(arr, (x) => x || "");
}
// Library Bibles that number the Psalms as the Greek and Slavonic Bibles do (Synodal: Hebrew 51 = Psalm 50).
const LXX_PSALTER = new Set(["rus_syn"]);
// Hebrew psalm → [Greek/Slavonic psalm, first verse, last verse] pieces
function lxxPsalmPieces(c) {
  if (c <= 8 || c >= 148) return [[c]];
  if (c === 9) return [[9, 1, 21]];
  if (c === 10) return [[9, 22, 39]];
  if (c <= 113) return [[c - 1]];
  if (c === 114) return [[113, 1, 8]];
  if (c === 115) return [[113, 9, 26]];
  if (c === 116) return [[114], [115]];
  if (c <= 146) return [[c - 1]];
  if (c === 147) return [[146], [147]];
}
async function remoteChapter(id, osis, c) {
  const b = book(osis), tr = id.slice(3);
  let arr;
  if (osis === "Ps" && LXX_PSALTER.has(tr)) {
    arr = [];
    for (const [pc, v1, v2] of lxxPsalmPieces(c)) { const a = await remoteRaw(tr, b.sil, pc); arr.push(...(v1 ? a.slice(v1 - 1, v2) : a)); }
  } else arr = await remoteRaw(tr, b.sil, c);
  if (osis === "Ps") {
    // Bibles that count a psalm's heading as verses: fold the extra lines into verse 1 so verses line up with the other columns.
    const k = (await textBook("kjv", "Ps"))?.[c - 1]?.length || 0;
    if (k && arr.length > k) arr = [arr.slice(0, arr.length - k + 1).join(" "), ...arr.slice(arr.length - k + 1)];
  }
  return arr;
}
/** One chapter of any translation (built in or from the online library) as an array of verses. */
async function chapterOf(id, osis, c) {
  if (id.startsWith("ao:")) return remoteChapter(id, osis, c);
  return (await textBook(id, osis))?.[c - 1] || [];
}
const trans = (id) => manifest.translations.find((t) => t.id === id) || libById.get(id);
const primaryVer = () => [...settings.versionsNT, ...settings.versionsOT].find((v) => trans(v)?.ot && trans(v)?.nt)
  || (trans("kjv") ? "kjv" : manifest.translations[0]?.id) || "kjv";
/** Translations chosen for a testament that actually contain it. */
function chosenFor(t) {
  const list = (t === "OT" ? settings.versionsOT : settings.versionsNT).filter((x) => x.startsWith("ao:") || (trans(x) && trans(x)[t.toLowerCase()]));
  if (!list.length) { const d = manifest.translations.find((x) => x[t.toLowerCase()]); if (d) list.push(d.id); }
  return list;
}
const LANG_NAME = { en: "English", he: "Hebrew", gr: "Greek", la: "Latin", ar: "Arabic", zh: "Chinese", cs: "Czech", nl: "Dutch",
  eo: "Esperanto", fr: "French", de: "German", hu: "Hungarian", it: "Italian", pl: "Polish", pt: "Portuguese", ro: "Romanian",
  ru: "Russian", sv: "Swedish", uk: "Ukrainian", vi: "Vietnamese" };
const verLabel = (id) => manifest.translations.find((t) => t.id === id)?.label || id.toUpperCase();
const hasLxx = (id) => manifest.lxx.some((l) => l.id === id);
const lxxG = () => (hasLxx(settings.lxxG) ? settings.lxxG : "lxx");
const lxxE = () => (hasLxx(settings.lxxE) ? settings.lxxE : "lxxeng");
const lxxLabel = (id) => manifest.lxx.find((l) => l.id === id)?.label || id;

// ---------------------------------------------------------------- side panel
function openPanel(title, ...content) {
  const p = $("#panel");
  fill(p, 
    h("div", { class: "panel-head" }, h("h2", {}, title),
      h("button", { class: "icon", "aria-label": "Close", onclick: closePanel }, "✕")),
    h("div", { class: "panel-body" }, ...content, /^Welcome/.test(title) ? null : entryShare(title), /^Welcome/.test(title) ? null : correctionBox(title)),
  );
  p.classList.add("open");
  document.body.classList.add("panel-open");
  p.querySelector(".panel-body").scrollTop = 0;
}
// ---------------------------------------------------------------- "Share this entry"
// Each entry has its own page at /e/<kind>/<id>.html (built at deploy) with a proper title and preview picture.
function entryFor(title) {
  const L = [["hard", () => hard], ["prophecy", () => proph], ["authorship", () => auth], ["manuscripts", () => mss], ["early", () => early],
    ["ancient", () => anc], ["ntcontext", () => ntctx], ["septuagint", () => lxxd], ["contradictions", () => contra], ["firsts", () => firsts]];
  for (const [k, g] of L) { const x = g()?.items?.find((y) => y.title === title || y.name === title); if (x) return { kind: k, id: x.id.replace(/[^A-Za-z0-9_.-]/g, "-"), title }; }
  return null;
}
function entryShare(title, item) {
  const e = item || entryFor(title);
  if (!e) return null;
  const url = `${location.origin}/e/${e.kind}/${e.id}.html`;
  const msg = h("span", { class: "small muted" });
  return h("p", { class: "small entry-share" }, h("button", { class: "linkish small", onclick: async () => {
    if (navigator.share) { try { await navigator.share({ title: e.title, url }); return; } catch { return; } }
    try { await navigator.clipboard.writeText(url); msg.textContent = " Link copied."; } catch { msg.textContent = " " + url; }
  } }, "🔗 Share this entry"), msg);
}

// ---------------------------------------------------------------- "Suggest a correction"
// A small form at the foot of every detail panel and Good Ideas card. Suggestions go to the
// corrections table (Supabase function "suggest"), already tagged with the page and entry.
const SUGGEST_URL = "https://rkxzfzzjzrnkiyopbdke.supabase.co/functions/v1/suggest";
function correctionBox(title, item) {
  const wrap = h("div", { class: "corr" });
  const page = location.pathname + location.hash;
  const open = () => {
    const msg = h("textarea", { rows: 4, maxlength: 4000, placeholder: "What should be corrected or added? A source helps." });
    const contact = h("input", { type: "text", maxlength: 200, placeholder: "Your name or email (optional, if you'd like a reply)" });
    const trap = h("input", { type: "text", name: "website", tabindex: "-1", autocomplete: "off", class: "corr-trap", "aria-hidden": "true" });
    const status = h("p", { class: "small muted", role: "status" });
    const send = h("button", { class: "btn", onclick: async () => {
      if (msg.value.trim().length < 3) { status.textContent = "Please write a few words about what should change."; msg.focus(); return; }
      send.disabled = true; status.textContent = "Sending…";
      try {
        const r = await fetch(SUGGEST_URL, { method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ page, item: item || "", title, message: msg.value, contact: contact.value, website: trap.value, lang: document.documentElement.lang || "en" }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Could not send");
        fill(wrap, h("p", { class: "small corr-done" }, "✓ Thank you — your suggestion was sent and will be reviewed."));
      } catch (e) {
        send.disabled = false;
        status.textContent = (e.message && e.message !== "Failed to fetch" ? e.message + " " : "") + "You can also email it instead:";
        status.append(" ", h("a", { href: `mailto:chris@biblestruth.com?subject=${encodeURIComponent("Correction: " + title)}&body=${encodeURIComponent(msg.value + "\n\nPage: " + location.href)}` }, "chris@biblestruth.com"));
      }
    } }, "Send suggestion");
    fill(wrap, h("p", { class: "small" }, h("b", {}, "Suggest a correction"), " — about: ", title),
      msg, contact, trap, h("div", { class: "corr-row" }, send, h("button", { class: "linkish small", onclick: () => fill(wrap, opener) }, "Cancel")), status);
    msg.focus();
  };
  const opener = h("button", { class: "linkish small corr-open", onclick: open }, "✎ Suggest a correction");
  wrap.append(opener);
  return wrap;
}
function closePanel() { $("#panel").classList.remove("open"); document.body.classList.remove("panel-open"); }
const loading = () => h("p", { class: "muted" }, "Loading…");

function refLink(ref, label) {
  const r = parseOsis(ref);
  if (!r) return h("span", {}, ref);
  return h("a", { href: `#/read/${r.b}/${r.c}${r.v ? "/" + r.v : ""}`, onclick: closePanel }, label || fmtRef(ref));
}

// ---------------------------------------------------------------- tool finder (header search suggestions)
const TOOLS = [
  ["#/hard", "⚠", "Difficult passages", "difficult verses passages genocide massacre slaughter violence war rape slavery slave killing herem moral hard cruel"],
  ["#/discrepancies", "⇆", "New Testament vs the Hebrew Bible (85 greatest differences)", "nt new testament hebrew bible old testament differ discrepancy departs misquote"],
  ["#/allquotes", "❝", "Every NT quotation of the Hebrew Bible", "all quotations quotes quoted cites new testament old testament septuagint list every"],
  ["#/septuagint", "Λ", "Hebrew vs the Greek Septuagint", "septuagint lxx greek old testament mistranslation virgin almah"],
  ["#/compare2", "⚖", "Compare a verse in Hebrew/Greek and English", "compare translation word by word interlinear bias"],
  ["#/accuracy", "🏆", "Translation accuracy ranking", "accuracy ranking best translation faithful kjv niv esv nrsv"],
  ["#/translations", "📚", "Which translation should I read?", "translation version guide literal paraphrase recommend"],
  ["#/prophecy", "🔮", "Prophecies in their original context", "prophecy prophecies messiah failed fulfilled isaiah daniel"],
  ["#/prophecy?status=failed", "✗", "Failed prophecies", "failed prophecy unfulfilled tyre"],
  ["#/ntcontext", "⤴", "Hebrew Bible passages used out of context", "context misread quoted out of context matthew"],
  ["#/quotes", "⛓", "Quotation chains", "quotation quote chain cites"],
  ["#/nthebrew", "✡✝", "Teachings that differ", "teaching doctrine law torah hell afterlife satan trinity"],
  ["#/contradictions", "⚖", "Contradictions", "contradiction contradictions conflict inconsistent genealogy"],
  ["#/authorship", "✍", "Who really wrote it? (authorship)", "author authorship wrote moses paul pastoral pseudepigrapha documentary hypothesis"],
  ["#/books", "📘", "Introductions to the books", "book introduction date summary"],
  ["#/manuscripts", "📜", "The oldest manuscripts", "manuscript papyrus codex sinaiticus vaticanus oldest copy"],
  ["#/early", "🏺", "Early Christian writings & Dead Sea Scrolls", "dead sea scrolls qumran early christian church fathers didache gospel thomas"],
  ["#/ancient", "🗝", "Ancient sources outside the Bible", "josephus tacitus ancient historian extra biblical inscription"],
  ["#/history?tab=claims", "🏛", "The Bible vs the historical record", "history archaeology exodus historical evidence"],
  ["#/history", "⏳", "Timeline", "timeline history date when"],
  ["#/firsts", "🌱", "Good ideas the Bible introduced (and where it disagrees)", "good ideas first firsts sabbath rest slaves poor love neighbour enemies human rights dignity justice peace positive"],
  ["#/setwritten", "🕰", "When it is set vs when it was written", "timeline date written set composed when written author dating"],
  ["#/quiz", "🎯", "Quizzes: test yourself", "quiz test game questions trivia score manuscripts first written"],
  ["#/canon", "📚", "Which books are in the Bible? Every church's canon", "canon books apocrypha deuterocanonical orthodox catholic ethiopian russian greek coptic armenian maccabees tobit enoch septuagint"],
  ["#/differences", "⚑", "Text differences between manuscripts", "variant textual difference added verse disputed ending mark"],
  ["#/topic", "🔍", "Look up a topic", "topic subject theme"],
  ["#/ask", "💬", "Ask a question (BibleFacts AI)", "ask question ai biblefacts chat help prophecy claim fulfilled came true predicted test"],
  ["/tour.html", "▶", "Video tour (9 minutes)", "video tour help how to tutorial guide"],
  ["#/plans", "🗓", "Reading plans", "reading plan schedule daily"],
  ["#/saved", "★", "Saved bookmarks, highlights and notes", "saved bookmark highlight note"],
];
// Spanish search words for each tool, so the search box finds them in Spanish too
const TOOLS_ES = {
  "#/hard": "pasajes dificiles violencia genocidio masacre guerra violacion esclavitud esclavos matanza moral cruel",
  "#/discrepancies": "nuevo testamento biblia hebrea diferencias discrepancias cita mal citado",
  "#/allquotes": "todas citas citado nuevo testamento antiguo testamento septuaginta",
  "#/septuagint": "septuaginta griego antiguo testamento traduccion virgen almah",
  "#/compare2": "comparar traduccion palabra por palabra interlineal sesgo",
  "#/accuracy": "precision fidelidad clasificacion mejor traduccion",
  "#/translations": "traduccion cual leer version recomendada",
  "#/prophecy": "profecia profecias profeta cumplida cumplimiento mesias",
  "#/prophecy?status=failed": "profecias fallidas incumplidas falsa",
  "#/ntcontext": "contexto fuera de contexto nuevo testamento",
  "#/quotes": "citas cadena",
  "#/nthebrew": "ensenanzas doctrina ley mesias satanas infierno mas alla diferencias",
  "#/contradictions": "contradiccion contradicciones conflicto",
  "#/authorship": "autor autoria quien escribio escritor moises pablo daniel isaias",
  "#/books": "libros introduccion fecha escrito",
  "#/manuscripts": "manuscritos papiro codice copias antiguas rollo",
  "#/early": "rollos mar muerto qumran escritos cristianos primitivos apocrifos evangelios",
  "#/ancient": "josefo tacito fuentes antiguas inscripcion arqueologia",
  "#/history?tab=claims": "historia arqueologia pruebas historicas",
  "#/history": "linea de tiempo historia fecha cuando",
  "#/firsts": "buenas ideas primero sabado descanso esclavos pobres amor projimo enemigos derechos dignidad justicia",
  "#/setwritten": "cuando se escribio fecha linea de tiempo ambientado",
  "#/quiz": "cuestionario prueba juego preguntas",
  "#/differences": "variantes diferencias manuscritos texto",
  "#/topic": "tema asunto",
  "#/ask": "preguntar pregunta ia inteligencia artificial",
  "#/plans": "plan de lectura diario",
  "#/saved": "guardado marcadores resaltados notas",
};
const foldAcc = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function toolMatches(q, n = 5) {
  const STOP = new Set(("the a an of in on to and or is are was were do does did who what when where why how bible about for with from it this that me tell show really " +
    "el la los las un una unos unas de del en y o que es son fue quien como por para con sobre biblia dime muestra").split(" "));
  const words = foldAcc(q).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w));
  if (!words.length) return [];
  const need = Math.max(1, Math.ceil(words.length / 2));
  return TOOLS.map((t) => { const keys = foldAcc(t[2] + " " + t[3] + " " + (TOOLS_ES[t[0]] || "")).split(/[^a-z0-9]+/);
    const score = words.reduce((a, w) => a + (keys.some((k) => k.length > 2 && (k.startsWith(w) || w.startsWith(k))) ? 1 : 0), 0); return [score, t]; })
    .filter(([sc]) => sc >= need).sort((a, b) => b[0] - a[0]).map(([, t]) => t).slice(0, n);
}
// speech-to-text (Web Speech API; hidden where the browser lacks it)
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function micButton(onText, { live } = {}) {
  if (!SR) return null;
  let rec = null;
  const btn = h("button", { type: "button", class: "mic", title: "Speak instead of typing", "aria-label": "Speak instead of typing" }, "🎤");
  btn.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR();
    rec.lang = navigator.language || "en-US"; rec.interimResults = Boolean(live); rec.maxAlternatives = 1;
    btn.classList.add("on"); btn.textContent = "●";
    rec.onresult = (e) => { const r = e.results[e.results.length - 1]; onText(r[0].transcript.trim(), r.isFinal); };
    rec.onerror = (e) => { if (e.error === "not-allowed") alertMic(btn); };
    rec.onend = () => { rec = null; btn.classList.remove("on"); btn.textContent = "🎤"; };
    try { rec.start(); } catch { rec = null; btn.classList.remove("on"); btn.textContent = "🎤"; }
  };
  return btn;
}
function alertMic(btn) { btn.title = "Microphone blocked — allow it in your browser's site settings (the icon left of the address bar)."; btn.classList.add("blocked"); }
function looksLikeQuestion(q) { return /\?$/.test(q) || /^(who|what|when|where|why|how|did|does|do|is|are|was|were|can|should|explain|tell)\b/i.test(q) || q.split(/\s+/).length >= 5; }
function setupQuickSuggest() {
  const form = $("#quick"), input = form.q;
  const box = h("div", { class: "suggest", role: "listbox", hidden: true });
  form.append(box);
  const mic = micButton((t, fin) => { input.value = t; if (fin) { input.focus(); input.dispatchEvent(new Event("input")); } }, { live: true });
  if (mic) form.insertBefore(mic, box);
  let items = [], sel = -1;
  const go = (href) => { box.hidden = true; input.value = ""; input.blur(); if (href.startsWith("#")) location.hash = href; else window.open(href, "_blank", "noopener"); };
  const render = () => {
    const q = input.value.trim();
    items = [];
    if (q) {
      const ref = parseUserRef(q);
      if (ref && /\d/.test(q)) items.push([`#/read/${ref.b}/${ref.c}${ref.v ? "/" + ref.v : ""}`, "📖", `Go to ${book(ref.b)?.name || ref.b} ${ref.c}${ref.v ? ":" + ref.v : ""}`]);
      if (/^[HG]0*\d{1,5}$/i.test(q)) items.push([`#/search?q=${encodeURIComponent(q)}`, "Aא", `Word study: ${q.toUpperCase()}`]);
      const askIt = [`#/ask?q=${encodeURIComponent(q)}`, "💬", `Ask a question: “${q}”`];
      if (looksLikeQuestion(q)) items.push(askIt);
      for (const t of toolMatches(q)) items.push(t);
      items.push([`#/search?q=${encodeURIComponent(q)}`, "⌕", `Search the Bible text for “${q}”`]);
      if (!looksLikeQuestion(q)) items.push(askIt);
    }
    sel = items.length && (/\d/.test(q) || looksLikeQuestion(q)) ? 0 : -1;
    fill(box, items.map((it, i) => h("a", { class: "sg" + (i === sel ? " on" : ""), href: it[0], role: "option",
      onmousedown: (e) => { e.preventDefault(); go(it[0]); } }, h("span", { class: "sg-i" }, it[1]), h("span", {}, it[2]))));
    box.hidden = !items.length;
  };
  input.addEventListener("input", render);
  window.addEventListener("hashchange", () => { box.hidden = true; });
  input.addEventListener("focus", render);
  input.addEventListener("blur", () => setTimeout(() => (box.hidden = true), 150));
  input.addEventListener("keydown", (e) => {
    if (box.hidden || !items.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      [...box.children].forEach((c, i) => c.classList.toggle("on", i === sel));
    } else if (e.key === "Enter" && sel >= 0) { e.preventDefault(); go(items[sel][0]); }
    else if (e.key === "Escape") box.hidden = true;
  });
}

// ---------------------------------------------------------------- router
const routes = { read: viewRead, search: viewSearch, differences: viewDifferences, compare: viewCompare, contradictions: viewContradictions, topic: viewTopic, study: viewStudy, hard: viewHard, firsts: viewFirsts, history: viewHistory, prophecy: viewProphecy, prophecycheck: viewProphecyCheck, allquotes: viewAllQuotes, setwritten: viewSetWritten, accuracy: viewAccuracy, discrepancies: viewDiscrepancies, ntcontext: viewNtContext, ask: viewAsk, ancient: viewAncient, books: viewBooks, compare2: viewHebCompare, quotes: viewQuotes, authorship: viewAuthorship, manuscripts: viewManuscripts, quiz: viewQuiz, canon: viewCanon, dc: viewDc, early: viewEarly, septuagint: viewSeptuagint, nthebrew: viewNtHebrew, translations: viewTranslations, colors: viewColors, full: viewFull, plans: viewPlans,
  saved: viewSaved, settings: viewSettings, about: viewAbout, mustread: viewMustRead };
function route() {
  const [path, query] = location.hash.replace(/^#\/?/, "").split("?");
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  const name = routes[parts[0]] ? parts[0] : "read";
  const tabOf = { mustread: "study", compare: "study", differences: "study", contradictions: "study", topic: "study", hard: "hard", firsts: "firsts", history: "study", prophecy: "study", prophecycheck: "ask", allquotes: "discrepancies", setwritten: "study", ntcontext: "study", ask: "ask", ancient: "study", books: "study", quotes: "study", authorship: "study", manuscripts: "study", early: "study", septuagint: "study", nthebrew: "study", translations: "study", colors: "study", full: "read", about: "settings", search: "settings", plans: "settings", saved: "settings", accuracy: "study", discrepancies: "discrepancies", quiz: "study", canon: "study", dc: "read" };
  for (const a of document.querySelectorAll("nav a")) a.classList.toggle("active", a.dataset.r === (tabOf[name] || name));
  closePanel();
  stopSpeech();
  navCount++;
  const parent = tabOf[name];
  const crumb = $("#crumb");
  if (crumb) fill(crumb, parent && parent !== name && parent !== "read" && name !== "search" ? h("a", { class: "crumb", href: "#/" + parent,
    onclick: (e) => { if (navCount > 1) { e.preventDefault(); history.back(); } } }, "‹ Back") : null);
  const qp = new URLSearchParams(query || "");
  const done = routes[name](parts.slice(1), qp);
  window.scrollTo(0, 0);
  if (qp.get("open")) Promise.resolve(done).then(() => openEntry(name, qp.get("open")));
}
// Open one entry from a link such as #/hard?open=lot-daughters (used by the entry pages and shared links)
function openEntry(name, id) {
  if (name === "firsts") {
    setTimeout(() => { const el = document.getElementById("f-" + id); if (el) { el.open = true; el.scrollIntoView({ block: "start" }); } }, 60);
    return;
  }
  const M = { hard: [() => hard, hardPanel], prophecy: [() => proph, prophecyPanel], authorship: [() => auth, authPanel], manuscripts: [() => mss, msPanel],
    early: [() => early, earlyPanel], ancient: [() => anc, ancientPanel], ntcontext: [() => ntctx, ntctxPanel], septuagint: [() => lxxd, lxxPanel], contradictions: [() => contra, contraPanel] };
  const m = M[name], x = m?.[0]()?.items?.find((y) => y.id === id);
  if (x) m[1](x);
}
let navCount = 0;

// ---------------------------------------------------------------- small comforts
// On phones, long page introductions fold to three lines with "More"; a "Top" button
// appears on long pages; the search box gets a placeholder that fits.
function friendlyExtras() {
  const small = matchMedia("(max-width: 760px)");
  const q = $("#quick input");
  const setPh = () => { if (q) q.placeholder = small.matches ? "Search or ask…" : "Search, ask, or go to John 3:16"; };
  setPh(); small.addEventListener?.("change", setPh);
  const fold = () => {
    if (!small.matches) return;
    const m = $("main");
    if (!m) return;
    [...m.children].slice(0, 7).forEach((el) => {
      if (el.tagName !== "P" || !(el.className === "" || el.className === "lead") || el.dataset.fold || el.textContent.length < 240) return;
      el.dataset.fold = "1"; el.classList.add("clamp");
      const b = h("button", { class: "linkish small more-btn", "aria-expanded": "false", onclick: () => {
        const open = el.classList.toggle("clamp") === false;
        b.textContent = open ? "Less ▴" : "More ▾"; b.setAttribute("aria-expanded", String(open));
      } }, "More ▾");
      el.after(b);
    });
  };
  // wide tables become stacked cards on phones: give each cell its column's name
  const label = () => {
    for (const t of document.querySelectorAll("main table.xsection:not([data-lab])")) {
      const heads = [...(t.tHead?.rows[0]?.cells || t.rows[0]?.querySelectorAll("th") || [])].map((c) => c.textContent.trim());
      if (!heads.length) continue;
      t.dataset.lab = "1";
      for (const row of t.tBodies[0]?.rows || []) [...row.cells].forEach((c, i) => { if (i && heads[i]) c.dataset.label = heads[i]; });
    }
  };
  let pend = false;
  new MutationObserver(() => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; fold(); label(); }); })
    .observe($("main"), { childList: true, subtree: true });
  fold(); label();
  const top = h("button", { class: "to-top", "aria-label": "Back to top", title: "Back to top", onclick: () => window.scrollTo({ top: 0, behavior: "smooth" }) }, "↑");
  document.body.append(top);
  let tick = false;
  addEventListener("scroll", () => {
    if (tick) return; tick = true;
    requestAnimationFrame(() => { top.classList.toggle("show", scrollY > 1400 && !document.body.classList.contains("panel-open")); tick = false; });
  }, { passive: true });
}
window.addEventListener("hashchange", route);

// ---------------------------------------------------------------- reader
const LAST = "bible-study:last";
const HL_COLORS = ["yellow", "green", "blue", "pink", "orange"];

async function viewRead([b, c, v]) {
  let bk = book(b);
  if (!bk) {
    const last = (localStorage.getItem(LAST) || "John.1").split(".");
    bk = book(last[0]) || book("John"); c = last[1] || 1;
  }
  c = Math.max(1, Math.min(bk.ch, parseInt(c, 10) || 1));
  try { localStorage.setItem(LAST, `${bk.osis}.${c}`); } catch {}
  const isOT = bk.t === "OT";
  const m = main();
  fill(m, readerToolbar(bk, c), h("div", { id: "chapter" }, loading()));

  const vers = chosenFor(bk.t);
  const lxxCh = isOT ? lxxChapters(bk.osis, c) : [];
  const ns = settings.explain ? noteSource(bk.t) : null;
  const [texts, orig, lxxG, lxxE, comm] = await Promise.all([
    Promise.all(vers.map((x) => chapterOf(x, bk.osis, c))),
    settings.original || settings.footnotes || settings.vsOrig ? interlinear(bk.osis, c) : null,
    isOT && settings.lxx && hasLxx(lxxG()) ? lxxBook(lxxG(), bk.osis) : null,
    isOT && (settings.lxxeng || settings.compare) && hasLxx(lxxE()) ? lxxBook(lxxE(), bk.osis) : null,
    ns ? commentaryCh(ns.id, bk.osis, c) : null,
  ]);
  curHist = settings.histLayer && manifest.history ? { ...(await loadHist(bk.osis)), ot: isOT } : null;
  curGloss = settings.vsOrig && orig ? Object.fromEntries(Object.entries(orig).map(([k, ws]) => [k, glossOf(ws)])) : null;
  const chapterTexts = texts.map((t) => t || []);
  const origData = orig;
  const lxxVerses = (bookData) => {
    if (!bookData) return null;
    const out = {};
    lxxCh.forEach((lc, idx) => {
      const ch = bookData[String(lc)] || {};
      for (const [vn, t] of Object.entries(ch)) {
        const key = lxxCh.length > 1 ? `${lc}:${vn}` : vn;
        out[key] = t;
      }
      if (lxxCh.length > 1 && idx === 0) out.__split = true;
    });
    return out;
  };
  const lg = lxxVerses(lxxG), le = lxxVerses(lxxE);
  const split = lg?.__split || le?.__split;
  const compareOn = isOT && settings.compare && le;
  const nVerses = Math.max(0, ...chapterTexts.map((t) => t.length),
    ...Object.keys(orig || {}).map(Number),
    ...(!split && !compareOn ? [...Object.keys(lg || {}), ...Object.keys(le || {})].map(Number).filter(Boolean) : []));

  // automatic Hebrew <-> Septuagint comparison (KJV from the Hebrew vs Brenton from the Greek)
  const baseIdx = Math.max(0, vers.indexOf("kjv"));
  const cmp = isOT && settings.compare && le && chapterTexts[baseIdx]?.length
    ? compareChapter(chapterTexts[baseIdx], Object.fromEntries(Object.entries(le).filter(([k]) => !k.startsWith("__"))))
    : null;
  const cols = [
    ...vers.map((x, i) => ({ kind: "tr", id: x, base: Boolean(cmp) && i === baseIdx,
      label: (trans(x)?.remote ? trans(x).short + " · " + trans(x).langName : verLabel(x).replace(/\s*\(.*\)/, "")) + (cmp && i === baseIdx ? " — from the Hebrew" : ""), data: chapterTexts[i] })),
    ...(orig && settings.original ? [{ kind: "orig", label: isOT ? "Hebrew" : "Greek", data: orig }] : []),
    ...(lg && !split ? [{ kind: "lxx", label: "Septuagint (Greek)", data: lg }] : []),
    ...(cmp ? [{ kind: "lxxeng", cmp: true, label: "Septuagint (English) — matched", data: {} }]
      : le && !split ? [{ kind: "lxxeng", label: "Septuagint (English)", data: le }] : []),
  ];

  const here = diffs.items.filter((d) => [d.ot, ...(d.nt || [])].some((r) => {
    const p = parseOsis(r); return p && p.b === bk.osis && p.c === c;
  }));
  const diffByVerse = new Map();
  for (const d of here) for (const r of [d.ot, ...(d.nt || [])]) {
    const p = parseOsis(r);
    if (p && p.b === bk.osis && p.c === c) {
      if (!diffByVerse.has(p.v)) diffByVerse.set(p.v, []);
      if (!diffByVerse.get(p.v).includes(d)) diffByVerse.get(p.v).push(d);
    }
  }

  const notes = settings.footnotes || settings.explain ? buildFootnotes(bk, c, nVerses, origData, diffByVerse, comm, ns) : new Map();
  const note = isOT && (settings.lxx || settings.lxxeng) ? lxxNote(bk.osis, c) : "";
  const missing = [];
  if (settings.original && !orig && manifest.original?.hebrew) missing.push(`${isOT ? "Hebrew" : "Greek"} text`);
  if (isOT && settings.lxx && !lg) missing.push("Septuagint");
  const chapter = h("div", { id: "chapter", class: `cols-${cols.length}`, style: `--ncols:${cols.length}` },
    h("h1", { class: "ch-title" }, `${bk.name} ${c}`),
    bk.osis === "Ps" && tradition()?.psalms === "lxx" ? h("p", { class: "small muted ps-lxx" }, `Psalm ${psLxx(c)} in the Greek and Slavonic numbering used by the ${tradition().name} Church`) : null,
    chapterInfo(bk, c),
    chapterContextStrip(bk, c),
    comm?.i ? h("details", { class: "notice chapter-intro" }, h("summary", {}, `About ${bk.name} ${c} — ${ns.name}`), h("p", {}, comm.i)) : null,
    note ? h("p", { class: "notice" }, note) : null,
    missing.length && manifest.built ? h("p", { class: "muted small" }, `Not available for this chapter: ${missing.join(", ")}.`) : null,
    (() => {
      if (!settings.hard) return null;
      const hs = hard.items.filter((x) => x.refs.some((r) => { const p = parseOsis(r); return p && p.b === bk.osis && c >= p.c && c <= (p.c2 || p.c); }));
      return hs.length ? h("p", { class: "notice hard-notice" }, "⚠ This chapter contains: ",
        hs.map((x, i) => [i ? "; " : "", h("button", { class: "linkish", onclick: () => hardPanel(x) }, x.title)])) : null;
    })(),

    h("div", { class: "col-heads" }, h("span", {}), cols.map((col) => h("span", { class: `col-head ${col.kind}` }, col.label))),
    cmp ? compareSummary(cmp, le) : null,
    ...Array.from({ length: nVerses }, (_, i) => verseRow(bk, c, i + 1, cols, notes.get(i + 1), cmp?.verses[i + 1], le)),
    notes.size ? footnoteList(bk, c, notes) : null,
    cmp?.extra.length ? extraLxxBlock(cmp.extra) : null,
    split && !cmp ? lxxSplitBlock(lxxCh, lg, le) : null,
    bk.osis === "Ps" && c === 150 && tradBooks().some((x) => x.id === "PS151") ? h("p", { class: "notice" }, h("a", { href: "#/dc/PS151/1" }, `Psalm 151 — read it next, as in the ${tradition().name} Bible ›`)) : null,
    chapterNav(bk, c),
  );
  $("#chapter").replaceWith(chapter);
  if (v) {
    const el = document.getElementById(`v${v}`);
    if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("flash"); }
  } else window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- cross references for an entry
async function crossRefSection(refs, related, openRelated) {
  const ver = primaryVer();
  const blocks = await Promise.all(refs.slice(0, 3).map(async (r) => {
    const p = parseOsis(r);
    const xb = p && (await xrefBook(p.b));
    const list = (xb?.[`${p.c}.${p.v || 1}`] || []).slice(0, 6);
    if (!list.length) return null;
    return h("div", {}, h("div", { class: "muted small" }, `Linked to ${fmtRef(`${p.b}.${p.c}.${p.v || 1}`)}:`),
      h("ul", { class: "xrefs" }, await Promise.all(list.map(async ([to]) => h("li", {}, refLink(to), " ",
        h("span", { class: "small" }, (await verseText(ver, to)).slice(0, 180)))))));
  }));
  return [h("h3", {}, "Cross references"), blocks.filter(Boolean).length ? blocks : h("p", { class: "muted small" }, "None listed."),
    related.length ? [h("h4", {}, "Related entries"), h("div", { class: "chips" }, related.slice(0, 12).map((x) => h("button", { class: "chip", onclick: () => openRelated(x) }, x.title)))] : null];
}

// ---------------------------------------------------------------- outside links for readers
function hubSlug(osis) {
  if (osis === "Song") return "songs";
  if (osis === "Ps") return "psalms";
  return (book(osis)?.name || osis).toLowerCase().replace(/\s+/g, "_");
}
const WIKI_WARN = "Wikipedia is written and edited by volunteers and can contain errors. Verify important facts against the primary sources and university scholarship linked here.";
function extLink(href, label) {
  const wiki = /wikipedia\.org/.test(href || "");
  return h("a", { href, target: "_blank", rel: "noopener", class: `ext${wiki ? " wiki" : ""}` }, label, wiki ? h("span", { class: "wiki-warn", title: WIKI_WARN }, /Wikipedia/.test(label) ? " ⚠ verify" : " · Wikipedia ⚠ verify") : null, " ↗");
}
/** Links to read one passage on other Bible sites. */
function passageLinks(ref) {
  const p = parseOsis(ref);
  if (!p) return null;
  const v = p.v || 1;
  return h("div", { class: "ext-links small" },
    extLink(`https://www.biblegateway.com/passage/?search=${encodeURIComponent(fmtRef(ref))}&version=KJV;NIV;ESV;NRSVUE`, "Compare translations"),
    extLink(`https://biblehub.com/${hubSlug(p.b)}/${p.c}-${v}.htm`, "Commentaries (BibleHub)"),
    extLink(`https://biblehub.com/interlinear/${hubSlug(p.b)}/${p.c}-${v}.htm`, "Interlinear"),
    extLink(`https://www.stepbible.org/?q=reference=${p.b}.${p.c}.${v}`, "STEP Bible"));
}
/** "Learn more" links: curated Wikipedia articles plus searches for both sides of the debate. */
function learnMore(title, refs, wiki, kind) {
  const q = `${title} ${refs.slice(0, 2).map((r) => fmtRef(r)).join(" ")}`;
  const ddg = (extra) => `https://duckduckgo.com/?q=${encodeURIComponent(`${q} ${extra}`)}`;
  return [h("h3", {}, "Learn more"),
    h("ul", { class: "ext-list" },
      (wiki || []).map((u) => h("li", {}, extLink(u, `Wikipedia: ${decodeURIComponent(u.split("/wiki/")[1]).replace(/_/g, " ")}`))),
      h("li", {}, extLink(`https://scholar.google.com/scholar?q=${encodeURIComponent(q)}`, "Scholarly articles (Google Scholar)")),
      h("li", {}, extLink(ddg(kind === "morality" ? "Christian explanation" : "explanation apologetics"), "How Christian writers explain it")),
      h("li", {}, extLink(ddg(kind === "morality" ? "moral problem critique" : "contradiction skeptic"), "Skeptical and critical views")),
      kind === "history" ? h("li", {}, extLink(ddg("archaeology evidence"), "Archaeology and historical evidence")) : null),
    h("p", { class: "muted tiny" }, "Links open outside sites. Search results are not checked or endorsed by this app.")];
}

// ---------------------------------------------------------------- footnotes
const FN_ICON = { context: "✎", word: "א", aramaic: "𐡀", diff: "⚑", contra: "⚖", hard: "⚠", claim: "🏛", artifact: "🏺", proph: "🔮", lxxerr: "Λ", nth: "✡✝", bias: "⚖EN", ancient: "🗝", ntctx: "⤴" };
const FN_KIND = { context: "Explanation", word: "Original language", aramaic: "Aramaic", diff: "Text difference", contra: "Contradiction", hard: "Hard passage", claim: "History check", artifact: "Archaeology", proph: "Prophecy", lxxerr: "Septuagint vs Hebrew", nth: "New Testament vs Hebrew Bible", bias: "Translation bias", ancient: "Ancient source outside the Bible", ntctx: "New Testament reads the Hebrew Bible out of context" };
/** One color per kind of note, used for footnote letters, the stripe beside a verse, and the Color key page. */
const KIND_COLOR = { contra: "#d32f2f", nth: "#7b1fa2", diff: "#8a5a2b", lxxerr: "#e65100", proph: "#1e88e5", hard: "#5d4037", claim: "#3949ab", artifact: "#3949ab", word: "#2b6a8a", aramaic: "#2b6a8a", context: "#4a7c59", bias: "#ad1457", ancient: "#00695c", ntctx: "#8e24aa" };
const STRIPE_ORDER = ["contra", "bias", "ntctx", "nth", "ancient", "proph", "lxxerr", "diff", "hard", "claim", "artifact"];
function letterFor(i) { let s = ""; i++; while (i > 0) { const r = (i - 1) % 26; s = String.fromCharCode(97 + r) + s; i = Math.floor((i - 1) / 26); } return s; }
const covers = (refs, b, c, v) => refs.some((r) => refCovers(r, b, c, v));

function buildFootnotes(bk, c, nVerses, words, diffByVerse, comm, ns) {
  const out = new Map();
  const seenWord = new Set();
  let aramaicDone = false, n = 0;
  const heb = bk.t === "OT";
  for (let v = 1; v <= nVerses; v++) {
    const list = [];
    const ctext = comm?.v?.[String(v)];
    if (ctext) list.push({ kind: "context", label: `Explanation — ${ns.name}`, short: ctext, open: () => contextPanel(bk, c, v) });
    if (!settings.footnotes) { if (list.length) { list.forEach((x) => (x.letter = letterFor(n++))); out.set(v, list); } continue; }
    const ws = words?.[String(v)] || [];
    ws.forEach((w, i) => {
      const kw = KEYWORDS[w[3]];
      if (kw && !seenWord.has(w[3])) {
        seenWord.add(w[3]);
        list.push({ kind: "word", label: `${heb ? renderHebrew(w[0], "plain") : w[0]} — ${kw.word}`, short: kw.note,
          open: () => wordPanel(w, heb, `${bk.osis}.${c}.${v}`, i) });
      }
      if (heb && !aramaicDone && /^A/.test(w[4] || "")) {
        aramaicDone = true;
        list.push({ kind: "aramaic", label: "This passage is in Aramaic", short: history.aramaic || "", open: () => openPanel("Aramaic", h("p", {}, history.aramaic || "")) });
      }
    });
    for (const d of diffByVerse.get(v) || []) list.push({ kind: "diff", label: d.title, short: `Hebrew: ${d.mt} · Septuagint: ${d.lxx}`, open: () => diffPanel(d) });
    for (const x of contra.items) if (covers(x.passages.map((p) => p.ref), bk.osis, c, v)) list.push({ kind: "contra", label: x.title, short: x.passages.map((p) => `${fmtRef(p.ref)}: ${p.says}`).join(" / "), open: () => contraPanel(x) });
    if (settings.hard) for (const x of hardFor(bk.osis, c, v)) list.push({ kind: "hard", label: x.title, short: x.what, open: () => hardPanel(x) });
    for (const x of history.claims || []) if (covers(x.refs, bk.osis, c, v)) list.push({ kind: "claim", label: `${x.claim} — ${history.claimStatus?.[x.status] || x.status}`, short: x.evidence, open: () => claimPanel(x), status: x.status });
    for (const x of history.artifacts) if (covers(x.refs, bk.osis, c, v)) list.push({ kind: "artifact", label: `${x.name} (${x.date})`, short: x.what, open: () => artifactPanel(x) });
    for (const x of proph.items) {
      const isP = covers(x.prophecy, bk.osis, c, v), isF = covers(x.fulfil || [], bk.osis, c, v);
      if (isP || isF) { const st = proph.statuses[x.status] || {};
        list.push({ kind: "proph", color: st.color, label: `${isP ? "Prophecy" : "Fulfilment claimed"}: ${x.title} — ${st.label || x.status}`, short: x.says, open: () => prophecyPanel(x) }); }
    }
    for (const x of lxxd.items) if (covers([x.ref, ...(x.nt || [])], bk.osis, c, v)) {
      const ty = lxxd.types[x.type] || {};
      list.push({ kind: "lxxerr", color: ty.color, label: `Septuagint: ${x.title} — ${ty.label || x.type}`, short: `Hebrew: ${x.hebrew} · Greek: ${x.greek}`, open: () => lxxPanel(x) });
    }
    for (const x of ntctx.items) if (covers([x.nt, x.ot], bk.osis, c, v))
      list.push({ kind: "ntctx", label: `${refCovers(x.nt, bk.osis, c, v) ? "Out of its original context" : "Used out of context in the New Testament"}: ${x.title} (${ntctx.methods[x.method] || x.method})`, short: x.original, open: () => ntctxPanel(x) });
    for (const x of anc.items) if (covers(x.refs, bk.osis, c, v)) {
      const r = anc.relations[x.rel] || {};
      list.push({ kind: "ancient", color: r.color, label: `${x.source} — ${r.label}${x.text?.status === "disputed" ? " ⚠ disputed text" : ""}`, short: x.says, open: () => ancientPanel(x) });
    }
    for (const x of bias.items) if (refCovers(x.ref, bk.osis, c, v))
      list.push({ kind: "bias", label: `How English Bibles translate it: ${x.title}`, short: `Original: “${x.lit}”`, open: () => biasPanel(x) });
    for (const x of nth.items) if (covers([...x.hebrew.refs, ...x.nt.refs], bk.osis, c, v))
      list.push({ kind: "nth", label: `New Testament vs Hebrew Bible: ${x.title}`, short: x.why, open: () => nthPanel(x) });
    if (list.length) { list.forEach((x) => (x.letter = letterFor(n++))); out.set(v, list); }
  }
  return out;
}
function footnoteList(bk, c, notes) {
  return h("section", { class: "footnotes" },
    h("h2", {}, "Notes"),
    h("p", { class: "muted small" }, "Tap a letter in the text, or a note below, for the full explanation. In this chapter: ",
      Object.entries(FN_KIND).filter(([k]) => [...notes.values()].some((list) => list.some((n) => n.kind === k))).map(([k, l]) => h("span", { class: `fn-legend fn-${k}`, style: `color:${KIND_COLOR[k] || ""}` }, `${FN_ICON[k]} ${l}`)),
      h("a", { href: "#/colors", class: "small" }, " Color key ›")),
    h("ol", { class: "fn-list" }, [...notes.entries()].flatMap(([v, list]) => list.map((n) =>
      h("li", { class: `fn-${n.kind}` },
        h("span", { class: "fn-letter", style: `color:${n.color || KIND_COLOR[n.kind] || ""}` }, n.letter),
        h("div", {},
          h("button", { class: "linkish fn-title", onclick: n.open }, `${FN_ICON[n.kind]} ${n.label}`),
          h("span", { class: "muted small" }, ` · v. ${v}`),
          h("div", { class: "small fn-short" }, n.short.length > 220 ? n.short.slice(0, 220) + "…" : n.short)))))));
}
async function contextPanel(bk, c, v) {
  const list = comms(bk.t);
  const ref = `${bk.osis}.${c}.${v}`;
  const body = h("div", {}, loading());
  let current = noteSource(bk.t)?.id || list[0]?.id;
  openPanel(`Explanation — ${fmtRef(ref)}`, body);
  const draw = async () => {
    const meta = list.find((x) => x.id === current);
    const ch = meta ? await commentaryCh(meta.id, bk.osis, c) : null;
    let text = ch?.v?.[String(v)], from = v;
    if (!text && ch?.v) {   // commentaries often comment on a passage at its first verse
      for (let back = v - 1; back >= Math.max(1, v - 8); back--) if (ch.v[String(back)]) { text = ch.v[String(back)]; from = back; break; }
    }
    const verseEng = await verseText(primaryVer(), ref);
    fill(body,
      h("p", { class: "verse-quote" }, verseEng),
      h("div", { class: "chips" }, list.map((x) => h("button", { class: `chip${x.id === current ? " on" : ""}`, onclick: () => { current = x.id; draw(); } },
        x.name.replace(/ Bible Commentary| Commentary on the Whole Bible| Commentary/, "")))),
      meta ? h("p", { class: "muted small" }, meta.about) : null,
      text ? [from !== v ? h("p", { class: "muted small" }, `Note on ${fmtRef(`${bk.osis}.${c}.${from}`)}, which covers this verse:`) : null,
        h("div", { class: "commentary-text" }, text.split(/\n+/).map((p) => h("p", {}, p)))]
        : h("p", { class: "muted" }, ch ? "No note on this verse in this commentary — try another." : "This commentary isn't available for this chapter."),
      ch?.i ? h("details", {}, h("summary", {}, "Introduction to this chapter"), h("p", { class: "small" }, ch.i)) : null,
      meta ? h("p", { class: "muted tiny" }, "Source: ", meta.name, " via the HelloAO Free Use Bible API. ", meta.license ? h("a", { href: meta.license, target: "_blank", rel: "noopener" }, "License") : null,
        meta.licenseNotes ? ` — ${meta.licenseNotes}` : "") : null);
  };
  draw();
}
function claimPanel(x) {
  openPanel("History check",
    h("p", {}, h("strong", {}, x.claim)),
    h("p", {}, h("span", { class: `claim-status cs-${x.status}` }, history.claimStatus?.[x.status] || x.status)),
    h("h3", {}, "The biblical text"), h("ul", {}, x.refs.map((r) => h("li", {}, refLink(r)))),
    h("h3", {}, "Outside evidence"), h("p", {}, x.evidence),
    x.other ? [h("h3", {}, "Other views"), h("p", {}, x.other)] : null,
    x.refs.map((r) => [h("div", { class: "small" }, fmtRef(r)), passageLinks(r)]),
    learnMore(x.claim, x.refs, x.wiki, "history"),
    h("p", {}, h("a", { href: "#/history?tab=claims", onclick: closePanel }, "All history checks ›")));
}

function diffTokens(toks, side) {
  return toks.map((x) => (x.word && x.show ? h("mark", { class: `only-${side}`, title: side === "mt" ? "Not in the Septuagint here" : "Not in the Hebrew here" }, x.t) : x.t));
}
function compareSummary(cmp, le) {
  const st = chapterStats(cmp);
  return h("div", { class: "notice cmp-summary" },
    h("strong", {}, "Hebrew ↔ Septuagint: "),
    st.major + st.minor + st.missing + st.extra === 0 ? "the two texts say the same thing throughout this chapter. "
      : [st.major ? `${st.major} major difference${st.major > 1 ? "s" : ""}, ` : "",
         st.minor ? `${st.minor} smaller difference${st.minor > 1 ? "s" : ""}, ` : "",
         st.missing ? `${st.missing} verse${st.missing > 1 ? "s" : ""} not in the Septuagint, ` : "",
         st.extra ? `${st.extra} Septuagint verse${st.extra > 1 ? "s" : ""} with no Hebrew match. ` : ""],
    h("div", { class: "legend small" },
      h("mark", { class: "only-mt" }, "only in the Hebrew"), " ", h("mark", { class: "only-lxx" }, "only in the Septuagint"),
      " — compared through two literal English translations (KJV from the Hebrew, Brenton from the Greek), so a few highlights are just different word choices. ",
      h("button", { class: "linkish", onclick: () => { settings.compare = false; saveSettings(); route(); } }, "Turn off")));
}
function extraLxxBlock(extra) {
  return h("section", { class: "lxx-block" }, h("h3", {}, "Only in the Septuagint"),
    h("p", { class: "muted small" }, "These Septuagint verses in this chapter didn't match any verse of the Hebrew text (Septuagint numbering)."),
    extra.map((x) => h("div", { class: "verse lxxsplit" }, h("span", { class: "vnum static" }, x.key),
      h("div", { class: "cell lxxeng" }, h("mark", { class: "only-lxx" }, x.text)))));
}

function verseRow(bk, c, v, cols, fns, cv, le) {
  const ref = `${bk.osis}.${c}.${v}`;
  const hlist = settings.hard ? hardFor(bk.osis, c, v) : [];
  const hl = store.get("highlights", ref);
  const hasNote = Boolean(store.get("notes", ref));
  const bm = Boolean(store.get("bookmarks", ref));
  const top = STRIPE_ORDER.map((k) => (fns || []).find((n) => n.kind === k)).find(Boolean);
  const stripe = top ? (top.color || KIND_COLOR[top.kind]) : null;
  return h("div", { class: `verse${hl ? " hl-" + hl : ""}${hlist.length ? " hard" : ""}${stripe ? " striped" : ""}`, id: `v${v}`, style: stripe ? `--stripe:${stripe}` : null },
    h("button", { class: "vnum", title: "Verse tools", onclick: () => versePanel(bk, c, v) }, v,
      (() => { const sx = sectionFor(bk.osis, c, v); const src = sx && auth.sources[sx.sec[1]];
        return src && (sx.item.sections.length > 1 || bk.osis === "Gen") ? h("span", { class: "src-tag", style: `--sc:${src.color}`, title: `${src.label}${sx.sec[2] ? " — " + sx.sec[2] : ""}` }, SRC_SHORT[sx.sec[1]] || sx.sec[1]) : null; })(),
      hasNote ? h("span", { class: "dot note" }, "✎") : null, bm ? h("span", { class: "dot" }, "★") : null),
    ...cols.map((col, ci) => {
      const marks = ci === 0 && fns?.length ? h("span", { class: "fn-marks" }, fns.map((n) =>
        h("button", { class: `fn-mark fn-${n.kind}`, title: n.label, onclick: n.open, style: `color:${n.color || KIND_COLOR[n.kind] || ""}` }, n.letter))) : null;
      if (col.kind === "orig") return origCell(bk, col.data[String(v)] || [], ref);
      if (col.base && cv) return h("div", { class: "cell tr", lang: "en" }, diffTokens(cv.a, "mt"), marks);
      if (col.cmp) {
        if (!cv || cv.missingB) return h("div", { class: "cell lxxeng missing" }, cv ? "— not in the Septuagint —" : "");
        const k = cv.lxxKey;
        const shown = k !== String(v) ? h("span", { class: "lxxnum" }, `LXX ${k.includes(":") ? k.replace(":", ".") : "v. " + k} `) : null;
        return h("div", { class: "cell lxxeng", lang: "en" }, shown, diffTokens(cv.b, "lxx"));
      }
      const t = Array.isArray(col.data) ? col.data[v - 1] : col.data[String(v)];
      const tinfo = col.kind === "tr" ? trans(col.id) : null;
      const lang = col.kind === "lxx" ? "grc" : tinfo?.lang || "en";
      if (col.kind === "tr" && lang === "en" && t && curGloss?.[String(v)]) return h("div", { class: `cell ${col.kind}`, lang }, vsOrig(t, curGloss[String(v)], bk.t), marks);
      return h("div", { class: `cell ${col.kind}${tinfo?.rtl ? " rtl" : ""}`, lang, dir: tinfo?.rtl ? "rtl" : null }, t || "", marks);
    }),
    settings.histLayer ? histChips(curHist?.book?.[String(c)]?.[String(v)]) : null,
    ["major", "minor", "missing-lxx"].includes(level(cv)) ? h("div", { class: "diff-badges" },
      h("span", { class: `lvl lvl-${level(cv)}` }, LEVEL_LABEL[level(cv)])) : null,
  );
}

function origCell(bk, words, ref) {
  const heb = bk.t === "OT";
  return h("div", { class: `cell orig ${heb ? "heb" : "grk"} script-${heb ? settings.script : "greek"}`, dir: heb ? "rtl" : "ltr", lang: heb ? "hbo" : "grc" },
    words.map((w, i) => h("button", { class: "w", onclick: () => wordPanel(w, heb, ref, i) },
      h("span", { class: "wt" }, heb ? renderHebrew(w[0], settings.script) : w[0]),
      settings.gloss ? h("span", { class: "wg", dir: "ltr" }, w[2].replace(/\//g, " ").replace(/\s+/g, " ").trim()) : null)));
}

function lxxSplitBlock(lxxCh, lg, le) {
  const rows = [];
  for (const lc of lxxCh) {
    const keys = Object.keys(lg || le || {}).filter((k) => k.startsWith(`${lc}:`));
    rows.push(h("h3", {}, `Septuagint Psalm ${lc}`));
    for (const k of keys) {
      const vn = k.split(":")[1];
      rows.push(h("div", { class: "verse lxxsplit" }, h("span", { class: "vnum static" }, vn),
        lg ? h("div", { class: "cell lxx", lang: "grc" }, lg[k] || "") : null,
        le ? h("div", { class: "cell lxxeng" }, le[k] || "") : null));
    }
  }
  return h("section", { class: "lxx-block" },
    h("p", { class: "notice" }, "In the Septuagint this psalm is divided differently, so it is shown separately in its own numbering."),
    rows);
}

function readerToolbar(bk, c) {
  const bookSel = h("select", { "aria-label": "Book", onchange: (e) => (location.hash = `#/read/${e.target.value}/1`) },
    h("optgroup", { label: "Old Testament" }, BOOKS.filter((b) => b.t === "OT").map((b) =>
      h("option", { value: b.osis, selected: b.osis === bk.osis }, b.name))),
    h("optgroup", { label: "New Testament" }, BOOKS.filter((b) => b.t === "NT").map((b) =>
      h("option", { value: b.osis, selected: b.osis === bk.osis }, b.name))),
    tradBooks().length ? h("optgroup", { label: `Also in the ${tradition()?.name} Bible` }, tradBooks().map((x) => h("option", { value: "dc:" + x.id }, x.name))) : null);
  bookSel.onchange = (e) => (location.hash = e.target.value.startsWith("dc:") ? `#/dc/${e.target.value.slice(3)}/1` : `#/read/${e.target.value}/1`);
  const chSel = h("select", { "aria-label": "Chapter", onchange: (e) => (location.hash = `#/read/${bk.osis}/${e.target.value}`) },
    Array.from({ length: bk.ch }, (_, i) => h("option", { value: i + 1, selected: i + 1 === c }, i + 1)));
  const toggle = (key, label, enabled = true, hint = "") => enabled ? h("label", { class: "picker-item" },
    h("input", { type: "checkbox", checked: settings[key], onchange: (e) => { settings[key] = e.target.checked; saveSettings(); route(); } }),
    h("span", {}, label, hint ? h("span", { class: "muted small" }, ` — ${hint}`) : null)) : null;
  const key = bk.t === "OT" ? "versionsOT" : "versionsNT";
  const avail = manifest.translations.filter((t) => t[bk.t.toLowerCase()]);
  const langs = [...new Set(avail.map((t) => t.lang || "en"))];
  const chosen = chosenFor(bk.t);
  const verChips = h("details", { class: "picker" },
    h("summary", { class: "chip" }, "Translations: ",
      h("strong", {}, chosen.map((x) => (x.startsWith("ao:") ? x.slice(3) : x).toUpperCase()).join(", ") || "none"), " ▾"),
    h("div", { class: "picker-body" },
      h("p", { class: "muted small" }, `Pick any translations for the ${bk.t === "OT" ? "Old" : "New"} Testament; they show side by side. ` +
        `The ${bk.t === "OT" ? "New" : "Old"} Testament keeps its own choice.`),
      langs.map((lg) => h("div", { class: "picker-group" }, h("div", { class: "picker-lang" }, LANG_NAME[lg] || lg),
        avail.filter((t) => (t.lang || "en") === lg).map((t) => h("label", { class: "picker-item" },
          h("input", { type: "checkbox", checked: chosen.includes(t.id), onchange: (e) => {
            const cur = chosenFor(bk.t);
            settings[key] = e.target.checked ? [...cur, t.id] : cur.filter((x) => x !== t.id);
            saveSettings(); route();
          } }), h("span", {}, t.label), h("span", { class: "muted small" }, ` · ${t.license}`))))),
      h("div", { class: "picker-group" }, h("div", { class: "picker-lang" }, "Every other translation — online library"),
        h("p", { class: "muted small" }, "About 1,500 Bibles in over 1,100 languages from the HelloAO Free Use Bible API, loaded as you read. Type a language or a name:"),
        (() => {
          const box = h("div", { class: "lib-results" });
          const input = h("input", { type: "search", placeholder: "e.g. Spanish, Swahili, Young's Literal, Hebrew…", "aria-label": "Search all translations",
            oninput: async () => {
              const lib = await loadLibrary();
              const q = input.value.trim().toLowerCase();
              if (q.length < 2) { fill(box); return; }
              const hits = lib.filter((t) => `${t.label} ${t.short} ${t.langName} ${t.lang}`.toLowerCase().includes(q)).slice(0, 60);
              fill(box, hits.length ? hits.map((t) => h("label", { class: "picker-item" },
                h("input", { type: "checkbox", checked: chosen.includes(t.id), onchange: (e) => {
                  const cur = chosenFor(bk.t);
                  settings[key] = e.target.checked ? [...cur, t.id] : cur.filter((x) => x !== t.id);
                  saveSettings(); route();
                } }), h("span", {}, t.label), h("span", { class: "muted small" }, ` · ${t.langName}${t.license ? " · " + t.license : ""}`)))
                : h("p", { class: "muted small" }, "No match."));
            } });
          return [input, box];
        })(),
        chosen.filter((x) => x.startsWith("ao:")).length ? h("p", { class: "small" }, "Chosen from the library: ",
          chosen.filter((x) => x.startsWith("ao:")).map((x) => trans(x)?.short || x).join(", ")) : null)));
  const scriptSel = bk.t === "OT" && settings.original && manifest.original?.hebrew ? h("label", { class: "picker-item" }, "Hebrew script: ",
    h("select", { onchange: (e) => { settings.script = e.target.value; saveSettings(); route(); } },
      [["masoretic", "Masoretic, with accents (AD 1008)"], ["plain", "Vowels only (modern Bibles)"],
       ["consonants", "Consonants (Dead Sea Scrolls)"], ["paleo", "Paleo-Hebrew (First Temple)"]]
        .map(([v, l]) => h("option", { value: v, selected: settings.script === v }, l)))) : null;
  const fullLink = (manifest.original?.hebrew || manifest.original?.greek)
    ? h("a", { class: "chip", href: `#/full/${bk.osis}/${c}` }, "🔊 Listen", h("span", { class: "hide-sm" }, bk.t === "OT" ? " · full Hebrew" : " · full Greek")) : null;
  const hasOrig = Boolean(manifest.original?.hebrew || manifest.original?.greek);
  const display = h("details", { class: "picker" },
    h("summary", { class: "chip" }, "⚙ Display & notes ▾"),
    h("div", { class: "picker-body right" },
      h("div", { class: "picker-lang" }, "Original language"),
      toggle("original", bk.t === "OT" ? "Hebrew text" : "Greek text", hasOrig, "tap any word for its meaning"),
      toggle("gloss", "English under each word", hasOrig),
      scriptSel,
      h("div", { class: "picker-lang" }, "Compare with the original"),
      toggle("vsOrig", "Highlight where the English differs from the " + (bk.t === "OT" ? "Hebrew" : "Greek"), Boolean(manifest.original), "word by word"),
      h("div", { class: "picker-lang" }, "Notes beside the verses"),
      toggle("explain", "Explanation footnotes", comms(bk.t).length > 0, "context for each verse"),
      comms(bk.t).length > 1 ? h("label", { class: "picker-item" }, "Explanations from: ",
        h("select", { onchange: (e) => { settings.noteSource = e.target.value; saveSettings(); route(); } },
          comms(bk.t).map((x) => h("option", { value: x.id, selected: noteSource(bk.t)?.id === x.id }, x.name)))) : null,
      toggle("footnotes", "Study notes (colored letters)", true, "prophecy, history, translation and text notes"),
      toggle("hard", "Mark hard passages", hard.items.length > 0),
      toggle("histLayer", "Show people, places and events under each verse", Boolean(manifest.history), "tap one for its history"),
      bk.t === "OT" ? [h("div", { class: "picker-lang" }, "Septuagint (Greek Old Testament)"),
        toggle("lxx", "Septuagint in Greek", hasLxx(lxxG())),
        toggle("lxxeng", "Septuagint in English", hasLxx(lxxE())),
        toggle("compare", "Highlight Hebrew ↔ Septuagint differences", hasLxx(lxxE())),
        ...[["lxxG", (l) => !/English/.test(l.label), "Greek edition"], ["lxxE", (l) => /English/.test(l.label), "English edition"]].map(([key, f, lab]) => {
          const opts = manifest.lxx.filter(f);
          return opts.length > 1 ? h("label", { class: "picker-item" }, `${lab}: `, h("select", { onchange: (e) => { settings[key] = e.target.value; saveSettings(); route(); } },
            opts.map((l) => h("option", { value: l.id, selected: (key === "lxxG" ? lxxG() : lxxE()) === l.id }, l.label.replace(/^Septuagint – /, ""))))) : null;
        }),
        hasLxx(lxxE()) ? h("a", { class: "picker-item", href: `#/compare/${bk.osis}` }, `Scan all of ${bk.name} for differences ›`) : null] : null));
  return h("div", { class: "toolbar" },
    h("div", { class: "nav-row" },
      h("a", { class: "btn", href: prevHref(bk, c), "aria-label": "Previous chapter" }, "‹"),
      bookSel, chSel,
      h("a", { class: "btn", href: nextHref(bk, c), "aria-label": "Next chapter" }, "›")),
    h("div", { class: "chips" }, verChips, fullLink, display));
}
function prevHref(bk, c) {
  if (c > 1) return `#/read/${bk.osis}/${c - 1}`;
  const p = BOOKS[bk.i - 1]; return p ? `#/read/${p.osis}/${p.ch}` : `#/read/${bk.osis}/1`;
}
function nextHref(bk, c) {
  if (c < bk.ch) return `#/read/${bk.osis}/${c + 1}`;
  const n = BOOKS[bk.i + 1]; return n ? `#/read/${n.osis}/1` : `#/read/${bk.osis}/${c}`;
}
function chapterNav(bk, c) {
  return h("div", { class: "chapter-nav" },
    h("a", { class: "btn", href: prevHref(bk, c) }, "‹ Previous"),
    h("a", { class: "btn", href: nextHref(bk, c) }, "Next ›"));
}

// ---------------------------------------------------------------- verse panel
async function versePanel(bk, c, v) {
  const ref = `${bk.osis}.${c}.${v}`;
  const ver = primaryVer();
  const noteBox = h("textarea", { rows: 4, placeholder: "Your note on this verse…" }, store.get("notes", ref)?.body || "");
  const saveNote = () => { store.set("notes", ref, noteBox.value.trim() ? { body: noteBox.value.trim() } : null); route2(); };
  const route2 = () => { const scroll = window.scrollY; viewRead([bk.osis, c]).then(() => window.scrollTo(0, scroll)); };
  const xrefBox = h("div", {}, loading());
  const dlist = diffs.items.filter((d) => [d.ot, ...(d.nt || [])].includes(ref));
  const ws = (await interlinear(bk.osis, c))?.[String(v)] || [];
  const heb = bk.t === "OT";
  const ps = periodsFor(bk.osis, c);
  const ctxBox = ws.length ? h("section", { class: "verse-context" },
    h("div", { class: "muted small" }, `${heb ? "The Hebrew" : "The Greek"} of this verse${ps.length ? ` · ${ps[0].name}, ${ps[0].dates.replace(/^Traditional:\s*/, "")}` : ""}`),
    h("p", { class: `ctx ${heb ? "heb" : "grk"} script-${heb ? settings.script : "greek"}`, dir: heb ? "rtl" : "ltr" },
      ws.map((w, i) => [i ? " " : "", h("button", { class: `fw${KEYWORDS[w[3]] ? " kw" : ""}`, onclick: () => wordPanel(w, heb, ref, i) },
        heb ? renderHebrew(w[0], settings.script) : w[0])])),
    h("p", { class: "small" }, ws.map((w) => w[2].replace(/\//g, " ")).join(" · ")),
    ws.filter((w) => KEYWORDS[w[3]]).map((w) => h("p", { class: "small" }, h("strong", {}, `${KEYWORDS[w[3]].word}: `), KEYWORDS[w[3]].note)),
    h("div", { class: "row" },
      h("button", { class: "btn small", onclick: () => speak(heb ? "he-modern" : "el-modern", [{ text: speakable(heb ? "he-modern" : "el-modern", { words: ws }) }], { rate: settings.rate }).catch((e) => alert(e.message)) }, "🔊 Modern"),
      h("button", { class: "btn small", onclick: () => speak(heb ? "he-ancient" : "el-ancient", [{ text: speakable(heb ? "he-ancient" : "el-ancient", { words: ws }) }], { rate: settings.rate }).catch((e) => alert(e.message)) }, heb ? "🔊 Biblical" : "🔊 Ancient"))) : null;
  openPanel(fmtRef(ref),
    h("p", { class: "verse-quote" }, await verseText(ver, ref)),
    ctxBox,
    h("p", {}, h("a", { class: "btn", href: `#/ask?ref=${ref}`, onclick: closePanel }, "💬 Ask a question about this verse"), " ", h("a", { class: "btn", href: `#/compare2/${bk.osis}/${c}/${v}`, onclick: closePanel }, "⚖ Compare with the original")),
    earliestBox(bk.osis, c, v),
    (() => { const sx = sectionFor(bk.osis, c, v); const its = auth.items.filter((x) => x.books.includes(bk.osis));
      return its.length ? h("section", { class: "verse-auth" }, h("div", { class: "muted small" }, "Who wrote this?"),
        sx ? h("p", {}, statusChip(auth.sources[sx.sec[1]]), sx.sec[2] ? ` ${sx.sec[2]}` : "") : null,
        its.map((x) => h("p", { class: "small" }, h("button", { class: "linkish", onclick: () => authPanel(x) }, x.title), ` — ${auth.consensus[x.consensus] || ""}`))) : null; })(),
    comms(bk.t).length ? h("button", { class: "btn", onclick: () => contextPanel(bk, c, v) }, "✎ Explanations & commentary") : null,
    passageLinks(ref),
    h("div", { class: "hl-row" }, "Highlight: ",
      HL_COLORS.map((col) => h("button", { class: `swatch hl-${col}`, "aria-label": col,
        onclick: () => { store.set("highlights", ref, store.get("highlights", ref) === col ? null : col); route2(); } })),
      h("button", { class: "btn small", onclick: () => { store.set("highlights", ref, null); route2(); } }, "Clear")),
    h("div", { class: "row" },
      h("button", { class: "btn", onclick: () => {
        store.set("bookmarks", ref, store.get("bookmarks", ref) ? null : { created: new Date().toISOString() }); route2(); closePanel();
      } }, store.get("bookmarks", ref) ? "★ Remove bookmark" : "☆ Bookmark"),
      h("button", { class: "btn", onclick: async () => {
        const t = `${fmtRef(ref)} (${ver.toUpperCase()}) ${await verseText(ver, ref)}`;
        try { await navigator.clipboard.writeText(t); } catch {}
      } }, "Copy")),
    h("h3", {}, "Note"), noteBox, h("button", { class: "btn primary", onclick: saveNote }, "Save note"),
    dlist.length ? [h("h3", {}, "Textual differences"), dlist.map((d) =>
      h("button", { class: `badge cat-${d.cat}`, onclick: () => diffPanel(d) }, "⚑ ", d.title))] : null,
    h("h3", {}, "Cross references"), xrefBox);
  const xb = await xrefBook(bk.osis);
  const list = (xb && xb[`${c}.${v}`]) || [];
  if (!list.length) { fill(xrefBox, h("p", { class: "muted" }, xb ? "None listed." : "Cross references aren't available.")); return; }
  const here = await verseText(ver, ref);
  let flagged = 0;
  const items = await Promise.all(list.map(async ([to, votes], idx) => {
    const text = await verseText(ver, to);
    const flags = await xrefProblems(ref, to, votes, idx < 25);
    if (flags.length) flagged++;
    const cmpBox = h("div", {});
    return h("li", { class: flags.length ? "xref-flagged" : "" },
      refLink(to), h("span", { class: "muted small" }, ` · ${votes} vote${votes === 1 ? "" : "s"}`),
      flags.length ? h("div", { class: "xflags" }, flags.map((f) => f.open
        ? h("button", { class: `xflag xf-${f.kind}`, onclick: f.open }, f.label)
        : h("span", { class: `xflag xf-${f.kind}`, title: f.title || "" }, f.label))) : null,
      h("div", { class: "small" }, text),
      h("button", { class: "linkish small", onclick: () => {
        if (cmpBox.childNodes.length) { fill(cmpBox); return; }
        const c = compareTexts(here, text);
        fill(cmpBox, h("div", { class: "cmp-pair small" },
          h("div", {}, h("div", { class: "muted" }, fmtRef(ref)), diffTokens(c.a, "mt")),
          h("div", {}, h("div", { class: "muted" }, fmtRef(to)), diffTokens(c.b, "lxx"))));
      } }, "Compare wording"), cmpBox);
  }));
  fill(xrefBox,
    flagged ? h("p", { class: "notice small" }, `⚠ ${flagged} of ${list.length} cross references have a problem flagged below.`) : null,
    h("ol", { class: "xrefs" }, items),
    h("p", { class: "muted small" }, "Ranked by OpenBible.info community votes. Flags: weak link (few votes), textual difference or contradiction on file, Hebrew and Septuagint differ at the target verse, or the verse doesn't exist in this translation."));
}

/** Find problems with one cross reference. */
async function xrefProblems(from, to, votes, deep) {
  const flags = [];
  const r = parseOsis(to);
  const b = r && book(r.b);
  if (!b) return [{ kind: "bad", label: "Unrecognized reference" }];
  if (r.c > b.ch) return [{ kind: "bad", label: "Chapter doesn't exist" }];
  const target = await verseText(primaryVer(), to);
  if (!target) flags.push({ kind: "bad", label: `Not in ${primaryVer().toUpperCase()} (numbering differs?)` });
  if (votes < 5) flags.push({ kind: "weak", label: "Weak link", title: "Few readers voted this a useful cross reference" });
  const inRange = (x) => {
    const p = parseOsis(x);
    if (!p || p.b !== r.b) return false;
    const endC = r.c2 || r.c, endV = r.v2 || r.v;
    return (p.c > r.c || (p.c === r.c && p.v >= r.v)) && (p.c < endC || (p.c === endC && p.v <= endV));
  };
  const fromP = parseOsis(from);
  const touches = (refs) => refs.some((x) => inRange(x));
  for (const d of diffs.items) {
    const refs = [d.ot, ...(d.nt || [])];
    if (touches(refs)) flags.push({ kind: "diff", label: `⚑ ${d.title}`, open: () => diffPanel(d) });
  }
  for (const x of contra.items) {
    const refs = x.passages.map((p) => p.ref);
    const hitTo = refs.some((rr) => { const p = parseOsis(rr); return p && p.b === r.b && p.c === r.c && (!r.v || !p.v || (p.v <= (r.v2 || r.v) && r.v <= (p.v2 || p.v))); });
    const hitFrom = refs.some((rr) => { const p = parseOsis(rr); return p && fromP && p.b === fromP.b && p.c === fromP.c && p.v <= fromP.v && fromP.v <= (p.v2 || p.v); });
    if (hitTo && hitFrom) flags.push({ kind: "contra", label: `⚠ Contradiction: ${x.title}`, open: () => contraPanel(x) });
    else if (hitTo) flags.push({ kind: "contra", label: `⚠ ${x.title}`, open: () => contraPanel(x) });
  }
  for (const x of hard.items) {
    if (x.refs.some((rr) => { const p = parseOsis(rr); return p && p.b === r.b && r.v && refCovers(rr, r.b, r.c, r.v); }))
      flags.push({ kind: "hard", label: `⚠ Hard passage: ${x.title}`, open: () => hardPanel(x) });
  }
  if (deep && b.t === "OT" && hasLxx(lxxE()) && settings.compare && target) {
    const lx = await lxxBook(lxxE(), b.osis);
    const chs = lxxChapters(b.osis, r.c);
    let best = null;
    for (const lc of chs) for (const dv of [0, -1, 1]) {
      const t = lx?.[String(lc)]?.[String((r.v || 1) + dv)];
      if (!t) continue;
      const c = compareTexts(target, t);
      if (!best || c.score > best.score) best = c;
    }
    const lvl = best ? level(best) : "missing-lxx";
    if (lvl === "major" || lvl === "missing-lxx") flags.push({ kind: "lxx", label: lvl === "major" ? "Septuagint differs here" : "Not in the Septuagint",
      open: () => { closePanel(); location.hash = `#/read/${b.osis}/${r.c}/${r.v || 1}`; } });
  }
  return flags;
}

// ---------------------------------------------------------------- word panel
async function wordPanel(w, heb, ref, idx) {
  const [text, translit, gloss, strong, morph, editions] = w;
  const body = h("div", {}, loading());
  openPanel(text.replace(/\//g, ""), body);
  const lex = strong ? (await lexGroup(strong))?.[strong] : null;
  const occ = strong ? occRefs((await occGroup(strong))?.[strong]) : [];
  const ver = primaryVer();
  const occList = h("ol", { class: "occ" });
  let shown = 0;
  const more = h("button", { class: "btn small" }, "Show more");
  async function showMore() {
    const next = occ.slice(shown, shown + 25);
    shown += next.length;
    const items = await Promise.all(next.map(async (r) => h("li", { class: r === ref ? "current" : "" },
      refLink(r), " ", h("span", { class: "small" }, await verseText(ver, r)))));
    occList.append(...items);
    if (shown >= occ.length) more.remove();
  }
  more.onclick = showMore;
  const rp = parseOsis(ref);
  const verseWords = rp ? (await interlinear(rp.b, rp.c))?.[String(rp.v)] || [] : [];
  const sayBtn = (mode, label, words) => h("button", { class: "btn small", onclick: async (e) => {
    try { await speak(mode, [{ text: speakable(mode, { words }) }], { rate: settings.rate }); }
    catch (err) { e.target.textContent = err.message; }
  } }, "🔊 ", label);
  const aramaic = heb && /^A/.test(morph || "");
  fill(body,
    h("div", { class: "row" },
      sayBtn(heb ? "he-modern" : "el-modern", "Modern", [w]), sayBtn(heb ? "he-ancient" : "el-ancient", heb ? "Biblical" : "Ancient", [w])),
    aramaic ? h("p", { class: "notice small" }, "Aramaic, not Hebrew. ", history.aramaic || "") : null,
    KEYWORDS[strong] ? h("section", { class: "kw-box" },
      h("h3", {}, `${KEYWORDS[strong].word}: meaning in context`), h("p", {}, KEYWORDS[strong].note),
      KEYWORDS[strong].context ? h("p", {}, h("strong", {}, "In its ancient setting: "), KEYWORDS[strong].context) : null,
      KEYWORDS[strong].scholars ? [h("h4", {}, "Scholars"), h("ul", { class: "small" }, KEYWORDS[strong].scholars.map((x) => h("li", {}, x)))] : null) : null,
    verseWords.length ? h("section", { class: "verse-context" },
      h("div", { class: "muted small" }, `The whole verse — ${fmtRef(ref)}`),
      h("p", { class: `ctx ${heb ? "heb" : "grk"} script-${heb ? settings.script : "greek"}`, dir: heb ? "rtl" : "ltr" },
        verseWords.map((vw, i) => [i ? " " : "", h("span", { class: i === idx ? "ctx-hit" : "" }, heb ? renderHebrew(vw[0], settings.script) : vw[0])])),
      h("p", { class: "small" }, verseWords.map((vw, i) => [i ? " " : "", h("span", { class: i === idx ? "ctx-hit" : "" }, vw[2].replace(/\//g, " "))])),
      h("div", { class: "row" }, sayBtn(heb ? "he-modern" : "el-modern", "Verse, modern", verseWords),
        sayBtn(heb ? "he-ancient" : "el-ancient", heb ? "Verse, Biblical" : "Verse, ancient", verseWords))) : null,
    h("dl", { class: "word-facts" },
      h("dt", {}, "Transliteration"), h("dd", {}, translit || "—"),
      h("dt", {}, "Gloss here"), h("dd", {}, gloss.replace(/\//g, " ") || "—"),
      h("dt", {}, "Grammar"), h("dd", {}, decode(morph, heb) || "—", h("span", { class: "muted small" }, ` (${morph || "—"})`)),
      h("dt", {}, "Strong's"), h("dd", {}, strong ? h("a", { href: `#/search?q=${strong}`, onclick: closePanel }, strong) : "—"),
      editions ? [h("dt", {}, "Found in"), h("dd", {}, editionLabel(editions))] : null),
    lex ? h("section", { class: "lex" },
      h("h3", {}, h("span", { lang: heb ? "hbo" : "grc" }, lex[0]), " ", h("span", { class: "muted" }, lex[1])),
      h("p", { class: "gloss" }, lex[3]),
      lex[4] ? h("p", { class: "def" }, lex[4]) : null,
      h("p", { class: "muted small" }, "Lexicon: STEPBible.org / Tyndale House (CC BY)."))
      : h("p", { class: "muted" }, strong ? "No lexicon entry loaded." : ""),
    occ.length ? [h("h3", {}, `Used in ${occ.length} verse${occ.length > 1 ? "s" : ""}`), occList, more] : null,
  );
  if (occ.length) showMore();
}
function editionLabel(ed) {
  const names = { NA28: "Nestle-Aland 28", NA27: "NA27", Tyn: "Tyndale House GNT", SBL: "SBLGNT", WH: "Westcott-Hort",
    Treg: "Tregelles", TR: "Textus Receptus", Byz: "Byzantine" };
  const has = ed.split("+").map((x) => x.trim());
  const missing = Object.keys(names).filter((k) => !has.includes(k));
  return `${has.map((x) => names[x] || x).join(", ")}${missing.length ? ` — not in: ${missing.map((x) => names[x]).join(", ")}` : ""}`;
}

// ---------------------------------------------------------------- differences
const CAT_SHORT = { "nt-lxx": "NT follows Septuagint", "nt-mt": "NT follows Hebrew", "nt-neither": "NT matches neither",
  "mt-lxx": "Hebrew ≠ Septuagint", narrative: "NT vs OT account", book: "Whole book" };
const VERDICTS = ["", "Septuagint reading likely original", "Hebrew (MT) reading likely original",
  "NT author quoting accurately from a different text", "NT author paraphrasing / interpreting", "Error in the NT text",
  "Error in the Hebrew text", "Error in the Septuagint", "Unresolved"];

function viewDifferences(_parts, q) {
  const cat = q.get("cat") || "";
  const bk = q.get("book") || "";
  const items = diffs.items.filter((d) => (!cat || d.cat === cat) &&
    (!bk || [d.ot, ...(d.nt || [])].some((r) => parseOsis(r)?.b === bk)));
  const chip = (id, label) => h("a", { class: `chip${cat === id ? " on" : ""}`, href: `#/differences${id ? "?cat=" + id : ""}` }, label);
  fill(main(), 
    h("h1", {}, "Where the texts differ"),
    h("p", { class: "lead" },
      "A side-by-side cross-section of places where the Hebrew (Masoretic) text, the Greek Septuagint, and New Testament quotations don't say the same thing. ",
      "Each entry states the facts; your own verdict and notes are saved with it."),
    h("div", { class: "chips" }, chip("", `All (${diffs.items.length})`),
      Object.keys(diffs.categories).map((k) => chip(k, `${CAT_SHORT[k] || k} (${diffs.items.filter((d) => d.cat === k).length})`))),
    h("p", {}, h("a", { class: "btn", href: "#/compare/Gen" }, "Scan any book: Hebrew vs Septuagint, verse by verse ›")),
    bk ? h("p", { class: "notice" }, `Showing ${book(bk)?.name || bk} only. `, h("a", { href: "#/differences" }, "Show all")) : null,
    h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
      h("thead", {}, h("tr", {}, h("th", {}, "Passage"), h("th", {}, "Hebrew (MT)"), h("th", {}, "Septuagint (LXX)"),
        h("th", {}, "New Testament"), h("th", {}, "Your verdict"))),
      h("tbody", {}, items.map((d) => h("tr", { class: `cat-${d.cat}` },
        h("td", {}, h("button", { class: "linkish", onclick: () => diffPanel(d) }, d.title),
          h("div", { class: `tag cat-${d.cat}` }, CAT_SHORT[d.cat] || d.cat),
          h("div", { class: "small" }, refLink(d.ot), d.nt?.length ? [" → ", d.nt.map((r, i) => [i ? ", " : "", refLink(r)])] : null)),
        h("td", {}, d.mt || ""), h("td", {}, d.lxx || ""), h("td", {}, d.ntr || "—"),
        h("td", {}, store.get("verdicts", d.id)?.verdict || h("span", { class: "muted" }, "—"))))))),
    h("p", { class: "muted small" }, "Abbreviations: ", Object.entries(diffs.abbrev || {}).map(([k, v]) => `${k} = ${v}`).join(" · ")),
  );
}

async function diffPanel(d) {
  const ver = primaryVer();
  const verdict = store.get("verdicts", d.id) || {};
  const sel = h("select", {}, VERDICTS.map((x) => h("option", { value: x, selected: verdict.verdict === x }, x || "— choose —")));
  const notes = h("textarea", { rows: 3, placeholder: "Your reasoning…" }, verdict.note || "");
  const texts = h("div", {}, loading());
  openPanel(d.title,
    h("div", { class: `tag cat-${d.cat}` }, diffs.categories[d.cat] || d.cat),
    h("table", { class: "readings" },
      h("tr", {}, h("th", {}, "Hebrew (MT)"), h("td", {}, d.mt || "—")),
      h("tr", {}, h("th", {}, "Septuagint"), h("td", {}, d.lxx || "—")),
      d.ntr ? h("tr", {}, h("th", {}, "New Testament"), h("td", {}, d.ntr)) : null),
    d.note ? h("p", { class: "def" }, d.note) : null,
    d.scholars ? [h("h3", {}, "Scholars"), h("ul", { class: "small" }, d.scholars.map((x) => h("li", {}, x)))] : null,
    learnMore(d.title, [d.ot, ...(d.nt || [])], d.wiki, "contradiction"),
    h("h3", {}, "The texts"), texts,
    h("h3", {}, "Your verdict"), sel, notes,
    h("button", { class: "btn primary", onclick: () => {
      store.set("verdicts", d.id, sel.value || notes.value.trim() ? { verdict: sel.value, note: notes.value.trim() } : null);
      if (location.hash.startsWith("#/differences")) route(); else closePanel();
    } }, "Save verdict"));

  const blocks = [];
  const ot = parseOsis(d.ot);
  if (ot) {
    blocks.push(h("h4", {}, refLink(d.ot), ` — ${verLabel(ver)} (translated from the Hebrew)`),
      h("p", {}, await verseText(ver, d.ot)));
    const il = await interlinear(ot.b, ot.c);
    if (il?.[String(ot.v)]) blocks.push(h("div", { class: "cell orig heb", dir: "rtl", lang: "hbo" },
      il[String(ot.v)].map((w) => h("span", { class: "w static" }, h("span", { class: "wt" }, w[0].replace(/\//g, "")),
        h("span", { class: "wg", dir: "ltr" }, w[2])))));
    const lref = d.lxxref ? parseOsis(d.lxxref) : { ...ot, c: lxxChapters(ot.b, ot.c)[0] };
    for (const id of [lxxG(), lxxE()]) {
      if (!hasLxx(id)) continue;
      const bkData = await lxxBook(id, lref.b);
      const t = bkData?.[String(lref.c)]?.[String(lref.v)];
      if (t) blocks.push(h("h4", {}, `${lxxLabel(id)} — ${fmtRef(lref)} in LXX numbering`),
        h("p", { lang: /English/.test(lxxLabel(id)) ? "en" : "grc" }, t));
    }
  }
  for (const r of d.nt || []) {
    const p = parseOsis(r);
    blocks.push(h("h4", {}, refLink(r), ` — ${verLabel(ver)}`), h("p", {}, await verseText(ver, r)));
    const il = p && (await interlinear(p.b, p.c));
    if (il?.[String(p.v)]) blocks.push(h("div", { class: "cell orig grk", lang: "grc" },
      il[String(p.v)].map((w) => h("span", { class: "w static" }, h("span", { class: "wt" }, w[0]), h("span", { class: "wg" }, w[2])))));
  }
  fill(texts, ...blocks);
}

// ---------------------------------------------------------------- hard passages
function refCovers(range, b, c, v) {
  const p = parseOsis(range);
  if (!p || p.b !== b) return false;
  const c2 = p.c2 || p.c, v2 = p.v2 || p.v;
  if (c < p.c || c > c2) return false;
  if (c === p.c && v < p.v) return false;
  if (c === c2 && v > v2) return false;
  return true;
}
const hardFor = (b, c, v) => hard.items.filter((x) => x.refs.some((r) => refCovers(r, b, c, v)));
const HARD_SHORT = { god: "God's actions", sexual: "Sexual violence", massacre: "Mass killing", children: "Children", slavery: "Slavery", law: "Harsh laws", women: "Women", harm: "Used to justify harm" };
const HARD_VERDICTS = ["", "The text condemns it", "The text commands or approves it", "Reported without judgment",
  "Wrong, whatever the text intends", "Justified in its context", "Hyperbole or imagery, not literal", "Unresolved"];

/** Atrocity / hard-passage entries that match a free-text query (title, description, category, book). */
function hardMatches(query) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return hard.items;
  const syn = { atrocity: "", atrocities: "", genocide: "massacre", massacres: "massacre", slaughter: "massacre", killing: "massacre", war: "massacre", rape: "sexual", slaves: "slavery", slave: "slavery", sacrifice: "children", children: "children", women: "women", punishment: "law", stoning: "law", violence: "" };
  return hard.items.filter((x) => {
    const hay = [x.title, x.what, hard.categories[x.cat], HARD_SHORT[x.cat], x.cat, ...(x.refs || []).map(fmtRef), ...(x.views || [])].join(" ").toLowerCase();
    return terms.every((t) => (t in syn) ? (!syn[t] || x.cat === syn[t] || hay.includes(t)) : hay.includes(t));
  });
}
// ---------------------------------------------------------------- Bible firsts (good ideas, the counterpart to Difficult verses)
let firsts = null;
async function viewFirsts(_p, q) {
  if (!firsts) { fill(main(), loading()); firsts = (await getJSON("../bible-firsts.json")) || { items: [], ratings: {} }; }
  const t = q?.get("t") || "", r = q?.get("r") || "", tq = (q?.get("q") || "").toLowerCase();
  const items = firsts.items.filter((x) => (!t || x.t === t) && (!r || x.rating === r) && (!tq || JSON.stringify(x).toLowerCase().includes(tq)));
  const url = (o) => { const p = new URLSearchParams(); const v = { t, r, q: q?.get("q") || "", ...o }; for (const k in v) if (v[k]) p.set(k, v[k]); return "#/firsts" + (p.toString() ? "?" + p : ""); };
  const box = h("input", { type: "search", class: "study-search", value: q?.get("q") || "", placeholder: "Search — e.g. slaves, Sabbath, poor, peace, workers",
    onkeydown: (e) => { if (e.key === "Enter") location.hash = url({ q: box.value.trim() }); } });
  const badge = (k) => { const [l, d, c] = firsts.ratings[k] || [k, "", "#555"]; return h("span", { class: "fr-badge", style: `background:${c}`, title: d }, l); };
  const refLinks = (refs) => refs.map((x, i) => [i ? " · " : "", refLink(x)]);
  fill(main(),
    h("h1", {}, "Good ideas the Bible introduced"),
    h("p", { class: "small muted" }, "Ideas ahead of their time — and where the Bible itself disagrees"),
    h("p", { class: "lead" }, firsts.intro),
    h("p", {}, h("a", { class: "btn", href: "#/quiz/firsts" }, "🎯 Quiz: was the Bible first?"), " ", h("span", { class: "small muted" }, "Open any idea to say whether you agree.")),
    h("div", { class: "row" }, box, q?.get("q") ? h("a", { class: "btn", href: "#/firsts" }, "Clear") : null),
    h("div", { class: "chips" },
      [["", `All (${firsts.items.length})`], ["OT", `Hebrew Bible (${firsts.items.filter((x) => x.t === "OT").length})`], ["NT", `New Testament (${firsts.items.filter((x) => x.t === "NT").length})`]]
        .map(([k, l]) => h("a", { class: `chip${t === k ? " on" : ""}`, href: url({ t: k }) }, l))),
    h("div", { class: "chips" }, h("span", { class: "muted small" }, "Was it first? "),
      Object.entries(firsts.ratings).map(([k, [l, d]]) => h("a", { class: `chip${r === k ? " on" : ""}`, href: url({ r: r === k ? "" : k }), title: d }, `${l} (${firsts.items.filter((x) => x.rating === k).length})`))),
    items.length ? items.map((x) => h("details", { class: "card fr-item", id: "f-" + x.id },
      h("summary", {}, h("strong", {}, x.title), " ", badge(x.rating), h("div", { class: "small muted" }, refLinks(x.refs),
        (x.against?.length || x.againstNote) ? h("span", { class: "fr-count" }, (() => { const n = (x.against || []).length + (x.againstNote ? 1 : 0); return ` · ⚖ ${n} passage${n === 1 ? " pulls" : "s pull"} the other way`; })()) : null)),
      h("p", {}, h("strong", {}, "What it says: "), x.says),
      h("p", { class: "fr-first" }, h("strong", {}, "Was it first? "), badge(x.rating), " ", x.first || ""),
      h("p", {}, h("strong", {}, "What came before: "), x.before),
      h("p", {}, h("strong", {}, "What was new: "), x.new),
      h("p", {}, h("strong", {}, "Its legacy: "), x.legacy),
      h("p", { class: "fr-limits" }, h("strong", {}, "Its limits: "), x.limits),
      (x.against?.length || x.againstNote) ? h("div", { class: "fr-against" }, h("strong", {}, "⚖ Where the Bible pulls the other way"),
        h("ul", {},
          (x.against || []).map((id) => { const hp = hard.items.find((y) => y.id === id); return hp ? h("li", {}, h("button", { class: "linkish", onclick: () => hardPanel(hp) }, hp.title), " ", h("span", { class: "muted small" }, hp.refs.map(fmtRef).join("; "))) : null; }),
          x.againstNote ? h("li", {}, x.againstNote[0], " ", h("span", { class: "muted small" }, refLinks(x.againstNote[1]))) : null),
        h("p", { class: "small" }, h("a", { href: "#/hard" }, "All difficult passages ›"))) : null,
      h("p", { class: "small muted" }, "Sources: ", x.scholars.join("; ")),
      h("p", { class: "small" }, h("a", { href: `#/ask?q=${encodeURIComponent("Was the Bible really first with this idea: " + x.title + " (" + x.refs.map(fmtRef).join(", ") + ")?")}` }, "💬 Ask BibleFacts about this ›")), pollBox("firsts", x.id), entryShare(x.title, { kind: "firsts", id: x.id, title: x.title }), correctionBox(x.title, x.id)))
      : h("p", { class: "muted" }, "Nothing matches."),
    h("p", { class: "muted small" }, "Ratings compare the Bible with the law codes and writings that survive from Egypt, Mesopotamia, Greece and elsewhere; a new discovery could change them. For the hard side of the same texts, see ", h("a", { href: "#/hard" }, "Difficult passages"), "."));
}

function viewHard(_p, q) {
  const cat = q.get("cat") || "";
  const stance = q.get("stance") || "";
  const tq = q.get("q") || "";
  const items = hardMatches(tq).filter((x) => (!cat || x.cat === cat) && (!stance || x.stance === stance || (stance === "commanded" && x.stance === "law")));
  const chip = (id, label) => h("a", { class: `chip${cat === id ? " on" : ""}`, href: `#/hard${id ? "?cat=" + id : ""}` }, label);
  const box = h("input", { type: "search", class: "study-search", value: tq, placeholder: "Search difficult passages — e.g. Midian, children, Jericho, slavery, Judges 19",
    onkeydown: (e) => { if (e.key === "Enter") { const p = new URLSearchParams(); if (box.value.trim()) p.set("q", box.value.trim()); if (cat) p.set("cat", cat); if (stance) p.set("stance", stance); location.hash = "#/hard" + (p.toString() ? "?" + p : ""); } } });
  fill(main(),
    h("h1", {}, "Difficult passages"),
    h("p", { class: "small muted" }, "Morally difficult passages, including violence it describes or commands."),
    h("p", { class: "small" }, "For balance: ", h("a", { href: "#/firsts" }, "Good ideas the Bible introduced — and where these difficult verses pull against them ›")),
    h("div", { class: "row" }, box, tq ? h("a", { class: "btn", href: "#/hard" }, "Clear") : null),
    tq ? h("p", { class: "muted small" }, `${items.length} entr${items.length === 1 ? "y" : "ies"} match “${tq}”`) : null,
    h("p", { class: "lead" }, "Passages describing or commanding sexual violence, mass killing, violence against children, slavery and harsh punishments — and texts later used to justify harm. Each entry says what happens (without graphic detail), how the text itself presents it, and the main ways readers interpret it. These verses are marked in the reader."),
    h("div", { class: "chips" }, chip("", `All (${hard.items.length})`),
      Object.keys(hard.categories).map((k) => chip(k, `${HARD_SHORT[k] || k} (${hard.items.filter((x) => x.cat === k).length})`))),
    h("div", { class: "chips" }, h("span", { class: "muted small" }, "How the text presents it: "),
      h("a", { class: `chip${stance === "commanded" ? " on" : ""}`, href: "#/hard?stance=commanded" },
        `Commanded or given as law (${hard.items.filter((x) => x.stance === "commanded" || x.stance === "law").length})`),
      ["approved", "condemned", "reported", "imagery"].map((st) => h("a", { class: `chip${stance === st ? " on" : ""}`, href: `#/hard?stance=${st}` },
        `${hard.stances[st]?.split(";")[0] || st} (${hard.items.filter((x) => x.stance === st).length})`))),
    h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
      h("thead", {}, h("tr", {}, h("th", {}, "Passage"), h("th", {}, "What happens"), h("th", {}, "How the text presents it"), h("th", {}, "Your verdict"))),
      h("tbody", {}, items.map((x) => h("tr", {},
        h("td", {}, h("button", { class: "linkish", onclick: () => hardPanel(x) }, x.title),
          h("div", { class: "tag hard-tag" }, HARD_SHORT[x.cat] || x.cat),
          h("div", { class: "small" }, x.refs.map((r, i) => [i ? "; " : "", refLink(r)]))),
        h("td", { class: "small" }, x.what),
        h("td", {}, h("span", { class: `stance st-${x.stance}` }, hard.stances[x.stance] || x.stance)),
        h("td", {}, store.get("verdicts", "h:" + x.id)?.verdict || h("span", { class: "muted" }, "—"))))))));
}

async function hardPanel(x) {
  const ver = primaryVer();
  const key = "h:" + x.id;
  const cur = store.get("verdicts", key) || {};
  const sel = h("select", {}, HARD_VERDICTS.map((v) => h("option", { value: v, selected: cur.verdict === v }, v || "— choose —")));
  const notes = h("textarea", { rows: 3, placeholder: "Your thoughts…" }, cur.note || "");
  const body = h("div", {}, loading());
  openPanel(x.title, body);
  const texts = await Promise.all(x.refs.map((r) => verseText(ver, r)));
  fill(body,
    h("div", { class: "tag hard-tag" }, hard.categories[x.cat] || x.cat),
    h("p", {}, x.what),
    h("p", {}, h("strong", {}, "How the text presents it: "), h("span", { class: `stance st-${x.stance}` }, hard.stances[x.stance] || x.stance)),
    x.refs.map((r, i) => h("div", { class: "con-passage" }, h("h4", {}, refLink(r), h("span", { class: "muted small" }, ` · ${ver.toUpperCase()}`)),
      h("p", { class: "verse-quote" }, texts[i] || h("em", { class: "muted" }, "Text not loaded.")), passageLinks(r))),
    x.views?.length ? [h("h3", {}, "How readers interpret it"), h("ul", {}, x.views.map((v) => h("li", {}, v)))] : null,
    pollBox("hard", x.id),
    refsBlock(x.sources),
    await crossRefSection(x.refs, hard.items.filter((y) => y !== x && (y.cat === x.cat || y.stance === x.stance && y.cat !== "law")), hardPanel),
    learnMore(x.title, x.refs, x.wiki, "morality"),
    h("h3", {}, "Your verdict"), sel, notes,
    h("button", { class: "btn primary", onclick: () => {
      store.set("verdicts", key, sel.value || notes.value.trim() ? { verdict: sel.value, note: notes.value.trim() } : null);
      if (location.hash.startsWith("#/hard")) route(); else closePanel();
    } }, "Save verdict"));
}

// ---------------------------------------------------------------- study hub
function viewStudy(_p, q) {
  const n = (x) => x.toLocaleString();
  const reapplied = proph.items.filter((p) => p.status === "reapplied").length;
  // Each section answers one question a reader might have.
  const SECTIONS = [
    { title: "What does the original say?", sub: "The Hebrew and Greek behind your English Bible, and how translations handle it.", items: [
      ["#/compare2", "⚖", "Compare any verse", `The Hebrew or Greek word by word beside every English translation, with differences highlighted and ${bias.items.length} known translation problems flagged.`],
      ["#/septuagint", "Λ", "Hebrew vs the Greek Septuagint", `${lxxd.items.length} places the Greek translators misread or changed the Hebrew — and the times the Greek kept the older reading.`],
      ["#/compare/Gen", "⇄", "Scan a whole book: Hebrew vs Septuagint", "Every Old Testament verse compared automatically, biggest differences first."],
      ["#/accuracy", "🏆", "How faithful is my translation?", "Every translation ranked by whether it keeps the original meaning in the passages where it matters most."],
      ["#/translations", "📚", "Which translation should I read?", "Every translation rated from word-for-word to paraphrase, with recommendations."],
      [`#/full/Gen/1`, "🔊", "Listen in Hebrew or Greek", "Whole chapters read aloud in the original language."]] },
    { title: "Prophecy and the New Testament", sub: "What the prophets meant in their own time, and how the New Testament used them.", items: [
      ["#/discrepancies", "⇆", "New Testament vs Hebrew Bible", "Every place the New Testament quotes, retells or interprets the Hebrew Bible differently — side by side, with the reason."],
      ["#/prophecy", "🔮", "Prophecies in context", `${proph.items.length} prophecies: who said it, when and why, what actually happened, and which came true, failed or were reinterpreted.`],
      ["#/setwritten", "🕰", "When it is set vs when it was written", "A timeline of every part of the Hebrew Bible: the date of its story beside the date scholars think it was written."],
      ["#/ask", "💬", "Ask a question (AI)", "Ask anything, or test a prophecy you think came true. BibleFacts checks the Hebrew, the verses around it and the history, and answers in your language."],
      ["#/ntcontext", "⤴", "Hebrew Bible passages used out of context", `${n(ntctx.items.length + reapplied)} places where a New Testament writer reads a passage differently from its original meaning — and whether it was a misunderstanding or a known Jewish method.`],
      ["#/quotes", "⛓", "Quotation chains", "Hebrew → Greek Septuagint → New Testament: which text the New Testament followed."],
      ["#/nthebrew", "✡✝", "Teachings that differ", "God, the Law, the Messiah, Satan and the afterlife in the Hebrew Bible vs the New Testament."]] },
    { title: "Who wrote it, and when?", sub: "What historians have concluded, and the oldest copies that survive.", items: [
      ["#/mustread", "📖", "Must-read historians and authors", "The scholars we keep coming back to — starting with Brent Nongbri on the oldest Christian manuscripts — with their best books."],
      ["#/books", "📘", "Introductions to the 66 books", "When each book was written, by whom according to tradition and to historians, and why."],
      ["#/authorship", "✍", "Who really wrote it?", `${auth.items.length} studies — the sources of Genesis, the three Isaiahs, Daniel's date, the disputed and forged letters of Paul — with the evidence.`],
      ["#/manuscripts", "📜", "The oldest copies", "The earliest surviving manuscript of every verse — with a timeline you can drag through the centuries."],
      ["#/canon", "📚", "Which books are in the Bible?", "Every church's Old Testament — Orthodox, Oriental Orthodox, Catholic, Protestant — and the extra books to read in English and Greek."],
      ["#/quiz", "🎯", "Quizzes: test yourself", "Which copy is older? Was the Bible first? Which was written first? Every answer explains why."],
      ["#/early", "🏺", "Early Christian writings & the Dead Sea Scrolls", `${early.items.length} writings outside the Bible, plus modern forgeries to be aware of.`]] },
    { title: "History and archaeology", sub: "What outside evidence says about the people and events.", items: [
      ["#/ancient", "🗝", "Ancient sources outside the Bible", `${anc.items.length} inscriptions, chronicles and historians that confirm, add to or contradict the biblical account.`],
      ["#/history?tab=claims", "🏛", "The Bible vs the historical record", `${(history.claims || []).length} claims rated against archaeology and science.`],
      ["#/history", "⏳", "Timeline", "Periods, background to every book, and how the Hebrew text was written down."]] },
    { title: "Hard questions", sub: "Problems readers often ask about, with the explanations offered on all sides.", items: [
      ["#/contradictions", "⚖", "Contradictions", `${contra.items.length} passages that appear to conflict, with possible explanations.`],
      ["#/hard", "⚠", "Morally difficult passages", `${hard.items.length} passages on violence, slavery, women and more.`],
      ["#/differences", "⚑", "Text differences", `${diffs.items.length} places where the Hebrew, Greek and New Testament quotations differ.`],
      ["#/topic", "🔍", "Look up a topic", "What the whole Bible says on a subject, and where it disagrees."]] },
  ];
  const filter = (q?.get("q") || "").toLowerCase();
  const card = ([href, icon, title, text]) => h("a", { class: "card study-card", href }, h("div", { class: "study-icon" }, icon),
    h("div", {}, h("strong", {}, title), h("p", { class: "small muted" }, text)));
  const search = h("input", { type: "search", class: "study-search", placeholder: "Find a study tool… (e.g. prophecy, Paul, Septuagint)", value: filter,
    oninput: (e) => { const v = e.target.value.toLowerCase(); document.querySelectorAll(".study-card").forEach((c) => (c.style.display = c.textContent.toLowerCase().includes(v) ? "" : "none"));
      document.querySelectorAll(".study-section").forEach((sct) => (sct.style.display = [...sct.querySelectorAll(".study-card")].some((c) => c.style.display !== "none") ? "" : "none")); } });
  fill(main(), h("h1", {}, "Study"),
    h("p", { class: "lead" }, "Pick a question below. Everything here is also linked from the colored notes beside the verses as you read."),
    startHere(),
    h("div", { class: "row" }, search, h("a", { class: "btn", href: "#/ask" }, "💬 Or just ask a question"), h("a", { class: "btn", href: "/tour.html", target: "_blank", rel: "noopener" }, "▶ Watch the video tour")),
    SECTIONS.map((sct) => h("section", { class: "study-section" }, h("h2", {}, sct.title), h("p", { class: "muted small" }, sct.sub),
      h("div", { class: "study-grid" }, sct.items.map(card)))),
    h("p", { class: "small" }, h("a", { href: "#/colors" }, "🎨 What do the colors mean?")));
  if (filter) search.dispatchEvent(new Event("input"));
}
/** A short, dismissible guide for first-time readers. */
function startHere() {
  if (settings.startHidden) return h("p", { class: "small" }, h("button", { class: "linkish", onclick: () => { settings.startHidden = false; saveSettings(); route(); } }, "Show the 'how to use this app' guide"));
  const step = (n, title, text) => h("li", {}, h("strong", {}, title), h("div", { class: "small" }, text));
  return h("section", { class: "card start-here" },
    h("div", { class: "row space" }, h("h2", {}, "How to use this app"), h("button", { class: "icon", title: "Hide", onclick: () => { settings.startHidden = true; saveSettings(); route(); } }, "✕")),
    h("ol", { class: "steps" },
      step(1, "Read", "Open any chapter. A colored bar beside a verse means there is a note: tap the small letter to read it."),
      step(2, "Tap a verse number", "See the oldest copy of that verse, who wrote it, and buttons to compare it with the Hebrew or Greek or to ask about it."),
      step(3, "Compare", "The Compare tab puts the original language beside every English translation and highlights where they differ."),
      step(4, "Ask BibleFacts", "Type any question in plain English; answers link to the evidence in the app.")),
    h("p", { class: "small muted" }, "Every topic shows both the traditional reading and what historians conclude, with the sources so you can check."),
    h("p", {}, h("a", { class: "btn primary", href: "/tour.html", target: "_blank", rel: "noopener" }, "▶ Watch the 9-minute video tour")));
}

// ---------------------------------------------------------------- history
function periodRanges(p) {
  return (p.ranges || []).map((r) => { const m = /^(\w+)\.(\d+)-(\d+)$/.exec(r); return m && { b: m[1], c1: +m[2], c2: +m[3] }; }).filter(Boolean);
}
function periodsFor(b, c) {
  const direct = history.periods.filter((p) => periodRanges(p).some((r) => r.b === b && c >= r.c1 && c <= r.c2));
  if (direct.length) return direct;
  return (history.books[b]?.periods || []).map((id) => history.periods.find((p) => p.id === id)).filter(Boolean);
}
const artifactsFor = (b, c) => history.artifacts.filter((a) => a.refs.some((r) => { const p = parseOsis(r); return p && p.b === b && p.c === c; }));

function historyStrip(bk, c) {
  if (!history.periods.length) return null;
  const ps = periodsFor(bk.osis, c);
  const arts = artifactsFor(bk.osis, c);
  return h("div", { class: "history-strip" },
    h("span", { class: "hs-label" }, "History:"),
    ps.map((p) => h("button", { class: "chip", onclick: () => periodPanel(p) }, `${p.name} · ${p.dates.replace(/^Traditional:\s*/, "")}`)),
    arts.map((a) => h("button", { class: "chip artifact", onclick: () => artifactPanel(a) }, "🏺 ", a.name)));
}
function periodPanel(p) {
  const books = BOOKS.filter((b) => (history.books[b.osis]?.periods || []).includes(p.id));
  openPanel(p.name,
    h("p", {}, h("strong", {}, p.dates)), h("p", { class: "muted" }, p.scholarly), h("p", {}, p.summary),
    books.length ? [h("h3", {}, "Books set in or written in this period"), h("p", {}, books.map((b, i) => [i ? ", " : "", h("a", { href: `#/read/${b.osis}/1`, onclick: closePanel }, b.name)]))] : null,
    (() => { const arts = history.artifacts.filter((a) => a.refs.some((r) => periodsFor(parseOsis(r).b, parseOsis(r).c).includes(p)));
      return arts.length ? [h("h3", {}, "Archaeology"), h("ul", {}, arts.map((a) => h("li", {}, h("button", { class: "linkish", onclick: () => artifactPanel(a) }, a.name), ` (${a.date})`)))] : null; })(),
    readingBlock(ctxRefs.periods[p.id], `${p.name} ancient Israel history`),
    h("p", {}, h("a", { href: "#/history", onclick: closePanel }, "Full timeline ›")));
}
function artifactPanel(a) {
  openPanel(a.name,
    h("p", {}, h("strong", {}, a.date), " · ", h("span", { class: "muted" }, a.where)),
    h("p", {}, a.what),
    h("h3", {}, "Related passages"), h("ul", {}, a.refs.map((r) => h("li", {}, refLink(r)))),
    readingBlock(ctxRefs.artifacts[a.id], `${a.name} archaeology Bible`));
}
function claimsSection(filter) {
  const groups = history.claimGroups || {};
  const st = history.claimStatus || {};
  const items = (history.claims || []).filter((x) => !filter || x.status === filter);
  const chip = (id, label) => h("a", { class: `chip${(filter || "") === id ? " on" : ""}`, href: `#/history?tab=claims${id ? "&status=" + id : ""}` }, label);
  return h("section", { id: "claims" },
    h("h2", {}, "The Bible and the historical record"),
    h("p", {}, "Biblical statements about people, events, places and human origins, checked against inscriptions, archaeology, ancient historians, genetics and geology. Ratings reflect mainstream scholarship; other views are given."),
    h("div", { class: "chips" }, chip("", `All (${(history.claims || []).length})`),
      Object.entries(st).map(([k, l]) => chip(k, `${l} (${(history.claims || []).filter((x) => x.status === k).length})`))),
    Object.entries(groups).map(([g, gl]) => {
      const list = items.filter((x) => x.group === g);
      return list.length ? [h("h3", {}, gl), h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
        h("thead", {}, h("tr", {}, h("th", {}, "The Bible says"), h("th", {}, "Rating"), h("th", {}, "Outside evidence"))),
        h("tbody", {}, list.map((x) => h("tr", {},
          h("td", {}, h("button", { class: "linkish", onclick: () => claimPanel(x) }, x.claim), h("div", { class: "small" }, x.refs.map((r, i) => [i ? "; " : "", refLink(r)]))),
          h("td", {}, h("span", { class: `claim-status cs-${x.status}` }, st[x.status] || x.status)),
          h("td", { class: "small" }, x.evidence))))))] : null;
    }));
}
function viewHistory(_p, q) {
  if (q?.get("tab") === "claims") {
    fill(main(), h("p", {}, h("a", { href: "#/history" }, "‹ History")), claimsSection(q.get("status") || ""));
    return;
  }
  const gen = "בְּרֵאשִׁ֖ית בָּרָ֣א אֱלֹהִ֑ים אֵ֥ת הַשָּׁמַ֖יִם וְאֵ֥ת הָאָֽרֶץ";
  const sample = { paleo: renderHebrew(gen, "paleo"), square: renderHebrew(gen, "consonants"), masoretic: gen };
  fill(main(),
    h("h1", {}, "History"),
    h("p", { class: "lead" }, "Where each part of the Bible fits in time, what archaeology has found, and how the Hebrew text itself came down to us."),
    h("h2", {}, "Timeline"),
    h("ol", { class: "timeline" }, history.periods.map((p) => {
      const firstRange = periodRanges(p)[0];
      const books = BOOKS.filter((b) => (history.books[b.osis]?.periods || []).includes(p.id));
      return h("li", {}, h("div", { class: "tl-dates" }, p.dates.replace(/^Traditional:\s*/, "")),
        h("div", { class: "tl-body" }, h("h3", {}, h("button", { class: "linkish", onclick: () => periodPanel(p) }, p.name)),
          h("p", {}, p.summary), h("p", { class: "muted small" }, p.scholarly),
          h("p", { class: "small" }, books.map((b, i) => [i ? " · " : "", h("a", { href: `#/read/${b.osis}/${firstRange && firstRange.b === b.osis ? firstRange.c1 : 1}` }, b.name)]))));
    })),
    h("p", {}, h("a", { class: "btn", href: "#/history?tab=claims" }, `🏛 Check the Bible against the historical record (${(history.claims || []).length} claims) ›`)),
    h("h2", {}, "Archaeology and the Bible"),
    h("div", { class: "cards" }, history.artifacts.map((a) => h("div", { class: "card" },
      h("strong", {}, h("button", { class: "linkish", onclick: () => artifactPanel(a) }, a.name)),
      h("div", { class: "muted small" }, `${a.date} · ${a.where}`), h("p", { class: "small" }, a.what),
      h("div", { class: "small" }, a.refs.map((r, i) => [i ? "; " : "", refLink(r)]))))),
    h("h2", {}, "How the Hebrew text came down to us"),
    h("p", {}, "Genesis 1:1 as it would have looked in each era. In the reader, the Hebrew script menu switches the whole text."),
    history.scripts.map((sc) => h("div", { class: "card script-card" },
      h("h3", {}, sc.name), h("div", { class: "muted small" }, sc.dates),
      h("p", { class: `script-sample heb script-${sc.id === "square" ? "consonants" : sc.id}`, dir: "rtl" }, sample[sc.id]),
      h("p", {}, sc.what))),
    history.aramaic ? [h("h2", {}, "Aramaic in the Bible"), h("p", {}, history.aramaic)] : null);
}

// ---------------------------------------------------------------- full original-language text with audio
async function viewFull([b, c]) {
  const bk = book(b) || book("Gen");
  c = Math.max(1, Math.min(bk.ch, parseInt(c, 10) || 1));
  const heb = bk.t === "OT";
  const modeKey = heb ? "audioHe" : "audioEl";
  const mode = settings[modeKey] || (heb ? "he-modern" : "el-modern");
  const ver = chosenFor(bk.t)[0] || primaryVer();
  fill(main(), h("div", { id: "full" }, loading()));
  const [words, eng] = await Promise.all([interlinear(bk.osis, c), chapterOf(ver, bk.osis, c)]);
  const avail = await availability();
  const showEng = settings.fullEnglish !== false;
  const nums = Object.keys(words || {}).map(Number).sort((x, y) => x - y);
  const modeSel = h("select", { "aria-label": "Pronunciation", onchange: (e) => { settings[modeKey] = e.target.value; saveSettings(); } },
    (heb ? ["he-modern", "he-ancient"] : ["el-modern", "el-ancient"]).map((m) =>
      h("option", { value: m, selected: m === mode }, MODES[m].label + (avail[m] ? "" : " — no voice installed"))));
  const rate = h("input", { type: "range", min: 0.5, max: 1.3, step: 0.05, value: settings.rate, "aria-label": "Speed",
    oninput: (e) => { settings.rate = +e.target.value; saveSettings(); } });
  const status = h("span", { class: "muted small" });
  const play = (from = nums[0]) => {
    const segs = nums.filter((n) => n >= from).map((n) => ({ id: n, text: speakable(modeSel.value, { words: words[String(n)] }) }));
    status.textContent = "";
    speak(modeSel.value, segs, { rate: settings.rate,
      onSegment: (n) => { document.querySelectorAll(".fv.reading").forEach((x) => x.classList.remove("reading"));
        const el = document.getElementById(`fv${n}`); if (el) { el.classList.add("reading"); el.scrollIntoView({ block: "center", behavior: "smooth" }); } },
      onDone: () => document.querySelectorAll(".fv.reading").forEach((x) => x.classList.remove("reading")) })
      .catch((err) => { status.textContent = err.message + (avail.supported ? " On Android: Settings → Text-to-speech → install the voice data." : ""); });
  };
  const prev = c > 1 ? `#/full/${bk.osis}/${c - 1}` : (BOOKS[bk.i - 1] ? `#/full/${BOOKS[bk.i - 1].osis}/${BOOKS[bk.i - 1].ch}` : null);
  const next = c < bk.ch ? `#/full/${bk.osis}/${c + 1}` : (BOOKS[bk.i + 1] ? `#/full/${BOOKS[bk.i + 1].osis}/1` : null);
  fill($("#full"),
    h("div", { class: "toolbar" },
      h("div", { class: "nav-row" },
        prev ? h("a", { class: "btn", href: prev }, "‹") : null,
        h("strong", {}, `${bk.name} ${c}`),
        next ? h("a", { class: "btn", href: next }, "›") : null,
        h("a", { class: "btn small", href: `#/read/${bk.osis}/${c}` }, "Back to parallel view")),
      h("div", { class: "chips" },
        h("button", { class: "btn primary", onclick: () => play() }, "▶ Read aloud"),
        h("button", { class: "btn", onclick: () => stopSpeech() }, "■ Stop"),
        modeSel, h("label", { class: "chip" }, "Speed ", rate),
        heb ? h("label", { class: "chip" }, "Script ", h("select", { onchange: (e) => { settings.script = e.target.value; saveSettings(); route(); } },
          [["masoretic", "Masoretic"], ["plain", "Vowels only"], ["consonants", "Consonants"], ["paleo", "Paleo-Hebrew"]]
            .map(([v, l]) => h("option", { value: v, selected: settings.script === v }, l)))) : null,
        h("label", { class: "chip" }, h("input", { type: "checkbox", checked: showEng, onchange: (e) => { settings.fullEnglish = e.target.checked; saveSettings(); route(); } }),
          ` ${ver.toUpperCase()} under each verse`)),
      status,
      h("p", { class: "muted small" }, MODES[mode].label.includes("reconstructed") || MODES[mode].label.includes("Erasmian")
        ? "Ancient pronunciation is a scholarly reconstruction read by a Spanish voice (for its pure vowels); treat it as an approximation."
        : `Uses the ${heb ? "Hebrew" : "Greek"} voice on this device.`)),
    historyStrip(bk, c),
    !words ? h("p", { class: "muted" }, "The original-language text for this chapter isn't available.")
      : h("article", { class: `full-text ${heb ? "heb" : "grk"} script-${heb ? settings.script : "greek"}`, dir: heb ? "rtl" : "ltr", lang: heb ? "hbo" : "grc" },
        h("h1", { class: "full-title" }, heb ? `${bk.name} · פרק ${hebNum(c)}` : `${bk.name} ${c}`),
        nums.map((n) => h("span", { class: "fv", id: `fv${n}` },
          h("button", { class: "fvn", title: "Read from here", onclick: () => play(n) }, heb ? hebNum(n) : n),
          " ",
          words[String(n)].map((w, i) => [i ? " " : "", h("button", { class: "fw", onclick: () => wordPanel(w, heb, `${bk.osis}.${c}.${n}`, i) },
            heb ? renderHebrew(w[0], settings.script) : w[0])]),
          showEng && eng[n - 1] ? h("span", { class: "fe", dir: "ltr", lang: "en" }, eng[n - 1]) : null,
          " "))));
}

// ---------------------------------------------------------------- topic study: find contradictions on a subject
const NEG_WORDS = {
  en: ["not", "no", "never", "neither", "nor", "none", "nothing", "cannot", "can't", "nay", "nobody", "without"],
  de: ["nicht", "kein", "keine", "keinen", "nie", "niemals", "weder", "noch", "niemand", "nichts"],
  fr: ["ne", "pas", "point", "jamais", "aucun", "aucune", "ni", "personne", "rien"],
  es: ["no", "nunca", "jamás", "ni", "nadie", "nada", "ninguno"], pt: ["não", "nunca", "jamais", "nem", "ninguém", "nada", "nenhum"],
  it: ["non", "mai", "né", "nessuno", "niente"], nl: ["niet", "geen", "nooit", "noch", "niemand", "niets"],
  ru: ["не", "нет", "ни", "никогда", "никто", "ничего"], uk: ["не", "ні", "ніколи", "ніхто"], pl: ["nie", "nigdy", "ani", "nikt", "nic"],
  cs: ["ne", "nikdy", "ani", "nikdo", "nic"], sv: ["inte", "icke", "ej", "aldrig", "ingen", "inget"], ro: ["nu", "niciodată", "nici", "nimeni"],
  hu: ["nem", "soha", "sem", "senki", "semmi"], la: ["non", "nec", "neque", "nemo", "nihil", "numquam", "ne"],
  eo: ["ne", "neniam", "nek", "neniu", "nenio"], vi: ["không", "chẳng", "chớ", "đừng"], gr: ["οὐ", "οὐκ", "οὐχ", "μή", "οὐδείς", "οὐδέ"],
  he: ["לא", "אל", "אין", "בלי"], ar: ["لا", "لم", "لن", "ليس", "ما"], zh: ["不", "没", "沒", "非", "無", "无", "莫", "勿", "未"],
};
const STOPWORDS = new Set("the and of to in that he she it his her him they them their a an is was be for with as by on unto upon i me my thou thee thy ye you your we us our not shall will which who what this these those from at or but have had hath said lord god".split(" "));
const lc = (s) => s.toLocaleLowerCase();
const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function negatedNear(text, term, lang) {
  const neg = NEG_WORDS[lang] || NEG_WORDS.en;
  const t = lc(text);
  if (lang === "zh") { const i = t.indexOf(lc(term)); return i > 0 && neg.some((n) => t.slice(Math.max(0, i - 4), i).includes(n)); }
  const tokens = t.split(/[^\p{L}\p{M}']+/u);
  const tl = lc(term);
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].startsWith(tl) && tokens.slice(Math.max(0, i - 4), i).some((w) => neg.includes(w))) return true;
  }
  return false;
}

async function viewTopic(_p, q) {
  const query = (q.get("q") || "").trim();
  const ver = q.get("v") || primaryVer();
  const tinfo = trans(ver);
  const input = h("input", { type: "search", value: query, placeholder: "A subject, e.g. tempt, see God, divorce, Sabbath, faith, Satan…", "aria-label": "Subject" });
  const verSel = h("select", { "aria-label": "Translation to search" }, manifest.translations.map((t) =>
    h("option", { value: t.id, selected: t.id === ver }, `${t.id.toUpperCase()} — ${LANG_NAME[t.lang] || t.lang || "English"}`)));
  const out = h("div", {});
  fill(main(), h("h1", {}, "Topic: find contradictions"),
    h("p", { class: "lead" }, "Enter a subject. The app gathers what the whole Bible says about it — in the Hebrew and Greek words themselves and in the translation you choose (type the subject in that translation's language) — then separates verses that affirm it from verses that deny it and pairs them up as possible contradictions."),
    h("form", { class: "search-form", onsubmit: (e) => { e.preventDefault(); location.hash = `#/topic?q=${encodeURIComponent(input.value.trim())}&v=${verSel.value}`; } },
      input, verSel, h("button", { class: "btn primary" }, "Find")),
    out);
  if (!query) {
    fill(out, h("p", { class: "muted" }, "Try: ", ["tempt", "repent", "see God", "faith", "divorce", "swear", "judge", "peace"].map((x, i) =>
      [i ? " · " : "", h("a", { href: `#/topic?q=${encodeURIComponent(x)}&v=${ver}` }, x)])));
    return;
  }
  fill(out, loading());
  const terms = query.split(/\s+/).filter((w) => w.length > 1);
  const key = lc(terms.reduce((a, b) => (b.length > a.length ? b : a), terms[0] || query));
  const stemmed = key.length > 4 ? key.replace(/(ed|es|s|ing|eth|est)$/, "") : key;

  // 1. curated material that mentions the subject
  const hay = (o) => lc(JSON.stringify(o));
  const known = [
    ...contra.items.filter((x) => (x.topics || []).some((t) => terms.some((q2) => lc(t).startsWith(lc(q2)))) || hay([x.title, x.passages]).includes(stemmed))
      .map((x) => ({ kind: "Contradiction", title: x.title, open: () => contraPanel(x), refs: x.passages.map((p) => p.ref) })),
    ...diffs.items.filter((x) => hay([x.title, x.mt, x.lxx, x.ntr]).includes(stemmed))
      .map((x) => ({ kind: "Text difference", title: x.title, open: () => diffPanel(x), refs: [x.ot, ...(x.nt || [])] })),
    ...hard.items.filter((x) => hay([x.title, x.what]).includes(stemmed))
      .map((x) => ({ kind: "Hard passage", title: x.title, open: () => hardPanel(x), refs: x.refs })),
    ...(history.claims || []).filter((x) => hay([x.claim, x.evidence]).includes(stemmed))
      .map((x) => ({ kind: "History check", title: `${x.claim} — ${history.claimStatus?.[x.status] || ""}`, open: () => claimPanel(x), refs: x.refs })),
  ];

  // 2. Hebrew & Greek words whose meaning matches (English glosses)
  const lexIndex = (await getJSON(`${D}lexindex.json`)) || [];
  const re = new RegExp(`(^|[^a-z])${escRe(stemmed)}`, "i");
  const words = lexIndex.filter(([, , , gloss]) => re.test(gloss || "")).sort((a, b) => b[4] - a[4]).slice(0, 16);

  // 3. verses: original-language occurrences (with negation flags) + translation text search
  const verses = new Map(); // ref -> {neg, via:Set}
  const add = (ref, neg, via) => {
    const cur = verses.get(ref) || { neg: false, via: new Set() };
    cur.neg = cur.neg || neg; cur.via.add(via); verses.set(ref, cur);
  };
  for (const [strong, lemma] of words) {
    const list = (await occGroup(strong))?.[strong] || [];
    for (const r of list.slice(0, 400)) add(r.replace(/^!/, ""), r.startsWith("!"), `${lemma} (${strong})`);
  }
  const m = await verseMap(ver);
  let textHits = 0;
  const tl = lc(stemmed);
  for (const [bi, c, v, t] of m.rows) {
    if (lc(t).includes(tl) && terms.every((x) => lc(t).includes(lc(x).slice(0, Math.max(3, lc(x).length - 2))))) {
      add(`${BOOKS[bi].osis}.${c}.${v}`, negatedNear(t, stemmed, tinfo?.lang || "en"), `“${stemmed}” in ${ver.toUpperCase()}`);
      if (++textHits > 800) break;
    }
  }
  const refs = [...verses.keys()].sort((x, y) => {
    const a2 = parseOsis(x), b2 = parseOsis(y); return book(a2.b).i - book(b2.b).i || a2.c - b2.c || a2.v - b2.v;
  });
  const texts = new Map(await Promise.all(refs.slice(0, 700).map(async (r) => [r, await verseText(ver, r)])));
  // English/other-language polarity for verses found only through the originals
  for (const r of refs) { const v = verses.get(r); if (!v.neg && texts.get(r) && negatedNear(texts.get(r), stemmed, tinfo?.lang || "en")) v.neg = true; }
  const aff = refs.filter((r) => !verses.get(r).neg), neg = refs.filter((r) => verses.get(r).neg);

  // 4. possible contradictions: pair each denying verse with the most similar affirming verse
  const content = (t) => new Set(lc(t || "").split(/[^\p{L}]+/u).filter((w) => w.length > 2 && !STOPWORDS.has(w) && !w.startsWith(tl)));
  const pairs = [];
  for (const n of neg.slice(0, 200)) {
    const cn = content(texts.get(n));
    let best = null;
    for (const a of aff.slice(0, 600)) {
      const ca = content(texts.get(a));
      let shared = 0; for (const w of cn) if (ca.has(w)) shared++;
      if (shared && (!best || shared > best.shared)) best = { a, n, shared };
    }
    if (best) pairs.push(best);
  }
  pairs.sort((x, y) => y.shared - x.shared);

  const mark = (t) => {
    const negs = NEG_WORDS[tinfo?.lang || "en"] || [];
    const reAll = new RegExp(`(${[escRe(stemmed) + "\\p{L}*", ...negs.map((n) => `(?<![\\p{L}])${escRe(n)}(?![\\p{L}])`)].join("|")})`, "giu");
    return (t || "").split(reAll).map((part, i) => i % 2 ? h("mark", { class: lc(part).startsWith(tl) ? "topic-term" : "topic-neg" }, part) : part);
  };
  const verseLi = (r) => h("li", {}, refLink(r), " ", h("span", { class: "small" }, mark(texts.get(r))),
    h("div", { class: "muted tiny" }, [...verses.get(r).via].join(" · ")));
  const comparePair = (p) => {
    const c2 = compareTexts(texts.get(p.a) || "", texts.get(p.n) || "");
    openPanel("Possible contradiction",
      h("p", { class: "muted small" }, `Paired automatically because both mention “${stemmed}” and share ${p.shared} other key word${p.shared > 1 ? "s" : ""}; one affirms, the other negates.`),
      h("h4", {}, refLink(p.a), " — affirms"), h("p", { class: "verse-quote" }, diffTokens(c2.a, "mt")),
      h("h4", {}, refLink(p.n), " — negates"), h("p", { class: "verse-quote" }, diffTokens(c2.b, "lxx")),
      h("p", { class: "muted small" }, "Highlighted words appear in only one of the two verses. Check the context: many apparent conflicts disappear in context, some don't."));
  };
  fill(out,
    known.length ? h("section", {}, h("h2", {}, `Known contradictions and issues (${known.length})`),
      h("ul", { class: "saved" }, known.map((k) => h("li", {}, h("span", { class: "tag" }, k.kind), " ",
        h("button", { class: "linkish", onclick: k.open }, k.title), " — ", h("span", { class: "small" }, k.refs.map((r, i) => [i ? "; " : "", refLink(r)]))))))
      : h("p", { class: "muted" }, "No curated contradictions on this subject yet; see the automatic results below."),
    words.length ? h("section", {}, h("h2", {}, "Hebrew and Greek words for this subject"),
      h("div", { class: "chips" }, words.map(([s2, lemma, tr, gloss, n]) => h("a", { class: "chip", href: `#/search?q=${s2}` },
        h("span", { lang: s2[0] === "H" ? "hbo" : "grc", class: s2[0] === "H" ? "heb-inline" : "" }, lemma), ` ${tr} · “${gloss}” · ${s2} · ${n}×`))))
      : h("p", { class: "muted small" }, "No Hebrew or Greek lexicon match (the lexicon glosses are in English, so try an English word for the original-language search)."),
    pairs.length ? h("section", {}, h("h2", {}, `Possible contradictions to examine (${Math.min(pairs.length, 20)})`),
      h("ol", { class: "pairs" }, pairs.slice(0, 20).map((p) => h("li", {},
        h("div", { class: "pair" },
          h("div", {}, h("span", { class: "pol aff" }, "Affirms"), " ", refLink(p.a), h("div", { class: "small" }, mark(texts.get(p.a)))),
          h("div", {}, h("span", { class: "pol neg" }, "Negates"), " ", refLink(p.n), h("div", { class: "small" }, mark(texts.get(p.n))))),
        h("button", { class: "linkish small", onclick: () => comparePair(p) }, "Compare side by side")))),
      h("p", { class: "muted small" }, "Found automatically (affirming vs. negating verses that share key words). They are leads to check, not conclusions.")) : null,
    h("section", {}, h("h2", {}, `All verses (${refs.length}${refs.length > 700 ? ", first 700 shown" : ""})`),
      h("div", { class: "pair cols" },
        h("div", {}, h("h3", {}, h("span", { class: "pol aff" }, "Affirms"), ` ${aff.length}`), h("ol", { class: "occ" }, aff.slice(0, 350).map(verseLi))),
        h("div", {}, h("h3", {}, h("span", { class: "pol neg" }, "Negates"), ` ${neg.length}`), h("ol", { class: "occ" }, neg.slice(0, 350).map(verseLi))))));
}

// ---------------------------------------------------------------- contradictions between passages
const CON_SHORT = { numbers: "Samuel/Kings vs Chronicles", history: "Old Testament accounts", gospels: "Gospels", acts: "Acts", teaching: "Teachings" };

function viewContradictions(_p, q) {
  const cat = q.get("cat") || "";
  const items = contra.items.filter((x) => !cat || x.cat === cat);
  const chip = (id, label) => h("a", { class: `chip${cat === id ? " on" : ""}`, href: `#/contradictions${id ? "?cat=" + id : ""}` }, label);
  fill(main(),
    h("h1", {}, "Contradictions"),
    h("p", { class: "lead" }, "Passages that appear to conflict with each other: parallel accounts with different numbers, names or details. Open one to see the passages side by side with the differing words highlighted, the usual explanations, and the manuscript evidence. Record your own verdict on each."),
    h("div", { class: "chips" }, chip("", `All (${contra.items.length})`),
      Object.keys(contra.categories).map((k) => chip(k, `${CON_SHORT[k] || k} (${contra.items.filter((x) => x.cat === k).length})`))),
    h("p", {}, h("a", { href: "#/differences" }, "Where the Hebrew, Septuagint and New Testament quotations differ ›")),
    h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
      h("thead", {}, h("tr", {}, h("th", {}, "Question"), h("th", {}, "Passage A"), h("th", {}, "Passage B"), h("th", {}, "Your verdict"))),
      h("tbody", {}, items.map((x) => h("tr", {},
        h("td", {}, h("button", { class: "linkish", onclick: () => contraPanel(x) }, x.title), h("div", { class: "tag" }, CON_SHORT[x.cat] || x.cat)),
        h("td", {}, h("div", {}, refLink(x.passages[0].ref)), h("div", { class: "small" }, x.passages[0].says)),
        h("td", {}, x.passages.slice(1).map((p) => h("div", { class: "small-gap" }, h("div", {}, refLink(p.ref)), h("div", { class: "small" }, p.says)))),
        h("td", {}, store.get("verdicts", "c:" + x.id)?.verdict || h("span", { class: "muted" }, "—"))))))));
}

const CON_VERDICTS = ["", "Copying (scribal) error", "Both accurate — they can be harmonized", "Different events or counts",
  "Genuine contradiction", "Different sources combined", "Theological emphasis, not a factual claim", "Unresolved"];

async function contraPanel(x) {
  const ver = primaryVer();
  const key = "c:" + x.id;
  const cur = store.get("verdicts", key) || {};
  const sel = h("select", {}, CON_VERDICTS.map((v) => h("option", { value: v, selected: cur.verdict === v }, v || "— choose —")));
  const notes = h("textarea", { rows: 3, placeholder: "Your reasoning…" }, cur.note || "");
  const body = h("div", {}, loading());
  openPanel(x.title, body);
  const texts = await Promise.all(x.passages.map((p) => verseText(ver, p.ref)));
  // highlight each passage against the first one (same translation, so highlights are real wording differences)
  const base = texts[0];
  const blocks = x.passages.map((p, i) => {
    let content = texts[i] || h("em", { class: "muted" }, "Text not loaded.");
    if (texts[i] && texts.length > 1) {
      const cmp = compareTexts(i === 0 ? texts[0] : base, i === 0 ? (texts[1] || "") : texts[i]);
      content = diffTokens(i === 0 ? cmp.a : cmp.b, i === 0 ? "mt" : "lxx");
    }
    return h("div", { class: "con-passage" }, h("h4", {}, refLink(p.ref), h("span", { class: "muted small" }, ` · ${ver.toUpperCase()}`)),
      h("p", { class: "small muted" }, p.says), h("p", { class: "verse-quote" }, content), passageLinks(p.ref));
  });
  fill(body,
    h("div", { class: "tag" }, contra.categories[x.cat] || x.cat),
    h("div", { class: "legend small" }, h("mark", { class: "only-mt" }, "wording only in the first passage"), " ",
      h("mark", { class: "only-lxx" }, "wording only in this passage")),
    blocks,
    x.explanations?.length ? [h("h3", {}, "Common explanations"), h("ul", {}, x.explanations.map((e) => h("li", {}, e)))] : null,
    refsBlock(x.sources),
    await crossRefSection(x.passages.map((p) => p.ref), contra.items.filter((y) => y !== x && y.cat === x.cat), contraPanel),
    learnMore(x.title, x.passages.map((p) => p.ref), x.wiki, "contradiction"),
    x.note ? [h("h3", {}, "Manuscript evidence"), h("p", { class: "def" }, x.note)] : null,
    h("h3", {}, "Your verdict"), sel, notes,
    h("button", { class: "btn primary", onclick: () => {
      store.set("verdicts", key, sel.value || notes.value.trim() ? { verdict: sel.value, note: notes.value.trim() } : null);
      if (location.hash.startsWith("#/contradictions")) route(); else closePanel();
    } }, "Save verdict"));
}

// ---------------------------------------------------------------- whole-book Hebrew vs Septuagint scan
async function viewCompare([b]) {
  const ot = BOOKS.filter((x) => x.t === "OT");
  const bk = book(b) || ot[0];
  const sel = h("select", { "aria-label": "Book", onchange: (e) => (location.hash = `#/compare/${e.target.value}`) },
    ot.map((x) => h("option", { value: x.osis, selected: x.osis === bk.osis }, x.name)));
  fill(main(), h("h1", {}, "Hebrew Bible vs Septuagint"),
    h("p", { class: "lead" }, "Every verse of a book compared automatically: the Hebrew (Masoretic) text, through the KJV, against the Septuagint, through Brenton's translation. Verses are ranked by how much they differ."),
    h("div", { class: "row" }, "Book: ", sel, h("a", { href: "#/differences" }, "Curated list of key differences ›")),
    h("div", { id: "cmp-out" }, loading()));
  if (!hasLxx(lxxE()) || bk.t !== "OT") { fill($("#cmp-out"), h("p", { class: "muted" }, "The Septuagint text isn't available.")); return; }
  const base = manifest.translations.some((t) => t.id === "kjv") ? "kjv" : primaryVer();
  const [mt, lxx] = await Promise.all([textBook(base, bk.osis), lxxBook(lxxE(), bk.osis)]);
  if (!mt || !lxx) { fill($("#cmp-out"), h("p", { class: "muted" }, "This book isn't available in both texts.")); return; }
  const rows = [], perCh = [];
  for (let c = 1; c <= bk.ch; c++) {
    const lc = lxxChapters(bk.osis, c);
    const lv = {};
    lc.forEach((n) => Object.entries(lxx[String(n)] || {}).forEach(([vn, t]) => (lv[lc.length > 1 ? `${n}:${vn}` : vn] = t)));
    const cmp = compareChapter(mt[c - 1] || [], lv);
    perCh.push([c, chapterStats(cmp)]);
    for (const [v, cv] of Object.entries(cmp.verses)) {
      const lvl = level(cv);
      if (lvl === "major" || lvl === "missing-lxx" || lvl === "minor") rows.push({ c, v: +v, cv, lvl });
    }
  }
  const rank = { "missing-lxx": 0, major: 1, minor: 2 };
  rows.sort((x, y) => rank[x.lvl] - rank[y.lvl] || x.cv.score - y.cv.score);
  const totals = perCh.reduce((a, [, s]) => ({ major: a.major + s.major, minor: a.minor + s.minor, missing: a.missing + s.missing, extra: a.extra + s.extra }), { major: 0, minor: 0, missing: 0, extra: 0 });
  const filt = h("select", { onchange: () => draw() },
    h("option", { value: "big" }, "Major differences and missing verses"), h("option", { value: "all" }, "All differences"));
  const list = h("div", {});
  const draw = () => {
    const show = rows.filter((r) => filt.value === "all" || r.lvl !== "minor").slice(0, 300);
    fill(list, show.length ? show.map((r) => h("div", { class: "cmp-row" },
      h("div", { class: "cmp-head" }, refLink(`${bk.osis}.${r.c}.${r.v}`), " ", h("span", { class: `lvl lvl-${r.lvl}` }, LEVEL_LABEL[r.lvl]),
        r.cv.lxxKey && r.cv.lxxKey !== String(r.v) ? h("span", { class: "muted small" }, ` · LXX ${lxxChapters(bk.osis, r.c).length > 1 ? r.cv.lxxKey : r.c + ":" + r.cv.lxxKey}`) : null),
      h("div", { class: "cmp-pair" },
        h("div", {}, h("div", { class: "muted small" }, "Hebrew (KJV)"), diffTokens(r.cv.a, "mt")),
        h("div", {}, h("div", { class: "muted small" }, "Septuagint (Brenton)"), r.cv.missingB ? h("em", { class: "muted" }, "not in the Septuagint") : diffTokens(r.cv.b, "lxx")))))
      : h("p", { class: "muted" }, "No differences found at this level."));
  };
  fill($("#cmp-out"),
    h("p", { class: "notice" }, h("strong", {}, bk.name), `: ${totals.major} major differences, ${totals.minor} smaller ones, ${totals.missing} verses not in the Septuagint, ${totals.extra} Septuagint verses with no Hebrew match.`),
    h("div", { class: "legend small" }, h("mark", { class: "only-mt" }, "only in the Hebrew"), " ", h("mark", { class: "only-lxx" }, "only in the Septuagint"),
      " — a few highlights are only different English word choices."),
    h("details", {}, h("summary", {}, "By chapter"), h("div", { class: "table-wrap" }, h("table", { class: "xsection narrow" },
      h("thead", {}, h("tr", {}, ["Chapter", "Major", "Smaller", "Missing in LXX", "Only in LXX"].map((x) => h("th", {}, x)))),
      h("tbody", {}, perCh.map(([c, s]) => h("tr", {}, h("td", {}, h("a", { href: `#/read/${bk.osis}/${c}` }, `${bk.name} ${c}`)),
        h("td", {}, s.major || ""), h("td", {}, s.minor || ""), h("td", {}, s.missing || ""), h("td", {}, s.extra || ""))))))),
    h("div", { class: "row" }, "Show: ", filt), list);
  draw();
}

// ---------------------------------------------------------------- search
async function viewSearch(_p, q) {
  const query = (q.get("q") || "").trim();
  const ver = q.get("v") || primaryVer();
  const input = h("input", { type: "search", value: query, placeholder: "Words, a reference (John 3:16), or Strong's (H7225, G26)", "aria-label": "Search" });
  const verSel = h("select", { "aria-label": "Translation" }, manifest.translations.map((t) => h("option", { value: t.id, selected: t.id === ver }, t.id.toUpperCase())));
  const results = h("div", { id: "results" });
  const form = h("form", { class: "search-form", onsubmit: (e) => {
    e.preventDefault();
    location.hash = `#/search?q=${encodeURIComponent(input.value.trim())}&v=${verSel.value}`;
  } }, input, micButton((t, fin) => { input.value = t; if (fin) form.requestSubmit(); }, { live: true }), verSel, h("button", { class: "btn primary" }, "Search"));
  fill(main(), h("h1", {}, "Search"), form, results);
  if (!query) { results.append(h("p", { class: "muted" }, "Tip: tap any Hebrew or Greek word in the reader to search for every place it's used.")); return; }

  const ref = parseUserRef(query);
  if (ref && /\d/.test(query)) { location.hash = `#/read/${ref.b}/${ref.c}${ref.v ? "/" + ref.v : ""}`; return; }

  const sm = /^([HG])0*(\d{1,5})$/i.exec(query);
  results.append(loading());
  if (sm) {
    const strong = `${sm[1].toUpperCase()}${String(+sm[2]).padStart(4, "0")}`;
    const [lex, occ] = await Promise.all([lexGroup(strong).then((g) => g?.[strong]), occGroup(strong).then((g) => occRefs(g?.[strong]))]);
    const items = await Promise.all(occ.slice(0, 300).map(async (r) => h("li", {}, refLink(r), " ", h("span", { class: "small" }, await verseText(ver, r)))));
    fill(results, 
      lex ? h("div", { class: "lex" }, h("h2", {}, lex[0], " ", h("span", { class: "muted" }, `${lex[1]} · ${strong}`)), h("p", { class: "gloss" }, lex[3]), lex[4] ? h("p", { class: "def" }, lex[4]) : null) : h("h2", {}, strong),
      h("p", {}, `${occ.length} verse${occ.length === 1 ? "" : "s"}${occ.length > 300 ? " (first 300 shown)" : ""}`),
      h("ol", { class: "occ" }, items));
    return;
  }

  const m = await verseMap(ver);
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const phrase = /^".*"$/.test(query) ? query.slice(1, -1).toLowerCase() : null;
  const hits = [];
  for (const [bi, c, v, t] of m.rows) {
    const lt = t.toLowerCase();
    if (phrase ? lt.includes(phrase) : terms.every((x) => lt.includes(x))) {
      hits.push([bi, c, v, t]);
      if (hits.length >= 1000) break;
    }
  }
  const mark = (t) => {
    const words = phrase ? [phrase] : terms;
    const re = new RegExp(`(${words.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "ig");
    return t.split(re).map((part, i) => (i % 2 ? h("mark", {}, part) : part));
  };
  const broad = /difficult (bible )?(verse|passage)|atroc|genocid|massacr|slaughter|violen|rape|slaver|hard passage/i.test(query);
  const atro = broad ? hard.items : hardMatches(query);
  const atroBox = (broad || (atro.length && atro.length <= 12))
    ? h("div", { class: "card atro-box" },
        h("h2", {}, "⚠ Difficult passages"),
        h("p", { class: "small" }, broad ? `The site lists ${hard.items.length} passages describing or commanding mass killing, sexual violence, violence against children, slavery and harsh punishments.` : `${atro.length} entr${atro.length === 1 ? "y" : "ies"} in the atrocities list match your search:`),
        broad ? null : h("ul", {}, atro.map((x) => h("li", {}, h("button", { class: "linkish", onclick: () => hardPanel(x) }, x.title), " ", h("span", { class: "muted small" }, x.refs.map(fmtRef).join("; "))))),
        h("a", { class: "btn", href: `#/hard${broad ? "" : "?q=" + encodeURIComponent(query)}` }, "Open Difficult passages ›"))
    : null;
  const tm = toolMatches(query, 4).filter((t) => t[0] !== "#/hard" || !atroBox);
  const helpBox = h("div", { class: "card assist-box" },
    h("div", { class: "row" }, h("strong", {}, "💬 Want an explanation instead of a word list?"),
      h("a", { class: "btn primary", href: `#/ask?q=${encodeURIComponent(query)}` }, `Ask a question about “${query}”`)),
    tm.length ? h("p", { class: "small" }, "Related study tools: ", tm.map((t, i) => [i ? " · " : "", h("a", { href: t[0], ...(t[0].startsWith("/") ? { target: "_blank" } : {}) }, t[1] + " " + t[2])])) : null);
  fill(results, helpBox, atroBox,
    h("p", {}, `${hits.length}${hits.length >= 1000 ? "+" : ""} verse${hits.length === 1 ? "" : "s"} in ${ver.toUpperCase()}`),
    h("ol", { class: "occ" }, hits.slice(0, 500).map(([bi, c, v, t]) => {
      const r = `${BOOKS[bi].osis}.${c}.${v}`;
      return h("li", {}, refLink(r), " ", h("span", { class: "small" }, mark(t)));
    })));
}

// ---------------------------------------------------------------- plans
function viewPlans(parts) {
  const id = parts[0];
  const plans = store.all("plans");
  if (!id) {
    fill(main(), h("h1", {}, "Reading plans"),
      h("ul", { class: "cards" }, PLANS.map((p) => {
        const st = plans[p.id]?.v;
        const done = st ? Object.keys(st.done || {}).length : 0;
        return h("li", { class: "card" }, h("a", { href: `#/plans/${p.id}` }, h("strong", {}, p.name)),
          h("div", { class: "muted small" }, st ? `${done} of ${p.days} days done · started ${st.start}` : `${p.days} days`),
          st ? h("progress", { max: p.days, value: done }) : null);
      })));
    return;
  }
  const plan = PLANS.find((p) => p.id === id);
  if (!plan) { location.hash = "#/plans"; return; }
  const days = planDays(id);
  const st = plans[id]?.v;
  const today = st ? Math.min(days.length, Math.max(1, Math.floor((Date.now() - Date.parse(st.start)) / 864e5) + 1)) : 1;
  const setDone = (d, on) => {
    const cur = store.get("plans", id) || { start: new Date().toISOString().slice(0, 10), done: {} };
    const done = { ...cur.done };
    if (on) done[d] = new Date().toISOString().slice(0, 10); else delete done[d];
    store.set("plans", id, { ...cur, done });
    viewPlans(parts);
  };
  const label = (chs) => {
    const groups = [];
    for (const r of chs) {
      const [b, c] = r.split(".");
      const last = groups[groups.length - 1];
      if (last && last.b === b && last.c2 === +c - 1) last.c2 = +c; else groups.push({ b, c: +c, c2: +c });
    }
    return groups.map((g, i) => [i ? "; " : "", h("a", { href: `#/read/${g.b}/${g.c}` },
      `${book(g.b).name} ${g.c}${g.c2 !== g.c ? "–" + g.c2 : ""}`)]);
  };
  fill(main(), 
    h("p", {}, h("a", { href: "#/plans" }, "‹ All plans")),
    h("h1", {}, plan.name),
    st ? h("p", {}, `Started ${st.start}. Today is day ${today}. `,
      h("button", { class: "btn small", onclick: () => { if (confirm("Reset progress for this plan?")) { store.set("plans", id, null); viewPlans(parts); } } }, "Reset"))
      : h("button", { class: "btn primary", onclick: () => { store.set("plans", id, { start: new Date().toISOString().slice(0, 10), done: {} }); viewPlans(parts); } }, "Start this plan today"),
    h("ol", { class: "plan-days" }, days.map((chs, i) => {
      const d = i + 1;
      return h("li", { class: `${st?.done?.[d] ? "done" : ""}${st && d === today ? " today" : ""}`, id: `day${d}` },
        h("label", {}, h("input", { type: "checkbox", checked: Boolean(st?.done?.[d]), onchange: (e) => setDone(d, e.target.checked) }),
          h("strong", {}, `Day ${d}`)), " ", label(chs));
    })));
  if (st) document.getElementById(`day${today}`)?.scrollIntoView({ block: "center" });
}

// ---------------------------------------------------------------- saved
async function viewSaved() {
  const ver = primaryVer();
  const sortRefs = (keys) => keys.sort((a, b) => {
    const pa = parseOsis(a), pb = parseOsis(b);
    return (book(pa.b).i - book(pb.b).i) || (pa.c - pb.c) || (pa.v - pb.v);
  });
  const section = async (title, kind, render) => {
    const keys = sortRefs(Object.keys(store.all(kind)).filter((k) => parseOsis(k)));
    if (!keys.length) return h("section", {}, h("h2", {}, title), h("p", { class: "muted" }, "Nothing yet."));
    return h("section", {}, h("h2", {}, `${title} (${keys.length})`),
      h("ul", { class: "saved" }, await Promise.all(keys.map(async (k) => h("li", {}, refLink(k), " ", await render(k))))));
  };
  const verdictKeys = Object.keys(store.all("verdicts"));
  fill(main(), h("h1", {}, "Saved"), loading());
  const parts = await Promise.all([
    section("Notes", "notes", async (k) => h("div", { class: "note-body" }, store.get("notes", k).body)),
    section("Bookmarks", "bookmarks", async (k) => h("span", { class: "small" }, await verseText(ver, k))),
    section("Highlights", "highlights", async (k) => h("span", { class: `small hl-${store.get("highlights", k)}` }, await verseText(ver, k))),
  ]);
  const ans = Object.keys(store.all("answers") || {}).map((k) => [k, store.get("answers", k)]).filter(([, v]) => v && v.q).sort((a, b) => (b[1].at || "").localeCompare(a[1].at || ""));
  parts.unshift(h("section", {}, h("h2", {}, `BibleFacts answers (${ans.length})`),
    ans.length ? ans.map(([k, v]) => h("details", { class: "card saved-ans" }, h("summary", {}, v.q, " ", h("span", { class: "muted small" }, v.at || "")),
      mdLite(v.a, []), h("div", { class: "row" }, h("a", { class: "chip", href: `#/ask?q=${encodeURIComponent(v.q)}` }, "Ask again"),
        h("button", { class: "chip", onclick: () => { store.set("answers", k, null); viewSaved(); } }, "Remove")))) : h("p", { class: "muted" }, "Nothing yet. Tap ☆ Save answer under any BibleFacts answer.")));
  const fileIn = h("input", { type: "file", accept: "application/json", onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { store.importJSON(await f.text()); viewSaved(); } catch { alert("That file couldn't be read."); }
  } });
  fill(main(), h("h1", {}, "Saved"), ...parts,
    h("section", {}, h("h2", {}, `Your verdicts on differences and contradictions (${verdictKeys.length})`),
      verdictKeys.length ? h("ul", { class: "saved" }, verdictKeys.map((k) => {
        const isC = k.startsWith("c:"), isH = k.startsWith("h:");
        const d = isC ? contra.items.find((x) => "c:" + x.id === k) : isH ? hard.items.find((x) => "h:" + x.id === k) : diffs.items.find((x) => x.id === k);
        const v = store.get("verdicts", k);
        return h("li", {}, h("button", { class: "linkish", onclick: () => d && (isC ? contraPanel(d) : isH ? hardPanel(d) : diffPanel(d)) }, d?.title || k), ` — ${v.verdict || ""}`,
          v.note ? h("div", { class: "note-body" }, v.note) : null);
      })) : h("p", { class: "muted" }, "Nothing yet.")),
    h("section", {}, h("h2", {}, "Backup"),
      h("div", { class: "row" },
        h("button", { class: "btn", onclick: () => {
          const a = h("a", { href: URL.createObjectURL(new Blob([store.exportJSON()], { type: "application/json" })), download: "bible-notes-backup.json" });
          a.click();
        } }, "Download backup"),
        h("label", { class: "btn" }, "Restore from file", fileIn))));
  fileIn.style.display = "none";
}

// ---------------------------------------------------------------- settings & account
function viewSettings() {
  const email = h("input", { type: "email", placeholder: "you@example.com", "aria-label": "Email" });
  const msg = h("p", { class: "muted small" });
  const voiceBox = h("p", { class: "small muted" }, "Checking voices…");
  availability().then((av) => fill(voiceBox, !av.supported ? "This browser can't speak text." :
    Object.entries(MODES).map(([k, m]) => h("div", {}, av[k] ? "✓ " : "✗ ", m.label, av[k] ? "" : " — no voice installed (Android: Settings → System → Text-to-speech → install voice data)"))));
  fill(main(), h("h1", {}, "More"),
    h("div", { class: "study-grid more-links" },
      h("a", { class: "card study-card", href: "/tour.html", target: "_blank", rel: "noopener" }, h("div", { class: "study-icon" }, "▶"), h("div", {}, h("strong", {}, "Video tour"), h("p", { class: "small muted" }, "A 9-minute narrated walk-through of every feature."))),
      h("a", { class: "card study-card", href: "/blog/" }, h("div", { class: "study-icon" }, "📬"), h("div", {}, h("strong", {}, "Blog & free guides"), h("p", { class: "small muted" }, "Articles by email, a free PDF guide to the oldest manuscripts, reader Q&A and early access."))),
      h("a", { class: "card study-card", href: "/hebrew-bible-nt-quran.html" }, h("div", { class: "study-icon" }, "⚖"), h("div", {}, h("strong", {}, "Hebrew Bible vs New Testament vs Quran"), h("p", { class: "small muted" }, "33 topics in one table: same, partly or different."))),
      h("a", { class: "card study-card", href: "#/mustread" }, h("div", { class: "study-icon" }, "📖"), h("div", {}, h("strong", {}, "Must read"), h("p", { class: "small muted" }, "Our favorite historians and authors, and where to start."))),
      h("a", { class: "card study-card", href: "#/search" }, h("div", { class: "study-icon" }, "⌕"), h("div", {}, h("strong", {}, "Search"), h("p", { class: "small muted" }, "Words, phrases, Hebrew and Greek words, or Strong's numbers."))),
      h("a", { class: "card study-card", href: "#/plans" }, h("div", { class: "study-icon" }, "🗓"), h("div", {}, h("strong", {}, "Reading plans"), h("p", { class: "small muted" }, "Read through the Bible on a schedule."))),
      h("a", { class: "card study-card", href: "#/saved" }, h("div", { class: "study-icon" }, "★"), h("div", {}, h("strong", {}, "Saved"), h("p", { class: "small muted" }, "Your bookmarks, highlights, notes and verdicts.")))),
    h("section", {}, h("h2", {}, "About & sources"), h("p", {}, h("a", { href: "#/about" }, `About ${CONFIG.appName}, translations and data sources ›`)), h("p", {}, h("a", { href: "/privacy.html" }, "Privacy and terms ›"), " · ", h("a", { href: "mailto:chris@biblestruth.com" }, "Contact / report a mistake"))),
    h("section", {}, h("h2", {}, "Your church tradition"),
      h("p", { class: "small muted" }, "Shows your church's extra books in the reader's book menu and its Psalm numbering. ", h("a", { href: "#/canon" }, "Compare every church's Bible ›")),
      tradSelect()),
    h("section", {}, h("h2", {}, "Interface language"),
      h("select", { "aria-label": "Interface language", onchange: async (e) => { const prev = settings.uiLang; settings.uiLang = e.target.value; if (settings.uiLang !== "en") { await useUiBible(settings.uiLang, true); } else { if (settings.pcLang === prev) settings.pcLang = "en"; settings.versionsOT = settings.versionsOT.filter((x) => !x.startsWith("ao:")).length ? settings.versionsOT : ["kjv"]; settings.versionsNT = settings.versionsNT.filter((x) => !x.startsWith("ao:")).length ? settings.versionsNT : ["kjv"]; } saveSettings(); location.reload(); } },
        UI_LANGS.map(([v, l]) => h("option", { value: v, selected: (settings.uiLang || "en") === v }, l))),
      h("p", { class: "small muted" }, "Study content is in English; Bible text and BibleFacts answers can be in Spanish.")),
    h("section", {}, h("h2", {}, "Audio"), voiceBox),
    h("section", {}, h("h2", {}, "Reading"),
      h("label", { class: "field" }, "Text size ",
        h("input", { type: "range", min: 14, max: 28, value: settings.size, oninput: (e) => { settings.size = +e.target.value; saveSettings(); } })),
      h("label", { class: "field" }, "Theme ",
        h("select", { onchange: (e) => { settings.theme = e.target.value; saveSettings(); } },
          ["auto", "light", "dark", "sepia"].map((t) => h("option", { value: t, selected: settings.theme === t }, t))))),
    h("section", {}, h("h2", {}, "Sync across devices"),
      !store.cloudEnabled
        ? h("p", { class: "muted" }, "Cloud sync isn't set up yet. Your notes and highlights are saved in this browser — use Saved → Download backup to move them.")
        : store.user
          ? [h("p", {}, `Signed in as ${store.user.email}. Notes, highlights, bookmarks, plans and verdicts sync automatically.`),
             h("button", { class: "btn", onclick: async () => { await store.signOut(); viewSettings(); } }, "Sign out")]
          : [h("p", {}, "Sign in with your email to keep your notes on every device. We'll email you a sign-in link."),
             h("form", { class: "row", onsubmit: async (e) => {
               e.preventDefault(); msg.textContent = "Sending…";
               try { await store.signIn(email.value.trim()); msg.textContent = "Check your email for the sign-in link."; }
               catch (err) { msg.textContent = `Couldn't send the link: ${err.message || err}`; }
             } }, email, h("button", { class: "btn primary" }, "Email me a link")), msg]),
  );
}

function viewAbout() {
  const a = manifest.attribution || {};
  fill(main(), h("h1", {}, `About ${CONFIG.appName}`),
    h("p", {}, "Read the Bible alongside the Hebrew, the Greek New Testament and the Septuagint, with word-by-word glosses, grammar, a lexicon, and cross references — and see where the ancient texts differ."),
    h("h2", {}, "Texts and data"),
    h("ul", {}, manifest.translations.map((t) => h("li", {}, `${t.label} — ${t.license}`)),
      manifest.lxx.map((t) => h("li", {}, `${t.label} — ${t.license}`)),
      Object.values(a).map((x) => h("li", {}, x))),
    h("p", { class: "muted small" }, `Data built ${manifest.built || "—"}.`),
    manifest.errors?.length ? h("details", {}, h("summary", {}, "Build warnings"), h("ul", {}, manifest.errors.map((e) => h("li", { class: "small" }, e)))) : null);
}

// ---------------------------------------------------------------- boot
// Spanish interface: answer language and (once) a Spanish Bible as the reading text
async function useUiBible(lang, force) {
  if (PC_LANGS.includes(lang) && (force || !settings.pcLang)) settings.pcLang = lang;
  const flag = lang === "es" ? "esBibleSet" : "bibleSet_" + lang;
  if (force || !settings[flag]) {
    settings[flag] = true;
    const isDefault = (a) => a.length === 1 && a[0] === "kjv";
    if (force || (isDefault(settings.versionsOT) && isDefault(settings.versionsNT))) {
      try { const tr = await translationFor(lang); if (tr) { settings.versionsOT = [tr.id]; settings.versionsNT = [tr.id]; } } catch {}
    }
  }
  try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch {}
}
async function boot() {
  applySettings();
  const [books, man, dif, con, hp, hi] = await Promise.all([getJSON("../books.json"), getJSON(`${D}manifest.json`), getJSON("../differences.json"),
    getJSON("../contradictions.json"), getJSON("../hard-passages.json"), getJSON("../history.json")]);
  if (hi) history = hi;
  KEYWORDS = (await getJSON("../keywords.json")) || {};
  const [pr, sx, nh, tg] = await Promise.all(["../prophecies.json", "../septuagint.json", "../nt-hebrew.json", "../translations-guide.json"].map(getJSON));
  if (pr) proph = pr; if (sx) lxxd = sx; if (nh) nth = nh; if (tg) tguide = tg;
  const [au, ms, ew] = await Promise.all(["../authorship.json", "../manuscripts.json", "../early-writings.json"].map(getJSON));
  if (au) auth = au; if (ms) mss = ms; if (ew) early = ew;
  canons = (await getJSON("../canons.json")) || canons;
  ctxRefs = (await getJSON("../ctx-refs.json")) || ctxRefs;
  bias = (await getJSON("../translation-bias.json")) || bias;
  intros = (await getJSON("../book-intros.json")) || {};
  anc = (await getJSON("../ancient-sources.json")) || anc;
  ntctx = (await getJSON("../nt-context.json")) || ntctx;
  chctx = (await getJSON("../chapter-context.json")) || null;
  if (con) contra = con;
  if (hp) hard = hp;
  setBooks(books || []);
  if (man) manifest = man;
  else fill($("#banner"), h("p", { class: "notice" }, "The Bible data hasn't been built yet. It's generated automatically when the site is deployed (see README)."));
  if (dif) diffs = dif;
  document.title = CONFIG.appName;
  $("#brand").textContent = CONFIG.appName;
  setupQuickSuggest();
  $("#quick").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = e.target.q.value.trim();
    if (q) location.hash = `#/search?q=${encodeURIComponent(q)}`;
    e.target.q.blur();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closePanel();
    if (e.key === "/" && !e.target.matches("input,textarea,select")) { e.preventDefault(); $("#quick input")?.focus(); return; }
    if (e.target.matches("input,textarea,select") || !location.hash.match(/^#\/read|^$|^#?$/)) return;
    if (e.key === "ArrowLeft") $(".nav-row a")?.click();
    if (e.key === "ArrowRight") document.querySelectorAll(".nav-row a")[1]?.click();
  });
  store.onChange(() => { /* panels re-render on demand */ });
  const qLang = new URLSearchParams(location.search).get("lang");
  UI_LANGS = await initUiLangs();
  if (!settings.uiLang || qLang) settings.uiLang = uiLangDefault();
  if (settings.uiLang !== "en") await useUiBible(settings.uiLang, false);
  await setUiLang(settings.uiLang);
  if ([...settings.versionsOT, ...settings.versionsNT].some((x) => x.startsWith("ao:"))) await loadLibrary();
  else loadLibrary();
  route();
  store.init();
  friendlyExtras();
  try {
    if (!localStorage.getItem("bible-study:welcomed")) {
      localStorage.setItem("bible-study:welcomed", "1");
      openPanel("Welcome to " + CONFIG.appName,
        h("p", {}, "Read the Bible in English (or 30+ other languages) beside the original Hebrew and Greek."),
        h("ul", { class: "welcome" },
          h("li", {}, h("strong", {}, "Tap a Hebrew or Greek word"), " to see what it means, its grammar, and every other place it's used."),
          h("li", {}, h("strong", {}, "Tap a verse number"), " for cross references, notes, highlights and the verse in Hebrew."),
          h("li", {}, h("strong", {}, "Small letters in the text"), " are footnotes: key words, history, archaeology and textual differences."),
          h("li", {}, h("strong", {}, "Swipe"), " left or right to change chapter. ", h("strong", {}, "Translations"), " and ", h("strong", {}, "⚙ Display"), " are at the top.")),
        h("div", { class: "row" },
          h("a", { class: "btn primary", href: "#/read/Gen/1", onclick: closePanel }, "Genesis 1 in Hebrew"),
          h("a", { class: "btn", href: "#/read/John/1", onclick: closePanel }, "John 1 in Greek"),
          h("a", { class: "btn", href: "#/study", onclick: closePanel }, "Study tools")));
    }
  } catch {}
  document.addEventListener("click", (e) => {
    for (const d of document.querySelectorAll("details.picker[open]")) if (!d.contains(e.target)) d.open = false;
  });
  let tx = 0, ty = 0;
  $("#main").addEventListener("touchstart", (e) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  $("#main").addEventListener("touchend", (e) => {
    if (!/^#\/(read|full)/.test(location.hash || "#/read") && location.hash) return;
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) < 90 || Math.abs(dy) > 60 || e.target.closest(".table-wrap, .picker-body")) return;
    const links = document.querySelectorAll(".nav-row a.btn");
    if (dx > 0) links[0]?.click(); else links[1]?.click();
  }, { passive: true });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
boot();

// ================================================================ people, places and events under each verse
const histCache = {};
async function loadHist(b) {
  if (!histCache[b]) histCache[b] = Promise.all([getJSON(`${D}hist/${b}.json`), getJSON(`${D}hist/people.json`),
    getJSON(`${D}hist/places.json`), getJSON(`${D}hist/events.json`)]).then(([book, people, places, events]) => ({ book, people, places, events }));
  return histCache[b];
}
const HIST_COLOR = { person: "#8d6e63", place: "#2e7d32", event: "#1565c0" };
const wikiSearch = (q) => `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}`;
const fmtYear = (y) => (y == null || y === "" ? "" : +y < 0 ? `${-y} BC` : `AD ${+y}`);
function histChips(ent) {
  if (!ent || !curHist) return null;
  const H = curHist;
  const chips = [
    ...(ent.e || []).map((id) => H.events?.[id] && h("button", { class: "hchip", style: `--hc:${HIST_COLOR.event}`, onclick: () => eventPanel(id) }, "📅 ", H.events[id][0])),
    ...(ent.l || []).map((id) => H.places?.[id] && h("button", { class: "hchip", style: `--hc:${HIST_COLOR.place}`, onclick: () => placePanel(id) }, "📍 ", H.places[id][0])),
    ...(ent.p || []).filter((id) => H.people?.[id] && !(H.people[id][0] === "God" || (curHist.ot && /^Jesus/.test(H.people[id][0])))).map((id) => h("button", { class: "hchip", style: `--hc:${HIST_COLOR.person}`, onclick: () => personPanel(id) }, "👤 ", H.people[id][0])),
  ].filter(Boolean);
  return chips.length ? h("div", { class: "hist-chips" }, chips) : null;
}
const histNote = () => h("p", { class: "muted tiny" }, "People, places and events: Theographic Bible Metadata (CC BY-SA 4.0); place identifications: OpenBible.info (CC BY 4.0). Dates follow a traditional biblical chronology, not necessarily the scholarly one — see History for both.");
function placePanel(id) {
  const [name, type, lat, lon, ob, wd, pl, ident, dict] = curHist.places[id];
  openPanel(`📍 ${name}`,
    h("p", {}, h("strong", {}, type || "Place"), ident ? ` · identified today as ${ident}` : ""),
    dict ? h("p", { class: "small" }, dict, h("span", { class: "muted" }, " (Easton's Bible Dictionary, 1897)")) : null,
    h("h3", {}, "History and location"),
    h("ul", { class: "ext-list" },
      wd ? h("li", {}, extLink(`https://www.wikidata.org/wiki/Special:GoToLinkedPage/enwiki/${wd}`, "Wikipedia article")) : h("li", {}, extLink(wikiSearch(`${name} biblical`), "Search Wikipedia")),
      ob ? h("li", {}, extLink(ob, "OpenBible.info: every verse, possible sites, photos")) : null,
      pl ? h("li", {}, extLink(pl, "Pleiades: ancient-world gazetteer")) : null,
      lat != null ? h("li", {}, extLink(`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=10/${lat}/${lon}`, "Map")) : null),
    histNote());
}
function personPanel(id) {
  const [name, , , dict, g] = curHist.people[id];
  openPanel(`👤 ${name}`,
    dict ? h("p", { class: "small" }, dict, h("span", { class: "muted" }, " (Easton's Bible Dictionary, 1897)")) : h("p", { class: "muted" }, "No dictionary entry."),
    h("h3", {}, "History"),
    h("ul", { class: "ext-list" },
      h("li", {}, extLink(wikiSearch(`${name} ${g === "F" ? "biblical woman" : "biblical figure"}`), "Search Wikipedia")),
      h("li", {}, extLink(`https://www.biblegateway.com/quicksearch/?quicksearch=${encodeURIComponent(name)}&version=KJV`, "Every verse that names them"))),
    histNote());
}
function eventPanel(id) {
  const [title, start, dur, notes] = curHist.events[id];
  openPanel(`📅 ${title}`,
    h("p", {}, h("strong", {}, fmtYear(start)), h("span", { class: "muted" }, " (traditional chronology)"), dur ? h("span", { class: "muted" }, ` · lasted ${dur.replace(/(\d+)([DMY])/, (_, n, u) => `${n} ${{ D: "day", M: "month", Y: "year" }[u]}${n > 1 ? "s" : ""}`)}`) : ""),
    notes ? h("p", {}, notes) : null,
    h("ul", { class: "ext-list" }, h("li", {}, extLink(wikiSearch(title), "Search Wikipedia for this event"))),
    h("p", {}, h("a", { href: "#/history", onclick: closePanel }, "Timeline with scholarly dates ›")), histNote());
}

// ================================================================ shared helpers for the new study pages
const statusChip = (st, label) => h("span", { class: "status-chip", style: `--sc:${st?.color || "#777"}` }, label || st?.label || "");
const wikiLinks = (urls) => (urls || []).map((u) => h("li", { class: "small muted", title: WIKI_WARN }, "Background reading (verify): ", extLink(u, `Wikipedia — ${decodeURIComponent(u.split("/wiki/")[1] || u).replace(/_/g, " ")}`)));
const refList = (refs) => (refs || []).map((r, i) => [i ? "; " : "", refLink(r)]);
const CONTEXT_VERS = ["jps", "bsb", "kjv", "web", "lsv", "ylt"];
/** All the verses of a passage (any length, across chapters), with chosen verses highlighted. */
async function passageView(ref, highlight, ver) {
  const r = parseOsis(ref); const b = r && book(r.b);
  if (!b) return h("p", {}, ref);
  const m = await verseMap(ver);
  const rows = [];
  const endC = r.c2 || r.c;
  for (let c = r.c; c <= endC; c++) {
    let v = c === r.c ? (r.v || 1) : 1;
    while (true) {
      if (c === endC && r.v2 && v > r.v2) break;
      if (c === endC && !r.v2 && r.v && v > r.v) break;
      const t = m.get(`${b.i}.${c}.${v}`);
      if (t === undefined) break;
      const hit = highlight.some((x) => refCovers(x, b.osis, c, v));
      rows.push(h("p", { class: `ctx-verse${hit ? " hit" : ""}` }, h("a", { class: "ctx-num", href: `#/read/${b.osis}/${c}/${v}`, onclick: closePanel }, `${c}:${v}`), " ", t));
      v++;
    }
  }
  if (!rows.length && ver !== "kjv") {
    const k = await passageView(ref, highlight, "kjv");
    return k ? h("div", {}, h("p", { class: "muted tiny" }, `${ver.toUpperCase()} doesn't have this passage; showing the KJV.`), k) : null;
  }
  return rows.length ? h("div", { class: "ctx-text" }, rows) : null;
}
function passageBox(ref, highlight) {
  const avail = CONTEXT_VERS.filter((x) => manifest.translations.some((t) => t.id === x && (book(parseOsis(ref)?.b)?.t === "OT" ? t.ot : t.nt)));
  let cur = avail[0] || "kjv";
  const box = h("div", {}, loading());
  const draw = async () => fill(box,
    h("div", { class: "chips" }, avail.map((x) => h("button", { class: `chip${x === cur ? " on" : ""}`, onclick: () => { cur = x; draw(); } }, x.toUpperCase()))),
    (await passageView(ref, highlight, cur)) || h("p", { class: "muted" }, "Text not available."));
  draw();
  return box;
}
const legendChips = (map, href, cur) => Object.entries(map).map(([k, st]) =>
  h("a", { class: `chip status-pick${cur === k ? " on" : ""}`, href: href(k), style: `--sc:${st.color}` }, h("span", { class: "sdot" }), st.label));

// ================================================================ prophecies
function viewProphecy(_p, q) {
  const st = q.get("status") || "", cat = q.get("cat") || "";
  const items = proph.items.filter((x) => (!st || x.status === st) && (!cat || x.cat === cat));
  const qs = (o) => "#/prophecy?" + new URLSearchParams(Object.entries({ status: st, cat, ...o }).filter(([, v]) => v)).toString();
  fill(main(),
    h("h1", {}, "Prophecies in context"),
    h("p", {}, h("a", { class: "btn primary", href: "#/ask" }, "💬 Think a prophecy came true? Ask a question")),
    h("p", { class: "lead" }, "Each prophecy is shown in its original setting: who spoke it, to whom, when, what crisis it addressed, and why — with the whole passage to read and links to the history. Then what actually happened, how believers read it, and how critical and Jewish scholars read it. The color is the verdict on the plain reading; open an entry for both sides."),
    h("div", { class: "chips" }, h("a", { class: `chip${!st ? " on" : ""}`, href: qs({ status: "" }) }, `All (${proph.items.length})`),
      legendChips(proph.statuses, (k) => qs({ status: k }), st)),
    h("div", { class: "chips" }, h("a", { class: `chip${!cat ? " on" : ""}`, href: qs({ cat: "" }) }, "All topics"),
      Object.entries(proph.categories).map(([k, l]) => h("a", { class: `chip${cat === k ? " on" : ""}`, href: qs({ cat: k }) }, l))),
    h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
      h("thead", {}, h("tr", {}, h("th", {}, "Prophecy"), h("th", {}, "Original setting"), h("th", {}, "Verdict"), h("th", {}, "What happened"))),
      h("tbody", {}, items.map((x) => h("tr", { class: "status-row", style: `--sc:${proph.statuses[x.status]?.color}` },
        h("td", {}, h("button", { class: "linkish", onclick: () => prophecyPanel(x) }, x.title), h("div", { class: "small" }, refList(x.prophecy)),
          x.fulfil?.length ? h("div", { class: "small muted" }, "→ ", refList(x.fulfil)) : null),
        h("td", { class: "small" }, x.context ? [h("strong", {}, x.context.when), h("div", {}, x.context.who)] : ""),
        h("td", {}, statusChip(proph.statuses[x.status])),
        h("td", { class: "small" }, x.happened.length > 260 ? x.happened.slice(0, 260) + "…" : x.happened)))))),
    h("p", {}, h("a", { href: "#/septuagint" }, "Where the Greek Septuagint changed the Hebrew wording ›"), " · ", h("a", { href: "#/nthebrew" }, "New Testament vs Hebrew Bible ›")));
}
const fold = (title, open, ...content) => h("details", { class: "fold", open: open || null }, h("summary", {}, title), h("div", { class: "fold-body" }, ...content));
function prophecyPanel(x) {
  const st = proph.statuses[x.status] || {};
  const c = x.context || {};
  const diff = x.diff && diffs.items.find((d) => d.id === x.diff);
  const lx = lxxd.items.filter((l) => x.prophecy.some((r) => { const a = parseOsis(r), b = parseOsis(l.ref); return a && b && a.b === b.b && b.c >= a.c && b.c <= (a.c2 || a.c); }));
  const rs = [...x.prophecy, ...(x.fulfil || []), ...(c.passage ? [c.passage] : [])];
  const ancHit = anc.items.filter((a) => a.refs.some((ar) => rs.some((r) => { const p = parseOsis(r), q = parseOsis(ar); return p && q && p.b === q.b && !((q.c2 || q.c) < p.c || q.c > (p.c2 || p.c)); })));
  const verdict = store.get("verdicts", "p:" + x.id) || {};
  const sel = h("select", {}, ["", "Fulfilled as written", "Fulfilled in a symbolic / deeper sense", "Written after the event", "Conditional — called off",
    "Not fulfilled", "Still to come", "Not a prediction of this event at all", "Undecided"].map((v) => h("option", { value: v, selected: verdict.verdict === v }, v || "— choose —")));
  const notes = h("textarea", { rows: 3, placeholder: "Your reasoning…" }, verdict.note || "");
  openPanel(x.title,
    h("p", {}, statusChip(st), " ", refList(x.prophecy.slice(0, 2))),
    h("div", { class: "in-short" },
      h("p", {}, h("strong", {}, "The prophecy: "), x.says),
      h("p", {}, h("strong", {}, "What happened: "), x.happened),
      h("p", { class: "muted small" }, st.desc || "")),
    fold("📜 The original passage — who, what, when and why", true,
      h("dl", { class: "w5" },
        c.who ? [h("dt", {}, "Who"), h("dd", {}, c.who)] : null,
        c.when ? [h("dt", {}, "When"), h("dd", {}, c.when)] : null,
        c.setting ? [h("dt", {}, "What was happening"), h("dd", {}, c.setting)] : null,
        c.why ? [h("dt", {}, "Why it was said"), h("dd", {}, c.why)] : null,
        c.original ? [h("dt", {}, "What it meant then"), h("dd", {}, c.original)] : null),
      c.history?.length ? h("ul", { class: "ext-list small" }, c.history.map((l) => h("li", {}, extLink(l.url, l.label)))) : null),
    fold(`📖 Read the whole passage (${fmtRef(c.passage || x.prophecy[0])})`, false, h("p", { class: "muted small" }, "Highlighted: the verses the prophecy or quotation uses."), passageBox(c.passage || x.prophecy[0], x.prophecy)),
    fold("⚖ Two ways to read it", true,
      h("div", { class: "two-views" },
        h("div", {}, h("h4", {}, "Believers"), h("p", { class: "small" }, x.believers)),
        h("div", {}, h("h4", {}, "Historians & Jewish readers"), h("p", { class: "small" }, x.critics))),
      orthodoxBlock(x.orthodox, proph.orthodoxSources)),
    fold("🗝 Evidence and sources", false,
      ancHit.length ? [h("h4", {}, "Ancient sources outside the Bible"), h("ul", {}, ancHit.map((a) => h("li", {}, h("button", { class: "linkish", onclick: () => ancientPanel(a) }, a.title), " ", statusChip(anc.relations[a.rel]), " ", textChip(a.text?.status))))] : null,
      x.fulfil?.length ? [h("h4", {}, "Passages said to fulfil it"), x.fulfil.map((r) => h("details", {}, h("summary", {}, fmtRef(r)), passageBox(r, [r])))] : null,
      diff || lx.length ? [h("h4", {}, "Hebrew vs Greek wording"),
        diff ? h("p", { class: "small" }, h("button", { class: "linkish", onclick: () => diffPanel(diff) }, diff.title), ` — Hebrew: ${diff.mt}; Septuagint: ${diff.lxx}`) : null,
        lx.map((l) => h("p", { class: "small" }, h("button", { class: "linkish", onclick: () => lxxPanel(l) }, l.title), " ", statusChip(lxxd.types[l.type])))] : null,
      h("h4", {}, "Further reading"), h("ul", { class: "ext-list" }, wikiLinks(x.wiki))),
    fold("✎ Your verdict", Boolean(verdict.verdict), sel, notes,
      h("button", { class: "btn primary", onclick: () => {
        store.set("verdicts", "p:" + x.id, sel.value || notes.value.trim() ? { verdict: sel.value, note: notes.value.trim() } : null); closePanel();
      } }, "Save verdict")),
    h("p", {}, h("a", { class: "btn", href: `#/ask?ref=${x.prophecy[0]}`, onclick: closePanel }, "💬 Ask a question about this")));
}

// ================================================================ Septuagint vs Hebrew
function viewSeptuagint(_p, q) {
  const ty = q.get("type") || "";
  const items = lxxd.items.filter((x) => !ty || x.type === ty);
  fill(main(),
    h("h1", {}, "Where the Septuagint departs from the Hebrew"),
    h("p", { class: "lead" }, lxxd.intro || ""),
    lxxd.orthodoxIntro ? orthodoxBlock(lxxd.orthodoxIntro + " Each entry below gives the Orthodox reading.", lxxd.orthodoxSources) : null,
    h("ul", { class: "ext-list small" }, (lxxd.history || []).map((l) => h("li", {}, extLink(l.url, l.label)))),
    h("div", { class: "chips" }, h("a", { class: `chip${!ty ? " on" : ""}`, href: "#/septuagint" }, `All (${lxxd.items.length})`),
      legendChips(lxxd.types, (k) => `#/septuagint?type=${k}`, ty)),
    ty ? h("p", { class: "notice" }, lxxd.types[ty]?.desc) : null,
    h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
      h("thead", {}, h("tr", {}, h("th", {}, "Passage"), h("th", {}, "Hebrew says"), h("th", {}, "Greek says"), h("th", {}, "Used in New Testament"), h("th", {}, "Cause"))),
      h("tbody", {}, items.map((x) => h("tr", { class: "status-row", style: `--sc:${lxxd.types[x.type]?.color}` },
        h("td", {}, h("button", { class: "linkish", onclick: () => lxxPanel(x) }, x.title), h("div", { class: "small" }, refLink(x.ref))),
        h("td", { class: "small" }, x.hebrew), h("td", { class: "small" }, x.greek),
        h("td", { class: "small" }, x.nt?.length ? refList(x.nt) : "—"),
        h("td", {}, statusChip(lxxd.types[x.type]))))))),
    h("p", {}, h("a", { class: "btn", href: "#/differences" }, "More: Hebrew, Septuagint & New Testament quotations ›"), " ",
      h("a", { class: "btn", href: "#/compare/Gen" }, "Scan any book verse by verse ›")));
}
/** Sources for an entry: primary texts first, then scholarship. */
/** The Eastern Orthodox reading of an entry: the Septuagint is that Church's Old Testament. Opened by default for Orthodox traditions. */
const isOrthodoxTrad = () => /Orthodox|Eastern Catholic/.test(tradition()?.group || "");
function orthodoxBlock(text, srcs) {
  if (!text) return null;
  return h("details", { class: "orthodox-note", open: isOrthodoxTrad() || null },
    h("summary", {}, h("strong", {}, "☦ Eastern Orthodox reading")),
    h("p", { class: "small" }, text),
    srcs?.length ? h("p", { class: "tiny muted" }, "Sources: ", srcs.map((x, i) => [i ? "; " : "", extLink(x.url, x.label)])) : null);
}
function refsBlock(refs) {
  if (!refs?.length) return null;
  const prim = refs.filter((r) => r.kind === "primary"), sch = refs.filter((r) => r.kind !== "primary");
  return h("div", { class: "refs-block" },
    prim.length ? [h("h3", {}, "Primary texts"), h("ul", { class: "ext-list" }, prim.map((r) => h("li", {}, extLink(r.url, r.label))))] : null,
    sch.length ? [h("h3", {}, "Scholarship"), h("ul", { class: "ext-list" }, sch.map((r) => h("li", {}, extLink(r.url, r.label)))),
      h("p", { class: "muted small" }, "Book links open a library catalogue search (WorldCat) so you can find a copy near you.")] : null);
}
function lxxPanel(x) {
  const ty = lxxd.types[x.type] || {};
  openPanel(x.title,
    h("p", {}, statusChip(ty), " ", h("span", { class: "muted small" }, ty.desc)),
    h("table", { class: "readings" },
      h("tr", {}, h("th", {}, "Hebrew (Masoretic)"), h("td", {}, x.hebrew)),
      h("tr", {}, h("th", {}, "Greek (Septuagint)"), h("td", {}, x.greek)),
      h("tr", {}, h("th", {}, "Effect"), h("td", {}, x.effect))),
    x.note ? h("p", { class: "def" }, x.note) : null,
    orthodoxBlock(x.orthodox, lxxd.orthodoxSources),
    refsBlock(x.refs),
    h("h3", {}, "The Hebrew verse in context"), passageBox(widen(x.ref), [x.ref]),
    x.nt?.length ? [h("h3", {}, "Where the New Testament uses it"), x.nt.map((r) => [h("h4", {}, refLink(r)), passageBox(r, [r])])] : null,
    passageLinks(x.ref),
    h("h3", {}, "History of the Septuagint"), h("ul", { class: "ext-list" }, (lxxd.history || []).map((l) => h("li", {}, extLink(l.url, l.label)))));
}
/** A few verses either side of a reference, for context. */
function widen(ref) {
  const r = parseOsis(ref);
  if (!r || !r.v) return ref;
  return `${r.b}.${r.c}.${Math.max(1, r.v - 3)}-${(r.c2 && r.c2 !== r.c) ? r.c2 + "." + r.v2 : (r.v2 || r.v) + 3}`;
}

// ================================================================ New Testament vs Hebrew Bible
function viewNtHebrew(_p, q) {
  const cat = q.get("cat") || "";
  const openId = q.get("open"); if (openId) setTimeout(() => { const x = nth.items.find((i) => i.id === openId); if (x) nthPanel(x); }, 0);
  const reapplied = proph.items.filter((x) => x.status === "reapplied");
  const textual = diffs.items.filter((d) => d.nt?.length && d.cat !== "mt-lxx");
  const C = { ...nth.categories, reapplied: "Prophecies the New Testament reads in a new way", text: "Quotations worded differently from the Hebrew" };
  const show = (k) => !cat || cat === k;
  fill(main(),
    h("h1", {}, "New Testament vs the Hebrew Bible"),
    h("a", { class: "notice three-way", href: "/hebrew-bible-nt-quran.html" }, h("strong", {}, "⚖ One table: where the New Testament and the Quran differ from the Hebrew Bible"), h("span", { class: "small" }, " 33 topics side by side, each marked Same, Partly or Different, with every verse linked ›")),
    h("p", { class: "lead" }, "Where the New Testament says something the Hebrew Bible doesn't, quotes it differently, or reads a passage in a way its original context doesn't support — and why. Each entry gives the Hebrew text in context, the New Testament use, and the explanations from Jewish, Christian and critical scholars."),
    h("div", { class: "chips" }, h("a", { class: `chip${!cat ? " on" : ""}`, href: "#/nthebrew" }, "All"),
      Object.entries(C).map(([k, l]) => h("a", { class: `chip${cat === k ? " on" : ""}`, href: `#/nthebrew?cat=${k}` }, l))),
    Object.keys(nth.categories).filter(show).map((k) => {
      const list = nth.items.filter((x) => x.cat === k);
      return list.length ? [h("h2", {}, nth.categories[k]), h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
        h("thead", {}, h("tr", {}, h("th", {}, "Question"), h("th", {}, "Hebrew Bible"), h("th", {}, "New Testament"), h("th", {}, "Why they differ"))),
        h("tbody", {}, list.map((x) => h("tr", { class: "status-row", style: `--sc:${KIND_COLOR.nth}` },
          h("td", {}, h("button", { class: "linkish", onclick: () => nthPanel(x) }, x.title)),
          h("td", { class: "small" }, h("div", {}, refList(x.hebrew.refs.slice(0, 3))), x.hebrew.says),
          h("td", { class: "small" }, h("div", {}, refList(x.nt.refs.slice(0, 3))), x.nt.says),
          h("td", { class: "small" }, x.why.length > 240 ? x.why.slice(0, 240) + "…" : x.why))))))] : null;
    }),
    show("reapplied") ? [h("h2", {}, C.reapplied), h("div", { class: "cards" }, reapplied.map((x) => h("div", { class: "card status-card", style: `--sc:${proph.statuses.reapplied.color}` },
      h("strong", {}, h("button", { class: "linkish", onclick: () => prophecyPanel(x) }, x.title)),
      h("div", { class: "small" }, refList(x.prophecy.slice(0, 1)), " → ", refList(x.fulfil.slice(0, 2))),
      h("p", { class: "small" }, x.context?.original || x.critics))))] : null,
    show("text") ? [h("h2", {}, C.text), h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
      h("thead", {}, h("tr", {}, h("th", {}, "Passage"), h("th", {}, "Hebrew"), h("th", {}, "Septuagint"), h("th", {}, "New Testament"))),
      h("tbody", {}, textual.map((d) => h("tr", {},
        h("td", {}, h("button", { class: "linkish", onclick: () => diffPanel(d) }, d.title), h("div", { class: "small" }, refLink(d.ot), " → ", refList(d.nt))),
        h("td", { class: "small" }, d.mt), h("td", { class: "small" }, d.lxx), h("td", { class: "small" }, d.ntr || "—"))))))] : null);
}
function nthPanel(x) {
  openPanel(x.title,
    h("h3", {}, "✡ Hebrew Bible"), h("p", {}, x.hebrew.says),
    x.hebrew.refs.map((r) => h("details", {}, h("summary", {}, fmtRef(r)), passageBox(widen(r), [r]))),
    h("h3", {}, "✝ New Testament"), h("p", {}, x.nt.says),
    x.nt.refs.map((r) => h("details", {}, h("summary", {}, fmtRef(r)), passageBox(r, [r]))),
    h("h3", {}, "Why they don't agree"), h("p", { class: "def" }, x.why),
    orthodoxBlock(x.orthodox, nth.orthodoxSources),
    refsBlock(x.sources),
    h("h3", {}, "Learn more"), h("ul", { class: "ext-list" }, wikiLinks(x.wiki)),
    learnMore(x.title, [...x.hebrew.refs, ...x.nt.refs], [], "contradiction").slice(1));
}

// ================================================================ which translation?
function viewTranslations() {
  const A = tguide.approaches;
  const have = (id) => manifest.translations.find((t) => t.id === id) || manifest.lxx.find((t) => t.id === id);
  const use = (id) => h("button", { class: "btn", onclick: () => {
    const t = manifest.translations.find((x) => x.id === id);
    if (!t) { settings.lxxeng = true; settings.lxxE = id; } else { if (t.ot) settings.versionsOT = [id]; if (t.nt) settings.versionsNT = [id]; }
    saveSettings(); location.hash = "#/read";
  } }, "Read in this");
  const order = Object.keys(A);
  fill(main(),
    h("h1", {}, "Which translation is best?"),
    h("p", { class: "lead" }, "There is no single perfect translation: the more literal, the closer to the Hebrew and Greek words; the freer, the easier to read but the more the translator has decided for you. The color shows where each one sits."),
    h("div", { class: "scale" }, order.map((k) => h("div", { class: "scale-step", style: `--sc:${A[k].color}` }, h("strong", {}, A[k].label), h("div", { class: "small" }, A[k].desc)))),
    h("h2", {}, "Recommendations"),
    h("div", { class: "cards" }, tguide.recommend.map((r) => {
      const t = r.pick && have(r.pick); const it = tguide.items.find((i) => i.id === r.pick);
      return h("div", { class: "card status-card", style: `--sc:${A[it?.approach]?.color || "#777"}` },
        h("div", { class: "tag" }, r.for), h("strong", {}, t ? t.label : r.name || r.pick), h("p", { class: "small" }, r.why), t ? use(r.pick) : null);
    })),
    h("h2", {}, "Every translation in this app"),
    h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
      h("thead", {}, h("tr", {}, h("th", {}, "Translation"), h("th", {}, "Approach"), h("th", {}, "Year"), h("th", {}, "Translated from"), h("th", {}, "Notes"), h("th", {}, ""))),
      h("tbody", {}, [...tguide.items].sort((a, b) => order.indexOf(a.approach) - order.indexOf(b.approach)).filter((i) => have(i.id)).map((i) =>
        h("tr", { class: "status-row", style: `--sc:${A[i.approach]?.color}` },
          h("td", {}, h("strong", {}, have(i.id).label)), h("td", {}, statusChip(A[i.approach])), h("td", { class: "small" }, i.year),
          h("td", { class: "small" }, i.basis), h("td", { class: "small" }, i.note), h("td", {}, use(i.id))))))),
    h("p", { class: "muted small" }, "Plus the foreign-language Bibles, and about 1,500 more from the online library (Read → Translations)."),
    h("h2", {}, "Well-known translations that can't be included"),
    h("p", { class: "small" }, "These are copyrighted; the 'Compare translations' link on any verse opens them on BibleGateway."),
    h("ul", {}, tguide.outside.map((o) => h("li", {}, statusChip(A[o.approach], A[o.approach]?.label), " ", h("strong", {}, o.name), ` — ${o.note}`))),
    tguide.reading?.length ? [h("h2", {}, "Further reading"), refsBlock(tguide.reading)] : null);
}

// ================================================================ color key
function viewColors() {
  const sec = (title, text, rows) => [h("h2", {}, title), text ? h("p", { class: "small muted" }, text) : null,
    h("div", { class: "color-key" }, rows.map(([color, label, desc]) => h("div", { class: "ck-row" }, h("span", { class: "ck-sw", style: `background:${color}` }), h("div", {}, h("strong", {}, label), desc ? h("div", { class: "small muted" }, desc) : null))))];
  fill(main(), h("h1", {}, "Color key"),
    h("p", { class: "lead" }, "The same colors are used everywhere: the stripe on the left of a verse, the footnote letters, and the tags on the study pages."),
    sec("Verse stripes and footnotes", "When a verse has several notes, the stripe shows the first in this order.", Object.entries(FN_KIND).map(([k, l]) => [KIND_COLOR[k], `${FN_ICON[k]} ${l}`, ""])),
    sec("Prophecy verdicts", null, Object.values(proph.statuses).map((s) => [s.color, s.label, s.desc])),
    sec("Septuagint vs Hebrew", null, Object.values(lxxd.types).map((s) => [s.color, s.label, s.desc])),
    sec("History under each verse", null, [[HIST_COLOR.event, "📅 Event", "with its traditional date"], [HIST_COLOR.place, "📍 Place", "with Wikipedia, map and ancient gazetteer links"], [HIST_COLOR.person, "👤 Person", "with dictionary entry"]]),
    sec("Who wrote it (verse labels)", "The small tag beside a verse number shows the source or author historians assign.", Object.entries(auth.sources).map(([k, s]) => [s.color, `${SRC_SHORT[k] || k} — ${s.label}`, s.desc])),
    sec("Translation bias ratings", null, Object.values(bias.levels).filter((x, i, a) => a.findIndex((y) => y.label === x.label) === i).map((s) => [s.color, s.label, ""])),
    sec("Translations", null, Object.values(tguide.approaches).map((s) => [s.color, s.label, s.desc])),
    sec("Hebrew ↔ Septuagint highlighting", null, [["var(--hl-orange)", "Only in the Hebrew", ""], ["var(--hl-green)", "Only in the Septuagint", ""]]));
}

// ================================================================ authorship
const SRC_SHORT = { J: "J", E: "E", P: "P", H: "H", D: "D", Dtr: "Dtr", mixed: "J+P", isa1: "1 Isa", isa2: "2 Isa", isa3: "3 Isa", later: "later", editor: "editor",
  early: "core", paul: "Paul", deutero: "Paul?", pseudo: "pseud.", anon: "anon.", debated: "?", interp: "added" };
const authByBook = new Map();
function authSections(b) {
  if (!authByBook.has(b)) authByBook.set(b, auth.items.flatMap((item) => item.sections.filter((sec) => parseOsis(sec[0])?.b === b).map((sec) => ({ item, sec }))));
  return authByBook.get(b);
}
/** The most specific authorship section covering a verse (insertions win over the letter they sit in). */
function sectionFor(b, c, v) {
  const hits = authSections(b).filter((x) => refCovers(x.sec[0], b, c, v));
  const size = (r) => { const p = parseOsis(r); return ((p.c2 || p.c) - p.c) * 200 + ((p.v2 || p.v) - p.v); };
  return hits.sort((a, z) => size(a.sec[0]) - size(z.sec[0]))[0] || null;
}
function authorStrip(bk, c) {
  const its = auth.items.filter((x) => x.books.includes(bk.osis));
  if (!its.length) return null;
  const secs = authSections(bk.osis).filter((x) => { const p = parseOsis(x.sec[0]); return c >= p.c && c <= (p.c2 || p.c); });
  const used = [...new Set(secs.map((x) => x.sec[1]))];
  return h("div", { class: "history-strip" }, h("span", { class: "hs-label" }, "Who wrote it:"),
    its.map((x) => h("button", { class: "chip", onclick: () => authPanel(x) }, "✍ ", x.title)),
    used.map((k) => h("span", { class: "src-tag big", style: `--sc:${auth.sources[k]?.color}`, title: auth.sources[k]?.desc }, `${SRC_SHORT[k] || k}: ${auth.sources[k]?.label}`)));
}
function viewAuthorship(_p, q) {
  const t = q.get("t") || "";
  const items = auth.items.filter((x) => !t || x.testament === t);
  fill(main(),
    h("h1", {}, "Who really wrote it?"),
    h("p", { class: "lead" }, "What historians have concluded about who wrote each part of the Bible, when, and how they know: vocabulary and style statistics, theology, historical anachronisms, manuscript evidence and ancient testimony. Each entry names the scholars and their published work, gives the level of agreement, and states the main dissenting view."),
    h("p", { class: "notice small" }, auth.policy || ""),
    h("div", { class: "chips" }, [["", "All"], ["OT", "Hebrew Bible"], ["NT", "New Testament"]].map(([k, l]) => h("a", { class: `chip${t === k ? " on" : ""}`, href: `#/authorship${k ? "?t=" + k : ""}` }, l))),
    h("div", { class: "cards" }, items.map((x) => {
      const keys = [...new Set(x.sections.map((s) => s[1]))];
      return h("div", { class: "card" },
        h("strong", {}, h("button", { class: "linkish", onclick: () => authPanel(x) }, x.title)),
        h("div", { class: "small muted" }, x.books.map((b) => book(b)?.name || b).join(", "), " · ", x.dates || ""),
        h("p", {}, h("span", { class: `cons cons-${x.consensus}` }, auth.consensus[x.consensus])),
        h("p", { class: "small" }, x.summary.length > 280 ? x.summary.slice(0, 280) + "…" : x.summary),
        keys.length ? h("div", {}, keys.map((k) => h("span", { class: "src-tag big", style: `--sc:${auth.sources[k]?.color}` }, auth.sources[k]?.label))) : null);
    })));
}
function authPanel(x) {
  openPanel(x.title,
    h("p", {}, h("span", { class: `cons cons-${x.consensus}` }, auth.consensus[x.consensus]), " ", h("span", { class: "muted small" }, x.dates || "")),
    h("div", { class: "in-short" }, h("p", {}, x.summary)),
    fold("🔎 How historians know — the evidence", true, h("dl", { class: "w5" }, x.evidence.map(([k, t]) => [h("dt", {}, k[0].toUpperCase() + k.slice(1)), h("dd", {}, t)]))),
    x.counter ? fold("⚖ Other views", true, h("p", { class: "small" }, x.counter)) : null,
    x.sections.length ? fold("📍 Section by section", false, h("table", { class: "readings" }, x.sections.map(([r, k, lab]) =>
      h("tr", {}, h("th", {}, refLink(r)), h("td", {}, statusChip(auth.sources[k]), lab ? h("span", { class: "small" }, " ", lab) : null)))),
      x.notes ? h("p", { class: "muted small" }, x.notes) : null) : null,
    fold("📚 Historians and their books", false,
      h("ul", { class: "ext-list" }, x.scholars.map((s) => h("li", {}, h("strong", {}, s.name), h("span", { class: "muted small" }, ` (${s.where})`), " — ", extLink(s.url, `${s.work}, ${s.year}`)))),
      h("p", { class: "muted tiny" }, "Book links open the library catalogue (WorldCat) so you can find a copy."),
      h("ul", { class: "ext-list" }, wikiLinks(x.wiki))));
}

// ================================================================ earliest manuscripts
const BI = (b) => BOOKS.findIndex((x) => x.osis === b);
/** Does a manuscript range (which may run across books, e.g. "Matt.1.1-Rev.22.21") include this verse? */
function msCovers(range, b, c, v) {
  const [a, z] = range.split("-");
  const pa = parseOsis(a); if (!pa) return false;
  let pz = pa;
  if (z) { const m = /^(?:([1-3]?[A-Za-z]+)\.)?(\d+)(?:\.(\d+))?$/.exec(z); pz = m[1] ? { b: m[1], c: +m[2], v: +m[3] } : m[3] ? { b: pa.b, c: +m[2], v: +m[3] } : { b: pa.b, c: pa.c, v: +m[2] }; }
  const ord = (bb, cc, vv) => BI(bb) * 1e6 + cc * 1000 + (vv || 0);
  const x = ord(b, c, v);
  return x >= ord(pa.b, pa.c, pa.v || 1) && x <= ord(pz.b, pz.c, pz.v || 999);
}
function earliestFor(b, c, v) {
  const exact = mss.items.filter((m) => (m.contents || []).some((r) => msCovers(r, b, c, v))).sort((a, z) => a.y - z.y);
  const bookLevel = mss.items.filter((m) => (m.books || []).includes(b) && !exact.includes(m)).sort((a, z) => a.y - z.y);
  return { exact, bookLevel };
}
function earliestBox(b, c, v) {
  const { exact, bookLevel } = earliestFor(b, c, v);
  if (!exact.length && !bookLevel.length) return null;
  const first = exact[0];
  const older = bookLevel.filter((m) => !first || m.y < first.y);
  return h("section", { class: "verse-auth" },
    h("div", { class: "muted small" }, "Earliest surviving copy"),
    first ? h("p", {}, "📜 ", h("button", { class: "linkish", onclick: () => msPanel(first, bookLevel.includes(first) ? b : null) }, `${first.name} (${first.catalog})`), ` — ${first.date}; ${first.location}`) : null,
    first?.img ? h("button", { class: "doc-thumb", onclick: () => msPanel(first, bookLevel.includes(first) ? b : null), title: `See ${first.name}` }, h("img", { src: commonsURL(first.img.file, 480), alt: `Photo: ${first.name}`, loading: "lazy", onerror: (e) => e.target.parentElement.remove() }), h("span", { class: "tiny muted" }, "Photo · tap for details and credit")) : null,
    older.map((m) => h("p", { class: "small" }, "Older copies of this book exist but may not preserve this verse: ", h("button", { class: "linkish", onclick: () => msPanel(m, b) }, m.name), ` — ${m.byBook?.[b] || m.date}`)),
    exact.length > 1 ? h("p", { class: "small muted" }, "Also in: ", exact.slice(1, 5).map((m, i) => [i ? ", " : "", h("button", { class: "linkish", onclick: () => msPanel(m) }, `${m.catalog.split(" (")[0]} (${m.short || m.date.replace(/\s*\(.*\)/, "")})`)])) : null);
}
// ---------------------------------------------------------------- pictures of manuscripts and documents (Wikimedia Commons, free licences)
const commonsURL = (file, w) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${w}`;
function docFigure(img, alt, opts = {}) {
  if (!img?.file) return null;
  const page = `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(img.file.replace(/ /g, "_"))}`;
  const credit = [img.by ? `Photo: ${img.by}` : null, img.lic, "via Wikimedia Commons"].filter(Boolean).join(" · ");
  return h("figure", { class: `doc-fig${opts.small ? " sm" : ""}` },
    h("a", { href: page, target: "_blank", rel: "noopener", title: "Open the full-size picture on Wikimedia Commons" },
      h("img", { src: commonsURL(img.file, opts.small ? 480 : 1000), alt: `Photo: ${alt}`, loading: "lazy", onerror: (e) => e.target.closest("figure")?.remove() })),
    h("figcaption", { class: "tiny muted" }, opts.caption ? [opts.caption, " · "] : null, credit, " · ", h("a", { href: page, target: "_blank", rel: "noopener" }, "full size ›")));
}
function msStrip(bk, c) {
  if (!mss.items.length) return null;
  const list = mss.items.filter((m) => (m.contents || []).some((r) => { const p = parseOsis(r.split("-")[0]);
    return Array.from({ length: 200 }, (_, i) => i + 1).some((v) => msCovers(r, bk.osis, c, v)) || (p && p.b === bk.osis && p.c === c); }) || (m.books || []).includes(bk.osis))
    .sort((a, z) => a.y - z.y).slice(0, 5);
  return list.length ? h("div", { class: "history-strip" }, h("span", { class: "hs-label" }, "Oldest copies:"),
    list.map((m) => h("button", { class: "chip", onclick: () => msPanel(m, (m.books || []).includes(bk.osis) ? bk.osis : null) }, "📜 ", `${m.name.replace(/ \(.*\)$/, "")} · ${m.short || m.date.replace(/\s*\(.*\)/, "")}`))) : null;
}
function msPanel(m, forBook) {
  const f = m.found || {};
  openPanel(m.name,
    docFigure(m.img, m.name),
    h("table", { class: "readings" },
      h("tr", {}, h("th", {}, "Catalogue"), h("td", {}, m.catalog)),
      h("tr", {}, h("th", {}, "Date"), h("td", {}, m.date)),
      /^Papyrus codex/.test(m.kind) && m.y > 0 ? h("tr", {}, h("th", {}, "How it's dated"), h("td", { class: "small" },
        "By handwriting alone — no dated colophon or securely dated find. Such estimates give a range, often a century or more, and several early papyri have been argued to be later than usually quoted (see Brent Nongbri's work in the sources).")) : null,
      h("tr", {}, h("th", {}, "Material & language"), h("td", {}, `${m.kind} · ${m.lang}`)),
      h("tr", {}, h("th", {}, "Held at"), h("td", {}, m.location)),
      forBook && m.byBook?.[forBook] ? h("tr", {}, h("th", {}, `${book(forBook)?.name} copies`), h("td", {}, m.byBook[forBook])) : null,
      m.contents?.length ? h("tr", {}, h("th", {}, "Contains"), h("td", { class: "small" }, m.contents.map((r, i) => [i ? "; " : "", /-[1-3]?[A-Za-z]/.test(r) ? r.split("-").map((x) => fmtRef(x)).join(" – ") : fmtRef(r)]))) : null),
    h("h3", {}, "How it was found"),
    h("dl", { class: "w5" },
      f.where ? [h("dt", {}, "Where"), h("dd", {}, f.where)] : null,
      f.when ? [h("dt", {}, "When"), h("dd", {}, f.when)] : null,
      f.who ? [h("dt", {}, "By whom"), h("dd", {}, f.who)] : null,
      f.context ? [h("dt", {}, "The story"), h("dd", {}, f.context)] : null),
    m.note ? h("p", { class: "def" }, m.note) : null,
    h("ul", { class: "ext-list" }, (m.links || []).map((u) => h("li", {}, extLink(u, u.includes("ntvmr") ? "Official manuscript register (INTF, Münster)" : u.includes("deadseascrolls") ? "Leon Levy Dead Sea Scrolls Digital Library" : u.includes("wikipedia") ? `Wikipedia: ${decodeURIComponent(u.split("/wiki/")[1]).replace(/_/g, " ")}` : u)))),
    refsBlock(m.sources));
}
function viewManuscripts() {
  const list = [...mss.items].sort((a, z) => a.y - z.y);
  fill(main(), h("h1", {}, "The oldest copies"),
    h("p", { class: "lead" }, mss.intro || ""),
    h("p", {}, "In the reader, tap any verse number to see the earliest copy of that verse; each chapter also lists its oldest copies. ",
      h("a", { href: "#/quiz/mss" }, "🎯 Quiz: which copy is older? ›")),
    h("p", { class: "notice" }, "📖 Recommended reading: Brent Nongbri, ", h("cite", {}, "God's Library: The Archaeology of the Earliest Christian Manuscripts"), " (Yale, 2018). ", h("a", { href: "#/mustread" }, "Must-read list ›")),
    msTimeline(list),
    h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
      h("thead", {}, h("tr", {}, h("th", {}, "Manuscript"), h("th", {}, "Date"), h("th", {}, "Contains"), h("th", {}, "Held at"), h("th", {}, "Found"))),
      h("tbody", {}, list.map((m) => h("tr", {},
        h("td", {}, h("button", { class: "linkish", onclick: () => msPanel(m) }, m.name), h("div", { class: "small muted" }, m.catalog)),
        h("td", { class: "small" }, m.date),
        h("td", { class: "small" }, m.contents?.length ? m.contents.slice(0, 4).map((r) => r.replace(/\./g, " ")).join("; ") + (m.contents.length > 4 ? "…" : "") : `Fragments of ${m.books.length} books`),
        h("td", { class: "small" }, m.location),
        h("td", { class: "small" }, [m.found?.where, m.found?.when].filter(Boolean).join(", "))))))));
}

// ================================================================ early Christian writings & Dead Sea Scrolls
function viewEarly(_p, q) {
  const cat = q.get("cat") || "";
  const D = early.dss || {};
  fill(main(), h("h1", {}, "Early Christian writings & the Dead Sea Scrolls"),
    h("p", { class: "lead" }, "Writings from the first centuries that are not in the Bible, in date order: what they say, what they show about the New Testament, and their oldest surviving manuscript — where it is and how it was found."),
    h("div", { class: "chips" }, h("a", { class: `chip${!cat ? " on" : ""}`, href: "#/early" }, "All"),
      Object.entries(early.categories).map(([k, l]) => h("a", { class: `chip${cat === k ? " on" : ""}`, href: `#/early?cat=${k}` }, l))),
    (!cat || cat === "dss") && D.summary ? h("section", { class: "card ctx-card" }, h("h2", {}, "The Dead Sea Scrolls"), docFigure(D.img, "The Great Isaiah Scroll (1QIsa-a)", { caption: "The Great Isaiah Scroll (Isaiah 53), Cave 1" }), h("p", {}, D.summary),
      h("ol", { class: "timeline" }, (D.timeline || []).map(([d, t]) => h("li", {}, h("div", { class: "tl-dates" }, d), h("div", { class: "tl-body" }, t)))),
      h("p", { class: "small" }, D.debate), h("h4", {}, "Historians"), h("ul", { class: "small" }, (D.scholars || []).map((x) => h("li", {}, x))),
      h("ul", { class: "ext-list" }, (D.links || []).map(([l, u]) => h("li", {}, extLink(u, l)))),
      h("p", {}, h("a", { href: "#/manuscripts" }, "Biblical scrolls and the oldest copy of every verse ›"))) : null,
    Object.entries(early.categories).filter(([k]) => !cat || cat === k).map(([k, l]) => {
      const list = early.items.filter((x) => x.cat === k).sort((a, z) => a.y - z.y);
      return [h("h2", {}, l), h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
        h("thead", {}, h("tr", {}, h("th", {}, "Writing"), h("th", {}, "Date & place"), h("th", {}, "What it is"), h("th", {}, "Oldest manuscript"))),
        h("tbody", {}, list.map((x) => h("tr", {},
          h("td", {}, h("button", { class: "linkish", onclick: () => earlyPanel(x) }, x.title), h("div", { class: "small muted" }, x.author), x.textNote ? h("span", { class: "warn-tag" }, x.cat === "forgeries" ? "forgery / disputed" : "⚠ text disputed in part") : null),
          h("td", { class: "small" }, h("strong", {}, x.date), h("div", {}, x.place)),
          h("td", { class: "small" }, x.about.length > 220 ? x.about.slice(0, 220) + "…" : x.about),
          h("td", { class: "small" }, x.ms?.catalog, x.ms?.date ? ` (${x.ms.date})` : ""))))))];
    }));
}
function earlyPanel(x) {
  const m = x.ms || {};
  openPanel(x.title,
    docFigure(x.img, x.title),
    h("p", {}, h("strong", {}, x.date), " · ", x.place, h("div", { class: "muted small" }, x.author)),
    h("p", {}, x.about),
    x.nt ? [h("h3", {}, "What it shows about the Bible"), h("p", {}, x.nt)] : null,
    x.why && x.cat !== "forgeries" ? h("p", { class: "def" }, x.why) : null,
    x.textNote ? h("div", { class: "text-warn" }, h("strong", {}, x.cat === "forgeries" ? "⚠ Authenticity" : "⚠ Is the text we have what the author wrote?"), h("p", { class: "small" }, x.textNote)) : null,
    h("h3", {}, "Oldest manuscript"),
    h("dl", { class: "w5" },
      [h("dt", {}, "Catalogue"), h("dd", {}, m.catalog || "—")], m.date ? [h("dt", {}, "Date"), h("dd", {}, m.date)] : null,
      m.location && m.location !== "—" ? [h("dt", {}, "Held at"), h("dd", {}, m.location)] : null,
      m.where ? [h("dt", {}, "Found"), h("dd", {}, [m.where, m.when, m.who].filter(Boolean).join(" · "))] : null,
      m.context ? [h("dt", {}, "The story"), h("dd", {}, m.context)] : null),
    h("h3", {}, "Scholarship"), h("ul", { class: "small" }, (x.scholars || []).map((s) => h("li", {}, s))),
    h("ul", { class: "ext-list" }, wikiLinks(x.links)));
}

// ================================================================ Hebrew/Greek vs English Bibles
const levelChip = (k) => statusChip(bias.levels[k], bias.levels[k]?.label);
async function viewHebCompare([b, c, v], q) {
  const bk = book(b) || book("Isa"); c = +c || (bk.osis === "Isa" ? 7 : 1); v = +v || (bk.osis === "Isa" && c === 7 ? 14 : 1);
  const ref = `${bk.osis}.${c}.${v}`;
  const theme = q?.get("theme") || "";
  const go = (nb, nc, nv) => (location.hash = `#/compare2/${nb}/${nc}/${nv}`);
  const bookSel = h("select", { onchange: (e) => go(e.target.value, 1, 1) }, BOOKS.map((x) => h("option", { value: x.osis, selected: x.osis === bk.osis }, x.name)));
  const chIn = h("input", { type: "number", min: 1, max: bk.ch, value: c, class: "num" });
  const vIn = h("input", { type: "number", min: 1, max: 200, value: v, class: "num" });
  const body = h("div", {}, loading());
  const here = bias.items.filter((x) => refCovers(x.ref, bk.osis, c, v));
  fill(main(), h("h1", {}, "The original vs English Bibles"),
    h("p", { class: "lead" }, "Pick any verse to see the Hebrew (or Greek) word by word, the Septuagint, and every English translation in the app side by side. Below, the Bias watch lists documented places where English Bibles steer the reader away from what the original says."),
    h("form", { class: "row", onsubmit: (e) => { e.preventDefault(); go(bk.osis, chIn.value, vIn.value); } }, bookSel, " ", chIn, ":", vIn, h("button", { class: "btn primary" }, "Show"),
      h("a", { class: "btn", href: `#/read/${bk.osis}/${c}/${v}` }, "Open in reader")),
    body,
    h("h2", { id: "bias" }, "Bias watch"),
    h("p", { class: "small" }, bias.intro),
    h("div", { class: "chips" }, h("a", { class: `chip${!theme ? " on" : ""}`, href: `#/compare2/${bk.osis}/${c}/${v}` }, `All (${bias.items.length})`),
      Object.entries(bias.themes).map(([k, l]) => h("a", { class: `chip${theme === k ? " on" : ""}`, href: `#/compare2/${bk.osis}/${c}/${v}?theme=${k}` }, l))),
    h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
      h("thead", {}, h("tr", {}, h("th", {}, "Passage"), h("th", {}, "The original says"), h("th", {}, "What English Bibles print"))),
      h("tbody", {}, bias.items.filter((x) => !theme || x.theme === theme).map((x) => h("tr", { class: "status-row", style: `--sc:${bias.levels[x.level]?.color}` },
        h("td", {}, h("button", { class: "linkish", onclick: () => biasPanel(x) }, x.title), h("div", { class: "small" }, h("a", { href: `#/compare2/${x.ref.split("-")[0].replace(/\./g, "/")}` }, "Compare this verse ›")), h("div", { class: "tag" }, bias.themes[x.theme])),
        h("td", { class: "small" }, h("em", {}, x.heb), h("div", {}, `“${x.lit}”`)),
        h("td", { class: "small" }, x.r.map(([t, txt, lv]) => h("div", { class: "rend" }, h("span", { class: "rdot", style: `background:${bias.levels[lv]?.color}`, title: bias.levels[lv]?.label }), h("strong", {}, t), `: ${txt}`))))))))
  );
  if (theme) document.getElementById("bias")?.scrollIntoView();
  const isOT = bk.t === "OT";
  const il = await interlinear(bk.osis, c);
  const ws = il?.[String(v)] || [];
  const eng = manifest.translations.filter((t) => (t.lang || "en") === "en" && t[bk.t.toLowerCase()]);
  const texts = await Promise.all(eng.map(async (t) => { const ch = await chapterOf(t.id, bk.osis, c); return [t, ch?.[v - 1] || "", ch || []]; }));
  let lxxRows = [];
  if (isOT) {
    const lc = lxxChapters(bk.osis, c)[0];
    for (const id of [lxxG(), lxxE()]) if (hasLxx(id)) {
      const t = (await lxxBook(id, bk.osis))?.[String(lc)]?.[String(v)];
      if (t) lxxRows.push([lxxLabel(id), t, /English/.test(lxxLabel(id)) ? "en" : "grc"]);
    }
  }
  fill(body,
    h("h2", {}, fmtRef(ref)),
    ws.length ? h("section", { class: "card" }, h("div", { class: "tag" }, isOT ? "Hebrew (Masoretic text, word by word)" : "Greek (word by word)"),
      h("div", { class: `cell orig ${isOT ? "heb" : "grk"} script-${isOT ? settings.script : "greek"}`, dir: isOT ? "rtl" : "ltr" },
        ws.map((w, i) => h("button", { class: "w", onclick: () => wordPanel(w, isOT, ref, i) }, h("span", { class: "wt" }, isOT ? renderHebrew(w[0], settings.script) : w[0]), h("span", { class: "wg", dir: "ltr" }, w[2].replace(/\//g, " "))))),
      h("p", { class: "small" }, h("strong", {}, "Literally: "), ws.map((w) => w[2].replace(/\//g, " ").replace(/[<>]/g, "")).join(" "))) : h("p", { class: "muted small" }, "The word-by-word original text isn't available for this verse."),
    lxxRows.length ? h("section", { class: "card" }, h("div", { class: "tag" }, "Septuagint (the Greek Old Testament the New Testament writers quoted)"), lxxRows.map(([l, t, lang]) => h("p", { lang }, h("strong", { class: "small" }, `${l}: `), t))) : null,
    here.length ? here.map((x) => h("section", { class: "card status-card", style: `--sc:${bias.levels[x.level]?.color}` },
      h("div", { class: "tag" }, "⚖ Bias watch"), h("strong", {}, h("button", { class: "linkish", onclick: () => biasPanel(x) }, x.title)),
      h("p", { class: "small" }, h("em", {}, x.heb), ` — “${x.lit}”`),
      x.r.map(([t, txt, lv]) => h("div", { class: "rend small" }, h("span", { class: "rdot", style: `background:${bias.levels[lv]?.color}` }), h("strong", {}, t), `: ${txt} `, h("span", { class: "muted" }, `(${bias.levels[lv]?.label})`))),
      h("p", { class: "small" }, x.why))) : null,
    h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
      h("thead", {}, h("tr", {}, h("th", {}, "English translation"), h("th", {}, "Text"))),
      h("tbody", {}, texts.filter(([, t]) => t).map(([t, txt, ch]) => {
        const it = tguide.items.find((i) => i.id === t.id); const ap = tguide.approaches[it?.approach];
        return h("tr", { class: "status-row", style: `--sc:${ap?.color || "#999"}` }, h("td", { class: "small" }, h("strong", {}, t.label.replace(/\s*\(.*\)/, "")), ap ? h("div", {}, statusChip(ap)) : null), h("td", { class: "cell" }, meaningChips(here, txt, ch, v), ws.length ? vsOrig(txt, glossOf(ws), bk.t) : txt));
      })))),
    here.some((x) => x.test) ? h("p", { class: "small" }, "The colored label on each translation is the meaning check for this verse: ", levelChip("faithful"), " ", levelChip("other"), " ", levelChip("slanted"), " ", levelChip("departs")) : null,
    ws.length ? h("p", { class: "muted small" }, "Smaller wording differences: ", h("mark", { class: "vs-add" }, "highlighted"), ` = words with no matching word in the ${isOT ? "Hebrew" : "Greek"} (compared with a word-by-word gloss — additions, paraphrase or a different word choice; not all are errors). Purple = original words the translation leaves without an equivalent.`) : null,
    onlineBox(bk, c, v, ws, here),
    h("p", { class: "small" }, "Copyrighted translations (NIV, ESV, NASB, NRSVue…) can't be included in full: ",
      extLink(`https://www.biblegateway.com/verse/en/${encodeURIComponent(fmtRef(ref))}`, "see this verse in every English translation on BibleGateway")));
}
function biasPanel(x) {
  const p = parseOsis(x.ref);
  openPanel(x.title,
    h("p", {}, levelChip(x.level), " ", h("span", { class: "tag" }, bias.themes[x.theme])),
    h("table", { class: "readings" }, h("tr", {}, h("th", {}, "Original"), h("td", {}, h("em", {}, x.heb))), h("tr", {}, h("th", {}, "Literally"), h("td", {}, x.lit))),
    h("h3", {}, "What the translations print"),
    h("table", { class: "readings" }, x.r.map(([t, txt, lv]) => h("tr", {}, h("th", { title: bias.translations[t] || t }, t), h("td", {}, txt, " ", levelChip(lv))))),
    h("h3", {}, "Why"), h("p", {}, x.why),
    x.history ? h("p", { class: "def" }, x.history) : null,
    x.lxx && lxxd.items.find((l) => l.id === x.lxx) ? h("p", {}, h("button", { class: "linkish", onclick: () => lxxPanel(lxxd.items.find((l) => l.id === x.lxx)) }, "How the Septuagint handled this verse ›")) : null,
    h("h3", {}, "The verse in context"), passageBox(widen(x.ref), [x.ref]),
    h("p", {}, h("a", { href: `#/compare2/${p.b}/${p.c}/${p.v}`, onclick: closePanel }, "Compare every English translation of this verse ›")),
    h("h3", {}, "Scholarship"), h("ul", { class: "small" }, x.scholars.map((s) => h("li", {}, s))), h("ul", { class: "ext-list" }, wikiLinks(x.links)));
}

// ================================================================ quotation chains: Hebrew -> Septuagint -> New Testament
function quoteRows() {
  const rows = [];
  const lxxFor = (ot, nt) => lxxd.items.find((l) => l.ref === ot || (l.nt || []).some((n) => (nt || []).includes(n)));
  for (const d of diffs.items.filter((d) => d.nt?.length)) {
    const follows = d.cat === "nt-lxx" ? "lxx" : d.cat === "nt-mt" ? "mt" : d.cat === "nt-neither" ? "neither" : "detail";
    rows.push({ id: d.id, title: d.title, ot: d.ot, nt: d.nt, mt: d.mt, lxx: d.lxx, ntr: d.ntr, follows, diff: d, lx: lxxFor(d.ot, d.nt), note: d.note });
  }
  for (const l of lxxd.items.filter((l) => l.nt?.length && !rows.some((r) => r.ot === l.ref || r.lx === l)))
    rows.push({ id: l.id, title: l.title, ot: l.ref, nt: l.nt, mt: l.hebrew, lxx: l.greek, ntr: l.effect, follows: "lxx", lx: l });
  return rows;
}
const FOLLOWS = { lxx: ["Follows the Septuagint", "#e65100"], mt: ["Follows the Hebrew", "#2e7d32"], neither: ["Matches neither", "#6a1b9a"], detail: ["Different detail", "#5d4037"] };
function viewQuotes(_p, q) {
  const f = q.get("f") || "";
  const rows = quoteRows().filter((r) => !f || r.follows === f);
  const U = lxxd.ntuse || {};
  const cut = (t) => (t || "").length > 160 ? t.slice(0, 160) + "…" : t || "";
  const why = (r) => r.lx ? [statusChip(lxxd.types[r.lx.type]), h("div", {}, cut(r.lx.note))] : h("span", { class: "muted" }, cut(r.note) || "—");
  const row = (r) => h("tr", { class: "status-row", style: `--sc:${FOLLOWS[r.follows][1]}` },
    h("td", {}, h("button", { class: "linkish", onclick: () => quotePanel(r) }, r.title),
      h("div", { class: "small" }, refLink(r.ot), " → ", refList(r.nt)),
      statusChip({ color: FOLLOWS[r.follows][1] }, FOLLOWS[r.follows][0])),
    h("td", { class: "small" }, r.mt),
    h("td", { class: "small" }, r.lxx),
    h("td", { class: "small" }, r.ntr || "—"),
    h("td", { class: "small" }, why(r)));
  const history = h("details", { class: "card" }, h("summary", {}, "How the Septuagint became the Christian Old Testament — and why Jews replaced it"),
    h("ol", { class: "small" }, (U.history || []).map((x) => h("li", {}, x))),
    h("h4", {}, "Historians"), h("ul", { class: "small" }, (U.scholars || []).map((x) => h("li", {}, x))),
    h("ul", { class: "ext-list" }, (U.links || []).map(([l, u]) => h("li", {}, extLink(u, l)))));
  const chips = h("div", { class: "chips" }, h("a", { class: `chip${!f ? " on" : ""}`, href: "#/quotes" }, `All (${quoteRows().length})`),
    Object.entries(FOLLOWS).map(([k, [l, col]]) => h("a", { class: `chip status-pick${f === k ? " on" : ""}`, style: `--sc:${col}`, href: `#/quotes?f=${k}` }, h("span", { class: "sdot" }), l)));
  const table = h("div", { class: "table-wrap" }, h("table", { class: "xsection chain" },
    h("thead", {}, h("tr", {}, h("th", {}, "Quotation"), h("th", {}, "① Hebrew says"), h("th", {}, "② Septuagint says"), h("th", {}, "③ New Testament says"), h("th", {}, "Why the Greek differs"))),
    h("tbody", {}, rows.map(row))));
  fill(main(), h("h1", {}, "Hebrew → Septuagint → New Testament"), h("p", { class: "lead" }, U.summary || ""), history, chips, table);
}
function quotePanel(r) {
  const pr = proph.items.find((x) => x.diff === r.id || (x.prophecy || []).some((p) => refCovers(p, ...(() => { const o = parseOsis(r.ot); return [o.b, o.c, o.v]; })())));
  openPanel(r.title,
    statusChip({ color: FOLLOWS[r.follows][1] }, FOLLOWS[r.follows][0]),
    h("ol", { class: "chain-steps" },
      h("li", {}, h("h4", {}, "① The Hebrew — ", refLink(r.ot)), h("p", { class: "small" }, r.mt), passageBox(widen(r.ot), [r.ot])),
      h("li", {}, h("h4", {}, "② The Septuagint"), h("p", { class: "small" }, r.lxx),
        r.lx ? [h("p", {}, statusChip(lxxd.types[r.lx.type]), " ", h("span", { class: "small" }, lxxd.types[r.lx.type]?.desc)), r.lx.note ? h("p", { class: "def small" }, r.lx.note) : null,
          h("button", { class: "linkish", onclick: () => lxxPanel(r.lx) }, "Full Septuagint entry ›")] : null),
      h("li", {}, h("h4", {}, "③ The New Testament — ", refList(r.nt)), r.ntr ? h("p", { class: "small" }, r.ntr) : null, r.nt.map((n) => passageBox(n, [n])))),
    r.note ? [h("h3", {}, "Notes"), h("p", {}, r.note)] : null,
    r.diff?.scholars ? [h("h3", {}, "Scholars"), h("ul", { class: "small" }, r.diff.scholars.map((x) => h("li", {}, x)))] : null,
    pr ? h("p", {}, h("button", { class: "linkish", onclick: () => prophecyPanel(pr) }, `🔮 The prophecy in its original context: ${pr.title} ›`)) : null,
    r.diff ? h("p", {}, h("button", { class: "linkish", onclick: () => diffPanel(r.diff) }, "Texts side by side, with your verdict ›")) : null);
}

// ================================================================ book introductions
function bookIntro(bk, c) {
  const x = intros[bk.osis];
  if (!x) return null;
  if (c !== 1) return h("div", { class: "history-strip" }, h("button", { class: "chip", onclick: () => bookPanel(bk) }, `📘 About ${bk.name} · ${x.date}`));
  return h("section", { class: "card book-intro" },
    h("div", { class: "tag" }, `About ${bk.name}`),
    h("p", { class: "small" }, h("strong", {}, "Written: "), x.date, " · ", h("strong", {}, "Tradition: "), x.traditional, " · ", h("strong", {}, "Historians: "), x.critical),
    h("p", { class: "small" }, x.setting),
    h("button", { class: "linkish small", onclick: () => bookPanel(bk) }, "Full introduction ›"));
}
function bookPanel(bk) {
  const x = intros[bk.osis] || { date: history.books[bk.osis]?.written || "—", traditional: "—", critical: "—", setting: "", purpose: "", history: [], wiki: "" };
  const ps = (history.books[bk.osis]?.periods || []).map((id) => history.periods.find((p) => p.id === id)).filter(Boolean);
  const au = auth.items.filter((a) => a.books.includes(bk.osis));
  const pr = proph.items.filter((p) => (p.prophecy || []).some((r) => parseOsis(r)?.b === bk.osis));
  openPanel(`About ${bk.name}`,
    h("dl", { class: "w5" },
      h("dt", {}, "When written"), h("dd", {}, x.date),
      h("dt", {}, "Traditional author"), h("dd", {}, x.traditional),
      h("dt", {}, "What historians conclude"), h("dd", {}, x.critical),
      h("dt", {}, "Historical setting & contents"), h("dd", {}, x.setting),
      h("dt", {}, "Why it was written"), h("dd", {}, x.purpose)),
    ps.length ? [h("h3", {}, "Historical period"), ps.map((p) => h("p", {}, h("button", { class: "linkish", onclick: () => periodPanel(p) }, p.name), ` — ${p.dates}`))] : null,
    au.length ? [h("h3", {}, "Who wrote it — the evidence"), au.map((a) => h("p", {}, h("button", { class: "linkish", onclick: () => authPanel(a) }, `✍ ${a.title}`), ` — ${auth.consensus[a.consensus]}`))] : null,
    pr.length ? [h("h3", {}, "Prophecies in this book"), h("ul", {}, pr.map((p) => h("li", {}, h("button", { class: "linkish", onclick: () => prophecyPanel(p) }, p.title), " ", statusChip(proph.statuses[p.status]))))] : null,
    (() => { const hit = anc.items.filter((a) => a.refs.some((r) => parseOsis(r)?.b === bk.osis));
      return hit.length ? [h("h3", {}, "🗝 Ancient sources outside the Bible"), h("ul", {}, hit.map((a) => h("li", {}, h("button", { class: "linkish", onclick: () => ancientPanel(a) }, a.title), ` — ${a.source} `, statusChip(anc.relations[a.rel]))))] : null; })(),
    h("h3", {}, "Background reading"), h("ul", { class: "ext-list" }, [...(x.wiki ? [{ label: `${bk.name}`, url: x.wiki }] : []), ...x.history].map((l) => h("li", {}, extLink(l.url, l.label)))));
}
function viewBooks() {
  fill(main(), h("h1", {}, "Introductions to the 66 books"),
    h("p", { class: "lead" }, "When each book was written, who wrote it according to tradition and according to historians, its setting and purpose. Dates follow mainstream critical scholarship; see 'Who really wrote it?' for the evidence."),
    ["OT", "NT"].map((t) => [h("h2", {}, t === "OT" ? "Hebrew Bible / Old Testament" : "New Testament"),
      h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
        h("thead", {}, h("tr", {}, h("th", {}, "Book"), h("th", {}, "Written"), h("th", {}, "Tradition says"), h("th", {}, "Historians conclude"))),
        h("tbody", {}, BOOKS.filter((b) => b.t === t && intros[b.osis]).map((b) => h("tr", {},
          h("td", {}, h("button", { class: "linkish", onclick: () => bookPanel(b) }, b.name)),
          h("td", { class: "small" }, intros[b.osis].date), h("td", { class: "small" }, intros[b.osis].traditional), h("td", { class: "small" }, intros[b.osis].critical))))))]));
}

// ================================================================ ancient sources outside the Bible
const textChip = (st) => statusChip(anc.textStatus[st], anc.textStatus[st]?.label);
function ancientPanel(x) {
  const r = anc.relations[x.rel] || {};
  openPanel(x.title,
    docFigure(x.img, x.source || x.title),
    h("p", {}, statusChip(r), " ", textChip(x.text?.status)),
    h("table", { class: "readings" },
      h("tr", {}, h("th", {}, "Source"), h("td", {}, x.source, x.cite ? h("span", { class: "muted small" }, ` (${x.cite})`) : null)),
      h("tr", {}, h("th", {}, "Type"), h("td", {}, x.kind)),
      h("tr", {}, h("th", {}, "Date"), h("td", {}, x.date)),
      x.held && x.held !== "Text" ? h("tr", {}, h("th", {}, "Held at"), h("td", {}, x.held)) : null),
    h("h3", {}, "What it says"), h("p", {}, x.says),
    h("h3", {}, "How it relates to the Bible"), h("p", { class: "def" }, x.note),
    h("div", { class: `text-warn${x.text?.status === "authentic" ? " ok" : ""}` },
      h("strong", {}, "How this text reached us"), h("p", { class: "small" }, x.text?.transmission),
      x.text?.note ? [h("strong", {}, "⚠ Disputed, added or unreliable parts"), h("p", { class: "small" }, x.text.note)] : null),
    h("h3", {}, "The biblical passages"), x.refs.map((ref) => h("details", {}, h("summary", {}, fmtRef(ref)), passageBox(ref, [ref]))),
    h("h3", {}, "Read the source"), h("ul", { class: "ext-list" }, x.links.map((l) => h("li", {}, extLink(l.url, l.label)))),
    x.links.length ? null : h("p", { class: "muted small" }, "No reliable free online edition; see the museum or the published edition named above."),
    x.wiki?.length ? h("ul", { class: "ext-list" }, wikiLinks(x.wiki)) : null,
    refsBlock(x.sources));
}
function viewAncient(_p, q) {
  const rel = q.get("rel") || "", t = q.get("t") || "";
  const ord = (x) => { const p = parseOsis(x.refs[0]); return BOOKS.findIndex((b) => b.osis === p.b) * 1000 + p.c; };
  const items = anc.items.filter((x) => (!rel || x.rel === rel) && (!t || book(parseOsis(x.refs[0]).b).t === t)).sort((a, z) => ord(a) - ord(z));
  fill(main(), h("h1", {}, "History outside the Bible"),
    h("p", { class: "lead" }, anc.intro),
    h("p", { class: "small notice" }, "Ancient sources have their own problems: royal inscriptions are propaganda, and Greek and Latin historians survive only in medieval copies made by Christian scribes, some of whom added to them. Each entry says how its text reached us and flags disputed or added wording."),
    h("div", { class: "chips" }, h("a", { class: `chip${!rel ? " on" : ""}`, href: "#/ancient" }, "All"),
      legendChips(anc.relations, (k) => `#/ancient?rel=${k}`, rel)),
    h("div", { class: "chips" }, [["", "Both testaments"], ["OT", "Hebrew Bible"], ["NT", "New Testament"]].map(([k, l]) => h("a", { class: `chip${t === k ? " on" : ""}`, href: `#/ancient?${new URLSearchParams({ ...(rel ? { rel } : {}), ...(k ? { t: k } : {}) })}` }, l))),
    h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
      h("thead", {}, h("tr", {}, h("th", {}, "Bible passage"), h("th", {}, "Outside source"), h("th", {}, "What it says"), h("th", {}, "Relation"), h("th", {}, "Text reliability"))),
      h("tbody", {}, items.map((x) => h("tr", { class: "status-row", style: `--sc:${anc.relations[x.rel]?.color}` },
        h("td", { class: "small" }, refList(x.refs.slice(0, 2))),
        h("td", {}, h("button", { class: "linkish", onclick: () => ancientPanel(x) }, x.title), h("div", { class: "small muted" }, `${x.source} · ${x.date}`)),
        h("td", { class: "small" }, x.says.length > 200 ? x.says.slice(0, 200) + "…" : x.says),
        h("td", {}, statusChip(anc.relations[x.rel])),
        h("td", {}, textChip(x.text?.status))))))));
}

// ================================================================ where a translation differs from the original
/** Literal English gloss of the original words of a verse (from the interlinear). */
const glossOf = (ws) => (ws || []).map((w) => (w[2] || "").replace(/[\/\\]/g, " ").replace(/[<>\[\]{}()]/g, "")).join(" ").replace(/\s+/g, " ").trim();
/** A translation's verse with words that have no counterpart in the original's word-by-word gloss highlighted, and original words it leaves out listed. */
function vsOrig(text, gloss, t) {
  const cmp = compareTexts(text, gloss);
  const lang = t === "OT" ? "Hebrew" : "Greek";
  const missing = cmp.b.filter((x) => x.word && x.show && !x.stop).map((x) => x.t);
  const pct = Math.round(cmp.score * 100);
  return [
    ...cmp.a.map((x) => (x.word && x.show ? h("mark", { class: "vs-add", title: `No matching word in the ${lang} here — added, paraphrased or a different word choice` }, x.t) : x.t)),
    h("span", { class: "vs-meta" }, ` ${pct}% word match`, missing.length ? h("span", { class: "vs-miss", title: `${lang} words (by literal gloss) that this translation doesn't render with an equivalent word` }, ` · ${lang} also has: ${[...new Set(missing)].slice(0, 6).join(", ")}`) : null),
  ];
}

// ================================================================ the Ask assistant
const AI_URL = "https://api.anthropic.com/v1/messages";
const AI_MODELS = [["claude-sonnet-5-5", "Claude Sonnet 5.5 (recommended)"], ["claude-haiku-5-5", "Claude Haiku 5.5 (fastest, cheapest)"], ["claude-opus-5-5", "Claude Opus 5.5 (most thorough)"]];
const AI_SYSTEM = `You are BibleFacts, the AI study assistant inside "Bible Sources", a Bible study app for readers who want the historical and textual facts.
Rules:
- Answer first from the LIBRARY ENTRIES and VERSE TEXTS provided with the question, and cite them inline as [1], [2] using their numbers. Do not invent entries.
- When you go beyond them, rely only on mainstream academic scholarship: university historians, critical editions, peer-reviewed work, ancient primary sources. Name the scholar or source when you can. Never invent a citation, quotation, page or date; if unsure, say so.
- Do not rely on confessional Bible-college or apologetics sources. Treat Wikipedia as unverified background.
- Be even-handed: give the traditional (Jewish or Christian) reading and the critical-historical reading fairly, say how much scholars agree, and do not mock either.
- Flag when an ancient text is disputed, interpolated, damaged or propaganda (e.g. the Testimonium Flavianum).
- For translation questions, compare the Hebrew/Greek wording with English translations; quote copyrighted translations only a few words at a time.
- Write plainly and concisely, with short paragraphs or lists. Use Hebrew/Greek words in transliteration with a gloss.`;
let askHistory = [];
let askIndex = null;
const STOPW = new Set("a an the and or but of to in on at by for from with as is are was were be been it its this that these those what which who whom why how does do did not no yes about into than then there their they them he she his her i you we our your bible verse verses say says said tell me explain".split(" "));
const tok = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").match(/[a-z0-9]+/g)?.filter((w) => w.length > 1 && !STOPW.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, "")) || [];
function buildAskIndex() {
  const D = [];
  const add = (kind, title, text, refs, open) => D.push({ kind, title, text: text.replace(/\s+/g, " "), refs: refs || [], open });
  for (const x of proph.items) add("Prophecy", x.title, [x.says, x.happened, x.context ? `Who: ${x.context.who} When: ${x.context.when} Setting: ${x.context.setting} Why: ${x.context.why} Meaning then: ${x.context.original}` : "", `Verdict: ${proph.statuses[x.status]?.label}.`, `Believers: ${x.believers}`, `Critics: ${x.critics}`].join(" "), [...x.prophecy, ...(x.fulfil || [])], () => prophecyPanel(x));
  for (const x of lxxd.items) add("Septuagint vs Hebrew", x.title, `Hebrew: ${x.hebrew} Greek: ${x.greek} Effect: ${x.effect} ${x.note} Cause: ${lxxd.types[x.type]?.label}`, [x.ref, ...(x.nt || [])], () => lxxPanel(x));
  for (const x of nth.items) add("NT vs Hebrew Bible", x.title, `Hebrew Bible: ${x.hebrew.says} New Testament: ${x.nt.says} Why: ${x.why}`, [...x.hebrew.refs, ...x.nt.refs], () => nthPanel(x));
  for (const x of bias.items) add("Translation check", x.title, `Original: ${x.heb} = "${x.lit}". Translations: ${x.r.map((r) => `${r[0]}: ${r[1]} (${bias.levels[r[2]]?.label})`).join("; ")}. Why: ${x.why} ${x.history || ""}`, [x.ref], () => biasPanel(x));
  for (const x of auth.items) add("Authorship", x.title, `${x.summary} Dates: ${x.dates}. Agreement: ${auth.consensus[x.consensus]}. Evidence: ${x.evidence.map((e) => `${e[0]}: ${e[1]}`).join(" ")} Other views: ${x.counter} Scholars: ${x.scholars.map((s) => `${s.name} (${s.where}), ${s.work}, ${s.year}`).join("; ")}`, x.sections.map((s) => s[0]).concat(x.books.map((b) => `${b}.1`)), () => authPanel(x));
  for (const x of anc.items) add("Ancient source", x.title, `${x.source} (${x.date}; ${x.held}). Says: ${x.says} Relation: ${anc.relations[x.rel]?.label}. ${x.note} Text reliability: ${anc.textStatus[x.text?.status]?.label}. ${x.text?.transmission} ${x.text?.note}`, x.refs, () => ancientPanel(x));
  for (const x of early.items) add("Early writing", x.title, `${x.author}, ${x.date}, ${x.place}. ${x.about} ${x.nt} ${x.why} ${x.textNote || ""} Oldest manuscript: ${x.ms?.catalog} ${x.ms?.date} ${x.ms?.location}. ${x.ms?.context || ""}`, [], () => earlyPanel(x));
  for (const m of mss.items) add("Manuscript", m.name, `${m.catalog}, ${m.date}, ${m.kind}, ${m.lang}, held at ${m.location}. Found: ${m.found?.where} ${m.found?.when} ${m.found?.who}. ${m.found?.context} ${m.note || ""}`, m.contents || [], () => msPanel(m));
  for (const x of contra.items) add("Contradiction", x.title, `${x.passages.map((p) => `${fmtRef(p.ref)}: ${p.says}`).join(" / ")} Explanations: ${x.explanations.join(" ")} ${x.note || ""}`, x.passages.map((p) => p.ref), () => contraPanel(x));
  for (const x of hard.items) add("Hard passage", x.title, `${x.what} Views: ${x.views.join(" ")}`, x.refs, () => hardPanel(x));
  for (const x of diffs.items) add("Text difference", x.title, `Hebrew: ${x.mt} Septuagint: ${x.lxx} New Testament: ${x.ntr || ""} ${x.note || ""}`, [x.ot, ...(x.nt || [])], () => diffPanel(x));
  for (const x of history.claims || []) add("History check", x.claim, `${x.evidence} ${x.other || ""} Rating: ${history.claimStatus?.[x.status] || x.status}`, x.refs, () => claimPanel(x));
  for (const b of BOOKS) { const x = intros[b.osis]; if (x) add("Book introduction", `About ${b.name}`, `${b.name}. Written ${x.date}. Tradition: ${x.traditional}. Historians: ${x.critical} ${x.setting} ${x.purpose}`, [`${b.osis}.1`], () => bookPanel(b)); }
  const df = new Map();
  for (const d of D) { d.toks = tok(`${d.title} ${d.title} ${d.text}`); d.len = d.toks.length; d.tf = new Map(); for (const t of d.toks) d.tf.set(t, (d.tf.get(t) || 0) + 1); for (const t of d.tf.keys()) df.set(t, (df.get(t) || 0) + 1); }
  const avg = D.reduce((a, d) => a + d.len, 0) / D.length;
  askIndex = { D, df, avg, N: D.length };
}
/** Bible references mentioned in a question, e.g. "Isaiah 7:14" or "2 Kings 18". */
function refsIn(q) {
  const out = [];
  const re = /((?:[1-3]\s*)?[A-Za-z][A-Za-z]+\.?(?:\s+of\s+[A-Za-z]+)?)\s+(\d{1,3})(?:\s*[:.]\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?)?/g;
  let m;
  while ((m = re.exec(q))) { const r = parseUserRef(`${m[1].replace(/\s+of\s+/, " of ")} ${m[2]}${m[3] ? ":" + m[3] : ""}${m[4] ? "-" + m[4] : ""}`); if (r) out.push(r); }
  return out;
}
function askSearch(q, refs, k = 8) {
  if (!askIndex) buildAskIndex();
  const { D, df, avg, N } = askIndex;
  const qt = [...new Set(tok(q))];
  const scored = D.map((d) => {
    let s = 0;
    for (const t of qt) { const f = d.tf.get(t); if (!f) continue; const idf = Math.log(1 + (N - df.get(t) + 0.5) / (df.get(t) + 0.5)); s += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * d.len / avg)); }
    for (const r of refs) if (d.refs.some((x) => { const p = parseOsis(x); return p && p.b === r.b && (!r.c || (r.c >= p.c && r.c <= (p.c2 || p.c))) && (!r.v || !p.v || refCovers(x, r.b, r.c, r.v)); })) s += r.v ? 8 : 4;
    return [s, d];
  }).filter(([s]) => s > 0.5).sort((a, z) => z[0] - a[0]);
  return scored.slice(0, k).map(([, d]) => d);
}
async function askContext(refs, { pad = 0, extra = null, max = 3 } = {}) {
  const parts = [];
  for (const r of refs.slice(0, max)) {
    const b = book(r.b); const v1 = r.v ? Math.max(1, r.v - pad) : 1, v2 = r.v ? (r.v2 || r.v) + pad : Math.min(v1 + 7, 200);
    const ref = `${r.b}.${r.c}.${v1}${v2 !== v1 ? "-" + v2 : ""}`;
    const il = await interlinear(r.b, r.c);
    const kjv = await chapterOf("kjv", r.b, r.c);
    for (let v = v1; v <= v2; v++) {
      if (!kjv?.[v - 1]) break;
      const xt = extra ? (await chapterOf(extra.id, r.b, r.c).catch(() => null))?.[v - 1] : null;
      parts.push(`${b.name} ${r.c}:${v} — KJV: ${kjv[v - 1]}${xt ? ` | ${extra.label}: ${xt}` : ""}${il?.[String(v)] ? ` | ${b.t === "OT" ? "Hebrew" : "Greek"} word-by-word: ${il[String(v)].map((w) => `${w[0]} (${(w[2] || "").replace(/\//g, " ")})`).join(" ")}` : ""}`);
    }
    if (b.t === "OT" && hasLxx(lxxE())) { const lc = lxxChapters(r.b, r.c)[0]; const L = (await lxxBook(lxxE(), r.b))?.[String(lc)]; if (L) parts.push(`Septuagint (Brenton English) ${b.name} ${lc}: ${Object.entries(L).filter(([k]) => +k >= v1 && +k <= v2).map(([k, t]) => `${k} ${t}`).join(" ")}`); }
    void ref;
  }
  return parts.join("\n");
}
const aiKey = () => sessionStorage.getItem("bs-ai-key") || (() => { try { return localStorage.getItem("bs-ai-key"); } catch { return null; } })() || "";
function mdLite(text, docs) {
  const esc = (t) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const wrap = h("div", { class: "ai-answer" });
  const blocks = text.split(/\n{2,}/);
  for (const bl of blocks) {
    const lines = bl.split("\n");
    const isList = lines.every((l) => /^\s*([-*]|\d+\.)\s+/.test(l));
    const el = isList ? h("ul", {}) : h("p", {});
    const fillLine = (target, line) => {
      let html = esc(line).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>");
      target.innerHTML = html;
      // citations [n] -> buttons; scripture references -> links
      target.innerHTML = target.innerHTML.replace(/\[(\d+)\]/g, (m0, n) => docs[n - 1] ? `<button class="cite" data-n="${n}" title="${esc(docs[n - 1].kind + ": " + docs[n - 1].title)}">${n}</button>` : m0);
      target.querySelectorAll("button.cite").forEach((btn) => (btn.onclick = () => docs[+btn.dataset.n - 1].open()));
    };
    if (lines.every((l) => /^\s*>/.test(l))) { const bq = h("blockquote", { class: "ai-quote" }); lines.forEach((l, i) => { const sp = h("span", { dir: "auto" }); fillLine(sp, l.replace(/^\s*>\s?/, "")); if (i) bq.append(h("br")); bq.append(sp); }); wrap.append(bq); continue; }
    if (isList) for (const l of lines) { const li = h("li", {}); fillLine(li, l.replace(/^\s*([-*]|\d+\.)\s+/, "")); el.append(li); }
    else if (/^#{1,4}\s/.test(bl)) { const hh = h("h4", {}); fillLine(hh, bl.replace(/^#+\s*/, "")); wrap.append(hh); continue; }
    else fillLine(el, bl);
    wrap.append(el);
  }
  return wrap;
}
function sourcesList(docs) {
  return docs.length ? h("div", { class: "ai-sources" }, h("div", { class: "muted small" }, "From the app's library:"),
    docs.map((d, i) => h("button", { class: "chip", onclick: d.open, title: d.text.slice(0, 200) }, `${i + 1}. `, h("span", { class: "tag" }, d.kind), " ", d.title))) : null;
}
// save / copy / share a BibleFacts answer
function answerActions(question, answer) {
  const link = `https://biblestruth.com/app/#/ask?q=${encodeURIComponent(question)}`;
  const plain = answer.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\[(\d+)\]/g, "").replace(/^#+\s*/gm, "");
  const msg = h("span", { class: "muted small" });
  const say = (t) => { msg.textContent = t; setTimeout(() => (msg.textContent = ""), 2500); };
  const id = "a" + Date.now().toString(36);
  const saveBtn = h("button", { class: "chip", onclick: () => { store.set("answers", id, { q: question, a: answer, at: new Date().toISOString().slice(0, 10) }); saveBtn.textContent = "★ Saved"; saveBtn.disabled = true; say("Saved under More › Saved."); } }, "☆ Save answer");
  const copyBtn = h("button", { class: "chip", onclick: async () => { try { await navigator.clipboard.writeText(`Q: ${question}\n\n${plain}\n\n— BibleFacts, Bible Sources: ${link}`); say("Copied."); } catch { say("Couldn't copy."); } } }, "⧉ Copy");
  const shareBtn = h("button", { class: "chip", onclick: async () => {
    const text = `${question}\n\n${plain.slice(0, 600)}${plain.length > 600 ? "…" : ""}`;
    if (navigator.share) { try { await navigator.share({ title: "BibleFacts answer", text, url: link }); } catch {} }
    else { try { await navigator.clipboard.writeText(link); say("Link copied — it re-asks this question."); } catch {} }
  } }, "↗ Share");
  const mail = h("a", { class: "chip", href: `mailto:?subject=${encodeURIComponent("BibleFacts: " + question.slice(0, 80))}&body=${encodeURIComponent(`${question}\n\n${plain.slice(0, 1500)}${plain.length > 1500 ? "…" : ""}\n\n${link}`)}` }, "✉ Email");
  return h("div", { class: "ai-actions row" }, saveBtn, copyBtn, shareBtn, mail, msg);
}
async function askAI(question, log, input, sendBtn, opts = {}) {
  const refs = refsIn(question);
  const docs = askSearch(question, refs, opts.k || 8);
  const me = h("div", { class: "msg me" }, question);
  const bot = h("div", { class: "msg bot" }, h("p", { class: "muted" }, "Searching the library…"));
  log.append(me, bot); bot.scrollIntoView({ block: "end" });
  const key = aiKey();
  const proxy = CONFIG.aiProxyUrl || "";
  if (!key && !proxy) {
    fill(bot, docs.length ? h("p", {}, "Here is what the app's library has on this. Add an AI key (settings above) for a written answer that pulls it together.") : h("p", {}, "Nothing in the library matches. Try a verse (e.g. 'Isaiah 7:14') or a topic word, or add an AI key for a full answer."),
      docs.map((d, i) => h("div", { class: "ai-hit" }, h("button", { class: "linkish", onclick: d.open }, `${i + 1}. ${d.title}`), " ", h("span", { class: "tag" }, d.kind), h("p", { class: "small" }, d.text.slice(0, 260) + (d.text.length > 260 ? "…" : "")))),
      refs.length ? h("p", {}, refs.map((r) => h("a", { class: "btn", href: `#/compare2/${r.b}/${r.c}/${r.v || 1}` }, `Compare ${fmtRef(`${r.b}.${r.c}${r.v ? "." + r.v : ""}`)} in Hebrew/Greek and English`))) : null);
    return;
  }
  input.disabled = sendBtn.disabled = true;
  const verses = await askContext(refs, opts.ctx || {});
  const context = `LIBRARY ENTRIES:\n${docs.map((d, i) => `[${i + 1}] ${d.kind}: ${d.title}\n${d.text.slice(0, 1400)}`).join("\n\n") || "(none matched)"}\n\nVERSE TEXTS:\n${verses || "(no verse named)"}`;
  const qline = opts.wrap ? opts.wrap(question) : `QUESTION: ${question}`;
  const hist = opts.history || askHistory;
  const messages = [...hist.slice(-8), { role: "user", content: `${context}\n\n${qline}` }];
  let out = "";
  const draw = () => fill(bot, mdLite(out || "…", docs), sourcesList(docs));
  draw();
  try {
    const headers = { "content-type": "application/json", "anthropic-version": "2023-06-01" };
    if (!proxy) { headers["x-api-key"] = key; headers["authorization"] = `Bearer ${key}`; headers["anthropic-dangerous-direct-browser-access"] = "true"; }
    const res = await fetch(proxy || AI_URL, { method: "POST", headers, body: JSON.stringify({ model: settings.aiModel || "claude-sonnet-5-5", max_tokens: 10000, stream: true, system: opts.system || AI_SYSTEM, messages }) });
    if (!res.ok) { const e = await res.text(); throw new Error(`${res.status}: ${e.slice(0, 300)}`); }
    const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = "", last = 0, cut = false;
    while (true) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith("data:")) continue;
        try { const ev = JSON.parse(line.slice(5)); if (ev.type === "content_block_delta" && ev.delta?.text) out += ev.delta.text; if (ev.type === "message_delta" && ev.delta?.stop_reason === "max_tokens") cut = true; if (ev.type === "error") throw new Error(ev.error?.message); } catch (e) { if (e.message && !/JSON/.test(e.message)) throw e; }
      }
      if (Date.now() - last > 120) { draw(); last = Date.now(); }
    }
    draw();
    if (cut) bot.append(h("p", { class: "small muted" }, "This answer hit its length limit. ", h("button", { class: "linkish", onclick: () => { input.value = "Please continue where you stopped."; sendBtn.click(); } }, "Continue the answer ›")));
    bot.append(answerActions(question, out));
    hist.push({ role: "user", content: `${context}\n\n${qline}` }, { role: "assistant", content: out });
  } catch (e) {
    fill(bot, h("p", { class: "error" }, proxy ? (/^429:/.test(e.message) ? e.message.slice(5).trim() : "BibleFacts is not available right now.") : `The AI request failed: ${e.message}`), h("p", { class: "small" }, proxy ? "BibleFacts couldn't answer just now. Here is what the library has:" : "Check the key in AI settings. Library matches:"), sourcesList(docs));
  } finally { input.disabled = sendBtn.disabled = false; input.focus(); }
}
function viewAsk(_p, q) {
  const dn = (() => { try { return new Intl.DisplayNames([navigator.language || "en"], { type: "language" }); } catch { return null; } })();
  const guess = (navigator.language || "en").slice(0, 2).toLowerCase();
  let lang = settings.pcLang || (PC_LANGS.includes(guess) ? guess : "en");
  const own = (l) => { try { return new Intl.DisplayNames([l], { type: "language" }).of(l); } catch { return ""; } };
  const langSel = h("select", { "aria-label": "Answer language", onchange: (e) => { lang = e.target.value; settings.pcLang = lang; saveSettings(); } },
    PC_LANGS.map((l) => h("option", { value: l, selected: l === lang }, (dn?.of(l) || l) + (l !== guess && own(l) ? ` (${own(l)})` : ""))));
  const log = h("div", { class: "chat-log" });
  const input = h("textarea", { rows: 2, placeholder: "Ask anything — or name a prophecy you think came true, e.g. 'Ezekiel 26: Tyre was destroyed and never rebuilt'",
    onkeydown: (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } } });
  const sendBtn = h("button", { class: "btn primary", onclick: () => send() }, "Ask");
  const send = async () => {
    const t = input.value.trim(); if (!t) return; input.value = "";
    const tr = await translationFor(lang);
    const langName = new Intl.DisplayNames(["en"], { type: "language" }).of(lang);
    askAI(t, log, input, sendBtn, { system: PC_SYSTEM, k: 10, ctx: { pad: 4, extra: tr, max: 4 },
      wrap: (x) => `QUESTION: ${x}\n\nWrite the whole answer in ${langName}${tr ? `, quoting Bible text from the ${tr.label} given above` : ""}. Keep Hebrew and Greek words in their own script with a transliteration.` });
  };
  const keyIn = h("input", { type: "password", placeholder: "sk-ant-…", value: aiKey(), autocomplete: "off" });
  const remember = h("input", { type: "checkbox", checked: Boolean((() => { try { return localStorage.getItem("bs-ai-key"); } catch { return null; } })()) });
  const model = h("select", { onchange: (e) => { settings.aiModel = e.target.value; saveSettings(); } }, AI_MODELS.map(([id, l]) => h("option", { value: id, selected: settings.aiModel === id }, l)));
  const saveKey = () => { const k = keyIn.value.trim(); sessionStorage.setItem("bs-ai-key", k); try { if (remember.checked && k) localStorage.setItem("bs-ai-key", k); else localStorage.removeItem("bs-ai-key"); } catch {} status.textContent = k ? "Saved." : "Removed."; };
  const status = h("span", { class: "muted small" });
  const examples = ["Isaiah 7:14 was fulfilled by the virgin birth of Jesus", "Ezekiel 26: Tyre was destroyed and never rebuilt", "Daniel 9:24–27 predicted the year Jesus would die", "Micah 5:2 predicted Jesus would be born in Bethlehem", "Isaiah 44:28 named Cyrus before he was born", "Psalm 22:16 predicted the crucifixion", "Isaiah 53 describes Jesus' death", "Who wrote 2 Peter and how do historians know?", "Is Josephus' passage about Jesus authentic?", "Where does the New Testament quote the Septuagint instead of the Hebrew?"];
  fill(main(), h("h1", {}, "Ask a question ", h("span", { class: "muted small" }, "BibleFacts AI")),
    h("p", { class: "lead" }, "Ask about any verse, book or topic — or name a prophecy you think came true and what fulfilled it. BibleFacts checks the original Hebrew or Greek, the verses around it, what was happening when it was written and what historians have found, then answers in your language with numbered links to its sources. Prophecy claims get an honest verdict, whether it supports the claim or not."),
    CONFIG.aiProxyUrl ? null : h("details", { class: "card", open: !aiKey() },
      h("summary", {}, aiKey() ? "AI settings (key saved)" : "AI settings — add a key for written answers"),
      h("p", { class: "small" }, "Without a key, Ask works as a smart search of the library. For written answers it uses Claude with your own API key: the key stays in this browser and requests go straight to Anthropic, billed to the key's account."),
      h("ol", { class: "small" }, h("li", {}, "Go to ", extLink("https://platform.claude.com/", "platform.claude.com"), " and sign in."), h("li", {}, "Open API keys and click Create key; copy it."), h("li", {}, "Paste it here and click Save.")),
      h("div", { class: "row" }, keyIn, h("button", { class: "btn", onclick: saveKey }, "Save"), status),
      h("label", { class: "small" }, remember, " Remember on this device (otherwise forgotten when the tab closes)"),
      h("div", { class: "row small" }, "Model: ", model)),
    h("div", { class: "chips" }, examples.map((e) => h("button", { class: "chip", onclick: () => { input.value = e; send(); } }, e))),
    log,
    h("div", { class: "chat-input" }, input, micButton((t, fin) => { input.value = t; if (fin) send(); }, { live: true }), sendBtn),
    h("div", { class: "row small" }, "Answer in: ", langSel),
    h("p", { class: "muted tiny" }, "BibleFacts answers are AI-generated and can be wrong. Check them against the linked entries, the original-language text and the scholarship cited."));
  const ref = q?.get("ref");
  if (ref) { input.value = `Explain ${fmtRef(ref)}: its context, history, original wording, and any translation or textual issues.`; send(); }
  else if (q?.get("q")) { input.value = q.get("q"); send(); }
}

// ---------------------------------------------------------------- Test a prophecy claim
const PC_SYSTEM = AI_SYSTEM + `
- For any question about a passage, work from the original language and the setting: quote key Hebrew or Greek words in their own script with a transliteration and literal gloss, use the surrounding verses given, and explain who wrote or spoke it, to whom, when, and what was happening. Note where the Septuagint or common translations change the sense.
- When a Bible translation in the reader's language is given, quote from it.

WHEN THE QUESTION CLAIMS OR ASKS WHETHER A PROPHECY CAME TRUE (for example "Isaiah 7:14 was fulfilled by Jesus' birth" or "Did Daniel predict the year Jesus died?"), test the claim honestly and carefully:
- Do not assume it is right or wrong. Where the text and the historical record support it, say so plainly. Where they do not, show exactly where and why, point by point.
- Say what the passage most likely meant to its first hearers, what actually happened (dates, ancient sources, archaeology), and whether it was written before or after the events (scholarly dating and how sure it is).
- Give the Jewish and Christian traditional readings and what critical historians conclude; say where the New Testament reads the passage in a new way.
- Use this format:
**Verdict:** one of — Supported by the text and history / Partly supported / Not supported as written / Only as a new reading of the text / Written after the event — then one sentence why.
### The passage in its own words
### What was happening at the time
### What the claim needs vs. what the text says
### What actually happened
### How it is read
### Bottom line
For all other questions, answer directly in the clearest shape for the question, without that format.`;
const PC_LANGS = ["en", "es", "pt", "fr", "de", "it", "ru", "uk", "be", "sr", "bg", "el", "ka", "pl", "ro", "nl", "sv", "ko", "zh", "vi", "tl", "id", "hi", "ar", "he", "sw", "ja"];
const PC_ISO3 = { en: "eng", es: "spa", pt: "por", fr: "fra", de: "deu", it: "ita", ru: "rus", uk: "ukr", be: "bel", sr: "srp", bg: "bul", el: "ell", ka: "kat", pl: "pol", ro: "ron", nl: "nld", sv: "swe", ko: "kor", zh: "zho", vi: "vie", tl: "tgl", id: "ind", hi: "hin", ar: "arb", he: "heb", sw: "swh", ja: "jpn" };
async function translationFor(lang) {
  if (lang === "en") return null;
  const local = manifest.translations.find((t) => (t.lang || "").slice(0, 2) === lang && !t.original);
  if (local) return { id: local.id, label: local.label };
  const lib = await loadLibrary();
  const r = lib.find((t) => t.lang === PC_ISO3[lang] || t.lang === lang);
  return r ? { id: r.id, label: r.label } : null;
}
function viewProphecyCheck(_p, q) { location.replace("#/ask" + (q?.get("q") ? "?q=" + encodeURIComponent(q.get("q")) : "")); }

// ---------------------------------------------------------------- Every NT quotation of the Hebrew Bible
let ntq = null, qmatch = null, ctxTests = null;
const pr = (r) => { const m = /^([1-3]?[A-Za-z]+)\.(\d+)\.(\d+)(?:-(\d+))?$/.exec(r || ""); return m ? { b: m[1], c: +m[2], v1: +m[3], v2: +(m[4] || m[3]) } : null; };
const overlaps = (a, z) => { const p = pr(a), q = pr(z) || (() => { const o = parseOsis(z); return o ? { b: o.b, c: o.c, v1: o.v || 1, v2: o.v2 || o.v || 200 } : null; })(); return p && q && p.b === q.b && p.c === q.c && p.v1 <= q.v2 && q.v1 <= p.v2; };
const MATCH = [[60, "Same wording as the Greek Septuagint", "#1565c0"], [45, "Close to the Septuagint, with changes", "#5c6bc0"], [0, "Own wording — differs from the Septuagint", "#8d6e63"]];
const matchBand = (s) => MATCH.find(([lo]) => s >= lo);
async function loadNtq() {
  if (!ntq) ntq = (await getJSON("../nt-quotes.json")) || { items: [], flags: {} };
  if (!qmatch) qmatch = (await getJSON(`${D}quote-match.json`)) || { items: {} };
  const disc = discItems();
  for (const x of ntq.items) { x.great = disc.find((d) => d.nt.some((n) => overlaps(x.nt, n)) && (!x.ot.length || d.ot.some((o) => x.ot.some((oo) => overlaps(oo, o))))) || null; x.m = qmatch.items[x.id] || null; }
  return ntq;
}
async function viewAllQuotes(_p, q) {
  fill(main(), loading());
  const d = await loadNtq();
  const f = q.get("f") || "", nb = q.get("b") || "";
  const qs = (o) => "#/allquotes?" + new URLSearchParams(Object.entries({ f, b: nb, ...o }).filter(([, v]) => v));
  const keep = (x) => (!nb || pr(x.nt)?.b === nb) && (!f || (f === "great" ? x.great : f === "noted" ? (x.note || x.great || x.flag) : f.startsWith("m") ? (x.m && matchBand(x.m.lxx) === MATCH[+f.slice(1)]) : x.flag === f));
  const items = d.items.filter(keep);
  const ntBooks = BOOKS.filter((b) => b.t === "NT" && d.items.some((x) => pr(x.nt)?.b === b.osis));
  const search = h("input", { type: "search", class: "study-search", placeholder: "Search… (e.g. Isaiah, Psalm 110, virgin, Septuagint)",
    oninput: (e) => { const v = e.target.value.toLowerCase(); document.querySelectorAll("tr.aq").forEach((r) => (r.style.display = r.textContent.toLowerCase().includes(v) ? "" : "none")); } });
  const cnt = (fn) => d.items.filter(fn).length;
  fill(main(), h("h1", {}, "Every New Testament quotation of the Hebrew Bible"),
    h("p", { class: "lead" }, `All ${d.items.length} places where the New Testament directly quotes the Hebrew Bible. Each one is checked against the Greek Septuagint automatically, and known differences from the Hebrew are noted. The ${discItems().length} greatest differences are marked and explained in full on the `, h("a", { href: "#/discrepancies" }, "New Testament vs the Hebrew Bible"), " page."),
    h("div", { class: "chips" }, h("a", { class: `chip${!f ? " on" : ""}`, href: qs({ f: "" }) }, `All (${d.items.length})`),
      h("a", { class: `chip${f === "great" ? " on" : ""}`, href: qs({ f: "great" }) }, `★ Greatest differences (${cnt((x) => x.great)})`),
      h("a", { class: `chip${f === "noted" ? " on" : ""}`, href: qs({ f: "noted" }) }, `With a noted difference (${cnt((x) => x.note || x.great || x.flag)})`),
      Object.entries(d.flags).map(([k, [l, c]]) => h("a", { class: `chip${f === k ? " on" : ""}`, href: qs({ f: k }), style: `--chip:${c}` }, `${l} (${cnt((x) => x.flag === k)})`))),
    h("div", { class: "chips" }, h("span", { class: "small muted" }, "Greek wording: "), MATCH.map(([, l, c], i) => h("a", { class: `chip${f === "m" + i ? " on" : ""}`, href: qs({ f: "m" + i }), style: `--chip:${c}` }, `${l} (${cnt((x) => x.m && matchBand(x.m.lxx) === MATCH[i])})`))),
    h("div", { class: "row" }, search, h("select", { onchange: (e) => (location.hash = qs({ b: e.target.value })) }, h("option", { value: "" }, "All New Testament books"), ntBooks.map((b) => h("option", { value: b.osis, selected: b.osis === nb }, b.name)))),
    h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
      h("thead", {}, h("tr", {}, h("th", {}, "New Testament"), h("th", {}, "Quotes"), h("th", {}, "Greek wording vs the Septuagint"), h("th", {}, "Noted differences"))),
      h("tbody", {}, items.map((x) => { const band = x.m ? matchBand(x.m.lxx) : null; const fl = x.flag ? d.flags[x.flag] : null;
        return h("tr", { class: "aq status-row", style: `--sc:${x.great ? "#c62828" : fl ? fl[1] : band ? band[2] : "#bbb"}` },
          h("td", {}, h("button", { class: "linkish", onclick: () => allQuotePanel(x) }, fmtRef(x.nt))),
          h("td", { class: "small" }, x.ot.length ? refList(x.ot) : "—"),
          h("td", { class: "small" }, x.m ? [h("div", { class: "acc-bar" }, h("span", { style: `width:${x.m.lxx}%;background:${band[2]}` }), h("b", {}, `${x.m.lxx}%`)), h("div", { class: "muted tiny" }, band[1])] : h("span", { class: "muted" }, x.ot.length ? "—" : "no Hebrew Bible source")),
          h("td", { class: "small" }, x.great ? h("div", {}, h("button", { class: "linkish", onclick: x.great.open }, "★ ", x.great.title)) : null,
            fl ? statusChip({ color: fl[1] }, fl[0]) : null, x.note ? h("div", {}, x.note) : null));
      })))),
    h("details", { class: "card" }, h("summary", {}, "How this list works"), h("ul", { class: "small" },
      h("li", {}, "The list follows the standard indexes of New Testament quotations (such as the one printed in the UBS Greek New Testament). Allusions and echoes without an actual quotation are not included, so it is not every connection between the two."),
      h("li", {}, "The Septuagint match compares the actual Greek words of the New Testament verse with the closest passage in the Greek Septuagint (Brenton's edition, based on Codex Vaticanus). It ignores small words and word endings, and the New Testament verse may include its own introduction ('as it is written'), so treat the percentage as a guide, not a verdict."),
      h("li", {}, "'Noted differences' are the known places where the New Testament departs from the Hebrew, follows the Greek against the Hebrew, merges passages or credits the wrong book. The ★ entries are explained in depth.")))
  );
}
async function allQuotePanel(x) {
  const body = h("div", {}, loading());
  openPanel(`${fmtRef(x.nt)} quoting ${x.ot.map(fmtRef).join(" + ") || "?"}`, body);
  const nt = pr(x.nt);
  const ntIl = await interlinear(nt.b, nt.c); const ntK = await chapterOf("kjv", nt.b, nt.c);
  const verses = (a) => Array.from({ length: a.v2 - a.v1 + 1 }, (_, i) => a.v1 + i);
  const parts = [h("h3", {}, "New Testament"), verses(nt).map((v) => h("div", { class: "aq-text" }, h("div", { class: "greek", lang: "grc" }, (ntIl?.[String(v)] || []).map((w) => w[0]).join(" ")), h("div", { class: "small" }, `${v} ${ntK?.[v - 1] || ""}`)))];
  for (const o of x.ot) {
    const r = pr(o); if (!r) continue;
    const il = await interlinear(r.b, r.c); const k = await chapterOf("kjv", r.b, r.c);
    parts.push(h("h3", {}, `Hebrew Bible — ${fmtRef(o)}`), verses(r).map((v) => h("div", { class: "aq-text" }, h("div", { class: "hebrew", lang: "he", dir: "rtl" }, (il?.[String(v)] || []).map((w) => w[0]).join(" ")),
      h("div", { class: "small muted" }, (il?.[String(v)] || []).map((w) => (w[2] || "").replace(/\//g, " ")).join(" ")), h("div", { class: "small" }, `${v} ${k?.[v - 1] || ""}`))));
    const per = x.m?.per?.find((p) => p.ot === o);
    if (per && hasLxx("lxx")) {
      const L = pr(per.lxxAt); const G = (await lxxBook("lxx", L.b))?.[String(L.c)] || {}; const E = (await lxxBook(lxxE(), L.b))?.[String(L.c)] || {};
      const band = matchBand(per.score);
      parts.push(h("h3", {}, `Greek Septuagint — ${fmtRef(per.lxxAt)}`, lxxNote(L.b, r.c) ? h("span", { class: "muted small" }, ` (${lxxNote(L.b, r.c)})`) : null),
        h("p", {}, statusChip({ color: band[2] }, `${per.score}% — ${band[1]}`)),
        verses(L).map((v) => h("div", { class: "aq-text" }, h("div", { class: "greek", lang: "grc" }, G[String(v)] || ""), h("div", { class: "small" }, `${v} ${E[String(v)] || ""}`))));
    }
  }
  if (x.flag) parts.push(h("p", {}, statusChip({ color: ntq.flags[x.flag][1] }, ntq.flags[x.flag][0])));
  if (x.note) parts.push(h("p", {}, h("strong", {}, "Note: "), x.note));
  if (x.great) parts.push(h("p", {}, h("button", { class: "btn primary", onclick: x.great.open }, "★ Full explanation: ", x.great.title)));
  parts.push(h("p", {}, h("a", { class: "btn", href: `#/ask?q=${encodeURIComponent(`How does ${fmtRef(x.nt)} quote ${x.ot.map(fmtRef).join(" and ")}? Compare the Hebrew, the Septuagint and the New Testament wording, and the original context.`)}`, onclick: closePanel }, "💬 Ask a question about this quotation")));
  fill(body, parts);
}

// ---------------------------------------------------------------- set vs written timeline
async function viewSetWritten() {
  fill(main(), loading());
  const d = await getJSON("../set-written.json"); if (!d) return fill(main(), h("p", {}, "Not available."));
  const L = -2050, R = -100, pct = (y) => ((y - L) / (R - L)) * 100;
  const yr = (y) => `${Math.abs(y)} BC`;
  const span = (a) => a[0] === a[1] ? `c. ${yr(a[0])}` : `${-a[0]}–${yr(a[1])}`;
  const ticks = [-2000, -1750, -1500, -1250, -1000, -750, -500, -250];
  const marks = [[-1208, "Merneptah Stele: 'Israel'"], [-722, "Fall of Samaria"], [-587, "Fall of Jerusalem"], [-539, "Cyrus takes Babylon"], [-332, "Alexander"], [-167, "Antiochus IV"]];
  fill(main(), h("h1", {}, "When it is set vs when it was written"),
    h("p", { class: "lead" }, d.intro),
    h("p", {}, h("a", { href: "#/quiz/written" }, "🎯 Quiz: which was written first? ›")),
    h("div", { class: "sw-legend small" }, h("span", { class: "sw-key set" }), " Story set ", h("span", { class: "sw-key trad" }), " Set by tradition only ", h("span", { class: "sw-key wr" }), " Written (scholarly estimate)"),
    h("div", { class: "sw-chart" },
      h("div", { class: "sw-row sw-axis" }, h("div", { class: "sw-label" }), h("div", { class: "sw-track" },
        ticks.map((t) => h("span", { class: "sw-tick", style: `left:${pct(t)}%` }, `${-t}`)),
        marks.map(([y, l]) => h("span", { class: "sw-mark", style: `left:${pct(y)}%`, title: `${l} (${yr(y)})` })))),
      d.items.map((x) => h("div", { class: "sw-row" },
        h("div", { class: "sw-label" }, h("a", { href: `#/read/${x.ref.replace(/\./g, "/")}` }, x.label)),
        h("div", { class: "sw-track" },
          marks.map(([y]) => h("span", { class: "sw-mark", style: `left:${pct(y)}%` })),
          x.set ? h("span", { class: `sw-bar ${x.trad ? "trad" : "set"}`, style: `left:${pct(x.set[0])}%;width:${Math.max(0.6, pct(x.set[1]) - pct(x.set[0]))}%`, title: `Set: ${span(x.set)}${x.setNote ? " — " + x.setNote : ""}${x.trad ? " (traditional dating)" : ""}` }) : h("span", { class: "sw-none small muted", style: `left:1%` }, x.setNote || ""),
          h("span", { class: "sw-bar wr", style: `left:${pct(x.w[0])}%;width:${Math.max(0.6, pct(x.w[1]) - pct(x.w[0]))}%`, title: `Written: ${span(x.w)}${x.wNote ? " — " + x.wNote : ""}` })),
        h("div", { class: "sw-text small muted" }, x.set ? `Set ${span(x.set)}${x.trad ? " (tradition)" : ""}` : (x.setNote || ""), " · ", `Written ${span(x.w)}`, x.wNote ? ` — ${x.wNote}` : "")))),
    h("p", { class: "small" }, "Vertical lines: ", marks.map(([y, l], i) => [i ? "; " : "", `${l} (${yr(y)})`])),
    h("p", { class: "muted small" }, "Writing dates are the ranges most critical scholars accept; many books grew in stages, so the bar covers the main period of composition. Open any chapter's 🏛 Historical context for the details."));
}

/** A warning chip if a Bias-watch entry for this verse rates this translation. */
function flagFor(label, here) {
  const short = (label || "").toUpperCase();
  const hits = here.flatMap((x) => x.r.filter(([t]) => { const k = t.toUpperCase().split(" ")[0]; return short.startsWith(k) || short.includes(`(${k})`) || (bias.translations[t] && label.startsWith(bias.translations[t].split(" (")[0])); }).map((r) => [x, r]));
  return hits.map(([x, r]) => h("div", {}, h("button", { class: "linkish small", onclick: () => biasPanel(x), title: r[1] }, statusChip(bias.levels[r[2]], `⚖ ${bias.levels[r[2]]?.label}`))));
}
function onlineBox(bk, c, v, ws, here) {
  const box = h("div", {});
  const btn = h("button", { class: "btn", onclick: async () => {
    fill(box, loading());
    const lib = (await loadLibrary()).filter((t) => /^(en|eng)$/i.test(t.lang || "") && !manifest.translations.some((m) => m.label === t.label));
    if (!lib.length) { fill(box, h("p", { class: "muted small" }, "The online library couldn't be reached.")); return; }
    const rows = [];
    let i = 0;
    const work = async () => { while (i < lib.length) { const t = lib[i++]; try { const ch = await remoteChapter(t.id, bk.osis, c); if (ch?.[v - 1]) rows.push([t, ch[v - 1], ch]); } catch {} } };
    await Promise.all(Array.from({ length: 6 }, work));
    rows.sort((a, z) => a[0].label.localeCompare(z[0].label));
    fill(box, h("h3", {}, `${rows.length} more English translations from the online library`),
      h("div", { class: "table-wrap" }, h("table", { class: "xsection" }, h("tbody", {}, rows.map(([t, txt, ch]) => h("tr", {},
        h("td", { class: "small" }, h("strong", {}, t.label), h("div", { class: "muted" }, t.license || "")),
        h("td", { class: "cell" }, meaningChips(here, txt, ch, v), ws.length ? vsOrig(txt, glossOf(ws), bk.t) : txt)))))));
  } }, "Load every English translation in the online library");
  fill(box, btn);
  return box;
}

// ================================================================ NT readings of the Hebrew Bible out of context
function ntctxPanel(x) {
  openPanel(x.title,
    h("p", {}, statusChip({ color: KIND_COLOR.ntctx }, ntctx.methods[x.method] || x.method)),
    h("section", { class: "ctx-card" }, h("h3", {}, "📜 In its original context — ", refLink(x.ot)), h("p", {}, x.original), passageBox(widen(x.ot), [x.ot])),
    h("h3", {}, "✝ How the New Testament uses it — ", refLink(x.nt)), h("p", {}, x.ntSays), passageBox(x.nt, [x.nt]),
    h("h3", {}, "What the writer does with the text"), h("p", { class: "def" }, x.explanation),
    h("div", { class: "text-warn" }, h("strong", {}, "Misunderstanding or method?"), h("p", { class: "small" }, x.misread)),
    h("p", {}, h("a", { href: `#/compare2/${parseOsis(x.ot).b}/${parseOsis(x.ot).c}/${parseOsis(x.ot).v || 1}`, onclick: closePanel }, "Compare the Hebrew, Septuagint and English ›")),
    h("h3", {}, "Scholarship"), h("ul", { class: "small" }, x.scholars.map((s) => h("li", {}, s))),
    h("ul", { class: "ext-list" }, wikiLinks(x.links)));
}
function viewNtContext(_p, q) {
  const m = q.get("m") || "";
  const re = proph.items.filter((p) => p.status === "reapplied");
  const items = ntctx.items.filter((x) => !m || x.method === m);
  const ord = (r) => { const p = parseOsis(r); return BOOKS.findIndex((b) => b.osis === p.b) * 1000 + p.c; };
  fill(main(), h("h1", {}, "Where the New Testament reads the Hebrew Bible out of context"),
    h("p", { class: "lead" }, ntctx.intro),
    h("div", { class: "chips" }, h("a", { class: `chip${!m ? " on" : ""}`, href: "#/ntcontext" }, "All"),
      Object.entries(ntctx.methods).map(([k, l]) => h("a", { class: `chip${m === k ? " on" : ""}`, href: `#/ntcontext?m=${k}` }, l))),
    h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
      h("thead", {}, h("tr", {}, h("th", {}, "New Testament"), h("th", {}, "Hebrew Bible source — original context"), h("th", {}, "What the writer does"), h("th", {}, "Misunderstanding or method?"))),
      h("tbody", {}, [...items].sort((a, z) => ord(a.nt) - ord(z.nt)).map((x) => h("tr", { class: "status-row", style: `--sc:${KIND_COLOR.ntctx}` },
        h("td", {}, h("button", { class: "linkish", onclick: () => ntctxPanel(x) }, x.title), h("div", { class: "small" }, refLink(x.nt)), h("span", { class: "tag" }, ntctx.methods[x.method])),
        h("td", { class: "small" }, h("div", {}, refLink(x.ot)), x.original.length > 220 ? x.original.slice(0, 220) + "…" : x.original),
        h("td", { class: "small" }, x.explanation.length > 220 ? x.explanation.slice(0, 220) + "…" : x.explanation),
        h("td", { class: "small" }, x.misread)))))),
    !m ? [h("h2", {}, "Prophecies the New Testament applies to Jesus"), h("p", { class: "small" }, "Each with the full original setting — who, what, when and why."),
      h("div", { class: "cards" }, re.map((x) => h("div", { class: "card status-card", style: `--sc:${proph.statuses.reapplied.color}` },
        h("strong", {}, h("button", { class: "linkish", onclick: () => prophecyPanel(x) }, x.title)),
        h("div", { class: "small" }, refList(x.prophecy.slice(0, 1)), " → ", refList((x.fulfil || []).filter((r) => book(parseOsis(r).b).t === "NT").slice(0, 2))),
        h("p", { class: "small" }, x.context?.original || ""))))] : null,
    h("p", {}, h("a", { href: "#/quotes" }, "Every quotation chain: Hebrew → Septuagint → New Testament ›"), " · ", h("a", { href: "#/nthebrew" }, "Teachings that differ ›")));
}


// ================================================================ one tidy "about this chapter" bar

// ---------------------------------------------------------------- historical context per Hebrew Bible chapter
let chctx = null;
const ctxFor = (b, c) => { const B = chctx?.books?.[b]; if (!B) return null; const sec = B.sections.find((s) => c >= s.ch[0] && c <= s.ch[1]); return sec || B.chapters[String(c)] ? { sec, note: B.chapters[String(c)] } : null; };
const groupsFor = (b, c) => (chctx?.groups || []).filter((g) => g.refs.some((r) => { const [rb, rc] = r.split("."); return rb === b && +rc === c; }));
const GROUP_KIND = { unit: "Belongs together", doublet: "The same story told more than once", parallel: "Told again elsewhere" };
function chapterContextStrip(bk, c) {
  const x = ctxFor(bk.osis, c); if (!x) return null;
  const gs = groupsFor(bk.osis, c);
  return h("div", { class: "ctx-strip" }, h("span", { class: "ctx-icon" }, "🏛"),
    h("div", {}, x.sec ? h("strong", {}, `${x.sec.title} (chapters ${x.sec.ch[0]}${x.sec.ch[1] !== x.sec.ch[0] ? "–" + x.sec.ch[1] : ""}). `) : null, x.note || "",
      h("div", {}, h("button", { class: "linkish small", onclick: () => chapterCtxPanel(bk, c) }, "Historical context ›"),
        gs.length ? [" · ", h("span", { class: "small muted" }, "Goes with: "), gs.slice(0, 2).map((g, i) => [i ? "; " : "", h("button", { class: "linkish small", onclick: () => chapterCtxPanel(bk, c) }, g.title)])] : null)));
}
function ctxRefLink(r, bk, c) {
  const [b, ch, v] = r.split("."); const here = b === bk.osis && +ch === c;
  const label = fmtRef(v ? r : `${b}.${ch}`);
  return here ? h("strong", {}, label) : h("a", { href: `#/read/${b}/${ch}${v ? "/" + v : ""}`, onclick: closePanel }, label);
}
function readingBlock(list, scholarQ) {
  if (!list?.length && !scholarQ) return null;
  return [h("h3", {}, "References and further reading"),
    h("ul", { class: "refs" }, (list || []).map((x) => h("li", {}, h("a", { href: x.u, target: "_blank", rel: "noopener" }, x.t), h("span", { class: "muted small" }, " · Wikipedia"))),
      scholarQ ? h("li", {}, h("a", { href: "https://scholar.google.com/scholar?q=" + encodeURIComponent(scholarQ), target: "_blank", rel: "noopener" }, "Scholarly articles on this"), h("span", { class: "muted small" }, " · Google Scholar")) : null),
    list?.length ? h("p", { class: "muted tiny" }, "Wikipedia is a starting point: each article's own references lead to the primary sources and the scholarship.") : null];
}
function chapterCtxPanel(bk, c) {
  const x = ctxFor(bk.osis, c); if (!x) return;
  const s = x.sec; const gs = groupsFor(bk.osis, c);
  const ev = s?.evidence?.map((id) => anc.items.find((a) => a.id === id)).filter(Boolean) || [];
  const others = s ? Array.from({ length: s.ch[1] - s.ch[0] + 1 }, (_, i) => s.ch[0] + i) : [];
  openPanel(`${bk.name} ${c}: historical context`,
    x.note ? h("p", {}, h("strong", {}, `${bk.name} ${c}: `), x.note) : null,
    s ? [h("h3", {}, s.title, h("span", { class: "muted small" }, ` — chapters ${s.ch[0]}–${s.ch[1]}`)),
      h("p", {}, h("strong", {}, "Setting: "), s.setting),
      h("p", {}, h("strong", {}, "When written: "), s.written),
      h("p", {}, h("strong", {}, "What was happening: "), s.then),
      others.length > 1 ? h("p", { class: "small" }, h("strong", {}, "Chapters in this section: "), others.map((n, i) => [i ? " · " : "", n === c ? h("strong", {}, n) : h("a", { href: `#/read/${bk.osis}/${n}`, onclick: closePanel }, n)])) : null] : null,
    gs.length ? [h("h3", {}, "Chapters that belong together"), gs.map((g) => h("div", { class: "ctx-group" },
      h("div", {}, h("strong", {}, g.title), " ", statusChip({ color: g.kind === "doublet" ? "#6a1b9a" : g.kind === "parallel" ? "#1565c0" : "#2e7d32" }, GROUP_KIND[g.kind])),
      h("div", { class: "small" }, g.refs.map((r, i) => [i ? " · " : "", ctxRefLink(r, bk, c)])),
      g.note ? h("div", { class: "small muted" }, g.note) : null))] : null,
    ev.length ? [h("h3", {}, "Evidence outside the Bible"), h("ul", {}, ev.map((a) => h("li", {}, h("button", { class: "linkish", onclick: () => ancientPanel(a) }, a.title))))] : null,
    s ? readingBlock(ctxRefs.sections[`${bk.osis}:${s.ch[0]}`], `${s.title} ${bk.name} historical context`) : null,
    h("p", {}, h("a", { class: "btn", href: `#/ask?q=${encodeURIComponent(`What was happening historically when ${bk.name} ${c} was written, and what was it set against?`)}`, onclick: closePanel }, "💬 Ask a question about this chapter's history")),
    h("p", { class: "muted tiny" }, "Dates and authorship follow mainstream historical scholarship; where scholars disagree, the text says so. Traditional views are given in the book introduction."));
}
function chapterInfo(bk, c) {
  const x = intros[bk.osis];
  const ps = history.periods.length ? periodsFor(bk.osis, c) : [];
  const arts = history.periods.length ? artifactsFor(bk.osis, c) : [];
  const au = auth.items.filter((a) => a.books.includes(bk.osis));
  const ancHere = anc.items.filter((a) => a.refs.some((r) => { const p = parseOsis(r); return p.b === bk.osis && c >= p.c && c <= (p.c2 || p.c); }));
  const oldest = mss.items.filter((m) => (m.contents || []).some((r) => Array.from({ length: 180 }, (_, i) => i + 1).some((v) => msCovers(r, bk.osis, c, v))) || (m.books || []).includes(bk.osis)).sort((a, z) => a.y - z.y)[0];
  const pill = (icon, label, sub, onclick) => h("button", { class: "info-pill", onclick }, h("span", { class: "ip-icon" }, icon), h("span", {}, h("span", { class: "ip-label" }, label), sub ? h("span", { class: "ip-sub" }, sub) : null));
  const listPanel = (title, items) => openPanel(title, h("ul", {}, items.map(([label, fn]) => h("li", {}, h("button", { class: "linkish", onclick: fn }, label)))));
  return h("div", { class: "chapter-info" },
    pill("📘", `About ${bk.name}`, x?.date ? `written ${x.date.replace(/;.*/, "")}` : null, () => bookPanel(bk)),
    ctxFor(bk.osis, c) ? pill("🏛", "Historical context", ctxFor(bk.osis, c).sec?.title || null, () => chapterCtxPanel(bk, c)) : null,
    au.length ? pill("✍", "Who wrote it", au.length === 1 ? auth.consensus[au[0].consensus] : `${au.length} studies`, () => au.length === 1 ? authPanel(au[0]) : listPanel("Who wrote it", au.map((a) => [a.title, () => authPanel(a)]))) : null,
    ps.length ? pill("⏳", ps[0].name, ps[0].dates.replace(/^Traditional:\s*/, ""), () => periodPanel(ps[0])) : null,
    ancHere.length || arts.length ? pill("🗝", "Outside evidence", `${ancHere.length + arts.length} source${ancHere.length + arts.length > 1 ? "s" : ""}`, () => listPanel("Evidence outside the Bible for this chapter",
      [...ancHere.map((a) => [`${a.title} — ${anc.relations[a.rel]?.label}`, () => ancientPanel(a)]), ...arts.map((a) => [`🏺 ${a.name} (${a.date})`, () => artifactPanel(a)])])) : null,
    oldest ? pill("📜", "Oldest copy", `${oldest.name.replace(/ \(.*\)$/, "")} · ${oldest.short || oldest.date.replace(/\s*\(.*\)/, "")}`, () => msPanel(oldest, (oldest.books || []).includes(bk.osis) ? bk.osis : null)) : null);
}

// ================================================================ one tab for every NT ↔ Hebrew Bible discrepancy
const DISC_KIND = {
  wording: ["Quoted from the Greek, not the Hebrew", "#e65100"],
  context: ["Used out of its original context", "#8e24aa"],
  prophecy: ["Prophecy given a new meaning", "#6a1b9a"],
  teaching: ["Teaching differs", "#1565c0"],
  facts: ["Facts or names differ", "#c62828"],
  noSource: ["Quoted 'scripture' not found", "#5d4037"],
};
function discItems() {
  const out = [];
  const ntOnly = (refs) => (refs || []).filter((r) => book(parseOsis(r)?.b)?.t === "NT");
  const otOnly = (refs) => (refs || []).filter((r) => book(parseOsis(r)?.b)?.t === "OT");
  for (const x of ntctx.items) out.push({ key: "c:" + x.id, kind: x.method === "lxx" ? "wording" : x.method === "error" || x.method === "misattribution" ? "facts" : "context", title: x.title,
    ot: [x.ot], nt: [x.nt], heb: x.original, ntSays: x.ntSays, why: `${x.explanation} ${x.misread}`, open: () => ntctxPanel(x) });
  const usedDiff = new Set();
  for (const p of proph.items.filter((p) => p.status === "reapplied")) {
    if (p.diff) usedDiff.add(p.diff);
    const nt = ntOnly(p.fulfil); if (!nt.length) continue;
    out.push({ key: "p:" + p.id, kind: "prophecy", title: p.title, ot: otOnly(p.prophecy), nt, heb: p.context?.original || p.says, ntSays: p.happened, why: p.critics, open: () => prophecyPanel(p) });
  }
  for (const d of diffs.items.filter((d) => d.nt?.length && !usedDiff.has(d.id))) {
    const kind = d.cat === "nt-lxx" ? "wording" : d.cat === "nt-neither" ? "noSource" : d.cat === "narrative" ? "facts" : "wording";
    out.push({ key: "d:" + d.id, kind, title: d.title, ot: [d.ot], nt: d.nt, heb: d.mt, lxx: d.lxx, ntSays: d.ntr, why: d.note, open: () => diffPanel(d) });
  }
  for (const x of nth.items) out.push({ key: "t:" + x.id, kind: x.cat === "detail" ? "facts" : x.cat === "quote" ? "noSource" : "teaching", title: x.title,
    ot: x.hebrew.refs, nt: x.nt.refs, heb: x.hebrew.says, ntSays: x.nt.says, why: x.why, open: () => nthPanel(x) });
  const ord = (r) => { const p = parseOsis(r || ""); return p ? BOOKS.findIndex((b) => b.osis === p.b) * 1e5 + p.c * 200 + (p.v || 0) : 1e9; };
  return out.sort((a, z) => ord(a.nt[0]) - ord(z.nt[0]));
}
function viewDiscrepancies(_p, q) {
  const kind = q.get("k") || "", nb = q.get("b") || "";
  const all = discItems();
  const items = all.filter((x) => (!kind || x.kind === kind) && (!nb || x.nt.some((r) => parseOsis(r)?.b === nb)));
  const qs = (o) => "#/discrepancies?" + new URLSearchParams(Object.entries({ k: kind, b: nb, ...o }).filter(([, v]) => v));
  const ntBooks = BOOKS.filter((b) => b.t === "NT" && all.some((x) => x.nt.some((r) => parseOsis(r)?.b === b.osis)));
  const search = h("input", { type: "search", class: "study-search", placeholder: "Search… (e.g. virgin, Jonah, Moses, Paul)",
    oninput: (e) => { const v = e.target.value.toLowerCase(); document.querySelectorAll(".disc-card").forEach((c) => (c.style.display = c.textContent.toLowerCase().includes(v) ? "" : "none")); } });
  const card = (x) => {
    const [label, color] = DISC_KIND[x.kind];
    const texts = h("div", { class: "disc-texts" });
    let shown = false;
    return h("article", { class: "card disc-card", style: `--sc:${color}` },
      h("div", { class: "disc-head" }, h("button", { class: "linkish disc-title", onclick: x.open }, x.title), statusChip({ color }, label)),
      h("div", { class: "disc-cols" },
        h("div", { class: "disc-col heb" }, h("div", { class: "disc-label" }, "✡ Hebrew Bible ", refList(x.ot.slice(0, 2))), h("p", {}, x.heb || "—"),
          x.lxx ? h("p", { class: "small muted" }, h("strong", {}, "Greek Septuagint: "), x.lxx) : null),
        h("div", { class: "disc-arrow" }, "→"),
        h("div", { class: "disc-col nt" }, h("div", { class: "disc-label" }, "✝ New Testament ", refList(x.nt.slice(0, 2))), h("p", {}, x.ntSays || "—"))),
      x.why ? h("p", { class: "disc-why small" }, h("strong", {}, "Why they differ: "), x.why.length > 360 ? x.why.slice(0, 360) + "…" : x.why) : null,
      h("div", { class: "row" },
        h("button", { class: "btn", onclick: async () => {
          shown = !shown;
          if (!shown) { fill(texts); return; }
          fill(texts, h("div", { class: "disc-cols" },
            h("div", {}, x.ot.slice(0, 1).map((r) => [h("h4", {}, fmtRef(r)), passageBox(widen(r), [r])])),
            h("div", {}, x.nt.slice(0, 1).map((r) => [h("h4", {}, fmtRef(r)), passageBox(r, [r])]))));
        } }, "Show both passages"),
        h("button", { class: "btn", onclick: x.open }, "Full explanation"),
        x.ot[0] ? h("a", { class: "btn", href: `#/compare2/${parseOsis(x.ot[0]).b}/${parseOsis(x.ot[0]).c}/${parseOsis(x.ot[0]).v || 1}` }, "Hebrew word by word") : null),
      texts);
  };
  fill(main(), h("h1", {}, "New Testament vs the Hebrew Bible"),
    h("p", { class: "lead" }, `The ${all.length} greatest differences: places where the New Testament quotes, retells or interprets the Hebrew Bible differently from what the Hebrew says — side by side, with the reason. Like Matthew reading Isaiah's "young woman" as "virgin" from the Greek translation.`),
    h("p", {}, h("a", { class: "btn primary", href: "#/allquotes" }, "See every New Testament quotation of the Hebrew Bible (289) ›")),
    h("details", { class: "card small" }, h("summary", {}, "Why do these differences exist?"),
      h("p", {}, "The New Testament was written in Greek, mostly by and for Greek speakers, so its writers usually quoted the Greek translation (the Septuagint), which differs from the Hebrew in places. They also read scripture with the methods of their day — finding hidden meanings, applying old texts to new events, linking verses by shared words — the same methods found in the Dead Sea Scrolls and later rabbinic writings. Some differences are simple mistakes of memory or fact. Each entry says which explanation historians favour, and gives the traditional Christian reading too.")),
    h("div", { class: "chips" }, h("a", { class: `chip${!kind ? " on" : ""}`, href: qs({ k: "" }) }, `All (${all.length})`),
      Object.entries(DISC_KIND).map(([k, [l, col]]) => { const n = all.filter((x) => x.kind === k).length; return n ? h("a", { class: `chip status-pick${kind === k ? " on" : ""}`, style: `--sc:${col}`, href: qs({ k }) }, h("span", { class: "sdot" }), `${l} (${n})`) : null; })),
    h("div", { class: "row" }, h("select", { onchange: (e) => (location.hash = qs({ b: e.target.value })) },
      h("option", { value: "" }, "All New Testament books"), ntBooks.map((b) => h("option", { value: b.osis, selected: nb === b.osis }, b.name))), search),
    items.length ? items.map(card) : h("p", { class: "muted" }, "Nothing matches these filters."));
}

// ================================================================ accuracy ranking
const BIAS_NAME = { kjv: "KJV", jps: "JPS 1917", bsb: "BSB", asv: "ASV", web: "WEB", lsv: "LSV", ylt: "YLT", geneva: "Geneva" };
const CTX_THEMES = new Set(["christ", "doctrine", "lxx", "names"]);
const isCtxItem = (x) => x.test && CTX_THEMES.has(x.theme) && book(parseOsis(x.ref)?.b)?.t === "OT";
const ctxPct = (r) => { const it = r.items.filter(([x]) => isCtxItem(x)); if (it.length < 2) return null;
  const W = { faithful: 1, other: 0.75, convention: 0.75, slanted: 0.35, departs: 0 }; return [Math.round(it.reduce((a, [, , lv]) => a + (W[lv] ?? 0.5), 0) / it.length * 100), it.length]; };
function biasRecord(name) {
  const rec = { departs: 0, slanted: 0, faithful: 0, other: 0, total: 0, items: [] };
  for (const x of bias.items) for (const [t, txt, lv] of x.r) if (t === name || t.split(" ")[0] === name) { rec[lv] = (rec[lv] || 0) + 1; rec.total++; rec.items.push([x, txt, lv]); }
  return rec;
}
function recordPanel(name, rec) {
  openPanel(`${name}: known problem passages`,
    h("p", { class: "small" }, `How ${name} renders the ${rec.total} test passages in the Bias watch where it has been checked.`),
    h("ul", {}, rec.items.map(([x, txt, lv]) => h("li", {}, levelChip(lv), " ", h("button", { class: "linkish", onclick: () => biasPanel(x) }, x.title), h("div", { class: "small muted" }, `“${txt}”`)))));
}

// ---------------------------------------------------------------- translation families (accuracy page)
const FAMILIES = [
  ["King James family", "The 1611 King James Version, the Bible it was built on, and its revisions", [["geneva", "1599 · the main English Bible before the KJV"], ["kjv", "1611, text of 1769"], ["webster", "1833 · Noah Webster's light revision"], ["@NKJV", "1982 · New King James"]]],
  ["Revised Version family", "The official 19th-century revision of the KJV, using older manuscripts", [["rv", "1885 · British revision"], ["asv", "1901 · American edition"]]],
  ["Revised Standard Version family", "Revisions of the ASV in modern English", [["@RSV (1946)", "1946 · New Testament"], ["@RSV (1952)", "1952 · whole Bible"], ["@ESV", "2001/2016 · conservative revision of the RSV"], ["@NRSV", "1989"], ["@NRSVue", "2021 · updated edition"]]],
  ["NASB family", "A literal revision of the ASV", [["@NASB 1995", "1995 edition", "NASB"], ["@NASB", "2020 edition"]]],
  ["NIV family", "A fresh evangelical translation", [["@NIV 1984", "1984 edition", "NIV"], ["@NIV 2011", "2011 edition (current NIV)", "NIV"]]],
  ["World English Bible family", "A public-domain update of the ASV", [["web", "World English Bible"], ["wmb", "World Messianic Bible · WEB with Hebrew names"]]],
  ["Berean family", "Modern translations from the Berean project", [["bsb", "Berean Standard Bible"], ["msb", "Majority Standard Bible · BSB from the majority Greek text"], ["met", "Masoretic English Tanakh · BSB conformed to the Leningrad Codex"]]],
  ["Young's Literal family", "Word-for-word translations", [["ylt", "1898 · Robert Young"], ["lsv", "Literal Standard Version · revision of Young's"]]],
  ["Jewish Publication Society", "Jewish translations of the Hebrew Bible", [["jps", "1917"], ["@NJPS", "1985 · New JPS Tanakh"]]],
  ["Catholic", "Translations used in the Catholic Church", [["dra", "Douay-Rheims · from the Latin Vulgate"], ["@Jerusalem Bible", "1966"]]],
  ["Other translations", "Independent translations", [["wyc", "1380s · Wycliffe, from the Latin"], ["darby", "1890 · John Nelson Darby"], ["bbe", "1965 · Bible in Basic English"], ["oeb", "Open English Bible"], ["ulb", "Unlocked Literal Bible"], ["t4t", "Translation for Translators"], ["fbv", "Free Bible Version · NT and Psalms"], ["emtv", "English Majority Text Version · NT"], ["@CSB", "2017 · Christian Standard Bible"], ["@NET", "New English Translation"], ["@NLT", "1996/2015 · New Living Translation (meaning-based)"]]],
];
const W = { faithful: 1, other: 0.75, convention: 0.75, slanted: 0.35, departs: 0 };
/** Hand-checked ratings for one edition; with a parent, the parent's ratings fill in where the edition itself has none. */
function editionRec(name, parent) {
  const by = new Map();
  if (parent) for (const x of bias.items) for (const [t, txt, lv] of x.r) if (t === parent) by.set(x.id, [x, txt, lv]);
  let own = 0;
  for (const x of bias.items) for (const [t, txt, lv] of x.r) if (t === name || t === `${name} (1985)`) { by.set(x.id, [x, txt, lv]); own++; }
  const items = [...by.values()];
  const pct = (list) => list.length ? Math.round(list.reduce((a, [, , lv]) => a + (W[lv] ?? 0.5), 0) / list.length * 100) : null;
  const ctx = items.filter(([x]) => isCtxItem(x));
  return { items, own, total: items.length, pct: pct(items), ctx: ctx.length >= 3 ? pct(ctx) : null, ctxN: ctx.length };
}
function familyTable(meaning) {
  const bar = (pct) => h("div", { class: "acc-bar" }, h("span", { style: `width:${Math.max(0, Math.min(100, pct))}%` }), h("b", {}, `${pct}%`));
  const none = (t) => h("span", { class: "muted small" }, t);
  return h("div", {}, h("div", { class: "table-wrap" }, h("table", { class: "xsection fam" },
    h("thead", {}, h("tr", {}, h("th", {}, "Translation and version"), h("th", {}, "Keeps the original meaning"), h("th", {}, "Keeps the Hebrew Bible's own meaning and context"), h("th", {}, "Based on"))),
    FAMILIES.map(([fname, fnote, members]) => h("tbody", {},
      h("tr", { class: "fam-head" }, h("td", { colspan: 4 }, h("strong", {}, fname), h("span", { class: "muted small" }, ` — ${fnote}`))),
      members.map(([id, note, parent]) => {
        if (!id.startsWith("@")) {
          const m = meaning.find((x) => x.id === id); const t = manifest.translations.find((x) => x.id === id);
          if (!t) return null;
          return h("tr", {}, h("td", { class: "fam-v" }, t.label.replace(/\s*\(.*\)/, "").replace(/ — .*/, ""), h("div", { class: "muted tiny" }, note)),
            h("td", {}, m && m.tested >= 3 ? [bar(m.score), h("button", { class: "linkish tiny", onclick: () => meaningPanel(m) }, `${m.tested} passages ›`)] : none("too few passages in this translation")),
            h("td", {}, m && m.ctxTested >= 3 ? [bar(m.ctxScore), h("button", { class: "linkish tiny", onclick: () => meaningPanel(m, true) }, `${m.ctxTested} passages ›`)] : none("too few passages")),
            h("td", { class: "small" }, "Its full text, checked automatically"));
        }
        const name = id.slice(1); const r = editionRec(name, parent);
        return h("tr", {}, h("td", { class: "fam-v" }, name.replace(/ \(.*\)/, ""), h("sup", { class: "fn", title: "Copyrighted translation — see the note below the table" }, "†"), h("div", { class: "muted tiny" }, note)),
          h("td", {}, r.total >= 5 ? [bar(r.pct), h("button", { class: "linkish tiny", onclick: () => recordPanel(name, r) }, `${r.total} passages ›`)] : none(`only ${r.total} passage${r.total === 1 ? "" : "s"} checked`)),
          h("td", {}, r.ctx != null ? bar(r.ctx) : none("too few passages")),
          h("td", { class: "small" }, parent ? `Hand-checked: ${r.own} passage${r.own === 1 ? "" : "s"} where this edition's wording is known, the rest as in the ${parent}` : "Hand-checked passages (copyrighted text)"));
      }))))), h("p", { class: "footnote small" }, COPY_NOTE));
}
const COPY_NOTE = "† Copyrighted translation: its full text can't be checked automatically, so it is rated only on the passages checked by hand. These scores are a starting point, not a final verdict — if you rely on this translation, look further into how it handles the passages that matter to you: compare it verse by verse with the Hebrew or Greek (Compare tab) and check its own footnotes, which often give the literal reading.";
async function viewAccuracy(_p, q) {
  const data = await getJSON(`${D}accuracy.json`);
  const meaning = (data?.meaning || []).filter((m) => m.tested >= 5).sort((a, z) => z.score - a.score || z.tested - a.tested);
  const literal = (t) => (data?.translations || []).filter((x) => x.testament === t);
  const bar = (pct, good = true) => h("div", { class: "acc-bar" }, h("span", { style: `width:${Math.max(0, Math.min(100, pct))}%;${good ? "" : "background:#90a4ae"}` }), h("b", {}, `${pct}%`));
  const lv = (k, n) => n ? h("span", { class: `lvcount lv-${k}`, title: bias.levels[k]?.label }, `${n} ${k === "other" ? "interpretive" : k}`) : null;
  const outside = ["NIV", "ESV", "NASB", "NRSV", "NRSVue", "CSB", "NKJV", "NJPS", "NET", "NLT", "RSV (1952)"].map((n) => [n, biasRecord(n)]).filter(([, r]) => r.total >= 3)
    .map(([n, r]) => [n, r, Math.round(((r.faithful * 1 + (r.other || 0) * 0.75 + r.slanted * 0.35) / r.total) * 100)]).sort((a, z) => z[2] - a[2]);
  fill(main(), h("h1", {}, "How faithful is my translation?"),
    h("p", { class: "lead" }, `Translations are ranked by how they handle the ${bias.items.filter((x) => x.test).length} passages where the meaning is actually at stake — "young woman" or "virgin", "murder" or "kill", "Sheol" or "hell", added verses, changed numbers, women made into men. Each translation's own text is checked automatically.`),
    meaning.length ? h("div", { class: "table-wrap" }, h("table", { class: "xsection acc" },
      h("thead", {}, h("tr", {}, h("th", {}, "#"), h("th", {}, "Translation"), h("th", {}, "Keeps the original meaning"), h("th", {}, "Keeps the Hebrew Bible's own meaning and context"), h("th", {}, "Verdicts"), h("th", {}, "How literal (OT)"))),
      h("tbody", {}, meaning.map((m, i) => {
        const it = tguide.items.find((g) => g.id === m.id); const ap = tguide.approaches[it?.approach];
        const lit = literal("OT").find((x) => x.id === m.id);
        return h("tr", { class: "status-row", style: `--sc:${ap?.color || "#999"}` },
          h("td", { class: "acc-rank" }, i + 1),
          h("td", {}, h("strong", {}, m.label.replace(/\s*\(.*\)/, "")), ap ? h("div", {}, statusChip(ap)) : null),
          h("td", {}, bar(m.score), h("button", { class: "linkish small", onclick: () => meaningPanel(m) }, `see all ${m.tested} passages ›`)),
          h("td", {}, m.ctxTested >= 3 ? [bar(m.ctxScore), h("button", { class: "linkish small", onclick: () => meaningPanel(m, true) }, `see ${m.ctxTested} passages ›`)] : h("span", { class: "muted small" }, "too few passages")),
          h("td", { class: "small" }, lv("faithful", m.faithful), " ", lv("other", m.other), " ", lv("slanted", m.slanted), " ", lv("departs", m.departs)),
          h("td", { class: "small" }, lit ? [bar(lit.score, false), h("button", { class: "linkish tiny", onclick: () => literalPanel(lit) }, "by book")] : "—"));
      })))) : h("p", { class: "notice" }, "The ranking is calculated when the site is built and will appear after the next build."),
    h("details", { class: "card", open: true }, h("summary", {}, "How the ranking works"),
      h("ul", { class: "small" },
        h("li", {}, h("strong", {}, "Keeps the original meaning: "), "for each documented problem passage, the translation's actual wording is checked (e.g. does Isaiah 7:14 say 'virgin' or 'young woman'?). Faithful = 100%, interpretive = 75%, slanted = 35%, departs = 0%, averaged."),
        h("li", {}, h("strong", {}, "Departs "), "means the English says something the Hebrew or Greek does not; ", h("strong", {}, "slanted "), "means a possible reading chosen to fit a doctrine; ", h("strong", {}, "interpretive "), "means a defensible choice that changes the feel."),
        h("li", {}, h("strong", {}, "Keeps the Hebrew Bible's own meaning and context: "), "scored on 42 Hebrew Bible passages where a translation can read later ideas back into the text instead of letting it mean what it meant in its own time. 16 are from the Bias watch — Jesus (Isaiah 7:14 'virgin', Psalm 22:16 'pierced', Psalm 2:12 'Kiss the Son', Daniel 9:25 'the Messiah'), later doctrine (Genesis 1:2 'Spirit of God', Sheol as 'hell'), the Septuagint's wording, and 'Lucifer'. 26 more come from the ", h("a", { href: "#/discrepancies" }, "85 greatest differences between the New Testament and the Hebrew Bible"), ": verses where a translation can either keep the Hebrew or match the New Testament's version — Psalm 40:6 'ears' or 'a body', Amos 9:12 'Edom' or 'mankind', Isaiah 25:8 'forever' or 'in victory', Psalm 110:1 'my lord' or 'my Lord', Proverbs 3:34 'scorns the scorners' or 'opposes the proud'. A high score means the translation lets the Hebrew Bible speak in its own setting. (The other 85 entries can't be scored this way: every translation renders the Hebrew the same, and the difference lies in how the New Testament reads it.)"),
        h("li", {}, h("strong", {}, "How literal "), "is a secondary measure: how many of the translation's words match a word-for-word gloss of the Hebrew. Spelling, verb forms and common synonyms are ignored. A low figure can simply mean natural English."),
        h("li", {}, "The test passages are the ones scholars most often discuss; they are not a random sample. Tap 'see all passages' to check each verdict yourself."))),
    h("h2", {}, "Scores by translation family"),
    h("p", { class: "small" }, "Each translation with its earlier and later versions. Translations whose full text is in the app are checked automatically; copyrighted ones are rated on passages checked by hand."),
    familyTable(meaning),
    h("h2", {}, "Popular translations not in the app"),
    h("p", { class: "small" }, "Their full text is copyrighted, so they are rated on the passages where their wording has been checked by hand:"),
    h("div", { class: "table-wrap" }, h("table", { class: "xsection" },
      h("thead", {}, h("tr", {}, h("th", {}, "Translation"), h("th", {}, "Keeps the original meaning"), h("th", {}, "Keeps the Hebrew Bible's own meaning and context"), h("th", {}, "Verdicts"))),
      h("tbody", {}, outside.map(([n, r, pct]) => h("tr", {},
        h("td", {}, h("strong", {}, n), h("sup", { class: "fn", title: "Copyrighted translation — see the note below the table" }, "†"), h("div", { class: "muted tiny" }, bias.translations[n] || "")),
        h("td", {}, bar(pct), h("button", { class: "linkish small", onclick: () => recordPanel(n, r) }, `see ${r.total} passages ›`)),
        h("td", {}, (() => { const c = ctxPct(r); return c ? [bar(c[0]), h("div", { class: "muted tiny" }, `${c[1]} hand-checked passages`)] : h("span", { class: "muted small" }, "too few passages"); })()),
        h("td", { class: "small" }, lv("faithful", r.faithful), " ", lv("other", r.other), " ", lv("slanted", r.slanted), " ", lv("departs", r.departs))))))),
    h("p", { class: "footnote small" }, COPY_NOTE, " Figures based on few checked passages are less reliable."),
    h("p", {}, h("a", { href: "#/translations" }, "Which translation should I read? ›"), " · ", h("a", { href: "#/compare2" }, "Compare any verse ›")));
}
async function meaningPanel(m, ctxOnly = false) {
  const body = h("div", {}, loading());
  openPanel(`${m.label.replace(/\s*\(.*\)/, "")}: ${ctxOnly ? "Hebrew Bible context check" : "meaning check"}`, h("p", { class: "small" }, ctxOnly ? "Hebrew Bible passages where a translation can read later ideas back into the text, with this translation's own wording and the verdict." : "Each documented problem passage, with this translation's own wording and the verdict."), body);
  if (!ctxTests) ctxTests = (await getJSON("../context-tests.json")) || { items: [] };
  const disc = ctxOnly ? discItems() : [];
  const find = (id) => { const b = bias.items.find((z) => z.id === id); if (b) return b;
    const c = ctxTests.items.find((z) => z.id === id); if (!c) return null; const d = disc.find((z) => z.key === c.disc);
    return { ref: c.ref, title: c.title, lit: c.hebrew, open: d ? d.open : () => (location.hash = `#/compare2/${c.ref.replace(/\./g, "/")}`) }; };
  const rows = await Promise.all(m.rated.filter(([id]) => ctxOnly ? (id.startsWith("ctx-") || isCtxItem(bias.items.find((b) => b.id === id) || {})) : !id.startsWith("ctx-")).map(async ([id, lv]) => {
    const x = find(id); if (!x) return null;
    const p = parseOsis(x.ref); const ch = await chapterOf(m.id, p.b, p.c);
    return [x, lv, ch?.[p.v - 1] || "(verse not present)"];
  }));
  const order = { departs: 0, slanted: 1, other: 2, faithful: 3 };
  fill(body, rows.filter(Boolean).sort((a, z) => order[a[1]] - order[z[1]]).map(([x, lv, txt]) => h("div", { class: "mrow" },
    h("div", {}, levelChip(lv), " ", h("button", { class: "linkish", onclick: () => (x.open ? x.open() : biasPanel(x)) }, x.title)),
    h("div", { class: "small" }, h("strong", {}, `${fmtRef(x.ref)}: `), txt),
    h("div", { class: "small muted" }, `Original: “${x.lit}”`))));
}
function literalPanel(lit) {
  openPanel(`${lit.label.replace(/\s*\(.*\)/, "")}: how literal, book by book`,
    h("p", { class: "small" }, "Share of the translation's words that match a word-for-word gloss of the Hebrew. Higher = closer to the Hebrew wording, not necessarily better."),
    h("div", { class: "acc-book-grid" }, BOOKS.filter((b) => lit.books[b.osis] != null).map((b) => h("a", { href: `#/compare2/${b.osis}/1/1`, onclick: closePanel },
      h("span", {}, b.name), h("div", { class: "acc-bar" }, h("span", { style: `width:${lit.books[b.osis]}%;background:#90a4ae` }), h("b", {}, `${lit.books[b.osis]}%`))))));
}

/** Meaning verdicts for one translation's verse, from the Bias-watch tests for this verse. */
function meaningChips(here, txt, ch, v) {
  const out = here.filter((x) => x.test).map((x) => { const lv = rateVerse(x.test, txt, [ch?.[v - 2], ch?.[v]]); return lv && h("button", { class: "mchip", onclick: () => biasPanel(x), title: x.title }, levelChip(lv)); }).filter(Boolean);
  return out.length ? h("div", { class: "mchips" }, out) : null;
}

// ================================================================ interactive: reader polls
const POLL_URL = "https://rkxzfzzjzrnkiyopbdke.supabase.co/functions/v1/poll";
const POLLS = {
  hard: { q: "Do you agree with how the text presents it?", opts: ["Yes", "For its time, but not today", "No", "Not sure"] },
  firsts: { q: "Do you agree this idea was new or ahead of its time?", opts: ["Yes, clearly", "Partly", "No, it was already around", "Not sure"] },
};
function voterId() {
  try {
    let v = localStorage.getItem("bible-study:voter");
    if (!v) { v = (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^A-Za-z0-9-]/g, ""); localStorage.setItem("bible-study:voter", v); }
    return v;
  } catch { return null; }
}
const myVotes = () => { try { return JSON.parse(localStorage.getItem("bible-study:votes") || "{}"); } catch { return {}; } };
function pollBox(poll, item) {
  const P = POLLS[poll], key = poll + ":" + item;
  const wrap = h("div", { class: "poll" });
  const status = h("p", { class: "small muted poll-note" }, "Anonymous. Everyone's answers appear after you choose.");
  const bars = h("div", { class: "poll-bars" });
  const show = (res, mine) => {
    if (!res || !res.total) { fill(bars); return; }
    fill(bars, P.opts.map((o, i) => {
      const pct = Math.round(100 * (res.counts[i] || 0) / res.total);
      return h("div", { class: `poll-bar${i === mine ? " mine" : ""}` },
        h("span", { class: "poll-lbl" }, o, i === mine ? " ✓" : ""), h("span", { class: "poll-track" }, h("span", { style: `width:${pct}%` })), h("b", {}, pct + "%"));
    }), h("p", { class: "small muted" }, `${res.total} ${res.total === 1 ? "reader has" : "readers have"} answered.`));
  };
  const vote = async (i) => {
    const voter = voterId();
    if (!voter) { status.textContent = "Your browser is blocking storage, so voting isn't available here."; return; }
    btns.forEach((b, j) => b.classList.toggle("on", j === i));
    status.textContent = "Saving…";
    try {
      const r = await fetch(POLL_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ poll, item, choice: i, voter }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "error");
      const mv = myVotes(); mv[key] = i; try { localStorage.setItem("bible-study:votes", JSON.stringify(mv)); } catch {}
      status.textContent = "Thanks — you can change your answer at any time.";
      show(j, i);
    } catch (e) { status.textContent = "Couldn't save your answer right now. Please try again later."; }
  };
  const btns = P.opts.map((o, i) => h("button", { class: "chip", onclick: () => vote(i) }, o));
  const mine = myVotes()[key];
  if (mine !== undefined) {
    btns[mine]?.classList.add("on");
    status.textContent = "Your answer is saved — you can change it.";
    fetch(`${POLL_URL}?poll=${poll}&item=${encodeURIComponent(item)}`).then((r) => r.json()).then((j) => show(j, mine)).catch(() => {});
  }
  wrap.append(h("h4", {}, "🗳 ", P.q), h("div", { class: "chips" }, btns), bars, status);
  return wrap;
}

// ================================================================ interactive: manuscript timeline
function msBooks(m) {
  const out = new Set(m.books || []);
  const idx = (o) => BOOKS.findIndex((b) => b.osis === o);
  for (const r of m.contents || []) {
    const [a, z] = r.split("-");
    const ba = a.split(".")[0], bz = z && /^[1-3]?[A-Za-z]+\./.test(z) ? z.split(".")[0] : ba;
    const i = idx(ba), j = idx(bz);
    if (i < 0) continue;
    for (let k = i; k <= (j >= i ? j : i); k++) out.add(BOOKS[k].osis);
  }
  return out;
}
function msTimeline(list) {
  const SEG = [[-650, -300, 0, 0.1], [-300, 500, 0.1, 0.86], [500, 1050, 0.86, 1]];
  const fx = (y) => { for (const [a, b, p, q] of SEG) if (y <= b) return p + (Math.max(y, a) - a) / (b - a) * (q - p); return 1; };
  const fy = (t) => { for (const [a, b, p, q] of SEG) if (t <= q) return Math.round(a + (t - p) / (q - p) * (b - a)); return 1050; };
  const yr = (y) => (y < 0 ? `${-y} BC` : `AD ${y}`);
  const narrow = matchMedia("(max-width: 760px)").matches;
  const W = narrow ? 520 : 1000, L = 6, BAR = narrow ? 8 : 7, GAP = 3, FS = narrow ? 15 : 12;
  const band = (m) => { const bs = msBooks(m); let ot = false, nt = false; for (const o of bs) { const b = BOOKS.find((x) => x.osis === o); if (b?.t === "NT") nt = true; else if (b) ot = true; } return ot && nt ? "both" : nt ? "NT" : "OT"; };
  const BANDS = [["OT", "Old Testament"], ["NT", "New Testament"], ["both", "Whole Bibles"]];
  const svgNS = "http://www.w3.org/2000/svg";
  const S = (tag, attrs, ...kids) => { const el = document.createElementNS(svgNS, tag); for (const [k, v] of Object.entries(attrs || {})) if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v); for (const c of kids.flat(Infinity)) if (c != null) el.append(c); return el; };
  let y0 = 18; const groups = [];
  for (const [k, label] of BANDS) {
    const items = list.filter((m) => band(m) === k).sort((a, z) => a.range[0] - z.range[0]);
    const lanes = [];
    const placed = items.map((m) => {
      const x1 = fx(m.range[0]) * (W - 2 * L) + L, x2 = Math.max(fx(m.range[1]) * (W - 2 * L) + L, x1 + 6);
      let lane = lanes.findIndex((end) => end + 3 < x1); if (lane < 0) { lane = lanes.length; lanes.push(0); } lanes[lane] = x2;
      return { m, x1, x2, lane };
    });
    const top = y0 + 16;
    groups.push(S("text", { x: L, y: y0 + 10, class: "tl-band", "font-size": FS }, label),
      ...placed.map(({ m, x1, x2, lane }) => S("rect", { x: x1, y: top + lane * (BAR + GAP), width: x2 - x1, height: BAR, rx: 3,
        class: `tl-bar tl-${k}${m.debated ? " tl-deb" : ""}`, tabindex: 0, role: "button", "aria-label": `${m.name}, ${m.date}`, onclick: () => msPanel(m),
        onkeydown: (e) => { if (e.key === "Enter") msPanel(m); } }, S("title", {}, `${m.name} — ${m.date}`))));
    y0 = top + lanes.length * (BAR + GAP) + 10;
  }
  const H = y0 + 22;
  const ticks = narrow ? [-600, -300, 1, 200, 400, 1000] : [-600, -300, -100, 1, 100, 200, 300, 400, 500, 1000];
  const axis = ticks.map((t) => { const x = fx(t) * (W - 2 * L) + L; return [S("line", { x1: x, x2: x, y1: 12, y2: H - 18, class: "tl-grid" }), S("text", { x: Math.min(Math.max(x, 22), W - 22), y: H - 4, class: "tl-tick", "text-anchor": "middle", "font-size": FS - 1 }, t < 0 ? `${-t} BC` : t === 1 ? "AD 1" : `${t}`)]; });
  const cursor = S("line", { x1: 0, x2: 0, y1: 6, y2: H - 18, class: "tl-cursor" });
  const svg = S("svg", { viewBox: `0 0 ${W} ${H}`, class: "tl-svg", role: "img", "aria-label": "Timeline of the oldest manuscripts" }, axis, groups, cursor);
  const out = h("div", { class: "tl-out" });
  const label = h("b", { class: "tl-year" });
  const slider = h("input", { type: "range", min: 0, max: 1000, step: 1, class: "tl-slider", "aria-label": "Year" });
  const ot = BOOKS.filter((b) => b.t === "OT"), nt = BOOKS.filter((b) => b.t === "NT");
  const set = (y) => {
    label.textContent = yr(y);
    const x = fx(y) * (W - 2 * L) + L; cursor.setAttribute("x1", x); cursor.setAttribute("x2", x);
    const sure = new Set(), maybe = new Set(); let nSure = 0, nMaybe = 0;
    for (const m of list) {
      if (m.range[1] <= y) { nSure++; msBooks(m).forEach((b) => sure.add(b)); }
      else if (m.range[0] <= y) { nMaybe++; msBooks(m).forEach((b) => maybe.add(b)); }
    }
    const grid = (bs) => h("div", { class: "tl-grid66" }, bs.map((b) => h("a", { href: `#/read/${b.osis}/1`, title: b.name,
      class: `tl-bk ${sure.has(b.osis) ? "sure" : maybe.has(b.osis) ? "maybe" : ""}` }, b.sil.slice(0, 3))));
    const cnt = (bs) => `${bs.filter((b) => sure.has(b.osis)).length}` + (bs.some((b) => maybe.has(b.osis) && !sure.has(b.osis)) ? ` (+${bs.filter((b) => maybe.has(b.osis) && !sure.has(b.osis)).length} possibly)` : "");
    fill(out,
      h("p", {}, `By ${yr(y)}: `, h("b", {}, `${nSure}`), ` of these manuscripts certainly existed`, nMaybe ? [", and ", h("b", {}, `${nMaybe}`), " more possibly (their dates are uncertain)"] : "", "."),
      h("p", { class: "small" }, h("b", {}, "Old Testament books with a surviving copy: "), cnt(ot), " of 39"), grid(ot),
      h("p", { class: "small" }, h("b", {}, "New Testament books: "), cnt(nt), " of 27"), grid(nt),
      h("p", { class: "small muted" }, h("span", { class: "tl-bk sure key" }, ""), " surely copied by then · ", h("span", { class: "tl-bk maybe key" }, ""), " possibly, if the earliest date estimate is right · tap a book to read it"));
  };
  slider.addEventListener("input", () => set(fy(slider.value / 1000)));
  const jump = (y) => { slider.value = Math.round(fx(y) * 1000); set(y); };
  const start = 200; slider.value = Math.round(fx(start) * 1000);
  const wrap = h("section", { class: "card tl-card" },
    h("h2", {}, "Drag through time"),
    h("p", { class: "small muted" }, "Each bar is a manuscript, spanning the range of dates scholars give it. Pale dashed bars have debated dates. Tap a bar for details; drag the slider to see which books survive in a copy by that year."),
    h("div", { class: "tl-scroll" }, svg),
    h("div", { class: "tl-ctl" }, slider, label),
    h("div", { class: "chips" }, [[-100, "100 BC"], [68, "AD 68 (Qumran)"], [200, "AD 200"], [300, "AD 300"], [400, "AD 400"], [1008, "AD 1008"]].map(([y, l]) => h("button", { class: "chip", onclick: () => jump(y) }, l))),
    out);
  set(start);
  return wrap;
}

// ================================================================ interactive: quizzes
const QUIZZES = {
  mss: ["📜", "Which copy is older?", "The oldest manuscripts of the Bible"],
  firsts: ["🌱", "Was it first?", "Good ideas the Bible introduced — and what came before"],
  written: ["🕰", "Which was written first?", "When the parts of the Hebrew Bible were written"],
  mixed: ["🎯", "Mixed", "A bit of everything"],
};
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
async function quizQuestions(set) {
  const qs = [];
  if (set === "mss" || set === "mixed") {
    const L = mss.items.filter((m) => m.range);
    for (let t = 0; t < 200 && qs.length < (set === "mixed" ? 3 : 8); t++) {
      const [a, b] = shuffle(L);
      if (!(a.range[1] < b.range[0] || b.range[1] < a.range[0]) || Math.abs(a.y - b.y) < 40) continue;
      if (qs.some((q) => q.ids.includes(a.id) && q.ids.includes(b.id))) continue;
      const older = a.range[1] < b.range[0] ? a : b;
      qs.push({ ids: [a.id, b.id], q: "Which of these copies is older?", opts: [a.name, b.name], ans: [a, b].indexOf(older),
        why: `${a.name}: ${a.short || a.date}. ${b.name}: ${b.short || b.date}.`, open: () => msPanel(older), openLabel: older.name });
    }
  }
  if (set === "firsts" || set === "mixed") {
    if (!firsts) firsts = (await getJSON("../bible-firsts.json")) || { items: [], ratings: {} };
    const keys = Object.keys(firsts.ratings);
    for (const x of shuffle(firsts.items).slice(0, set === "mixed" ? 3 : 8))
      qs.push({ q: `“${x.title}” — was the Bible first?`, opts: keys.map((k) => firsts.ratings[k][0]), ans: keys.indexOf(x.rating),
        why: x.first, open: () => { location.hash = `#/firsts?q=${encodeURIComponent(x.title.split(" ").slice(0, 3).join(" "))}`; }, openLabel: "the full entry" });
  }
  if (set === "written" || set === "mixed") {
    const sw = (await getJSON("../set-written.json"))?.items || [];
    for (let t = 0; t < 300 && qs.filter((q) => q.sw).length < (set === "mixed" ? 2 : 8); t++) {
      const [a, b] = shuffle(sw);
      if (!(a.w[1] < b.w[0] || b.w[1] < a.w[0])) continue;
      if (qs.some((q) => q.sw && q.ids.includes(a.label) && q.ids.includes(b.label))) continue;
      const first = a.w[1] < b.w[0] ? a : b;
      const d = (x) => `${x.label}: written c. ${-x.w[0]}${x.w[0] === x.w[1] ? "" : "–" + -x.w[1]} BC${x.wNote ? " (" + x.wNote + ")" : ""}`;
      qs.push({ sw: true, ids: [a.label, b.label], q: "Which was written first, according to most historians?", opts: [a.label, b.label], ans: [a, b].indexOf(first),
        why: `${d(a)}. ${d(b)}. These are scholarly estimates, and some are debated.`, open: () => { location.hash = "#/setwritten"; }, openLabel: "the timeline" });
    }
  }
  return shuffle(qs);
}
async function viewQuiz(p) {
  const set = QUIZZES[p[0]] ? p[0] : null;
  if (!set) {
    fill(main(), h("h1", {}, "Quizzes"), h("p", { class: "lead" }, "Test yourself — every answer explains why and links to the full entry."),
      h("div", { class: "study-grid" }, Object.entries(QUIZZES).map(([k, [ic, t, d]]) => h("a", { class: "card study-card", href: `#/quiz/${k}` }, h("div", { class: "study-icon" }, ic), h("div", {}, h("strong", {}, t), h("p", { class: "small muted" }, d))))));
    return;
  }
  fill(main(), loading());
  const qs = await quizQuestions(set);
  let i = 0, score = 0;
  const [ic, title] = QUIZZES[set];
  const box = h("div", { class: "quiz" });
  const render = () => {
    if (i >= qs.length) {
      const url = `${location.origin}${location.pathname}#/quiz/${set}`;
      const text = `I scored ${score}/${qs.length} on the Bible Sources quiz “${title}”. Try it:`;
      fill(box, h("div", { class: "card quiz-end" }, h("h2", {}, `${score} / ${qs.length}`),
        h("p", {}, score === qs.length ? "Perfect score!" : score >= qs.length * 0.7 ? "Very good." : "Each answer links to its entry if you'd like to learn more."),
        h("div", { class: "row" }, h("button", { class: "btn primary", onclick: () => viewQuiz([set]) }, "New questions"),
          h("button", { class: "btn", onclick: async () => { if (navigator.share) { try { await navigator.share({ title: "Bible Sources quiz", text, url }); } catch {} } else { await navigator.clipboard?.writeText(`${text} ${url}`); alertless("Link copied"); } } }, "Share my score"),
          h("a", { class: "btn", href: "#/quiz" }, "Other quizzes"))));
      return;
    }
    const q = qs[i];
    const why = h("div", { class: "quiz-why" });
    const btns = q.opts.map((o, k) => h("button", { class: "quiz-opt", onclick: () => {
      if (btns.some((b) => b.disabled)) return;
      btns.forEach((b, j) => { b.disabled = true; if (j === q.ans) b.classList.add("right"); else if (j === k) b.classList.add("wrong"); });
      if (k === q.ans) score++;
      fill(why, h("p", {}, h("b", {}, k === q.ans ? "✓ Right. " : "✗ Not quite. "), q.why),
        h("div", { class: "row" }, h("button", { class: "btn primary", onclick: () => { i++; render(); window.scrollTo(0, 0); } }, i + 1 < qs.length ? "Next question ›" : "See my score"),
          q.open ? h("button", { class: "linkish", onclick: q.open }, `Open ${q.openLabel} ›`) : null));
    } }, o));
    fill(box, h("p", { class: "small muted" }, `Question ${i + 1} of ${qs.length} · score ${score}`), h("h2", { class: "quiz-q" }, q.q), h("div", { class: "quiz-opts" }, btns), why);
  };
  fill(main(), h("h1", {}, ic, " ", title), box);
  render();
}
function alertless(msg) { const t = h("div", { class: "toast" }, msg); document.body.append(t); setTimeout(() => t.remove(), 2000); }

// ================================================================ church traditions and canons
let ctxRefs = { sections: {}, periods: {}, artifacts: {} };
let canons = { books: [], churches: [], statuses: {}, sources: {}, psalmTable: [] };
const tradition = () => canons.churches.find((x) => x.id === settings.tradition) || null;
const tradBooks = () => { const t = tradition(); return t ? canons.books.filter((b) => b.en && t.status[b.id] && t.status[b.id] !== "-") : []; };
/** Hebrew (and most English Bibles') psalm number -> Greek / Slavonic number */
function psLxx(n) {
  if (n <= 8 || n >= 148) return String(n);
  if (n === 9 || n === 10) return "9";
  if (n <= 113) return String(n - 1);
  if (n === 114 || n === 115) return "113";
  if (n === 116) return "114–115";
  if (n <= 146) return String(n - 1);
  return "146–147";
}
function tradSelect() {
  const groups = [...new Set(canons.churches.filter((c) => c.group !== "For comparison").map((c) => c.group))];
  return h("select", { "aria-label": "Church tradition", onchange: (e) => { settings.tradition = e.target.value || ""; saveSettings(); route(); } },
    h("option", { value: "" }, "— None —"),
    groups.map((g) => h("optgroup", { label: g }, canons.churches.filter((c) => c.group === g).map((c) => h("option", { value: c.id, selected: settings.tradition === c.id }, c.name)))),
    h("optgroup", { label: "Western" }, canons.churches.filter((c) => c.group === "For comparison").map((c) => h("option", { value: c.id, selected: settings.tradition === c.id }, c.name))));
}
function stBadge(code) {
  const [label, color] = canons.statuses[code] || ["", "transparent"];
  return code === "-" ? h("span", { class: "cn-cell cn-none", title: label }, "—") : h("span", { class: "cn-cell", style: `background:${color}`, title: label }, code === "c" ? "✓" : code === "r" ? "R" : code === "n" ? "N" : code === "a" ? "A" : "M");
}
function addBible(id) {
  for (const key of ["versionsOT", "versionsNT"]) if (!settings[key].includes(id)) settings[key] = [...settings[key], id];
  saveSettings();
}
function viewCanon(_p, q) {
  const sel = q.get("church") || settings.tradition || "";
  const cols = canons.churches;
  const libName = (id) => libById.get(id)?.label || id.replace(/^ao:/, "");
  loadLibrary().then(() => document.querySelectorAll("[data-bible]").forEach((el) => { el.textContent = libName(el.dataset.bible); }));
  const card = (c) => h("details", { class: `card cn-church${c.id === sel ? " on" : ""}`, id: "c-" + c.id, open: c.id === sel },
    h("summary", {}, h("strong", {}, c.name), c.also ? h("span", { class: "small muted" }, " — " + c.also) : null, h("span", { class: "tag" }, c.group)),
    h("p", {}, c.note),
    h("p", { class: "small" }, h("b", {}, "Psalm numbering: "), c.psalms === "lxx" ? "Greek (Septuagint) numbering — Psalm 50 is the Hebrew Psalm 51." : "Hebrew numbering."),
    h("p", { class: "small" }, h("b", {}, "Books beyond the Hebrew Bible: "),
      canons.books.filter((b) => c.status[b.id] !== "-").map((b, i) => [i ? ", " : "", b.en ? h("a", { href: `#/dc/${b.id}/1` }, b.name) : b.name, c.status[b.id] === "c" ? "" : ` (${(canons.statuses[c.status[b.id]] || [""])[0].toLowerCase()})`]),
      canons.books.some((b) => c.status[b.id] !== "-") ? "" : "none."),
    c.bibles.length ? h("p", { class: "small" }, h("b", {}, "Read it here: "), c.bibles.map((id, i) => [i ? " · " : "", h("button", { class: "linkish", onclick: (e) => { addBible(id); e.target.textContent += " ✓ added"; } }, h("span", { "data-bible": id }, libName(id)))]),
      h("span", { class: "muted" }, " — tap to add beside your current Bible")) : null,
    c.group !== "For comparison" ? h("p", {}, settings.tradition === c.id ? h("span", { class: "small" }, "✓ This is your tradition. ", h("button", { class: "linkish small", onclick: () => { settings.tradition = ""; saveSettings(); route(); } }, "Clear"))
      : h("button", { class: "btn", onclick: () => { settings.tradition = c.id; saveSettings(); route(); } }, `Use the ${c.name} tradition`)) : null,
    h("div", { class: "small" }, h("b", {}, "Sources: "), c.sources.map((k, i) => [i ? " · " : "", h("a", { href: canons.sources[k].url, target: "_blank", rel: "noopener" }, canons.sources[k].label)])));
  fill(main(), h("h1", {}, "Which books are in the Bible?"),
    h("p", { class: "lead" }, canons.intro),
    h("p", { class: "trad-pick" }, h("b", {}, "Your tradition: "), tradSelect(), " ", h("span", { class: "small muted" }, "— adds its extra books to the reader's book menu and shows its Psalm numbering.")),
    h("div", { class: "cn-legend small" }, Object.entries(canons.statuses).map(([k]) => h("span", {}, stBadge(k), " ", canons.statuses[k][0]))),
    h("div", { class: "cn-wrap" }, h("table", { class: "cn-table" },
      h("thead", {}, h("tr", {}, h("th", { class: "cn-book" }, "Book"), cols.map((c) => h("th", { class: c.id === sel ? "on" : "" }, h("a", { href: `#/canon?church=${c.id}` }, c.name))))),
      h("tbody", {}, canons.books.map((b) => h("tr", {},
        h("th", { class: "cn-book" }, b.en ? h("a", { href: `#/dc/${b.id}/1` }, b.name) : b.name),
        cols.map((c) => h("td", { class: c.id === sel ? "on" : "" }, stBadge(c.status[b.id])))))))),
    h("p", { class: "small muted" }, "Scroll sideways to see every church. Tap a book to read it (English and Greek), or a church for its details."),
    h("h2", {}, "The churches"), cols.map(card),
    h("h2", {}, "Psalm numbering"),
    h("p", {}, "Orthodox and Eastern Catholic Bibles number the Psalms as the Greek Septuagint does, one lower than Hebrew and most English Bibles for most of the book. With a tradition chosen, the reader shows both numbers."),
    h("table", { class: "xsection narrow" }, h("thead", {}, h("tr", {}, h("th", {}, "Greek / Slavonic"), h("th", {}, "Hebrew / most English"))),
      h("tbody", {}, canons.psalmTable.map(([g, he]) => h("tr", {}, h("td", {}, g), h("td", {}, he))))),
    h("p", { class: "small" }, h("a", { href: canons.sources.ps.url, target: "_blank", rel: "noopener" }, canons.sources.ps.label)));
  if (sel) setTimeout(() => document.getElementById("c-" + sel)?.scrollIntoView({ block: "start" }), 60);
}
async function viewDc(p) {
  const b = canons.books.find((x) => x.id === p[0]);
  if (!b) return viewCanon([], new URLSearchParams());
  const nCh = b.en ? (b.en[2] ? 1 : b.en[1]) : 0;
  const c = Math.min(Math.max(parseInt(p[1], 10) || 1, 1), nCh || 1);
  const t = tradition();
  const has = canons.churches.filter((x) => x.status[b.id] && x.status[b.id] !== "-" && x.group !== "For comparison");
  const head = [h("h1", { class: "ch-title" }, `${b.name}${nCh > 1 ? " " + c : ""}`),
    b.aka ? h("p", { class: "small muted" }, "Also called: " + b.aka) : null,
    h("p", {}, b.what), h("p", { class: "small" }, h("b", {}, "Written: "), b.written),
    h("p", { class: "small" }, h("b", {}, "In the Bible of: "), has.length ? has.map((x, i) => [i ? ", " : "", h("a", { href: `#/canon?church=${x.id}` }, x.name)]) : "no church today", ". ",
      h("a", { href: "#/canon" }, "Compare every church ›"), " · ", h("a", { href: b.wiki, target: "_blank", rel: "noopener" }, "Wikipedia ›"))];
  if (!b.en) { fill(main(), ...head, h("p", { class: "notice" }, "This book is not yet available to read here."), h("p", {}, h("a", { href: "#/canon" }, "‹ Back to the canons"))); return; }
  fill(main(), ...head, loading());
  const get = async (tr, spec) => {
    if (!spec) return null;
    const [id, chs, fixed] = spec; const ch = fixed || c;
    const d = await getJSON(`${AO}/${tr}/${id}/${ch}.json`);
    const arr = [];
    for (const it of d?.chapter?.content || []) if (it.type === "verse" && it.number) arr[it.number - 1] = flattenAO(it.content);
    return Array.from(arr, (x) => x || "");
  };
  const [en, gr] = await Promise.all([get("eng_weu", b.en), get("grc_bre", b.gr)]);
  const n = Math.max(en?.length || 0, gr?.length || 0);
  const nav = nCh > 1 ? h("div", { class: "chapter-nav" },
    h("a", { class: "btn", href: `#/dc/${b.id}/${Math.max(1, c - 1)}` }, "‹ Previous"),
    h("select", { "aria-label": "Chapter", onchange: (e) => (location.hash = `#/dc/${b.id}/${e.target.value}`) }, Array.from({ length: nCh }, (_, i) => h("option", { value: i + 1, selected: i + 1 === c }, i + 1))),
    h("a", { class: "btn", href: `#/dc/${b.id}/${Math.min(nCh, c + 1)}` }, "Next ›")) : null;
  fill(main(), ...head, nav,
    !n ? h("p", { class: "notice" }, "Couldn't load this chapter right now.") :
      h("div", { class: `dc-text cols-${gr ? 2 : 1}` },
        h("div", { class: "col-heads" }, h("span", {}), h("span", { class: "col-head" }, "English — World English Bible (public domain)"), gr ? h("span", { class: "col-head" }, "Greek — Septuagint (Brenton edition)") : null),
        Array.from({ length: n }, (_, i) => h("div", { class: "dc-row" }, h("span", { class: "vn" }, i + 1), h("span", {}, en?.[i] || ""), gr ? h("span", { lang: "grc", class: "greek" }, gr[i] || "") : null))),
    b.id === "2ES" ? h("p", { class: "small muted" }, "No Greek text of 4 Ezra survives; the English is translated from the Latin.") : null,
    b.id === "LJE" ? h("p", { class: "small muted" }, "In the World English Bible this is printed as Baruch chapter 6.") : null,
    nav, t ? null : h("p", { class: "small muted" }, "Tip: choose your church in ", h("a", { href: "#/canon" }, "Which books are in the Bible?"), " to list these books in the reader's book menu."));
}

// ---- Must read: favorite historians and authors (site/must-read.json) ----
const worldcat = (b, who) => "https://search.worldcat.org/search?q=" + encodeURIComponent(`${b.title} ${b.authors || who}`);
// App-store builds open Amazon without the ID: Amazon only credits apps it has approved.
const STORE_APP = (()=>{const n=!!window.ReactNativeWebView;try{if(/^(android-app:\/\/(org\.flytyingrecipes|com\.grainandkerf|com\.biblestruth)\.|app-info:)/.test(document.referrer))sessionStorage.setItem("store_app","1");return n||sessionStorage.getItem("store_app")==="1"}catch(e){return n}})();
const amazonBook = (t, who) => "https://www.amazon.com/s?i=stripbooks&k=" + encodeURIComponent(`${t} ${who}`) + (STORE_APP ? "" : "&tag=cdrstudios-20");
const isArticle = (b) => !!b.url || /^article/i.test(b.note || "");
function bookItem(b, who) {
  return h("li", { class: "mr-book" },
    h("a", { href: b.url || worldcat(b, who), target: "_blank", rel: "noopener" }, h("cite", {}, b.title)),
    h("span", { class: "muted small" }, ` — ${b.authors ? b.authors + ", " : ""}${b.publisher}${b.year ? ", " + b.year : ""}`),
    isArticle(b) ? null : [" · ", h("a", { class: "small", href: amazonBook(b.title.split(":")[0], (b.authors || who).split(/ and |,/)[0]), target: "_blank", rel: "noopener sponsored nofollow" }, "Amazon")],
    b.note ? h("div", { class: "small" }, b.note) : null);
}
async function viewMustRead() {
  loading();
  const d = await getJSON("../must-read.json");
  if (!d) return fill(main(), h("p", {}, "Couldn't load this page right now."));
  const f = d.featured;
  fill(main(), h("h1", {}, "Must read"),
    h("p", { class: "lead" }, d.intro),
    h("input", { type: "search", class: "study-search", placeholder: "Find an author or book…", oninput: (e) => { const v = e.target.value.toLowerCase();
      document.querySelectorAll(".mr-author").forEach((c) => (c.style.display = c.textContent.toLowerCase().includes(v) ? "" : "none"));
      document.querySelectorAll(".mr-group").forEach((g) => (g.style.display = [...g.querySelectorAll(".mr-author")].some((c) => c.style.display !== "none") ? "" : "none")); } }),
    h("p", { class: "small muted" }, `${d.groups.reduce((n, g) => n + g.authors.length, 1)} authors · `, d.groups.map((g, i) => [i ? " · " : "", h("a", { href: "#", onclick: (e) => { e.preventDefault(); document.getElementById("mrg" + i)?.scrollIntoView({ behavior: "smooth" }); } }, g.title)])),
    h("section", { class: "card mr-featured", id: f.id },
      h("p", { class: "mr-tag" }, "★ Featured historian"),
      h("h2", {}, f.name), h("p", { class: "muted small" }, f.role),
      h("p", {}, f.why),
      h("h3", {}, "Books"), h("ul", { class: "mr-books" }, f.books.map((b) => bookItem(b, f.name))),
      h("p", { class: "row" }, f.site ? h("a", { class: "btn", href: f.site, target: "_blank", rel: "noopener" }, "His website and blog ›") : null,
        (f.seeAlso || []).map(([href, label]) => h("a", { class: "btn", href }, label)))),
    d.groups.map((g, i) => h("section", { class: "mr-group", id: "mrg" + i }, h("h2", {}, g.title),
      h("div", { class: "mr-grid" }, g.authors.map((a) => h("div", { class: "card mr-author" },
        h("strong", {}, a.name), a.role ? h("p", { class: "muted small" }, a.role) : null,
        h("ul", { class: "mr-books" }, a.books.map((b) => bookItem(b, a.name))),
        a.site ? h("p", { class: "small" }, h("a", { href: a.site, target: "_blank", rel: "noopener" }, "Website ›")) : null))))),
    h("p", { class: "muted small" }, "Book links open a library catalogue search (WorldCat) so you can find a copy near you. Amazon links are paid links: as an Amazon Associate I earn from qualifying purchases. These are our picks, from more than one point of view — not endorsements of every conclusion. ",
      "Suggest a book: ", h("a", { href: "mailto:chris@biblestruth.com?subject=Must-read%20suggestion" }, "chris@biblestruth.com")));
}
