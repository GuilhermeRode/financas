// Cofrin: service worker. Faz o app abrir sem internet depois da primeira visita.
// Só guarda arquivos do próprio site; os dados (Supabase) nunca passam pelo cache.
// ponytail: um cache único; arquivos de builds antigos ficam até a próxima troca de CACHE. Mude o número se ele crescer.
const CACHE = "cofrin-v2"

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["./", "./manifest.webmanifest", "./icon-192.png", "./apple-touch-icon.png"])).then(() => self.skipWaiting()))
})
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener("fetch", (e) => {
  const req = e.request
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return
  // Páginas: rede primeiro (para chegar atualização), cache se estiver offline
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((r) => {
          if (r.ok) {
            const copy = r.clone()
            caches.open(CACHE).then((c) => c.put("./", copy))
          }
          return r
        })
        .catch(() => caches.match("./")),
    )
    return
  }
  // Arquivos (têm hash no nome, nunca mudam): cache primeiro
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((r) => {
          if (r.ok) {
            const copy = r.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return r
        }),
    ),
  )
})
