const APP_NAME = 'Công Lương Giáo Viên';   // tên web / app — đổi ở đây (và trong index.html, manifest.json)
const DAYS = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const FIELDS = [
  ['maLms', 'Mã giáo viên (LMS)'],
  ['hoTen', 'Họ và tên'],
  ['username', 'Username'],
  ['emailMindx', 'Email (MindX)'],
  ['emailCaNhan', 'Email cá nhân'],
  ['chiNhanh', 'Chi nhánh'],
  ['khoi', 'Khối'],
  ['viTri', 'Vị trí'],
  ['ngayVao', 'Ngày vào', 'date'],
  ['maHr', 'Mã HR']
];

// Quy tắc tính lương không nằm trong sheet dạng số. Đơn giá FIXED lấy từ sheet (RANK_LUONG), còn lại sửa tại đây.
const PAY = {
  FIXED: { base: 80000, perStudent: 30000, cap: 300000, cancel: 50000 },
  MAKEUP: { moreThan: 3, fullPct: 100, partialPct: 75 }   // sheet RANK_LUONG: "> 3 HV" = 100%, "<= 3 HV" = 75%
};
// Mốc "trước đó": dùng khi hồ sơ cũ chỉ có 1 rank (chưa có lịch sử) → giữ rank đó cho mọi ca trước ngày nâng rank
const SEED_FROM = '2000-01-01';
const SAL_IDLE_MS = 2 * 60 * 1000;   // tự ẩn lương sau 2 phút không thao tác

const $ = id => document.getElementById(id);
const on = (id, ev, fn) => { $(id)['on' + ev] = fn; };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const stOf = (s, e) => {
  if (!s || !e) return 0;
  const [a, b] = s.split(':').map(Number);
  const [c, d] = e.split(':').map(Number);
  return Math.max(0, ((c * 60 + d) - (a * 60 + b)) / 60);
};
const fmtSt = n => n.toFixed(2).replace('.', ',');
const money = n => (n || 0).toLocaleString('vi-VN') + ' đ';
const fmtDate = iso => {
  const d = new Date(iso + 'T00:00');
  return DAYS[d.getDay()] + ', ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1);
};
const fmtFull = iso => iso.split('-').reverse().join('/');
const addDays = (iso, n) => {
  const d = new Date(iso + 'T00:00');
  d.setDate(d.getDate() + n);
  return ymd(d);
};
const hue = t => [...String(t || '')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);   // mỗi loại trực 1 màu cố định
const safeUrl = u => (/^https?:\/\//i.test(u || '') ? u : '');

// Toast. opts: { label, onAction, onEnd, ms } — có label thì hiện nút (vd "Hoàn tác").
// onEnd chạy khi toast hết giờ HOẶC bị toast khác thay thế (trừ khi đã bấm nút) → dùng để "chốt" thao tác chờ hoàn tác.
let tPend = null;
function toast(m, o = {}) {
  const t = $('toast');
  clearTimeout(toast.h);
  if (tPend) { const p = tPend; tPend = null; p(); }
  t.textContent = m;
  if (o.label) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-act';
    b.textContent = o.label;
    b.onclick = () => {
      if (!tPend) return;
      tPend = null;
      clearTimeout(toast.h);
      t.classList.remove('on', 'act');
      if (o.onAction) o.onAction();
    };
    t.appendChild(b);
  }
  t.classList.toggle('act', !!o.label);
  t.classList.add('on');
  tPend = o.onEnd || (o.label ? () => {} : null);
  toast.h = setTimeout(() => {
    t.classList.remove('on', 'act');
    if (tPend) { const p = tPend; tPend = null; p(); }
  }, o.ms || 2600);
}

// ===== State =====
let store = {};                       // { [năm]: rows[] } — mỗi năm tải 1 lần, dùng chung cho tab Tháng / Khoảng ngày / Năm
let ranks = [], cfg = {}, BUS = [], TYPES = [], shifts = [];
let scope = localStorage.getItem('gv_scope') || 'month', editId = null, formType = '', showSal = false;   // scope: month | range | year
// Cố định theo tuần: tạo hàng loạt ca lẻ (không liên kết nhau)
const DOW_PILLS = [[1, 'T2'], [2, 'T3'], [3, 'T4'], [4, 'T5'], [5, 'T6'], [6, 'T7'], [0, 'CN']];
const MAX_REPEAT = 120;
let repeatDows = new Set(), dowAuto = true;
let view = ({ cards: 'cards', table: 'table' })[localStorage.getItem('gv_view')] || (innerWidth < 700 ? 'cards' : 'table');   // mặc định: bảng (điện thoại: thẻ)
const flt = { types: new Set(), bus: new Set(), quick: new Set(), q: '' };
let fopen = false;   // bộ lọc chỉ hiện khi bấm nút "Lọc"
let year = new Date().getFullYear();
let month = year + '-' + pad(new Date().getMonth() + 1);
let range = { from: '', to: '' };

const allRows = () => Object.values(store).flat();
const findRow = id => allRows().find(r => r.id === id);

// ===== Cache (chỉ để hiện nhanh dữ liệu cũ trong lúc chờ tải; KHÔNG chứa PIN/phiên) =====
const CACHE_KEY = 'gv_cache_v3';
['gv_pin', 'gv_pin_expire', 'gv_cache_v1', 'gv_cache_v2', 'gv_year', 'gv_month'].forEach(k => localStorage.removeItem(k));

function saveCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ store, ranks, cfg, BUS, shifts, year, month, savedAt: Date.now() }));
  } catch { /* đầy bộ nhớ → bỏ qua */ }
}

function loadCache() {
  try {
    const d = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (!d) return false;
    store = d.store || {};
    ranks = d.ranks || [];
    cfg = d.cfg || {};
    BUS = d.BUS || [];
    shifts = d.shifts || [];
    if (d.year) year = d.year;
    if (d.month) month = d.month;
    return true;
  } catch {
    return false;
  }
}

const clearCache = () => localStorage.removeItem(CACHE_KEY);

// ===== Phiên đăng nhập (cookie HttpOnly, trượt 12h — logic ở server) =====
Api.onExpired(msg => {
  showLogin(msg || 'Phiên đăng nhập đã hết hạn');   // giữ cache để vẫn xem được dữ liệu cũ
});

let lastPing = 0;
function ping() {
  if ($('app').hidden || Date.now() - lastPing < 60000) return;
  lastPing = Date.now();
  Api.session().catch(() => {});
}

// Lương tự ẩn: khi chuyển tab / khóa màn hình, hoặc 2 phút không thao tác
let idleT = 0;
function hideSal() {
  clearTimeout(idleT);
  if (!showSal) return;
  showSal = false;
  if (!$('app').hidden) renderAll();
}
function bumpIdle() {
  clearTimeout(idleT);
  if (showSal) idleT = setTimeout(hideSal, SAL_IDLE_MS);
}
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, bumpIdle, { passive: true }));
document.addEventListener('visibilitychange', () => { if (document.hidden) hideSal(); else ping(); });
window.addEventListener('offline', () => setSync('off'));
window.addEventListener('online', () => { ping(); if (!$('app').hidden) loadAll(); });

// ===== Confirm =====
function showConfirm(msg, title = 'Xác nhận') {
  return new Promise(resolve => {
    $('confirmTitle').textContent = title;
    $('confirmMsg').textContent = msg;
    $('confirmDlg').showModal();
    const done = v => {
      $('confirmDlg').close();
      $('confirmOk').onclick = null;
      $('confirmCancel').onclick = null;
      resolve(v);
    };
    $('confirmOk').onclick = () => done(true);
    $('confirmCancel').onclick = () => done(false);
  });
}

// ===== Combo: dropdown tự dựng (thay <select> mặc định) =====
const combos = new Set();
function Combo(el, { placeholder = 'Chọn...', searchable = false, onChange = () => {} } = {}) {
  let opts = [], val = '', hl = -1, shown = [];
  el.innerHTML = '<button type="button" class="combo-btn"><span class="combo-label"></span><span class="combo-caret">▾</span></button>';
  const btn = el.firstElementChild;
  const label = btn.querySelector('.combo-label');
  const pop = document.createElement('div');
  pop.className = 'combo-pop';
  pop.hidden = true;
  pop.innerHTML = (searchable ? '<input class="combo-search" placeholder="Tìm..." autocomplete="off">' : '') + '<ul class="combo-list"></ul>';
  el.appendChild(pop);
  const list = pop.querySelector('.combo-list');
  const search = pop.querySelector('.combo-search');

  function paintLabel() {
    const o = opts.find(x => x.value === val);
    if (o && val !== '') {
      label.classList.remove('ph');
      label.innerHTML = esc(o.label) + (o.sub ? `<small>${esc(o.sub)}</small>` : '');
    } else {
      label.classList.add('ph');
      label.textContent = placeholder;
    }
  }

  function paint() {
    const q = search ? search.value.trim().toLowerCase() : '';
    shown = opts.filter(o => !q || (o.label + ' ' + (o.sub || '')).toLowerCase().includes(q));
    list.innerHTML = shown.length
      ? shown.map((o, i) => `<li data-i="${i}" class="${o.value === val ? 'sel' : ''}${i === hl ? ' hl' : ''}">${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</li>`).join('')
      : '<li class="none">Không có kết quả</li>';
  }

  function place() {
    const r = btn.getBoundingClientRect();
    const below = innerHeight - r.bottom - 12;
    const above = r.top - 12;
    pop.style.left = r.left + 'px';
    pop.style.width = r.width + 'px';
    if (below >= 200 || below >= above) {
      pop.style.top = r.bottom + 4 + 'px';
      pop.style.bottom = 'auto';
      pop.style.maxHeight = Math.min(300, below) + 'px';
    } else {
      pop.style.bottom = innerHeight - r.top + 4 + 'px';
      pop.style.top = 'auto';
      pop.style.maxHeight = Math.min(300, above) + 'px';
    }
  }

  function close() {
    pop.hidden = true;
    el.classList.remove('open');
  }

  function open() {
    combos.forEach(c => c.close());
    if (search) search.value = '';
    shown = opts;
    hl = Math.max(0, opts.findIndex(o => o.value === val));
    paint();
    pop.hidden = false;
    el.classList.add('open');
    place();
    const s = list.querySelector('.sel');
    if (s) s.scrollIntoView({ block: 'nearest' });
    if (search) search.focus();
  }

  function pick(i) {
    const o = shown[i];
    if (!o) return;
    val = o.value;
    paintLabel();
    close();
    btn.focus();
    onChange(val);
  }

  function move(d) {
    if (!shown.length) return;
    hl = (hl + d + shown.length) % shown.length;
    paint();
    const h = list.querySelector('.hl');
    if (h) h.scrollIntoView({ block: 'nearest' });
  }

  btn.onclick = () => (pop.hidden ? open() : close());
  list.onclick = e => {
    const li = e.target.closest('li[data-i]');
    if (li) pick(Number(li.dataset.i));
  };
  const keys = e => {
    if (e.key === 'Escape' && !pop.hidden) { e.preventDefault(); e.stopPropagation(); close(); btn.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); pop.hidden ? open() : move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (!pop.hidden) move(-1); }
    else if (e.key === 'Enter' && !pop.hidden) { e.preventDefault(); pick(hl); }
  };
  btn.onkeydown = keys;
  pop.onkeydown = keys;
  if (search) search.oninput = () => { hl = 0; paint(); };

  const api = {
    el,
    close,
    reposition() { if (!pop.hidden) place(); },
    getValue: () => val,
    setOptions(o) {
      opts = o;
      if (val && !opts.some(x => x.value === val)) opts = [...opts, { value: val, label: val }];
      paintLabel();
    },
    setValue(v) {
      val = v || '';
      if (val && !opts.some(x => x.value === val)) opts = [...opts, { value: val, label: val }];
      paintLabel();
    }
  };
  combos.add(api);
  paintLabel();
  return api;
}
document.addEventListener('mousedown', e => combos.forEach(c => { if (!c.el.contains(e.target)) c.close(); }));
// Resize (vd: bàn phím điện thoại bật lên khi gõ tìm kiếm) → chỉ đặt lại vị trí, KHÔNG đóng danh sách
window.addEventListener('resize', () => combos.forEach(c => c.reposition()));
window.addEventListener('scroll', e => {
  if (e.target.nodeType === 1 && e.target.closest('.combo-pop')) return;
  combos.forEach(c => c.close());
}, true);

const cmbBu = Combo($('fBu'), { placeholder: 'Chọn cơ sở', searchable: true });
const cmbShift = Combo($('fShift'), { placeholder: 'Chọn ca', onChange: () => onShiftChange() });
const cmbRank = Combo($('cfgRank'), { placeholder: 'Chọn rank', searchable: true });

// ===== Rank theo thời điểm =====
// cfg.rankHistory = JSON [{from:'yyyy-MM-dd', rank}] — rank có hiệu lực từ ngày `from`.
// Lương của ca đã lưu KHÔNG bị tính lại khi đổi rank; ca mới/sửa dùng rank tại ngày của ca.
function parseHist() {
  try {
    const a = JSON.parse(cfg.rankHistory || '[]');
    return Array.isArray(a) ? a.filter(x => x && x.from && x.rank).sort((p, q) => p.from.localeCompare(q.from)) : [];
  } catch {
    return [];
  }
}
function rankIn(h, date) {
  if (!h.length) return '';
  let r = h[0].rank;                    // ca trước mốc đầu tiên → dùng rank đầu tiên
  for (const x of h) { if (x.from <= date) r = x.rank; else break; }
  return r;
}
function rankAt(date) {
  const h = parseHist();
  return h.length ? rankIn(h, date) : (cfg.rank || '');   // chưa có lịch sử → dùng rank hiện tại như cũ
}

// ===== Tính lương =====
const isMakeupFull = r => (Number(r.students) || 0) > PAY.MAKEUP.moreThan;
const pctOf = r => (r.type === 'MAKEUP' ? (isMakeupFull(r) ? PAY.MAKEUP.fullPct : PAY.MAKEUP.partialPct) : (r.pct === '' || r.pct == null ? '' : r.pct));

function calcSalary(r) {
  const hours = stOf(r.start, r.end);
  const students = Number(r.students) || 0;

  if (r.type === 'FIXED') {
    if (r.cancel) return PAY.FIXED.cancel;
    const fx = ranks.find(x => x.type === 'FIXED');
    const base = (fx && fx.rate) || PAY.FIXED.base;
    return Math.min(base + students * PAY.FIXED.perStudent, PAY.FIXED.cap);
  }

  const k = ranks.find(x => x.rank === rankAt(r.date) && x.type === r.type);
  if (!k) return 0;

  if (r.type === 'MAKEUP') return Math.round(k.rate * hours * (pctOf(r) / 100));
  if (k.usePct) return Math.round(k.rate * hours * ((r.pct || 100) / 100));
  return Math.round(k.rate * hours);
}

/** Sửa ca cũ mà không đổi yếu tố ảnh hưởng lương → giữ nguyên lương đã lưu (không bị rank mới ghi đè) */
function salaryFor(r, old) {
  const same = old && old.salary > 0 &&
    ['date', 'type', 'start', 'end'].every(k => String(old[k] ?? '') === String(r[k] ?? '')) &&
    (Number(old.students) || 0) === (Number(r.students) || 0) && !!old.cancel === !!r.cancel;
  return same ? { value: old.salary, kept: true } : { value: calcSalary(r), kept: false };
}

function updateSalaryPreview() {
  const r = readForm();
  const s = salaryFor(r, editId ? findRow(editId) : null);
  $('fSalaryPreview').textContent = s.value ? '→ ' + mny(s.value) + (s.kept ? ' (giữ nguyên)' : '') : '';
  $('fSt').textContent = 'ST: ' + fmtSt(stOf(r.start, r.end)) + ' giờ';
  const rk = r.date ? rankAt(r.date) : '';
  $('fRankInfo').textContent = rk ? 'Rank ' + rk + ' · ' + fmtFull(r.date) : 'Chưa có rank';
  const badTime = r.start && r.end && r.end <= r.start;
  const clash = r.date && r.start && r.end ? allRows().find(x => x.id !== editId && x.date === r.date && !x.cancel && x.start && x.end && x.start < r.end && r.start < x.end) : null;
  $('fClash').textContent = badTime ? '⚠ Giờ kết thúc phải sau giờ bắt đầu'
    : clash ? '⚠ Trùng giờ với ca ' + clash.start + '-' + clash.end + (clash.bu ? ' (' + clash.bu + ')' : '') : '';
  updateRepeatUI();
}

// ===== Tải dữ liệu =====
async function ensureYears(a, b) {
  const need = [];
  for (let y = a; y <= b; y++) if (!store[y]) need.push(y);
  if (!need.length) return false;
  try {
    const res = await Promise.all(need.map(async y => [y, await Api.listShifts(y)]));
    res.forEach(([y, r]) => { store[y] = r; });
    saveCache();
    return true;
  } catch (e) {
    if (e.code !== 'SESSION_EXPIRED') toast('Lỗi tải ca: ' + e.message);
    return false;
  }
}

async function loadAll() {
  const hasCache = loadCache();
  if (hasCache) renderAll();

  setSync('busy');
  try {
    const d = await Api.bootstrap(year);   // 1 request thay vì 5
    store[year] = d.rows || [];
    ranks = d.ranks || [];
    cfg = d.cfg || {};
    BUS = d.bus || [];
    shifts = d.shifts || [];
    saveCache();
    renderAll();
    setSync('ok');
    // làm mới các năm khác đã tải (tab Khoảng ngày có thể trải nhiều năm)
    const others = Object.keys(store).map(Number).filter(y => y !== year);
    if (others.length) {
      await Promise.all(others.map(y => Api.listShifts(y).then(r => { store[y] = r; }).catch(() => {})));
      saveCache();
      renderAll();
    }
  } catch (e) {
    if (e.code === 'SESSION_EXPIRED') return;
    setSync(navigator.onLine ? 'err' : 'off');
    toast((hasCache ? 'Đang hiển thị dữ liệu cũ — ' : 'Lỗi tải dữ liệu: ') + e.message);
  }
}

async function reloadRows(years) {   // chỉ tải lại đúng các năm vừa đổi
  setSync('busy');
  try {
    const res = await Promise.all([...new Set(years)].map(async y => [y, await Api.listShifts(y)]));
    res.forEach(([y, r]) => { store[y] = r; });
    saveCache();
    setSync('ok');
  } catch (e) {
    setSync(navigator.onLine ? 'err' : 'off');
    if (e.code !== 'SESSION_EXPIRED') toast('Chưa đồng bộ được: ' + e.message);
  }
  renderAll();
}
const yearOf = r => Number(r.date.slice(0, 4));
// Cập nhật cục bộ ngay sau khi lưu/xóa → giao diện phản hồi tức thì, server đồng bộ ngầm
function dropLocal(ids) { Object.keys(store).forEach(y => { store[y] = store[y].filter(r => !ids.includes(r.id)); }); }
function putLocal(rows) { rows.forEach(r => { if (store[yearOf(r)]) store[yearOf(r)].push(r); }); }
function setSync(st) {
  const e = $('sync');
  e.dataset.s = st;
  e.title = { ok: 'Đã đồng bộ', busy: 'Đang đồng bộ...', off: 'Đang offline — dùng dữ liệu đã lưu trong máy', err: 'Chưa đồng bộ được' }[st];
}
function online() {
  if (navigator.onLine) return true;
  toast('Đang offline — chỉ xem được dữ liệu đã lưu');
  return false;
}

// ===== Phạm vi xem (tháng / khoảng ngày / năm) + bộ lọc =====
const baseRows = () => {
  const all = allRows();
  if (scope === 'month') return all.filter(r => r.date.startsWith(month));
  if (scope === 'year') return all.filter(r => r.date.startsWith(String(year)));
  return all.filter(r => r.date >= range.from && r.date <= range.to);
};
const filterCount = () => flt.types.size + flt.bus.size + flt.quick.size + (flt.q.trim() ? 1 : 0);

// Lọc nhanh: các lỗi hay gặp khi recheck công
const QF = [['nolms', 'Thiếu link LMS'], ['cancel', 'Đã cancel'], ['zero', 'Lương = 0'], ['clash', 'Trùng giờ']];

function clashIds(list) {
  const byDay = {}, out = new Set();
  list.forEach(r => { if (!r.cancel && r.start && r.end) (byDay[r.date] = byDay[r.date] || []).push(r); });
  Object.values(byDay).forEach(g => {
    for (let i = 0; i < g.length; i++) {
      for (let j = i + 1; j < g.length; j++) {
        if (g[i].start < g[j].end && g[j].start < g[i].end) { out.add(g[i].id); out.add(g[j].id); }
      }
    }
  });
  return out;
}

function qfTests(list) {
  const cl = clashIds(list);
  return {
    nolms: r => !r.cancel && !safeUrl(r.link),
    cancel: r => !!r.cancel,
    zero: r => !r.salary,
    clash: r => cl.has(r.id)
  };
}

function applyFilter(list) {
  const q = flt.q.trim().toLowerCase();
  const t = flt.quick.size ? qfTests(list) : null;
  return list.filter(r =>
    (!flt.types.size || flt.types.has(r.type)) &&
    (!flt.bus.size || flt.bus.has(r.bu)) &&
    (!t || [...flt.quick].every(k => t[k](r))) &&
    (!q || [r.id, r.note, r.link, r.shift, r.bu, r.type].some(v => String(v || '').toLowerCase().includes(q)))
  );
}

const visibleList = () => applyFilter(baseRows()).sort((a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || ''));

function updateBadges() {
  const n = filterCount(), b = $('fBtn'), bd = b.querySelector('.badge');
  b.setAttribute('aria-pressed', fopen);
  bd.hidden = !n;
  bd.textContent = n;
}

function renderQuickBar() {
  const box = $('qfBar');
  box.hidden = scope === 'year';
  if (box.hidden) return;
  const base = baseRows(), t = qfTests(base);
  box.innerHTML = QF.map(([k, l]) => {
    const n = base.filter(t[k]).length;
    return `<button type="button" class="chip${n ? '' : ' zero'}" data-qf="${k}" aria-pressed="${flt.quick.has(k)}">${l} (${n})</button>`;
  }).join('');
}

function renderFilter() {
  const box = $('filter');
  box.hidden = !fopen;
  if (!fopen) return;
  const base = baseRows();
  const types = [...new Set(base.map(r => r.type).filter(Boolean))];
  const bus = [...new Set(base.map(r => r.bu).filter(Boolean))];
  const chip = (k, v, set) => `<button type="button" class="chip" data-k="${k}" data-v="${esc(v)}" aria-pressed="${set.has(v)}">${esc(v)} (${base.filter(r => (k === 't' ? r.type : r.bu) === v).length})</button>`;
  box.innerHTML = `
    <input data-q type="search" placeholder="Tìm theo code, ghi chú, link, shift..." value="${esc(flt.q)}">
    <div class="f-group"><span>Loại trực</span><div class="chips">${types.map(t => chip('t', t, flt.types)).join('') || '<em class="dash">—</em>'}</div></div>
    <div class="f-group"><span>Cơ sở</span><div class="chips">${bus.map(b => chip('b', b, flt.bus)).join('') || '<em class="dash">—</em>'}</div></div>
    <div class="f-foot"><button type="button" class="btn-sm" data-clear>Xóa lọc</button></div>`;
}

// ===== Render =====
const mny = n => (showSal ? money(n) : '••••••');   // lương mặc định ẩn
const doneMap = () => { try { return JSON.parse(cfg.checkDone || '{}') || {}; } catch { return {}; } };

function renderHeader() {
  const rk = rankAt(ymd(new Date()));
  $('hName').textContent = APP_NAME;
  $('hSub').textContent = [cfg.hoTen, rk ? 'Rank ' + rk : ''].filter(Boolean).join(' · ');
  document.title = APP_NAME;
}

function renderScope() {
  document.body.classList.toggle('no-sal', !showSal);
  document.querySelectorAll('[data-scope]').forEach(b => {
    const isOn = b.dataset.scope === scope;
    b.classList.toggle('on', isOn);
    b.setAttribute('aria-selected', isOn);
  });
  $('monthCtl').hidden = scope !== 'month';
  $('rangeCtl').hidden = $('rPresets').hidden = scope !== 'range';
  $('yearCtl').hidden = $('yearBox').hidden = $('doneProg').hidden = scope !== 'year';
  $('mPick').value = month;
  $('yLbl').textContent = year;
  if (scope === 'range') {
    if ($('rFrom').value !== range.from) $('rFrom').value = range.from;
    if ($('rTo').value !== range.to) $('rTo').value = range.to;
    document.querySelectorAll('#rPresets .chip').forEach(c => {
      const [f, t] = presetRange(c.dataset.preset);
      c.setAttribute('aria-pressed', f === range.from && t === range.to);
    });
  }
  $('tTitle').textContent = scope === 'month' ? 'RECHECK CÔNG GV THÁNG ' + Number(month.slice(5))
    : scope === 'year' ? 'Tổng hợp năm ' + year : 'Công từ ' + fmtFull(range.from) + ' đến ' + fmtFull(range.to);
  const done = !!doneMap()[month];
  $('doneWrap').hidden = scope !== 'month';
  $('doneWrap').classList.toggle('ok', done);
  $('doneChk').checked = done;
  $('salBtn').textContent = showSal ? 'Ẩn lương' : 'Xem lương';
}

function rowTr(r) {
  const url = safeUrl(r.link);
  const exp = calcSalary(r);
  const warn = exp && exp !== r.salary
    ? `<span class="warn" title="Lương đã lưu ${esc(money(r.salary))} khác lương tính theo rank ${esc(rankAt(r.date))} tại ngày này: ${esc(money(exp))}">!</span>` : '';
  return `
    <tr class="row${r.cancel ? ' is-cancel' : ''}" data-id="${esc(r.id)}" style="--th:${hue(r.type)}">
      <td class="nw">${fmtDate(r.date)}</td>
      <td><span class="code">${esc(r.id)}</span></td>
      <td class="nw"><span class="tag" style="--th:${hue(r.type)}">${esc(r.type)}</span>${r.cancel ? '<span class="tag cancel">CANCEL</span>' : ''}</td>
      <td>${esc(r.bu)}</td>
      <td>${esc(r.shift) || '<span class="dash">—</span>'}</td>
      <td class="nw">${r.start || r.end ? esc(r.start) + ' - ' + esc(r.end) : '<span class="dash">—</span>'}</td>
      <td>${url ? `<a class="link-btn" href="${esc(url)}" target="_blank" rel="noopener">Mở LMS ↗</a>` : '<span class="dash">—</span>'}</td>
      <td class="note" title="${esc(r.note)}">${esc(r.note)}</td>
      <td class="n nw sal">${money(r.salary)}${warn}</td>
    </tr>`;
}

function rowCard(r) {
  const url = safeUrl(r.link);
  const shiftTxt = r.shift && r.shift.replace(/\s/g, '') !== (r.start || '') + '-' + (r.end || '') ? r.shift : '';
  return `
    <div class="rcard${r.cancel ? ' is-cancel' : ''}" data-id="${esc(r.id)}" style="--th:${hue(r.type)}">
      <div class="rcard-top"><span>${r.start || r.end ? esc(r.start) + ' – ' + esc(r.end) : '—'}</span><span class="rcard-sal sal">${money(r.salary)}</span></div>
      <div class="rcard-mid"><span class="tag" style="--th:${hue(r.type)}">${esc(r.type)}</span>${r.cancel ? '<span class="tag cancel">CANCEL</span>' : ''}<span>${esc(r.bu)}</span>${shiftTxt ? '<span>· ' + esc(shiftTxt) + '</span>' : ''}</div>
      <div class="rcard-mid">${url ? `<a class="link-btn" href="${esc(url)}" target="_blank" rel="noopener">Mở LMS ↗</a>` : '<span class="nolms">● Chưa có link LMS</span>'}</div>
      ${r.note ? `<div class="rcard-note">${esc(r.note)}</div>` : ''}
    </div>`;
}

function renderList() {
  const list = visibleList();
  const st = list.reduce((s, r) => s + stOf(r.start, r.end), 0);
  const sal = list.reduce((s, r) => s + (r.salary || 0), 0);

  $('tBody').innerHTML = list.map(rowTr).join('');
  const byDay = {};
  list.forEach(r => (byDay[r.date] = byDay[r.date] || []).push(r));
  const today = ymd(new Date());
  $('tCards').innerHTML = Object.keys(byDay).map(d => `
    <div class="day-grp"><div class="day-head"><b>${fmtDate(d)}${d === today ? ' <span class="tag">Hôm nay</span>' : ''}</b><span>${byDay[d].length} ca</span></div>
    <div class="day-items">${byDay[d].map(rowCard).join('')}</div></div>`).join('');
  $('tFoot').innerHTML = `<tr><td colspan="8"><strong>Tổng (${list.length} ca · ${fmtSt(st)} giờ)</strong></td><td class="n nw sal"><strong>${money(sal)}</strong></td></tr>`;
  $('tWrap').hidden = view !== 'table' || !list.length;
  $('tCards').hidden = view !== 'cards' || !list.length;
  $('tEmpty').hidden = list.length > 0;
  $('tEmpty').textContent = filterCount() ? 'Không có ca nào khớp bộ lọc' : 'Chưa có ca nào trong phạm vi này';
  $('sCa').textContent = list.length;
  $('sSt').textContent = fmtSt(st);
  $('sSal').textContent = mny(sal);
}

function renderYear() {
  const yr = store[year] || [];
  const ms = Array.from({ length: 12 }, (_, i) => {
    const key = year + '-' + pad(i + 1);
    const l = yr.filter(r => r.date.startsWith(key));
    const sal = l.reduce((s, r) => s + (r.salary || 0), 0);
    return { key, i: i + 1, ca: l.length, st: l.reduce((s, r) => s + stOf(r.start, r.end), 0), sal, ok: !!doneMap()[key] };
  });
  const max = Math.max(1, ...ms.map(x => x.sal));
  const need = ms.filter(x => x.ca > 0), okN = need.filter(x => x.ok).length, nowKey = ymd(new Date()).slice(0, 7);
  $('doneProg').innerHTML = `<div class="prog"><i style="width:${need.length ? okN / need.length * 100 : 0}%"></i></div><span>Đã check ${okN}/${need.length} tháng có ca</span>`;
  $('yBody').innerHTML = ms.map(x => `
    <tr class="row ${x.key === month ? 'cur' : ''}" data-m="${x.key}">
      <td>Tháng ${x.i}${x.ok ? ' <span class="tag">✓ đã check</span>' : x.ca && x.key < nowKey ? ' <span class="tag todo">chưa check</span>' : ''}</td>
      <td class="n">${x.ca}</td><td class="n">${fmtSt(x.st)}</td><td class="n sal">${money(x.sal)}</td>
      <td style="width:28%"><div class="ybar" style="width:${(x.sal / max * 100).toFixed(1)}%"></div></td>
    </tr>`).join('');
}

function renderProfile() {
  const today = ymd(new Date());
  const now = rankAt(today);

  // Không vẽ lại ô thông tin khi đang gõ dở (dữ liệu tải nền về sẽ xóa chữ vừa nhập)
  const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest('#cfgFields');
  if (!typing) {
    $('cfgFields').innerHTML = FIELDS.map(([k, l, t]) =>
      `<label>${l}<input data-k="${k}" type="${t || 'text'}" value="${esc(cfg[k] || '')}"></label>`
    ).join('');
  }

  cmbRank.setOptions([...new Set(ranks.map(r => r.rank))].map(n => ({ value: n, label: n })));
  if (!cmbRank.getValue() && now) cmbRank.setValue(now);
  if (!$('rkFrom').value) $('rkFrom').value = today;
  $('rkNow').textContent = now || 'Chưa chọn';

  // Lịch sử rank
  const h = parseHist();
  $('rkHist').innerHTML = h.length
    ? `<thead><tr><th>Hiệu lực từ</th><th>Rank</th><th></th><th></th></tr></thead>
       <tbody>${[...h].reverse().map(x => `
         <tr>
           <td>${x.from <= SEED_FROM ? 'Trước đó' : fmtFull(x.from)}</td>
           <td><span class="tag">${esc(x.rank)}</span></td>
           <td>${x.from === (h.filter(y => y.from <= today).pop() || h[0]).from ? '<span class="tag cancel">Hiện tại</span>' : ''}</td>
           <td class="n"><button class="btn-sm" type="button" data-del="${esc(x.from)}">Xóa</button></td>
         </tr>`).join('')}</tbody>`
    : '<tbody><tr><td class="empty" style="box-shadow:none">Chưa có lịch sử rank</td></tr></tbody>';

  // Đơn giá của rank đang áp dụng
  const mine = now ? ranks.filter(r => r.rank === now) : [];
  $('rkPriceTitle').textContent = now ? 'Đơn giá — Rank ' + now : 'Đơn giá theo rank';
  $('rkTable').innerHTML = mine.length
    ? `<thead><tr><th>Phân loại</th><th class="n">Đơn giá / giờ</th><th>Dùng %</th></tr></thead>
       <tbody>${mine.map(r => `
         <tr>
           <td>${esc(r.type)}</td>
           <td class="n">${money(r.rate)}${r.flat ? ' / ca' : ''}</td>
           <td>${r.usePct ? 'Có' : 'Không'}</td>
         </tr>`).join('')}</tbody>`
    : `<tbody><tr><td class="empty" style="box-shadow:none">${now ? 'Rank này chưa có đơn giá' : 'Chọn rank rồi áp dụng để xem đơn giá'}</td></tr></tbody>`;
}

function syncTypes() {
  TYPES = [...new Set([...ranks.map(r => r.type), ...allRows().map(r => r.type)].filter(Boolean))];
  renderPills();
}

function renderPills() {
  $('fTypePills').innerHTML = TYPES.map(t =>
    `<button type="button" class="pill ${t === formType ? 'on' : ''}" data-t="${esc(t)}">${esc(t)}</button>`
  ).join('');
}

function setType(t) {
  formType = t;
  renderPills();
  toggleStudentFields();
}

function syncBus() {
  const known = new Set(BUS.map(b => b.bu));
  const extra = [...new Set(allRows().map(r => r.bu).filter(Boolean))].filter(b => !known.has(b));
  cmbBu.setOptions([
    ...BUS.map(b => ({ value: b.bu, label: b.bu, sub: b.name })),
    ...extra.map(b => ({ value: b, label: b }))
  ]);
}

function syncShifts() {
  cmbShift.setOptions([
    { value: '', label: '— Không chọn —' },
    ...(shifts || []).map(s => ({ value: s.shift, label: s.shift, sub: s.time && s.time !== s.shift ? s.time : '' }))
  ]);
}

function onShiftChange() {
  const found = (shifts || []).find(s => s.shift === cmbShift.getValue());
  if (!found || !found.time) return updateSalaryPreview();
  const parts = found.time.split(/\s*[-–]\s*/);
  if (parts.length >= 2) {
    $('fStart').value = parts[0].trim();
    $('fEnd').value = parts[1].trim();
  }
  updateSalaryPreview();
}

function renderAll() {
  document.querySelectorAll('.view-toggle [data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  renderHeader();
  syncTypes();
  syncBus();
  syncShifts();
  updateBadges();
  renderScope();
  renderQuickBar();
  renderFilter();
  renderList();
  if (scope === 'year') renderYear();
  if ($('profileDlg').open) renderProfile();
}

// ===== Form ca =====
function readForm() {
  const type = formType;
  const needStudents = type === 'FIXED' || type === 'MAKEUP';
  const cancel = type === 'FIXED' && $('fCancelled').checked;
  const old = editId ? findRow(editId) : null;
  const r = {
    id: editId || '',
    date: $('fDate').value,
    type,
    bu: cmbBu.getValue(),
    shift: cmbShift.getValue(),
    start: $('fStart').value,
    end: $('fEnd').value,
    cancel,
    students: needStudents && !cancel ? Number($('fStudents').value) || 0 : 0,
    link: $('fLink').value.trim(),
    note: $('fNote').value.trim(),
    pct: old ? old.pct : '',
    salary: 0
  };
  r.pct = pctOf(r);
  return r;
}

function toggleStudentFields() {
  const type = formType;
  $('studentFields').hidden = !(type === 'FIXED' || type === 'MAKEUP');
  $('cancelWrap').style.display = type === 'FIXED' ? 'inline-flex' : 'none';
  $('cancelText').textContent = 'Cancel (' + PAY.FIXED.cancel.toLocaleString('vi-VN') + 'đ)';
  syncStepper();
  updateSalaryPreview();
}

function syncStepper() {
  const off = $('fCancelled').checked && formType === 'FIXED';
  ['fStudents', 'fMinus', 'fPlus'].forEach(id => { $(id).disabled = off; });
}

function stepStudents(d) {
  const v = Math.min(20, Math.max(0, (Number($('fStudents').value) || 0) + d));
  $('fStudents').value = v;
  updateSalaryPreview();
}

let quick = [];
function renderQuick() {
  const seen = new Set(), out = [];
  [...allRows()].sort((a, b) => b.date.localeCompare(a.date)).forEach(r => {
    const k = [r.type, r.bu, r.shift, r.start, r.end].join('|');
    if (r.type && !r.cancel && !seen.has(k) && out.length < 5) { seen.add(k); out.push(r); }
  });
  quick = out;
  $('quickBox').hidden = !!editId || !out.length;
  $('quickChips').innerHTML = out.map((r, i) => `<button type="button" class="chip" data-qi="${i}">${esc(r.type)} · ${esc(r.bu)}${r.start ? ' · ' + esc(r.start) + '-' + esc(r.end) : ''}</button>`).join('');
}

// Cơ sở dùng gần nhất (nhớ trong máy) → mặc định khi thêm ca mới
function lastBu() {
  let v = '';
  try { v = localStorage.getItem('gv_bu') || ''; } catch { /* bỏ qua */ }
  return BUS.some(b => b.bu === v) ? v : (BUS[0]?.bu || '');
}

function openForm(id = null, preset = null) {
  syncTypes();
  syncBus();
  syncShifts();
  editId = id || null;

  const today = ymd(new Date());
  const r = preset || findRow(id) || {
    date: today.startsWith(month) ? today : month + '-01',
    type: TYPES[0] || '',
    bu: lastBu(),
    shift: '', start: '', end: '',
    cancel: false, students: 0, link: '', note: ''
  };

  $('dTitle').textContent = id ? 'Sửa ca' : preset ? 'Nhân đôi ca' : 'Thêm ca';
  $('fDate').value = r.date;
  cmbBu.setValue(r.bu);
  cmbShift.setValue(r.shift || '');
  $('fStart').value = r.start || '';
  $('fEnd').value = r.end || '';
  $('fCancelled').checked = !!r.cancel;
  $('fStudents').value = r.students || 0;
  $('fLink').value = r.link || '';
  $('fNote').value = r.note || '';
  $('fDel').hidden = !id;
  $('fDup').hidden = !id;
  renderQuick();

  // Cố định theo tuần: chỉ khi thêm mới / nhân đôi; luôn bắt đầu ở trạng thái tắt
  $('repeatBox').hidden = !!id;
  $('fRepeat').checked = false;
  $('fUntil').value = '';
  repeatDows = new Set();
  dowAuto = true;
  renderDows();

  setType(r.type);   // sau khi đã gán students/cancel
  if (!$('dlg').open) $('dlg').showModal();
}

/** Nhân đôi: mở form THÊM MỚI với dữ liệu đang có trong form, ngày +7 (đổi tùy ý) */
function dupForm() {
  if (!editId) return;
  const r = readForm();   // đúng những gì đang hiển thị (kể cả phần vừa sửa dở)
  openForm(null, { ...r, date: r.date ? addDays(r.date, 7) : r.date, cancel: false });
}

// ===== Cố định theo tuần =====
function renderDows() {
  $('fDows').innerHTML = DOW_PILLS.map(([d, l]) =>
    `<button type="button" class="pill ${repeatDows.has(d) ? 'on' : ''}" data-d="${d}">${l}</button>`
  ).join('');
}

function repeatDates() {
  const from = $('fDate').value, to = $('fUntil').value;
  if (!from || !to || to < from || !repeatDows.size) return [];
  const out = [];
  for (let d = from; d <= to && out.length <= MAX_REPEAT; d = addDays(d, 1)) {
    if (repeatDows.has(new Date(d + 'T00:00').getDay())) out.push(d);
  }
  return out;
}

const sameShift = (a, b) => ['date', 'type', 'bu', 'shift', 'start', 'end'].every(k => String(a[k] ?? '') === String(b[k] ?? ''));

/** Danh sách ca sẽ tạo; ca trùng (cùng ngày/loại/cơ sở/ca/giờ) bị bỏ qua để bấm 2 lần không bị nhân đôi */
function repeatPlan() {
  const base = readForm();
  const have = allRows();
  const fresh = [], skipped = [];
  const dates = repeatDates();
  dates.forEach(date => {
    const r = { ...base, date };
    (have.some(x => sameShift(x, r)) ? skipped : fresh).push(r);
  });
  return { dates, fresh, skipped };
}

function updateRepeatUI() {
  const isOn = $('fRepeat').checked && !editId;
  $('repeatFields').hidden = !isOn;
  const info = $('repeatInfo');
  info.classList.remove('warn-text');
  if (!isOn) {
    $('fSave').textContent = 'Lưu ca';
    return;
  }
  const { dates, fresh, skipped } = repeatPlan();
  let msg = '';
  if (!$('fUntil').value) msg = 'Chọn ngày kết thúc.';
  else if (!repeatDows.size) msg = 'Chọn ít nhất 1 thứ trong tuần.';
  else if (!dates.length) msg = 'Không có ngày nào khớp trong khoảng này.';
  else if (dates.length > MAX_REPEAT) { msg = `Tối đa ${MAX_REPEAT} ca mỗi lần — rút ngắn khoảng ngày.`; info.classList.add('warn-text'); }
  else {
    const list = fresh.length ? fresh : dates.map(d => ({ date: d }));
    msg = `Sẽ tạo ${fresh.length} ca (${fmtDate(list[0].date)} → ${fmtDate(list[list.length - 1].date)})`
      + (skipped.length ? ` · bỏ qua ${skipped.length} ca đã có` : '')
      + '. Mỗi ca là một dòng riêng, xóa/sửa từng ca được.';
  }
  info.textContent = msg;
  $('fSave').textContent = fresh.length && dates.length <= MAX_REPEAT ? `Tạo ${fresh.length} ca` : 'Tạo ca';
}

function onRepeatToggle() {
  if ($('fRepeat').checked) {
    const from = $('fDate').value;
    if (from) {
      if (!repeatDows.size) repeatDows = new Set([new Date(from + 'T00:00').getDay()]);
      if (!$('fUntil').value) {   // mặc định: hết tháng của ngày bắt đầu
        const [y, m] = from.split('-').map(Number);
        $('fUntil').value = ymd(new Date(y, m, 0));
      }
    }
    renderDows();
  }
  updateRepeatUI();
}

async function saveForm() {
  if (!online() || !$('f').reportValidity()) return;
  if (!formType) return toast('Chọn loại trực');
  if (!cmbBu.getValue()) return toast('Chọn cơ sở');
  if ($('fStart').value && $('fEnd').value && $('fEnd').value <= $('fStart').value) return toast('Giờ kết thúc phải sau giờ bắt đầu');

  const old = editId ? findRow(editId) : null;
  let rows;

  if ($('fRepeat').checked && !editId) {
    const from = $('fDate').value, to = $('fUntil').value;
    if (!to || to < from) return toast('Chọn "Đến ngày" sau ngày bắt đầu');
    if (to > addDays(from, 731)) return toast('Khoảng ngày tối đa 2 năm');
    if (!repeatDows.size) return toast('Chọn ít nhất 1 thứ trong tuần');
    await ensureYears(Number(from.slice(0, 4)), Number(to.slice(0, 4)));   // để nhận ra ca đã có
    const plan = repeatPlan();
    if (plan.dates.length > MAX_REPEAT) return toast(`Tối đa ${MAX_REPEAT} ca mỗi lần`);
    if (!plan.fresh.length) return toast('Không có ca mới để tạo (các ca này đã có)');
    rows = plan.fresh;
  } else {
    rows = [readForm()];
  }

  rows.forEach(r => { r.salary = salaryFor(r, old).value; });

  const zero = rows.filter(r => !r.salary).length;
  if (zero) {
    const ok = await showConfirm(
      rows.length === 1
        ? 'Chưa tính được lương (chưa có Rank tại ngày ' + fmtFull(rows[0].date) + ', hoặc loại trực này chưa có đơn giá). Vẫn lưu với lương 0 đ?'
        : `${zero}/${rows.length} ca chưa tính được lương (chưa có Rank tại ngày của ca, hoặc loại trực này chưa có đơn giá). Vẫn lưu với lương 0 đ?`,
      'Lương = 0'
    );
    if (!ok) return;
  }

  $('fSave').disabled = true;
  try {
    const res = await Api.saveShifts(rows);
    rows.forEach((r, i) => { r.id = (res.ids || [])[i] || r.id; });
    if (old) dropLocal([old.id]);
    putLocal(rows);
    try { localStorage.setItem('gv_bu', rows[0].bu); } catch { /* bỏ qua */ }
    $('dlg').close();
    if (scope === 'month') {
      month = rows[0].date.slice(0, 7);
      year = Number(month.slice(0, 4));
    }
    renderAll();
    toast(rows.length > 1 ? `Đã tạo ${rows.length} ca` : 'Đã lưu ca thành công');
    reloadRows([...rows.map(yearOf), ...(old ? [yearOf(old)] : [])]);   // đồng bộ ngầm
  } catch (e) {
    if (e.code !== 'SESSION_EXPIRED') toast('Lỗi: ' + e.message);
  } finally {
    $('fSave').disabled = false;
    updateRepeatUI();
  }
}

/** Xóa ca: ẩn ngay trên giao diện, chờ 5 giây cho phép "Hoàn tác" rồi mới xóa thật trên server */
function delRow() {
  if (!online()) return;
  const old = findRow(editId);
  if (!old) return;
  $('dlg').close();
  dropLocal([old.id]);
  renderAll();
  toast('Đã xóa ca', {
    label: 'Hoàn tác',
    ms: 5000,
    onAction: () => { putLocal([old]); renderAll(); toast('Đã khôi phục ca'); },
    onEnd: async () => {
      try {
        await Api.deleteShifts([old.id]);
        reloadRows([yearOf(old)]);
      } catch (e) {
        putLocal([old]);   // xóa thất bại → trả ca về
        renderAll();
        if (e.code !== 'SESSION_EXPIRED') toast('Lỗi xóa ca: ' + e.message);
      }
    }
  });
}

// ===== Điều hướng tháng / năm / khoảng =====
async function goMonth(ym) {
  const y = Number(ym.slice(0, 4));
  month = ym;
  year = y;
  renderAll();
  if (await ensureYears(y, y)) renderAll();
  saveCache();
}

function shiftMonth(n) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  goMonth(d.getFullYear() + '-' + pad(d.getMonth() + 1));
}

async function shiftYear(n) {
  year += n;
  renderAll();
  if (await ensureYears(year, year)) renderAll();
  saveCache();
}

function presetRange(k) {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  switch (k) {
    case 'lastMonth': return [ymd(new Date(y, m - 1, 1)), ymd(new Date(y, m, 0))];
    case '7d': return [ymd(new Date(y, m, d - 6)), ymd(now)];
    case '30d': return [ymd(new Date(y, m, d - 29)), ymd(now)];
    case 'thisYear': return [y + '-01-01', y + '-12-31'];
    default: return [ymd(new Date(y, m, 1)), ymd(new Date(y, m + 1, 0))];
  }
}

async function setRange(from, to) {
  if (!from || !to) return;
  if (from > to) [from, to] = [to, from];
  const fy = Number(from.slice(0, 4)), ty = Number(to.slice(0, 4));
  if (ty - fy > 5) return toast('Khoảng ngày tối đa 5 năm');
  range = { from, to };
  renderAll();
  if (await ensureYears(fy, ty)) renderAll();
}

/** Về "hiện tại" theo phạm vi đang xem */
function goToday() {
  if (scope === 'year') shiftYear(new Date().getFullYear() - year);
  else if (scope === 'range') setRange(...presetRange('thisMonth'));
  else goMonth(ymd(new Date()).slice(0, 7));
}

// ===== Xuất dữ liệu (đúng theo danh sách đang hiển thị, kể cả bộ lọc) =====
function exportTable() {
  const head = ['Ngày', 'Code', 'Loại trực', 'Cơ sở', 'Shift', 'Bắt đầu', 'Kết thúc', 'Giờ', 'Học viên', 'Cancel', 'Link LMS', 'Ghi chú'];
  if (showSal) head.push('Lương');   // đang ẩn lương thì không xuất lương
  const rows = visibleList().map(r => {
    const a = [fmtFull(r.date), r.id, r.type, r.bu, r.shift, r.start, r.end, fmtSt(stOf(r.start, r.end)), r.students || 0, r.cancel ? 'CANCEL' : '', r.link, r.note];
    if (showSal) a.push(r.salary || 0);
    return a;
  });
  return [head, ...rows];
}

async function copyText(t) {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    const a = document.createElement('textarea');
    a.value = t;
    a.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(a);
    a.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* bỏ qua */ }
    a.remove();
    return ok;
  }
}

function downloadCsv(data) {
  // Dấu ";" + BOM: Excel bản tiếng Việt mở đúng cột & đúng tiếng Việt; Google Sheets tự nhận dạng
  const cell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const csv = '\ufeff' + data.map(r => r.map(cell).join(';')).join('\r\n');
  const name = 'cong-luong-' + (scope === 'month' ? month : scope === 'year' ? String(year) : range.from + '_' + range.to) + '.csv';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// ===== Rank: áp dụng / xóa mốc =====
async function saveHist(h, msg) {
  if (!online()) return;
  const payload = { rankHistory: JSON.stringify(h), rank: rankIn(h, ymd(new Date())) };
  try {
    // Lưu lịch sử trước và đọc lại để chắc chắn server đã nhận; chỉ khi đó mới đổi rank hiện tại
    await Api.saveProfile({ rankHistory: payload.rankHistory });
    const p = await Api.getProfile();
    if ((p.rankHistory || '') !== payload.rankHistory) {
      throw new Error('Máy chủ chưa lưu được rankHistory — cần thêm "rankHistory" vào cleanConfig (_lib/validate.js)');
    }
    await Api.saveProfile({ rank: payload.rank });
    cfg = { ...cfg, ...payload };
    saveCache();
    renderAll();
    toast(msg);
  } catch (e) {
    if (e.code !== 'SESSION_EXPIRED') toast('Lỗi: ' + e.message);
  }
}

async function applyRank() {
  const rank = cmbRank.getValue(), from = $('rkFrom').value;
  if (!rank || !from) return toast('Chọn rank và ngày hiệu lực');
  let h = parseHist();
  // hồ sơ cũ chỉ có 1 rank: giữ rank đó cho các ca trước ngày nâng → không làm đổi giá trị trước đây
  if (!h.length && cfg.rank && from > SEED_FROM) h = [{ from: SEED_FROM, rank: cfg.rank }];
  h = h.filter(x => x.from !== from).concat({ from, rank }).sort((a, b) => a.from.localeCompare(b.from));
  await saveHist(h, 'Rank ' + rank + ' có hiệu lực từ ' + fmtFull(from));
}

// ===== Events =====
on('btnLogin', 'click', async () => {
  const pin = $('pinInput').value.trim();
  if (!pin) {
    $('loginError').hidden = false;
    $('loginError').textContent = 'Vui lòng nhập mã PIN';
    return;
  }
  $('btnLogin').disabled = true;
  $('btnLogin').textContent = 'Đang kiểm tra...';
  $('loginError').hidden = true;
  try {
    await Api.login(pin);
    sessionStorage.setItem('gv_sal_ok', '1');   // vừa nhập PIN ở màn đăng nhập → không hỏi lại khi xem lương
    hideLogin();
    await loadAll();
  } catch (err) {
    showLogin(err.message || 'Sai mã PIN');
  } finally {
    $('btnLogin').disabled = false;
    $('btnLogin').textContent = 'Đăng nhập';
  }
});
on('pinInput', 'keydown', e => { if (e.key === 'Enter') $('btnLogin').click(); });

function showLogin(errorMsg = '') {
  showSal = false;
  sessionStorage.removeItem('gv_sal_ok');
  if ($('dlg').open) $('dlg').close();
  if ($('profileDlg').open) $('profileDlg').close();
  $('loginScreen').style.display = 'flex';
  $('app').hidden = true;
  $('pinInput').value = '';
  $('loginError').hidden = !errorMsg;
  $('loginError').textContent = errorMsg || '';
  setTimeout(() => $('pinInput').focus(), 80);
}

function hideLogin() {
  $('loginScreen').style.display = 'none';
  $('app').hidden = false;
  lastPing = Date.now();
}

async function setScope(s) {
  scope = s;
  localStorage.setItem('gv_scope', s);
  renderAll();
  const [a, b] = s === 'range' ? [range.from, range.to] : s === 'year' ? [year + '', year + ''] : [month, month];
  if (await ensureYears(Number(a.slice(0, 4)), Number(b.slice(0, 4)))) renderAll();
}

async function toggleDone(isOn) {
  if (!online()) return renderScope();
  const m = doneMap(), prev = cfg.checkDone;
  isOn ? (m[month] = true) : delete m[month];
  cfg.checkDone = JSON.stringify(m);
  saveCache();
  renderAll();
  try {
    await Api.saveProfile({ checkDone: cfg.checkDone });
    toast(isOn ? 'Đã xác nhận check xong tháng ' + Number(month.slice(5)) : 'Đã bỏ xác nhận');
  } catch (e) {
    cfg.checkDone = prev;
    renderAll();
    if (e.code !== 'SESSION_EXPIRED') toast('Lỗi: ' + e.message);
  }
}

// Ripple cho mọi nút
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2;
  const s = document.createElement('span');
  s.className = 'ripple';
  s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  b.appendChild(s);
  s.onanimationend = () => s.remove();
});
// Ô ngày / giờ / tháng: bấm vào đâu cũng mở bộ chọn (đồng nhất với combo)
document.addEventListener('click', e => {
  if (e.target.matches && e.target.matches('input[type=date],input[type=time],input[type=month]')) { try { e.target.showPicker(); } catch { /* trình duyệt cũ */ } }
});
['dlg', 'profileDlg'].forEach(id => { $(id).addEventListener('mousedown', e => { if (e.target === $(id)) $(id).close(); }); });

$('scopeSeg').onclick = e => { const b = e.target.closest('[data-scope]'); if (b) setScope(b.dataset.scope); };
document.querySelectorAll('.view-toggle').forEach(seg => {
  seg.onclick = e => {
    const b = e.target.closest('[data-view]');
    if (!b) return;
    view = b.dataset.view;
    localStorage.setItem('gv_view', view);
    renderAll();
  };
});
// Xem lương: hỏi PIN 1 lần cho mỗi tab (sessionStorage tự xóa khi đóng tab; chỉ lưu cờ, KHÔNG lưu PIN)
const SAL_OK = 'gv_sal_ok';
function askPin() {
  return new Promise(resolve => {
    const dlg = $('pinDlg');
    $('pinAsk').value = '';
    $('pinErr').hidden = true;
    dlg.showModal();
    $('pinAsk').focus();
    const done = v => { dlg.onclose = null; if (dlg.open) dlg.close(); resolve(v); };
    dlg.onclose = () => done(false);
    $('pinX').onclick = $('pinCancel').onclick = () => done(false);
    $('pinForm').onsubmit = async e => {
      e.preventDefault();
      const pin = $('pinAsk').value.trim();
      if (!pin) return;
      $('pinOk').disabled = true;
      try {
        await Api.login(pin);   // kiểm tra PIN ở server (đồng thời gia hạn phiên)
        sessionStorage.setItem(SAL_OK, '1');
        done(true);
      } catch (err) {
        $('pinErr').textContent = err.code === 'NETWORK' ? 'Đang offline — chưa kiểm tra được PIN' : (err.message || 'Sai mã PIN');
        $('pinErr').hidden = false;
        $('pinAsk').select();
      } finally {
        $('pinOk').disabled = false;
      }
    };
  });
}
on('salBtn', 'click', async () => {
  if (showSal) { hideSal(); return; }
  if (sessionStorage.getItem(SAL_OK) || await askPin()) { showSal = true; bumpIdle(); renderAll(); }
});
on('fBtn', 'click', () => { fopen = !fopen; updateBadges(); renderFilter(); });
$('filter').addEventListener('click', e => {
  const c = e.target.closest('.chip');
  if (c) {
    const set = c.dataset.k === 't' ? flt.types : flt.bus;
    set.has(c.dataset.v) ? set.delete(c.dataset.v) : set.add(c.dataset.v);
  } else if (e.target.closest('[data-clear]')) {
    flt.types.clear(); flt.bus.clear(); flt.quick.clear(); flt.q = '';
  } else return;
  updateBadges(); renderQuickBar(); renderFilter(); renderList();
});
$('filter').addEventListener('input', e => {
  if (!e.target.matches('[data-q]')) return;
  flt.q = e.target.value;
  updateBadges(); renderList();
});
$('qfBar').onclick = e => {
  const c = e.target.closest('[data-qf]');
  if (!c) return;
  const k = c.dataset.qf;
  flt.quick.has(k) ? flt.quick.delete(k) : flt.quick.add(k);
  updateBadges(); renderQuickBar(); renderList();
};

// Menu Xuất
on('exBtn', 'click', () => { $('exMenu').hidden = !$('exMenu').hidden; });
document.addEventListener('click', e => { if (!e.target.closest('.ex-wrap')) $('exMenu').hidden = true; });
$('exMenu').onclick = async e => {
  const b = e.target.closest('[data-ex]');
  if (!b) return;
  $('exMenu').hidden = true;
  if (b.dataset.ex === 'print') return window.print();
  const data = exportTable();
  if (data.length < 2) return toast('Không có ca nào để xuất');
  if (b.dataset.ex === 'csv') {
    downloadCsv(data);
    toast('Đã tải file CSV (' + (data.length - 1) + ' ca)');
  } else {
    const tsv = data.map(r => r.map(c => String(c ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
    toast((await copyText(tsv)) ? 'Đã sao chép ' + (data.length - 1) + ' ca — dán vào Sheet/Excel' : 'Không sao chép được');
  }
};
// In: luôn in dạng bảng, kể cả khi đang xem dạng thẻ
window.addEventListener('beforeprint', () => { if (scope !== 'year') { $('tWrap').hidden = false; $('tCards').hidden = true; } });
window.addEventListener('afterprint', () => renderList());

on('mPrev', 'click', () => shiftMonth(-1));
on('mNext', 'click', () => shiftMonth(1));
on('mToday', 'click', goToday);
on('mPick', 'change', e => e.target.value && goMonth(e.target.value));
on('yPrev', 'click', () => shiftYear(-1));
on('yNext', 'click', () => shiftYear(1));
on('rFrom', 'change', e => setRange(e.target.value, range.to));
on('rTo', 'change', e => setRange(range.from, e.target.value));
on('rPresets', 'click', e => { const c = e.target.closest('[data-preset]'); if (c) setRange(...presetRange(c.dataset.preset)); });
on('doneChk', 'change', e => toggleDone(e.target.checked));

const openRow = e => {
  if (e.target.closest('a')) return;   // bấm "Mở LMS" không mở form sửa
  const t = e.target.closest('[data-id]');
  if (t) openForm(t.dataset.id);
};
$('tBody').onclick = openRow;
$('tCards').onclick = openRow;
on('yBody', 'click', e => {
  const tr = e.target.closest('tr.row');
  if (tr) { scope = 'month'; localStorage.setItem('gv_scope', scope); goMonth(tr.dataset.m); }
});
on('btnProfile', 'click', () => { renderProfile(); $('profileDlg').showModal(); });
on('pClose', 'click', () => $('profileDlg').close());
$('quickChips').onclick = e => {   // bấm chip → điền sẵn cả form
  const b = e.target.closest('[data-qi]');
  if (!b) return;
  const r = quick[Number(b.dataset.qi)];
  cmbBu.setValue(r.bu);
  cmbShift.setValue(r.shift || '');
  $('fStart').value = r.start || '';
  $('fEnd').value = r.end || '';
  $('fCancelled').checked = false;
  $('fStudents').value = r.students || 0;
  setType(r.type);
};

on('add', 'click', () => openForm());
on('fClose', 'click', () => $('dlg').close());
on('fDel', 'click', delRow);
on('fDup', 'click', dupForm);
on('fRepeat', 'change', onRepeatToggle);
on('fUntil', 'input', updateRepeatUI);
$('fDate').addEventListener('input', () => {   // chưa tự chọn thứ → thứ mặc định đi theo ngày bắt đầu
  if (dowAuto && $('fRepeat').checked && $('fDate').value) {
    repeatDows = new Set([new Date($('fDate').value + 'T00:00').getDay()]);
    renderDows();
  }
});
$('fDows').onclick = e => {
  const b = e.target.closest('.pill');
  if (!b) return;
  const d = Number(b.dataset.d);
  dowAuto = false;
  repeatDows.has(d) ? repeatDows.delete(d) : repeatDows.add(d);
  renderDows();
  updateRepeatUI();
};
$('f').onsubmit = e => { e.preventDefault(); saveForm(); };
$('fTypePills').onclick = e => {
  const b = e.target.closest('.pill');
  if (b) setType(b.dataset.t);
};
on('fMinus', 'click', () => stepStudents(-1));
on('fPlus', 'click', () => stepStudents(1));
on('fCancelled', 'change', () => {
  if ($('fCancelled').checked) $('fStudents').value = 0;
  syncStepper();
  updateSalaryPreview();
});
['fDate', 'fStart', 'fEnd', 'fStudents'].forEach(id => { $(id).oninput = updateSalaryPreview; });

on('cfgSave', 'click', async () => {
  if (!online()) return;
  const c = {};
  document.querySelectorAll('#cfgFields [data-k]').forEach(i => { c[i.dataset.k] = i.value.trim(); });
  try {
    await Api.saveProfile(c);   // chỉ gửi thông tin cá nhân; rank/lịch sử rank lưu riêng ở mục Rank lương
    cfg = { ...cfg, ...c };
    saveCache();
    renderAll();
    toast('Đã lưu thông tin');
  } catch (e) {
    if (e.code !== 'SESSION_EXPIRED') toast('Lỗi: ' + e.message);
  }
});

on('rkApply', 'click', applyRank);
on('rkHist', 'click', async e => {
  const b = e.target.closest('[data-del]');
  if (!b) return;
  const ok = await showConfirm('Xóa mốc rank này? Lương các ca đã lưu không đổi, nhưng ca sửa/thêm sau này sẽ tính theo rank còn lại.', 'Xóa mốc rank');
  if (!ok) return;
  await saveHist(parseHist().filter(x => x.from !== b.dataset.del), 'Đã xóa mốc rank');
});

on('rkReload', 'click', async () => {
  try {
    const d = await Api.catalog();
    ranks = d.ranks || [];
    BUS = d.bus || [];
    shifts = d.shifts || [];
    saveCache();
    renderAll();
    toast('Đã tải lại Rank, Cơ sở & Ca');
  } catch (e) {
    if (e.code !== 'SESSION_EXPIRED') toast('Lỗi: ' + e.message);
  }
});

on('refresh', 'click', () => loadAll().then(() => toast('Đã làm mới dữ liệu')));

on('logout', 'click', async () => {
  const ok = await showConfirm('Bạn chắc chắn muốn đăng xuất?\nDữ liệu cache sẽ bị xóa.', 'Đăng xuất');
  if (!ok) return;
  await Api.logout().catch(() => {});
  sessionStorage.removeItem('gv_sal_ok');
  clearCache();
  showLogin();
});

// Phím tắt: N = thêm ca · T = về hiện tại · ← → = đổi tháng (chỉ khi không gõ chữ / không mở hộp thoại)
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || $('app').hidden || document.querySelector('dialog[open]')) return;
  if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]')) return;
  const k = e.key.toLowerCase();
  if (k === 'n') { e.preventDefault(); openForm(); }
  else if (k === 't') goToday();
  else if (scope === 'month' && e.key === 'ArrowLeft') shiftMonth(-1);
  else if (scope === 'month' && e.key === 'ArrowRight') shiftMonth(1);
});

// ===== Init =====
window.addEventListener('load', async () => {
  const now = new Date();
  year = now.getFullYear();
  month = year + '-' + pad(now.getMonth() + 1);
  const [f, t] = presetRange('thisMonth');
  range = { from: f, to: t };

  try {
    await Api.session(true);   // cookie còn hạn → vào thẳng app & gia hạn thêm 12h
    hideLogin();
    loadAll();
  } catch (e) {
    if (e.code === 'NETWORK' && loadCache()) {   // mất mạng: vào thẳng bằng dữ liệu đã lưu
      hideLogin();
      renderAll();
      setSync('off');
      toast('Đang offline — hiển thị dữ liệu đã lưu');
    } else showLogin(e.code === 'SESSION_EXPIRED' ? '' : e.message);
  }
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
