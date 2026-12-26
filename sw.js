const CACHE_NAME = "daylight-shell-v6";
const APP_SHELL = [
  "./index.html",
  "./enhancements.css?v=6",
  "./enhancements.js?v=6",
  "./daily-tools.css?v=6",
  "./daily-tools.js?v=6",
  "./streak.css?v=6",
  "./streak.js?v=6",
  "./companion.js?v=6",
  "./manifest.webmanifest?v=6",
  "./daylight-icon.svg?v=6",
  "./daylight-icon-192.png?v=6",
  "./daylight-icon-512.png?v=6",
  "./daylight-maskable-512.png?v=6"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL.map(path => new Request(path, {cache:"reload"})))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("daylight-shell-") && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("message", event => {
  if (event.data?.type === "ACTIVATE") self.skipWaiting();
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.includes("/api/")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put("./index.html", response.clone()));
      return response;
    }).catch(() => caches.match("./index.html")));
    return;
  }
  event.respondWith(caches.open(CACHE_NAME).then(cache => cache.match(request)).then(cached => cached || fetch(request)));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const appUrl = self.registration.scope;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(clients => {
    const app = clients.find(client => client.url.startsWith(appUrl));
    return app ? app.focus() : self.clients.openWindow(appUrl);
  }));
});
