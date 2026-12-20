/* 오프라인에서도 열리도록 앱 파일을 저장해 둡니다.
   인터넷이 되면 항상 서버의 최신 파일을 먼저 쓰고, 안 되면(또는 3.5초 넘게 느리면) 저장해 둔 파일을 씁니다.
   앱을 고친 뒤에는 VERSION을 app.js의 APP_VERSION과 같은 숫자로 올려 주세요. */
const VERSION = 'v1.3.1';
const CACHE = 'redsheet-voca-' + VERSION;
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.webmanifest',
  './favicon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
];

self.addEventListener('install', e => {
  // cache: 'reload' → 브라우저에 남아 있는 옛 파일 말고 서버에서 새로 받기
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('redsheet-voca-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 내보내는 파일에 'no-cache'를 붙여서, 브라우저가 옛 파일을 10분 동안 다시 쓰지 않게
function fresh(res) {
  const h = new Headers(res.headers);
  h.set('Cache-Control', 'no-cache');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // GitHub 동기화 요청 등은 건드리지 않기
  const nav = req.mode === 'navigate';
  const key = nav ? './index.html' : req;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // cache: 'no-cache' → 매번 서버에 바뀌었는지 물어보기 (안 바뀌었으면 아주 짧은 응답만 옴)
    const net = fetch(nav ? req.url : req, { cache: 'no-cache' }).then(res => {
      if (res && res.ok && res.type === 'basic') cache.put(key, res.clone());
      return res;
    });
    e.waitUntil(net.catch(() => null));
    try {
      const res = await Promise.race([net, new Promise(r => setTimeout(r, 3500, null))]);
      if (res && res.ok) return fresh(res);
    } catch (err) { /* 오프라인 */ }
    const hit = await cache.match(key, { ignoreSearch: nav });
    if (hit) return fresh(hit);
    try { return fresh(await net); }
    catch (err) { return new Response('오프라인이에요', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
  })());
});
