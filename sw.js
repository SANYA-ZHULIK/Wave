const CACHE_NAME = 'wave-shell-v6';
const CORE_ASSETS = [
    './',
    'manifest.webmanifest',
    'images/logo.png',
    'images/logo-ny.png',
    'icons/pwa-192x192.png',
    'icons/pwa-512x512.png',
    'icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    const isImage = /\.(png|jpe?g|webp|svg|ico)$/i.test(url.pathname);
    if (isImage) {
        event.respondWith(
            caches.match(req).then((cached) => {
                const net = fetch(req).then((res) => {
                    if (res && res.ok) {
                        const copy = res.clone();
                        caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
                    }
                    return res;
                }).catch(() => cached);
                return cached || net;
            })
        );
        return;
    }

    // Network-first for HTML/CSS/JS/manifest so deployments update immediately
    event.respondWith(
        fetch(req)
            .then((res) => {
                if (res && res.ok && req.mode === 'navigate') {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
                }
                return res;
            })
            .catch(() => caches.match(req).then((cached) => cached || (req.mode === 'navigate' ? caches.match('./') : undefined)))
    );
});
