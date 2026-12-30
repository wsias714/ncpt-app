// App shell cache only. Sheet data comes from googleapis.com (cross-origin) and is never cached here.
// Network first, so a phone that is online always gets the newest build (its scripts, styles and fonts have new names each
// build); the cache is only for opening offline. Raise the number when the shell changes a lot, to drop the old copies.
const CACHE = "ncpt-shell-v2";
// Keeps this build's page, script, styles and fonts, so the first offline open after an update still works.
async function keepShell() {
  const c = await caches.open(CACHE);
  const page = await fetch("./", { cache: "no-cache" });
  if (!page.ok) return;
  const html = await page.clone().text();
  await c.put("./", page);
  const files = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => new URL(m[1], self.registration.scope).href);
  for (const f of files.filter((x) => x.endsWith(".css"))) {
    const css = await (await fetch(f)).text();
    files.push(...[...css.matchAll(/url\(["']?([^"')]+\.woff2)/g)].map((m) => new URL(m[1], f).href));
  }
  await c.addAll(files);
}
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(keepShell().catch(() => {})); });
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith("ncpt-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })
      .catch(() => caches.match(req).then((r) => r || caches.match("./"))),
  );
});
