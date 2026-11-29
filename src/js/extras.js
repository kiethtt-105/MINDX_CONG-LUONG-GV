/* Thương hiệu, thẻ "Ca tiếp theo", so sánh tháng trước, hiệu ứng nhẹ */
(() => {
  const { name, author } = CONFIG.BRAND;
  const by = '<p class="brand-by">Design by <b>' + esc(author) + '</b></p>';
  document.querySelector('.login-card')?.insertAdjacentHTML('beforeend', by);
  document.title = CONFIG.BRAND.full || name;
})();

/* ═════ Thẻ "Ca tiếp theo" (trang Bảng công) ═════ */
(() => {
  const card = $('nextCard');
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
      card.innerHTML = '<div class="nx-main"><span class="nx-tag">Ca tiếp theo</span><strong class="nx-empty">Chưa có ca sắp tới</strong></div><button class="btn primary" id="nxAdd" type="button">+ Thêm ca</button>';
      $('nxAdd').onclick = () => $('add').click();
      return;
    }
    const url = safeUrl(nxt.link);
    card.innerHTML = '<div class="nx-main"><span class="nx-tag">' + (live ? 'Đang diễn ra' : 'Ca tiếp theo') + '</span>'
      + '<strong class="nx-time">' + esc(nxt.start) + ' – ' + esc(nxt.end) + '</strong>'
      + '<span class="nx-meta">' + fmtDate(nxt.date) + (nxt.bu ? ' · ' + esc(nxt.bu) : '') + (nxt.type ? ' · ' + esc(nxt.type) : '') + '</span></div>'
      + '<div class="nx-side"><span class="nx-left">' + (live ? 'đang trực' : left(when(nxt, now))) + '</span>'
      + '<span class="nx-sal salv">' + mny(nxt.salary) + '</span>'
      + (url ? '<a class="btn" href="' + esc(url) + '" target="_blank" rel="noopener">Mở LMS</a>' : '') + '</div>';
  }

  /* So với tháng trước: chỉ hiện khi tháng trước thật sự có dữ liệu để so */
  function renderDelta() {
    const el = $('sCaDelta');
    if (page !== 'work' && page !== 'cal') { el.textContent = ''; return; }
    const [y, m] = month.split('-').map(Number);
    const pm = new Date(y, m - 2, 1), key = pm.getFullYear() + '-' + pad(pm.getMonth() + 1);
    const cnt = k => rows.filter(r => r.date.startsWith(k) && !r.cancel && r.date <= today()).length;
    const prev = cnt(key), cur = cnt(month);
    if (!prev || !cur) { el.textContent = ''; return; }
    const d = cur - prev;
    el.textContent = (d > 0 ? '+' : '') + d + ' so với Th' + (pm.getMonth() + 1);
    el.dataset.d = d > 0 ? 'up' : d < 0 ? 'down' : 'eq';
  }

  const base = window.renderAll;
  window.renderAll = function () { base.apply(this, arguments); renderNext(); renderDelta(); };
  setInterval(renderNext, 60000);
  renderNext();
})();

/* ═════ Màn hình trống ═════ */
(() => {
  const base = window.renderAll;
  window.renderAll = function () {
    base.apply(this, arguments);
    const key = scope === 'year' ? String(year) : month;
    $('app').classList.toggle('is-empty', !rows.some(r => r.date.startsWith(key)));
  };
})();

/* ═════ Hiệu ứng: số chạy, danh sách hiện lần lượt, skeleton ═════ */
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
    ['sSal', t => (/^[\d.]+ đ$/.test(t) ? Number(t.replace(/\D/g, '')) : NaN), v => money(Math.round(v))]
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
    const key = [page, month, year, view].join('|');
    if (key !== lastKey) {
      if (lastKey && !calm.matches) {
        app.dataset.anim = '1';
        clearTimeout(animT);
        animT = setTimeout(() => delete app.dataset.anim, 700);
        if (PERIOD_PAGES.includes(page) && page !== 'year' && month !== lastMonth && fine.matches) swipeFx(month > lastMonth ? 1 : -1);
      }
      lastKey = key;
      lastMonth = month;
    }
  };

  const sync = $('sync');
  const setLoad = () => app.classList.toggle('is-loading', sync.dataset.s === 'busy' && !rows.length);
  new MutationObserver(setLoad).observe(sync, { attributes: true, attributeFilter: ['data-s'] });
  setLoad();

  document.addEventListener('change', e => {
    if (e.target.closest && e.target.closest('.ck') && navigator.vibrate) navigator.vibrate(10);
  });
})();

/* ═════ Vuốt thẻ ca (phải = check, trái = xóa), dán nhanh khi thêm ca ═════ */
(() => {
  const cards = $('tCards'), fine = matchMedia('(pointer:fine)');
  const TH = 90;
  let el = null, sx = 0, sy = 0, dx = 0, lock = '';

  cards.addEventListener('touchstart', e => {
    el = e.target.closest('.rcard');
    if (!el || e.touches.length !== 1) { el = null; return; }
    e.stopPropagation();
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
