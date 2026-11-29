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

/* ═════ Dọn màn hình: ẩn mọi thứ vô nghĩa khi chưa có dữ liệu; PIN chỉ hiện khi bấm "Tôi là chủ web" ═════ */
(() => {
  const pin = $('pinInput'), lbl = $('pinLbl');
  const link = document.createElement('button');
  link.type = 'button'; link.className = 'owner-link'; link.textContent = 'Tôi là chủ web';
  pin.before(link);
  const setOwner = on => { pin.hidden = lbl.hidden = !on; link.hidden = on; if (on) pin.focus(); };
  link.onclick = () => setOwner(true);
  setOwner(false);

  const base = window.renderAll;
  window.renderAll = function () {
    base.apply(this, arguments);
    const key = scope === 'year' ? String(year) : month;
    $('app').classList.toggle('is-empty', !rows.some(r => r.date.startsWith(key)));
  };
})();