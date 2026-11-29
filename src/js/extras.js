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
    if (!cnt(month) && !d) { el.textContent = ''; return; }
    el.textContent = (d > 0 ? '+' : '') + d + ' so với Th' + (pm.getMonth() + 1);
    el.dataset.d = d > 0 ? 'up' : d < 0 ? 'down' : 'eq';
  }

  const base = window.renderAll;
  window.renderAll = function () { base.apply(this, arguments); renderNext(); renderDelta(); };
  setInterval(renderNext, 60000);
  renderNext();
})();

/* ═════ Biểu đồ 6 tháng + nút "+" nổi trên điện thoại ═════ */
(() => {
  const box = document.createElement('section');
  box.className = 'trend'; box.id = 'trendBox'; box.hidden = true;
  document.querySelector('.stats').after(box);

  const fab = document.createElement('button');
  fab.type = 'button'; fab.id = 'fab'; fab.setAttribute('aria-label', 'Thêm ca'); fab.textContent = '+';
  fab.onclick = () => $('add').click();
  document.body.appendChild(fab);

  function renderTrend() {
    if (scope !== 'month' || !rows.length) { box.hidden = true; return; }
    const [y, m] = month.split('-').map(Number), items = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(y, m - 1 - i, 1), k = d.getFullYear() + '-' + pad(d.getMonth() + 1);
      const list = rows.filter(r => r.date.startsWith(k) && !r.cancel);
      items.push({ k, lbl: 'Th' + (d.getMonth() + 1), n: list.length, v: showSal ? list.reduce((s, r) => s + r.salary, 0) : list.reduce((s, r) => s + stOf(r.start, r.end), 0) });
    }
    if (!items.some(i => i.v)) { box.hidden = true; return; }
    const max = Math.max(...items.map(i => i.v), 1);
    box.hidden = false;
    box.innerHTML = '<div class="tr-head"><h3>6 tháng gần nhất</h3><span>' + (showSal ? 'Lương' : 'Số giờ · đang ẩn lương') + '</span></div><div class="tr-bars">'
      + items.map(i => '<div class="tr-col' + (i.k === month ? ' on' : '') + '" title="' + i.lbl + ': ' + i.n + ' ca"><span class="tr-v">' + (i.v ? (showSal ? (i.v / 1e6).toFixed(1) + 'tr' : fmtSt(i.v)) : '') + '</span><i style="height:' + Math.max(4, i.v / max * 100) + '%"></i><b>' + i.lbl + '</b></div>').join('') + '</div>';
  }
  const base = window.renderAll;
  window.renderAll = function () { base.apply(this, arguments); renderTrend(); };
  renderTrend();
})();

/* ═════ Dọn màn hình: ẩn mọi thứ vô nghĩa khi chưa có dữ liệu; ═════ */
(() => {
  const base = window.renderAll;
  window.renderAll = function () {
    base.apply(this, arguments);
    const key = scope === 'year' ? String(year) : month;
    $('app').classList.toggle('is-empty', !rows.some(r => r.date.startsWith(key)));
  };
})();

/* ═════ Hiệu ứng: danh sách hiện lần lượt, số chạy, skeleton, rung nhẹ ═════ */
(() => {
  const M = CONFIG.MOTION, app = $('app');
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  const fine = matchMedia('(pointer:fine)');
  const cssvars = document.createElement('style');
  cssvars.textContent = ':root{--stagger:' + M.staggerMs + 'ms}';
  document.head.appendChild(cssvars);

  const counters = [
    ['sCa', t => Number(t.replace(/\D/g, '')), v => String(Math.round(v))],
    ['sSt', t => Number(t.replace(/\./g, '').replace(',', '.')), v => v.toFixed(2).replace('.', ',')],
    ['sSal', t => (/^[\d.]+ đ$/.test(t) && !t.startsWith('8.888.888') ? Number(t.replace(/\D/g, '')) : NaN), v => money(Math.round(v))]
  ];
  function count(el, parse, fmt) {
    const to = parse(el.textContent);
    if (Number.isNaN(to) || calm.matches) { el._v = to; return; }
    const from = el._v;
    el._v = to;
    if (from == null || Number.isNaN(from) || from === to) return;
    const t0 = performance.now();
    (function tick(now) {
      const k = Math.min(1, (now - t0) / M.countMs), e = 1 - Math.pow(1 - k, 3);
      el.textContent = k < 1 ? fmt(from + (to - from) * e) : fmt(to);
      if (k < 1) requestAnimationFrame(tick);
    })(t0);
    el.textContent = fmt(from);
  }

  let lastKey = '', lastMonth = month, animT = 0;
  const base = window.renderAll;
  window.renderAll = function () {
    base.apply(this, arguments);
    counters.forEach(([id, p, f]) => count($(id), p, f));
    const key = [scope, month, year, view].join('|');
    if (key !== lastKey) {
      if (lastKey && !calm.matches) {
        app.dataset.anim = '1';
        clearTimeout(animT);
        animT = setTimeout(() => delete app.dataset.anim, 700);
        if (scope === 'month' && month !== lastMonth && fine.matches) swipeFx(month > lastMonth ? 1 : -1);
      }
      lastKey = key;
      lastMonth = month;
    }
  };

  /* Skeleton: khi đang tải lần đầu (chưa có ca nào) */
  const sync = $('sync');
  const setLoad = () => app.classList.toggle('is-loading', sync.dataset.s === 'busy' && !rows.length);
  new MutationObserver(setLoad).observe(sync, { attributes: true, attributeFilter: ['data-s'] });
  setLoad();

  /* Rung nhẹ khi check ca (điện thoại) */
  document.addEventListener('change', e => {
    if (e.target.closest && e.target.closest('.ck') && navigator.vibrate) navigator.vibrate(10);
  });
})();

/* ═════ Gói 2: vuốt thẻ ca (phải = check, trái = xóa), dán nhanh khi thêm ca ═════ */
(() => {
  const cards = $('tCards'), fine = matchMedia('(pointer:fine)');
  const TH = 90;
  let el = null, sx = 0, sy = 0, dx = 0, lock = '';

  cards.addEventListener('touchstart', e => {
    el = e.target.closest('.rcard');
    if (!el || e.touches.length !== 1) { el = null; return; }
    e.stopPropagation();                       // không để thao tác vuốt đổi tháng của app chen vào
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; lock = '';
    el.style.transition = 'none';
  }, { passive: true });

  cards.addEventListener('touchmove', e => {
    if (!el) return;
    const x = e.touches[0].clientX - sx, y = e.touches[0].clientY - sy;
    if (!lock) {
      if (Math.abs(x) < 10 && Math.abs(y) < 10) return;
      lock = Math.abs(x) > Math.abs(y) * 1.5 ? 'h' : 'v';
    }
    if (lock !== 'h') return;
    dx = Math.max(-140, Math.min(140, x));
    el.style.transform = 'translateX(' + dx + 'px)';
    el.dataset.swipe = dx > TH ? 'ok' : dx < -TH ? 'del' : dx > 20 ? 'okp' : dx < -20 ? 'delp' : '';
  }, { passive: true });

  const end = () => {
    if (!el) return;
    const card = el, id = card.dataset.id, d = dx, was = lock;
    el = null;
    card.style.transition = 'transform .2s var(--ease)';
    card.style.transform = '';
    delete card.dataset.swipe;
    if (was !== 'h') return;
    const r = findRow(id);
    if (!r) return;
    if (d > TH) { if (navigator.vibrate) navigator.vibrate(10); setChecked([id], !r.check); toast(r.check ? 'Đã bỏ check' : 'Đã check'); }
    else if (d < -TH) { if (navigator.vibrate) navigator.vibrate(10); deleteRows([r]); }
  };
  cards.addEventListener('touchend', end, { passive: true });
  cards.addEventListener('touchcancel', end, { passive: true });

  /* Thêm ca: nút dán từ clipboard + tự đưa con trỏ vào ô dán (máy tính) */
  const mail = $('fMail');
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'btn-sm'; btn.id = 'mailPaste'; btn.textContent = '📋 Dán từ clipboard';
  mail.after(btn);
  btn.onclick = async () => {
    try {
      mail.value = await navigator.clipboard.readText();
      mail.dispatchEvent(new Event('input'));
    } catch { toast('Trình duyệt chưa cho đọc clipboard — hãy dán thủ công (Ctrl+V)'); }
  };
  const open0 = window.openForm;
  window.openForm = function (id) {
    open0.apply(this, arguments);
    if (!id && fine.matches) mail.focus();
  };
})();
