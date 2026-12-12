// ========================================
// SERVICE WORKER - JINVANI EBOOK READER
// ========================================

const CACHE_NAME = 'jinvani-reader-v4.0';

// Core files required by the app. PDF.js is bundled locally so the reader
// keeps working even when the CDN is unreachable.
const CORE_ASSETS = [
    '/',
    '/index.html',
    '/style.css',
    '/enhanced-styles.css',
    '/decorative-enhancements.css',
    '/senior-ui.css',
    '/script.js',
    '/pdf-viewer.js',
    '/manifest.json',
    '/assets/pdfjs/pdf.min.js',
    '/assets/pdfjs/pdf.worker.min.js',
    '/assets/fontawesome/css/all.min.css',
    '/assets/fontawesome/webfonts/fa-solid-900.woff2',
    '/assets/fontawesome/webfonts/fa-regular-400.woff2',
    '/assets/icon-192.png',
    '/assets/icon-512.png'
];

// Nice-to-have remote assets. A failure here must not break installation.
const OPTIONAL_ASSETS = [
    '/assets/screenshot-1.png',
    'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Sans+Devanagari:wght@400;500;600;700&display=swap'
];

self.addEventListener('install', (event) => {
    console.log('[Service Worker] Installing...');
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        const urls = [...CORE_ASSETS, ...OPTIONAL_ASSETS];

        await Promise.allSettled(urls.map(async (url) => {
            try {
                await cache.add(url);
            } catch (error) {
                console.warn('[Service Worker] Skipped asset:', url, error.message);
            }
        }));

        console.log('[Service Worker] Precache finished');
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    console.log('[Service Worker] Activating...');
    event.waitUntil((async () => {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map((cacheName) => {
            if (cacheName !== CACHE_NAME) {
                console.log('[Service Worker] Deleting old cache:', cacheName);
                return caches.delete(cacheName);
            }
        }));
        await self.clients.claim();
    })());
});

function isPdfRequest(request) {
    return request.url.toLowerCase().includes('.pdf');
}

async function cacheFirst(request) {
    const cached = await caches.match(request);
    if (cached) return cached;

    const response = await fetch(request);
    if (response && response.ok && !isPdfRequest(request)) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, response.clone()).catch(() => {});
    }
    return response;
}

async function networkFirst(request) {
    try {
        const response = await fetch(request);
        if (response && response.ok && !isPdfRequest(request)) {
            const cache = await caches.open(CACHE_NAME);
            cache.put(request, response.clone()).catch(() => {});
        }
        return response;
    } catch (error) {
        const cached = await caches.match(request);
        if (cached) return cached;

        if (request.mode === 'navigate' || request.destination === 'document') {
            const shell = await caches.match('/index.html');
            if (shell) return shell;
        }

        throw error;
    }
}

self.addEventListener('fetch', (event) => {
    const request = event.request;

    // Only GET requests, and never touch browser-extension traffic.
    if (request.method !== 'GET' || request.url.startsWith('chrome-extension://')) return;

    // PDFs can be very large; never put them in the app cache.
    if (isPdfRequest(request)) {
        event.respondWith(fetch(request));
        return;
    }

    const url = new URL(request.url);
    const sameOrigin = url.origin === self.location.origin;
    const isNavigation = request.mode === 'navigate' || request.destination === 'document';
    const isCode = request.destination === 'script' || request.destination === 'style';
    const isLibraryData = sameOrigin && url.pathname.endsWith('/data.json');

    // Local app files should always be fresh, with the cache as offline fallback.
    if (sameOrigin && (isNavigation || isCode || isLibraryData)) {
        event.respondWith(networkFirst(request));
        return;
    }

    // Images, fonts, and other small assets can load from cache first.
    event.respondWith(cacheFirst(request));
});

// Background sync for bookmarks
self.addEventListener('sync', (event) => {
    if (event.tag === 'sync-bookmarks') {
        event.waitUntil(syncBookmarks());
    }
});

async function syncBookmarks() {
    console.log('[Service Worker] Syncing bookmarks...');
    // Implement bookmark sync logic here
}

// Push notifications (future feature)
self.addEventListener('push', (event) => {
    const data = event.data ? event.data.json() : {};
    const title = data.title || 'Jinvani Reader';
    const options = {
        body: data.body || 'New update available',
        icon: '/assets/icon-192.png',
        badge: '/assets/icon-192.png',
        vibrate: [200, 100, 200]
    };
    
    event.waitUntil(
        self.registration.showNotification(title, options)
    );
});
