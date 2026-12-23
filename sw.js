/* ==========================================================================
   MCS Zebras — SQM Brasil | Service Worker Oficial (PWA)
   Estratégia Network-First com fallback offline para o shell estático.
   Rotas /api/*, /admin* e /central* passam sempre direto pela rede.
   ========================================================================== */

const CACHE_NAME = "mcs-zebras-pwa-v20261223d";
const APP_SHELL = [
  "/",
  "/static/manifest.json?v=20261223d",
  "/static/logo-sqm-flat.png?v=20261223d",
  "/static/icon-sqm.svg?v=20261223d",
  "/static/icon-sqm-192.png?v=20261223d",
  "/static/icon-sqm-512.png?v=20261223d",
  "/static/icon-sqm-maskable-512.png?v=20261223d",
  "/static/styles.css?v=20261223c",
  "/static/mcs-repaginada.css?v=20261223c",
  "/static/i18n.js?v=20261223c",
  "/static/app.js?v=20261223c",
  "/static/mcs-repaginada.js?v=20261223c",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // APIs dinâmicas, uploads e painéis administrativos nunca usam cache offline
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/admin") ||
    url.pathname.startsWith("/central") ||
    url.pathname.startsWith("/data/uploads/") ||
    url.pathname === "/sw.js"
  ) {
    return;
  }

  event.respondWith(
    fetch(req)
      .then((networkRes) => {
        if (networkRes && networkRes.status === 200 && networkRes.type === "basic") {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return networkRes;
      })
      .catch(() =>
        caches.match(req).then((cached) => {
          if (cached) return cached;
          if (req.mode === "navigate") {
            return caches.match("/");
          }
          return new Response("Offline", { status: 503, statusText: "Offline" });
        })
      )
  );
});
