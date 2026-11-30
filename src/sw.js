const C = 'gv-shell-v15';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const FILES = ['/', '/index.html', '/app.css', '/hub.css', '/app.js', '/img/logo.svg', '/manifest.json', '/favicon.png', '/img/icons/icon-192.png', '/img/icons/icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => Promise.all(FILES.map(f => c.add(f).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => clients.claim())
));
/* Trả bản đã lưu ngay, đồng thời cập nhật ngầm cho lần sau (font, ảnh, icon) */
const swr = (e, c) => c.match(e.request).then(hit => {
  const net = fetch(e.request).then(r => {
    if (r.ok || r.type === 'opaque') c.put(e.request, r.clone());
    return r;
  }).catch(() => hit);
  e.waitUntil(net.catch(() => {}));
  return hit || net;
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (FONT_HOSTS.includes(u.hostname)) return e.respondWith(caches.open(C).then(c => swr(e, c)));
  if (u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (u.pathname.startsWith('/img/') || u.pathname.startsWith('/favicon')) return e.respondWith(caches.open(C).then(c => swr(e, c)));
  /* Mã nguồn (html/css/js): ưu tiên bản mới, mạng chậm quá 1,5 giây thì dùng bản đã lưu */
  e.respondWith((async () => {
    const c = await caches.open(C);
    const fresh = fetch(e.request).then(r => {
      if (r.ok) c.put(e.request, r.clone());
      return r;
    });
    fresh.catch(() => {});
    try {
      return await Promise.race([fresh, new Promise((_, rej) => setTimeout(rej, 1500))]);
    } catch {
      return (await c.match(e.request)) || (await c.match('/index.html')) || fresh;
    }
  })());
});
