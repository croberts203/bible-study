// Scores every English translation against the original-language text, verse by verse.
// Run after build_data.py:  node scripts/accuracy.mjs site/data
// For each verse, the translation is compared word by word with the literal English gloss of the
// Hebrew (Old Testament) or Greek (New Testament) from the STEPBible interlinear, using the same
// matcher the app uses for highlighting. The score is the share of content words that match.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { compareTexts } from "../site/app/compare.js";
import { rateVerse, LEVEL_SCORE } from "../site/app/biastest.js";

const out = process.argv[2] || "site/data";
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "site");
const books = JSON.parse(readFileSync(join(root, "books.json"), "utf8"));
const manifest = JSON.parse(readFileSync(join(out, "manifest.json"), "utf8"));
const read = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };
const glossOf = (ws) => ws.map((w) => (w[2] || "").replace(/[\/\\]/g, " ").replace(/[<>\[\]{}()]/g, "")).join(" ").replace(/\s+/g, " ").trim();

const result = { generated: new Date().toISOString().slice(0, 10), translations: [], meaning: [] };
const bias = read(join(root, "translation-bias.json"));
const ctxTests = read(join(root, "context-tests.json"));
const parseRef = (r) => { const m = /^([1-3]?[A-Za-z]+)\.(\d+)\.(\d+)/.exec(r); return m && { b: m[1], c: +m[2], v: +m[3] }; };
const english = manifest.translations.filter((t) => (t.lang || "en") === "en");
for (const t of english) {
  for (const testament of ["OT", "NT"]) {
    if (!t[testament.toLowerCase()]) continue;
    let n = 0, sum = 0, added = 0, missing = 0, words = 0;
    const perBook = {};
    for (const b of books.filter((x) => x.t === testament)) {
      const text = read(join(out, "texts", t.id, `${b.osis}.json`));
      if (!text) continue;
      let bn = 0, bs = 0;
      for (let c = 1; c <= b.ch; c++) {
        const il = read(join(out, "interlinear", b.osis, `${c}.json`));
        if (!il) continue;
        const vs = text[c - 1] || [];
        for (const [v, ws] of Object.entries(il)) {
          const tr = vs[+v - 1];
          if (!tr || !ws?.length) continue;
          const cmp = compareTexts(tr, glossOf(ws));
          const content = cmp.a.filter((x) => x.word && !x.stop).length;
          n++; bn++; sum += cmp.score; bs += cmp.score;
          added += cmp.onlyA; missing += cmp.onlyB; words += content;
        }
      }
      if (bn) perBook[b.osis] = Math.round((bs / bn) * 1000) / 10;
    }
    if (n < 50) continue;
    result.translations.push({ id: t.id, label: t.label, testament, verses: n,
      score: Math.round((sum / n) * 1000) / 10,
      addedPer100: Math.round((added / Math.max(words, 1)) * 1000) / 10,
      missingPerVerse: Math.round((missing / n) * 100) / 100, books: perBook });
  }
}
const CONTEXT_THEMES = new Set(["christ", "doctrine", "lxx", "names"]);
const NT_BOOKS = new Set("Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev".split(" "));
const CONTEXT_IDS = new Set((bias?.items || []).filter((x) => x.test && CONTEXT_THEMES.has(x.theme) && !NT_BOOKS.has(x.ref.split(".")[0])).map((x) => x.id));
// Meaning check: every documented problem passage, rated in every translation's own text.
for (const t of english) {
  const rated = [];
  for (const x of bias?.items || []) {
    if (!x.test) continue;
    const r = parseRef(x.ref); if (!r) continue;
    const text = read(join(out, "texts", t.id, `${r.b}.json`));
    if (!text) continue;
    const ch = text[r.c - 1] || [];
    const lv = rateVerse(x.test, ch[r.v - 1], [ch[r.v - 2], ch[r.v]]);
    if (lv) rated.push([x.id, lv]);
  }
  if (!rated.length) continue;
  const main = rated.filter(([id]) => !id.startsWith("ctx-"));
  const score = Math.round((main.reduce((a, [, lv]) => a + LEVEL_SCORE[lv], 0) / Math.max(main.length, 1)) * 1000) / 10;
  const count = (lv) => main.filter((r) => r[1] === lv).length;
  // Hebrew-context check: only Hebrew Bible passages where a translation can read later ideas back into the text
  // (Jesus, later doctrine, the Septuagint's wording, 'Lucifer') instead of keeping the passage's own meaning and setting.
  for (const x of ctxTests?.items || []) {
    const r = parseRef(x.ref); if (!r) continue;
    const text = read(join(out, "texts", t.id, `${r.b}.json`)); if (!text) continue;
    const ch = text[r.c - 1] || [];
    const lv = rateVerse(x.test, ch[r.v - 1], [ch[r.v - 2], ch[r.v]]);
    if (lv) rated.push([x.id, lv]);
  }
  const ctx = rated.filter(([id]) => CONTEXT_IDS.has(id) || id.startsWith("ctx-"));
  const ctxScore = ctx.length ? Math.round((ctx.reduce((a, [, lv]) => a + LEVEL_SCORE[lv], 0) / ctx.length) * 1000) / 10 : null;
  result.meaning.push({ id: t.id, label: t.label, tested: main.length, score, departs: count("departs"), slanted: count("slanted"), faithful: count("faithful"), other: count("other"), rated,
    ctxTested: ctx.length, ctxScore });
}
writeFileSync(join(out, "accuracy.json"), JSON.stringify(result));
console.log(result.meaning.map((x) => `MEANING ${x.id}: ${x.score}% (Hebrew context ${x.ctxScore}% of ${x.ctxTested}) — ${x.faithful} faithful, ${x.other} other, ${x.slanted} slanted, ${x.departs} departs (of ${x.tested})`).join("\n"));
console.log(result.translations.map((x) => `${x.testament} ${x.id}: ${x.score}% (${x.verses} verses)`).join("\n"));
