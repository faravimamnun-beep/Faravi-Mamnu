/// <reference lib="webworker" />

declare const self: ServiceWorkerGlobalScope;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Remove any stale offline caches from previous APK/PWA versions
      const cacheKeys = await caches.keys();
      await Promise.all(cacheKeys.map((key) => caches.delete(key)));
      await self.clients.claim();
    })()
  );
});

// Online-only fetch handler: satisfies WebAPK/PWA installability without allowing offline portal access
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(
        () =>
          new Response(
            '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline Blocked — AMENA HOLDINGS (ISP)</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0f1722;color:#e6edf6;font-family:system-ui,-apple-system,sans-serif;padding:20px;text-align:center}.card{max-width:420px;background:#172130;border:1px solid #243347;border-radius:18px;padding:28px;box-shadow:0 20px 50px rgba(0,0,0,.45)}.badge{display:inline-block;padding:4px 12px;border-radius:999px;background:rgba(244,63,94,.14);color:#fb7185;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;margin-bottom:14px}h1{font-size:19px;margin:0 0 10px;font-weight:800}p{font-size:13px;color:#8fa1b9;line-height:1.6;margin:0 0 20px}button{background:#3b82f6;color:#fff;border:0;padding:11px 20px;border-radius:12px;font-weight:700;font-size:13px;cursor:pointer}</style></head><body><div class="card"><div class="badge">Offline Access Disabled</div><h1>ইন্টারনেট সংযোগ নেই (Portal Offline)</h1><p>AMENA HOLDINGS ISP পোর্টালটি অফলাইনে চলবে না। পোর্টালে প্রবেশ করতে মোবাইল ডাটা বা Wi-Fi সংযোগ চালু করে আবার চেষ্টা করুন।</p><button onclick="location.reload()">পুনরায় চেষ্টা করুন (Retry)</button></div></body></html>',
            {
              status: 503,
              headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-store',
              },
            }
          )
      )
    );
  }
});
