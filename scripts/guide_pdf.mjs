// Prints site/guides/*.html to PDF with Playwright (run after make_guide.py).
import { chromium } from "playwright";
import { readdirSync } from "fs";
import { resolve } from "path";
const dir = resolve(process.argv[2] || "site/guides");
const b = await chromium.launch(); const pg = await b.newPage();
for (const f of readdirSync(dir).filter((f) => f.endsWith(".html"))) {
  await pg.goto("file://" + dir + "/" + f, { waitUntil: "load" });
  await pg.pdf({ path: dir + "/" + f.replace(/\.html$/, ".pdf"), format: "Letter", printBackground: true, margin: { top: "0.7in", bottom: "0.7in", left: "0.75in", right: "0.75in" } });
  console.log("pdf", f);
}
await b.close();
