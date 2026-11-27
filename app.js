/* ===== CẤU HÌNH GLOBAl ===== */
const DAYS = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const FIELDS = [
  ['maLms', 'Mã giáo viên (LMS)'], ['hoTen', 'Họ và tên'], ['username', 'Username'],
  ['emailMindx', 'Email (MindX)'], ['emailCaNhan', 'Email cá nhân'], ['chiNhanh', 'Chi nhánh'],
  ['khoi', 'Khối'], ['viTri', 'Vị trí'], ['ngayVao', 'Ngày vào', 'date'], ['maHr', 'Mã HR']
];

/* Demo data (không fix cứng) */
const DEMO_RANKS = [
  { rank: 'R1', type: 'ENVENT', rate: 70000, usePct: true },
  { rank: 'R1', type: 'TA', rate: 70000, usePct: true },
  { rank: 'R1', type: 'FIXED', rate: 70000, usePct: false },
  { rank: 'R1', type: 'MAKEUP', rate: 70000, usePct: true }
];
const DEMO_BUS = [
  { bu: 'TK', name: 'Tô Ký', lane: 'HCM1' },
  { bu: 'PVT', name: 'Phan Văn Trị', lane: 'HCM1' },
  { bu: 'PXL', name: 'Phan Xích Long', lane: 'HCM1' },
  { bu: 'TL', name: 'Tên Lửa', lane: 'HCM4' },
  { bu: 'LBB', name: 'Lũy Bán Bích', lane: 'HCM4' },
  { bu: 'TT', name: 'Tây Thạnh', lane: 'HCM4' },
  { bu: 'TC', name: 'Trường Chinh', lane: 'HCM4' }
];

/* LOCAL STORAGE */
const LOCAL = {
  _g() { return JSON.parse(localStorage.getItem('gv_demo')) || { rows: [], config: {}, ranks: DEMO_RANKS }; },
  _s(d) { localStorage.setItem('gv_demo', JSON.stringify(d)); },
  list: (b) => LOCAL._g().rows.filter(r => r.date.startsWith(String(b.year))),
  upsert: (b) => {
    const d = LOCAL._g();
    const r = { ...b.row, id: b.row.id || Date.now().toString() };
    d.rows = d.rows.some(x => x.id === r.id) ? d.rows.map(x => x.id === r.id ? r : x) : [...d.rows, r];
    LOCAL._s(d);
    return { id };
  },
  remove: (b) => {
    const d = LOCAL._g();
    d.rows = d.rows.filter(x => x.id !== b.id);
    LOCAL._s(d);
    return true;
  },
  getConfig: () => LOCAL._g().config,
  saveConfig: (b) => {
    LOCAL._g().config = b.config;
    LOCAL._s(LOCAL._g());
    return true;
  },
  getRanks: () => LOCAL._g().ranks,
  getBus: () => DEMO_BUS
};

async function call(action, payload = {}) {
  try {
    const res = await fetch('/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pin': localStorage.getItem('gv_pin') || '' },
      body: JSON.stringify({ action, ...payload })
    });
    if (res.status === 401) {
      const pin = prompt('Nhập mã PIN');
      if (!pin) throw new Error('Cần mã PIN');
      localStorage.setItem('gv_pin', pin);
      return call(action, payload);
    }
    const json = await res.json();
    if (!json.ok) throw new Error(json.error);
    return json.data;
  } catch (e) {
    if (e instanceof TypeError || e instanceof SyntaxError) {
      console.warn('⚠️ Chuyển sang chế độ demo');
      return LOCAL[action](payload);
    }
    throw e;
  }
}

/* Tiện ích */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const stOf = (s, e) => {
  if (!s || !e) return 0;
  const [a, b] = s.split(':').map(Number), [c, d] = e.split(':').map(Number);
  return Math.max(0, ((c * 60 + d) - (a * 60 + b)) / 60);
};
const fmtSt = n => n.toFixed(2).replace('.', ',');
const money = n => (n || 0).toLocaleString('vi-VN') + ' đ';
const fmtDate = iso => {
  const d = new Date(iso + 'T00:00');
  return DAYS[d.getDay()] + ', ' + String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
};
const toast = (m) => {
  const t = $('toast');
  t.textContent = m;
  t.classList.add('on');
  setTimeout(() => t.classList.remove('on'), 2200);
};

/* Biến toàn cục */
let rows = [], ranks = [], cfg = {}, BUS = [];
let tab = 'month', filter = 'ALL', editId = null;
let year = new Date().getFullYear();
let month = year + '-' + String(new Date().getMonth() + 1).padStart(2, '0');

/* ===== HÀM TẢI DỮ LIỆU ===== */
async function loadRows() { rows = await call('list', { year }); }
const loadBus = () => call('getBus').catch(() => []);
async function loadAll() {
  try {
    [rows, ranks, cfg, BUS] = await Promise.all([loadRows(), call('getRanks'), call('getConfig'), loadBus()]);
  } catch (e) {
    toast('Lỗi tải dữ liệu: ' + e.message);
  }
  renderAll();
}
async function reloadRows() {
  try { await loadRows(); } catch (e) { toast('Lỗi tải ca: ' + e.message); }
  renderAll();
}

/* ===== TÍNH LƯƠNG THEO RANK ===== */
function suggest(r) {
  const k = ranks.find(x => x.rank === cfg.rank && x.type === r.type);
  if (!k) return null;
  const p = k.usePct && r.pct ? r.pct / 100 : 1;
  return Math.round(k.rate * stOf(r.start, r.end) * p);
}

/* ===== RENDER ===== */
function renderHeader() {
  const name = cfg.hoTen || 'Công & lương giáo viên';
  $('hName').textContent = name;
  $('av').textContent = cfg.hoTen ? cfg.hoTen.trim().split(/\s+/).pop()[0] : 'GV';
  $('hSub').textContent = [cfg.maLms, cfg.rank ? 'Rank ' + cfg.rank : ''].filter(Boolean).join(' · ');
}

function renderMonth() {
  const [, m] = month.split('-');
  $('mTitle').textContent = 'RECHECK CÔNG GV THÁNG ' + Number(m);
  $('mPick').value = month;

  const inM = rows.filter(r => r.date.startsWith(month));
  const list = inM.filter(r => filter === 'ALL' || r.type === filter)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));

  $('chips').innerHTML = ['ALL', ...ranks.map(r => r.type)].map(t =>
    `<button class="chip" data-t="${esc(t)}" aria-pressed="${filter === t}">
      ${t === 'ALL' ? 'Tất cả' : esc(t)} (${inM.filter(r => r.type === t).length})
    </button>`
  ).join('');

  $('mBody').innerHTML = list.map(r => `
    <tr class="row" data-id="${esc(r.id)}">
      <td>${fmtDate(r.date)}</td>
      <td><span class="tag t-${esc(r.type)}">${esc(r.type)}</span></td>
      <td>${esc(r.bu)}</td>
      <td>${esc(r.shift)}</td>
      <td>${esc(r.time)}</td>
      <td class="n">${fmtSt(stOf(r.start, r.end))}</td>
      <td class="n">${money(r.salary)}</td>
      <td class="n">${r.pct === '' ? '' : r.pct}</td>
      <td class="note">${esc(r.note)}</td>
    </tr>
  `).join('');

  const st = list.reduce((s, r) => s + stOf(r.start, r.end), 0);
  const sal = list.reduce((s, r) => s + (r.salary || 0), 0);
  $('mFoot').innerHTML = `
    <td colspan="5">Tổng (${list.length} ca)</td>
    <td class="n">${fmtSt(st)}</td>
    <td class="n">${money(sal)}</td>
    <td colspan="2"></td>
  `;

  $('mCa').textContent = list.length;
  $('mSt').textContent = fmtSt(st);
  $('mSal').textContent = money(sal);
  $('mEmpty').hidden = list.length > 0;
}

function renderYear() {
  $('yTitle').textContent = 'Tổng hợp năm ' + year;
  const ms = Array.from({ length: 12 }, (_, i) => {
    const key = year + '-' + String(i + 1).padStart(2, '0');
    const l = rows.filter(r => r.date.startsWith(key));
    return { key, i: i + 1, ca: l.length, st: l.reduce((s, r) => s + stOf(r.start, r.end), 0), sal: l.reduce((s, r) => s + (r.salary || 0), 0) };
  });
  const max = Math.max(1, ...ms.map(x => x.sal));
  $('yBody').innerHTML = ms.map(x => `
    <tr class="row ${x.key === month ? 'cur' : ''}" data-m="${x.key}">
      <td>Tháng ${x.i}</td>
      <td class="n">${x.ca}</td>
      <td class="n">${fmtSt(x.st)}</td>
      <td class="n">${money(x.sal)}</td>
      <td><div class="ybar" style="width:${(x.sal / max * 100).toFixed(1)}%"></div></td>
    </tr>
  `).join('');
  $('yCa').textContent = ms.reduce((s, x) => s + x.ca, 0);
  $('ySt').textContent = fmtSt(ms.reduce((s, x) => s + x.st, 0));
  $('ySal').textContent = money(ms.reduce((s, x) => s + x.sal, 0));
}

function renderProfile() {
  $('cfgFields').innerHTML = FIELDS.map(([k, l, t]) =>
    `<label>${l}<input data-k="${k}" type="${t || 'text'}" value="${esc(cfg[k])}"></label>`
  ).join('');
  const names = [...new Set(ranks.map(r => r.rank))];
  $('cfgRank').innerHTML = '<option value="">Chưa chọn</option>' + names.map(n => `<option ${n === cfg.rank ? 'selected' : ''}>${esc(n)}</option>`).join('');
  $('rkTable').innerHTML = ranks.length
    ? `<thead><tr><th>Rank</th><th>Phân loại</th><th class="n">Đơn giá/giờ</th><th>Dùng %</th></tr></thead><tbody>` +
      ranks.map(r => `<tr class="${r.rank === cfg.rank ? 'rk-on' : ''}"><td>${esc(r.rank)}</td><td>${esc(r.type)}</td><td class="n">${money(r.rate)}</td><td>${r.usePct ? 'Có' : 'Không'}</td></tr>`).join('') + `</tbody>`
    : `<tbody><tr><td class="empty">Chưa có dữ liệu trong tab RANK_LUONG.</td></tr></tbody>`;
}

function syncTypes() {
  TYPES = [...new Set([...ranks.map(r => r.type), ...rows.map(r => r.type)].filter(Boolean))];
  const cur = $('fType').value;
  $('fType').innerHTML = TYPES.map(t => `<option>${esc(t)}</option>`).join('');
  if (cur) $('fType').value = cur;
}

function syncBus() {
  const known = new Set(BUS.map(b => b.bu));
  const extra = [...new Set(rows.map(r => r.bu).filter(Boolean))].filter(b => !known.has(b));
  const cur = $('fBu').value;
  $('fBu').innerHTML = BUS.map(b => `<option value="${esc(b.bu)}">${esc(b.bu)} ${b.name ? '· ' + esc(b.name) : ''}</option>`).join('') +
                       extra.map(b => `<option value="${esc(b)}">${esc(b)}</option>`).join('');
  if (cur) $('fBu').value = cur;
}

/* ===== FORM CA ===== */
const updSt = () => {
  $('fSt').textContent = 'ST: ' + fmtSt(stOf($('fStart').value, $('fEnd').value)) + ' giờ';
};

function readForm() {
  return {
    id: editId || '',
    date: $('fDate').value,
    type: $('fType').value,
    bu: $('fBu').value,
    shift: $('fShift').value,
    time: $('fTime').value,
    start: $('fStart').value,
    end: $('fEnd').value,
    salary: $('fSal').value === '' ? '' : Number($('fSal').value),
    pct: $('fPct').value === '' ? '' : Number($('fPct').value),
    note: $('fNote').value.trim()
  };
}

function openForm(id = null) {
  editId = id || null;
  const r = rows.find(x => x.id === id) || {
    date: month + '-01', type: TYPES[0] || '', bu: BUS[0]?.bu || '',
    shift: '', time: '', start: '', end: '', salary: '', pct: '', note: ''
  };

  $('dTitle').textContent = id ? 'Sửa ca' : 'Thêm ca';
  $('fDate').value = r.date;
  $('fType').value = r.type;
  $('fBu').value = r.bu;
  $('fShift').value = r.shift || '';
  $('fTime').value = r.time || '';
  $('fStart').value = r.start;
  $('fEnd').value = r.end;
  $('fSal').value = r.salary;
  $('fPct').value = r.pct;
  $('fNote').value = r.note;

  $('fDel').style.display = id ? '' : 'none';
  updSt();
  $('dlg').showModal();
}

async function saveForm() {
  if (!$('f').reportValidity()) return;
  const r = readForm();
  if (r.salary === '') {
    const s = suggest(r);
    r.salary = s === null ? 0 : s;
  }

  try {
    await call('upsert', { row: r });
    $('dlg').close();
    month = r.date.slice(0, 7);
    if (Number(month.slice(0, 4)) !== year) year = Number(month.slice(0, 4));
    await reloadRows();
    toast('✅ Đã lưu ca');
  } catch (e) {
    toast('❌ ' + e.message);
  }
}

async function delRow() {
  if (!confirm('Xóa ca này?')) return;
  try {
    await call('remove', { id: editId });
    $('dlg').close();
    await reloadRows();
    toast('🗑️ Đã xóa ca');
  } catch (e) {
    toast('❌ ' + e.message);
  }
}

async function goMonth(ym) {
  const y = Number(ym.slice(0, 4));
  month = ym;
  if (y !== year) {
    year = y;
    await reloadRows();
  } else {
    renderAll();
  }
  localStorage.setItem('gv_year', year);
  localStorage.setItem('gv_month', month);
}

function shiftMonth(n) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  goMonth(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'));
}

async function shiftYear(n) {
  year += n;
  await reloadRows();
  localStorage.setItem('gv_year', year);
  localStorage.setItem('gv_month', month);
}

/* ===== SỰ KIỆN ===== */
document.querySelector('.tabs').onclick = e => {
  const b = e.target.closest('.tab');
  if (b) { tab = b.dataset.tab; renderAll(); }
};

$('mPrev').onclick = () => shiftMonth(-1);
$('mNext').onclick = () => shiftMonth(1);
$('mPick').onchange = e => e.target.value && goMonth(e.target.value);

$('yPrev').onclick = () => shiftYear(-1);
$('yNext').onclick = () => shiftYear(1);

$('chips').onclick = e => {
  const b = e.target.closest('.chip');
  if (b) { filter = b.dataset.t; renderMonth(); }
};

$('mBody').onclick = e => {
  const tr = e.target.closest('tr.row');
  if (tr) openForm(tr.dataset.id);
};

$('yBody').onclick = e => {
  const tr = e.target.closest('tr.row');
  if (tr) { tab = 'month'; goMonth(tr.dataset.m); }
};

$('add').onclick = () => openForm();
$('fCancel').onclick = () => $('dlg').close();
$('fSave').onclick = saveForm;
$('fDel').onclick = delRow;

$('fStart').oninput = updSt;
$('fEnd').oninput = updSt;

$('fCalc').onclick = () => {
  const s = suggest(readForm());
  if (s === null) return toast('Chưa chọn Rank hoặc rank chưa có đơn giá cho phân loại này');
  $('fSal').value = s;
};

$('cfgSave').onclick = async () => {
  const c = {}; document.querySelectorAll('#cfgFields [data-k]').forEach(i => c[i.dataset.k] = i.value.trim());
  c.rank = $('cfgRank').value;
  try {
    await call('saveConfig', { config: c });
    cfg = c;
    renderAll();
    toast('✅ Đã lưu thông tin');
  } catch (e) {
    toast('❌ ' + e.message);
  }
};

$('rkReload').onclick = async () => {
  try {
    [ranks, BUS] = await Promise.all([call('getRanks'), loadBus()]);
    renderAll();
    toast('✅ Đã tải lại bảng rank & BU');
  } catch (e) {
    toast('❌ ' + e.message);
  }
};

$('refresh').onclick = async () => {
  await loadAll();
  toast('✅ Đã làm mới từ Sheet');
};

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) reloadRows();
});

/* Khởi chạy */
window.addEventListener('load', () => {
  const savedYear = localStorage.getItem('gv_year');
  const savedMonth = localStorage.getItem('gv_month');
  if (savedYear) year = Number(savedYear);
  if (savedMonth) month = savedMonth;
  loadAll();
});