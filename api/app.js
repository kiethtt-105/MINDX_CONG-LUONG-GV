const APP_NAME = CONFIG.BRAND.name;
const TAB_KEY = 'gv_tab';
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
const PAY = CONFIG.PAY;
const SEED_FROM = '2000-01-01';
const SAL_IDLE_MS = 2 * 60 * 1000;
const DOW_PILLS = [[1, 'T2'], [2, 'T3'], [3, 'T4'], [4, 'T5'], [5, 'T6'], [6, 'T7'], [0, 'CN']];
const MAX_REPEAT = 120;
const MAX_STUDENTS = 30;
const CLASS_TYPES = ['TA', 'LEC', 'MAKEUP'];
const needClass = t => CLASS_TYPES.includes(String(t || '').trim().toUpperCase());
/* Thông tin bắt buộc khi tạo/sửa ca: [nhãn, id phần tử để tô đỏ] */
function missingOf(r) {
  const m = [];
  if (!r.type) m.push(['Loại trực', 'fTypePills']);
  if (!r.date) m.push(['Ngày', 'fDate']);
  if (!r.bu) m.push(['Cơ sở', 'fBu']);
  if (!r.shift) m.push(['Shift', 'fShift']);
  if (!r.start || !r.end) m.push(['Giờ bắt đầu/kết thúc', 'fStart']);
  if (needClass(r.type)) {
    if (!r.classCode) m.push(['Mã lớp', 'fClass']);
    if (!(Number(r.students) >= 1)) m.push(['Số học viên', 'fStudents']);
  }
  return m;
}
const clearInvalid = () => document.querySelectorAll('#dlg .field.invalid').forEach(x => x.classList.remove('invalid'));
function markInvalid(m) {
  clearInvalid();
  m.forEach(([, id]) => { const f = $(id) && $(id).closest('.field'); if (f) f.classList.add('invalid'); });
}
const CACHE_KEY = 'gv_cache_v4';
const QUEUE_KEY = 'gv_queue_v1';
const VIEWS = ['table', 'cards'];
const PAGE_TITLES = { work: 'Bảng công', cal: 'Lịch tháng', up: 'Dự kiến', year: 'Tổng kết năm', hist: 'Lịch sử ca', recon: 'Đối soát HR', profile: 'Hồ sơ', settings: 'Cài đặt' };
const PERIOD_PAGES = ['work', 'cal', 'year'];
const pageRenderers = {};
const KEY_DEFS = [
  ['Chung', [['add', 'Thêm ca', 'n'], ['today', 'Về hiện tại', 't'], ['prev', 'Tháng / năm trước', 'ArrowLeft'], ['next', 'Tháng / năm sau', 'ArrowRight'], ['month', 'Bảng công', '1'], ['cal', 'Lịch tháng', '2'], ['up', 'Dự kiến', '3'], ['year', 'Tổng kết năm', '4'], ['view', 'Đổi Bảng / Thẻ', 'v'], ['sal', 'Xem / ẩn lương', 's'], ['find', 'Tìm kiếm', 'f'], ['print', 'In / lưu PDF', 'e'], ['refresh', 'Làm mới', 'r'], ['profile', 'Hồ sơ', 'p'], ['help', 'Cài đặt & phím tắt', '?']]],
  ['Ca đã chọn', [['all', 'Chọn tất cả', 'a'], ['check', 'Check / bỏ check', 'c'], ['dup', 'Nhân đôi', 'd'], ['del', 'Xóa', 'Delete']]]
];
const KEYMAP_KEY = 'gv_keymap';
const keyDefaults = () => Object.fromEntries(KEY_DEFS.flatMap(([, l]) => l.map(([id, , k]) => [id, k])));
let keymap = keyDefaults();
try { Object.assign(keymap, JSON.parse(localStorage.getItem(KEYMAP_KEY) || '{}')); } catch {}
let keyCapture = '';

const on = (id, ev, fn) => { $(id)['on' + ev] = fn; };
const stOf = (s, e) => {
  if (!s || !e) return 0;
  const [a, b] = s.split(':').map(Number);
  const [c, d] = e.split(':').map(Number);
  return Math.max(0, ((c * 60 + d) - (a * 60 + b)) / 60);
};
const fmtSt = n => n.toFixed(2).replace('.', ',');
const money = n => (n || 0).toLocaleString('vi-VN') + ' đ';
const hue = t => CONFIG.TYPE_HUES[t] ?? CONFIG.HUE_POOL[[...String(t || '')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7) % CONFIG.HUE_POOL.length];
const safeUrl = u => (/^https?:\/\//i.test(u || '') ? u : '');
const today = () => ymd(new Date());
const ymOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1);
const newId = () => 'c' + [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 7);
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const byDateAsc = (a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || '');
const byDateDesc = (a, b) => b.date.localeCompare(a.date) || (a.start || '').localeCompare(b.start || '');

let rows = [], ranks = [], cfg = {}, BUS = [], TYPES = [], shifts = [];
let scope = 'month';
let view = 'cards';
let lastListView = 'cards';
let page = 'work';
let editId = null, formType = '', showSal = false, fopen = false;
let year = new Date().getFullYear(), month = ymOf(new Date());
let repeatDows = new Set(), dowAuto = true, quick = [], queue = [], flushing = false;
const flt = { q: '' };
const sel = new Set();
const hiding = new Set();
const upOpen = new Set();
let upInit = false;

const findRow = id => rows.find(r => r.id === id);

const cmbBu = Combo($('fBu'), { placeholder: 'Chọn cơ sở', searchable: true });
const cmbShift = ShiftPills($('fShift'), () => onShiftChange());
const cmbRank = Combo($('cfgRank'), { placeholder: 'Chọn rank', searchable: true });
const pkDate = Pick($('fDate'), { mode: 'date' });
const pkStart = Pick($('fStart'), { mode: 'time' });
const pkEnd = Pick($('fEnd'), { mode: 'time' });
const pkUntil = Pick($('fUntil'), { mode: 'date', clearable: true });
const pkDup = Pick($('dupFrom'), { mode: 'date' });
const pkMonth = Pick($('mPick'), { mode: 'month' });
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
['gv_pin', 'gv_pin_expire', 'gv_cache_v1', 'gv_cache_v2', 'gv_cache_v3', 'gv_year', 'gv_month', 'gv_cols', 'gv_heat'].forEach(k => localStorage.removeItem(k));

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

function hideSal() {
  if (!showSal) return;
  showSal = false;
  if (!$('app').hidden) renderAll();
}
const bumpIdle = () => {};
document.addEventListener('visibilitychange', () => { if (!document.hidden) ping(); });
window.addEventListener('beforeunload', e => {
  if (queue.length || flushing) {
    e.preventDefault();
    e.returnValue = '';
  }
});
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

const MASK = '••••••';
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

const wire = r => ({ id: r.id, date: r.date, type: r.type, bu: r.bu, shift: r.shift, start: r.start, end: r.end, salary: r.salary, link: r.link, pct: r.pct, note: r.note, students: r.students, classCode: r.classCode || '', cancel: !!r.cancel, check: !!r.check });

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

const scopeRows = () => rows.filter(r => r.date.startsWith(scope === 'month' ? month : String(year)));
const baseRows = () => scopeRows().filter(r => r.date <= today());
const filterCount = () => (flt.q.trim() ? 1 : 0);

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

function basicOk(r) {
  const q = flt.q.trim().toLowerCase();
  return !q || [r.id, r.note, r.link, r.shift, r.bu, r.type].some(v => String(v || '').toLowerCase().includes(q));
}

const applyFilter = list => list.filter(basicOk);

const visibleList = () => applyFilter(baseRows()).sort(byDateDesc);
const upcomingList = () => rows.filter(r => r.date > today() && basicOk(r)).sort(byDateAsc);

function updateBadges() {
  const n = filterCount(), b = $('fBtn'), bd = b.querySelector('.badge');
  b.setAttribute('aria-pressed', fopen);
  bd.hidden = !n;
  bd.textContent = n;
}

function renderFilter() {
  const box = $('filter');
  box.hidden = !fopen;
  if (!fopen) return;
  let inp = box.querySelector('[data-q]');
  if (!inp) {
    box.innerHTML = '<input data-q type="search" placeholder="Tìm theo ghi chú, link, cơ sở, shift..."><button type="button" class="btn-sm" data-clear>Xóa</button>';
    inp = box.querySelector('[data-q]');
  }
  if (document.activeElement !== inp) inp.value = flt.q;
}

const initials = n => String(n || '').trim().split(/\s+/).filter(Boolean).slice(-2).map(w => w[0]).join('').toUpperCase() || 'GV';
function renderHeader() {
  const full = CONFIG.BRAND.full || APP_NAME;
  $('brandName').textContent = full;
  $('uName').textContent = cfg.hoTen || 'Chưa nhập họ tên';
  $('uCode').textContent = cfg[CODE_KEY] ? 'Mã LMS ' + cfg[CODE_KEY] : 'Chưa có mã LMS';
  $('uAv').textContent = initials(cfg.hoTen);
  $('pageTitle').textContent = PAGE_TITLES[page];
  $('pageSub').textContent = '';
  document.title = (PAGE_TITLES[page] ? PAGE_TITLES[page] + ' · ' : '') + full;
}

function renderScope() {
  document.body.classList.toggle('no-sal', !showSal);
  $('monthCtl').hidden = page === 'year';
  $('yearCtl').hidden = page !== 'year';
  pkMonth.setValue(month);
  $('yLbl').textContent = 'Năm ' + year;
  const sb = $('salBtn');
  sb.setAttribute('aria-pressed', showSal);
  sb.setAttribute('aria-label', showSal ? 'Ẩn lương' : 'Xem lương');
  sb.title = (showSal ? 'Ẩn lương' : 'Xem lương') + ' (S)';
  $('fab').hidden = !['work', 'cal', 'up'].includes(page);
  document.querySelectorAll('[data-pg]').forEach(el => { el.hidden = !el.dataset.pg.split(' ').includes(page); });
}

const ck = (attr, on, cls = '') => `<label class="ck ${cls}"><input type="checkbox" ${attr} ${on ? 'checked' : ''}><i></i></label>`;

function rowTr(r) {
  const url = safeUrl(r.link);
  const exp = calcSalary(r);
  const warn = exp && exp !== r.salary
    ? `<span class="warn" title="${esc(showSal ? 'Lương đã lưu ' + money(r.salary) + ' · theo rank ' + rankAt(r.date) + ': ' + money(exp) : 'Lương đã lưu khác đơn giá theo rank')}">!</span>` : '';
  return `
    <tr class="row${r.cancel ? ' is-cancel' : ''}${sel.has(r.id) ? ' picked' : ''}" data-id="${esc(r.id)}" style="--th:${hue(r.type)}">
      <td class="c-sel">${ck('data-sel', sel.has(r.id))}</td>
      <td class="nw">${fmtDate(r.date)}</td>
      <td class="nw"><span class="tag" style="--th:${hue(r.type)}">${esc(r.type)}</span></td>
      <td>${esc(r.bu)}</td>
      <td class="nw">${esc(r.shift) || '<span class="dash">—</span>'}</td>
      <td class="nw">${r.classCode ? esc(r.classCode) + (r.students ? ' <small class="mut">· ' + r.students + ' HV</small>' : '') : '<span class="dash">—</span>'}</td>
      <td class="nw">${r.start || r.end ? esc(r.start) + ' - ' + esc(r.end) : '<span class="dash">—</span>'}</td>
      <td class="n nw sal">${mny(r.salary)}${warn}</td>
      <td>${url ? `<a class="link-btn" href="${esc(url)}" target="_blank" rel="noopener">LMS ↗</a>` : '<span class="dash">—</span>'}</td>
      <td class="note" title="${esc(r.note)}">${esc(r.note)}</td>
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
      <div class="rcard-mid"><span class="tag" style="--th:${hue(r.type)}">${esc(r.type)}</span>${r.cancel ? '<span class="tag cancel">CANCEL</span>' : ''}<span>${esc(r.bu)}</span>${shiftTxt ? '<span>· ' + esc(shiftTxt) + '</span>' : ''}${r.classCode ? '<span>· ' + esc(r.classCode) + '</span>' : ''}${r.students ? `<span>· ${r.students} HV</span>` : ''}</div>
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
  const hmax = Math.max(0, ...Object.values(by).map(a => a.length));
  const t = today();
  let h = '<div class="cal-head">' + WD.map(x => `<span>${x}</span>`).join('') + '<span>Giờ</span></div><div class="cal-grid">';
  let wk = 0;
  for (let i = 0; i < total; i++) {
    const d = i - lead + 1;
    if (d < 1 || d > days) h += '<div class="cal-cell off"></div>';
    else {
      const iso = month + '-' + pad(d), a = by[iso] || [];
      const heated = a.length > 0 && hmax > 0;
      wk += a.reduce((s, r) => s + stOf(r.start, r.end), 0);
      h += `<div class="cal-cell${iso === t ? ' today' : ''}${iso > t ? ' fut' : ''}${heated ? ' heat' : ''}" data-date="${iso}"${heated ? ` style="--heat:${(0.2 + 0.8 * a.length / hmax).toFixed(2)}"` : ''}><div class="cal-d"><span>${d}</span>${a.length ? `<em>${a.length}</em>` : ''}</div>`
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
  const bad = out.filter(r => missingOf(r).length);
  if (bad.length) return toast(bad.length + ' ca tháng trước thiếu thông tin bắt buộc (Shift / Mã lớp / Số HV) — hãy bổ sung trước khi nhân đôi', { ms: 5000 });
  commitRows(out, 'Đã nhân đôi ' + out.length + ' ca');
}

function renderList() {
  const list = visibleList();
  const st = list.reduce((s, r) => s + stOf(r.start, r.end), 0);
  const sal = list.reduce((s, r) => s + (r.salary || 0), 0);
  const v = view === 'cal' && scope !== 'month' ? 'table' : view;

  const byDay = {};
  list.forEach(r => (byDay[r.date] = byDay[r.date] || []).push(r));
  const t = today();
  $('tBody').innerHTML = Object.keys(byDay).map(d => `<tr class="day-row"><td colspan="12"><div class="day-line"><b>${fmtDate(d)}</b>${d === t ? ' <span class="tag">Hôm nay</span>' : ''}<span class="day-meta">${byDay[d].length} ca · <span class="salv">${mny(byDay[d].reduce((x, r) => x + (r.salary || 0), 0))}</span></span></div></td></tr>` + byDay[d].map(rowTr).join('')).join('');
  $('tCards').innerHTML = Object.keys(byDay).map(d => `
    <div class="day-grp"><div class="day-head"><b>${fmtDate(d)}${d === t ? ' <span class="tag">Hôm nay</span>' : ''}</b><span>${byDay[d].length} ca · <span class="salv">${mny(byDay[d].reduce((s, r) => s + (r.salary || 0), 0))}</span></span></div>
    <div class="day-items">${byDay[d].map(rowCard).join('')}</div></div>`).join('');
  $('tFoot').innerHTML = `<tr><td colspan="7"><strong>Tổng (${list.length} ca · ${fmtSt(st)} giờ)</strong></td><td class="n nw sal"><strong>${mny(sal)}</strong></td><td colspan="4"></td></tr>`;
  $('tWrap').hidden = v !== 'table' || !list.length;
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
  const n = $('navUpN');
  n.hidden = !up.length;
  n.textContent = up.length;
  $('upCount').textContent = up.length ? up.length + ' ca' : '';
  $('upEmpty').hidden = up.length > 0;
  $('upEmpty').innerHTML = up.length ? '' : (flt.q.trim() ? 'Không có ca nào khớp từ khóa tìm kiếm' : '<b>Chưa có ca sắp tới</b><p>Các ca có ngày sau hôm nay sẽ hiện ở đây.</p><div class="empty-act"><button type="button" class="btn primary" data-empty="add">+ Thêm ca</button></div>');
  if (!up.length) { $('upList').innerHTML = ''; return; }
  const groups = {};
  up.forEach(r => (groups[r.date.slice(0, 7)] = groups[r.date.slice(0, 7)] || []).push(r));
  const keys = Object.keys(groups);
  if (!upInit) {
    keys.slice(0, 2).forEach(k => upOpen.add(k));
    upInit = true;
  }
  $('upList').innerHTML = keys.map(k => `
    <details class="up-m" data-k="${k}"${upOpen.has(k) ? ' open' : ''}>
      <summary><span>${monthLabel(k)}</span><em>${groups[k].length} ca</em></summary>
      <div class="up-items">${groups[k].map(r => `
        <div class="up-it${r.cancel ? ' is-cancel' : ''}${sel.has(r.id) ? ' picked' : ''}" data-id="${esc(r.id)}" style="--th:${hue(r.type)}">
          ${ck('data-sel', sel.has(r.id))}
          <div class="up-d"><b>${r.date.slice(8)}/${r.date.slice(5, 7)}</b><small>${DAYS[parseYmd(r.date).getDay()]}</small></div>
          <div class="up-b"><div class="up-t"><span class="tag" style="--th:${hue(r.type)}">${esc(r.type)}</span><span>${esc(r.bu)}</span><span>${r.start || r.end ? esc(r.start) + ' – ' + esc(r.end) : ''}</span></div>${r.note ? `<div class="up-n">${esc(r.note)}</div>` : ''}</div>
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
  const have = ms.filter(x => x.ca);
  $('yearEmpty').hidden = have.length > 0;
  $('yearEmpty').innerHTML = have.length ? '' : '<b>Năm ' + year + ' chưa có ca nào</b><p>Biểu đồ và bảng tổng kết sẽ xuất hiện khi có dữ liệu.</p>';
  $('yearTable').hidden = !have.length;
  const showChart = have.length >= 2;
  $('yearBox').hidden = !showChart;
  const val = x => (showSal ? x.sal : x.st);
  if (showChart) {
    const span = ms.slice(ms.indexOf(have[0]), ms.indexOf(have[have.length - 1]) + 1);
    const max = Math.max(0, ...span.map(val));
    const total = span.reduce((s, x) => s + val(x), 0);
    const short = v => (!v ? '' : showSal ? (v / 1e6).toFixed(1).replace('.', ',') + 'tr' : String(Math.round(v * 10) / 10).replace('.', ',') + 'h');
    $('ycTitle').textContent = (showSal ? 'Lương theo tháng · ' : 'Giờ trực theo tháng · ') + year;
    $('ycTotal').textContent = showSal ? money(total) : fmtSt(total) + ' giờ';
    $('ycHint').hidden = showSal;
    $('ycPlot').style.setProperty('--cols', span.length);
    $('ycPlot').innerHTML = span.map(x => {
      const v = val(x);
      const tip = 'Tháng ' + x.i + ': ' + x.ca + ' ca · ' + fmtSt(x.st) + ' giờ' + (showSal ? ' · ' + money(x.sal) : '');
      return `<button type="button" class="yc-col${x.key === month ? ' cur' : ''}${x.key === nowKey ? ' now' : ''}" data-m="${x.key}" title="${esc(tip)}" aria-label="${esc(tip)}">`
        + `<span class="yc-val">${short(v)}</span><span class="yc-bar"><i style="height:${max ? (v / max * 100).toFixed(1) : 0}%${v ? ';min-height:3px' : ''}"></i></span>`
        + `<span class="yc-m">T${x.i}</span><span class="yc-s${x.ca && x.chk < x.ca ? ' todo' : ''}">${x.ca ? x.chk + '/' + x.ca : ''}</span></button>`;
    }).join('');
  }
  $('yearTable').innerHTML = have.length
    ? `<table class="data"><thead><tr><th>Tháng</th><th class="n">Số ca</th><th class="n">Giờ</th><th class="n sal">Lương</th><th class="n">Đã check</th></tr></thead><tbody>${have.map(x => `<tr class="row" data-m="${x.key}"><td class="nw"><b>Tháng ${x.i}</b></td><td class="n">${x.ca}</td><td class="n">${fmtSt(x.st)}</td><td class="n nw sal">${mny(x.sal)}</td><td class="n nw">${x.chk}/${x.ca}${x.chk < x.ca ? ' <span class="tag todo">còn ' + (x.ca - x.chk) + '</span>' : ''}</td></tr>`).join('')}</tbody><tfoot><tr><td><strong>Cả năm</strong></td><td class="n"><strong>${have.reduce((a, x) => a + x.ca, 0)}</strong></td><td class="n"><strong>${fmtSt(have.reduce((a, x) => a + x.st, 0))}</strong></td><td class="n nw sal"><strong>${mny(have.reduce((a, x) => a + x.sal, 0))}</strong></td><td></td></tr></tfoot></table>`
    : '';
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
  cmbShift.setOptions([...(shifts || []).map(s => ({ value: s.shift, label: s.shift, sub: s.time && s.time !== s.shift ? s.time : '' }))]);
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
  renderFilter();
  renderList();
  renderUpcoming();
  renderSel();
  renderYear();
  renderNav();
  renderHeader();
  if (page === 'profile') renderProfile();
  if (pageRenderers[page]) pageRenderers[page]();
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
    classCode: needClass(type) ? $('fClass').value.trim() : '',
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
  $('classWrap').hidden = !needClass(formType);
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
  const sp = $('fSalaryPreview');
  sp.innerHTML = v ? '<span class="salv">' + mny(v) + '</span>' : '<span class="dash">—</span>';
  sp.title = v ? '' : (needTime ? 'Chọn giờ bắt đầu và kết thúc để tính lương' : 'Chưa có đơn giá cho loại trực này');
  $('fSt').textContent = 'ST: ' + fmtSt(stOf(r.start, r.end)) + ' giờ';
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

const nBu = x => String(x || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const reEsc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function matchBu(text) {
  const t = nBu(text);
  if (!t) return '';
  const all = [...BUS.map(b => ({ code: b.bu, name: b.name })), ...rows.filter(r => r.bu).map(r => ({ code: r.bu, name: '' }))];
  const exact = all.find(b => nBu(b.code) === t || (b.name && nBu(b.name) === t));
  if (exact) return exact.code;
  const hits = all.filter(b => b.code && (new RegExp('(^|[^\\p{L}\\d])' + reEsc(nBu(b.code)) + '($|[^\\p{L}\\d])', 'u').test(t) || (b.name && t.includes(nBu(b.name)))));
  hits.sort((x, y) => y.code.length - x.code.length);
  return hits[0] ? hits[0].code : '';
}

function parseMail(raw) {
  const t = String(raw || '').normalize('NFC');
  const field = name => {
    const m = t.match(new RegExp('(?:^|\\n)[ \\t]*' + name + '[ \\t]*:[ \\t]*([^\\r\\n]*)', 'i'));
    return m ? m[1].trim() : '';
  };
  const when = field(CONFIG.MAIL.labels.time);
  const d = when.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  const h = when.match(/từ\s*(\d{1,2})(?::(\d{1,2}))?\s*đến\s*(\d{1,2})(?::(\d{1,2}))?/i);
  const hm = (a, b) => pad(a) + ':' + pad(b || 0);
  const link = (field(CONFIG.MAIL.labels.link).match(/https?:\/\/\S+/) || t.match(/https?:\/\/lms\.mindx\.edu\.vn\S*/i) || [''])[0];
  return {
    bu: field(CONFIG.MAIL.labels.bu),
    date: d ? d[3] + '-' + pad(d[2]) + '-' + pad(d[1]) : '',
    start: h ? hm(h[1], h[2]) : '',
    end: h ? hm(h[3], h[4]) : '',
    type: field(CONFIG.MAIL.labels.type).split(/\s+/)[0],
    link
  };
}

function applyMail() {
  const box = $('mailMsg');
  const text = $('fMail').value;
  box.className = 'mail-msg';
  if (!text.trim()) {
    box.textContent = '';
    return;
  }
  const p = parseMail(text), got = [], miss = [];
  if (p.date) {
    pkDate.setValue(p.date);
    got.push(fmtFull(p.date));
  }
  if (p.start && p.end) {
    cmbShift.setValue('');
    pkStart.setValue(p.start);
    pkEnd.setValue(p.end);
    got.push(p.start + '–' + p.end);
  }
  if (p.bu) {
    const known = matchBu(p.bu);
    if (known) {
      cmbBu.setValue(known);
      got.push(known);
    } else miss.push('cơ sở "' + p.bu + '" (kiểm tra cột BU ở sheet RANK_LUONG, rồi tải lại Rank/Cơ sở)');
  }
  if (p.type) {
    const t = TYPES.find(x => x.toLowerCase() === p.type.toLowerCase());
    if (t) {
      setType(t);
      got.push(t);
    } else miss.push('loại ' + p.type);
  }
  if (p.link) {
    $('fLink').value = p.link;
    got.push('link LMS');
  }
  updateSalaryPreview();
  if (!got.length && !miss.length) {
    box.classList.add('bad');
    box.textContent = 'Không nhận ra nội dung mail';
    return;
  }
  box.textContent = 'Đã điền: ' + got.join(' · ') + (miss.length ? ' — chưa có ' + miss.join(', ') + ' trong danh sách' : '');
  if (miss.length) box.classList.add('bad');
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
  $('fClass').value = r.classCode || '';
  clearInvalid();
  $('fLink').value = r.link || '';
  $('fNote').value = r.note || '';
  $('fDel').hidden = !id;
  $('fDup').hidden = !id;
  renderQuick();

  $('mailBox').hidden = !!id;
  $('fMail').value = '';
  $('mailMsg').textContent = '';
  $('mailMsg').className = 'mail-msg';

  $('repeatBox').hidden = !!id;
  $('fRepeat').checked = false;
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
  const miss = missingOf(readForm());
  markInvalid(miss);
  if (miss.length) return toast('Còn thiếu: ' + miss.map(x => x[0]).join(', '), { ms: 4500 });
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
  const bad = out.filter(r => missingOf(r).length);
  if (bad.length) return toast(bad.length + ' ca gốc thiếu thông tin bắt buộc (Shift / Mã lớp / Số HV) — hãy mở ca đó và bổ sung trước', { ms: 5000 });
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
function goToday() {
  if (!PERIOD_PAGES.includes(page)) return;
  if (page === 'year') shiftYear(new Date().getFullYear() - year);
  else goMonth(ymOf(new Date()));
}
function setPage(p) {
  if (!PAGE_TITLES[p]) p = 'work';
  page = p;
  if (p === 'work') {
    scope = 'month';
    if (view === 'cal') view = lastListView;
  } else if (p === 'cal') {
    scope = 'month';
    view = 'cal';
  } else if (p === 'year') scope = 'year';
  closeFloats();
  $('moreMenu').hidden = true;
  $('navMore').setAttribute('aria-expanded', 'false');
  renderAll();
  window.scrollTo({ top: 0 });
}
function setView(v) {
  if (v === 'cal') return setPage('cal');
  view = v;
  lastListView = v;
  try { localStorage.setItem('gv_view', v); } catch {}
  if (page !== 'work') return setPage('work');
  renderAll();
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
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  closeFloats();
  $('loginScreen').hidden = false;
  $('app').hidden = true;
  $('pinInput').value = '';
  $('loginError').style.color = '';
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

function toggleSal() {
  if (showSal) return hideSal();
  showSal = true;
  bumpIdle();
  renderAll();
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
    try { sessionStorage.setItem(TAB_KEY, '1'); } catch {}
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
  if (fopen) {
    const q = $('filter').querySelector('[data-q]');
    if (q && matchMedia('(pointer:fine)').matches) q.focus();
  }
});
$('filter').addEventListener('click', e => {
  if (!e.target.closest('[data-clear]')) return;
  flt.q = '';
  renderAll();
});
$('filter').addEventListener('input', e => {
  if (!e.target.matches('[data-q]')) return;
  flt.q = e.target.value;
  updateBadges();
  renderList();
  renderUpcoming();
});
on('btnPrint', 'click', () => window.print());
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
on('yToday', 'click', goToday);
pkMonth.onChange = v => v && goMonth(v);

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
  const chip = e.target.closest('.cal-chip');
  if (chip) return openForm(chip.dataset.id);
  const cell = e.target.closest('.cal-cell[data-date]');
  if (cell) openForm(null, { date: cell.dataset.date });
};
const openMonthFrom = e => {
  const c = e.target.closest('[data-m]');
  if (!c) return;
  month = c.dataset.m;
  year = Number(month.slice(0, 4));
  setPage('work');
};
on('ycPlot', 'click', openMonthFrom);
on('yearTable', 'click', openMonthFrom);
$('upEmpty').onclick = e => { if (e.target.closest('[data-empty]')) openForm(); };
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

on('btnProfile', 'click', () => setPage('profile'));
const keyLabel = k => ({ ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Delete: 'Del', ' ': 'Space' }[k] || (k.length === 1 ? k.toUpperCase() : k));
function renderKeys() {
  $('keysBody').innerHTML = KEY_DEFS.map(([t, l]) => `<div class="keys-grp"><h4>${t}</h4>${l.map(([id, d]) => `<div class="keys-row"><span>${d}</span><button type="button" class="keys-edit${keyCapture === id ? ' cap' : ''}" data-a="${id}">${keyCapture === id ? 'Nhấn phím…' : `<kbd>${esc(keyLabel(keymap[id]))}</kbd>`}</button></div>`).join('')}</div>`).join('')
    + '<div class="keys-grp"><h4>Cố định</h4><div class="keys-row"><span>Bỏ chọn / đóng</span><span class="keys-k"><kbd>Esc</kbd></span></div><div class="keys-row"><span>Lưu ca</span><span class="keys-k"><kbd>Ctrl</kbd><kbd>Enter</kbd></span></div></div>';
}
renderKeys();
$('keysBody').onclick = e => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  keyCapture = keyCapture === b.dataset.a ? '' : b.dataset.a;
  renderKeys();
};
document.addEventListener('keydown', e => {
  if (!keyCapture) return;
  e.preventDefault();
  e.stopPropagation();
  if (e.key === 'Escape') { keyCapture = ''; return renderKeys(); }
  if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab'].includes(e.key)) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const other = Object.keys(keymap).find(a => keymap[a] === k && a !== keyCapture);
  if (other) keymap[other] = keymap[keyCapture];
  keymap[keyCapture] = k;
  keyCapture = '';
  try { localStorage.setItem(KEYMAP_KEY, JSON.stringify(keymap)); } catch {}
  renderKeys();
  toast(other ? 'Đã đổi phím (hoán đổi với phím trùng)' : 'Đã đổi phím tắt');
}, true);
on('keysReset', 'click', () => {
  keymap = keyDefaults();
  keyCapture = '';
  try { localStorage.removeItem(KEYMAP_KEY); } catch {}
  renderKeys();
  toast('Đã khôi phục phím tắt mặc định');
});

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
  $('fClass').value = r.classCode || '';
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
$('fMail').addEventListener('input', applyMail);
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

const THEME_KEY = 'gv_theme';
const THEME_ICONS = {"auto": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 3a9 9 0 0 1 0 18z\" fill=\"currentColor\"/></svg>", "light": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4\"/></svg>", "dark": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z\"/></svg>"};
const THEME_NAMES = { auto: 'Tự động', light: 'Sáng', dark: 'Tối' };
const THEME_COLOR = { light: '#2747c8', dark: '#0f1420' };
let theme = ['light', 'dark', 'auto'].includes(localStorage.getItem(THEME_KEY)) ? localStorage.getItem(THEME_KEY) : 'auto';
function applyTheme() {
  const root = document.documentElement;
  if (theme === 'auto') root.removeAttribute('data-theme');
  else root.dataset.theme = theme;
  const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme:dark)').matches);
  document.querySelectorAll('meta[name=theme-color]').forEach(m => {
    const mq = m.getAttribute('media') || '';
    m.setAttribute('content', theme === 'auto' ? (mq.includes('dark') ? THEME_COLOR.dark : THEME_COLOR.light) : dark ? THEME_COLOR.dark : THEME_COLOR.light);
  });
  $('btnTheme').innerHTML = THEME_ICONS[theme];
  $('btnTheme').title = 'Giao diện: ' + THEME_NAMES[theme] + ' (bấm để đổi)';
  document.querySelectorAll('[data-theme-set]').forEach(b => b.classList.toggle('on', b.dataset.themeSet === theme));
}
function setTheme(t) {
  theme = t;
  try { localStorage.setItem(THEME_KEY, theme); } catch {}
  applyTheme();
}
on('btnTheme', 'click', () => {
  setTheme({ auto: 'light', light: 'dark', dark: 'auto' }[theme]);
  toast('Giao diện: ' + THEME_NAMES[theme]);
});
$('themeSeg').onclick = e => {
  const b = e.target.closest('[data-theme-set]');
  if (b) setTheme(b.dataset.themeSet);
};
applyTheme();

const MORE_PAGES = ['hist', 'recon', 'profile', 'settings'];
function renderNav() {
  document.querySelectorAll('#bnav [data-nav], #moreMenu [data-nav]').forEach(b => {
    const isOn = b.dataset.nav === page;
    b.classList.toggle('on', isOn);
    if (isOn) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  $('btnProfile').classList.toggle('on', page === 'profile');
  $('navMore').classList.toggle('on', MORE_PAGES.includes(page));
}
function toggleMore(force) {
  const m = $('moreMenu');
  const open = force === undefined ? m.hidden : force;
  if (open) {
    m.innerHTML = [...document.querySelectorAll('#bnav .sec[data-nav]')].map(b => `<button type="button" data-nav="${b.dataset.nav}" class="${b.dataset.nav === page ? 'on' : ''}">${b.innerHTML}</button>`).join('');
  }
  m.hidden = !open;
  $('navMore').setAttribute('aria-expanded', open);
}
$('bnav').onclick = e => {
  if (e.target.closest('#navMore')) return toggleMore();
  const b = e.target.closest('[data-nav]');
  if (b) setPage(b.dataset.nav);
};
$('moreMenu').onclick = e => {
  const b = e.target.closest('[data-nav]');
  if (b) setPage(b.dataset.nav);
};
document.addEventListener('pointerdown', e => {
  if (!$('moreMenu').hidden && !e.target.closest('#moreMenu,#navMore')) toggleMore(false);
});
on('fab', 'click', () => openForm());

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
    ok = e.touches.length === 1 && matchMedia('(pointer:coarse)').matches && PERIOD_PAGES.includes(page)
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
    if (page === 'year') shiftYear(n);
    else shiftMonth(n);
    swipeFx(n);
  }, { passive: true });
})();

['dlg', 'dupDlg'].forEach(id => {
  $(id).addEventListener('mousedown', e => { if (e.target === $(id)) $(id).close(); });
});
document.querySelectorAll('dialog').forEach(d => d.addEventListener('close', closeFloats));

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
  const period = PERIOD_PAGES.includes(page);
  const fns = {
    add: () => openForm(),
    today: goToday,
    month: () => setPage('work'),
    cal: () => setPage('cal'),
    up: () => setPage('up'),
    year: () => setPage('year'),
    view: () => setView(VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length]),
    sal: toggleSal,
    find: () => {
      if (page !== 'work') setPage('work');
      fopen = true;
      renderAll();
      const q = $('filter').querySelector('[data-q]');
      if (q) q.focus();
    },
    print: () => window.print(),
    refresh: () => $('refresh').click(),
    profile: () => setPage('profile'),
    help: () => setPage('settings'),
    all: () => {
      visibleList().forEach(r => sel.add(r.id));
      renderAll();
    },
    check: () => sel.size && bulkCheck(),
    dup: () => sel.size && openDup(),
    del: () => sel.size && bulkDelete(),
    prev: () => period && (page === 'year' ? shiftYear(-1) : shiftMonth(-1)),
    next: () => period && (page === 'year' ? shiftYear(1) : shiftMonth(1))
  };
  const act = Object.keys(keymap).find(a => keymap[a] === k);
  if (act && fns[act]) {
    e.preventDefault();
    fns[act]();
  }
});

window.addEventListener('load', async () => {
  loadQueue();
  setSync('busy');
  let fresh = false;
  try { fresh = !sessionStorage.getItem(TAB_KEY); } catch {}
  if (fresh) {
    if (!queue.length) clearCache();
    bootStep(1, 'ok');
    bootDone();
    showLogin();
    setSync('ok');
    return;
  }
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