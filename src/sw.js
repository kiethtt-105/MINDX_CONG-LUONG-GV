const C = 'gv-shell-v16';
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
  /* Mã nguồn (html/css/js): mở ngay từ bản đã lưu, cập nhật ngầm cho lần sau */
  e.respondWith(caches.open(C).then(async c => {
    const hit = await c.match(e.request);
    const net = fetch(e.request).then(r => {
      if (r.ok) c.put(e.request, r.clone());
      return r;
    });
    e.waitUntil(net.catch(() => {}));
    return hit || net.catch(async () => (await c.match('/index.html')) || Response.error());
  }));
});
