const APP_NAME = 'Công Lương Giáo Viên';
const CODE_KEY = 'maLms';
const FIELDS = [
  ['maLms', 'Mã giáo viên (LMS)'],
  ['hoTen', 'Họ và tên'],
  ['username', 'Username'],
  ['emailMindx', 'Email (MindX)'],
  ['emailCaNhan', 'Email cá nhân'],
  ['chiNhanh', 'Chi nhánh', 'full'],
  ['khoi', 'Khối'],
  ['viTri', 'Vị trí'],
  ['ngayVao', 'Ngày vào', 'date'],
  ['maHr', 'Mã HR']
];
const PAY = {
  FIXED: { base: 80000, perStudent: 30000, cap: 300000, cancel: 50000 },
  MAKEUP: { moreThan: 3, fullPct: 100, partialPct: 75 }
};
const SEED_FROM = '2000-01-01';
const SAL_IDLE_MS = 2 * 60 * 1000;
const DOW_PILLS = [[1, 'T2'], [2, 'T3'], [3, 'T4'], [4, 'T5'], [5, 'T6'], [6, 'T7'], [0, 'CN']];
const MAX_REPEAT = 120;
const MAX_STUDENTS = 30;
const CACHE_KEY = 'gv_cache_v4';
const QUEUE_KEY = 'gv_queue_v1';
const SAL_OK = 'gv_sal_ok';
const VIEWS = ['table', 'cards', 'cal'];
const KEYS = [
  ['Chung', [['N', 'Thêm ca'], ['T', 'Về hiện tại'], ['← →', 'Tháng / năm trước · sau'], ['1 2 3', 'Tháng · Khoảng ngày · Năm'], ['V', 'Đổi kiểu xem'], ['S', 'Xem / ẩn lương'], ['F', 'Lọc và tìm kiếm'], ['E', 'Xuất dữ liệu'], ['R', 'Làm mới'], ['P', 'Hồ sơ'], ['?', 'Bảng phím tắt']]],
  ['Ca đã chọn', [['A', 'Chọn tất cả'], ['C', 'Check / bỏ check'], ['D', 'Nhân đôi'], ['Del', 'Xóa'], ['Esc', 'Bỏ chọn']]],
  ['Khi thêm ca', [['Ctrl + Enter', 'Lưu ca'], ['Esc', 'Đóng']]]
];
const QF = [['uncheck', 'ca chưa check'], ['nolms', 'ca thiếu link LMS'], ['zero', 'ca lương = 0'], ['clash', 'ca trùng giờ'], ['cancel', 'ca đã cancel']];
const COLS_KEY = 'gv_cols';
const HEAT_KEY = 'gv_heat';

const on = (id, ev, fn) => { $(id)['on' + ev] = fn; };
const stOf = (s, e) => {
  if (!s || !e) return 0;
  const [a, b] = s.split(':').map(Number);
  const [c, d] = e.split(':').map(Number);
  return Math.max(0, ((c * 60 + d) - (a * 60 + b)) / 60);
};
const fmtSt = n => n.toFixed(2).replace('.', ',');
const money = n => (n || 0).toLocaleString('vi-VN') + ' đ';
const hue = t => [...String(t || '')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const safeUrl = u => (/^https?:\/\//i.test(u || '') ? u : '');
const today = () => ymd(new Date());
const ymOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1);
const newId = () => 'c' + [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 7);
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const byDateAsc = (a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || '');
const byDateDesc = (a, b) => b.date.localeCompare(a.date) || (a.start || '').localeCompare(b.start || '');

let rows = [], ranks = [], cfg = {}, BUS = [], TYPES = [], shifts = [];
let scope = localStorage.getItem('gv_scope') || 'month';
let view = VIEWS.includes(localStorage.getItem('gv_view')) ? localStorage.getItem('gv_view') : (innerWidth < 700 ? 'cards' : 'table');
let lastListView = view !== 'cal' ? view : (innerWidth < 700 ? 'cards' : 'table');
let editId = null, formType = '', showSal = false, fopen = false;
let year = new Date().getFullYear(), month = ymOf(new Date()), range = { from: '', to: '' };
let repeatDows = new Set(), dowAuto = true, quick = [], queue = [], flushing = false;
const flt = { types: new Set(), bus: new Set(), quick: new Set(), q: '' };
const sel = new Set();
const cols = { code: false, pct: false, hv: false };
try { Object.assign(cols, JSON.parse(localStorage.getItem(COLS_KEY) || '{}')); } catch {}
let heat = ['count', 'sal', 'off'].includes(localStorage.getItem(HEAT_KEY)) ? localStorage.getItem(HEAT_KEY) : 'count';
function applyCols() {
  Object.keys(cols).forEach(k => {
    $('tWrap').classList.toggle('hc-' + k, !cols[k]);
    const i = document.querySelector('#colMenu [data-col="' + k + '"]');
    if (i) i.checked = !!cols[k];
  });
}
applyCols();
const hiding = new Set();
const upOpen = new Set();
let upInit = false;

const findRow = id => rows.find(r => r.id === id);
const yearOf = r => Number(r.date.slice(0, 4));

const cmbBu = Combo($('fBu'), { placeholder: 'Chọn cơ sở', searchable: true });
const cmbShift = ShiftPills($('fShift'), () => onShiftChange());
const cmbRank = Combo($('cfgRank'), { placeholder: 'Chọn rank', searchable: true });
const pkDate = Pick($('fDate'), { mode: 'date' });
const pkStart = Pick($('fStart'), { mode: 'time' });
const pkEnd = Pick($('fEnd'), { mode: 'time' });
const pkUntil = Pick($('fUntil'), { mode: 'date', clearable: true });
const pkDup = Pick($('dupFrom'), { mode: 'date' });
const pkMonth = Pick($('mPick'), { mode: 'month' });
const pkFrom = Pick($('rFrom'), { mode: 'date' });
const pkTo = Pick($('rTo'), { mode: 'date' });
const pkRk = Pick($('rkFrom'), { mode: 'date' });

function ShiftPills(el, onChange) {
  let opts = [], val = '', shown = [];
  el.classList.add('pills');
  const paint = () => {
    shown = val && !opts.some(o => o.value === val) ? [...opts, { value: val, label: val }] : opts;
    el.innerHTML = shown.length
      ? shown.map((o, i) => `<button type="button" class="pill${o.value === val ? ' on' : ''}" data-i="${i}" aria-pressed="${o.value === val}">${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</button>`).join('')
      : '<em class="dash">Chưa có ca nào trong bảng</em>';
  };
  el.onclick = e => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    const o = shown[Number(b.dataset.i)];
    if (!o) return;
    val = val === o.value ? '' : o.value;
    paint();
    onChange(val);
  };
  paint();
  return {
    setOptions(o) { opts = o.filter(x => x.value !== ''); paint(); },
    setValue(v) { val = v == null ? '' : v; paint(); },
    getValue: () => val
  };
}

function saveCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ rows, ranks, cfg, BUS, shifts, savedAt: Date.now() }));
  } catch {}
}

function loadCache() {
  try {
    const d = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (!d) return false;
    rows = d.rows || [];
    ranks = d.ranks || [];
    cfg = d.cfg || {};
    BUS = d.BUS || [];
    shifts = d.shifts || [];
    return true;
  } catch {
    return false;
  }
}

const clearCache = () => localStorage.removeItem(CACHE_KEY);
['gv_pin', 'gv_pin_expire', 'gv_cache_v1', 'gv_cache_v2', 'gv_cache_v3', 'gv_year', 'gv_month'].forEach(k => localStorage.removeItem(k));

function loadQueue() {
  try {
    queue = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]') || [];
  } catch {
    queue = [];
  }
}
const saveQueue = () => {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {}
  setSync($('sync').dataset.s);
};
function enqueue(op) {
  queue.push(op);
  saveQueue();
}

function setSync(st) {
  const e = $('sync');
  e.dataset.s = st;
  const n = queue.length;
  e.title = n ? 'Chờ đồng bộ ' + n + ' thay đổi' : { ok: 'Đã đồng bộ', busy: 'Đang đồng bộ...', off: 'Đang offline', err: 'Chưa đồng bộ được' }[st];
  e.classList.toggle('pending', n > 0);
}

async function flush() {
  if (flushing || !queue.length || !navigator.onLine || $('app').hidden) return;
  flushing = true;
  setSync('busy');
  let sent = false;
  try {
    while (queue.length) {
      const op = queue[0];
      if (op.k === 'save') await Api.saveShifts(op.rows);
      else await Api.deleteShifts(op.ids);
      queue.shift();
      saveQueue();
      sent = true;
    }
  } catch (e) {
    if (e.code === 'NETWORK') setSync('off');
    else if (e.code !== 'SESSION_EXPIRED') {
      queue.shift();
      saveQueue();
      toast('Lỗi đồng bộ: ' + e.message);
      setSync('err');
    }
    flushing = false;
    return;
  }
  flushing = false;
  if (sent) await pull();
  setSync('ok');
}

Api.onExpired(msg => showLogin(msg || 'Phiên đăng nhập đã hết hạn'));

let lastPing = 0;
function ping() {
  if ($('app').hidden || Date.now() - lastPing < 60000) return;
  lastPing = Date.now();
  Api.session().catch(() => {});
}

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
  let r = h[0].rank;
  for (const x of h) {
    if (x.from <= date) r = x.rank;
    else break;
  }
  return r;
}
function rankAt(date) {
  const h = parseHist();
  return h.length ? rankIn(h, date) : (cfg.rank || '');
}

const isMakeupFull = r => (Number(r.students) || 0) > PAY.MAKEUP.moreThan;
const pctOf = r => (r.type === 'MAKEUP' ? (isMakeupFull(r) ? PAY.MAKEUP.fullPct : PAY.MAKEUP.partialPct) : (r.pct === '' || r.pct == null ? '' : r.pct));

function calcSalary(r) {
  const hours = stOf(r.start, r.end);
  const students = Number(r.students) || 0;
  if (r.type === 'FIXED') {
    if (r.cancel) return PAY.FIXED.cancel;
    return Math.min(PAY.FIXED.base + students * PAY.FIXED.perStudent, PAY.FIXED.cap);
  }
  const k = ranks.find(x => x.rank === rankAt(r.date) && x.type === r.type);
  if (!k) return 0;
  if (r.type === 'MAKEUP') return Math.round(k.rate * hours * (pctOf(r) / 100));
  if (k.usePct) return Math.round(k.rate * hours * ((r.pct || 100) / 100));
  return Math.round(k.rate * hours);
}

function salaryFor(r, old) {
  const same = old && old.salary > 0 && r.type !== 'FIXED' &&
    ['date', 'type', 'start', 'end'].every(k => String(old[k] ?? '') === String(r[k] ?? '')) &&
    (Number(old.students) || 0) === (Number(r.students) || 0) && !!old.cancel === !!r.cancel;
  return same ? old.salary : calcSalary(r);
}

const MASK = '8.888.888 đ';
const mny = n => (showSal ? money(n) : MASK);

async function pull() {
  setSync('busy');
  try {
    const d = await Api.bootstrap('');
    if (!queue.length) rows = (d.rows || []).filter(r => !hiding.has(r.id));
    ranks = d.ranks || [];
    cfg = d.cfg || {};
    BUS = d.bus || [];
    shifts = d.shifts || [];
    const stale = queue.length ? [] : rows.filter(r => r.type === 'FIXED' && r.salary !== calcSalary(r));
    stale.forEach(r => { r.salary = calcSalary(r); });
    chunk(stale, 100).forEach(c => enqueue({ k: 'save', rows: c.map(wire) }));
    saveCache();
    renderAll();
    setSync(queue.length ? 'off' : 'ok');
    if (stale.length) flush();
    return true;
  } catch (e) {
    if (e.code !== 'SESSION_EXPIRED') setSync(navigator.onLine ? 'err' : 'off');
    throw e;
  }
}

async function loadAll() {
  if (!rows.length && loadCache()) renderAll();
  try {
    await flush();
    if (!queue.length) await pull();
  } catch (e) {
    if (e.code !== 'SESSION_EXPIRED') toast((rows.length ? 'Đang hiển thị dữ liệu đã lưu — ' : 'Lỗi tải dữ liệu: ') + e.message);
  }
}

const wire = r => ({ id: r.id, date: r.date, type: r.type, bu: r.bu, shift: r.shift, start: r.start, end: r.end, salary: r.salary, link: r.link, pct: r.pct, note: r.note, students: r.students, cancel: !!r.cancel, check: !!r.check });

function putLocal(list) {
  list.forEach(r => {
    const i = rows.findIndex(x => x.id === r.id);
    if (i >= 0) rows[i] = r;
    else rows.push(r);
  });
}
function dropLocal(ids) {
  rows = rows.filter(r => !ids.includes(r.id));
  ids.forEach(id => sel.delete(id));
}

function commitRows(list, msg) {
  putLocal(list);
  chunk(list, 100).forEach(c => enqueue({ k: 'save', rows: c.map(wire) }));
  saveCache();
  renderAll();
  if (msg) toast(msg);
  flush();
}

function setChecked(ids, value) {
  const list = ids.map(findRow).filter(Boolean).map(r => ({ ...r, check: value }));
  if (list.length) commitRows(list);
}

function deleteRows(list) {
  if (!list.length) return;
  const ids = list.map(r => r.id);
  ids.forEach(id => hiding.add(id));
  dropLocal(ids);
  saveCache();
  renderAll();
  toast(list.length > 1 ? 'Đã xóa ' + list.length + ' ca' : 'Đã xóa ca', {
    label: 'Hoàn tác',
    ms: 5000,
    onAction: () => {
      ids.forEach(id => hiding.delete(id));
      putLocal(list);
      saveCache();
      renderAll();
    },
    onEnd: () => {
      ids.forEach(id => hiding.delete(id));
      chunk(ids, 100).forEach(c => enqueue({ k: 'remove', ids: c }));
      flush();
    }
  });
}

const scopeRows = () => rows.filter(r => (scope === 'month' ? r.date.startsWith(month) : scope === 'year' ? r.date.startsWith(String(year)) : r.date >= range.from && r.date <= range.to));
const baseRows = () => scopeRows().filter(r => r.date <= today());
const filterCount = () => flt.types.size + flt.bus.size + flt.quick.size + (flt.q.trim() ? 1 : 0);

function clashIds(list) {
  const byDay = {}, out = new Set();
  list.forEach(r => {
    if (!r.cancel && r.start && r.end) (byDay[r.date] = byDay[r.date] || []).push(r);
  });
  Object.values(byDay).forEach(g => {
    for (let i = 0; i < g.length; i++) {
      for (let j = i + 1; j < g.length; j++) {
        if (g[i].start < g[j].end && g[j].start < g[i].end) {
          out.add(g[i].id);
          out.add(g[j].id);
        }
      }
    }
  });
  return out;
}

function qfTests(list) {
  const cl = clashIds(list);
  return {
    uncheck: r => !r.check,
    nolms: r => !r.cancel && !safeUrl(r.link),
    cancel: r => !!r.cancel,
    zero: r => !r.salary,
    clash: r => cl.has(r.id)
  };
}

function basicOk(r) {
  const q = flt.q.trim().toLowerCase();
  return (!flt.types.size || flt.types.has(r.type)) &&
    (!flt.bus.size || flt.bus.has(r.bu)) &&
    (!q || [r.id, r.note, r.link, r.shift, r.bu, r.type].some(v => String(v || '').toLowerCase().includes(q)));
}

function applyFilter(list) {
  const t = flt.quick.size ? qfTests(list) : null;
  return list.filter(r => basicOk(r) && (!t || [...flt.quick].every(k => t[k](r))));
}

const visibleList = () => applyFilter(baseRows()).sort(byDateDesc);
const upcomingList = () => rows.filter(r => r.date > today() && basicOk(r)).sort(byDateAsc);

function updateBadges() {
  const n = filterCount(), b = $('fBtn'), bd = b.querySelector('.badge');
  b.setAttribute('aria-pressed', fopen);
  bd.hidden = !n;
  bd.textContent = n;
}

function renderQuickBar() {
  const box = $('qfBar');
  box.hidden = scope === 'year' || view === 'cal';
  if (box.hidden) return;
  const base = baseRows(), t = qfTests(base);
  const items = QF.map(([k, l]) => ({ k, l, n: base.filter(t[k]).length })).filter(x => x.n || flt.quick.has(x.k));
  if (!items.length) {
    box.innerHTML = '';
    box.hidden = true;
    return;
  }
  box.innerHTML = '<div class="todo"><span class="todo-ico" aria-hidden="true">!</span><div class="todo-items" role="group" aria-label="Cần xử lý">'
    + items.map(x => `<button type="button" class="todo-b${x.k === 'cancel' ? ' muted' : ''}" data-qf="${x.k}" aria-pressed="${flt.quick.has(x.k)}">${x.n} ${x.l}</button>`).join('<span class="todo-sep">·</span>')
    + '</div>' + (flt.quick.size ? '<button type="button" class="todo-clear" data-qclear>Bỏ lọc</button>' : '') + '</div>';
}

function renderFilter() {
  const box = $('filter');
  box.hidden = !fopen;
  if (!fopen) return;
  const base = scopeRows();
  const types = [...new Set(base.map(r => r.type).filter(Boolean))];
  const bus = [...new Set(base.map(r => r.bu).filter(Boolean))];
  const chip = (k, v, set) => `<button type="button" class="chip" data-k="${k}" data-v="${esc(v)}" aria-pressed="${set.has(v)}">${esc(v)} (${base.filter(r => (k === 't' ? r.type : r.bu) === v).length})</button>`;
  const typing = document.activeElement && document.activeElement.matches && document.activeElement.matches('[data-q]');
  if (typing) return;
  box.innerHTML = `
    <input data-q type="search" placeholder="Tìm theo code, ghi chú, link, shift..." value="${esc(flt.q)}">
    <div class="f-group"><span>Loại trực</span><div class="chips">${types.map(t => chip('t', t, flt.types)).join('') || '<em class="dash">—</em>'}</div></div>
    <div class="f-group"><span>Cơ sở</span><div class="chips">${bus.map(b => chip('b', b, flt.bus)).join('') || '<em class="dash">—</em>'}</div></div>
    <div class="f-foot"><button type="button" class="btn-sm" data-clear>Xóa lọc</button></div>`;
}

function renderHeader() {
  $('hName').textContent = APP_NAME;
  $('hSub').textContent = [cfg[CODE_KEY], cfg.hoTen].filter(Boolean).join(' - ');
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
  $('yearCtl').hidden = $('yearBox').hidden = scope !== 'year';
  pkMonth.setValue(month);
  $('yLbl').textContent = year;
  if (scope === 'range') {
    pkFrom.setValue(range.from);
    pkTo.setValue(range.to);
    document.querySelectorAll('#rPresets .chip').forEach(c => {
      const [f, t] = presetRange(c.dataset.preset);
      c.setAttribute('aria-pressed', f === range.from && t === range.to);
    });
  }
  $('tTitle').textContent = scope === 'month' ? 'RECHECK CÔNG GV THÁNG ' + Number(month.slice(5))
    : scope === 'year' ? 'Tổng hợp năm ' + year : 'Công từ ' + fmtFull(range.from) + ' đến ' + fmtFull(range.to);
  const sb = $('salBtn');
  sb.setAttribute('aria-pressed', showSal);
  sb.setAttribute('aria-label', showSal ? 'Ẩn lương' : 'Xem lương');
  sb.title = (showSal ? 'Ẩn lương' : 'Xem lương') + ' (S)';
}

const ck = (attr, on, cls = '') => `<label class="ck ${cls}"><input type="checkbox" ${attr} ${on ? 'checked' : ''}><i></i></label>`;

function rowTr(r) {
  const url = safeUrl(r.link);
  const exp = calcSalary(r);
  const warn = exp && exp !== r.salary
    ? `<span class="warn" title="${esc(showSal ? 'Lương đã lưu ' + money(r.salary) + ' · theo rank ' + rankAt(r.date) + ': ' + money(exp) : 'Lương đã lưu khác đơn giá theo rank')}">!</span>` : '';
  const pc = r.pct === '' || r.pct == null ? '' : r.pct + '%';
  return `
    <tr class="row${r.cancel ? ' is-cancel' : ''}${sel.has(r.id) ? ' picked' : ''}" data-id="${esc(r.id)}" style="--th:${hue(r.type)}">
      <td class="c-sel">${ck('data-sel', sel.has(r.id))}</td>
      <td class="col-code"><span class="code">${esc(r.id)}</span></td>
      <td class="nw">${fmtDate(r.date)}</td>
      <td class="nw"><span class="tag" style="--th:${hue(r.type)}">${esc(r.type)}</span></td>
      <td>${esc(r.bu)}</td>
      <td class="nw">${esc(r.shift) || '<span class="dash">—</span>'}</td>
      <td class="nw">${r.start || r.end ? esc(r.start) + ' - ' + esc(r.end) : '<span class="dash">—</span>'}</td>
      <td class="n nw sal">${mny(r.salary)}${warn}</td>
      <td>${url ? `<a class="link-btn" href="${esc(url)}" target="_blank" rel="noopener">LMS ↗</a>` : '<span class="dash">—</span>'}</td>
      <td class="n col-pct">${pc || '<span class="dash">—</span>'}</td>
      <td class="note" title="${esc(r.note)}">${esc(r.note)}</td>
      <td class="n col-hv">${r.students ? r.students : '<span class="dash">—</span>'}</td>
      <td class="nw">${r.cancel ? '<span class="tag cancel">CANCEL</span>' : '<span class="dash">—</span>'}</td>
      <td class="c-chk">${ck('data-chk', r.check, 'ok')}</td>
    </tr>`;
}

function rowCard(r) {
  const url = safeUrl(r.link);
  const shiftTxt = r.shift && r.shift.replace(/\s/g, '') !== (r.start || '') + '-' + (r.end || '') ? r.shift : '';
  return `
    <div class="rcard${r.cancel ? ' is-cancel' : ''}${sel.has(r.id) ? ' picked' : ''}" data-id="${esc(r.id)}" style="--th:${hue(r.type)}">
      <div class="rcard-top"><span class="rcard-l">${ck('data-sel', sel.has(r.id))}${r.start || r.end ? esc(r.start) + ' – ' + esc(r.end) : '—'}</span><span class="rcard-sal sal">${mny(r.salary)}</span></div>
      <div class="rcard-mid"><span class="tag" style="--th:${hue(r.type)}">${esc(r.type)}</span>${r.cancel ? '<span class="tag cancel">CANCEL</span>' : ''}<span>${esc(r.bu)}</span>${shiftTxt ? '<span>· ' + esc(shiftTxt) + '</span>' : ''}${r.students ? `<span>· ${r.students} HV</span>` : ''}</div>
      <div class="rcard-mid rcard-foot">${url ? `<a class="link-btn" href="${esc(url)}" target="_blank" rel="noopener">Mở LMS ↗</a>` : '<span class="nolms">● Chưa có link LMS</span>'}<span class="grow"></span>${ck('data-chk', r.check, 'ok')}</div>
      ${r.note ? `<div class="rcard-note">${esc(r.note)}</div>` : ''}
    </div>`;
}

function renderCal() {
  const [y, m] = month.split('-').map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const days = new Date(y, m, 0).getDate();
  const total = Math.ceil((lead + days) / 7) * 7;
  const by = {};
  applyFilter(rows.filter(r => r.date.startsWith(month))).forEach(r => (by[r.date] = by[r.date] || []).push(r));
  Object.values(by).forEach(a => a.sort(byDateAsc));
  const mode = heat === 'sal' && !showSal ? 'count' : heat;
  const hval = a => (mode === 'off' ? 0 : mode === 'sal' ? a.reduce((s, r) => s + (r.salary || 0), 0) : a.length);
  const hmax = Math.max(0, ...Object.values(by).map(hval));
  const t = today();
  const seg = [['count', 'Số ca'], ['sal', 'Lương'], ['off', 'Tắt']]
    .map(([k, l]) => `<button type="button" data-heat="${k}" class="${mode === k ? 'on' : ''}"${k === 'sal' && !showSal ? ' disabled title="Bật xem lương để dùng"' : ''}>${l}</button>`).join('');
  let h = `<div class="cal-tools"><span>Tô màu theo</span><div class="seg">${seg}</div></div>`
    + '<div class="cal-head">' + WD.map(x => `<span>${x}</span>`).join('') + '<span>Giờ</span></div><div class="cal-grid">';
  let wk = 0;
  for (let i = 0; i < total; i++) {
    const d = i - lead + 1;
    if (d < 1 || d > days) h += '<div class="cal-cell off"></div>';
    else {
      const iso = month + '-' + pad(d), a = by[iso] || [];
      const hv = hval(a), heated = hv > 0 && hmax > 0;
      wk += a.reduce((s, r) => s + stOf(r.start, r.end), 0);
      h += `<div class="cal-cell${iso === t ? ' today' : ''}${iso > t ? ' fut' : ''}${heated ? ' heat' : ''}" data-date="${iso}"${heated ? ` style="--heat:${(0.2 + 0.8 * hv / hmax).toFixed(2)}"` : ''}><div class="cal-d"><span>${d}</span>${a.length ? `<em>${a.length}</em>` : ''}</div>`
        + a.slice(0, 4).map(r => `<button type="button" class="cal-chip${r.cancel ? ' is-cancel' : ''}" data-id="${esc(r.id)}" style="--th:${hue(r.type)}"><b>${esc(r.start)}</b><span>${esc(r.type)}${r.bu ? ' · ' + esc(r.bu) : ''}</span>${r.note ? `<small>${esc(r.note)}</small>` : ''}</button>`).join('')
        + (a.length > 4 ? `<span class="cal-more">+${a.length - 4} ca</span>` : '') + '</div>';
    }
    if (i % 7 === 6) {
      h += `<div class="cal-wk">${wk ? `<b>${fmtSt(wk)}</b><small>giờ</small>` : ''}</div>`;
      wk = 0;
    }
  }
  $('calBox').innerHTML = h + '</div>';
}

const prevMonthKey = () => {
  const [y, m] = month.split('-').map(Number);
  return ymOf(new Date(y, m - 2, 1));
};

function nthWeekdayIn(iso, ym) {
  const d = parseYmd(iso), [y, m] = ym.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const day = 1 + (d.getDay() - first.getDay() + 7) % 7 + Math.floor((d.getDate() - 1) / 7) * 7;
  return day <= new Date(y, m, 0).getDate() ? ym + '-' + pad(day) : '';
}

function prevMonthPlan() {
  const prev = prevMonthKey();
  return rows.filter(r => r.date.startsWith(prev)).map(r => ({ r, date: nthWeekdayIn(r.date, month) })).filter(x => x.date);
}

function emptyHtml() {
  if (filterCount()) return 'Không có ca nào khớp bộ lọc';
  if (scope !== 'month' || scopeRows().length) return 'Chưa có ca nào trong phạm vi này';
  const plan = prevMonthPlan();
  return `<b>${monthLabel(month)} chưa có ca nào</b><p>Bắt đầu ghi công cho tháng này.</p><div class="empty-act"><button type="button" class="btn primary" data-empty="add">+ Thêm ca đầu tiên</button>${plan.length ? `<button type="button" class="btn" data-empty="dup">⧉ Nhân đôi ${plan.length} ca từ ${monthLabel(prevMonthKey()).toLowerCase()}</button>` : ''}</div>`;
}

async function copyPrevMonth() {
  const plan = prevMonthPlan();
  if (!plan.length) return;
  if (!(await showConfirm('Nhân đôi ' + plan.length + ' ca từ ' + monthLabel(prevMonthKey()).toLowerCase() + ' sang ' + monthLabel(month).toLowerCase() + '? Ca giữ nguyên thứ trong tuần và giờ, chưa check.', 'Nhân đôi từ tháng trước'))) return;
  const out = plan.map(({ r, date }) => {
    const n = { ...r, id: newId(), date, cancel: false, check: false };
    n.pct = pctOf(n);
    n.salary = calcSalary(n);
    return n;
  });
  commitRows(out, 'Đã nhân đôi ' + out.length + ' ca');
}

function renderList() {
  const list = visibleList();
  const st = list.reduce((s, r) => s + stOf(r.start, r.end), 0);
  const sal = list.reduce((s, r) => s + (r.salary || 0), 0);
  const v = view === 'cal' && scope !== 'month' ? 'table' : view;

  $('tBody').innerHTML = list.map(rowTr).join('');
  const byDay = {};
  list.forEach(r => (byDay[r.date] = byDay[r.date] || []).push(r));
  const t = today();
  $('tCards').innerHTML = Object.keys(byDay).map(d => `
    <div class="day-grp"><div class="day-head"><b>${fmtDate(d)}${d === t ? ' <span class="tag">Hôm nay</span>' : ''}</b><span>${byDay[d].length} ca · <span class="salv">${mny(byDay[d].reduce((s, r) => s + (r.salary || 0), 0))}</span></span></div>
    <div class="day-items">${byDay[d].map(rowCard).join('')}</div></div>`).join('');
  $('tFoot').innerHTML = `<tr><td colspan="${6 + (cols.code ? 1 : 0)}"><strong>Tổng (${list.length} ca · ${fmtSt(st)} giờ)</strong></td><td class="n nw sal"><strong>${mny(sal)}</strong></td><td colspan="${4 + (cols.pct ? 1 : 0) + (cols.hv ? 1 : 0)}"></td></tr>`;
  $('tWrap').hidden = v !== 'table' || !list.length;
  $('colWrap').hidden = v !== 'table';
  $('tCards').hidden = v !== 'cards' || !list.length;
  $('calBox').hidden = v !== 'cal';
  if (v === 'cal') renderCal();
  $('tEmpty').hidden = v === 'cal' || list.length > 0;
  $('tEmpty').innerHTML = $('tEmpty').hidden ? '' : emptyHtml();
  $('sCa').textContent = list.length;
  $('sSt').textContent = fmtSt(st);
  $('sSal').textContent = mny(sal);
  const nChk = list.filter(r => r.check).length;
  $('sChk').textContent = nChk + '/' + list.length;
  $('sChkBar').style.width = (list.length ? (nChk / list.length) * 100 : 0) + '%';
  $('sChkBar').parentElement.classList.toggle('full', list.length > 0 && nChk === list.length);
  syncSelHead(list);
}

function renderUpcoming() {
  const up = upcomingList();
  const box = $('upBox');
  const show = view !== 'cal' && up.length > 0;
  box.hidden = !show;
  $('split').classList.toggle('solo', !show);
  if (!show) return;
  $('upCount').textContent = up.length + ' ca';
  const groups = {};
  up.forEach(r => (groups[r.date.slice(0, 7)] = groups[r.date.slice(0, 7)] || []).push(r));
  const keys = Object.keys(groups);
  if (!upInit) {
    upOpen.add(keys[0]);
    upInit = true;
  }
  $('upList').innerHTML = keys.map(k => `
    <details class="up-m" data-k="${k}"${upOpen.has(k) ? ' open' : ''}>
      <summary><span>${monthLabel(k)}</span><em>${groups[k].length} ca</em></summary>
      <div class="up-items">${groups[k].map(r => `
        <div class="up-it${r.cancel ? ' is-cancel' : ''}${sel.has(r.id) ? ' picked' : ''}" data-id="${esc(r.id)}" style="--th:${hue(r.type)}">
          ${ck('data-sel', sel.has(r.id))}
          <div class="up-d"><b>${r.date.slice(8)}/${r.date.slice(5, 7)}</b><small>${DAYS[parseYmd(r.date).getDay()]}</small></div>
          <div class="up-b"><div class="up-t"><span class="tag" style="--th:${hue(r.type)}">${esc(r.type)}</span><span>${esc(r.bu)}</span><span>${r.start || r.end ? esc(r.start) + '-' + esc(r.end) : ''}</span></div>${r.note ? `<div class="up-n">${esc(r.note)}</div>` : ''}</div>
        </div>`).join('')}
      </div>
    </details>`).join('');
}

function renderYear() {
  const t = today(), nowKey = ymOf(new Date());
  const yr = rows.filter(r => r.date.startsWith(String(year)) && r.date <= t);
  const ms = Array.from({ length: 12 }, (_, i) => {
    const key = year + '-' + pad(i + 1);
    const l = yr.filter(r => r.date.startsWith(key));
    return { key, i: i + 1, ca: l.length, chk: l.filter(r => r.check).length, st: l.reduce((s, r) => s + stOf(r.start, r.end), 0), sal: l.reduce((s, r) => s + (r.salary || 0), 0) };
  });
  // Khi ẩn lương: vẽ theo số giờ để hình dạng biểu đồ không làm lộ lương
  const val = x => (showSal ? x.sal : x.st);
  const max = Math.max(0, ...ms.map(val));
  const total = ms.reduce((s, x) => s + val(x), 0);
  const short = v => (!v ? '' : showSal ? (v / 1e6).toFixed(1).replace('.', ',') + 'tr' : String(Math.round(v * 10) / 10).replace('.', ',') + 'h');
  $('ycTitle').textContent = (showSal ? 'Lương theo tháng · ' : 'Giờ trực theo tháng · ') + year;
  $('ycTotal').textContent = showSal ? money(total) : fmtSt(total) + ' giờ';
  $('ycHint').hidden = showSal;
  $('ycPlot').innerHTML = ms.map(x => {
    const v = val(x);
    const tip = 'Tháng ' + x.i + ': ' + x.ca + ' ca · ' + fmtSt(x.st) + ' giờ' + (showSal ? ' · ' + money(x.sal) : '');
    return `<button type="button" class="yc-col${x.key === month ? ' cur' : ''}${x.key === nowKey ? ' now' : ''}${x.key > nowKey ? ' fut' : ''}" data-m="${x.key}" title="${esc(tip)}" aria-label="${esc(tip)}">`
      + `<span class="yc-val">${short(v)}</span><span class="yc-bar"><i style="height:${max ? (v / max * 100).toFixed(1) : 0}%${v ? ';min-height:3px' : ''}"></i></span>`
      + `<span class="yc-m">T${x.i}</span><span class="yc-s${x.ca && x.chk < x.ca ? ' todo' : ''}">${x.ca ? x.chk + '/' + x.ca : ''}</span></button>`;
  }).join('');
}

function renderSel() {
  const n = sel.size;
  $('selBar').hidden = !n;
  $('selN').textContent = n;
  const list = [...sel].map(findRow).filter(Boolean);
  $('selChk').textContent = list.length && list.every(r => r.check) ? 'Bỏ check' : 'Check';
}

function syncSelHead(list = visibleList()) {
  const h = $('selAll');
  const n = list.filter(r => sel.has(r.id)).length;
  h.checked = n > 0 && n === list.length;
  h.indeterminate = n > 0 && n < list.length;
}

function renderProfile() {
  const t = today();
  const now = rankAt(t);
  const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest('#cfgFields');
  if (!typing) {
    $('cfgFields').innerHTML = FIELDS.map(([k, l, t2]) => t2 === 'date'
      ? `<div class="field"><span class="flabel">${l}</span><div data-k="${k}" data-pick></div></div>`
      : `<label${t2 === 'full' ? ' class="full"' : ''}>${l}<input data-k="${k}" type="text" value="${esc(cfg[k] || '')}"></label>`).join('');
    document.querySelectorAll('#cfgFields [data-pick]').forEach(d => Pick(d, { mode: 'date', clearable: true }).setValue(cfg[d.dataset.k] || ''));
  }
  cmbRank.setOptions([...new Set(ranks.map(r => r.rank))].map(n => ({ value: n, label: n })));
  if (!cmbRank.getValue() && now) cmbRank.setValue(now);
  if (!pkRk.getValue()) pkRk.setValue(t);
  $('rkNow').textContent = now || 'Chưa chọn';

  const h = parseHist();
  $('rkHist').innerHTML = h.length
    ? `<thead><tr><th>Hiệu lực từ</th><th>Rank</th><th></th><th></th></tr></thead>
       <tbody>${[...h].reverse().map(x => `
         <tr>
           <td>${x.from <= SEED_FROM ? 'Trước đó' : fmtFull(x.from)}</td>
           <td><span class="tag">${esc(x.rank)}</span></td>
           <td>${x.from === (h.filter(y => y.from <= t).pop() || h[0]).from ? '<span class="tag cancel">Hiện tại</span>' : ''}</td>
           <td class="n"><button class="btn-sm" type="button" data-del="${esc(x.from)}">Xóa</button></td>
         </tr>`).join('')}</tbody>`
    : '<tbody><tr><td class="empty" style="box-shadow:none">Chưa có lịch sử rank</td></tr></tbody>';

  const mine = now ? ranks.filter(r => r.rank === now) : [];
  $('rkPriceTitle').textContent = now ? 'Đơn giá — Rank ' + now : 'Đơn giá theo rank';
  $('rkTable').innerHTML = mine.length
    ? `<thead><tr><th>Phân loại</th><th class="n">Đơn giá / giờ</th><th>Dùng %</th></tr></thead>
       <tbody>${mine.map(r => `
         <tr><td>${esc(r.type)}</td><td class="n">${money(r.rate)}${r.flat ? ' / ca' : ''}</td><td>${r.usePct ? 'Có' : 'Không'}</td></tr>`).join('')}</tbody>`
    : `<tbody><tr><td class="empty" style="box-shadow:none">${now ? 'Rank này chưa có đơn giá' : 'Chọn rank rồi áp dụng để xem đơn giá'}</td></tr></tbody>`;
}

function syncTypes() {
  TYPES = [...new Set([...ranks.map(r => r.type), ...rows.map(r => r.type)].filter(Boolean))];
  renderPills();
}

function renderPills() {
  $('fTypePills').innerHTML = TYPES.map(t => `<button type="button" class="pill ${t === formType ? 'on' : ''}" data-t="${esc(t)}">${esc(t)}</button>`).join('');
}

function setType(t) {
  formType = t;
  renderPills();
  toggleTypeFields();
}

function syncBus() {
  const known = new Set(BUS.map(b => b.bu));
  const extra = [...new Set(rows.map(r => r.bu).filter(Boolean))].filter(b => !known.has(b));
  cmbBu.setOptions([...BUS.map(b => ({ value: b.bu, label: b.bu, sub: b.name })), ...extra.map(b => ({ value: b, label: b }))]);
}

function syncShifts() {
  cmbShift.setOptions([{ value: '', label: '— Không chọn —' }, ...(shifts || []).map(s => ({ value: s.shift, label: s.shift, sub: s.time && s.time !== s.shift ? s.time : '' }))]);
}

function onShiftChange() {
  const found = (shifts || []).find(s => s.shift === cmbShift.getValue());
  if (!found || !found.time) return updateSalaryPreview();
  const parts = found.time.split(/\s*[-–]\s*/);
  if (parts.length >= 2) {
    pkStart.setValue(parts[0].trim());
    pkEnd.setValue(parts[1].trim());
  }
  updateSalaryPreview();
}

function renderAll() {
  [...sel].forEach(id => { if (!findRow(id)) sel.delete(id); });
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
  renderUpcoming();
  renderSel();
  if (scope === 'year') renderYear();
  renderNav();
  if ($('profileDlg').open) renderProfile();
}

function readForm() {
  const type = formType;
  const cancel = type === 'FIXED' && $('fCancelled').checked;
  const old = editId ? findRow(editId) : null;
  const r = {
    id: editId || '',
    date: pkDate.getValue(),
    type,
    bu: cmbBu.getValue(),
    shift: cmbShift.getValue(),
    start: pkStart.getValue(),
    end: pkEnd.getValue(),
    cancel,
    students: cancel ? 0 : Number($('fStudents').value) || 0,
    link: $('fLink').value.trim(),
    note: $('fNote').value.trim(),
    check: old ? !!old.check : false,
    pct: old ? old.pct : '',
    salary: 0
  };
  r.pct = pctOf(r);
  return r;
}

function toggleTypeFields() {
  $('cancelWrap').style.display = formType === 'FIXED' ? 'inline-flex' : 'none';
  if (formType !== 'FIXED') $('fCancelled').checked = false;
  syncStepper();
  updateSalaryPreview();
}

function syncStepper() {
  const off = $('fCancelled').checked && formType === 'FIXED';
  ['fStudents', 'fMinus', 'fPlus'].forEach(id => { $(id).disabled = off; });
}

function stepStudents(d) {
  $('fStudents').value = Math.min(MAX_STUDENTS, Math.max(0, (Number($('fStudents').value) || 0) + d));
  updateSalaryPreview();
}

function updateSalaryPreview() {
  const r = readForm();
  const v = salaryFor(r, editId ? findRow(editId) : null);
  const needTime = r.type !== 'FIXED' && (!r.start || !r.end);
  $('fSalaryPreview').innerHTML = v ? '<span class="salv">' + mny(v) + '</span>' : (needTime ? 'Chọn giờ để tính' : 'Chưa có đơn giá');
  $('fSt').textContent = 'ST: ' + fmtSt(stOf(r.start, r.end)) + ' giờ';
  const rk = r.date ? rankAt(r.date) : '';
  $('fRankInfo').textContent = rk ? 'Rank ' + rk : 'Chưa có rank';
  const badTime = r.start && r.end && r.end <= r.start;
  const clash = r.date && r.start && r.end ? rows.find(x => x.id !== editId && x.date === r.date && !x.cancel && x.start && x.end && x.start < r.end && r.start < x.end) : null;
  $('fClash').textContent = badTime ? '⚠ Giờ kết thúc phải sau giờ bắt đầu'
    : clash ? '⚠ Trùng giờ ' + clash.start + '-' + clash.end + (clash.bu ? ' (' + clash.bu + ')' : '') : '';
  updateRepeatUI();
}

function renderQuick() {
  const seen = new Set(), out = [];
  [...rows].sort((a, b) => b.date.localeCompare(a.date)).forEach(r => {
    const k = [r.type, r.bu, r.start, r.end].join('|');
    if (r.type && !r.cancel && !seen.has(k) && out.length < 5) {
      seen.add(k);
      out.push(r);
    }
  });
  quick = out;
  $('quickBox').hidden = !!editId || !out.length;
  $('quickChips').innerHTML = out.map((r, i) => `<button type="button" class="chip" data-qi="${i}">${esc(r.type)} · ${esc(r.bu)}${r.start ? ' · ' + esc(r.start) + '-' + esc(r.end) : ''}</button>`).join('');
}

function lastBu() {
  let v = '';
  try {
    v = localStorage.getItem('gv_bu') || '';
  } catch {}
  return BUS.some(b => b.bu === v) ? v : (BUS[0]?.bu || '');
}

function openForm(id = null, preset = null, isDup = false) {
  syncTypes();
  syncBus();
  syncShifts();
  editId = id || null;
  const t = today();
  const base = { date: t.startsWith(month) ? t : month + '-01', type: TYPES[0] || '', bu: lastBu(), shift: '', start: '', end: '', cancel: false, students: 0, link: '', note: '' };
  const r = id ? findRow(id) : preset ? { ...base, ...preset } : base;
  if (!r) return;

  $('dTitle').textContent = id ? 'Sửa ca' : isDup ? 'Nhân đôi ca' : 'Thêm ca';
  pkDate.setValue(r.date);
  cmbBu.setValue(r.bu);
  cmbShift.setValue(r.shift || '');
  pkStart.setValue(r.start || '');
  pkEnd.setValue(r.end || '');
  $('fCancelled').checked = !!r.cancel;
  $('fStudents').value = r.students || 0;
  $('fLink').value = r.link || '';
  $('fNote').value = r.note || '';
  $('fDel').hidden = !id;
  $('fDup').hidden = !id;
  renderQuick();

  $('repeatBox').hidden = !!id;
  $('fRepeat').checked = false;
  $('fClass').value = '';
  $('fSess').value = 1;
  pkUntil.setValue('');
  repeatDows = new Set();
  dowAuto = true;
  renderDows();

  setType(r.type);
  if (!$('dlg').open) $('dlg').showModal();
}

function dupForm() {
  if (!editId) return;
  const r = readForm();
  openForm(null, { ...r, date: r.date ? addDays(r.date, 7) : r.date, cancel: false }, true);
}

function renderDows() {
  $('fDows').innerHTML = DOW_PILLS.map(([d, l]) => `<button type="button" class="pill ${repeatDows.has(d) ? 'on' : ''}" data-d="${d}">${l}</button>`).join('');
}

function repeatDates() {
  const from = pkDate.getValue(), to = pkUntil.getValue();
  if (!from || !to || to < from || !repeatDows.size) return [];
  const out = [];
  for (let d = from; d <= to && out.length <= MAX_REPEAT; d = addDays(d, 1)) {
    if (repeatDows.has(parseYmd(d).getDay())) out.push(d);
  }
  return out;
}

const sameShift = (a, b) => ['date', 'type', 'bu', 'shift', 'start', 'end'].every(k => String(a[k] ?? '') === String(b[k] ?? ''));

function repeatPlan() {
  const base = readForm();
  const cls = $('fClass').value.trim(), first = Number($('fSess').value) || 1;
  const dates = repeatDates(), fresh = [], skipped = [];
  dates.forEach((date, i) => {
    const r = { ...base, date, note: cls ? cls + ' Buổi ' + pad(first + i) : '' };
    (rows.some(x => sameShift(x, r)) ? skipped : fresh).push(r);
  });
  return { dates, fresh, skipped };
}

function updateRepeatUI() {
  const isOn = $('fRepeat').checked && !editId;
  $('repeatFields').hidden = !isOn;
  $('noteField').hidden = isOn;
  if (!isOn) {
    $('fSave').textContent = 'Lưu ca';
    return;
  }
  const { dates, fresh } = repeatPlan();
  $('fSave').textContent = fresh.length && dates.length <= MAX_REPEAT ? 'Tạo ' + fresh.length + ' ca' : 'Tạo lịch';
}

function onRepeatToggle() {
  if ($('fRepeat').checked) {
    const from = pkDate.getValue();
    if (from) {
      if (!repeatDows.size) repeatDows = new Set([parseYmd(from).getDay()]);
      if (!pkUntil.getValue()) pkUntil.setValue(addDays(from, 84));
    }
    renderDows();
  }
  updateRepeatUI();
}

async function saveForm() {
  if (!formType) return toast('Chọn loại trực');
  if (!pkDate.getValue()) return toast('Chọn ngày');
  if (!cmbBu.getValue()) return toast('Chọn cơ sở');
  if (!pkStart.getValue() || !pkEnd.getValue()) return toast('Chọn giờ bắt đầu và kết thúc');
  if (pkEnd.getValue() <= pkStart.getValue()) return toast('Giờ kết thúc phải sau giờ bắt đầu');
  const link = $('fLink').value.trim();
  if (link && !safeUrl(link)) return toast('Link LMS không hợp lệ');

  const old = editId ? findRow(editId) : null;
  let list;
  if ($('fRepeat').checked && !editId) {
    const from = pkDate.getValue(), to = pkUntil.getValue();
    if (!to || to < from) return toast('Chọn ngày kết thúc sau ngày bắt đầu');
    if (!repeatDows.size) return toast('Chọn ít nhất 1 thứ trong tuần');
    const plan = repeatPlan();
    if (plan.dates.length > MAX_REPEAT) return toast('Tối đa ' + MAX_REPEAT + ' ca mỗi lần');
    if (!plan.fresh.length) return toast('Các ca này đã có');
    list = plan.fresh;
  } else {
    list = [readForm()];
  }

  list.forEach(r => {
    r.id = r.id || newId();
    r.salary = salaryFor(r, old);
  });

  const zero = list.filter(r => !r.salary).length;
  if (zero && !(await showConfirm('Chưa có đơn giá cho ' + zero + ' ca (rank hoặc loại trực). Vẫn lưu với lương 0 đ?', 'Lương = 0'))) return;

  try {
    localStorage.setItem('gv_bu', list[0].bu);
  } catch {}
  $('dlg').close();
  if (scope === 'month' && !$('fRepeat').checked) {
    month = list[0].date.slice(0, 7);
    year = Number(month.slice(0, 4));
  }
  commitRows(list, list.length > 1 ? 'Đã tạo ' + list.length + ' ca' : 'Đã lưu ca');
}

function openDup() {
  const list = [...sel].map(findRow).filter(Boolean).sort(byDateAsc);
  if (!list.length) return;
  $('dupTitle').textContent = 'Nhân đôi ' + list.length + ' ca';
  pkDup.setValue(addDays(list[0].date, 7));
  $('dupDlg').showModal();
}

on('dupForm', 'submit', e => {
  e.preventDefault();
  const list = [...sel].map(findRow).filter(Boolean).sort(byDateAsc);
  const from = pkDup.getValue();
  if (!list.length || !from) return toast('Chọn ngày bắt đầu');
  const delta = daysBetween(list[0].date, from);
  const out = list.map(r => {
    const n = { ...r, id: newId(), date: addDays(r.date, delta), cancel: false, check: false };
    n.pct = pctOf(n);
    n.salary = calcSalary(n);
    return n;
  });
  $('dupDlg').close();
  sel.clear();
  commitRows(out, 'Đã nhân đôi ' + out.length + ' ca');
});

async function bulkDelete() {
  const list = [...sel].map(findRow).filter(Boolean);
  if (!list.length) return;
  if (await showConfirm('Xóa ' + list.length + ' ca đã chọn?', 'Xóa ca')) deleteRows(list);
}

function bulkCheck() {
  const list = [...sel].map(findRow).filter(Boolean);
  if (!list.length) return;
  const v = !list.every(r => r.check);
  setChecked(list.map(r => r.id), v);
  toast(v ? 'Đã check ' + list.length + ' ca' : 'Đã bỏ check ' + list.length + ' ca');
}

function goMonth(ym) {
  month = ym;
  year = Number(ym.slice(0, 4));
  renderAll();
}
function shiftMonth(n) {
  const [y, m] = month.split('-').map(Number);
  goMonth(ymOf(new Date(y, m - 1 + n, 1)));
}
function shiftYear(n) {
  year += n;
  renderAll();
}
function presetRange(k) {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth(), d = n.getDate();
  switch (k) {
    case 'lastMonth': return [ymd(new Date(y, m - 1, 1)), ymd(new Date(y, m, 0))];
    case '7d': return [ymd(new Date(y, m, d - 6)), ymd(n)];
    case '30d': return [ymd(new Date(y, m, d - 29)), ymd(n)];
    case 'thisYear': return [y + '-01-01', y + '-12-31'];
    default: return [ymd(new Date(y, m, 1)), ymd(new Date(y, m + 1, 0))];
  }
}
function setRange(from, to) {
  if (!from || !to) return;
  if (from > to) [from, to] = [to, from];
  range = { from, to };
  renderAll();
}
function goToday() {
  if (scope === 'year') shiftYear(new Date().getFullYear() - year);
  else if (scope === 'range') setRange(...presetRange('thisMonth'));
  else goMonth(ymOf(new Date()));
}
function setScope(s) {
  scope = s;
  localStorage.setItem('gv_scope', s);
  renderAll();
}
function setView(v) {
  view = v;
  if (v !== 'cal') lastListView = v;
  localStorage.setItem('gv_view', v);
  renderAll();
}

function exportTable() {
  const head = ['CODE', 'DATE', 'THÁNG', 'LOẠI TRỰC', 'CƠ SỞ', 'SHIFT', 'TIME', 'SALARY', 'LINK LMS', '%', 'GHI CHÚ', 'HỌC VIÊN', 'CANCEL', 'CHECK'];
  const out = visibleList().map(r => [
    r.id, fmtFull(r.date), monthLabel(r.date), r.type, r.bu, r.shift,
    r.start || r.end ? r.start + ' - ' + r.end : '',
    showSal ? r.salary || 0 : '',
    r.link, r.pct === '' || r.pct == null ? '' : r.pct, r.note, r.students || 0,
    r.cancel ? 'CANCEL' : '', r.check ? 'TRUE' : 'FALSE'
  ]);
  return [head, ...out];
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
    try {
      ok = document.execCommand('copy');
    } catch {}
    a.remove();
    return ok;
  }
}

function downloadCsv(data) {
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

async function saveHist(h, msg) {
  if (!navigator.onLine) return toast('Đang offline');
  const payload = { rankHistory: JSON.stringify(h), rank: rankIn(h, today()) };
  try {
    await Api.saveProfile({ rankHistory: payload.rankHistory });
    const p = await Api.getProfile();
    if ((p.rankHistory || '') !== payload.rankHistory) throw new Error('Máy chủ chưa lưu được rankHistory');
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
  const rank = cmbRank.getValue(), from = pkRk.getValue();
  if (!rank || !from) return toast('Chọn rank và ngày hiệu lực');
  let h = parseHist();
  if (!h.length && cfg.rank && from > SEED_FROM) h = [{ from: SEED_FROM, rank: cfg.rank }];
  h = h.filter(x => x.from !== from).concat({ from, rank }).sort((a, b) => a.from.localeCompare(b.from));
  await saveHist(h, 'Rank ' + rank + ' có hiệu lực từ ' + fmtFull(from));
}

function showLogin(errorMsg = '') {
  showSal = false;
  sessionStorage.removeItem(SAL_OK);
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  closeFloats();
  $('loginScreen').hidden = false;
  $('app').hidden = true;
  $('pinInput').value = '';
  $('loginError').hidden = !errorMsg;
  $('loginError').textContent = errorMsg || '';
  setTimeout(() => $('pinInput').focus(), 80);
}

function hideLogin() {
  $('loginScreen').hidden = true;
  $('app').hidden = false;
  lastPing = Date.now();
}

function bootStep(n, st) {
  $('bs' + n).dataset.s = st;
}
function bootDone() {
  const b = $('boot');
  if (b.hidden) return;
  b.classList.add('out');
  setTimeout(() => { b.hidden = true; }, 320);
}

function askPin() {
  return new Promise(resolve => {
    const dlg = $('pinDlg');
    $('pinAsk').value = '';
    $('pinErr').hidden = true;
    dlg.showModal();
    $('pinAsk').focus();
    const done = v => {
      dlg.onclose = null;
      if (dlg.open) dlg.close();
      resolve(v);
    };
    dlg.onclose = () => done(false);
    $('pinX').onclick = $('pinCancel').onclick = () => done(false);
    $('pinForm').onsubmit = async e => {
      e.preventDefault();
      const pin = $('pinAsk').value.trim();
      if (!pin) return;
      $('pinOk').disabled = true;
      try {
        await Api.login(pin);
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

async function toggleSal() {
  if (showSal) return hideSal();
  if (sessionStorage.getItem(SAL_OK) || await askPin()) {
    showSal = true;
    bumpIdle();
    renderAll();
  }
}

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
    sessionStorage.setItem(SAL_OK, '1');
    hideLogin();
    loadAll();
  } catch (err) {
    showLogin(err.message || 'Sai mã PIN');
  } finally {
    $('btnLogin').disabled = false;
    $('btnLogin').textContent = 'Đăng nhập';
  }
});
on('pinInput', 'keydown', e => { if (e.key === 'Enter') $('btnLogin').click(); });

on('salBtn', 'click', toggleSal);
on('fBtn', 'click', () => {
  fopen = !fopen;
  updateBadges();
  renderFilter();
});
$('filter').addEventListener('click', e => {
  const c = e.target.closest('.chip');
  if (c) {
    const set = c.dataset.k === 't' ? flt.types : flt.bus;
    set.has(c.dataset.v) ? set.delete(c.dataset.v) : set.add(c.dataset.v);
  } else if (e.target.closest('[data-clear]')) {
    flt.types.clear();
    flt.bus.clear();
    flt.quick.clear();
    flt.q = '';
  } else return;
  renderAll();
});
$('filter').addEventListener('input', e => {
  if (!e.target.matches('[data-q]')) return;
  flt.q = e.target.value;
  updateBadges();
  renderQuickBar();
  renderList();
  renderUpcoming();
});
$('qfBar').onclick = e => {
  if (e.target.closest('[data-qclear]')) flt.quick.clear();
  else {
    const c = e.target.closest('[data-qf]');
    if (!c) return;
    flt.quick.has(c.dataset.qf) ? flt.quick.delete(c.dataset.qf) : flt.quick.add(c.dataset.qf);
  }
  updateBadges();
  renderQuickBar();
  renderList();
};

on('exBtn', 'click', () => {
  $('colMenu').hidden = true;
  $('exMenu').hidden = !$('exMenu').hidden;
});
document.addEventListener('click', e => {
  [['exWrap', 'exMenu'], ['colWrap', 'colMenu']].forEach(([w, m]) => { if (!$(w).contains(e.target)) $(m).hidden = true; });
});
on('colBtn', 'click', () => {
  $('exMenu').hidden = true;
  $('colMenu').hidden = !$('colMenu').hidden;
});
$('colMenu').onchange = e => {
  const k = e.target.dataset.col;
  if (!k) return;
  cols[k] = e.target.checked;
  try { localStorage.setItem(COLS_KEY, JSON.stringify(cols)); } catch {}
  applyCols();
  renderList();
};
$('exMenu').onclick = async e => {
  const b = e.target.closest('[data-ex]');
  if (!b) return;
  $('exMenu').hidden = true;
  if (b.dataset.ex === 'print') return window.print();
  if (b.dataset.ex === 'keys') return $('keysDlg').showModal();
  const data = exportTable();
  if (data.length < 2) return toast('Không có ca nào để xuất');
  if (b.dataset.ex === 'csv') {
    downloadCsv(data);
    toast('Đã tải file CSV (' + (data.length - 1) + ' ca)');
  } else {
    const tsv = data.map(r => r.map(c => String(c ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
    toast((await copyText(tsv)) ? 'Đã sao chép ' + (data.length - 1) + ' ca' : 'Không sao chép được');
  }
};
window.addEventListener('beforeprint', () => {
  if (scope !== 'year') {
    $('tWrap').hidden = false;
    $('tCards').hidden = true;
    $('calBox').hidden = true;
  }
});
window.addEventListener('afterprint', () => renderList());

on('mPrev', 'click', () => shiftMonth(-1));
on('mNext', 'click', () => shiftMonth(1));
on('mToday', 'click', goToday);
on('yPrev', 'click', () => shiftYear(-1));
on('yNext', 'click', () => shiftYear(1));
on('rPresets', 'click', e => {
  const c = e.target.closest('[data-preset]');
  if (c) setRange(...presetRange(c.dataset.preset));
});
pkMonth.onChange = v => v && goMonth(v);
pkFrom.onChange = v => setRange(v, range.to);
pkTo.onChange = v => setRange(range.from, v);

const openRow = e => {
  if (e.target.closest('a, .ck, summary')) return;
  const t = e.target.closest('[data-id]');
  if (t) openForm(t.dataset.id);
};
const onTick = e => {
  const c = e.target, host = c.closest('[data-id]');
  if (!host) return;
  const id = host.dataset.id;
  if (c.matches('[data-sel]')) {
    c.checked ? sel.add(id) : sel.delete(id);
    document.querySelectorAll(`[data-id="${CSS.escape(id)}"]`).forEach(x => {
      x.classList.toggle('picked', c.checked);
      const i = x.querySelector('[data-sel]');
      if (i) i.checked = c.checked;
    });
    renderSel();
    syncSelHead();
  } else if (c.matches('[data-chk]')) setChecked([id], c.checked);
};
['tBody', 'tCards', 'upList'].forEach(id => {
  $(id).onclick = openRow;
  $(id).onchange = onTick;
});
$('upList').addEventListener('toggle', e => {
  const k = e.target.dataset && e.target.dataset.k;
  if (!k) return;
  e.target.open ? upOpen.add(k) : upOpen.delete(k);
}, true);
$('selAll').onchange = e => {
  visibleList().forEach(r => (e.target.checked ? sel.add(r.id) : sel.delete(r.id)));
  renderAll();
};
$('calBox').onclick = e => {
  const hb = e.target.closest('[data-heat]');
  if (hb) {
    heat = hb.dataset.heat;
    try { localStorage.setItem(HEAT_KEY, heat); } catch {}
    return renderCal();
  }
  const chip = e.target.closest('.cal-chip');
  if (chip) return openForm(chip.dataset.id);
  const cell = e.target.closest('.cal-cell[data-date]');
  if (cell) openForm(null, { date: cell.dataset.date });
};
on('ycPlot', 'click', e => {
  const c = e.target.closest('[data-m]');
  if (c) {
    scope = 'month';
    localStorage.setItem('gv_scope', scope);
    goMonth(c.dataset.m);
  }
});
$('tEmpty').onclick = e => {
  const b = e.target.closest('[data-empty]');
  if (!b) return;
  if (b.dataset.empty === 'add') openForm();
  else copyPrevMonth();
};
on('selChk', 'click', bulkCheck);
on('selDup', 'click', openDup);
on('selDel', 'click', bulkDelete);
on('selClear', 'click', () => {
  sel.clear();
  renderAll();
});

on('btnProfile', 'click', () => {
  renderProfile();
  $('profileDlg').showModal();
});
on('pClose', 'click', () => $('profileDlg').close());
on('keysClose', 'click', () => $('keysDlg').close());
$('keysBody').innerHTML = KEYS.map(([t, l]) => `<div class="keys-grp"><h4>${t}</h4>${l.map(([k, d]) => `<div class="keys-row"><span>${d}</span><span class="keys-k">${k.split(' ').map(x => (x === '+' ? '+' : `<kbd>${x}</kbd>`)).join('')}</span></div>`).join('')}</div>`).join('');

$('quickChips').onclick = e => {
  const b = e.target.closest('[data-qi]');
  if (!b) return;
  const r = quick[Number(b.dataset.qi)];
  cmbBu.setValue(r.bu);
  cmbShift.setValue(r.shift || '');
  pkStart.setValue(r.start || '');
  pkEnd.setValue(r.end || '');
  $('fCancelled').checked = false;
  $('fStudents').value = r.students || 0;
  setType(r.type);
};

on('add', 'click', () => openForm());
on('fClose', 'click', () => $('dlg').close());
on('dupClose', 'click', () => $('dupDlg').close());
on('fDel', 'click', () => {
  const old = findRow(editId);
  if (!old) return;
  $('dlg').close();
  deleteRows([old]);
});
on('fDup', 'click', dupForm);
on('fRepeat', 'change', onRepeatToggle);
pkDate.onChange = () => {
  if (dowAuto && $('fRepeat').checked && pkDate.getValue()) {
    repeatDows = new Set([parseYmd(pkDate.getValue()).getDay()]);
    renderDows();
  }
  updateSalaryPreview();
};
pkStart.onChange = pkEnd.onChange = pkUntil.onChange = updateSalaryPreview;
$('fDows').onclick = e => {
  const b = e.target.closest('.pill');
  if (!b) return;
  const d = Number(b.dataset.d);
  dowAuto = false;
  repeatDows.has(d) ? repeatDows.delete(d) : repeatDows.add(d);
  renderDows();
  updateRepeatUI();
};
on('f', 'submit', e => {
  e.preventDefault();
  saveForm();
});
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
['fStudents', 'fClass', 'fSess'].forEach(id => { $(id).oninput = updateSalaryPreview; });
$('dlg').addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    $('f').requestSubmit();
  }
});

on('cfgSave', 'click', async () => {
  if (!navigator.onLine) return toast('Đang offline');
  const c = {};
  document.querySelectorAll('#cfgFields [data-k]').forEach(i => { c[i.dataset.k] = i._p ? i._p.getValue() : i.value.trim(); });
  try {
    await Api.saveProfile(c);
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
  if (!(await showConfirm('Xóa mốc rank này?', 'Xóa mốc rank'))) return;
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
    toast('Đã tải lại Rank, Cơ sở và Ca');
  } catch (e) {
    if (e.code !== 'SESSION_EXPIRED') toast('Lỗi: ' + e.message);
  }
});

on('refresh', 'click', () => loadAll().then(() => toast('Đã làm mới dữ liệu')));
on('logout', 'click', async () => {
  const msg = queue.length ? 'Còn ' + queue.length + ' thay đổi chưa đồng bộ. Đăng xuất?' : 'Bạn chắc chắn muốn đăng xuất?';
  if (!(await showConfirm(msg, 'Đăng xuất'))) return;
  await Api.logout().catch(() => {});
  sessionStorage.removeItem(SAL_OK);
  clearCache();
  rows = [];
  showLogin();
});

document.querySelectorAll('.view-toggle').forEach(seg => {
  seg.onclick = e => {
    const b = e.target.closest('[data-view]');
    if (b) setView(b.dataset.view);
  };
});
$('scopeSeg').onclick = e => {
  const b = e.target.closest('[data-scope]');
  if (b) setScope(b.dataset.scope);
};

const THEME_KEY = 'gv_theme';
const THEME_ICONS = {"auto": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 3a9 9 0 0 1 0 18z\" fill=\"currentColor\"/></svg>", "light": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4\"/></svg>", "dark": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z\"/></svg>"};
const THEME_NAMES = { auto: 'Tự động', light: 'Sáng', dark: 'Tối' };
let theme = ['light', 'dark'].includes(localStorage.getItem(THEME_KEY)) ? localStorage.getItem(THEME_KEY) : 'auto';
function applyTheme() {
  const root = document.documentElement;
  if (theme === 'auto') root.removeAttribute('data-theme');
  else root.dataset.theme = theme;
  const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme:dark)').matches);
  document.querySelectorAll('meta[name=theme-color]').forEach(m => {
    const mq = m.getAttribute('media') || '';
    m.setAttribute('content', theme === 'auto' ? (mq.includes('dark') ? '#0c1122' : '#5b6cff') : dark ? '#0c1122' : '#5b6cff');
  });
  $('btnTheme').innerHTML = THEME_ICONS[theme];
  $('btnTheme').title = 'Giao diện: ' + THEME_NAMES[theme] + ' (bấm để đổi)';
}
on('btnTheme', 'click', () => {
  theme = { auto: 'light', light: 'dark', dark: 'auto' }[theme];
  try {
    if (theme === 'auto') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, theme);
  } catch {}
  applyTheme();
  toast('Giao diện: ' + THEME_NAMES[theme]);
});
applyTheme();

function renderNav() {
  const k = scope === 'year' ? 'year' : scope === 'month' && view === 'cal' ? 'cal' : 'work';
  document.querySelectorAll('#bnav [data-nav]').forEach(b => {
    const isOn = b.dataset.nav === k;
    b.classList.toggle('on', isOn);
    if (isOn) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}
$('bnav').onclick = e => {
  const b = e.target.closest('[data-nav]');
  if (!b) return;
  const k = b.dataset.nav;
  if (k === 'profile') return $('btnProfile').click();
  if (k === 'year') scope = 'year';
  else if (k === 'cal') {
    scope = 'month';
    view = 'cal';
  } else {
    if (scope === 'year') scope = 'month';
    if (view === 'cal') view = lastListView;
  }
  localStorage.setItem('gv_scope', scope);
  localStorage.setItem('gv_view', view);
  renderAll();
};
on('mRange', 'click', () => setScope('range'));

function swipeFx(n) {
  const m = document.querySelector('.main');
  if (!m) return;
  m.classList.remove('sw-l', 'sw-r');
  void m.offsetWidth;
  m.classList.add(n > 0 ? 'sw-l' : 'sw-r');
}
(() => {
  let sx = 0, sy = 0, t0 = 0, ok = false;
  const app = $('app');
  app.addEventListener('touchstart', e => {
    const t = e.touches[0];
    ok = e.touches.length === 1 && matchMedia('(pointer:coarse)').matches && scope !== 'range'
      && !e.target.closest('.table-wrap,.scroll-x,input,textarea') && !document.querySelector('dialog[open]');
    sx = t.clientX;
    sy = t.clientY;
    t0 = Date.now();
  }, { passive: true });
  app.addEventListener('touchend', e => {
    if (!ok) return;
    ok = false;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) < 70 || Math.abs(dy) > 45 || Math.abs(dx) < Math.abs(dy) * 2 || Date.now() - t0 > 600) return;
    const n = dx < 0 ? 1 : -1;
    if (scope === 'month') shiftMonth(n);
    else shiftYear(n);
    swipeFx(n);
  }, { passive: true });
})();

['dlg', 'profileDlg', 'dupDlg', 'keysDlg'].forEach(id => {
  $(id).addEventListener('mousedown', e => { if (e.target === $(id)) $(id).close(); });
});
document.querySelectorAll('dialog').forEach(d => d.addEventListener('close', closeFloats));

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

document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || $('app').hidden) return;
  if (e.key === 'Escape') {
    if (!document.querySelector('dialog[open]') && sel.size) {
      sel.clear();
      renderAll();
    }
    return;
  }
  if (document.querySelector('dialog[open]')) return;
  if (e.target.closest && e.target.closest('input:not([type=checkbox]),textarea,select,[contenteditable]')) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const acts = {
    n: () => openForm(),
    t: goToday,
    '1': () => setScope('month'),
    '2': () => setScope('range'),
    '3': () => setScope('year'),
    v: () => setView(VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length]),
    s: toggleSal,
    f: () => {
      fopen = true;
      renderAll();
      const q = $('filter').querySelector('[data-q]');
      if (q) q.focus();
    },
    '/': () => acts.f(),
    e: () => { $('exMenu').hidden = !$('exMenu').hidden; },
    r: () => $('refresh').click(),
    p: () => $('btnProfile').click(),
    '?': () => $('keysDlg').showModal(),
    a: () => {
      visibleList().forEach(r => sel.add(r.id));
      renderAll();
    },
    c: () => sel.size && bulkCheck(),
    d: () => sel.size && openDup(),
    Delete: () => sel.size && bulkDelete(),
    ArrowLeft: () => (scope === 'month' ? shiftMonth(-1) : scope === 'year' ? shiftYear(-1) : null),
    ArrowRight: () => (scope === 'month' ? shiftMonth(1) : scope === 'year' ? shiftYear(1) : null)
  };
  if (acts[k]) {
    e.preventDefault();
    acts[k]();
  }
});

window.addEventListener('load', async () => {
  range = { from: presetRange('thisMonth')[0], to: presetRange('thisMonth')[1] };
  loadQueue();
  setSync('busy');
  try {
    await Api.session(true);
    bootStep(1, 'ok');
    hideLogin();
    if (loadCache()) {
      renderAll();
      bootDone();
      loadAll();
    } else {
      bootStep(2, 'run');
      await loadAll();
      bootStep(2, 'ok');
      bootDone();
    }
  } catch (e) {
    if (e.code === 'NETWORK' && loadCache()) {
      hideLogin();
      renderAll();
      setSync('off');
      bootDone();
      toast('Đang offline — hiển thị dữ liệu đã lưu');
    } else {
      bootStep(1, 'err');
      bootDone();
      showLogin(e.code === 'SESSION_EXPIRED' ? '' : e.message);
    }
  }
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
