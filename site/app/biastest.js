import { modernize } from "./compare.js";
// Automatic meaning check: how does a translation render each documented problem passage?
// Shared by the app (Compare tab, accuracy page) and scripts/accuracy.mjs.
const ORDER = ["d", "s", "f", "o"];
const LEVEL = { d: "departs", s: "slanted", f: "faithful", o: "other" };
function rateOne(test, t) {
  const flags = test.cs ? "" : "i";
  const modern = test.cs ? t : modernize(t);
  for (const k of ORDER) if (test[k] && (new RegExp(test[k], flags).test(t) || new RegExp(test[k], flags).test(modern))) return LEVEL[k];
  return null;
}
/**
 * Rate one verse text against a bias entry's test: "departs" | "slanted" | "faithful" | "other" | null (cannot tell).
 * `neighbours` (the verses either side) are checked only when the test allows it (Psalms, where some
 * translations number verses differently) and only if the verse itself gives no answer.
 */
export function rateVerse(test, text, neighbours = []) {
  if (!test) return null;
  const t = (text || "").trim();
  if (!t) return test.missingFaithful ? "faithful" : null;
  const own = rateOne(test, t);
  if (own) return own;
  if (test.near) for (const n of neighbours) { const r = n && rateOne(test, n); if (r) return r; }
  return test.dflt ? LEVEL[test.dflt] : null;
}
export const LEVEL_SCORE = { faithful: 1, other: 0.75, slanted: 0.35, departs: 0 };
