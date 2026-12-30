// Pre-deploy checks. Run by the build before anything is published; a failure
// stops the deploy, so the live site stays on the last good version.
//   1. every data file parses, and cross-references between files point at real entries
//   2. the main pages open in a real browser with no script errors and real content
// Usage: node scripts/smoke.mjs site
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "node:http";
import { extname } from "node:path";

const root = process.argv[2] || "site";
const problems = [];
const fail = (m) => { problems.push(m); console.log("  FAIL " + m); };

// ---------- 1. data files
console.log("Checking data files…");
const data = {};
for (const f of readdirSync(root).filter((f) => f.endsWith(".json"))) {
  try { data[f] = JSON.parse(readFileSync(join(root, f), "utf8")); }
  catch (e) { fail(`${f} is not valid JSON: ${e.message}`); }
}
for (const f of ["data/manifest.json"]) {
  if (!existsSync(join(root, f))) fail(`${f} is missing (Bible data was not built)`);
}
const ids = (f) => new Set((data[f]?.items || []).map((x) => x.id));
const hardIds = ids("hard-passages.json");
for (const x of data["bible-firsts.json"]?.items || []) {
  for (const a of x.against || []) if (!hardIds.has(a)) fail(`bible-firsts "${x.id}" links to missing difficult passage "${a}"`);
  if (!x.first) fail(`bible-firsts "${x.id}" has no "Was it first?" answer`);
  if (!(data["bible-firsts.json"].ratings || {})[x.rating]) fail(`bible-firsts "${x.id}" has unknown rating "${x.rating}"`);
}
for (const f of ["manuscripts.json", "early-writings.json", "ancient-sources.json", "hard-passages.json", "bible-firsts.json", "prophecies.json"]) {
  const seen = new Set();
  for (const x of data[f]?.items || []) {
    if (!x.id) { fail(`${f}: an entry has no id`); continue; }
    if (seen.has(x.id)) fail(`${f}: duplicate id "${x.id}"`);
    seen.add(x.id);
    if (x.img && !x.img.file) fail(`${f} "${x.id}": picture has no file name`);
  }
}
for (const f of ["index.html", "app/index.html", "tour.html"]) {
  const m = readFileSync(join(root, f), "utf8").match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (!m) fail(`${f}: structured data (JSON-LD) is missing`);
  else try { JSON.parse(m[1]); } catch (e) { fail(`${f}: structured data is not valid JSON`); }
}
if (!existsSync(join(root, "llms.txt"))) fail("llms.txt is missing");
if (!existsSync(join(root, "e", "index.html"))) fail("entry pages were not built (site/e/index.html missing)");
else for (const k of ["hard", "firsts", "manuscripts", "prophecy", "authorship"]) {
  const n = existsSync(join(root, "e", k)) ? readdirSync(join(root, "e", k)).length : 0;
  if (n < 10) fail(`entry pages for ${k}: only ${n} built`);
}
console.log(`  ${Object.keys(data).length} data files read`);

// ---------- 2. pages in a browser
const routes = ["/", "/tour.html", "/privacy.html",
  "/app/#/read/Gen/1", "/app/#/read/Isa/7", "/app/#/read/John/3", "/app/#/study", "/app/#/discrepancies", "/app/#/allquotes",
  "/app/#/hard", "/app/#/firsts", "/app/#/compare2/Isa/7/14", "/app/#/ask", "/app/#/settings", "/app/#/accuracy",
  "/app/#/authorship", "/app/#/manuscripts", "/app/#/early", "/app/#/ancient", "/app/#/prophecy", "/app/#/septuagint",
  "/app/#/setwritten", "/app/#/history", "/app/#/quiz", "/app/#/quiz/mixed", "/e/", "/e/manuscripts/P4.html", "/who-wrote-the-bible.html", "/bible-contradictions.html", "/septuagint-vs-masoretic-text.html", "/apocrypha-and-lost-books.html", "/app/#/canon", "/app/#/canon?church=ethiopian", "/app/#/hard?open=lot-daughters", "/app/?lang=es#/study", "/app/?lang=ru#/canon", "/app/?lang=ru#/read/Ps/51"];

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json", ".vtt": "text/vtt", ".jpg": "image/jpeg", ".png": "image/png", ".txt": "text/plain", ".xml": "application/xml" };
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  const file = join(root, p);
  if (!file.startsWith(join(root)) || !existsSync(file)) { res.writeHead(404); return res.end("not found"); }
  if (extname(file) === ".mp4") { res.writeHead(204); return res.end(); } // the video isn't needed for the check
  res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream" });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(8799, r));

const { chromium } = await import("playwright");
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
await ctx.addInitScript(() => { try { localStorage.setItem("bible-study:welcomed", "1"); } catch {} });
// keep the check self-contained: answer AI requests locally instead of calling the real assistant
await ctx.route("**/functions/v1/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
for (const route of routes) {
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.goto("http://localhost:8799" + route, { waitUntil: "load", timeout: 30000 });
    await page.waitForTimeout(route.startsWith("/app/") ? 2500 : 500);
    const text = await page.evaluate(() => (document.querySelector("main") || document.body).innerText.trim());
    if (errors.length) fail(`${route}: script error — ${errors[0].slice(0, 200)}`);
    else if (text.length < 80) fail(`${route}: page is (nearly) empty`);
    else console.log(`  ok   ${route}`);
  } catch (e) { fail(`${route}: did not load — ${e.message.slice(0, 160)}`); }
  await page.close();
}
await browser.close();
server.close();

if (problems.length) {
  console.log(`\n${problems.length} problem(s) found — not deploying. The live site stays on the last good version.`);
  process.exit(1);
}
console.log("\nAll checks passed.");
