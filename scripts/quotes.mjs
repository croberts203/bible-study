// For every New Testament quotation of the Hebrew Bible (site/nt-quotes.json), measure how closely the
// NT's Greek wording matches the Greek Septuagint. Writes <out>/quote-match.json.
// Run after build_data.py:  node scripts/quotes.mjs site/data
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
const out = process.argv[2] || "site/data";
const read = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };
const quotes = read("site/nt-quotes.json");
const STOP = new Set("και δε τον την του της τοις ταις των τω τη το τα οι αι ο η εν εις επι προς απο εκ εξ οτι ου ουκ μη γαρ ως αυτου αυτω αυτον αυτων υμων ημων μου σου με σε μοι σοι".split(" "));
const norm = (w) => w.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ς/g, "σ").replace(/[^α-ω]/g, "");
const stems = (text) => { const s = new Set(); for (const w of (text || "").split(/\s+/)) { const n = norm(w); if (n.length < 3 || STOP.has(n.replace(/σ$/, "ς")) || STOP.has(n)) continue; s.add(n.slice(0, 5)); } return s; };
const parse = (r) => { const m = /^([1-3]?[A-Za-z]+)\.(\d+)\.(\d+)(?:-(\d+))?$/.exec(r); return m ? { b: m[1], c: +m[2], v1: +m[3], v2: +(m[4] || m[3]) } : null; };
const lxxPsalm = (mt) => { if (mt <= 8) return [mt]; if (mt <= 10) return [9]; if (mt <= 113) return [mt - 1]; if (mt <= 115) return [113]; if (mt === 116) return [114, 115]; if (mt <= 146) return [mt - 1]; if (mt === 147) return [146, 147]; return [mt]; };
const ntCache = new Map(), lxxCache = new Map();
const ntVerse = (b, c, v) => { const k = `${b}/${c}`; if (!ntCache.has(k)) ntCache.set(k, read(join(out, "interlinear", b, `${c}.json`))); const ch = ntCache.get(k); return (ch?.[String(v)] || []).map((w) => w[0]).join(" "); };
const lxxBook = (b) => { if (!lxxCache.has(b)) lxxCache.set(b, read(join(out, "lxx", "lxx", `${b}.json`))); return lxxCache.get(b); };
const result = { generated: new Date().toISOString().slice(0, 10), items: {} };
let done = 0, missingLxx = 0;
for (const q of quotes.items) {
  const nt = parse(q.nt); if (!nt) continue;
  let ntText = ""; for (let v = nt.v1; v <= nt.v2; v++) ntText += " " + ntVerse(nt.b, nt.c, v);
  const N = stems(ntText);
  if (!N.size) continue;
  const per = [];
  for (const o of q.ot) {
    const r = parse(o); if (!r) continue;
    const bk = lxxBook(r.b); if (!bk) { missingLxx++; continue; }
    const n = r.v2 - r.v1 + 1;
    const chs = new Set(r.b === "Ps" ? lxxPsalm(r.c) : [r.c]);
    for (const d of [-1, 1]) if (bk[String(r.c + d)]) chs.add(r.c + d);       // numbering differences (e.g. Joel 2:28 = 3:1, Mal 4 = 3)
    if (r.b === "Jer" && r.c >= 25) for (const k of Object.keys(bk)) chs.add(+k); // the Septuagint orders Jeremiah differently
    let best = { score: 0 }, home = { score: -1 };
    const homeChs = new Set(r.b === "Ps" ? lxxPsalm(r.c) : [r.c]);
    for (const c of chs) {
      const ch = bk[String(c)]; if (!ch) continue;
      const vs = Object.keys(ch).map(Number).sort((a, z) => a - z);
      for (let i = 0; i < vs.length; i++) for (const w of [n, n + 1]) {
        const L = stems(vs.slice(i, i + w).map((v) => ch[String(v)]).join(" "));
        if (!L.size) continue;
        let hit = 0; for (const s of N) if (L.has(s)) hit++;
        const score = hit / Math.min(N.size, L.size);
        const at = `${r.b}.${c}.${vs[i]}${w > 1 ? "-" + vs[Math.min(i + w - 1, vs.length - 1)] : ""}`;
        if (score > best.score) best = { score, at };
        // the passage where the quotation should be (same chapter; Psalms may be one verse off because of titles)
        if (homeChs.has(c) && vs[i] >= r.v1 - 1 && vs[i] <= r.v1 + 1 && (score > home.score || (score === home.score && vs[i] === r.v1 && w === n))) home = { score, at };
      }
    }
    // keep the expected place unless the wording is clearly found somewhere else (e.g. Septuagint chapter numbering)
    if (home.at && !(best.score >= 0.5 && best.score >= home.score + 0.15)) best = home;
    if (best.at) per.push({ ot: o, lxxAt: best.at, score: Math.round(best.score * 100) });
  }
  if (!per.length) continue;
  const top = per.reduce((a, z) => (z.score > a.score ? z : a));
  result.items[q.id] = { lxx: top.score, lxxAt: top.lxxAt, per };
  done++;
}
writeFileSync(join(out, "quote-match.json"), JSON.stringify(result));
const vals = Object.values(result.items).map((x) => x.lxx);
const band = (lo, hi) => vals.filter((v) => v >= lo && v < hi).length;
console.log(`QUOTES matched ${done}/${quotes.items.length} (no Septuagint book for ${missingLxx}); >=60: ${band(60, 101)}, 45-59: ${band(45, 60)}, <45: ${band(0, 45)}`);
for (const id of ["matt-1-23", "heb-10-5-7", "john-19-37", "acts-15-16-17", "matt-2-15", "rom-11-26-27"]) console.log("QUOTE", id, JSON.stringify(result.items[id] || null));
