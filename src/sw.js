const C = 'gv-shell-v22';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const FILES = ['/', '/index.html', '/app.css', '/app.js', '/img/logo.svg', '/manifest.json', '/favicon.png', '/img/icons/icon-192.png', '/img/icons/icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => Promise.all(FILES.map(f => c.add(new Request(f, { cache: 'reload' })).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  const ks = await caches.keys();
  const old = ks.filter(k => k !== C);
  await Promise.all(old.map(k => caches.delete(k)));
  await clients.claim();
  if (old.length) (await self.clients.matchAll()).forEach(c => c.postMessage({ type: 'UPDATED' }));
})()));
/* Font, ảnh, icon: trả bản đã lưu ngay, cập nhật ngầm cho lần sau */
const swr = (e, c) => c.match(e.request).then(hit => {
  const net = fetch(e.request).then(r => {
    if (r.ok || r.type === 'opaque') c.put(e.request, r.clone());
    return r;
  }).catch(() => hit);
  e.waitUntil(net.catch(() => {}));
  return hit || net;
});
/* Mã nguồn (html/css/js): ưu tiên bản mới nhất từ mạng (tối đa 2,5 giây), chậm/offline thì dùng bản đã lưu.
   Nhờ vậy deploy xong chỉ cần F5 một lần là có bản mới. Dữ liệu ca vẫn hiện ngay từ localStorage nên không bị chậm. */
const fresh = (e, c) => new Promise(resolve => {
  let done = false;
  const fallback = async () => (await c.match(e.request)) || (await c.match('/index.html'));
  const timer = setTimeout(async () => { const h = await c.match(e.request); if (h && !done) { done = true; resolve(h); } }, 2500);
  const net = fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) c.put(e.request, r.clone());
    clearTimeout(timer);
    if (!done) { done = true; resolve(r); }
  }).catch(async () => {
    clearTimeout(timer);
    if (done) return;
    done = true;
    resolve((await fallback()) || Response.error());
  });
  e.waitUntil(net);
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (FONT_HOSTS.includes(u.hostname)) return e.respondWith(caches.open(C).then(c => swr(e, c)));
  if (u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (u.pathname.startsWith('/img/') || u.pathname.startsWith('/favicon')) return e.respondWith(caches.open(C).then(c => swr(e, c)));
  e.respondWith(caches.open(C).then(c => fresh(e, c)));
});
