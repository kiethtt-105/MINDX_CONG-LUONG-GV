/* Cá nhân hóa thương hiệu — sửa tên ở config.js › BRAND */
(() => {
  const { name, author } = CONFIG.BRAND;
  const by = '<p class="brand-by">Design by <b>' + esc(author) + '</b></p>';
  document.querySelector('.login-card')?.insertAdjacentHTML('beforeend', by);
  const nav = $('bnav');
  if (nav) {
    nav.insertAdjacentHTML('afterbegin', '<div class="brand-head">' + esc(name) + '</div>');
    nav.insertAdjacentHTML('beforeend', '<div class="brand-foot">Design by <b>' + esc(author) + '</b></div>');
  }
  document.title = name;
})();

/* ═════ Điều hướng gọn + thẻ "Ca tiếp theo" + so sánh tháng trước ═════ */
(() => {
  const nav = $('bnav');
  const ico = d => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
  const extra = [
    ['hist', 'Lịch sử', ico('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>')],
    ['recon', 'Đối soát', ico('<path d="M5 12l4 4 10-10"/><rect x="3" y="3" width="18" height="18" rx="4"/>')]
  ];
  const prof = nav && nav.querySelector('[data-nav=profile]');
  if (prof) extra.forEach(([k, t, svg]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'desk-only'; b.dataset.recon = k;
    b.innerHTML = svg + '<span>' + t + '</span>';
    b.onclick = () => openRecon(k);
    prof.before(b);
  });

  const card = document.createElement('section');
  card.className = 'next'; card.id = 'nextCard';
  document.querySelector('.stats').before(card);

  const when = (r, now) => new Date(r.date + 'T' + r.start + ':00') - now;
  function left(ms) {
    const m = Math.round(ms / 60000);
    if (m < 60) return 'còn ' + m + ' phút';
    if (m < 1440) return 'còn ' + Math.floor(m / 60) + ' giờ' + (m % 60 ? ' ' + (m % 60) + ' phút' : '');
    const d = Math.floor(m / 1440);
    return d === 1 ? 'ngày mai' : 'còn ' + d + ' ngày';
  }
  function renderNext() {
    const now = new Date();
    const live = rows.find(r => !r.cancel && r.start && r.end && when(r, now) <= 0 && new Date(r.date + 'T' + r.end + ':00') > now);
    const nxt = live || rows.filter(r => !r.cancel && r.start && when(r, now) > 0).sort((a, b) => when(a, now) - when(b, now))[0];
    if (!nxt) {
      card.innerHTML = '<div class="nx-main"><span class="nx-tag">Ca tiếp theo</span><strong class="nx-empty">Chưa có ca sắp tới</strong></div><button class="btn primary" id="nxAdd" type="button">+ Dán tin nhắn ca trực</button>';
      $('nxAdd').onclick = () => $('add').click();
      return;
    }
    const url = safeUrl(nxt.link);
    card.innerHTML = '<div class="nx-main"><span class="nx-tag">' + (live ? '● Đang diễn ra' : 'Ca tiếp theo') + '</span>'
      + '<strong class="nx-time">' + esc(nxt.start) + ' – ' + esc(nxt.end) + '</strong>'
      + '<span class="nx-meta">' + fmtDate(nxt.date) + (nxt.bu ? ' · ' + esc(nxt.bu) : '') + (nxt.type ? ' · ' + esc(nxt.type) : '') + '</span></div>'
      + '<div class="nx-side"><span class="nx-left">' + (live ? 'đang trực' : left(when(nxt, now))) + '</span>'
      + '<span class="nx-sal">' + mny(nxt.salary) + '</span>'
      + (url ? '<a class="btn" href="' + esc(url) + '" target="_blank" rel="noopener">Mở LMS</a>' : '') + '</div>';
  }

  function renderDelta() {
    let el = $('sCaDelta');
    if (!el) { el = document.createElement('small'); el.id = 'sCaDelta'; el.className = 'delta'; $('sCa').after(el); }
    if (scope !== 'month') { el.textContent = ''; return; }
    const [y, m] = month.split('-').map(Number);
    const pm = new Date(y, m - 2, 1), key = pm.getFullYear() + '-' + pad(pm.getMonth() + 1);
    const cnt = k => rows.filter(r => r.date.startsWith(k) && !r.cancel).length;
    const d = cnt(month) - cnt(key);
    el.textContent = (d > 0 ? '+' : '') + d + ' so với Th' + (pm.getMonth() + 1);
    el.dataset.d = d > 0 ? 'up' : d < 0 ? 'down' : 'eq';
  }

  const base = window.renderAll;
  window.renderAll = function () { base.apply(this, arguments); renderNext(); renderDelta(); };
  setInterval(renderNext, 60000);
  renderNext();
})();