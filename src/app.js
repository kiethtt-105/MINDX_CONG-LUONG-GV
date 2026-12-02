const Api = (() => {
  class ApiError extends Error {
    constructor(message, code, status) {
      super(message);
      this.code = code;
      this.status = status;
    }
  }

  let expiredHandler = () => {};

  async function request(method, url, body, { silent = false } = {}) {
    let res;
    try {
      res = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    } catch {
      throw new ApiError('Không kết nối được máy chủ', 'NETWORK', 0);
    }

    let json = null;
    try {
      json = await res.json();
    } catch {}

    if (!json) throw new ApiError('Phản hồi không hợp lệ từ máy chủ', 'BAD_RESPONSE', res.status);

    if (!json.ok) {
      const err = new ApiError(json.error || 'Lỗi không xác định', json.code || 'ERROR', res.status);
      if (err.code === 'SESSION_EXPIRED' && !silent) expiredHandler(err.message);
      throw err;
    }
    return json.data;
  }

  const call = (action, body = {}) => request('POST', '/api/data', { action, ...body });

  return {
    ApiError,
    onExpired: fn => { expiredHandler = fn; },
    login: (code, pin) => request('POST', '/api/auth?action=login', { code, pin }),
    logout: () => request('POST', '/api/auth?action=logout', {}, { silent: true }),
    session: (silent = false) => request('GET', '/api/auth?action=session', undefined, { silent }),
    bootstrap: year => call('bootstrap', { year }),
    saveShifts: rows => call('save', { rows }),
    deleteShifts: ids => call('remove', { ids }),
    trash: () => call('trash'),
    restoreShifts: ids => call('restore', { ids }),
    catalog: () => call('catalog'),
    getProfile: () => call('getProfile'),
    saveProfile: config => call('saveProfile', { config }),
    saveKeys: keys => call('saveKeys', { keys })
  };
})();

const IC = {
  home: '<path d="M3 11l9-8 9 8v9a2 2 0 0 1-2 2h-4v-6H9v6H5a2 2 0 0 1-2-2z"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  up: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.7C3.9 8.4 2 12 2 12s3.5 7 10 7c1.6 0 3-.4 4.3-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12l4 4 10-10"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  caret: '<path d="M6 9l6 6 6-6"/>',
  recon: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 12l3 3 5-6"/>',
  out: '<path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/>',
  list: '<path d="M5 6h14M5 12h14M5 18h9"/>',
  key: '<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4-2v-4z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.6v.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.01"/>',
  set: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>'
};
const ico = n => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + IC[n] + '</svg>';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const DAYS = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const parseYmd = iso => {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, m - 1, d);
};
const fmtDate = iso => {
  const d = parseYmd(iso);
  return DAYS[d.getDay()] + ', ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1);
};
const fmtFull = iso => (iso ? iso.split('-').reverse().join('/') : '');
const addDays = (iso, n) => {
  const d = parseYmd(iso);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 864e5);
const monthLabel = ym => 'Tháng ' + Number(ym.slice(5, 7)) + '/' + ym.slice(0, 4);
const today = () => ymd(new Date());
const ymOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1);
const stepMonth = (ym, n) => {
  const [y, m] = ym.split('-').map(Number);
  return ymOf(new Date(y, m - 1 + n, 1));
};
const newId = () => 'c' + [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 7);
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const byDateAsc = (a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || '');
const byDateDesc = (a, b) => b.date.localeCompare(a.date) || (a.start || '').localeCompare(b.start || '');
const safeUrl = u => (/^https?:\/\//i.test(u || '') ? u : '');
const stOf = (s, e) => {
  if (!s || !e) return 0;
  const [a, b] = s.split(':').map(Number);
  const [c, d] = e.split(':').map(Number);
  return Math.max(0, ((c * 60 + d) - (a * 60 + b)) / 60);
};
const fmtSt = n => n.toFixed(2).replace('.', ',');
const money = n => (n || 0).toLocaleString('vi-VN') + ' đ';
const initials = n => String(n || '').trim().split(/\s+/).filter(Boolean).slice(-2).map(w => w[0]).join('').toUpperCase() || 'GV';

const CONFIG = {
  TYPE_HUES: { FIXED: 215, MAKEUP: 28 },
  HUE_POOL: [160, 330, 190, 48, 280, 8, 100, 255],
  PAY: {
    FIXED: { base: 80000, perStudent: 30000, cap: 300000, cancel: 50000 },
    MAKEUP: { moreThan: 3, fullPct: 100, partialPct: 75 }
  },
  MAIL: { labels: { bu: 'Địa điểm', time: 'Thời gian', type: 'Loại', link: 'Links?' } },
  RECON: {
    aliases: {
      date: ['ngày', 'date'],
      start: ['giờ bắt đầu', 'bắt đầu', 'start'],
      end: ['giờ kết thúc', 'kết thúc', 'end'],
      time: ['time', 'giờ', 'thời gian', 'ca'],
      bu: ['cơ sở', 'bu', 'địa điểm'],
      type: ['loại trực', 'loại', 'type'],
      salary: ['salary', 'lương', 'thành tiền', 'số tiền']
    },
    timeToleranceMin: 0,
    salaryTolerance: 0
  }
};
const PAY = CONFIG.PAY;
const hue = t => CONFIG.TYPE_HUES[t] ?? CONFIG.HUE_POOL[[...String(t || '')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7) % CONFIG.HUE_POOL.length];

const CACHE_KEY = 'gv_cache_v4';
const QUEUE_KEY = 'gv_queue_v1';
const TAB_KEY = 'gv_tab';
const SAL_KEY = 'gv_sal';
const SEED_FROM = '2000-01-01';
const MAX_REPEAT = 120;
const MAX_STUDENTS = 30;
const CLASS_TYPES = ['TA', 'LEC', 'MAKEUP'];
const DOW_PILLS = [[1, 'T2'], [2, 'T3'], [3, 'T4'], [4, 'T5'], [5, 'T6'], [6, 'T7'], [0, 'CN']];
const FIELDS = [
  ['maLms', 'Mã giáo viên (LMS)'],
  ['hoTen', 'Họ và tên'],
  ['username', 'Username'],
  ['emailMindx', 'Email MindX'],
  ['emailCaNhan', 'Email cá nhân'],
  ['chiNhanh', 'Chi nhánh'],
  ['khoi', 'Khối'],
  ['viTri', 'Vị trí'],
  ['ngayVao', 'Ngày vào', 'date'],
  ['maHr', 'Mã HR']
];
const LOCK_KEYS = ['maLms', 'username', 'emailMindx', 'maHr'];
const needClass = t => CLASS_TYPES.includes(String(t || '').trim().toUpperCase());

let rows = [], ranks = [], cfg = {}, BUS = [], shifts = [], TYPES = [], KEYS = {};
let queue = [], flushing = false, lastSig = '';
let lastSyncAt = 0, lastPullAt = 0, syncTotal = 0, flushFails = 0, flushTimer = 0, lastPing = 0;
let tPend = null;
let showSal = false;
try { showSal = sessionStorage.getItem(SAL_KEY) === '1'; } catch {}
const saveSal = () => { try { sessionStorage.setItem(SAL_KEY, showSal ? '1' : '0'); } catch {} };
const weekStart = () => (GVUI.get('gv_ws') === 'sun' ? 0 : 1);
const homeTab = () => { const t = GVUI.get('gv_home'); return t === 'cal' || t === 'up' ? t : 'home'; };
const SEEN_KEY = 'gv_seen';
const LOCK_MSG = 'Đã khóa. Nhập mật khẩu để tiếp tục';
const lockMin = () => { const n = parseInt(GVUI.get('gv_lock'), 10); return [1, 5, 15].includes(n) ? n : 0; };
const markSeen = () => { try { localStorage.setItem(SEEN_KEY, String(Date.now())); } catch {} };
const lockDue = () => {
  const m = lockMin(), t = parseInt(GVUI.get(SEEN_KEY), 10);
  return m > 0 && t > 0 && Date.now() - t > m * 60000;
};
const hiding = new Set();
const findRow = id => rows.find(r => r.id === id);
const hhmm = t => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const MASK = '••••••';
const mny = n => (showSal ? money(n) : MASK);

const FX_KEY = 'gv_fx';
const FX_EVENTS = [['tap', 'Chạm nút', 'tick'], ['save', 'Lưu ca', 'chime'], ['check', 'Check ca', 'pop'], ['del', 'Xóa ca', 'thud'], ['err', 'Lỗi / cảnh báo', 'buzz']];
const FX_STYLES = [['off', 'Tắt'], ['tick', 'Tích'], ['pop', 'Pop'], ['click', 'Click'], ['chime', 'Chuông ngân'], ['bell', 'Chuông'], ['thud', 'Trầm'], ['buzz', 'Cảnh báo']];
const Sfx = (() => {
  const def = () => ({ on: true, haptic: true, vol: 0.5, ev: Object.fromEntries(FX_EVENTS.map(([k, , s]) => [k, s])) });
  let st = def();
  try {
    const d = JSON.parse(localStorage.getItem(FX_KEY) || 'null');
    if (d && typeof d === 'object') st = { ...st, ...d, ev: { ...st.ev, ...(d.ev || {}) } };
  } catch {}
  let ac = null;
  const ctx = () => {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    if (!ac) ac = new A();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  };
  const note = (c, t0, f, d, type = 'sine', g = 1, f2 = 0) => {
    const o = c.createOscillator(), a = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + d);
    const v = Math.max(0.0001, g * st.vol * 0.35);
    a.gain.setValueAtTime(0.0001, t0);
    a.gain.exponentialRampToValueAtTime(v, t0 + 0.005);
    a.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(a);
    a.connect(c.destination);
    o.start(t0);
    o.stop(t0 + d + 0.02);
  };
  const SHAPES = {
    tick: c => note(c, c.currentTime, 1900, 0.035, 'sine', 0.6),
    click: c => note(c, c.currentTime, 700, 0.03, 'square', 0.35),
    pop: c => note(c, c.currentTime, 420, 0.09, 'sine', 0.9, 760),
    chime: c => { const t = c.currentTime; note(c, t, 784, 0.18, 'sine', 0.8); note(c, t + 0.09, 1175, 0.26, 'sine', 0.8); },
    bell: c => { const t = c.currentTime; note(c, t, 1318, 0.5, 'sine', 0.7); note(c, t, 1976, 0.35, 'sine', 0.3); },
    thud: c => note(c, c.currentTime, 220, 0.14, 'sine', 1, 110),
    buzz: c => { const t = c.currentTime; note(c, t, 220, 0.09, 'sawtooth', 0.5); note(c, t + 0.11, 180, 0.12, 'sawtooth', 0.5); }
  };
  const HAP = { save: 14, check: 10, del: [14, 40, 14], err: [30, 50, 30] };
  return {
    get: () => st,
    save() { try { localStorage.setItem(FX_KEY, JSON.stringify(st)); } catch {} },
    unlock() { if (st.on) ctx(); },
    play(ev) {
      const style = st.ev[ev];
      if (st.on && style && style !== 'off' && SHAPES[style]) {
        const c = ctx();
        if (c) { try { SHAPES[style](c); } catch {} }
      }
      if (st.haptic && HAP[ev] && navigator.vibrate) navigator.vibrate(HAP[ev]);
    },
    preview(style) {
      const c = ctx();
      if (c && SHAPES[style]) { try { SHAPES[style](c); } catch {} }
    },
    reset() { st = def(); this.save(); }
  };
})();

function toast(m, o = {}) {
  const t = $('toast');
  if (/^(Lỗi|Còn thiếu|Giờ kết thúc|Link LMS không|Chọn |Tối đa|Đang offline|Các ca)/.test(String(m))) Sfx.play('err');
  clearTimeout(toast.h);
  if (tPend) {
    const p = tPend;
    tPend = null;
    p();
  }
  const ms = String(m);
  const kind = o.kind || (/^(Lỗi|Còn thiếu|Giờ kết thúc|Link LMS không|Chọn |Tối đa|Đang offline|Các ca|Máy chủ|Chưa|Nhập|Sai|Không|Mỗi hành|Phím .* trùng|TPS)/.test(ms) ? 'err' : /^Đã |^Rank /.test(ms) ? 'ok' : 'info');
  t.dataset.k = kind;
  t.innerHTML = '<i class="t-ic">' + ico(kind === 'ok' ? 'check' : kind === 'err' ? 'alert' : 'info') + '</i>';
  const sp = document.createElement('span');
  sp.className = 't-tx';
  sp.textContent = ms;
  t.appendChild(sp);
  t.style.setProperty('--dur', (o.ms || 2600) + 'ms');
  t.classList.remove('on');
  void t.offsetWidth;
  if (o.label) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-act';
    b.textContent = o.label;
    b.onclick = () => {
      if (!tPend) return;
      tPend = null;
      clearTimeout(toast.h);
      t.classList.remove('on');
      if (o.onAction) o.onAction();
    };
    t.appendChild(b);
  }
  t.classList.add('on');
  tPend = o.onEnd || (o.label ? () => {} : null);
  toast.h = setTimeout(() => {
    t.classList.remove('on');
    if (tPend) {
      const p = tPend;
      tPend = null;
      p();
    }
  }, o.ms || 2600);
}

function showConfirm(msg, title = 'Xác nhận') {
  return new Promise(resolve => {
    $('confirmTitle').textContent = title;
    $('confirmMsg').textContent = msg;
    $('confirmDlg').showModal();
    $('confirmOk').focus();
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

function saveCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ rows, ranks, cfg, BUS, shifts, sig: lastSig, keys: KEYS, savedAt: Date.now() }));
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
    KEYS = d.keys || {};
    lastSig = d.sig || '';
    lastPullAt = lastSyncAt = d.savedAt || 0;
    return true;
  } catch {
    return false;
  }
}

const clearCache = () => localStorage.removeItem(CACHE_KEY);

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
const enqueue = op => {
  queue.push(op);
  saveQueue();
};

function setSync(st) {
  const e = $('sync');
  const n = queue.length;
  if (st === 'ok' && n) st = 'busy';
  e.dataset.s = st;
  const total = Math.max(syncTotal, n);
  let txt;
  if (st === 'busy') txt = n ? 'Đang gửi ' + Math.min(total, total - n + 1) + '/' + total : 'Đang cập nhật';
  else if (st === 'ok') txt = 'Đã đồng bộ' + (lastSyncAt ? ' · ' + hhmm(lastSyncAt) : '');
  else if (st === 'off') txt = 'Offline' + (n ? ' · ' + n + ' chờ gửi' : '');
  else txt = n ? 'Lỗi · ' + n + ' chưa gửi' : 'Lỗi · thử lại';
  $('syncTxt').textContent = txt;
  e.title = txt;
}

function dropDup(ids) {
  dropLocal(ids);
  saveCache();
  renderAll();
  toast('Bỏ qua ' + ids.length + ' ca trùng với ca đã có trên Sheet', { ms: 5000 });
}

async function flush() {
  if (flushing || !queue.length || !navigator.onLine || $('app').hidden) return;
  flushing = true;
  syncTotal = queue.length;
  setSync('busy');
  let sent = false;
  try {
    while (queue.length) {
      const op = queue[0];
      if (op.k === 'save') {
        const res = await Api.saveShifts(op.rows);
        if (res && Array.isArray(res.skipped) && res.skipped.length) dropDup(res.skipped);
      } else await Api.deleteShifts(op.ids);
      queue.shift();
      saveQueue();
      sent = true;
    }
  } catch (e) {
    if (e.code === 'NETWORK') setSync('off');
    else if (e.code !== 'SESSION_EXPIRED') {
      const permanent = e.status >= 400 && e.status < 500 && ![401, 408, 429].includes(e.status);
      if (permanent) {
        queue.shift();
        saveQueue();
        flushFails = 0;
        toast('Máy chủ từ chối một thay đổi: ' + e.message, { ms: 6000 });
      } else {
        flushFails++;
        if (flushFails === 1) toast('Chưa đồng bộ được, app sẽ tự thử lại', { ms: 4500 });
        clearTimeout(flushTimer);
        flushTimer = setTimeout(flush, Math.min(300000, 15000 * 2 ** Math.min(flushFails - 1, 5)));
      }
      setSync('err');
    }
    flushing = false;
    syncTotal = 0;
    return;
  }
  flushFails = 0;
  flushing = false;
  syncTotal = 0;
  if (sent) { lastSyncAt = Date.now(); saveCache(); }
  setSync('ok');
}

function ping() {
  if ($('app').hidden || Date.now() - lastPing < 60000) return;
  lastPing = Date.now();
  Api.session().catch(() => {});
}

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

const wire = r => ({ id: r.id, date: r.date, type: r.type, bu: r.bu, shift: r.shift, start: r.start, end: r.end, salary: r.salary, link: r.link, pct: r.pct, note: r.note, students: r.students, classCode: r.classCode || '', cancel: !!r.cancel, check: !!r.check });

async function pull() {
  setSync('busy');
  try {
    const d = await Api.bootstrap('');
    const sig = JSON.stringify([d.rows, d.ranks, d.cfg, d.bus, d.shifts, d.keys]);
    lastPullAt = lastSyncAt = Date.now();
    if (sig === lastSig && !queue.length) { setSync('ok'); return true; }
    lastSig = sig;
    if (!queue.length) rows = (d.rows || []).filter(r => !hiding.has(r.id));
    ranks = d.ranks || [];
    cfg = d.cfg || {};
    BUS = d.bus || [];
    shifts = d.shifts || [];
    KEYS = d.keys || {};
    const stale = queue.length ? [] : rows.filter(r => r.type === 'FIXED' && r.salary !== calcSalary(r));
    stale.forEach(r => { r.salary = calcSalary(r); });
    chunk(stale, 100).forEach(c => enqueue({ k: 'save', rows: c.map(wire) }));
    saveCache();
    renderAll();
    setSync('ok');
    if (stale.length) flush();
    return true;
  } catch (e) {
    if (e.code !== 'SESSION_EXPIRED') setSync(navigator.onLine ? 'err' : 'off');
    throw e;
  }
}

let loading = null;
function loadAll(force = false) {
  if (!rows.length && loadCache()) renderAll();
  if (!force && rows.length && !queue.length && Date.now() - lastPullAt < 45000) { setSync('ok'); return Promise.resolve(); }
  if (loading) return loading;
  loading = (async () => {
    try {
      await flush();
      if (!queue.length) {
        try { await pull(); }
        catch (e1) {
          if (rows.length && e1.status >= 500 && navigator.onLine) { await new Promise(r => setTimeout(r, 1500)); await pull(); }
          else throw e1;
        }
      }
    } catch (e) {
      if (e.code !== 'SESSION_EXPIRED') toast((rows.length ? 'Đang hiển thị dữ liệu đã lưu · ' : 'Lỗi tải dữ liệu: ') + e.message);
    } finally {
      loading = null;
    }
  })();
  return loading;
}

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
  if (msg) { Sfx.play('save'); toast(msg); }
  flush();
}

function setChecked(ids, value) {
  const list = ids.map(findRow).filter(Boolean).map(r => ({ ...r, check: value }));
  if (list.length) { commitRows(list); Sfx.play(value ? 'check' : 'tap'); }
}

function deleteRows(list) {
  if (!list.length) return;
  const ids = list.map(r => r.id);
  ids.forEach(id => hiding.add(id));
  dropLocal(ids);
  saveCache();
  renderAll();
  Sfx.play('del');
  toast(list.length > 1 ? 'Đã xóa ' + list.length + ' ca' : 'Đã xóa ca', {
    label: 'Hoàn tác',
    ms: 6000,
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
  const rank = $('rkSel').value, from = $('rkFrom').value;
  if (!rank || !from) return toast('Chọn rank và ngày hiệu lực');
  let h = parseHist();
  if (!h.length && cfg.rank && from > SEED_FROM) h = [{ from: SEED_FROM, rank: cfg.rank }];
  h = h.filter(x => x.from !== from).concat({ from, rank }).sort((a, b) => a.from.localeCompare(b.from));
  await saveHist(h, 'Rank ' + rank + ' có hiệu lực từ ' + fmtFull(from));
}

async function saveCfg() {
  const c = {};
  document.querySelectorAll('#view [data-k]').forEach(i => {
    const v = i.value.trim();
    if (v !== String(cfg[i.dataset.k] || '').trim()) c[i.dataset.k] = v;
  });
  if (!Object.keys(c).length) return;
  try {
    await Api.saveProfile(c);
    cfg = { ...cfg, ...c };
    saveCache();
    toast('Đã lưu hồ sơ');
    renderAll();
  } catch (e) {
    if (e.code !== 'SESSION_EXPIRED') toast('Lỗi: ' + e.message);
  }
}

let cur = 'home', month = ymOf(new Date()), calSel = today(), rcYm = month;
let selMode = false;
const sel = new Set();
const flt = { q: '', type: '', st: '', bu: '', nolink: false, diff: false, all: false };
const NAV_KEY = 'gv_nav';
const fltCount = () => (flt.all ? 1 : 0) + (flt.bu ? 1 : 0) + (flt.nolink ? 1 : 0) + (flt.diff ? 1 : 0);
const resetFlt = () => Object.assign(flt, { q: '', type: '', st: '', bu: '', nolink: false, diff: false, all: false });
const saveNav = () => { try { sessionStorage.setItem(NAV_KEY, JSON.stringify({ cur, month, calSel, rcYm, flt })); } catch {} };
let editId = null, formType = '', repeatDows = new Set();
let hrText = '', rcTps = [], rcFilter = '', rcResult = [], lastViewKey = '', lpT = 0, lpFired = false, booting = false;
const skBlock = (h, w = '100%') => `<div class="sk" style="height:${h}px;width:${w}"></div>`;
const skeleton = () => '<div class="col-a">' + skBlock(40) + skBlock(138) + skBlock(76) + '</div><div class="col-b">' + skBlock(38) + '<div class="sk-list">' + Array.from({ length: 6 }, () => skBlock(56)).join('') + '</div></div>';
const TITLES = { home: 'Tổng quan', cal: 'Lịch', up: 'Sắp tới', set: 'Cài đặt', recon: 'Đối soát', profile: 'Hồ sơ & Rank', keys: 'Phím tắt', sound: 'Âm thanh & rung', trash: 'Thùng rác' };
const SUB = { keys: 'set', sound: 'set', trash: 'set' };
(function restoreNav() {
  cur = homeTab();
  try {
    const n = JSON.parse(sessionStorage.getItem(NAV_KEY) || 'null');
    if (!n || typeof n !== 'object') return;
    if (typeof n.cur === 'string' && n.cur in TITLES) cur = n.cur;
    if (/^\d{4}-\d{2}$/.test(n.month)) month = n.month;
    if (/^\d{4}-\d{2}-\d{2}$/.test(n.calSel)) calSel = n.calSel;
    if (/^\d{4}-\d{2}$/.test(n.rcYm)) rcYm = n.rcYm;
    if (n.flt && typeof n.flt === 'object') {
      ['q', 'type', 'st', 'bu'].forEach(k => { if (typeof n.flt[k] === 'string') flt[k] = n.flt[k]; });
      ['nolink', 'diff', 'all'].forEach(k => { flt[k] = n.flt[k] === true; });
      if (!['', 'da', 'chua'].includes(flt.st)) flt.st = '';
    }
  } catch {}
})();
const stKey = r => (r.check ? 'da' : 'chua');
const monthRows = () => rows.filter(r => r.date.startsWith(month));
const baseRows = () => monthRows().filter(r => r.date <= today());
const sumSal = l => l.reduce((s, r) => s + (r.salary || 0), 0);
const sumSt = l => l.reduce((s, r) => s + stOf(r.start, r.end), 0);

function basicOk(r, skipSt) {
  if (flt.type && r.type !== flt.type) return false;
  if (!skipSt && flt.st && stKey(r) !== flt.st) return false;
  if (flt.bu && r.bu !== flt.bu) return false;
  if (flt.nolink && (r.link || r.cancel)) return false;
  if (flt.diff) { const e = calcSalary(r); if (!(e && e !== r.salary)) return false; }
  const q = flt.q.trim().toLowerCase();
  if (q) {
    const hay = [r.date, fmtFull(r.date), r.type, r.bu, r.shift, r.classCode, r.note, r.start, r.end].join(' ').toLowerCase();
    if (!q.split(/\s+/).every(w => hay.includes(w))) return false;
  }
  return true;
}

function syncTypes() {
  TYPES = [...new Set([...ranks.map(r => r.type), ...rows.map(r => r.type)].filter(Boolean))];
}

function item(r) {
  const url = safeUrl(r.link);
  const fut = r.date > today();
  const exp = calcSalary(r);
  const warn = exp && exp !== r.salary ? `<span class="warn" title="Lương đã lưu khác đơn giá theo rank">!</span>` : '';
  const shiftTxt = r.shift && r.shift.replace(/\s/g, '') !== (r.start || '') + '-' + (r.end || '') ? r.shift : '';
  const sub = [shiftTxt, r.classCode, r.students ? r.students + ' HV' : '', r.note].filter(Boolean).join(' · ');
  return `<div class="it${r.cancel ? ' is-cancel' : ''}${sel.has(r.id) ? ' picked' : ''}" data-id="${esc(r.id)}" style="--th:${hue(r.type)}">
    ${selMode ? `<span class="pick-box">${ico('check')}</span>` : ''}
    <div class="it-time"><b>${esc(r.start) || '—'}</b><span>${esc(r.end)}</span></div>
    <div class="it-body">
      <div class="it-top"><span class="tag">${esc(r.type)}</span>${r.cancel ? '<span class="tag cancel">Cancel</span>' : ''}${fut ? '<span class="tag fut">Sắp tới</span>' : ''}<span class="it-bu">${esc(r.bu)}</span></div>
      ${sub ? `<div class="it-sub">${esc(sub)}</div>` : ''}
      ${url ? `<div class="it-sub"><a href="${esc(url)}" target="_blank" rel="noopener">LMS ↗</a></div>` : ''}
    </div>
    <div class="it-side"><b>${mny(r.salary)}${warn}</b>${selMode ? '' : `<button type="button" class="chk${r.check ? ' on' : ''}" data-act="chk" aria-label="Check">${ico('check')}</button>`}</div>
  </div>`;
}

function dayGroups(list, big = false) {
  const by = {};
  const t = today();
  list.forEach(r => (by[r.date] = by[r.date] || []).push(r));
  return Object.keys(by).map(d => `<div class="day"><div class="day-h"><b>${fmtDate(d)}</b>${d === t ? '<span class="today-tag">Hôm nay</span>' : ''}<span class="sum">${by[d].length} ca · ${mny(sumSal(by[d]))}</span></div><div class="day-items">${by[d].map(item).join('')}</div></div>`).join('');
}

function periodBar(label, opts = {}) {
  return `<div class="period"><button class="nav" data-act="prev" aria-label="Trước">${ico('back')}</button>`
    + (opts.pick === false ? `<div class="pm">${label}</div>` : `<button class="pm" data-act="pickMonth">${label}${ico('caret')}</button>`)
    + `<button class="nav" data-act="next" aria-label="Sau">${ico('chev')}</button><button class="today" data-act="goToday">${opts.today || 'Hôm nay'}</button></div>`;
}

const nthWeekdayIn = (iso, ym) => {
  const d = parseYmd(iso), [y, m] = ym.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const day = 1 + (d.getDay() - first.getDay() + 7) % 7 + Math.floor((d.getDate() - 1) / 7) * 7;
  return day <= new Date(y, m, 0).getDate() ? ym + '-' + pad(day) : '';
};
const prevMonthPlan = () => rows.filter(r => r.date.startsWith(stepMonth(month, -1))).map(r => ({ r, date: nthWeekdayIn(r.date, month) })).filter(x => x.date);

async function copyPrevMonth() {
  const plan = prevMonthPlan();
  if (!plan.length) return;
  if (!(await showConfirm('Sao chép ' + plan.length + ' ca từ ' + monthLabel(stepMonth(month, -1)).toLowerCase() + ' sang ' + monthLabel(month).toLowerCase() + '?', 'Sao chép tháng trước'))) return;
  const out = plan.map(({ r, date }) => {
    const n = { ...r, id: newId(), date, cancel: false, check: false };
    n.pct = pctOf(n);
    n.salary = calcSalary(n);
    return n;
  });
  const bad = out.filter(r => missingOf(r).length);
  if (bad.length) return toast(bad.length + ' ca thiếu thông tin bắt buộc, hãy bổ sung ca gốc trước', { ms: 5000 });
  commitRows(out, 'Đã sao chép ' + out.length + ' ca');
}

function emptyHtml() {
  if (flt.q.trim() || flt.type || flt.st || fltCount()) return '<div class="empty"><b>Không có ca khớp</b></div>';
  const plan = prevMonthPlan();
  return `<div class="empty"><b>Chưa có ca</b><button type="button" class="btn primary" data-act="add">Thêm ca</button>${plan.length ? '<button type="button" class="btn" data-act="copyPrev">Sao chép tháng trước</button>' : ''}</div>`;
}

const leftTxt = ms => {
  const m = Math.round(ms / 60000);
  if (m < 60) return 'Còn ' + m + ' phút';
  if (m < 1440) return 'Còn ' + Math.floor(m / 60) + ' giờ' + (m % 60 ? ' ' + (m % 60) + ' phút' : '');
  const d = Math.floor(m / 1440);
  return d === 1 ? 'Ngày mai' : 'Còn ' + d + ' ngày';
};

function fillNext() {
  const el = $('nx');
  if (!el) return;
  const now = new Date();
  const when = r => new Date(r.date + 'T' + r.start + ':00') - now;
  const live = rows.find(r => !r.cancel && r.start && r.end && when(r) <= 0 && new Date(r.date + 'T' + r.end + ':00') > now);
  const nxt = live || rows.filter(r => !r.cancel && r.start && when(r) > 0).sort((a, b) => when(a) - when(b))[0];
  if (!nxt) { el.hidden = true; return; }
  el.hidden = false;
  const url = safeUrl(nxt.link);
  el.innerHTML = `<div class="nx-l"><span class="nx-tag">${live ? 'Đang diễn ra' : 'Ca tiếp theo'}</span><span class="nx-t">${esc(nxt.start)} – ${esc(nxt.end)}</span><span class="nx-m">${fmtDate(nxt.date)}${nxt.bu ? ' · ' + esc(nxt.bu) : ''}${nxt.type ? ' · ' + esc(nxt.type) : ''}</span></div>`
    + `<div class="nx-r"><span class="nx-left">${live ? 'Đang trực' : leftTxt(when(nxt))}</span><b>${mny(nxt.salary)}</b>${url ? `<a class="btn primary" href="${esc(url)}" target="_blank" rel="noopener">Mở LMS</a>` : ''}</div>`;
}

const kindOf = r => (['TA', 'LEC'].includes(String(r.type).toUpperCase()) ? 'CLASS' : 'OFFICE_HOURS');
const roleOf = r => ({ FIXED: 'Fixed', MAKEUP: 'Makeup' }[String(r.type).toUpperCase()] || r.type);
const ohOf = r => r.classCode || (String(r.type).toUpperCase() === 'FIXED' ? 'Trực trải nghiệm' : '—');
const congOf = r => String(Math.round(stOf(r.start, r.end) * 10) / 10).replace('.', ',');
const byTps = (a, b) => b.date.localeCompare(a.date) || (b.start || '').localeCompare(a.start || '');

function tRow(r) {
  const url = safeUrl(r.link);
  const exp = calcSalary(r);
  const warn = exp && exp !== r.salary ? `<span class="warn" title="Lương đã lưu khác đơn giá theo rank">!</span>` : '';
  return `<tr class="rw${r.cancel ? ' is-cancel' : ''}${sel.has(r.id) ? ' picked' : ''}" data-id="${esc(r.id)}">`
    + `<td class="c ic-c">${selMode ? `<span class="pick-box">${ico('check')}</span>` : `<span class="eye-i">${ico('eye')}</span>`}</td>`
    + `<td class="tm">${esc(r.start) || '—'} ${fmtFull(r.date)}</td>`
    + `<td>${kindOf(r)}</td><td>${esc(roleOf(r))}</td>`
    + `<td>${esc(ohOf(r))}${url ? ` <a href="${esc(url)}" target="_blank" rel="noopener">LMS ↗</a>` : ''}</td>`
    + `<td>${esc(r.bu) || '—'}</td><td class="c">${r.cancel ? 0 : Number(r.students) || 0}</td><td class="c">${congOf(r)}</td>`
    + `<td class="sal">${mny(r.salary)}${warn}</td>`
    + `<td class="c"><button type="button" class="st-pill ${r.check ? 'ok' : 'no'}" data-act="chk" aria-pressed="${r.check ? 'true' : 'false'}">${r.check ? 'Checked' : 'Unchecked'}</button>${r.cancel ? ' <span class="tag cancel">Cancel</span>' : ''}</td></tr>`;
}

function tableHtml(list) {
  const LIM = 300;
  return '<table class="tps-tbl"><thead><tr><th class="ic-c"></th><th>Thời gian</th><th>Loại</th><th>Vai trò</th><th>Lớp/OH</th><th>Cơ sở</th><th class="c">Students</th><th class="c">Công</th><th>Lương</th><th class="c">Trạng thái</th></tr></thead><tbody>'
    + list.slice(0, LIM).map(tRow).join('') + '</tbody></table>'
    + (list.length > LIM ? `<p class="hint more">Hiển thị ${LIM}/${list.length} ca mới nhất · thu hẹp bộ lọc để xem thêm.</p>` : '');
}

function statsHtml(list) {
  const ck = list.filter(r => r.check), n = list.length;
  const cls = new Set(list.map(r => r.classCode).filter(Boolean)).size;
  const oh = list.filter(r => kindOf(r) === 'OFFICE_HOURS').length;
  return `<div class="stat-grid"><div class="stat"><span>Tổng số</span><b>${n}</b></div>`
    + `<div class="stat ok"><span>Checked</span><b>${ck.length}</b></div>`
    + `<div class="stat"><span>Unchecked</span><b>${n - ck.length}</b></div>`
    + `<div class="stat dim"><span>Giờ đã check</span><b class="pri">${sumSt(ck).toFixed(1)}</b></div>`
    + `<div class="stat sal"><span>Lương dự tính</span><button type="button" class="eye-b" data-act="sal" aria-label="${showSal ? 'Ẩn lương' : 'Xem lương'}">${ico(showSal ? 'eye' : 'eyeOff')}</button><b class="pri">${mny(sumSal(list))}</b></div></div>`
    + `<div class="stat-sub"><div>Lớp học: <b>${cls}</b></div><div>Office hours (Makeup/Trial/Fixed): <b>${oh}</b></div><div>Tỷ lệ check: <b>${n ? (ck.length / n * 100).toFixed(1) : '0.0'}%</b></div></div>`;
}

function fillList() {
  const el = $('hList');
  if (!el) return;
  const scope = (flt.all ? rows : monthRows()).filter(r => basicOk(r, true));
  const list = scope.filter(r => !flt.st || stKey(r) === flt.st).sort(byTps);
  $('hStats').innerHTML = statsHtml(scope);
  el.innerHTML = list.length ? tableHtml(list) : emptyHtml();
}

function typeCard(list) {
  const by = {};
  list.filter(r => !r.cancel).forEach(r => { (by[r.type] = by[r.type] || []).push(r); });
  const ks = Object.keys(by).sort((p, q) => sumSal(by[q]) - sumSal(by[p]));
  if (!ks.length) return '';
  const total = ks.reduce((s, k) => s + sumSal(by[k]), 0);
  return `<section class="card"><div class="head"><h3>Theo loại trực</h3></div>${ks.map(k => {
    const sal = sumSal(by[k]), hv = by[k].reduce((s, r) => s + (r.students || 0), 0);
    const share = total > 0 ? Math.round(sal / total * 100) : 0;
    const meta = [by[k].length + ' ca', fmtSt(sumSt(by[k])) + ' giờ', hv ? hv + ' HV' : '', showSal && total > 0 ? share + '%' : ''].filter(Boolean).join(' · ');
    return `<div class="brk-row" style="--th:${hue(k)}"><span class="tag">${esc(k)}</span><span class="muted">${meta}</span><b>${mny(sal)}</b></div>`
      + (showSal && total > 0 ? `<div class="brk-bar" style="--th:${hue(k)}"><i style="width:${Math.max(share, 2)}%"></i></div>` : '');
  }).join('')}</section>`;
}

function fltHtml() {
  const chip = (act, v, label, on) => `<button type="button" class="chip${on ? ' on' : ''}" data-act="${act}" data-v="${esc(v)}">${esc(label)}</button>`;
  const bus = [...new Set([...BUS.map(b => b.bu), ...rows.map(r => r.bu)].filter(Boolean))];
  return `<div class="f"><span>Phạm vi</span><div class="chips">${chip('fscope', 'm', 'Tháng đang xem', !flt.all)}${chip('fscope', 'a', 'Tất cả các tháng', flt.all)}</div></div>`
    + (bus.length ? `<div class="f"><span>Cơ sở</span><div class="chips">${chip('fbu', '', 'Tất cả', !flt.bu)}${bus.map(b => chip('fbu', b, b, flt.bu === b)).join('')}</div></div>` : '')
    + `<div class="f"><span>Cần xử lý</span><div class="chips">${chip('fflag', 'nolink', 'Thiếu link LMS', flt.nolink)}${chip('fflag', 'diff', 'Lương lệch đơn giá', flt.diff)}</div></div>`;
}
function openFlt() {
  $('fltBody').innerHTML = fltHtml();
  if (!$('fltDlg').open) $('fltDlg').showModal();
}
function refreshFlt() {
  $('fltBody').innerHTML = fltHtml();
  renderAll();
}

function vSound() {
  const s = Sfx.get();
  const sw = (k, label, on) => `<label class="switch"><input type="checkbox" data-fx="${k}"${on ? ' checked' : ''} /><i></i><span>${label}</span></label>`;
  const opts = c => FX_STYLES.map(([v, l]) => `<option value="${v}"${c === v ? ' selected' : ''}>${l}</option>`).join('');
  const list = FX_EVENTS.map(([k, label]) => `<div class="fx-row"><span>${label}</span><select data-fxev="${k}" aria-label="${label}">${opts(s.ev[k])}</select><button type="button" class="btn sm" data-act="fxTest" data-v="${k}">Nghe thử</button></div>`).join('');
  return `<div class="card"><div class="head"><h3>Âm thanh &amp; rung</h3><button type="button" class="btn sm" data-act="fxReset">Mặc định</button></div>`
    + sw('on', 'Bật âm thanh', s.on) + sw('haptic', 'Rung khi thao tác (Android)', s.haptic)
    + `<label class="f"><span>Âm lượng · <b id="fxVolN">${Math.round(s.vol * 100)}%</b></span><input type="range" data-fx="vol" min="0" max="100" step="5" value="${Math.round(s.vol * 100)}" /></label></div>`
    + `<div class="card"><div class="head"><h3>Kiểu âm theo sự kiện</h3></div>${list}</div>`;
}

function vHome() {
  const nm = cfg.hoTen || 'Giáo viên';
  const seg = [['', 'All'], ['da', 'Checked'], ['chua', 'Unchecked']]
    .map(([v, l]) => `<button type="button" class="${flt.st === v ? 'on' : ''}" data-act="fst" data-v="${v}">${l}</button>`).join('');
  const typeOpts = '<option value="">Tất cả dữ liệu</option>' + TYPES.map(t => `<option value="${esc(t)}"${flt.type === t ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const tab = (act, v, ic, label, on) => `<button type="button" class="ptab${on ? ' on' : ''}" data-act="${act}"${v ? ` data-v="${v}"` : ''}>${ico(ic)}${label}</button>`;
  return '<div class="tps">'
    + `<section class="pf-card"><div class="pf-ban"><span class="pf-av">${esc(String(nm).trim().charAt(0).toUpperCase() || 'G')}</span><div class="pf-nm"><b>${esc(nm.toUpperCase())}</b><span>${esc(cfg.username || cfg.maLms || '')}</span></div><button type="button" class="btn sm pf-up" data-act="rkReload">Cập nhật</button></div>`
    + `<div class="pf-bar"><div class="pf-tabs">${tab('', '', 'recon', 'Kiểm tra công &amp; lương', true)}</div>`
    + periodBar(monthLabel(month), { today: 'Tháng này' }).replace('class="period"', 'class="period pf-period"') + '</div></section>'
    + '<section class="next" id="nx" hidden></section>'
    + `<section class="tps-card"><div class="tps-head"><div><h2>Công đã check của bạn</h2><p>${flt.all ? 'Tất cả các tháng' : esc(monthLabel(month))}</p></div>`
    + `<div class="tps-ctl"><div class="seg">${seg}</div><select id="typeSel" aria-label="Loại dữ liệu">${typeOpts}</select></div></div>`
    + '<div id="hStats"></div>'
    + `<div class="tools"><label class="search">${ico('search')}<input type="search" id="q" placeholder="Tìm ca" value="${esc(flt.q)}" autocomplete="off" /></label><button type="button" class="btn sm${fltCount() ? ' primary' : ''}" data-act="openFlt">${ico('filter')}Lọc${fltCount() ? ' · ' + fltCount() : ''}</button><button type="button" class="btn sm${selMode ? ' primary' : ''}" data-act="selMode">Chọn</button></div>`
    + '<div class="tps-scroll" id="hList"></div></section>'
    + typeCard(monthRows()) + '</div>';
}

function vCal() {
  const [y, m] = month.split('-').map(Number);
  const ws = weekStart();
  const lead = (new Date(y, m - 1, 1).getDay() - ws + 7) % 7;
  const days = new Date(y, m, 0).getDate();
  const total = Math.ceil((lead + days) / 7) * 7;
  const by = {};
  rows.filter(r => r.date.startsWith(month)).forEach(r => (by[r.date] = by[r.date] || []).push(r));
  if (!calSel.startsWith(month)) calSel = today().startsWith(month) ? today() : month + '-01';
  const t = today();
  let cells = '';
  for (let i = 0; i < total; i++) {
    const d = i - lead + 1;
    if (d < 1 || d > days) { cells += '<div class="cal-cell off"></div>'; continue; }
    const iso = month + '-' + pad(d), a = (by[iso] || []).slice().sort(byDateAsc);
    const evs = a.slice(0, 3).map(r => `<span class="cal-ev${r.cancel ? ' x' : ''}" style="--th:${hue(r.type)}"><b>${esc(r.start)}</b><span>${esc([r.type, r.classCode || r.bu].filter(Boolean).join(' '))}</span></span>`).join('') + (a.length > 3 ? `<span class="cal-more">+${a.length - 3} ca</span>` : '');
    const dots = a.slice(0, 3).map(r => `<i style="--th:${hue(r.type)}"></i>`).join('') + (a.length > 3 ? `<em>+${a.length - 3}</em>` : '');
    cells += `<button type="button" class="cal-cell${a.length ? ' has' : ''}${iso === t ? ' today' : ''}${iso === calSel ? ' sel' : ''}" data-act="calDay" data-d="${iso}"><span class="d">${d}</span><span class="cal-dots">${dots}</span><span class="cal-n">${a.length ? a.length + ' ca' : ''}</span><span class="cal-evs">${evs}</span></button>`;
  }
  const day = (by[calSel] || []).slice().sort(byDateAsc);
  const ml = baseRows();
  const mChk = ml.filter(r => r.check).length;
  const heroH = `<section class="hero"><span class="lb">Lương ${monthLabel(month).toLowerCase()}</span><b class="amt">${mny(sumSal(ml))}</b><div class="mini"><span><b>${ml.length}</b>ca</span><span><b>${fmtSt(sumSt(ml))}</b>giờ</span><span><b>${mChk}/${ml.length}</b>đã check</span></div></section>`;
  return '<div class="col-a">' + periodBar(monthLabel(month)) + heroH
    + `<div class="cal-day"><div class="day-h"><b>${fmtDate(calSel)}</b>${calSel === t ? '<span class="today-tag">Hôm nay</span>' : ''}<span class="sum">${day.length ? day.length + ' ca · ' + mny(sumSal(day)) : ''}</span></div>`
    + `<div class="day-items">${day.map(item).join('')}</div><button type="button" class="btn primary block" style="margin-top:12px" data-act="addDate">Thêm ca</button></div></div>`
    + `<div class="col-b"><div class="cal"><div class="cal-wd">${(ws ? ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] : ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']).map(x => `<span>${x}</span>`).join('')}</div><div class="cal-grid">${cells}</div></div></div>`;
}

function vUp() {
  const list = rows.filter(r => r.date > today()).sort(byDateAsc);
  if (!list.length) return '<div class="empty"><b>Chưa có ca sắp tới</b><button type="button" class="btn primary" data-act="add">Thêm ca</button></div>';
  const groups = {};
  list.forEach(r => (groups[r.date.slice(0, 7)] = groups[r.date.slice(0, 7)] || []).push(r));
  const keys = Object.keys(groups);
  const sum = `<section class="hero"><span class="lb">Dự kiến sắp tới</span><b class="amt">${mny(sumSal(list))}</b><div class="mini"><span><b>${list.length}</b>ca</span><span><b>${fmtSt(sumSt(list))}</b>giờ</span><span><b>${keys.length}</b>tháng</span></div></section>`;
  const brk = `<section class="card"><div class="head"><h3>Theo tháng</h3></div>${keys.map(k => `<div class="brk-row"><span>${monthLabel(k)}</span><span class="muted">${groups[k].length} ca</span><b>${mny(sumSal(groups[k]))}</b></div>`).join('')}</section>`;
  return '<div class="col-a">' + sum + brk + '</div><div class="col-b">' + keys.map(k => `<div class="up-m">${monthLabel(k)}<em>${groups[k].length} ca</em></div>${dayGroups(groups[k])}`).join('') + '</div>';
}

function vSet() {
  const now = rankAt(today());
  const row = (act, v, ic, label, cls = '') => `<button type="button" class="${cls}" data-act="${act}"${v ? ` data-v="${v}"` : ''}><span class="mi">${ico(ic)}</span>${label}<span class="chev">${ico('chev')}</span></button>`;
  const th = document.documentElement.getAttribute('data-theme') || 'auto';
  const seg = [['auto', 'Tự động'], ['light', 'Sáng'], ['dark', 'Tối']].map(([v, l]) => `<button type="button" class="${th === v ? 'on' : ''}" data-act="theme" data-v="${v}">${l}</button>`).join('');
  const acCur = GVUI.A.includes(GVUI.get('gv_ac')) ? GVUI.get('gv_ac') : 'red', densCur = ['compact', 'roomy'].includes(GVUI.get('gv_dens')) ? GVUI.get('gv_dens') : 'normal';
  const AC_HEX = { red: '#c4161c', blue: '#2a58c2', teal: '#1f9aab', violet: '#7b3fc4' }, AC_LB = { red: 'Đỏ', blue: 'Xanh dương', teal: 'Xanh ngọc', violet: 'Tím' };
  const swAc = GVUI.A.map(v => `<button type="button" class="${acCur === v ? 'on' : ''}" data-act="uiAc" data-v="${v}" style="background:${AC_HEX[v]}" aria-label="${AC_LB[v]}" title="${AC_LB[v]}"></button>`).join('');
  const seg2 = (act, cur2, list) => list.map(([v, l]) => `<button type="button" class="${cur2 === v ? 'on' : ''}" data-act="${act}" data-v="${v}">${l}</button>`).join('');
  const segDens = seg2('uiDens', densCur, [['compact', 'Gọn'], ['normal', 'Vừa'], ['roomy', 'Thoải mái']]);
  const segHome = seg2('uiHome', homeTab(), [['home', 'Tổng quan'], ['cal', 'Lịch'], ['up', 'Sắp tới']]);
  const segWs = seg2('uiWs', weekStart() ? 'mon' : 'sun', [['mon', 'Thứ 2'], ['sun', 'Chủ nhật']]);
  const hideOn = GVUI.get('gv_hide') !== '0', lockCur = lockMin();
  const segHide = [['1', 'Bật', hideOn], ['0', 'Tắt', !hideOn]].map(([v, l, on]) => `<button type="button" class="${on ? 'on' : ''}" data-act="secHide" data-v="${v}">${l}</button>`).join('');
  const segLock = [[0, 'Tắt'], [1, '1 phút'], [5, '5 phút'], [15, '15 phút']].map(([v, l]) => `<button type="button" class="${lockCur === v ? 'on' : ''}" data-act="secLock" data-v="${v}">${l}</button>`).join('');
  const fsCur = parseInt(GVUI.get('gv_fs'), 10) || 100, ffCur = GVUI.get('gv_ff') || 'default';
  const segFs = GVUI.S.map(([v, l]) => `<button type="button" class="${fsCur === v ? 'on' : ''}" data-act="uiFs" data-v="${v}">${l}</button>`).join('');
  const segFf = GVUI.F.map(([v, l, fam]) => `<button type="button" class="${ffCur === v ? 'on' : ''}" data-act="uiFf" data-v="${v}" style="font-family:${fam}">${l}</button>`).join('');
  return '<div class="tps narrow">' + `<div class="me-card"><span class="avatar">${esc(initials(cfg.hoTen))}</span><div><div class="nm">${esc(cfg.hoTen || 'Giáo viên')}</div><div class="cd">${esc(cfg.maLms || '')}</div></div>${now ? `<span class="rk">${esc(now)}</span>` : ''}</div>`
    + `<div class="card"><div class="head"><h3>Giao diện</h3><button type="button" class="btn sm" data-act="uiReset">Đặt lại chữ</button></div><div class="seg wide">${seg}</div>`
    + `<div class="ui-lb">Cỡ chữ</div><div class="seg wide s4">${segFs}</div>`
    + `<div class="ui-lb">Phông chữ</div><div class="seg wide s4">${segFf}</div>`
    + `<div class="ui-prev"><b>${esc(cfg.hoTen || 'Giáo viên')} · 08:23</b><span>Xem trước cỡ chữ và phông chữ</span></div></div>`
    + `<div class="card"><div class="head"><h3>Hiển thị</h3></div>`
    + `<div class="ui-lb" style="margin-top:0">Màu nhấn</div><div class="ui-sw">${swAc}</div>`
    + `<div class="ui-lb">Mật độ danh sách</div><div class="seg wide">${segDens}</div>`
    + `<div class="ui-lb">Tab mở mặc định</div><div class="seg wide">${segHome}</div>`
    + `<div class="ui-lb">Tuần bắt đầu từ</div><div class="seg wide">${segWs}</div></div>`
    + syncCard()
    + `<div class="card"><div class="head"><h3>Bảo mật lương</h3></div>`
    + `<div class="ui-lb" style="margin-top:0">Tự ẩn lương khi rời app</div><div class="seg wide">${segHide}</div>`
    + `<div class="ui-lb">Khóa khi quay lại sau</div><div class="seg wide s4">${segLock}</div>`
    + `<p class="hint" style="margin-top:12px">Khóa sẽ hỏi lại mật khẩu khi bạn rời app quá thời gian đã chọn. Đây là lớp che riêng tư trên máy, không mã hóa dữ liệu lưu trên thiết bị.</p></div>`
    + `<div class="menu">${row('go', 'keys', 'key', 'Phím tắt')}${row('go', 'sound', 'sound', 'Âm thanh &amp; rung')}${row('go', 'trash', 'trash', 'Thùng rác')}${row('logout', '', 'out', 'Đăng xuất', 'out')}</div>` + '</div>';
}

function vProfile() {
  const t = today(), now = rankAt(t), h = parseHist();
  const fields = FIELDS.map(([k, l, ty]) => {
    const v = cfg[k] || '';
    const lock = LOCK_KEYS.includes(k) && v;
    return `<label class="f"><span>${l}</span><input data-k="${k}" type="text"${ty === 'date' ? ' data-pk="date"' : ''} value="${esc(v)}"${lock ? ' readonly class="ro"' : ''} autocomplete="off" /></label>`;
  }).join('');
  const rankOpts = [...new Set(ranks.map(r => r.rank))].map(n => `<option value="${esc(n)}"${n === now ? ' selected' : ''}>${esc(n)}</option>`).join('');
  const curFrom = (h.filter(y => y.from <= t).pop() || h[0] || {}).from;
  const hist = h.length ? `<table class="tbl"><thead><tr><th>Từ ngày</th><th>Rank</th><th></th></tr></thead><tbody>${[...h].reverse().map(x => `<tr><td>${x.from <= SEED_FROM ? 'Trước đó' : fmtFull(x.from)}</td><td><b>${esc(x.rank)}</b>${x.from === curFrom ? ' <span class="tag" style="--th:150">Hiện tại</span>' : ''}</td><td class="n"><button type="button" class="btn sm danger" data-act="delRank" data-from="${esc(x.from)}">Xóa</button></td></tr>`).join('')}</tbody></table>` : '';
  const mine = now ? ranks.filter(r => r.rank === now) : [];
  const price = mine.length ? `<table class="tbl"><thead><tr><th>Phân loại</th><th class="n">Đơn giá</th><th class="c">%</th></tr></thead><tbody>${mine.map(r => `<tr><td>${esc(r.type)}</td><td class="n">${money(r.rate)}${r.flat ? ' / ca' : '/giờ'}</td><td class="c">${r.usePct ? 'Có' : 'Không'}</td></tr>`).join('')}</tbody></table>` : '';
  return `<div class="card"><div class="head"><h3>Thông tin cá nhân</h3></div>${fields}<button type="button" class="btn primary block" id="cfgSave" data-act="saveCfg" disabled>Lưu thông tin</button></div>`
    + `<div class="card"><div class="head"><h3>Rank</h3><span class="tag" style="--th:0">${esc(now || 'Chưa chọn')}</span></div>`
    + `<div class="row2"><label class="f"><span>Rank mới</span><select id="rkSel"><option value="">Chọn</option>${rankOpts}</select></label><label class="f"><span>Hiệu lực từ</span><input type="text" data-pk="date" id="rkFrom" value="${t}" /></label></div>`
    + `<button type="button" class="btn primary block" data-act="applyRank">Áp dụng</button>${hist ? `<div class="scroll-x" style="margin-top:14px">${hist}</div>` : ''}</div>`
    + `<div class="card"><div class="head"><h3>${now ? 'Đơn giá · Rank ' + esc(now) : 'Đơn giá'}</h3><button type="button" class="btn sm" data-act="rkReload">Tải lại</button></div>${price ? `<div class="scroll-x">${price}</div>` : ''}</div>`;
}

const DEFAULT_KEYS = [
  ['home', 'Tổng quan', '1'], ['cal', 'Lịch', '2'], ['up', 'Sắp tới', '3'], ['profile', 'Hồ sơ', '4'], ['recon', 'Đối soát', '5'], ['set', 'Cài đặt', '6'],
  ['add', 'Thêm ca', 'N'], ['prev', 'Tháng / năm trước', '←'], ['next', 'Tháng / năm sau', '→'], ['sal', 'Xem / ẩn lương', 'S'], ['find', 'Tìm kiếm', 'F'],
  ['all', 'Chọn tất cả', 'A'], ['check', 'Check / bỏ check', 'C'], ['dup', 'Nhân đôi', 'D'], ['del', 'Xóa', 'Del']
];
const keysOk = () => DEFAULT_KEYS.every(([id]) => KEYS[id]);
const keyOf = id => (keysOk() && KEYS[id]) || (DEFAULT_KEYS.find(x => x[0] === id) || [])[2] || '';
const normKey = e => {
  if (e.key === 'ArrowLeft') return '←';
  if (e.key === 'ArrowRight') return '→';
  if (e.key === 'Delete' || e.key === 'Backspace') return 'Del';
  return e.key.length === 1 ? e.key.toUpperCase() : '';
};

let syncChk = null, syncChkBusy = false;
const sameRow = (a, b) => ['date', 'type', 'bu', 'shift', 'start', 'end', 'link', 'note', 'classCode'].every(k => String(a[k] ?? '').trim() === String(b[k] ?? '').trim())
  && (Number(a.salary) || 0) === (Number(b.salary) || 0) && (Number(a.students) || 0) === (Number(b.students) || 0)
  && !!a.cancel === !!b.cancel && !!a.check === !!b.check;

async function verifySync() {
  if (syncChkBusy) return;
  if (!navigator.onLine) return toast('Đang offline');
  syncChkBusy = true;
  renderAll();
  try {
    if (queue.length) await flush();
    if (queue.length) {
      syncChk = { at: Date.now(), pending: queue.length };
    } else {
      const d = await Api.bootstrap('');
      const srvRows = d.rows || [];
      const srv = new Map(srvRows.map(r => [r.id, r]));
      const loc = new Map(rows.map(r => [r.id, r]));
      syncChk = {
        at: Date.now(),
        total: rows.length,
        onlyLocal: rows.filter(r => !srv.has(r.id) && !hiding.has(r.id)),
        onlySrv: srvRows.filter(r => !loc.has(r.id) && !hiding.has(r.id)),
        diff: rows.filter(r => srv.has(r.id) && !sameRow(r, srv.get(r.id)))
      };
    }
  } catch (e) {
    syncChk = e.code === 'SESSION_EXPIRED' ? null : { at: Date.now(), err: e.message || 'Lỗi không xác định' };
  }
  syncChkBusy = false;
  renderAll();
}

function syncCard() {
  const n = queue.length, c = syncChk;
  let st = n ? `<p class="hint sync-bad">Còn ${n} thay đổi chưa gửi lên Google Sheet. Đừng đóng tab cho đến khi chip trên cùng báo "Đã đồng bộ".</p>`
    : `<p class="hint">Mọi thay đổi trên máy đã được gửi${lastSyncAt ? ' · lần gần nhất ' + hhmm(lastSyncAt) : ''}.</p>`;
  let res = '';
  if (c) {
    if (c.err) res = `<p class="hint sync-bad">Không kiểm tra được: ${esc(c.err)}</p>`;
    else if (c.pending) res = `<p class="hint sync-bad">Còn ${c.pending} thay đổi chưa gửi được, chưa thể so sánh. Kiểm tra mạng rồi thử lại.</p>`;
    else {
      const bad = c.onlyLocal.length + c.onlySrv.length + c.diff.length;
      if (!bad) res = `<p class="hint sync-ok">Khớp hoàn toàn: ${c.total} ca trên máy giống Google Sheet (lúc ${hhmm(c.at)}).</p>`;
      else {
        const ln = (t, l) => (l.length ? `<li>${t}: <b>${l.length}</b> ca${l.length <= 3 ? ' (' + l.map(r => esc(fmtFull(r.date))).join(', ') + ')' : ''}</li>` : '');
        res = `<p class="hint sync-bad">Có chênh lệch (lúc ${hhmm(c.at)}):</p><ul class="sync-list">${ln('Chỉ có trên máy', c.onlyLocal)}${ln('Chỉ có trên Sheet', c.onlySrv)}${ln('Khác nội dung', c.diff)}</ul>`
          + `<div class="sync-btns">${c.onlyLocal.length + c.diff.length ? '<button type="button" class="btn sm" data-act="syncPush">Gửi bản trên máy lên Sheet</button>' : ''}${c.onlySrv.length + c.diff.length ? '<button type="button" class="btn sm" data-act="syncPull">Lấy bản từ Sheet về máy</button>' : ''}</div>`;
      }
    }
  }
  return `<div class="card"><div class="head"><h3>Đồng bộ Google Sheet</h3><button type="button" class="btn sm" data-act="syncCheck"${syncChkBusy ? ' disabled' : ''}>${syncChkBusy ? 'Đang kiểm tra…' : 'Kiểm tra'}</button></div>${st}${res}</div>`;
}

let trashList = null, trashErr = '', trashBusy = false;

async function loadTrash() {
  trashBusy = true;
  trashErr = '';
  try {
    trashList = await Api.trash();
  } catch (e) {
    if (e.code === 'SESSION_EXPIRED') { trashBusy = false; return; }
    trashErr = e.message || 'Không tải được thùng rác';
  }
  trashBusy = false;
  if (cur === 'trash') renderAll();
}

function vTrash() {
  const head = `<div class="card"><div class="head"><h3>Thùng rác</h3></div><p class="hint">Ca đã xóa được giữ 30 ngày trong tab THUNG_RAC của Google Sheet, sau đó tự dọn.</p></div>`;
  if (trashErr) return head + `<div class="empty"><b>${esc(trashErr)}</b><button type="button" class="btn" data-act="trashReload">Thử lại</button></div>`;
  if (trashList === null) return head + '<p class="hint" style="margin:14px 4px">Đang tải…</p>';
  if (!trashList.length) return head + '<div class="empty"><b>Thùng rác trống</b></div>';
  return head + trashList.map(r => {
    const t = r.start ? esc(r.start) + (r.end ? ' – ' + esc(r.end) : '') : '—';
    const sub = [r.type, r.bu, r.classCode].filter(Boolean).join(' · ');
    return `<div class="tr-it"><div class="tr-main"><b>${esc(fmtFull(r.date))} · ${t}</b><span>${esc(sub)}</span><em>Xóa lúc ${esc(r.deletedAt)}</em></div><button type="button" class="btn sm" data-act="restore" data-id="${esc(r.id)}">Khôi phục</button></div>`;
  }).join('');
}

function vKeys() {
  const list = DEFAULT_KEYS.map(([id, label]) => `<label class="key-row"><span>${esc(label)}</span><input class="key-in" data-kid="${id}" value="${esc(keyOf(id))}" readonly autocomplete="off" aria-label="${esc(label)}" /></label>`).join('');
  return `<div class="card"><div class="head"><h3>Phím tắt</h3><button type="button" class="btn sm" data-act="resetKeys">Mặc định</button></div><div class="key-grid">${list}</div><button type="button" class="btn primary block" data-act="saveKeys">Lưu phím tắt</button></div>`;
}

const RC = CONFIG.RECON;
const normS = s => String(s ?? '').normalize('NFC').trim().toLowerCase();
const toMin = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
const hmS = (h, m) => pad(h) + ':' + pad(m || 0);
const parseTime = s => { const m = String(s).match(/(\d{1,2})\s*[:h]\s*(\d{0,2})\s*(?:-|–|đến|to)\s*(\d{1,2})\s*[:h]?\s*(\d{0,2})/i); return m ? { start: hmS(m[1], m[2]), end: hmS(m[3], m[4]) } : null; };
const parseOne = s => { const m = String(s).match(/(\d{1,2})\s*[:h]\s*(\d{0,2})/); return m ? hmS(m[1], m[2]) : ''; };
const parseDateAny = (s, y) => {
  s = String(s);
  let m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return m[3] + '-' + pad(m[2]) + '-' + pad(m[1]);
  m = s.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
  m = s.match(/(\d{1,2})\/(\d{1,2})(?![\d/])/); return m ? y + '-' + pad(m[2]) + '-' + pad(m[1]) : '';
};
const numOf = v => Number(String(v ?? '').replace(/[^\d]/g, '')) || 0;

function parseHr(text, y) {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) throw new Error('Cần dán cả dòng tiêu đề và ít nhất 1 dòng dữ liệu');
  const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
  const cells = l => l.split(sep).map(x => x.trim().replace(/^"|"$/g, ''));
  const head = cells(lines[0]).map(normS), used = new Set(), idx = {};
  ['date', 'start', 'end', 'time', 'bu', 'type', 'salary'].forEach(k => {
    idx[k] = head.findIndex((h, i) => !used.has(i) && RC.aliases[k].some(a => h === a || h.includes(a)));
    if (idx[k] >= 0) used.add(idx[k]);
  });
  if (idx.date < 0) throw new Error('Không thấy cột ngày');
  return lines.slice(1).map(l => {
    const c = cells(l), date = parseDateAny(c[idx.date], y);
    if (!date) return null;
    const t = idx.start >= 0 ? { start: parseOne(c[idx.start]), end: idx.end >= 0 ? parseOne(c[idx.end]) : '' } : idx.time >= 0 ? parseTime(c[idx.time]) : null;
    return { date, start: t ? t.start : '', end: t ? t.end : '', bu: idx.bu >= 0 ? c[idx.bu] : '', type: idx.type >= 0 ? c[idx.type] : '', salary: idx.salary >= 0 ? numOf(c[idx.salary]) : 0 };
  }).filter(Boolean);
}

function compareHr(hr) {
  if (!hr.length) return [];
  const dates = hr.map(h => h.date).sort(), lo = dates[0], hi = dates[dates.length - 1];
  const pool = rows.filter(r => r.date >= lo && r.date <= hi), used = new Set(), out = [];
  hr.forEach(h => {
    const cand = pool.filter(r => !used.has(r.id) && r.date === h.date);
    const m = h.start ? cand.find(r => r.start === h.start) || cand.find(r => r.start && Math.abs(toMin(r.start) - toMin(h.start)) <= RC.timeToleranceMin) : (cand.length === 1 ? cand[0] : null);
    if (!m) return out.push({ s: 'hr', h, why: ['HR có, sổ chưa có'] });
    used.add(m.id);
    const why = [];
    if (h.end && m.end && h.end !== m.end) why.push('Giờ kết thúc: HR ' + h.end + ' ≠ ' + m.end);
    if (h.bu && m.bu && !normS(h.bu).includes(normS(m.bu)) && !normS(m.bu).includes(normS(h.bu))) why.push('Cơ sở: HR ' + h.bu + ' ≠ ' + m.bu);
    if (h.salary && Math.abs(h.salary - m.salary) > RC.salaryTolerance) why.push('Lương: HR ' + h.salary.toLocaleString('vi-VN') + ' ≠ ' + m.salary.toLocaleString('vi-VN'));
    out.push({ s: why.length ? 'diff' : 'ok', h, m, why });
  });
  pool.filter(r => !used.has(r.id)).forEach(m => out.push({ s: 'mine', h: { date: m.date, start: m.start, end: m.end, bu: m.bu }, m, why: [m.cancel ? 'Ca cancel, HR không tính' : 'Sổ có, HR chưa tính'] }));
  return out.sort((a, b) => a.h.date.localeCompare(b.h.date) || (a.h.start || '').localeCompare(b.h.start || ''));
}

const TPS_HEAD = /^\s*(\d{1,2}):(\d{2})\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/;
function parseTps(text) {
  const recs = [];
  let cur = null;
  text.split(/\r?\n/).forEach(l => {
    const m = l.match(TPS_HEAD);
    if (m) { cur = { m, parts: [l.slice(m[0].length)] }; recs.push(cur); }
    else if (cur) cur.parts.push(l);
  });
  return recs.map(({ m, parts }) => {
    const t = parts.join('\t').split('\t').map(x => x.trim()).filter(Boolean);
    if (!/^(OFFICE_HOURS|CLASS)$/i.test(t[0] || '')) return null;
    const rest = t.slice(6);
    const sal = rest.find(x => /^\d[\d.,\s]*(₫|đ|d)?$/i.test(x) && /\d{3}/.test(x));
    return {
      date: m[5] + '-' + pad(m[4]) + '-' + pad(m[3]),
      start: hmS(m[1], m[2]), end: '',
      kind: t[0].toUpperCase(), role: t[1] || '', lop: t[2] || '', bu: t[3] || '',
      students: Number(t[4]) || 0, cong: Number(String(t[5] || '').replace(',', '.')) || 0,
      tps: (t.find(x => /^(checked|unchecked)$/i.test(x)) || '').toLowerCase(),
      salary: sal ? numOf(sal) : 0, salTxt: sal ? '' : (rest.find(x => /rate/i.test(x)) || '')
    };
  }).filter(Boolean);
}

const monthEnd = ym => { const [y, m] = ym.split('-').map(Number); return ym + '-' + pad(new Date(y, m, 0).getDate()); };
const rcMonths = () => [...new Set(rcResult.map(x => x.h.date.slice(0, 7)))].sort();

function compareTps(list) {
  if (!list.length) return [];
  const dates = list.map(h => h.date).sort(), lo = dates[0].slice(0, 7) + '-01', hi = monthEnd(dates[dates.length - 1].slice(0, 7));
  const pool = rows.filter(r => r.date >= lo && r.date <= hi), used = new Set(), out = [];
  list.forEach(h => {
    const m = pool.find(r => !used.has(r.id) && r.date === h.date && r.start === h.start);
    if (!m) return out.push({ s: 'hr', h, bad: {}, alt: {}, why: ['TPS có, sổ chưa có ca này'] });
    used.add(m.id);
    h.end = m.end;
    const why = [], bad = {}, alt = {};
    const flag = (k, msg, a) => { bad[k] = 1; alt[k] = a; why.push(msg); };
    const stu = Number(m.cancel ? 0 : m.students) || 0;
    const c = Math.round(stOf(m.start, m.end) * 10) / 10;
    if (normS(m.type) !== normS(h.role)) flag('role', 'Sai vai trò', m.type);
    if (h.bu && normS(m.bu) !== normS(h.bu)) flag('bu', 'Sai cơ sở', m.bu || 'trống');
    if (normS(h.role) !== 'fixed' && normS(h.lop) !== normS(m.classCode)) flag('lop', 'Sai mã lớp', m.classCode || 'trống');
    if (h.students !== stu) flag('students', 'Sai số học viên', stu);
    if (h.cong && Math.abs(c - h.cong) > 0.05) flag('cong', 'Sai công', String(c).replace('.', ','));
    if (h.salary && h.salary !== m.salary) flag('salary', 'Sai lương', mny(m.salary));
    if (m.cancel) why.push('Sổ đang đánh dấu Cancel');
    if (h.tps === 'unchecked') why.push('TPS chưa check');
    out.push({ s: why.length ? 'diff' : 'ok', h, m, bad, alt, why });
  });
  pool.filter(r => !used.has(r.id)).forEach(m => out.push({
    s: 'mine', m, bad: {}, alt: {}, why: [m.cancel ? 'Ca cancel, TPS không có' : 'Sổ có, TPS chưa có'],
    h: { date: m.date, start: m.start, end: m.end, kind: kindOf(m), role: roleOf(m), lop: ohOf(m), bu: m.bu, students: m.cancel ? 0 : Number(m.students) || 0, cong: Math.round(stOf(m.start, m.end) * 10) / 10, tps: '', salary: m.salary, salTxt: '' }
  }));
  return out.sort((a, b) => b.h.date.localeCompare(a.h.date) || (b.h.start || '').localeCompare(a.h.start || ''));
}

const rcOkIds = () => rcResult.filter(x => x.s === 'ok' && x.m && findRow(x.m.id) && !findRow(x.m.id).check).map(x => x.m.id);

const RC_BADGE = { ok: ['s-ok', 'Khớp'], diff: ['s-diff', 'Chưa khớp'], hr: ['s-hr', 'Thiếu ở sổ'], mine: ['s-mine', 'Thừa ở sổ'] };

function rcRowHtml(x) {
  const h = x.h, b = x.bad || {}, alt = x.alt || {};
  const c = (k, v, cls = '') => (b[k] ? `<td class="${cls} x">${v}<small>sổ: ${esc(alt[k])}</small></td>` : `<td class="${cls}">${v}</td>`);
  const cur = x.m && findRow(x.m.id);
  const tpsCell = h.tps ? `<span class="st-pill ${h.tps === 'checked' ? 'ok' : 'no'}">${h.tps === 'checked' ? 'Checked' : 'Unchecked'}</span>` : '—';
  const res = x.s ? `<span class="badge ${RC_BADGE[x.s][0]}">${RC_BADGE[x.s][1]}</span>${x.s === 'ok' && cur && cur.check ? ' <span class="tag" style="--th:150">Đã check</span>' : ''}${x.why.length ? `<div class="rc-why">${x.why.map(esc).join(' · ')}</div>` : ''}` : '';
  return `<tr class="${x.s ? 'r-' + x.s : ''}"><td class="tm">${esc(h.start)} ${fmtFull(h.date)}</td><td>${esc(h.kind)}</td>${c('role', esc(h.role))}${c('lop', esc(h.lop))}${c('bu', esc(h.bu) || '—')}${c('students', h.students, 'c')}${c('cong', String(h.cong).replace('.', ','), 'c')}${c('salary', h.salary ? mny(h.salary) : esc(h.salTxt || '—'), 'sal')}<td class="c">${tpsCell}</td>${x.s ? `<td class="rc-res">${res}</td>` : ''}</tr>`;
}

function legacyHtml() {
  const cnt = k => rcResult.filter(x => x.s === k).length;
  const items = rcResult.map(x => `<div class="rc-item"><div class="top"><span>${fmtDate(x.h.date)}</span><span>${esc(x.h.start)}${x.h.end ? ' – ' + esc(x.h.end) : ''}</span><span class="badge ${RC_BADGE[x.s][0]}">${RC_BADGE[x.s][1]}</span></div><div class="why">${[x.h.bu, ...x.why].filter(Boolean).map(esc).join(' · ')}</div></div>`).join('');
  return `<div class="card"><div class="rc-sum"><b class="s-ok">Khớp ${cnt('ok')}</b><b class="s-diff">Chưa khớp ${cnt('diff')}</b><b class="s-hr">Thiếu ${cnt('hr')}</b><b class="s-mine">Thừa ${cnt('mine')}</b></div>${items}</div>`;
}

function fillRc() {
  const el = $('rcOut');
  if (!el) return;
  if (!rcTps.length) { el.innerHTML = rcResult.length ? legacyHtml() : ''; return; }
  const cmp = rcResult.length > 0;
  const cnt = k => rcResult.filter(x => x.s === k).length;
  const list = cmp ? rcResult.filter(x => !rcFilter || x.s === rcFilter) : rcTps.map(h => ({ s: '', h, bad: {}, alt: {}, why: [] }));
  let done = '';
  if (cmp) {
    const ms = rcMonths(), set = new Set(ms);
    const all = rows.filter(r => set.has(r.date.slice(0, 7))), chk = all.filter(r => r.check).length, left = all.length - chk;
    done = `<div class="rc-done${left ? '' : ' ok'}"><div><b>${left ? 'Chưa hoàn tất' : 'Hoàn tất đối soát'}</b><span>${chk}/${all.length} ca trong sổ đã check · ${ms.map(monthLabel).join(', ')}</span></div>${left ? `<button type="button" class="btn sm primary" data-act="rcAll">Check tất cả ${left} ca còn lại</button>` : ''}</div>`;
  }
  const chips = cmp ? '<div class="chips">' + [['', 'Tất cả', rcResult.length], ['ok', 'Khớp', cnt('ok')], ['diff', 'Chưa khớp', cnt('diff')], ['hr', 'Thiếu ở sổ', cnt('hr')], ['mine', 'Thừa ở sổ', cnt('mine')]]
    .map(([v, l, n]) => `<button type="button" class="chip${rcFilter === v ? ' on' : ''}" data-act="rcF" data-v="${v}">${l} · ${n}</button>`).join('') + '</div>' : '';
  el.innerHTML = `<section class="tps-card"><div class="tps-head"><div><h2>${cmp ? 'Kết quả đối soát' : 'Dữ liệu đã dán từ TPS'}</h2><p>${rcTps.length} dòng${cmp ? ' · ô đỏ là ô không khớp, "sổ" là giá trị đang có trong sổ' : ''}</p></div></div>${done}${chips}`
    + `<div class="tps-scroll"><table class="tps-tbl rc-tbl"><thead><tr><th>Thời gian</th><th>Loại</th><th>Vai trò</th><th>Lớp/OH</th><th>Cơ sở</th><th class="c">Students</th><th class="c">Công</th><th>Lương</th><th class="c">TPS</th>${cmp ? '<th>Kết quả</th>' : ''}</tr></thead><tbody>${list.map(rcRowHtml).join('') || `<tr><td colspan="10" class="c">Không có dòng nào</td></tr>`}</tbody></table></div></section>`;
}

function vRecon() {
  return '<div class="tps"><div class="rc-grid">'
    + `<section class="card"><div class="head"><h3>Dán bảng công từ TPS</h3></div>`
    + `<label class="f"><span>Dữ liệu TPS</span><textarea id="rcText" class="rc-text">${esc(hrText)}</textarea></label>`
    + `<div class="rc-actions"><button type="button" class="btn primary lg" data-act="rcRun">So sánh &amp; check</button>${rcOkIds().length ? `<button type="button" class="btn lg" data-act="rcCheck">Check ${rcOkIds().length} ca khớp</button>` : ''}</div></section>`
    + '</div><div id="rcOut"></div></div>';
}

function renderChrome() {
  $('abTitle').textContent = TITLES[cur];
  $('back').hidden = !SUB[cur];
  const hl = SUB[cur] || cur;
  document.querySelectorAll('#tabbar [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === hl));
  const up = rows.filter(r => r.date > today()).length;
  $('upN').hidden = !up;
  $('upN').textContent = up > 99 ? '99+' : up;
  $('salEye').setAttribute('aria-pressed', showSal);
  $('salEye').setAttribute('aria-label', showSal ? 'Ẩn lương' : 'Xem lương');
  $('salEye').innerHTML = ico(showSal ? 'eye' : 'eyeOff');
  const canSel = ['home', 'cal', 'up'].includes(cur);
  $('selBar').hidden = !(selMode && canSel);
  $('selN').textContent = sel.size;
  const v = $('view');
}

function renderView() {
  const v = $('view');
  const ae = document.activeElement;
  if (ae && v.contains(ae) && !ae.dataset.pk && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName)) {
    if (ae.id === 'q') fillList();
    if (ae.id === 'rcText') fillRc();
    return;
  }
  const y = window.scrollY;
  const lt = $('hList') ? $('hList').scrollTop : 0;
  if (booting && !rows.length && ['home', 'cal', 'up'].includes(cur)) { v.innerHTML = skeleton(); return; }
  Dd.close();
  Pk.close();
  v.innerHTML = ({ home: vHome, cal: vCal, up: vUp, set: vSet, recon: vRecon, profile: vProfile, keys: vKeys, sound: vSound, trash: vTrash })[cur]();
  Pk.init(v);
  if (cur === 'trash' && trashList === null && !trashBusy && !trashErr) loadTrash();
  if (cur === 'home') {
    fillList();
    fillNext();
    if ($('hList')) $('hList').scrollTop = lt;
  }
  if (cur === 'recon') fillRc();
  window.scrollTo(0, y);
}

function renderAll() {
  [...sel].forEach(id => { if (!findRow(id)) sel.delete(id); });
  syncTypes();
  renderChrome();
  renderView();
  saveNav();
}

function go(v, opts = {}) {
  const was = cur;
  cur = v;
  if (SUB[v] && !opts.pop && was !== v) history.pushState({ v }, '');
  if (!['home', 'cal', 'up'].includes(v)) { selMode = false; sel.clear(); }
  const ae = document.activeElement;
  if (ae && ae.blur) ae.blur();
  if (v === 'trash' && was !== 'trash') { trashList = null; trashErr = ''; }
  renderAll();
  window.scrollTo(0, 0);
}

const monthKey = () => (cur === 'recon' ? rcYm : month);
function setMonthKey(ym) {
  if (cur === 'recon') rcYm = ym;
  else month = ym;
  renderAll();
}
function navPeriod(n) {
  setMonthKey(stepMonth(monthKey(), n));
}

let mdYear = 0, mdKey = '', mdCb = null;
function renderMd() {
  $('mdYear').textContent = mdYear;
  $('mdGrid').innerHTML = Array.from({ length: 12 }, (_, i) => {
    const k = mdYear + '-' + pad(i + 1);
    return `<button type="button" data-m="${k}" class="${k === mdKey ? 'on' : ''}${k === ymOf(new Date()) ? ' cur' : ''}">Th ${i + 1}</button>`;
  }).join('');
}
function openMonthPick(key, cb) {
  mdKey = key;
  mdYear = Number(key.slice(0, 4));
  mdCb = cb;
  renderMd();
  $('monthDlg').showModal();
}

function missingOf(r) {
  const m = [];
  if (!r.type) m.push(['Loại trực', 'type']);
  if (!r.date) m.push(['Ngày', 'date']);
  if (!r.bu) m.push(['Cơ sở', 'bu']);
  if (!r.shift && !(r.start && r.end)) m.push(['Shift', 'shift']);
  else if (!r.start || !r.end) m.push(['Giờ bắt đầu và kết thúc', 'shift']);
  if (needClass(r.type)) {
    if (!r.classCode) m.push(['Mã lớp', 'class']);
    if (!(Number(r.students) >= 1)) m.push(['Số học viên', 'students']);
  }
  return m;
}
const clearInvalid = () => document.querySelectorAll('#dlg .f.invalid').forEach(x => x.classList.remove('invalid'));
function markInvalid(m) {
  clearInvalid();
  m.forEach(([, k]) => { const f = document.querySelector('#dlg [data-f="' + k + '"]'); if (f) f.classList.add('invalid'); });
}

const lastType = () => { let v = ''; try { v = localStorage.getItem('gv_type') || ''; } catch {} return TYPES.includes(v) ? v : (TYPES[0] || ''); };
const lastBu = () => { let v = ''; try { v = localStorage.getItem('gv_bu') || ''; } catch {} return BUS.some(b => b.bu === v) ? v : (BUS[0]?.bu || ''); };

function setSelectVal(el, v) {
  if (v && ![...el.options].some(o => o.value === v)) el.add(new Option(v, v));
  el.value = v || '';
}

function syncBus() {
  const known = new Set(BUS.map(b => b.bu));
  const extra = [...new Set(rows.map(r => r.bu).filter(Boolean))].filter(b => !known.has(b));
  $('fBu').innerHTML = '<option value="">Chọn cơ sở</option>'
    + BUS.map(b => `<option value="${esc(b.bu)}">${esc(b.bu)}${b.name ? ' · ' + esc(b.name) : ''}</option>`).join('')
    + extra.map(b => `<option value="${esc(b)}">${esc(b)}</option>`).join('');
}

function syncShifts(extra = '') {
  const list = (shifts || []).map(s => ({ value: s.shift, label: s.shift + (s.time && s.time !== s.shift ? ' · ' + s.time : '') }));
  if (extra && !list.some(o => o.value === extra)) list.push({ value: extra, label: extra });
  $('fShift').innerHTML = '<option value="">Chọn ca</option>' + list.map(o => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('');
}

function renderPills() {
  const list = formType && !TYPES.includes(formType) ? [...TYPES, formType] : TYPES;
  $('fType').innerHTML = list.map(t => `<button type="button" class="pill${t === formType ? ' on' : ''}" data-t="${esc(t)}">${esc(t)}</button>`).join('');
}

function setType(t) {
  formType = t;
  renderPills();
  toggleTypeFields();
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

function onShiftChange() {
  const v = $('fShift').value;
  const found = (shifts || []).find(s => s.shift === v);
  const m = String((found && found.time) || v || '').match(/(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/);
  $('fStart').value = m ? pad(m[1]) + ':' + m[2] : '';
  $('fEnd').value = m ? pad(m[3]) + ':' + m[4] : '';
}

function readForm() {
  const type = formType;
  const cancel = type === 'FIXED' && $('fCancelled').checked;
  const old = editId ? findRow(editId) : null;
  const r = {
    id: editId || '',
    date: $('fDate').value,
    type,
    bu: $('fBu').value,
    shift: $('fShift').value,
    start: $('fStart').value,
    end: $('fEnd').value,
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

function updateSalaryPreview() {
  const r = readForm();
  const v = salaryFor(r, editId ? findRow(editId) : null);
  $('fSal').textContent = v ? mny(v) : '—';
  $('fSt').textContent = 'ST: ' + fmtSt(stOf(r.start, r.end)) + ' giờ';
  const badTime = r.start && r.end && r.end <= r.start;
  const clash = r.date && r.start && r.end ? rows.find(x => x.id !== editId && x.date === r.date && !x.cancel && x.start && x.end && x.start < r.end && r.start < x.end) : null;
  $('fClash').textContent = badTime ? 'Giờ kết thúc phải sau giờ bắt đầu' : clash ? 'Trùng giờ ' + clash.start + '-' + clash.end + (clash.bu ? ' (' + clash.bu + ')' : '') : '';
  updateRepeatUI();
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
  if (!text.trim()) { box.textContent = ''; return; }
  const p = parseMail(text), got = [], miss = [];
  if (p.date) { $('fDate').value = p.date; got.push(fmtFull(p.date)); }
  if (p.start && p.end) {
    const hit = (shifts || []).find(s => String(s.time || '').replace(/\s/g, '') === p.start + '-' + p.end);
    $('fShift').value = hit ? hit.shift : '';
    $('fStart').value = p.start;
    $('fEnd').value = p.end;
    got.push(hit ? hit.shift : p.start + '–' + p.end);
  }
  if (p.bu) {
    const known = matchBu(p.bu);
    if (known) { setSelectVal($('fBu'), known); got.push(known); } else miss.push('cơ sở "' + p.bu + '"');
  }
  if (p.type) {
    const t = TYPES.find(x => x.toLowerCase() === p.type.toLowerCase());
    if (t) { setType(t); got.push(t); } else miss.push('loại ' + p.type);
  }
  if (p.link) { $('fLink').value = p.link; got.push('link LMS'); }
  updateSalaryPreview();
  if (!got.length && !miss.length) { box.classList.add('bad'); box.textContent = 'Không nhận ra nội dung mail'; return; }
  box.textContent = 'Đã điền: ' + got.join(' · ') + (miss.length ? ' · Chưa có ' + miss.join(', ') : '');
  if (miss.length) box.classList.add('bad');
}

function renderQuick() {
  const seen = new Set(), out = [];
  [...rows].sort((a, b) => String(b.date).localeCompare(String(a.date))).forEach(r => {
    const k = [r.type, r.bu, r.shift].join('|');
    if (r.type && !seen.has(k) && out.length < 5) { seen.add(k); out.push(r); }
  });
  $('quickChips').innerHTML = out.map((r, i) => `<button type="button" class="chip" data-qi="${i}">${esc([r.type, r.bu, r.shift].filter(Boolean).join(' · '))}</button>`).join('');
  $('quickChips')._q = out;
  $('quickBox').hidden = !out.length || !!editId;
}

function renderDows() {
  $('fDows').innerHTML = DOW_PILLS.map(([d, l]) => `<button type="button" class="pill${repeatDows.has(d) ? ' on' : ''}" data-d="${d}">${l}</button>`).join('');
}

function repeatDates() {
  const from = $('fDate').value, to = $('fUntil').value;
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
  if (!isOn) { $('fSave').textContent = 'Lưu ca'; return; }
  const { dates, fresh } = repeatPlan();
  $('fSave').textContent = fresh.length && dates.length <= MAX_REPEAT ? 'Tạo ' + fresh.length + ' ca' : 'Tạo lịch';
}

function onRepeatToggle() {
  if ($('fRepeat').checked) {
    const from = $('fDate').value;
    if (from) {
      if (!repeatDows.size) repeatDows = new Set([parseYmd(from).getDay()]);
      if (!$('fUntil').value) $('fUntil').value = addDays(from, 84);
    }
    renderDows();
  }
  updateRepeatUI();
}

function openForm(id = null, preset = null, isDup = false) {
  syncTypes();
  syncBus();
  editId = id || null;
  const t = today();
  const base = { date: cur === 'cal' ? calSel : (t.startsWith(month) ? t : month + '-01'), type: lastType(), bu: lastBu(), shift: '', start: '', end: '', cancel: false, students: 0, link: '', note: '' };
  const r = id ? findRow(id) : preset ? { ...base, ...preset } : base;
  if (!r) return;
  let shiftVal = r.shift || '';
  if (!shiftVal && r.start && r.end) {
    const hit = (shifts || []).find(s => String(s.time || s.shift || '').replace(/\s/g, '').replace(/–/g, '-') === r.start + '-' + r.end);
    if (hit) shiftVal = hit.shift;
  }
  syncShifts(shiftVal);
  $('dTitle').textContent = id ? 'Sửa ca' : isDup ? 'Nhân đôi ca' : 'Thêm ca';
  $('fDate').value = r.date;
  setSelectVal($('fBu'), r.bu);
  $('fShift').value = shiftVal;
  $('fStart').value = r.start || '';
  $('fEnd').value = r.end || '';
  $('fCancelled').checked = !!r.cancel;
  $('fStudents').value = r.students || 0;
  $('fClass').value = r.classCode || '';
  $('fLink').value = r.link || '';
  $('fNote').value = r.note || '';
  $('fDel').hidden = !id;
  $('fDup').hidden = !id;
  $('fNext').hidden = !!id;
  $('mailBox').hidden = !!id;
  $('fMail').value = '';
  $('mailMsg').textContent = '';
  $('mailMsg').className = 'mail-msg';
  $('repeatBox').hidden = !!id;
  $('fRepeat').checked = false;
  $('fSess').value = 1;
  $('fUntil').value = '';
  repeatDows = new Set();
  renderDows();
  clearInvalid();
  renderQuick();
  setType(r.type);
  if (!$('dlg').open) $('dlg').showModal();
  $('dlg').querySelector('.sh-body').scrollTop = 0;
}

function dupForm() {
  if (!editId) return;
  const r = readForm();
  $('dlg').close();
  openForm(null, { ...r, date: r.date ? addDays(r.date, 7) : r.date, cancel: false }, true);
}

async function saveForm(next = false) {
  const miss = missingOf(readForm());
  markInvalid(miss);
  if (miss.length) return toast('Còn thiếu: ' + miss.map(x => x[0]).join(', '), { ms: 4500 });
  if ($('fEnd').value <= $('fStart').value) return toast('Giờ kết thúc phải sau giờ bắt đầu');
  const link = $('fLink').value.trim();
  if (link && !safeUrl(link)) return toast('Link LMS không hợp lệ');

  const old = editId ? findRow(editId) : null;
  let list;
  if ($('fRepeat').checked && !editId) {
    const from = $('fDate').value, to = $('fUntil').value;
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
  if (zero && !(await showConfirm('Chưa có đơn giá cho ' + zero + ' ca. Vẫn lưu với lương 0 đ?', 'Lương = 0'))) return;

  try {
    localStorage.setItem('gv_bu', list[0].bu);
    if (list[0].type) localStorage.setItem('gv_type', list[0].type);
  } catch {}
  const again = next === true && !editId && !$('fRepeat').checked;
  const keep = { date: list[0].date, type: list[0].type, bu: list[0].bu, shift: list[0].shift, start: list[0].start, end: list[0].end };
  $('dlg').close();
  if ((cur === 'home' || cur === 'cal') && !$('fRepeat').checked) {
    month = list[0].date.slice(0, 7);
    if (cur === 'cal') calSel = list[0].date;
  }
  commitRows(list, list.length > 1 ? 'Đã tạo ' + list.length + ' ca' : 'Đã lưu ca');
  if (again) openForm(null, keep);
}

function openDup() {
  const list = [...sel].map(findRow).filter(Boolean).sort(byDateAsc);
  if (!list.length) return;
  $('dupTitle').textContent = 'Nhân đôi ' + list.length + ' ca';
  $('dupFrom').value = addDays(list[0].date, 7);
  $('dupDlg').showModal();
}

function endSel() {
  selMode = false;
  sel.clear();
}

async function bulkDelete() {
  const list = [...sel].map(findRow).filter(Boolean);
  if (!list.length) return;
  if (list.length > 10 && !(await showConfirm('Xóa ' + list.length + ' ca đã chọn?', 'Xóa ca'))) return;
  endSel();
  deleteRows(list);
}

function bulkCheck() {
  const list = [...sel].map(findRow).filter(Boolean);
  if (!list.length) return;
  const v = !list.every(r => r.check);
  endSel();
  setChecked(list.map(r => r.id), v);
  toast(v ? 'Đã check ' + list.length + ' ca' : 'Đã bỏ check ' + list.length + ' ca');
}

function toggleSel(id) {
  if (sel.has(id)) sel.delete(id);
  else sel.add(id);
  renderAll();
}

function toggleSal() {
  showSal = !showSal;
  saveSal();
  renderAll();
  if ($('dlg').open) updateSalaryPreview();
}

function syncCfgBtn() {
  const b = $('cfgSave');
  if (!b) return;
  b.disabled = ![...document.querySelectorAll('#view [data-k]')].some(i => i.value.trim() !== String(cfg[i.dataset.k] || '').trim());
}

async function logout() {
  if (queue.length && !(await showConfirm('Còn ' + queue.length + ' thay đổi chưa đồng bộ. Vẫn đăng xuất?', 'Đăng xuất'))) return;
  try { await Api.logout(); } catch {}
  clearCache();
  try { localStorage.removeItem(QUEUE_KEY); localStorage.removeItem(TAB_KEY); sessionStorage.removeItem(NAV_KEY); } catch {}
  queue = [];
  rows = [];
  ranks = [];
  cfg = {};
  BUS = [];
  shifts = [];
  lastSig = '';
  showLogin();
}

const ACT = {
  prev: () => navPeriod(-1),
  next: () => navPeriod(1),
  goToday: () => {
    if (cur === 'recon') rcYm = ymOf(new Date());
    else { month = ymOf(new Date()); calSel = today(); }
    renderAll();
  },
  pickMonth: () => openMonthPick(monthKey(), setMonthKey),
  chk: b => {
    const it = b.closest('.it, .rw');
    const r = it && findRow(it.dataset.id);
    if (r) setChecked([r.id], !r.check);
  },
  add: () => openForm(),
  addDate: () => openForm(null, { date: calSel }),
  copyPrev: copyPrevMonth,
  fst: b => { flt.st = b.dataset.v; renderAll(); },
  ftype: b => { flt.type = flt.type === b.dataset.v ? '' : b.dataset.v; renderAll(); },
  openFlt,
  fscope: b => { flt.all = b.dataset.v === 'a'; refreshFlt(); },
  fbu: b => { flt.bu = flt.bu === b.dataset.v ? '' : b.dataset.v; refreshFlt(); },
  fflag: b => { flt[b.dataset.v] = !flt[b.dataset.v]; refreshFlt(); },
  fxTest: b => { const s = Sfx.get().ev[b.dataset.v]; if (s && s !== 'off') Sfx.preview(s); else toast('Sự kiện này đang tắt'); },
  fxReset: () => { Sfx.reset(); renderAll(); },
  selMode: () => { selMode = !selMode; if (!selMode) sel.clear(); renderAll(); },
  selChk: bulkCheck,
  selDup: openDup,
  selDel: bulkDelete,
  selDone: () => { endSel(); renderAll(); },
  calDay: b => { calSel = b.dataset.d; renderAll(); },
  go: b => go(b.dataset.v),
  logout,
  saveCfg,
  applyRank,
  delRank: b => saveHist(parseHist().filter(x => x.from !== b.dataset.from), 'Đã xóa mốc rank'),
  rkReload: async () => {
    if (!navigator.onLine) return toast('Đang offline');
    try {
      const d = await Api.catalog();
      ranks = d.ranks || [];
      BUS = d.bus || [];
      shifts = d.shifts || [];
      syncTypes();
      saveCache();
      renderAll();
      toast('Đã tải lại đơn giá');
    } catch (e) {
      if (e.code !== 'SESSION_EXPIRED') toast('Lỗi: ' + e.message);
    }
  },
  rcRun: () => {
    hrText = $('rcText').value;
    try {
      rcTps = /OFFICE_HOURS|CLASS/.test(hrText) ? parseTps(hrText) : [];
      rcFilter = '';
      rcResult = rcTps.length ? compareTps(rcTps) : compareHr(parseHr(hrText, rcYm.slice(0, 4)));
      if (!rcResult.length) toast('Không đọc được dòng dữ liệu nào');
      else if (rcTps.length) {
        const ids = rcOkIds();
        if (ids.length) setChecked(ids, true);
        const n = k => rcResult.filter(x => x.s === k).length;
        toast('Đã check ' + ids.length + ' ca · Chưa khớp ' + n('diff') + ' · Thiếu ở sổ ' + n('hr') + ' · Thừa ở sổ ' + n('mine'), { ms: 5000 });
      }
    } catch (er) {
      rcResult = [];
      toast(er.message, { ms: 4500 });
    }
    $('rcText').blur();
    renderAll();
  },
  saveKeys: async () => {
    const list = [...document.querySelectorAll('#view [data-kid]')].map(i => {
      const d = DEFAULT_KEYS.find(x => x[0] === i.dataset.kid);
      return { id: d[0], label: d[1], key: i.value.trim() };
    });
    if (list.some(x => !x.key)) return toast('Mỗi hành động cần một phím');
    const seen = new Set();
    for (const x of list) {
      if (seen.has(x.key)) return toast('Phím ' + x.key + ' bị trùng');
      seen.add(x.key);
    }
    if (!navigator.onLine) return toast('Đang offline');
    try {
      await Api.saveKeys(list);
      KEYS = Object.fromEntries(list.map(x => [x.id, x.key]));
      saveCache();
      toast('Đã lưu phím tắt');
    } catch (e) {
      if (e.code !== 'SESSION_EXPIRED') toast('Lỗi: ' + e.message);
    }
  },
  resetKeys: () => document.querySelectorAll('#view [data-kid]').forEach(i => { i.value = DEFAULT_KEYS.find(x => x[0] === i.dataset.kid)[2]; }),
  rcCheck: () => {
    const ids = rcOkIds();
    if (ids.length) { setChecked(ids, true); toast('Đã check ' + ids.length + ' ca khớp'); }
  },
  rcF: b => { rcFilter = b.dataset.v; fillRc(); },
  rcAll: async () => {
    const set = new Set(rcMonths());
    const ids = rows.filter(r => set.has(r.date.slice(0, 7)) && !r.check).map(r => r.id);
    if (!ids.length) return;
    const bad = rcResult.filter(x => x.s !== 'ok').length;
    if (!(await showConfirm('Check ' + ids.length + ' ca còn lại trong sổ của ' + [...set].map(monthLabel).join(', ') + (bad ? ' (còn ' + bad + ' dòng chưa khớp với TPS)' : '') + '?', 'Check tất cả'))) return;
    setChecked(ids, true);
    toast('Đã check ' + ids.length + ' ca');
  },
  theme: b => {
    const v = b.dataset.v, r = document.documentElement;
    try { if (v === 'auto') localStorage.removeItem('gv_theme'); else localStorage.setItem('gv_theme', v); } catch {}
    if (v === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', v);
    renderAll();
  },
  trashReload: () => { trashList = null; trashErr = ''; renderAll(); },
  restore: async b => {
    const r = (trashList || []).find(x => x.id === b.dataset.id);
    if (!r) return;
    if (!navigator.onLine) return toast('Đang offline');
    b.disabled = true;
    try {
      await Api.restoreShifts([r.id]);
      trashList = trashList.filter(x => x.id !== r.id);
      const { deletedAt, ...shift } = r;
      putLocal([shift]);
      saveCache();
      renderAll();
      Sfx.play('save');
      toast('Đã khôi phục ca ' + fmtFull(r.date));
    } catch (e) {
      b.disabled = false;
      if (e.code !== 'SESSION_EXPIRED') toast('Lỗi: ' + e.message);
    }
  },
  secHide: b => { try { localStorage.setItem('gv_hide', b.dataset.v); } catch {} renderAll(); },
  secLock: b => { try { localStorage.setItem('gv_lock', b.dataset.v); } catch {} markSeen(); renderAll(); },
  uiAc: b => { try { localStorage.setItem('gv_ac', b.dataset.v); } catch {} GVUI.apply(); renderAll(); },
  uiDens: b => { try { localStorage.setItem('gv_dens', b.dataset.v); } catch {} GVUI.apply(); renderAll(); },
  uiHome: b => { try { localStorage.setItem('gv_home', b.dataset.v); } catch {} renderAll(); },
  uiWs: b => { try { localStorage.setItem('gv_ws', b.dataset.v); } catch {} renderAll(); },
  syncCheck: () => { verifySync(); },
  syncPush: () => {
    const c = syncChk;
    if (!c || !c.onlyLocal) return;
    const list = [...c.onlyLocal, ...c.diff].map(r => findRow(r.id) || r);
    syncChk = null;
    commitRows(list, 'Đã gửi ' + list.length + ' ca lên Sheet');
  },
  syncPull: () => { syncChk = null; lastSig = ''; loadAll(true).then(() => { toast('Đã lấy dữ liệu từ Sheet'); renderAll(); }); },
  uiFs: b => { try { localStorage.setItem('gv_fs', b.dataset.v); } catch {} GVUI.apply(); renderAll(); },
  uiFf: b => { try { localStorage.setItem('gv_ff', b.dataset.v); } catch {} GVUI.apply(); renderAll(); },
  uiReset: () => { try { localStorage.removeItem('gv_fs'); localStorage.removeItem('gv_ff'); } catch {} GVUI.apply(); renderAll(); },
  sal: toggleSal
};

const inList = () => ['home', 'cal', 'up'].includes(cur);
const needSel = fn => () => { if (inList() && sel.size) fn(); else toast('Chọn ca trước (phím ' + keyOf('all') + ' để chọn tất cả)'); };
const KEY_ACT = {
  home: () => go('home'),
  cal: () => go('cal'),
  up: () => go('up'),
  profile: () => go('profile'),
  recon: () => go('recon'),
  set: () => go('set'),
  add: () => openForm(),
  prev: () => { if (['home', 'cal', 'recon'].includes(cur)) navPeriod(-1); },
  next: () => { if (['home', 'cal', 'recon'].includes(cur)) navPeriod(1); },
  sal: toggleSal,
  find: () => {
    if (cur !== 'home') go('home');
    setTimeout(() => { const q = $('q'); if (q) { q.focus(); q.select(); } }, 0);
  },
  all: () => {
    if (!inList()) return;
    const ids = [...document.querySelectorAll('#view .it, #view .rw')].map(x => x.dataset.id);
    if (!ids.length) return;
    const full = ids.every(id => sel.has(id));
    ids.forEach(id => (full ? sel.delete(id) : sel.add(id)));
    selMode = sel.size > 0;
    renderAll();
  },
  check: needSel(bulkCheck),
  dup: needSel(openDup),
  del: needSel(bulkDelete)
};

document.addEventListener('keydown', e => {
  const t = e.target;
  if (t && t.dataset && t.dataset.kid) {
    if (e.key === 'Tab') return;
    e.preventDefault();
    const k = normKey(e);
    if (k) t.value = k;
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || $('app').hidden) return;
  if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
  if (document.querySelector('dialog[open]')) return;
  const k = normKey(e);
  if (!k) return;
  const hit = DEFAULT_KEYS.find(([id]) => keyOf(id) === k);
  if (!hit || !KEY_ACT[hit[0]]) return;
  e.preventDefault();
  KEY_ACT[hit[0]]();
});

document.addEventListener('pointerdown', () => Sfx.unlock(), { passive: true });
document.addEventListener('click', e => {
  if (e.target.tagName !== 'INPUT' && e.target.closest('button,.it,.chip,.pill,.cal-cell,.switch,[data-tab]') && !e.target.closest('[data-act="chk"],[data-act="selChk"],[data-act="selDel"],#fSave,#fNext,#fDel')) Sfx.play('tap');
}, true);
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset && t.dataset.fx === 'vol') {
    Sfx.get().vol = Number(t.value) / 100;
    const n = $('fxVolN');
    if (n) n.textContent = t.value + '%';
    Sfx.save();
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'typeSel') { flt.type = t.value; t.blur(); renderAll(); return; }
  if (!t.dataset) return;
  if (t.dataset.fx === 'on' || t.dataset.fx === 'haptic') {
    Sfx.get()[t.dataset.fx] = t.checked;
    Sfx.save();
    if (t.dataset.fx === 'on' && t.checked) { Sfx.unlock(); Sfx.preview('chime'); }
    else if (t.dataset.fx === 'haptic' && t.checked && navigator.vibrate) navigator.vibrate(14);
  } else if (t.dataset.fx === 'vol') {
    const s = Sfx.get().ev.save;
    Sfx.preview(s && s !== 'off' ? s : 'pop');
  } else if (t.dataset.fxev) {
    Sfx.get().ev[t.dataset.fxev] = t.value;
    Sfx.save();
    if (t.value !== 'off') Sfx.preview(t.value);
  }
});

document.addEventListener('click', e => {
  if (lpFired) { lpFired = false; e.preventDefault(); return; }
  const ae = document.activeElement;
  if (ae && ae !== e.target && $('view').contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && !e.target.closest('input,textarea,select,label')) ae.blur();
  const b = e.target.closest('[data-act]');
  if (b && ACT[b.dataset.act]) { ACT[b.dataset.act](b, e); return; }
  if (e.target.closest('a')) return;
  const it = e.target.closest('#view .it, #view .rw');
  if (it) {
    if (selMode) toggleSel(it.dataset.id);
    else openForm(it.dataset.id);
  }
});

const view = $('view');
view.addEventListener('pointerdown', e => {
  const it = e.target.closest('.it, .rw');
  if (!it || selMode || e.target.closest('button,a')) return;
  clearTimeout(lpT);
  lpFired = false;
  lpT = setTimeout(() => {
    lpFired = true;
    selMode = true;
    sel.add(it.dataset.id);
    Sfx.play('tap');
    if (Sfx.get().haptic && navigator.vibrate) navigator.vibrate(12);
    renderAll();
  }, 480);
});
['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => view.addEventListener(ev, () => clearTimeout(lpT)));
window.addEventListener('scroll', () => clearTimeout(lpT), { passive: true });

document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { flt.q = t.value; fillList(); }
  else if (t.id === 'rcText') { hrText = t.value; rcTps = /OFFICE_HOURS|CLASS/.test(hrText) ? parseTps(hrText) : []; rcResult = []; rcFilter = ''; fillRc(); }
  else if (t.dataset && t.dataset.k) syncCfgBtn();
});

$('tabbar').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  if (b.dataset.tab === cur) window.scrollTo({ top: 0, behavior: 'smooth' });
  else go(b.dataset.tab);
});
$('tabAdd').onclick = () => openForm();
$('back').onclick = () => {
  if (history.state && history.state.v) history.back();
  else go(SUB[cur] || 'home', { pop: true });
};
window.addEventListener('popstate', () => { if (SUB[cur]) go(SUB[cur], { pop: true }); });
$('salEye').onclick = toggleSal;
$('sync').onclick = () => loadAll(true);

$('mdPrev').onclick = () => { mdYear--; renderMd(); };
$('mdNext').onclick = () => { mdYear++; renderMd(); };
$('mdGrid').onclick = e => {
  const b = e.target.closest('[data-m]');
  if (!b) return;
  $('monthDlg').close();
  if (mdCb) mdCb(b.dataset.m);
};

$('fClose').onclick = () => $('dlg').close();
$('dupClose').onclick = () => $('dupDlg').close();
$('fltClose').onclick = $('fltOk').onclick = () => $('fltDlg').close();
$('fltReset').onclick = () => { Object.assign(flt, { bu: '', nolink: false, diff: false, all: false }); refreshFlt(); };
$('fType').onclick = e => { const b = e.target.closest('[data-t]'); if (b) setType(b.dataset.t); };
$('fDows').onclick = e => {
  const b = e.target.closest('[data-d]');
  if (!b) return;
  const d = Number(b.dataset.d);
  if (repeatDows.has(d)) repeatDows.delete(d);
  else repeatDows.add(d);
  renderDows();
  updateRepeatUI();
};
$('quickChips').onclick = e => {
  const b = e.target.closest('[data-qi]');
  if (!b) return;
  const r = $('quickChips')._q[Number(b.dataset.qi)];
  if (!r) return;
  setType(r.type);
  setSelectVal($('fBu'), r.bu);
  $('fShift').value = r.shift || '';
  if (r.shift) onShiftChange();
  updateSalaryPreview();
};
$('fShift').addEventListener('change', onShiftChange);
$('fMail').addEventListener('input', applyMail);
$('fMinus').onclick = () => stepStudents(-1);
$('fPlus').onclick = () => stepStudents(1);
$('fCancelled').addEventListener('change', () => { syncStepper(); updateSalaryPreview(); });
$('fRepeat').addEventListener('change', onRepeatToggle);
$('fDate').addEventListener('change', () => {
  if ($('fRepeat').checked && repeatDows.size <= 1 && $('fDate').value) {
    repeatDows = new Set([parseYmd($('fDate').value).getDay()]);
    renderDows();
  }
});
const onFormEdit = e => { const f = e.target.closest('.f'); if (f) f.classList.remove('invalid'); updateSalaryPreview(); };
$('f').addEventListener('input', onFormEdit);
$('f').addEventListener('change', onFormEdit);
$('f').addEventListener('submit', e => { e.preventDefault(); saveForm(false); });
$('fNext').onclick = () => saveForm(true);
$('fDup').onclick = dupForm;
$('fDel').onclick = async () => {
  const r = editId && findRow(editId);
  if (!r) return;
  $('dlg').close();
  deleteRows([r]);
};

$('dupForm').addEventListener('submit', e => {
  e.preventDefault();
  const list = [...sel].map(findRow).filter(Boolean).sort(byDateAsc);
  const from = $('dupFrom').value;
  if (!list.length || !from) return toast('Chọn ngày bắt đầu');
  const delta = daysBetween(list[0].date, from);
  const out = list.map(r => {
    const n = { ...r, id: newId(), date: addDays(r.date, delta), cancel: false, check: false };
    n.pct = pctOf(n);
    n.salary = calcSalary(n);
    return n;
  });
  const bad = out.filter(r => missingOf(r).length);
  if (bad.length) return toast(bad.length + ' ca gốc thiếu thông tin bắt buộc, hãy bổ sung trước', { ms: 5000 });
  $('dupDlg').close();
  endSel();
  commitRows(out, 'Đã nhân đôi ' + out.length + ' ca');
});

document.querySelectorAll('dialog.sheet').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
document.querySelectorAll('[data-ic]').forEach(el => { el.innerHTML = ico(el.dataset.ic); });
[['back', 'back'], ['fClose', 'close'], ['dupClose', 'close'], ['fltClose', 'close'], ['mdPrev', 'back'], ['mdNext', 'chev'], ['pwEye', 'eye']].forEach(([id, n]) => { $(id).innerHTML = ico(n); });

/* ===== trình thả xuống tùy biến (thay danh sách mặc định của trình duyệt) ===== */
const Dd = (() => {
  let menu = null, cur = null;
  const fine = () => true;
  const close = () => { if (menu) menu.remove(); menu = null; cur = null; };
  function place() {
    if (!menu || !cur) return;
    const r = cur.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12, above = r.top - 12;
    const up = below < 200 && above > below;
    const max = Math.max(140, Math.min(320, up ? above : below));
    menu.style.maxHeight = max + 'px';
    menu.style.minWidth = Math.max(r.width, 140) + 'px';
    menu.style.left = Math.min(r.left, window.innerWidth - menu.offsetWidth - 8) + 'px';
    menu.style.top = up ? Math.max(8, r.top - 6 - Math.min(menu.scrollHeight + 12, max)) + 'px' : r.bottom + 6 + 'px';
  }
  function open(sel) {
    close();
    cur = sel;
    menu = document.createElement('div');
    menu.className = 'dd';
    menu.setAttribute('role', 'listbox');
    [...sel.options].forEach((o, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dd-o' + (o.selected ? ' on' : '');
      b.dataset.i = i;
      b.disabled = o.disabled;
      b.setAttribute('role', 'option');
      b.textContent = o.textContent;
      menu.appendChild(b);
    });
    (sel.closest('dialog[open]') || document.body).appendChild(menu);
    place();
    const on = menu.querySelector('.on') || menu.firstChild;
    if (on) { on.focus({ preventScroll: true }); on.scrollIntoView({ block: 'nearest' }); }
  }
  function pick(i) {
    const sel = cur;
    close();
    if (!sel || sel.selectedIndex === i) { if (sel) sel.blur(); return; }
    sel.selectedIndex = i;
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    sel.blur();
  }
  document.addEventListener('mousedown', e => {
    const s = e.target.closest && e.target.closest('select');
    if (s) { if (!s.disabled) e.preventDefault(); }
    else if (menu && !e.target.closest('.dd')) close();
  }, true);
  document.addEventListener('click', e => {
    const s = e.target.closest && e.target.closest('select');
    if (!s || s.disabled) return;
    e.preventDefault();
    if (menu && cur === s) close(); else { s.focus(); open(s); }
  }, true);
  document.addEventListener('keydown', e => {
    if (menu) {
      const opts = [...menu.querySelectorAll('.dd-o:not(:disabled)')], i = opts.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const s = cur; close(); if (s) s.focus(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); (opts[i + 1] || opts[0]).focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); (opts[i - 1] || opts[opts.length - 1]).focus(); }
      else if (e.key === 'Tab') close();
      return;
    }
    const s = e.target;
    if (s && s.tagName === 'SELECT' && fine() && ['ArrowDown', 'Enter', ' '].includes(e.key)) { e.preventDefault(); open(s); }
  }, true);
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.dd-o');
    if (b && menu) pick(Number(b.dataset.i));
  });
  window.addEventListener('resize', close);
  window.addEventListener('scroll', e => { if (menu && !(e.target.closest && e.target.closest('.dd'))) close(); }, true);
  return { close };
})();

/* ===== chọn ngày / giờ tự vẽ (thay date/time gốc của trình duyệt) ===== */
const Pk = (() => {
  const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  let pop = null, cur = null;
  const kind = el => el.dataset.pk;
  const disp = el => { const v = el._v || ''; desc.set.call(el, v ? (kind(el) === 'date' ? fmtFull(v) : v) : ''); };
  function init(root = document) {
    root.querySelectorAll('input[data-pk]').forEach(el => {
      if (el._pk) return;
      el._pk = true;
      let v = el.getAttribute('value') || '';
      if (kind(el) === 'date') v = /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : '';
      el._v = v;
      el.readOnly = true;
      el.classList.add('pk');
      el.setAttribute('inputmode', 'none');
      el.placeholder = kind(el) === 'date' ? 'dd/mm/yyyy' : '--:--';
      Object.defineProperty(el, 'value', { configurable: true, get() { return this._v; }, set(x) { this._v = String(x == null ? '' : x); disp(this); } });
      disp(el);
    });
  }
  const close = () => { if (pop) pop.remove(); pop = null; cur = null; };
  function place() {
    if (!pop || !cur) return;
    const r = cur.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    const below = window.innerHeight - r.bottom - 8, above = r.top - 8;
    const top = below >= h || below >= above ? Math.min(r.bottom + 6, window.innerHeight - h - 8) : r.top - 6 - h;
    pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
    pop.style.top = Math.max(8, top) + 'px';
  }
  function commit(v) {
    const el = cur;
    if (!el) return;
    close();
    if (el._v !== v) {
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    el.blur();
  }
  function drawDate(vm) {
    const sel = cur._v, t = today();
    const lead = (new Date(Number(vm.slice(0, 4)), Number(vm.slice(5, 7)) - 1, 1).getDay() + 6) % 7;
    const start = addDays(vm + '-01', -lead);
    let g = '';
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i);
      g += `<button type="button" class="pk-d${d.startsWith(vm) ? '' : ' out'}${d === t ? ' today' : ''}${d === sel ? ' on' : ''}" data-d="${d}">${Number(d.slice(8))}</button>`;
    }
    pop.dataset.vm = vm;
    pop.innerHTML = `<div class="pk-h"><button type="button" class="pk-nav" data-n="-1" aria-label="Tháng trước">${ico('back')}</button><b>${monthLabel(vm)}</b><button type="button" class="pk-nav" data-n="1" aria-label="Tháng sau">${ico('chev')}</button></div>`
      + `<div class="pk-wd">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(x => `<span>${x}</span>`).join('')}</div><div class="pk-g">${g}</div>`
      + '<div class="pk-f"><button type="button" data-clear>Xóa</button><button type="button" data-today>Hôm nay</button></div>';
    place();
  }
  function drawTime(h, mi) {
    pop.dataset.h = h;
    pop.dataset.mi = mi;
    const mins = [...new Set([...Array.from({ length: 12 }, (_, i) => i * 5), mi])].sort((a, b) => a - b);
    const c = (n, on, k) => `<button type="button" class="pk-c${on ? ' on' : ''}" data-${k}="${n}">${pad(n)}</button>`;
    pop.innerHTML = `<div class="pk-t"><div><h4>Giờ</h4><div class="pk-hs">${Array.from({ length: 24 }, (_, i) => c(i, i === h, 'h')).join('')}</div></div>`
      + `<div><h4>Phút</h4><div class="pk-ms">${mins.map(i => c(i, i === mi, 'm')).join('')}</div></div></div>`
      + `<div class="pk-f"><button type="button" data-clear>Xóa</button><button type="button" data-ok>Xong · ${pad(h)}:${pad(mi)}</button></div>`;
    place();
  }
  function open(el) {
    close();
    cur = el;
    pop = document.createElement('div');
    pop.className = 'pk-pop' + (kind(el) === 'time' ? ' time' : '');
    (el.closest('dialog[open]') || document.body).appendChild(pop);
    if (kind(el) === 'date') drawDate((/^\d{4}-\d{2}/.test(el._v) ? el._v : today()).slice(0, 7));
    else { const m = /^(\d{2}):(\d{2})$/.exec(el._v); drawTime(m ? +m[1] : 8, m ? +m[2] : 0); }
  }
  document.addEventListener('mousedown', e => {
    if (pop && !e.target.closest('.pk-pop') && e.target !== cur) close();
  }, true);
  document.addEventListener('click', e => {
    const i = e.target.closest && e.target.closest('input[data-pk]');
    if (i) { if (pop && cur === i) close(); else open(i); return; }
    const b = pop && e.target.closest && e.target.closest('.pk-pop button');
    if (!b) return;
    const d = b.dataset;
    if (d.d) commit(d.d);
    else if (d.n) drawDate(stepMonth(pop.dataset.vm, Number(d.n)));
    else if ('today' in d) commit(today());
    else if ('clear' in d) commit('');
    else if (d.h !== undefined) drawTime(Number(d.h), Number(pop.dataset.mi));
    else if (d.m !== undefined) drawTime(Number(pop.dataset.h), Number(d.m));
    else if ('ok' in d) commit(pad(Number(pop.dataset.h)) + ':' + pad(Number(pop.dataset.mi)));
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && pop) { e.preventDefault(); e.stopPropagation(); const el = cur; close(); if (el) el.focus(); return; }
    const t = e.target;
    if (t && t.matches && t.matches('input[data-pk]') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(t); }
  }, true);
  window.addEventListener('resize', close);
  window.addEventListener('scroll', e => { if (pop && !(e.target.closest && e.target.closest('.pk-pop'))) close(); }, true);
  init(document);
  return { init, close };
})();

function showLogin(errorMsg = '') {
  showSal = false;
  saveSal();
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  $('login').hidden = false;
  $('app').hidden = true;
  $('pinInput').value = '';
  try { $('codeInput').value = localStorage.getItem('gv_code') || ''; } catch {}
  $('loginError').hidden = !errorMsg;
  $('loginError').textContent = errorMsg || '';
  setTimeout(() => ($('codeInput').value ? $('pinInput') : $('codeInput')).focus(), 80);
  fetch('/api/auth?action=warm', { cache: 'no-store' }).catch(() => {});
}

function hideLogin() {
  $('login').hidden = true;
  $('app').hidden = false;
  lastPing = Date.now();
}

function bootDone() {
  const b = $('boot');
  if (b.hidden) return;
  b.classList.add('out');
  setTimeout(() => { b.hidden = true; }, 320);
}

Api.onExpired(msg => showLogin(msg || 'Phiên đăng nhập đã hết hạn'));

$('pwEye').onclick = () => {
  const i = $('pinInput');
  const show = i.type === 'password';
  i.type = show ? 'text' : 'password';
  $('pwEye').innerHTML = ico(show ? 'eyeOff' : 'eye');
  $('pwEye').setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
};

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const code = $('codeInput').value.trim();
  const pin = $('pinInput').value.trim();
  const need = !code ? ['Vui lòng nhập mã giáo viên', 'codeInput'] : !pin ? ['Vui lòng nhập mật khẩu', 'pinInput'] : null;
  if (need) {
    $('loginError').hidden = false;
    $('loginError').textContent = need[0];
    $(need[1]).focus();
    return;
  }
  $('btnLogin').disabled = true;
  $('btnLogin').textContent = 'Đang kiểm tra...';
  $('loginError').hidden = true;
  try {
    await Api.login(code, pin);
    try { localStorage.setItem('gv_code', code); localStorage.setItem(TAB_KEY, '1'); } catch {}
    markSeen();
    cur = homeTab();
    if (loadCache()) {
      hideLogin();
      renderAll();
      loadAll();
    } else {
      hideLogin();
      booting = true;
      renderAll();
      try { await loadAll(); } finally { booting = false; renderAll(); }
    }
  } catch (err) {
    bootDone();
    showLogin(err.message || 'Sai mật khẩu hoặc mã giáo viên');
  } finally {
    $('btnLogin').disabled = false;
    $('btnLogin').textContent = 'Đăng nhập';
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    markSeen();
    if (showSal && GVUI.get('gv_hide') !== '0') { showSal = false; saveSal(); renderAll(); }
    return;
  }
  if (!$('app').hidden && lockDue()) { showLogin(LOCK_MSG); return; }
  markSeen();
  ping();
  if (!$('app').hidden && Date.now() - lastPullAt > 120000) loadAll();
});
setInterval(ping, 5 * 60 * 1000);
setInterval(() => { if (!document.hidden && !$('app').hidden) markSeen(); }, 20000);
window.addEventListener('pagehide', markSeen);
setInterval(() => { if (!document.hidden && cur === 'home') fillNext(); }, 60000);
window.addEventListener('beforeunload', e => {
  if (queue.length || flushing || tPend) {
    e.preventDefault();
    e.returnValue = '';
  }
});
window.addEventListener('pagehide', () => {
  if (tPend) {
    const p = tPend;
    tPend = null;
    p();
  }
});
window.addEventListener('offline', () => setSync('off'));
window.addEventListener('online', () => { ping(); if (!$('app').hidden) loadAll(); });

let netBar;
function netState() {
  if (!navigator.onLine) {
    if (!netBar) {
      netBar = document.createElement('div');
      netBar.className = 'net-bar';
      netBar.textContent = 'Đang offline';
      document.body.appendChild(netBar);
    }
  } else if (netBar) {
    netBar.remove();
    netBar = null;
  }
}
window.addEventListener('online', netState);
window.addEventListener('offline', netState);
netState();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', e => {
    if (e.data && e.data.type === 'UPDATED' && !document.querySelector('.upd-bar')) {
      const d = document.createElement('div');
      d.className = 'upd-bar';
      d.innerHTML = '<span>Có bản mới</span><button type="button">Cập nhật</button>';
      d.querySelector('button').onclick = () => location.reload();
      document.body.appendChild(d);
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  loadQueue();
  setSync('busy');
  fetch('/api/auth?action=warm', { cache: 'no-store' }).catch(() => {});
  let fresh = false;
  try { fresh = !localStorage.getItem(TAB_KEY); } catch {}
  if (fresh) {
    bootDone();
    showLogin();
    setSync('ok');
    return;
  }
  if (lockDue()) {
    bootDone();
    showLogin(LOCK_MSG);
    setSync('ok');
    return;
  }
  markSeen();
  if (loadCache()) {
    hideLogin();
    renderAll();
    bootDone();
    setTimeout(loadAll, 0);
    return;
  }
  try {
    await Api.session(true);
    hideLogin();
    booting = true;
    renderAll();
    bootDone();
    try { await loadAll(); } finally { booting = false; renderAll(); }
  } catch (e) {
    bootDone();
    showLogin(e.code === 'SESSION_EXPIRED' ? '' : e.message);
  }
});
