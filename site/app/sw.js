// Offline support: the app shell is cached on install; Bible data is cached
// as you read it, so chapters you've opened work without a connection.
const VERSION = "v51";
const SHELL = `shell-${VERSION}`;
const DATA = `data-${VERSION}`;
const SHELL_FILES = ["./", "index.html", "app.js", "refs.js", "store.js", "i18n.js", "morph.js", "compare.js", "hebrew.js", "speech.js", "config.js", "style.css",
  "icon.svg", "manifest.webmanifest", "../books.json", "../differences.json", "../contradictions.json", "../hard-passages.json", "../history.json", "../keywords.json",
  "../prophecies.json", "../septuagint.json", "../nt-hebrew.json", "../translations-guide.json",
  "../authorship.json", "../manuscripts.json", "../early-writings.json", "../translation-bias.json", "../book-intros.json", "../ancient-sources.json", "../nt-context.json", "./biastest.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => ![SHELL, DATA].includes(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const isData = url.pathname.includes("/data/");
  if (isData && !url.pathname.endsWith("manifest.json")) {
    // cache-first for immutable-ish data files
    e.respondWith(caches.open(DATA).then(async (c) => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    }));
  } else {
    // network-first, revalidating with the server so a new deploy is never hidden by the browser cache
    e.respondWith(fetch(e.request, { cache: "no-cache" }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(isData ? DATA : SHELL).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })));
  }
});
