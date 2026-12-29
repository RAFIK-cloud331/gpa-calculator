const CACHE_NAME = 'gpa-calc-pwa-v7';

// ملفات أساسية مطلوبة لعمل التطبيق دون إنترنت
const CORE_ASSETS = [
  '/gpa-calculator/',
  '/gpa-calculator/index.html',
  '/gpa-calculator/manifest.json',
  '/gpa-calculator/icon.svg'
];

// أيقونات ومكتبات خارجية تُخزَّن تلقائياً من أول زيارة ليعمل التطبيق بمظهره الكامل دون إنترنت
const OPTIONAL_ASSETS = [
  '/gpa-calculator/icon-180.png',
  '/gpa-calculator/icon-192.png',
  '/gpa-calculator/icon-512.png',
  '/gpa-calculator/icon-maskable-512.png',
  'https://cdn.tailwindcss.com',
  'https://fonts.googleapis.com/css2?family=Cairo:wght@500;600;700;800;900&display=swap'
];

const TRUSTED_CDNS = [
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'cdn.tailwindcss.com'
];

// تثبيت عامل الخدمة وتخزين الملفات الأساسية والاختيارية بأمان
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(CORE_ASSETS);
      await Promise.allSettled(
        OPTIONAL_ASSETS.map((url) =>
          fetch(url, { mode: url.startsWith('http') ? 'no-cors' : 'same-origin' })
            .then((res) => (res && (res.ok || res.type === 'opaque') ? cache.put(url, res) : null))
            .catch(() => null)
        )
      );
    })
  );
  self.skipWaiting();
});

// تنظيف الكاش القديم عند التحديث
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// استراتيجية Network First محمية ضد تخزين صفحات 404 أو أخطاء الخادم
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  let reqUrl;
  try {
    reqUrl = new URL(event.request.url);
  } catch {
    return;
  }
  if (reqUrl.protocol !== 'http:' && reqUrl.protocol !== 'https:') return;

  const isSameOrigin = reqUrl.origin === self.location.origin;
  const isTrustedCdn = TRUSTED_CDNS.includes(reqUrl.hostname);
  if (!isSameOrigin && !isTrustedCdn) return;

  const isNavigate = event.request.mode === 'navigate';

  event.respondWith(
    fetch(event.request)
      .then(async (response) => {
        // عند حدوث خطأ خادم 5xx أثناء فتح الصفحة، نرجع للنسخة المحلية السليمة إن وُجدت
        if (isSameOrigin && isNavigate && response && response.status >= 500) {
          const fallback =
            (await caches.match(event.request, { ignoreSearch: true })) ||
            (await caches.match('/gpa-calculator/index.html')) ||
            (await caches.match('/gpa-calculator/'));
          if (fallback) return fallback;
        }

        // حماية الكاش: عدم تخزين أي استجابة فاشلة (404 / 500 / غير مكتملة)
        const shouldCache =
          response &&
          ((isSameOrigin && response.ok && response.status === 200 && response.type === 'basic') ||
            (isTrustedCdn && ((response.ok && response.status === 200) || response.type === 'opaque')));

        if (shouldCache) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(event.request, { ignoreSearch: isNavigate });
        if (cached) return cached;
        if (isNavigate) {
          const shell =
            (await caches.match('/gpa-calculator/index.html')) ||
            (await caches.match('/gpa-calculator/'));
          if (shell) return shell;
        }
        return new Response('', { status: 503, statusText: 'Offline' });
      })
  );
});
