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
    catalog: () => call('catalog'),
    listShifts: year => call('list', { year }),
    saveShifts: rows => call('save', { rows }),
    deleteShifts: ids => call('remove', { ids }),
    getProfile: () => call('getProfile'),
    saveProfile: config => call('saveProfile', { config }),
    saveKeys: keys => call('saveKeys', { keys })
  };
})();

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const DAYS = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const parseYmd = iso => {
  const [y, m, d] = iso.split('-').map(Number);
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

let tPend = null;
function toast(m, o = {}) {
  const t = $('toast');
  clearTimeout(toast.h);
  if (tPend) {
    const p = tPend;
    tPend = null;
    p();
  }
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

const floats = new Set();
const closeFloats = () => floats.forEach(f => { if (!f.pop.hidden) f.close(); });

function Float(root, anchor, pop, { sameWidth = false } = {}) {
  const f = {
    pop,
    root,
    place() {
      const r = anchor.getBoundingClientRect();
      pop.style.width = sameWidth ? r.width + 'px' : '';
      const pw = pop.offsetWidth;
      const below = innerHeight - r.bottom - 12;
      const above = r.top - 12;
      pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pw - 8)) + 'px';
      if (below >= Math.min(pop.scrollHeight, 300) || below >= above) {
        pop.style.top = r.bottom + 4 + 'px';
        pop.style.bottom = 'auto';
        pop.style.maxHeight = Math.max(160, Math.min(440, below)) + 'px';
      } else {
        pop.style.bottom = innerHeight - r.top + 4 + 'px';
        pop.style.top = 'auto';
        pop.style.maxHeight = Math.max(160, Math.min(440, above)) + 'px';
      }
    },
    open() {
      floats.forEach(x => x !== f && x.close());
      pop.hidden = false;
      root.classList.add('open');
      f.place();
    },
    close() {
      pop.hidden = true;
      root.classList.remove('open');
    }
  };
  floats.add(f);
  return f;
}

document.addEventListener('pointerdown', e => {
  floats.forEach(f => {
    if (!f.pop.hidden && !f.root.contains(e.target)) f.close();
  });
});
window.addEventListener('resize', () => floats.forEach(f => { if (!f.pop.hidden) f.place(); }));
window.addEventListener('scroll', e => {
  if (e.target.nodeType === 1 && e.target.closest('.pop')) return;
  closeFloats();
}, { capture: true, passive: true });

function Combo(el, { placeholder = 'Chọn...', searchable = false, onChange = () => {} } = {}) {
  let opts = [], val = '', hl = -1, shown = [];
  el.classList.add('combo');
  el.innerHTML = '<button type="button" class="combo-btn"><span class="combo-label"></span><span class="combo-caret">▾</span></button>';
  const btn = el.firstElementChild;
  const label = btn.querySelector('.combo-label');
  const pop = document.createElement('div');
  pop.className = 'pop combo-pop';
  pop.hidden = true;
  pop.innerHTML = (searchable ? '<input class="combo-search" placeholder="Tìm..." autocomplete="off">' : '') + '<ul class="combo-list"></ul>';
  el.appendChild(pop);
  const list = pop.querySelector('.combo-list');
  const search = pop.querySelector('.combo-search');
  const fl = Float(el, btn, pop, { sameWidth: true });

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

  function open() {
    if (search) search.value = '';
    shown = opts;
    hl = Math.max(0, opts.findIndex(o => o.value === val));
    paint();
    fl.open();
    const s = list.querySelector('.sel');
    if (s) s.scrollIntoView({ block: 'nearest' });
    if (search && matchMedia('(pointer:fine)').matches) search.focus();
  }

  function pick(i) {
    const o = shown[i];
    if (!o) return;
    val = o.value;
    paintLabel();
    fl.close();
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

  const key = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (pop.hidden) open();
      else move(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Enter' && !pop.hidden) {
      e.preventDefault();
      pick(hl);
    } else if (e.key === 'Escape' && !pop.hidden) {
      e.preventDefault();
      e.stopPropagation();
      fl.close();
      btn.focus();
    }
  };

  btn.onclick = () => (pop.hidden ? open() : fl.close());
  btn.onkeydown = key;
  if (search) {
    search.onkeydown = key;
    search.oninput = () => {
      hl = 0;
      paint();
    };
  }
  list.onmousedown = e => {
    e.preventDefault();
    const li = e.target.closest('li[data-i]');
    if (li) pick(Number(li.dataset.i));
  };
  list.onmousemove = e => {
    const li = e.target.closest('li[data-i]');
    if (li && Number(li.dataset.i) !== hl) {
      hl = Number(li.dataset.i);
      list.querySelectorAll('li').forEach(x => x.classList.toggle('hl', x === li));
    }
  };

  paintLabel();
  return {
    setOptions(o) {
      opts = o;
      paintLabel();
      if (!pop.hidden) paint();
    },
    setValue(v) {
      val = v == null ? '' : v;
      paintLabel();
    },
    getValue: () => val,
    close: fl.close,
    reposition: fl.place
  };
}

const MONTHS = ['Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6', 'Th7', 'Th8', 'Th9', 'Th10', 'Th11', 'Th12'];
const WD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const ICO_CAL = '<svg class="pick-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
const ICO_CLOCK = '<svg class="pick-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

function Pick(el, { mode = 'date', placeholder = '', clearable = false, onChange = () => {} } = {}) {
  const P = { onChange };
  const ph = placeholder || (mode === 'time' ? '--:--' : mode === 'month' ? 'Chọn tháng' : 'Chọn ngày');
  el.classList.add('pick');
  el.innerHTML = `<button type="button" class="combo-btn pick-btn"><span class="pick-label"></span>${mode === 'time' ? ICO_CLOCK : ICO_CAL}</button>`;
  const btn = el.firstElementChild;
  const label = btn.firstElementChild;
  const pop = document.createElement('div');
  pop.className = 'pop pick-pop pick-' + mode;
  pop.hidden = true;
  el.appendChild(pop);
  const fl = Float(el, btn, pop);
  let val = '', cur = new Date(), sub = 'days';

  const text = () => {
    if (!val) return '';
    if (mode === 'month') return 'Tháng ' + Number(val.slice(5)) + '/' + val.slice(0, 4);
    return mode === 'date' ? fmtFull(val) : val;
  };
  const paintLabel = () => {
    const t = text();
    label.textContent = t || ph;
    label.classList.toggle('ph', !t);
  };
  const commit = v => {
    val = v;
    paintLabel();
    P.onChange(val);
  };

  function renderDays() {
    const y = cur.getFullYear(), m = cur.getMonth();
    const lead = (new Date(y, m, 1).getDay() + 6) % 7;
    const t = ymd(new Date());
    let cells = '';
    for (let i = 0; i < 42; i++) {
      const d = new Date(y, m, i - lead + 1);
      const iso = ymd(d);
      cells += `<button type="button" data-d="${iso}" class="pk-d${d.getMonth() !== m ? ' out' : ''}${iso === t ? ' today' : ''}${iso === val ? ' sel' : ''}">${d.getDate()}</button>`;
    }
    pop.innerHTML = `<div class="pk-head"><button type="button" data-nav="-1" aria-label="Tháng trước">‹</button><button type="button" class="pk-title" data-sub="months">Tháng ${m + 1}, ${y}</button><button type="button" data-nav="1" aria-label="Tháng sau">›</button></div>`
      + `<div class="pk-wd">${WD.map(x => `<span>${x}</span>`).join('')}</div><div class="pk-days">${cells}</div>`
      + `<div class="pk-foot"><button type="button" data-today>Hôm nay</button>${clearable ? '<button type="button" data-clear>Xóa</button>' : ''}</div>`;
  }

  function renderMonths() {
    const y = cur.getFullYear(), m = cur.getMonth();
    const selY = val ? Number(val.slice(0, 4)) : 0, selM = val ? Number(val.slice(5, 7)) - 1 : -1;
    const nowM = new Date();
    pop.innerHTML = `<div class="pk-head"><button type="button" data-nav="-12" aria-label="Năm trước">‹</button><b class="pk-title static">${y}</b><button type="button" data-nav="12" aria-label="Năm sau">›</button></div>`
      + `<div class="pk-months">${MONTHS.map((n, i) => `<button type="button" data-m="${i}" class="${(mode === 'month' ? selY === y && selM === i : i === m) ? 'sel' : ''}${nowM.getFullYear() === y && nowM.getMonth() === i ? ' today' : ''}">${n}</button>`).join('')}</div>`
      + (mode === 'month' ? '<div class="pk-foot"><button type="button" data-today>Tháng này</button></div>' : '');
  }

  function renderTime() {
    const [h, m] = val ? val.split(':') : ['', ''];
    const hs = Array.from({ length: 24 }, (_, i) => pad(i));
    const ms = Array.from({ length: 12 }, (_, i) => pad(i * 5));
    if (m && !ms.includes(m)) {
      ms.push(m);
      ms.sort();
    }
    pop.innerHTML = `<input class="pk-ti" value="${esc(val)}" placeholder="HH:mm" maxlength="5" inputmode="numeric" autocomplete="off">`
      + `<div class="pk-cols"><div class="pk-col">${hs.map(x => `<button type="button" data-h="${x}" class="${x === h ? 'sel' : ''}">${x}</button>`).join('')}</div>`
      + `<div class="pk-col">${ms.map(x => `<button type="button" data-mi="${x}" class="${x === m ? 'sel' : ''}">${x}</button>`).join('')}</div></div>`;
    scrollCols();
  }

  function scrollCols() {
    pop.querySelectorAll('.pk-col').forEach((c, i) => {
      const s = c.querySelector('.sel');
      if (s) c.scrollTop = s.offsetTop - c.clientHeight / 2 + s.offsetHeight / 2;
      else if (i === 0) c.scrollTop = 7 * 36;
    });
  }

  const render = () => (mode === 'time' ? renderTime() : mode === 'month' || sub === 'months' ? renderMonths() : renderDays());

  pop.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.nav) {
      cur = new Date(cur.getFullYear(), cur.getMonth() + Number(d.nav), 1);
      render();
    } else if (d.sub) {
      sub = d.sub;
      render();
    } else if (d.d) {
      commit(d.d);
      fl.close();
    } else if (d.m !== undefined) {
      if (mode === 'month') {
        commit(cur.getFullYear() + '-' + pad(Number(d.m) + 1));
        fl.close();
      } else {
        cur = new Date(cur.getFullYear(), Number(d.m), 1);
        sub = 'days';
        render();
      }
    } else if (d.today !== undefined) {
      const n = new Date();
      commit(mode === 'month' ? n.getFullYear() + '-' + pad(n.getMonth() + 1) : ymd(n));
      fl.close();
    } else if (d.clear !== undefined) {
      commit('');
      fl.close();
    } else if (d.h !== undefined) {
      commit(d.h + ':' + (val ? val.slice(3) : '00'));
      renderTime();
    } else if (d.mi !== undefined) {
      commit((val ? val.slice(0, 2) : '08') + ':' + d.mi);
      fl.close();
    }
  };

  pop.onkeydown = e => {
    if (!e.target.matches('.pk-ti')) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const m = e.target.value.trim().match(/^(\d{1,2}):?(\d{2})$/);
      if (m && Number(m[1]) < 24 && Number(m[2]) < 60) {
        commit(pad(m[1]) + ':' + m[2]);
        fl.close();
        btn.focus();
      } else e.target.select();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      fl.close();
      btn.focus();
    }
  };

  btn.onclick = () => {
    if (!pop.hidden) return fl.close();
    sub = 'days';
    cur = val && mode !== 'time' ? (mode === 'month' ? new Date(Number(val.slice(0, 4)), Number(val.slice(5, 7)) - 1, 1) : parseYmd(val)) : new Date();
    render();
    fl.open();
    if (mode === 'time') {
      scrollCols();
      if (matchMedia('(pointer:fine)').matches) pop.querySelector('.pk-ti').focus();
    }
  };
  btn.onkeydown = e => {
    if (e.key === 'Escape' && !pop.hidden) {
      e.preventDefault();
      e.stopPropagation();
      fl.close();
    }
  };

  P.setValue = v => {
    val = v || '';
    paintLabel();
  };
  P.getValue = () => val;
  P.close = fl.close;
  P.focus = () => btn.focus();
  el._p = P;
  paintLabel();
  return P;
}

const CONFIG = {
  TYPE_HUES: { FIXED: 245, MAKEUP: 28 },
  HUE_POOL: [160, 330, 190, 48, 280, 8, 215, 100],
  MOTION: { countMs: 380, staggerMs: 0, staggerMax: 0 },
  BRAND: { name: 'BCC', full: 'Bảng Công Giáo Viên', tagline: 'Bảng chấm công & lương giáo viên', author: 'Tuấn Kiệt', year: 2026, version: '3.2' },
  PAY: {
    FIXED: { base: 80000, perStudent: 30000, cap: 300000, cancel: 50000 },
    MAKEUP: { moreThan: 3, fullPct: 100, partialPct: 75 }
  },
  MAIL: {
    labels: { bu: 'Địa điểm', time: 'Thời gian', type: 'Loại', link: 'Links?' }
  },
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
function missingOf(r) {
  const m = [];
  if (!r.type) m.push(['Loại trực', 'fType']);
  if (!r.date) m.push(['Ngày', 'fDate']);
  if (!r.bu) m.push(['Cơ sở', 'fBu']);
  if (!r.shift && !(r.start && r.end)) m.push(['Shift', 'fShift']);
  else if (!r.start || !r.end) m.push(['Shift này chưa có giờ (thêm giờ vào bảng RANK_LUONG)', 'fShift']);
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
const PAGE_TITLES = { work: 'Bảng công', cal: 'Lịch tháng', up: 'Dự kiến', year: 'Tổng kết năm', hist: 'Lịch sử ca', recon: 'Đối soát HR', profile: 'Hồ sơ' };
const PERIOD_PAGES = ['work', 'cal', 'year'];
const pageRenderers = {};
const KEY_DEFS = [
  ['Trang', [['month', 'Bảng công', '1'], ['cal', 'Lịch tháng', '2'], ['up', 'Dự kiến', '3'], ['year', 'Tổng kết năm', '4'], ['hist', 'Lịch sử ca', '5'], ['recon', 'Đối soát HR', '6']]],
  ['Chung', [['add', 'Thêm ca', 'n'], ['prev', 'Tháng / năm trước', 'ArrowLeft'], ['next', 'Tháng / năm sau', 'ArrowRight'], ['sal', 'Xem / ẩn lương', 's'], ['find', 'Tìm kiếm', 'f']]],
  ['Ca đã chọn', [['all', 'Chọn tất cả', 'a'], ['check', 'Check / bỏ check', 'c'], ['dup', 'Nhân đôi', 'd'], ['del', 'Xóa', 'Delete']]]
];
const NAV_KEY = { work: 'month', cal: 'cal', up: 'up', year: 'year', hist: 'hist', recon: 'recon' };
const KEYMAP_KEY = 'gv_keymap';
const keyDefaults = () => Object.fromEntries(KEY_DEFS.flatMap(([, l]) => l.map(([id, , k]) => [id, k])));
let keymap = keyDefaults();
try {
  const saved = JSON.parse(localStorage.getItem(KEYMAP_KEY) || '{}');
  Object.keys(saved).forEach(a => { if (a in keymap) keymap[a] = saved[a]; });
} catch {}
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
const savedView = (() => { try { return localStorage.getItem('gv_view'); } catch { return null; } })();
let view = VIEWS.includes(savedView) ? savedView : 'cards';
let lastListView = view;
let page = 'cal';
let editId = null, formType = '', showSal = false, fopen = false;
const SAL_KEY = 'gv_sal';
try { showSal = sessionStorage.getItem(SAL_KEY) === '1'; } catch {}
const saveSal = () => { try { sessionStorage.setItem(SAL_KEY, showSal ? '1' : '0'); } catch {} };
let year = new Date().getFullYear(), month = ymOf(new Date());
/* Nhớ trang đang xem: F5 không còn nhảy về Lịch. Ưu tiên #hash, rồi đến bản đã lưu, cuối cùng mới là mặc định. */
const NAV_STORE = 'gv_nav_v1';
function restoreNav() {
  let n = {};
  try { n = JSON.parse(localStorage.getItem(NAV_STORE) || '{}') || {}; } catch {}
  let h = '';
  try { h = decodeURIComponent((location.hash || '').slice(1)); } catch {}
  const p = PAGE_TITLES[h] ? h : PAGE_TITLES[n.page] ? n.page : 'cal';
  if (/^\d{4}-\d{2}$/.test(n.month || '')) { month = n.month; year = Number(n.month.slice(0, 4)); }
  if (p === 'year' && /^\d{4}$/.test(String(n.year || ''))) year = Number(n.year);
  page = p;
  scope = p === 'year' ? 'year' : 'month';
  if (p === 'cal') view = 'cal';
}
function saveNav() {
  try { localStorage.setItem(NAV_STORE, JSON.stringify({ page, month, year })); } catch {}
  try { if (location.hash !== '#' + page) history.replaceState(null, '', '#' + page); } catch {}
}
restoreNav();
window.addEventListener('pagehide', () => { try { localStorage.setItem(NAV_STORE, JSON.stringify({ page, month, year })); } catch {} });
let repeatDows = new Set(), dowAuto = true, quick = [], queue = [], flushing = false;
const flt = { q: '', type: new Set(), bu: new Set(), shift: new Set(), st: new Set() };
const FLT_KEYS = ['type', 'bu', 'shift', 'st'];
const shiftKey = r => r.shift || (r.start && r.end ? r.start + '-' + r.end : '');
const stKey = r => (r.cancel ? 'huy' : r.check ? 'da' : 'chua');
const sel = new Set();
const hiding = new Set();
const upOpen = new Set();
let upInit = false;

const findRow = id => rows.find(r => r.id === id);

const cmbBu = Combo($('fBu'), { placeholder: 'Chọn cơ sở', searchable: true });
const cmbType = ShiftPills($('fType'), v => setType(v), { sticky: true, empty: 'Chưa có loại trực nào' });
const cmbShift = Combo($('fShift'), { placeholder: 'Chọn ca / shift', onChange: () => onShiftChange() });
const cmbRank = Combo($('cfgRank'), { placeholder: 'Chọn rank', searchable: true });
const pkDate = Pick($('fDate'), { mode: 'date' });
const pkStart = Pick($('fStart'), { mode: 'time' });
const pkEnd = Pick($('fEnd'), { mode: 'time' });
const pkUntil = Pick($('fUntil'), { mode: 'date', clearable: true });
const pkDup = Pick($('dupFrom'), { mode: 'date' });
const pkMonth = Pick($('mPick'), { mode: 'month' });
const pkRk = Pick($('rkFrom'), { mode: 'date' });

function ShiftPills(el, onChange, { sticky = false, empty = 'Chưa có ca nào trong bảng' } = {}) {
  let opts = [], val = '', shown = [];
  el.classList.add('pills');
  const paint = () => {
    shown = val && !opts.some(o => o.value === val) ? [...opts, { value: val, label: val }] : opts;
    el.innerHTML = shown.length
      ? shown.map((o, i) => `<button type="button" class="pill${o.value === val ? ' on' : ''}" data-i="${i}" aria-pressed="${o.value === val}">${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</button>`).join('')
      : '<em class="dash">' + esc(empty) + '</em>';
  };
  el.onclick = e => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    const o = shown[Number(b.dataset.i)];
    if (!o) return;
    val = !sticky && val === o.value ? '' : o.value;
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
    localStorage.setItem(CACHE_KEY, JSON.stringify({ rows, ranks, cfg, BUS, shifts, sig: lastSig, savedAt: Date.now() }));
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
    lastSig = d.sig || '';
    lastPullAt = lastSyncAt = d.savedAt || 0;
    return true;
  } catch {
    return false;
  }
}

const clearCache = () => localStorage.removeItem(CACHE_KEY);
['gv_pin', 'gv_pin_expire', 'gv_cache_v1', 'gv_cache_v2', 'gv_cache_v3', 'gv_year', 'gv_month', 'gv_cols', 'gv_heat'].forEach(k => localStorage.removeItem(k));

let lastSyncAt = 0, lastPullAt = 0;
const hhmm = t => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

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
  const n = queue.length;
  /* còn thay đổi chưa gửi thì không được báo xanh "đã đồng bộ" */
  if (st === 'ok' && n) st = 'busy';
  e.dataset.s = st;
  const okTxt = 'Đã đồng bộ' + (lastSyncAt ? ' lúc ' + hhmm(lastSyncAt) : '');
  e.title = n ? 'Chờ đồng bộ ' + n + ' thay đổi' : { ok: okTxt, busy: 'Đang cập nhật ngầm...', off: 'Đang offline — dữ liệu được giữ trên máy', err: 'Chưa đồng bộ được — sẽ tự thử lại' }[st];
  e.classList.toggle('pending', n > 0);
}

let flushFails = 0, flushTimer = 0;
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
      /* Chỉ bỏ thay đổi khi máy chủ từ chối hẳn (lỗi 4xx); lỗi tạm thời (timeout, Apps Script chậm, 5xx) thì giữ lại và tự thử lại */
      const permanent = e.status >= 400 && e.status < 500 && ![401, 408, 429].includes(e.status);
      if (permanent) {
        queue.shift();
        saveQueue();
        flushFails = 0;
        toast('Máy chủ từ chối một thay đổi: ' + e.message, { ms: 6000 });
      } else {
        flushFails++;
        if (flushFails === 1) toast('Chưa đồng bộ được — dữ liệu vẫn được giữ trên máy, app sẽ tự thử lại', { ms: 5000 });
        clearTimeout(flushTimer);
        flushTimer = setTimeout(flush, Math.min(300000, 15000 * 2 ** Math.min(flushFails - 1, 5)));
      }
      setSync('err');
    }
    flushing = false;
    return;
  }
  flushFails = 0;
  flushing = false;
  /* Lưu xong chỉ cần cập nhật cache: dữ liệu cục bộ đã đúng, khỏi tải lại cả bảng (đỡ chậm + đỡ giật) */
  if (sent) { lastSyncAt = Date.now(); saveCache(); }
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
  saveSal();
  if (!$('app').hidden) renderAll();
}
const bumpIdle = () => {};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  ping();
  if (!$('app').hidden && Date.now() - lastPullAt > 120000) loadAll();
});
/* Đang mở app thì cứ 5 phút báo máy chủ một lần để phiên không hết hạn; đóng tab thì ngừng báo; phiên hết hạn sau 30 ngày không hoạt động */
setInterval(ping, 5 * 60 * 1000);
window.addEventListener('beforeunload', e => {
  if (queue.length || flushing) {
    e.preventDefault();
    e.returnValue = '';
  }
});
/* Đóng/tải lại tab trong lúc còn nút "Hoàn tác": chốt việc xóa vào hàng đợi để không bị hiện lại */
window.addEventListener('pagehide', () => {
  if (tPend) {
    const p = tPend;
    tPend = null;
    p();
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

let lastSig = '';
async function pull() {
  setSync('busy');
  try {
    const d = await Api.bootstrap('');
    /* Dữ liệu máy chủ không đổi thì khỏi vẽ lại cả trang (đỡ giật) */
    const sig = JSON.stringify([d.rows, d.ranks, d.cfg, d.bus, d.shifts, d.keys]);
    lastPullAt = lastSyncAt = Date.now();
    if (sig === lastSig && !queue.length) { setSync('ok'); return true; }
    lastSig = sig;
    if (!queue.length) rows = (d.rows || []).filter(r => !hiding.has(r.id));
    ranks = d.ranks || [];
    cfg = d.cfg || {};
    BUS = d.bus || [];
    shifts = d.shifts || [];
    applyRemoteKeys(d.keys);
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
  /* Dữ liệu trên máy còn mới (<20 giây) thì khỏi hỏi máy chủ; bấm "Làm mới" thì luôn tải */
  if (!force && rows.length && !queue.length && Date.now() - lastPullAt < 45000) { setSync('ok'); return Promise.resolve(); }
  if (loading) return loading;
  loading = (async () => {
    try {
      await flush();
      if (!queue.length) {
        try { await pull(); }
        catch (e1) {
          /* Apps Script khởi động nguội / chậm: có dữ liệu trên máy thì thử lại âm thầm một lần, không báo lỗi */
          if (rows.length && e1.status >= 500 && navigator.onLine) { await new Promise(r => setTimeout(r, 1500)); await pull(); }
          else throw e1;
        }
      }
    } catch (e) {
      if (e.code !== 'SESSION_EXPIRED') toast((rows.length ? 'Đang hiển thị dữ liệu đã lưu — ' : 'Lỗi tải dữ liệu: ') + e.message);
    } finally {
      loading = null;
    }
  })();
  return loading;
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
const filterCount = () => (flt.q.trim() ? 1 : 0) + FLT_KEYS.reduce((n, k) => n + flt[k].size, 0);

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
  if (flt.type.size && !flt.type.has(r.type)) return false;
  if (flt.bu.size && !flt.bu.has(r.bu)) return false;
  if (flt.shift.size && !flt.shift.has(shiftKey(r))) return false;
  if (flt.st.size && !flt.st.has(stKey(r))) return false;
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
    box.innerHTML = '<div class="fl-top"><input data-q type="search" placeholder="Tìm theo ghi chú, link, cơ sở, shift..."><button type="button" class="btn-sm" data-clear>Xóa bộ lọc</button></div><div class="fl-groups" data-groups></div>';
    inp = box.querySelector('[data-q]');
  }
  if (document.activeElement !== inp) inp.value = flt.q;
  const uniq = f => [...new Set(rows.map(f).filter(Boolean))].sort();
  const groups = [
    ['type', 'Loại trực', uniq(r => r.type).map(v => [v, v])],
    ['bu', 'Cơ sở', uniq(r => r.bu).map(v => [v, v])],
    ['shift', 'Ca', uniq(shiftKey).map(v => [v, v])],
    ['st', 'Trạng thái', [['chua', 'Chưa check'], ['da', 'Đã check'], ['huy', 'Cancel']]]
  ];
  box.querySelector('[data-groups]').innerHTML = groups.filter(g => g[2].length).map(([k, label, opts]) =>
    `<div class="fl-g"><b>${label}</b>${opts.map(([v, t]) => `<button type="button" class="pill${flt[k].has(v) ? ' on' : ''}" aria-pressed="${flt[k].has(v)}" data-f="${k}" data-v="${esc(v)}">${esc(t)}</button>`).join('')}</div>`).join('');
}

const initials = n => String(n || '').trim().split(/\s+/).filter(Boolean).slice(-2).map(w => w[0]).join('').toUpperCase() || 'GV';
const avtKey = () => 'gv_avt_' + String(cfg[CODE_KEY] || '').toUpperCase();
const getAvt = () => { try { return localStorage.getItem(avtKey()) || ''; } catch { return ''; } };
function paintAvt() {
  const u = getAvt();
  ['uAv', 'pAv'].forEach(id => {
    const el = $(id);
    if (!el) return;
    el.style.backgroundImage = u ? 'url(' + u + ')' : '';
    el.textContent = u ? '' : initials(cfg.hoTen);
    el.classList.toggle('has-img', !!u);
  });
  $('avtDel').hidden = !u;
}
function cropAvt(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const n = 256, s = Math.min(img.width, img.height);
      const c = document.createElement('canvas');
      c.width = c.height = n;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, n, n);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Không đọc được ảnh')); };
    img.src = url;
  });
}
function renderHeader() {
  const full = CONFIG.BRAND.full || APP_NAME;
  $('brandName').textContent = full;
  $('uName').textContent = cfg.hoTen || 'Chưa nhập họ tên';
  $('uCode').textContent = cfg[CODE_KEY] ? 'Mã LMS ' + cfg[CODE_KEY] : 'Chưa có mã LMS';
  paintAvt();
  $('pageTitle').textContent = PAGE_TITLES[page];
  $('pageSub').textContent = '';
  document.title = (PAGE_TITLES[page] ? PAGE_TITLES[page] + ' · ' : '') + full;
}

function renderScope() {
  document.body.dataset.page = page;
  saveNav();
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
          <div class="up-b">${r.note ? `<div class="up-n">${esc(r.note)}</div>` : ''}<div class="up-t"><span class="tag" style="--th:${hue(r.type)}">${esc(r.type)}</span>${r.bu ? `<span class="up-bu">${esc(r.bu)}</span>` : ''}${r.start || r.end ? `<span class="up-h">${esc(r.start)} – ${esc(r.end)}</span>` : ''}</div></div>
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
  const list = formType && !TYPES.includes(formType) ? [...TYPES, formType] : TYPES;
  cmbType.setOptions(list.map(t => ({ value: t, label: t })));
  cmbType.setValue(formType);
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

function syncShifts(extra = '') {
  const keep = extra || cmbShift.getValue();
  const list = (shifts || []).map(s => ({ value: s.shift, label: s.shift, sub: s.time && s.time !== s.shift ? s.time : '' }));
  if (keep && !list.some(o => o.value === keep)) list.push({ value: keep, label: keep });
  cmbShift.setOptions(list);
}

function showShiftTime() {
  const s = pkStart.getValue(), e = pkEnd.getValue(), box = $('shiftTime');
  box.hidden = !cmbShift.getValue() && !(s && e);
  box.textContent = s && e ? 'Giờ: ' + s + ' – ' + e : 'Shift này chưa có giờ trong bảng RANK_LUONG';
  box.classList.toggle('bad', !(s && e));
}

function onShiftChange() {
  const v = cmbShift.getValue();
  const found = (shifts || []).find(s => s.shift === v);
  const m = String((found && found.time) || v || '').match(/(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/);
  pkStart.setValue(m ? pad(m[1]) + ':' + m[2] : '');
  pkEnd.setValue(m ? pad(m[3]) + ':' + m[4] : '');
  showShiftTime();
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
  [...rows].sort((a, b) => String(b.date).localeCompare(String(a.date))).forEach(r => {
    const k = [r.type, r.bu, r.shift].join('|');
    if (r.type && !seen.has(k) && out.length < 5) {
      seen.add(k);
      out.push(r);
    }
  });
  quick = out;
  $('quickBox').hidden = true; /* ẩn mục "Dùng lại ca gần đây" */
  $('quickChips').innerHTML = out.map((r, i) => `<button type="button" class="chip" data-qi="${i}">${esc([r.type, r.bu, r.shift].filter(Boolean).join(' · '))}</button>`).join('');
}

function lastType() {
  let v = '';
  try {
    v = localStorage.getItem('gv_type') || '';
  } catch {}
  return TYPES.includes(v) ? v : (TYPES[0] || '');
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
    const hit = (shifts || []).find(s => String(s.time || '').replace(/\s/g, '') === p.start + '-' + p.end);
    cmbShift.setValue(hit ? hit.shift : '');
    pkStart.setValue(p.start);
    pkEnd.setValue(p.end);
    showShiftTime();
    got.push(hit ? hit.shift : p.start + '–' + p.end + ' (chưa có shift tương ứng — hãy chọn Shift)');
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
  editId = id || null;
  const t = today();
  const base = { date: t.startsWith(month) ? t : month + '-01', type: '', bu: '', shift: '', start: '', end: '', cancel: false, students: 0, link: '', note: '' };
  const r = id ? findRow(id) : preset ? { ...base, ...preset } : base;
  if (!r) return;
  let shiftVal = r.shift || '';
  if (!shiftVal && r.start && r.end) {
    const hit = (shifts || []).find(s => String(s.time || s.shift || '').replace(/\s/g, '').replace(/–/g, '-') === r.start + '-' + r.end);
    if (hit) shiftVal = hit.shift;
  }
  syncShifts(shiftVal);

  $('dTitle').textContent = id ? 'Sửa ca' : isDup ? 'Nhân đôi ca' : 'Thêm ca';
  pkDate.setValue(r.date);
  cmbBu.setValue(r.bu);
  cmbShift.setValue(shiftVal);
  pkStart.setValue(r.start || '');
  pkEnd.setValue(r.end || '');
  showShiftTime();
  $('fCancelled').checked = !!r.cancel;
  $('fStudents').value = r.students || 0;
  $('fClass').value = r.classCode || '';
  clearInvalid();
  $('fLink').value = r.link || '';
  $('fNote').value = r.note || '';
  $('fDel').hidden = !id;
  $('fDup').hidden = !id;
  $('fNext').hidden = !!id;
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

async function saveForm(next = false) {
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
    if (list[0].type) localStorage.setItem('gv_type', list[0].type);
  } catch {}
  const again = next === true && !editId && !$('fRepeat').checked;
  const keep = { date: list[0].date, type: list[0].type, bu: list[0].bu, shift: list[0].shift, start: list[0].start, end: list[0].end };
  $('dlg').close();
  if (scope === 'month' && !$('fRepeat').checked) {
    month = list[0].date.slice(0, 7);
    year = Number(month.slice(0, 4));
  }
  commitRows(list, list.length > 1 ? 'Đã tạo ' + list.length + ' ca' : 'Đã lưu ca');
  if (again) openForm(null, keep);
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
  saveSal();
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  closeFloats();
  $('loginScreen').hidden = false;
  $('app').hidden = true;
  $('pinInput').value = '';
  try { $('codeInput').value = localStorage.getItem('gv_code') || ''; } catch {}
  $('loginError').style.color = '';
  $('loginError').hidden = !errorMsg;
  $('loginError').textContent = errorMsg || '';
  setTimeout(() => ($('codeInput').value ? $('pinInput') : $('codeInput')).focus(), 80);
  fetch('/api/auth?action=warm', { cache: 'no-store' }).catch(() => {});
}

function hideLogin() {
  $('loginScreen').hidden = true;
  $('app').hidden = false;
  lastPing = Date.now();
}

function bootStep(n, st) {
  $('bs' + n).dataset.s = st;
}
function bootShow() {
  const b = $('boot');
  b.hidden = false;
  b.classList.remove('out');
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
  saveSal();
  bumpIdle();
  renderAll();
}

on('btnLogin', 'click', async () => {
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
    try { localStorage.setItem('gv_code', code); } catch {}
    try { localStorage.setItem(TAB_KEY, '1'); } catch {}
    if (loadCache()) {
      hideLogin();
      renderAll();
      loadAll();
    } else {
      /* Chưa có dữ liệu lưu sẵn: giữ màn tải đến khi có dữ liệu, không để app trống/"Chưa có ca" */
      bootShow();
      bootStep(1, 'ok');
      bootStep(2, 'run');
      hideLogin();
      await loadAll();
      bootStep(2, 'ok');
      bootDone();
    }
  } catch (err) {
    bootDone();
    showLogin(err.message || 'Sai mật khẩu hoặc mã giáo viên');
  } finally {
    $('btnLogin').disabled = false;
    $('btnLogin').textContent = 'Đăng nhập';
  }
});
['codeInput', 'pinInput'].forEach(id => on(id, 'keydown', e => { if (e.key === 'Enter') $('btnLogin').click(); }));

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
  const f = e.target.closest('[data-f]');
  if (f) {
    const set = flt[f.dataset.f], v = f.dataset.v;
    if (set.has(v)) set.delete(v); else set.add(v);
    updateBadges();
    renderFilter();
    renderList();
    renderUpcoming();
    return;
  }
  if (!e.target.closest('[data-clear]')) return;
  flt.q = '';
  FLT_KEYS.forEach(k => flt[k].clear());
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
const KEYS_DIRTY = 'gv_keys_dirty';
const KEY_ALIAS = { '←': 'ArrowLeft', left: 'ArrowLeft', arrowleft: 'ArrowLeft', '→': 'ArrowRight', right: 'ArrowRight', arrowright: 'ArrowRight', '↑': 'ArrowUp', up: 'ArrowUp', arrowup: 'ArrowUp', '↓': 'ArrowDown', down: 'ArrowDown', arrowdown: 'ArrowDown', del: 'Delete', delete: 'Delete', space: ' ', enter: 'Enter' };
const normKey = v => {
  const s = String(v == null ? '' : v).trim();
  return KEY_ALIAS[s.toLowerCase()] || (s.length === 1 ? s.toLowerCase() : s);
};
const keyRows = () => KEY_DEFS.flatMap(([, l]) => l.map(([id, d]) => ({ id, label: d, key: keyLabel(keymap[id]) })));
const persistKeys = () => { try { localStorage.setItem(KEYMAP_KEY, JSON.stringify(keymap)); } catch {} };
let keysTimer = 0;
function pushKeys() {
  try { localStorage.setItem(KEYS_DIRTY, '1'); } catch {}
  clearTimeout(keysTimer);
  keysTimer = setTimeout(async () => {
    try {
      await Api.saveKeys(keyRows());
      try { localStorage.removeItem(KEYS_DIRTY); } catch {}
    } catch {}
  }, 600);
}
function applyRemoteKeys(remote) {
  let dirty = false;
  try { dirty = localStorage.getItem(KEYS_DIRTY) === '1'; } catch {}
  if (!remote || !Object.keys(remote).length || dirty) return pushKeys();
  Object.keys(keymap).forEach(a => {
    const v = normKey(remote[a]);
    if (v) keymap[a] = v;
  });
  persistKeys();
  renderNavKeys();
  if ($('keysDlg').open) renderKeys();
}
function renderNavKeys() {
  document.querySelectorAll('#bnav .nav-list>button[data-nav]').forEach(b => {
    const act = NAV_KEY[b.dataset.nav];
    let k = b.querySelector('.nav-k');
    if (!act || !keymap[act]) return k && k.remove();
    if (!k) {
      k = document.createElement('span');
      k.className = 'nav-k';
      b.appendChild(k);
    }
    k.textContent = keyLabel(keymap[act]);
  });
}
function renderKeys() {
  renderNavKeys();
  $('keysBody').innerHTML = KEY_DEFS.map(([t, l]) => `<div class="keys-grp"><h4>${t}</h4>${l.map(([id, d]) => `<div class="keys-row"><span>${d}</span><button type="button" class="keys-edit${keyCapture === id ? ' cap' : ''}" data-a="${id}">${keyCapture === id ? 'Nhấn phím…' : `<kbd>${esc(keyLabel(keymap[id]))}</kbd>`}</button></div>`).join('')}</div>`).join('')
    + '<div class="keys-grp"><h4>Cố định</h4><div class="keys-row"><span>Bỏ chọn / đóng</span><span class="keys-k"><kbd>Esc</kbd></span></div><div class="keys-row"><span>Lưu ca</span><span class="keys-k"><kbd>Ctrl</kbd><kbd>Enter</kbd></span></div></div>';
}
renderNavKeys();
const openKeys = () => {
  keyCapture = '';
  renderKeys();
  $('keysDlg').showModal();
};
on('btnKeys', 'click', openKeys);
on('keysClose', 'click', () => $('keysDlg').close());
$('keysDlg').addEventListener('close', () => { keyCapture = ''; });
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
  persistKeys();
  pushKeys();
  renderKeys();
}, true);
on('keysReset', 'click', () => {
  keymap = keyDefaults();
  keyCapture = '';
  try { localStorage.removeItem(KEYMAP_KEY); } catch {}
  pushKeys();
  renderKeys();
});

$('quickChips').onclick = e => {
  const b = e.target.closest('[data-qi]');
  if (!b) return;
  const r = quick[Number(b.dataset.qi)];
  cmbBu.setValue(r.bu);
  syncShifts(r.shift || '');
  cmbShift.setValue(r.shift || '');
  if (r.shift) onShiftChange();
  else {
    pkStart.setValue(r.start || '');
    pkEnd.setValue(r.end || '');
    showShiftTime();
  }
  $('fCancelled').checked = false;
  $('fStudents').value = r.students || 0;
  $('fClass').value = r.classCode || '';
  setType(r.type);
  updateSalaryPreview();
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
on('fNext', 'click', () => saveForm(true));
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

on('avtPick', 'click', () => $('avtFile').click());
on('avtFile', 'change', async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const d = await cropAvt(f);
    localStorage.setItem(avtKey(), d);
    paintAvt();
    toast('Đã cập nhật ảnh đại diện');
  } catch (err) {
    toast('Lỗi: ' + err.message);
  }
});
on('avtDel', 'click', () => {
  try { localStorage.removeItem(avtKey()); } catch {}
  paintAvt();
  toast('Đã xóa ảnh đại diện');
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

on('refresh', 'click', () => loadAll(true).then(() => toast('Đã làm mới dữ liệu')));
on('logout', 'click', async () => {
  const msg = queue.length ? 'Còn ' + queue.length + ' thay đổi chưa đồng bộ. Đăng xuất?' : 'Bạn chắc chắn muốn đăng xuất?';
  if (!(await showConfirm(msg, 'Đăng xuất'))) return;
  await Api.logout().catch(() => {});
  try { localStorage.removeItem(TAB_KEY); } catch {}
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
const THEME_COLOR = { light: '#c4161c', dark: '#121011' };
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
  document.querySelectorAll('[data-theme-set]').forEach(b => b.classList.toggle('on', b.dataset.themeSet === theme));
}
function setTheme(t) {
  theme = t;
  try { localStorage.setItem(THEME_KEY, theme); } catch {}
  applyTheme();
}
$('themeSeg').innerHTML = Object.keys(THEME_ICONS).map(k => `<button type="button" data-theme-set="${k}" title="${THEME_NAMES[k]}" aria-label="${THEME_NAMES[k]}">${THEME_ICONS[k]}</button>`).join('');
$('themeSeg').onclick = e => {
  const b = e.target.closest('[data-theme-set]');
  if (b) setTheme(b.dataset.themeSet);
};
applyTheme();

const MORE_PAGES = ['hist', 'recon', 'profile'];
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

['dlg', 'dupDlg', 'keysDlg'].forEach(id => {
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
    month: () => setPage('work'),
    cal: () => setPage('cal'),
    up: () => setPage('up'),
    year: () => setPage('year'),
    hist: () => setPage('hist'),
    recon: () => setPage('recon'),
    sal: toggleSal,
    find: () => {
      if (page !== 'work') setPage('work');
      fopen = true;
      renderAll();
      const q = $('filter').querySelector('[data-q]');
      if (q) q.focus();
    },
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

document.addEventListener('DOMContentLoaded', async () => {
  loadQueue();
  setSync('busy');
  fetch('/api/auth?action=warm', { cache: 'no-store' }).catch(() => {});
  let fresh = false;
  try { fresh = !localStorage.getItem(TAB_KEY); } catch {}
  if (fresh) {
    bootStep(1, 'ok');
    bootDone();
    showLogin();
    setSync('ok');
    return;
  }
  /* Có dữ liệu lưu sẵn: hiện ngay, rồi đồng bộ ngầm (không chờ máy chủ) */
  if (loadCache()) {
    hideLogin();
    renderAll();
    bootStep(1, 'ok');
    bootDone();
    /* Để trình duyệt vẽ xong dữ liệu đã lưu rồi mới làm mới ngầm */
    setTimeout(loadAll, 0);
    return;
  }
  try {
    await Api.session(true);
    bootStep(1, 'ok');
    hideLogin();
    bootStep(2, 'run');
    await loadAll();
    bootStep(2, 'ok');
    bootDone();
  } catch (e) {
    bootStep(1, 'err');
    bootDone();
    showLogin(e.code === 'SESSION_EXPIRED' ? '' : e.message);
  }
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

(() => {
  const C = CONFIG.RECON;
  const norm = s => String(s ?? '').normalize('NFC').trim().toLowerCase();
  const toMin = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
  const hm = (h, m) => pad(h) + ':' + pad(m || 0);
  const parseTime = s => { const m = String(s).match(/(\d{1,2})\s*[:h]\s*(\d{0,2})\s*(?:-|–|đến|to)\s*(\d{1,2})\s*[:h]?\s*(\d{0,2})/i); return m ? { start: hm(m[1], m[2]), end: hm(m[3], m[4]) } : null; };
  const parseOne = s => { const m = String(s).match(/(\d{1,2})\s*[:h]\s*(\d{0,2})/); return m ? hm(m[1], m[2]) : ''; };
  const parseDate = (s, y) => {
    s = String(s);
    let m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return m[3] + '-' + pad(m[2]) + '-' + pad(m[1]);
    m = s.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
    m = s.match(/(\d{1,2})\/(\d{1,2})(?![\d/])/); return m ? y + '-' + pad(m[2]) + '-' + pad(m[1]) : '';
  };
  const num = v => Number(String(v ?? '').replace(/[^\d]/g, '')) || 0;

  function parseHr(text, y) {
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) throw new Error('Cần dán cả dòng tiêu đề + ít nhất 1 dòng dữ liệu');
    const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
    const cells = l => l.split(sep).map(x => x.trim().replace(/^"|"$/g, ''));
    const head = cells(lines[0]).map(norm), used = new Set(), idx = {};
    ['date', 'start', 'end', 'time', 'bu', 'type', 'salary'].forEach(k => {
      idx[k] = head.findIndex((h, i) => !used.has(i) && C.aliases[k].some(a => h === a || h.includes(a)));
      if (idx[k] >= 0) used.add(idx[k]);
    });
    if (idx.date < 0) throw new Error('Không thấy cột ngày — sửa tên cột trong config.js › RECON.aliases.date');
    return lines.slice(1).map(l => {
      const c = cells(l), date = parseDate(c[idx.date], y);
      if (!date) return null;
      const t = idx.start >= 0 ? { start: parseOne(c[idx.start]), end: idx.end >= 0 ? parseOne(c[idx.end]) : '' } : idx.time >= 0 ? parseTime(c[idx.time]) : null;
      return { date, start: t ? t.start : '', end: t ? t.end : '', bu: idx.bu >= 0 ? c[idx.bu] : '', type: idx.type >= 0 ? c[idx.type] : '', salary: idx.salary >= 0 ? num(c[idx.salary]) : 0 };
    }).filter(Boolean);
  }

  function compare(hr) {
    if (!hr.length) return [];
    const dates = hr.map(h => h.date).sort(), lo = dates[0], hi = dates[dates.length - 1];
    const pool = rows.filter(r => r.date >= lo && r.date <= hi), used = new Set(), out = [];
    hr.forEach(h => {
      const cand = pool.filter(r => !used.has(r.id) && r.date === h.date);
      let m = h.start ? cand.find(r => r.start === h.start) || cand.find(r => r.start && Math.abs(toMin(r.start) - toMin(h.start)) <= C.timeToleranceMin) : (cand.length === 1 ? cand[0] : null);
      if (!m) return out.push({ s: 'hr', h, why: ['HR có, sổ của bạn chưa có'] });
      used.add(m.id);
      const why = [];
      if (h.end && m.end && h.end !== m.end) why.push('Giờ kết thúc: HR ' + h.end + ' ≠ ' + m.end);
      if (h.bu && m.bu && !norm(h.bu).includes(norm(m.bu)) && !norm(m.bu).includes(norm(h.bu))) why.push('Cơ sở: HR ' + h.bu + ' ≠ ' + m.bu);
      if (h.salary && Math.abs(h.salary - m.salary) > C.salaryTolerance) why.push('Lương: HR ' + h.salary.toLocaleString('vi-VN') + ' ≠ ' + m.salary.toLocaleString('vi-VN') + ' (lệch ' + (h.salary - m.salary).toLocaleString('vi-VN') + ')');
      out.push({ s: why.length ? 'diff' : 'ok', h, m, why });
    });
    pool.filter(r => !used.has(r.id)).forEach(m => out.push({ s: 'mine', h: { date: m.date, start: m.start, end: m.end, bu: m.bu }, m, why: [m.cancel ? 'Ca cancel — HR không tính' : 'Sổ có, HR chưa tính'] }));
    return out.sort((a, b) => a.h.date.localeCompare(b.h.date) || (a.h.start || '').localeCompare(b.h.start || ''));
  }

  let ym = '', result = [], hrText = '', pkYm = null;
  const badge = { ok: ['s-ok', 'Khớp'], diff: ['s-diff', 'Lệch'], hr: ['s-hr', 'Thiếu ở sổ'], mine: ['s-mine', 'Thừa ở sổ'] };

  function histView() {
    const list = rows.filter(r => r.date.startsWith(ym)).sort((a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || ''));
    const total = list.filter(r => !r.cancel || r.salary).reduce((s, r) => s + r.salary, 0), un = list.filter(r => !r.check).length;
    const body = list.map(r => `<tr data-s="${r.check ? 'ok' : ''}"><td class="c-chk"><label class="ck ok"><input type="checkbox" data-c="${esc(r.id)}" ${r.check ? 'checked' : ''}><i></i></label></td><td class="nw">${fmtDate(r.date)}</td><td class="nw">${esc(r.start)} – ${esc(r.end)}</td><td>${esc(r.bu)}</td><td><span class="tag" style="--th:${hue(r.type)}">${esc(r.type)}</span>${r.cancel ? '<span class="tag cancel">CANCEL</span>' : ''}</td><td class="n">${r.students || '<span class="dash">—</span>'}</td><td class="n nw sal">${mny(r.salary)}</td></tr>`).join('');
    return `<div class="rc-row"><div id="rcMonth" class="rc-month"></div><div class="rc-sum"><b class="s-all">${list.length} ca</b><b class="s-ok">Lương ${mny(total)}</b><b class="s-diff">${un} chưa check</b></div></div>`
      + `<div class="rc-table scroll-x"><table><thead><tr><th class="c-chk"></th><th>Ngày</th><th>Giờ</th><th>Cơ sở</th><th>Loại</th><th class="n">HV</th><th class="n">Lương</th></tr></thead><tbody>${body || '<tr><td colspan="7" class="rc-none">Chưa có ca trong tháng này</td></tr>'}</tbody></table></div>`;
  }

  function reconView() {
    const cnt = k => result.filter(x => x.s === k).length;
    const mineSum = result.filter(x => x.m && x.s !== 'mine').reduce((s, x) => s + x.m.salary, 0), hrSum = result.reduce((s, x) => s + (x.h.salary || 0), 0);
    const rowsHtml = result.map(x => `<tr data-s="${x.s}"><td class="nw">${fmtDate(x.h.date)}</td><td class="nw">${esc(x.h.start)} – ${esc(x.h.end)}</td><td>${esc(x.h.bu)}</td><td><span class="rc-badge ${badge[x.s][0]}">${badge[x.s][1]}</span></td><td class="rc-why">${x.why.map(esc).join('<br>')}</td></tr>`).join('');
    return `<p class="page-note"></p><textarea id="rcText" placeholder="Dán bảng công HR">${esc(hrText)}</textarea><div class="rc-row"><button class="btn primary" id="rcRun" type="button">So sánh</button>${cnt('ok') ? '<button class="btn" id="rcCheck" type="button">Check ' + cnt('ok') + ' ca khớp</button>' : ''}</div>`
      + (result.length ? `<div class="rc-sum"><b class="s-ok">Khớp ${cnt('ok')}</b><b class="s-diff">Lệch ${cnt('diff')}</b><b class="s-hr">Thiếu ở sổ ${cnt('hr')}</b><b class="s-mine">Thừa ở sổ ${cnt('mine')}</b>${hrSum ? `<b class="s-all">HR ${mny(hrSum)} · Sổ ${mny(mineSum)}</b>` : ''}</div>`
        + `<div class="rc-table scroll-x"><table><thead><tr><th>Ngày</th><th>Giờ</th><th>Cơ sở</th><th>Kết quả</th><th>Chi tiết</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>` : '');
  }

  function renderHistPage() {
    ym = ym || month;
    $('pgHist').innerHTML = histView();
    const host = $('rcMonth');
    if (host) {
      pkYm = Pick(host, { mode: 'month', onChange: v => { if (v) { ym = v; renderHistPage(); } } });
      pkYm.setValue(ym);
    }
  }
  function renderReconPage() {
    if (document.activeElement && document.activeElement.id === 'rcText') return;
    ym = ym || month;
    $('pgRecon').innerHTML = reconView();
  }
  pageRenderers.hist = renderHistPage;
  pageRenderers.recon = renderReconPage;

  $('pgHist').onchange = e => {
    if (e.target.dataset.c) setChecked([e.target.dataset.c], e.target.checked);
  };
  $('pgRecon').addEventListener('input', e => { if (e.target.id === 'rcText') hrText = e.target.value; });
  $('pgRecon').onclick = e => {
    if (e.target.id === 'rcRun') {
      hrText = $('rcText').value;
      try { result = compare(parseHr(hrText, (ym || month).slice(0, 4))); if (!result.length) toast('Không đọc được dòng dữ liệu nào'); }
      catch (er) { result = []; toast(er.message, { ms: 4500 }); }
      $('rcText').blur();
      renderReconPage();
    } else if (e.target.id === 'rcCheck') {
      setChecked(result.filter(x => x.s === 'ok').map(x => x.m.id), true);
      toast('Đã check các ca khớp');
    }
  };
})();

(() => {
  const { name, author } = CONFIG.BRAND;
  const by = '<p class="brand-by">Design by <b>' + esc(author) + '</b></p>';
  document.querySelector('.login-card')?.insertAdjacentHTML('beforeend', by);
  document.title = CONFIG.BRAND.full || name;
})();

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

(() => {
  const base = window.renderAll;
  window.renderAll = function () {
    base.apply(this, arguments);
    const key = scope === 'year' ? String(year) : month;
    $('app').classList.toggle('is-empty', !rows.some(r => r.date.startsWith(key)));
  };
})();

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

(() => {
  const B = CONFIG.BRAND;

  const credit = '© ' + B.year + ' <b>' + esc(B.full || B.name) + '</b> · Design by <b>' + esc(B.author) + '</b> · v' + esc(B.version);
  const foot = $('appCredit');
  if (foot) foot.innerHTML = credit;

  const MASTER = 0.65 * 0.5;
  const SOUND = {
    tap: [[1320, 0.1, 'sine', 0.9], [1980, 0.08, 'sine', 0.35]],
    nav: [[1175, 0.1, 'sine', 0.9]],
    toggle: [[1047, 0.08, 'sine', 0.9], [1568, 0.12, 'sine', 0.8]],
    ok: [[1047, 0.09, 'sine', 0.9], [1319, 0.09, 'sine', 0.9], [1760, 0.16, 'sine', 0.8]],
    del: [[523, 0.14, 'sine', 1], [392, 0.18, 'sine', 1]]
  };

  let ctx = null, last = 0;
  function play(kind) {
    const now = performance.now();
    if (now - last < 35) return;
    last = now;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      (ctx.state === 'suspended' ? ctx.resume() : Promise.resolve()).then(() => {
        let t = ctx.currentTime + 0.01;
        (SOUND[kind] || SOUND.tap).forEach(([f, d, type, g]) => {
          const o = ctx.createOscillator(), a = ctx.createGain();
          o.type = type;
          o.frequency.value = f;
          a.gain.setValueAtTime(0.0001, t);
          a.gain.exponentialRampToValueAtTime(Math.max(0.0002, MASTER * g), t + 0.006);
          a.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.06);
          o.connect(a).connect(ctx.destination);
          o.start(t);
          o.stop(t + d + 0.09);
          t += d * 0.85;
        });
      }).catch(() => {});
    } catch {}
  }
  window.playSound = play;

  const kindOf = el => {
    if (el.closest('.danger,#selDel,#fDel')) return 'del';
    if (el.closest('.btn.primary,#cfgSave,#rkApply')) return 'ok';
    if (el.closest('.bnav,.more-menu,.seg,.view-toggle,.pill,.chip')) return 'nav';
    return 'tap';
  };
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest('button:not(:disabled),.pill,.chip,.cal-chip,.pk-d,.combo-list li');
    if (!b || e.target.closest('.ck,.switch')) return;
    play(kindOf(b));
  }, { passive: true });
  document.addEventListener('change', e => {
    if (e.target.matches && e.target.matches('input[type=checkbox]')) play(e.target.checked ? 'toggle' : 'tap');
  });

  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  document.addEventListener('pointerdown', e => {
    if (calm.matches) return;
    const el = e.target.closest && e.target.closest('.btn,.btn-sm,.btn-icon,.chip,.pill,.seg button,.keys-edit');
    if (!el) return;
    const r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2;
    const s = document.createElement('span');
    s.className = 'fx-ripple';
    s.style.cssText = 'width:' + d + 'px;height:' + d + 'px;left:' + (e.clientX - r.left - d / 2) + 'px;top:' + (e.clientY - r.top - d / 2) + 'px';
    el.appendChild(s);
    setTimeout(() => s.remove(), 600);
  }, { passive: true });
})();


/* ===== Giao diện "Lịch làm": lịch là trung tâm ===== */
(() => {
  let selId = null, selDate = null, lastMonth = '', lastKey = '', byDay = {};
  const DOW = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const dayRows = iso => byDay[iso] || [];
  const chip = r => `<button type="button" class="cal-chip${r.cancel ? ' is-cancel' : ''}${r.id === selId ? ' sel' : ''}" data-id="${esc(r.id)}" style="--th:${hue(r.type)}"><b>${esc(r.start)}${r.cancel ? '' : ' ·'}</b><span>${r.cancel ? 'Hủy' : esc(r.type)}</span><small>${esc(r.bu || '')}</small></button>`;

  window.renderCal = renderCal = function () {
    byDay = {};
    rows.forEach(r => (byDay[r.date] = byDay[r.date] || []).push(r));
    Object.values(byDay).forEach(a => a.sort(byDateAsc));
    const [y, m] = month.split('-').map(Number);
    const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
    const days = new Date(y, m, 0).getDate();
    const total = Math.ceil((lead + days) / 7) * 7, t = today();
    let h = '<div class="cal-head">' + ['THỨ 2', 'THỨ 3', 'THỨ 4', 'THỨ 5', 'THỨ 6', 'THỨ 7', 'CN'].map(x => `<span>${x}</span>`).join('') + '</div><div class="cal-grid">';
    for (let i = 0; i < total; i++) {
      const dt = new Date(y, m - 1, i - lead + 1), iso = ymd(dt), inM = dt.getMonth() === m - 1, a = dayRows(iso);
      h += `<div class="cal-cell${inM ? '' : ' off'}${iso === t ? ' today' : ''}${iso === selDate ? ' picked' : ''}" data-date="${iso}" style="--i:${i}"><div class="cal-d"><span>${dt.getDate()}</span></div>${a.slice(0, 3).map(chip).join('')}${a.length > 3 ? `<span class="cal-more">+${a.length - 3} ca</span>` : ''}</div>`;
    }
    const mon = month !== lastMonth;
    lastMonth = month;
    $('calBox').innerHTML = h + '</div>';
    $('calBox').classList.toggle('mon-in', mon);
    renderHub();
  };

  function renderHub() {
    const [y, m] = month.split('-').map(Number);
    const ok = rows.filter(r => r.date.startsWith(month) && !r.cancel);
    const hrs = ok.reduce((s, r) => s + stOf(r.start, r.end), 0), chk = ok.filter(r => r.check).length;
    const sal = ok.reduce((s, r) => s + (r.salary || 0), 0);
    $('hubHead').innerHTML = `<div class="hh-l"><img src="img/logo.svg" class="hh-x" alt=""><h2>Tháng ${m} <em>${y}</em></h2><p><b>${ok.length}</b> ca <b>${fmtSt(hrs)}</b> giờ <b>${chk}/${ok.length}</b> đã check <b class="salv">${mny(sal)}</b> lương tạm tính</p></div><div class="hh-r"><button class="btn-icon" data-hub="prev" aria-label="Tháng trước">‹</button><button class="btn" data-hub="today">Hôm nay</button><button class="btn-icon" data-hub="next" aria-label="Tháng sau">›</button><button class="btn primary" data-hub="add">+ Thêm ca</button></div>`;
    const r = selId ? rows.find(x => x.id === selId) : null, date = r ? r.date : selDate;
    const fresh = (r ? r.id : date) !== lastKey;
    lastKey = r ? r.id : date;
    let det;
    if (r) {
      const url = safeUrl(r.link), d = new Date(r.date + 'T00:00:00');
      const kv = [['Cơ sở', r.bu], ['Shift', (r.shift || '') + (r.start ? ' · ' + r.start + ' – ' + r.end : '')], ['Mã lớp', r.classCode], ['Số học viên', r.students], ['Số giờ', fmtSt(stOf(r.start, r.end))], ['Lương', mny(r.salary)]].filter(x => x[1] !== undefined && x[1] !== null && x[1] !== '');
      det = `<div class="dt-top"><span>${DOW[d.getDay()]} · ${fmtFull(r.date)}</span><span class="tag" style="--th:${hue(r.type)}">${esc(r.type)}</span></div><h3>${esc(r.type)}</h3><dl>${kv.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><label class="dt-chk"><span>Đã check</span><input type="checkbox" data-hub-chk ${r.check ? 'checked' : ''}><i class="slider"></i></label><div class="dt-act"><button class="btn" data-hub="edit">Sửa</button><button class="btn" data-hub="dup">Nhân đôi</button>${url ? `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener" aria-label="Mở LMS">↗</a>` : ''}</div>`;
    } else if (date) {
      const d = new Date(date + 'T00:00:00');
      det = `<div class="dt-top"><span>${DOW[d.getDay()]} · ${fmtFull(date)}</span></div><h3>Chưa có ca</h3><p class="muted">Ngày này chưa có ca nào.</p><div class="dt-act"><button class="btn primary" data-hub="add-day">+ Thêm ca ngày này</button></div>`;
    } else det = '<h3>Chọn một ca</h3><p class="muted">Bấm vào ca trên lịch để xem chi tiết.</p>';
    const now = new Date(), at = x => new Date(x.date + 'T' + x.start + ':00');
    const nx = rows.filter(x => !x.cancel && x.start && at(x) > now).sort((a, b) => at(a) - at(b)).slice(0, 3);
    const lf = x => { const n = Math.ceil((new Date(x.date + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5); return n <= 0 ? 'hôm nay' : n === 1 ? 'ngày mai' : 'còn ' + n + ' ngày'; };
    $('hubSide').innerHTML = `<section class="dt${fresh ? ' in' : ''}">${det}</section><section class="up"><header><b>Sắp tới</b><span>${nx.length} ca</span></header>${nx.map(x => { const d = new Date(x.date + 'T00:00:00'); return `<button type="button" class="up-r" data-date="${x.date}" data-id="${esc(x.id)}"><span class="up-d"><small>${d.getDay() ? 'T' + (d.getDay() + 1) : 'CN'}</small>${String(d.getDate()).padStart(2, '0')}</span><span><b>${esc(x.type)}${x.classCode ? ' · ' + esc(x.classCode) : x.bu ? ' · ' + esc(x.bu) : ''}</b><small>${esc(x.start)} – ${esc(x.end)} · ${lf(x)}</small></span></button>`; }).join('') || '<p class="muted">Chưa có ca sắp tới.</p>'}</section>`;
  }

  $('calBox').onclick = e => {
    const c = e.target.closest('.cal-chip'), cell = e.target.closest('.cal-cell[data-date]');
    if (c) { selId = c.dataset.id; selDate = cell ? cell.dataset.date : null; }
    else if (cell) { selId = null; selDate = cell.dataset.date; }
    else return;
    renderCal();
  };
  const act = e => {
    if (e.target.matches('[data-hub-chk]')) return setChecked([selId], e.target.checked);
    if (e.type === 'change') return;
    const b = e.target.closest('[data-hub],.up-r');
    if (!b) return;
    if (b.classList.contains('up-r')) { month = b.dataset.date.slice(0, 7); year = Number(month.slice(0, 4)); selId = b.dataset.id; selDate = b.dataset.date; return renderAll(); }
    const a = b.dataset.hub;
    if (a === 'prev') $('mPrev').click();
    else if (a === 'next') $('mNext').click();
    else if (a === 'today') { $('mToday').click(); selId = null; selDate = today(); renderAll(); }
    else if (a === 'add') $('add').click();
    else if (a === 'add-day') openForm(null, { date: selDate });
    else if (a === 'edit') openForm(selId);
    else if (a === 'dup') openForm(selId, null, true);
  };
  ['hubHead', 'hubSide'].forEach(i => { $(i).addEventListener('click', act); $(i).addEventListener('change', act); });
  selDate = today();
})();


/* Bấm Back/Forward hoặc đổi #hash thì chuyển đúng trang */
window.addEventListener('hashchange', () => {
  let h = '';
  try { h = decodeURIComponent(location.hash.slice(1)); } catch {}
  if (PAGE_TITLES[h] && h !== page && !$('app').hidden) setPage(h);
});

/* Neon: vệt sáng đi theo con trỏ trên thẻ / ô số liệu / dòng ca */
(() => {
  if (!matchMedia('(hover:hover)').matches) return;
  const SEL = '.card,.stat,.rcard,.up-it,.up-m,.dt,.next,.up,.ychart,.cal-cell,.boot-card';
  let raf = 0;
  document.addEventListener('pointermove', e => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const t = e.target.closest && e.target.closest(SEL);
      if (!t) return;
      const r = t.getBoundingClientRect();
      t.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      t.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  }, { passive: true });
})();
