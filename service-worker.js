const CACHE_NAME = "garantipanelorders-shell-v1";
const APP_SHELL = [
  "./",
  "./index.html",
  "./dashboard.html",
  "./orders.html",
  "./order-details.html",
  "./admin.html",
  "./css/style.css",
  "./js/config.js",
  "./js/supabase-client.js",
  "./js/auth.js",
  "./js/dashboard.js",
  "./manifest.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
  );
  self.clients.claim();
});

// Cache only the static app shell. Supabase/API/auth requests are never cached.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    }).catch(() => caches.match(request))
  );
});
