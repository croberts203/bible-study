// Interface translations. Each language lives in lang/<code>.json (built by scripts/build_i18n.py
// from i18n-src/): {"dict": {English: translation}, "patterns": [[regex, template]]}.
// A template uses $1.. for a matched group, {b1}.. for a group whose leading book name is
// translated, and {t1}.. for a group looked up whole in the dictionary.
let dict = null, pats = [];
const LOADED = {};
const ATTRS = ["placeholder", "title", "aria-label", "label"];
const bookName = (x) => x.replace(/^((?:[1-3] )?[A-Z][a-z]+(?: of [A-Z][a-z]+)?)(?= \d|$)/, (b) => (dict && dict[b]) || b);
const fillTpl = (tpl, m) => tpl.replace(/\{([bt])(\d)\}|\$(\d)/g, (_, k, i, j) => {
  const g = m[+(i || j)] ?? "";
  return k === "b" ? bookName(g) : k === "t" ? (dict[g] || g) : g;
});
function tr(k) {
  if (dict[k] && dict[k] !== k) return dict[k];
  const d = /^([—–-]\s*)(.+)$/.exec(k);
  if (d && dict[d[2]]) return d[1] + dict[d[2]];
  for (const [re, tpl] of pats) { const m = re.exec(k); if (m) return k.slice(0, m.index) + fillTpl(tpl, m) + k.slice(m.index + m[0].length); }
  return null;
}
function trText(n) {
  const t = n.nodeValue, k = t.trim();
  if (!k) return;
  const v = tr(k);
  if (v != null) n.nodeValue = t.replace(k, v);
}
function trEl(el) {
  for (const a of ATTRS) { const v = el.getAttribute?.(a)?.trim(); if (v) { const x = tr(v); if (x != null && x !== v) el.setAttribute(a, x); } }
}
function walk(root) {
  if (root.nodeType === 3) return trText(root);
  if (root.nodeType !== 1) return;
  if (root.matches?.("textarea")) { trEl(root); return; }   // translate its placeholder, never what the reader typed
  if (root.closest?.("[data-noi18n], .verse-text, .ai-answer, textarea")) return;
  trEl(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, { acceptNode: (n) => { if (n.nodeType === 1 && n.matches("textarea")) { trEl(n); return NodeFilter.FILTER_REJECT; }
    return n.nodeType === 1 && (n.matches("[data-noi18n], .ai-answer, script, style")) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
  let n; while ((n = w.nextNode())) n.nodeType === 3 ? trText(n) : trEl(n);
}
let obs = null;
export const UI_LANGS = [["en", "English"], ["es", "Español"], ["ru", "Русский"], ["uk", "Українська"], ["be", "Беларуская"], ["sr", "Српски"],
  ["bg", "Български"], ["ro", "Română"], ["el", "Ελληνικά"], ["ka", "ქართული"]];
let available = new Set(["en"]);
export function uiLangDefault() {
  const q = new URLSearchParams(location.search).get("lang");
  if (q && available.has(q)) return q;
  const nav = (navigator.languages || [navigator.language || "en"]).map((l) => l.slice(0, 2).toLowerCase());
  return nav.find((l) => available.has(l)) || "en";
}
// Which languages have a file; call before uiLangDefault().
export async function initUiLangs() {
  try { const r = await fetch(new URL("lang/index.json", import.meta.url)); if (r.ok) available = new Set(["en", ...(await r.json())]); } catch {}
  return UI_LANGS.filter(([c]) => available.has(c));
}
async function load(lang) {
  if (LOADED[lang]) return LOADED[lang];
  try {
    const r = await fetch(new URL(`lang/${lang}.json`, import.meta.url));
    if (!r.ok) return null;
    const j = await r.json();
    return (LOADED[lang] = { dict: j.dict, pats: (j.patterns || []).map(([re, tpl]) => [new RegExp(re, "u"), tpl]) });
  } catch { return null; }
}
export async function setUiLang(lang) {
  document.documentElement.lang = lang || "en";
  obs?.disconnect(); obs = null; dict = null; pats = [];
  if (!lang || lang === "en") return false;
  const L = await load(lang);
  if (!L) return false;
  dict = L.dict; pats = L.pats;
  walk(document.body);
  obs = new MutationObserver((ms) => { for (const m of ms) { if (m.type === "attributes") trEl(m.target); else m.addedNodes.forEach(walk); } });
  obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ATTRS });
  return true;
}
export const t = (s) => (dict && dict[s]) || s;
