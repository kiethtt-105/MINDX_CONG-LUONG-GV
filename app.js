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
  MAKEUP: { minStudents: 3, fullPct: 100, partialPct: 75 }
};

const $ = id => document.getElementById(id);
const on = (id, ev, fn) => { $(id)['on' + ev] = fn; };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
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
  return DAYS[d.getDay()] + ', ' + String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
};

const toast = m => {
  const t = $('toast');
  t.textContent = m;
  t.classList.add('on');
  setTimeout(() => t.classList.remove('on'), 2300);
};

// ===== State =====
let rows = [], ranks = [], cfg = {}, BUS = [], TYPES = [], shifts = [];
let tab = 'month', filter = 'ALL', editId = null;
let year = new Date().getFullYear();
let month = year + '-' + String(new Date().getMonth() + 1).padStart(2, '0');

// ===== Cache (chỉ để hiện nhanh dữ liệu cũ trong lúc chờ tải; KHÔNG chứa PIN/phiên) =====
const CACHE_KEY = 'gv_cache_v2';
// dọn dấu vết bản cũ: PIN từng lưu dạng chữ thường trong localStorage
['gv_pin', 'gv_pin_expire', 'gv_cache_v1', 'gv_year', 'gv_month'].forEach(k => localStorage.removeItem(k));

function saveCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ rows, ranks, cfg, BUS, shifts, year, month, savedAt: Date.now() }));
  } catch { /* đầy bộ nhớ → bỏ qua */ }
}

function loadCache() {
  try {
    const data = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (!data) return false;
    rows = data.rows || [];
    ranks = data.ranks || [];
    cfg = data.cfg || {};
    BUS = data.BUS || [];
    shifts = data.shifts || [];
    if (data.year) year = data.year;
    if (data.month) month = data.month;
    return true;
  } catch {
    return false;
  }
}

const clearCache = () => localStorage.removeItem(CACHE_KEY);

// ===== Phiên đăng nhập (cookie HttpOnly, trượt 12h — logic ở server) =====
Api.onExpired(msg => {
  clearCache();
  showLogin(msg || 'Phiên đăng nhập đã hết hạn');
});

// Mỗi lần mở lại tab / có mạng lại → gọi 1 request để gia hạn thêm 12h
let lastPing = 0;
function ping() {
  if ($('app').hidden || Date.now() - lastPing < 60000) return;
  lastPing = Date.now();
  Api.session().catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) ping(); });
window.addEventListener('online', ping);

// ===== Custom Confirm =====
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

// ===== Login =====
function showLogin(errorMsg = '') {
  if ($('dlg').open) $('dlg').close();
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

async function doLogin() {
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
    hideLogin();
    await loadAll();
  } catch (err) {
    showLogin(err.message || 'Sai mã PIN');
  } finally {
    $('btnLogin').disabled = false;
    $('btnLogin').textContent = 'Đăng nhập';
  }
}

// ===== Data =====
async function loadAll() {
  const hasCache = loadCache();
  if (hasCache) renderAll();

  try {
    const d = await Api.bootstrap(year);   // 1 request thay vì 5
    rows = d.rows || [];
    ranks = d.ranks || [];
    cfg = d.cfg || {};
    BUS = d.bus || [];
    shifts = d.shifts || [];
    saveCache();
    renderAll();
  } catch (e) {
    if (e.code === 'SESSION_EXPIRED') return;
    toast((hasCache ? 'Đang hiển thị dữ liệu cũ — ' : 'Lỗi tải dữ liệu: ') + e.message);
  }
}

async function reloadRows() {
  try {
    rows = await Api.listShifts(year);
    saveCache();
  } catch (e) {
    if (e.code !== 'SESSION_EXPIRED') toast('Lỗi tải ca: ' + e.message);
  }
  renderAll();
}

// ===== Tính lương =====
const isMakeupFull = r => (Number(r.students) || 0) >= PAY.MAKEUP.minStudents;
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

  const k = ranks.find(x => x.rank === cfg.rank && x.type === r.type);
  if (!k) return 0;

  if (r.type === 'MAKEUP') return Math.round(k.rate * hours * (pctOf(r) / 100));
  if (k.usePct) return Math.round(k.rate * hours * ((r.pct || 100) / 100));
  return Math.round(k.rate * hours);
}

function updateSalaryPreview() {
  const r = readForm();
  const sal = calcSalary(r);
  $('fSalaryPreview').textContent = sal ? '→ ' + money(sal) : '';
  $('fSt').textContent = 'ST: ' + fmtSt(stOf(r.start, r.end)) + ' giờ';
}

// ===== Render =====
function renderHeader() {
  $('hName').textContent = cfg.hoTen || 'GV04229';
  $('hSub').textContent = [cfg.maLms, cfg.rank ? 'Rank ' + cfg.rank : ''].filter(Boolean).join(' · ') || '—';
}

function renderMonth() {
  const [, m] = month.split('-');
  $('mTitle').textContent = 'RECHECK CÔNG GV THÁNG ' + Number(m);
  $('mPick').value = month;

  const inM = rows.filter(r => r.date.startsWith(month));
  const list = inM
    .filter(r => filter === 'ALL' || r.type === filter)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));

  $('chips').innerHTML = ['ALL', ...TYPES].map(t =>
    `<button class="chip" data-t="${esc(t)}" aria-pressed="${filter === t}">
      ${t === 'ALL' ? 'Tất cả' : esc(t)} (${t === 'ALL' ? inM.length : inM.filter(r => r.type === t).length})
    </button>`
  ).join('');

  $('mBody').innerHTML = list.map(r => `
    <tr class="row" data-id="${esc(r.id)}">
      <td>${fmtDate(r.date)}</td>
      <td><span class="tag">${esc(r.type)}</span></td>
      <td>${esc(r.bu)}</td>
      <td>${esc(r.shift)}</td>
      <td>${esc(r.start)} - ${esc(r.end)}</td>
      <td class="n">${fmtSt(stOf(r.start, r.end))}</td>
      <td class="n">${money(r.salary)}</td>
      <td>${esc(r.note)}</td>
    </tr>
  `).join('');

  const st = list.reduce((s, r) => s + stOf(r.start, r.end), 0);
  const sal = list.reduce((s, r) => s + (r.salary || 0), 0);

  $('mFoot').innerHTML = `
    <tr>
      <td colspan="5"><strong>Tổng (${list.length} ca)</strong></td>
      <td class="n"><strong>${fmtSt(st)}</strong></td>
      <td class="n"><strong>${money(sal)}</strong></td>
      <td></td>
    </tr>`;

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
    return {
      key,
      i: i + 1,
      ca: l.length,
      st: l.reduce((s, r) => s + stOf(r.start, r.end), 0),
      sal: l.reduce((s, r) => s + (r.salary || 0), 0)
    };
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
    `<label>${l}<input data-k="${k}" type="${t || 'text'}" value="${esc(cfg[k] || '')}"></label>`
  ).join('');

  const names = [...new Set(ranks.map(r => r.rank))];
  $('cfgRank').innerHTML = '<option value="">Chưa chọn</option>' +
    names.map(n => `<option value="${esc(n)}" ${n === cfg.rank ? 'selected' : ''}>${esc(n)}</option>`).join('');

  // Chỉ hiện đơn giá của rank đang chọn (147 dòng cho mọi rank là quá dài)
  const mine = cfg.rank ? ranks.filter(r => r.rank === cfg.rank) : [];
  $('rkTable').innerHTML = mine.length
    ? `<thead><tr><th>Phân loại</th><th class="n">Đơn giá / giờ</th><th>Dùng %</th></tr></thead>
       <tbody>${mine.map(r => `
         <tr>
           <td>${esc(r.type)}</td>
           <td class="n">${money(r.rate)}${r.flat ? ' / ca' : ''}</td>
           <td>${r.usePct ? 'Có' : 'Không'}</td>
         </tr>`).join('')}</tbody>`
    : `<tbody><tr><td class="empty">${cfg.rank ? 'Rank này chưa có đơn giá' : 'Chọn rank rồi lưu để xem đơn giá'}</td></tr></tbody>`;
}

function syncTypes() {
  TYPES = [...new Set([...ranks.map(r => r.type), ...rows.map(r => r.type)].filter(Boolean))];
  const cur = $('fType').value;
  $('fType').innerHTML = TYPES.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
  if (cur) $('fType').value = cur;
}

function syncBus() {
  const known = new Set(BUS.map(b => b.bu));
  const extra = [...new Set(rows.map(r => r.bu).filter(Boolean))].filter(b => !known.has(b));
  const cur = $('fBu').value;
  $('fBu').innerHTML = BUS.map(b =>
    `<option value="${esc(b.bu)}">${esc(b.bu)}${b.name ? ' · ' + esc(b.name) : ''}</option>`
  ).join('') + extra.map(b => `<option value="${esc(b)}">${esc(b)}</option>`).join('');
  if (cur) $('fBu').value = cur;
}

function syncShifts() {
  const cur = $('fShift').value;
  let html = '<option value="">-- Chọn ca --</option>';
  (shifts || []).forEach(s => {
    // shift đã là khoảng giờ thì không cần ghi lại lần nữa trong ngoặc
    const extra = s.time && s.time !== s.shift ? ' (' + esc(s.time) + ')' : '';
    html += `<option value="${esc(s.shift)}">${esc(s.shift)}${extra}</option>`;
  });
  $('fShift').innerHTML = html;
  if (cur) $('fShift').value = cur;
}

function onShiftChange() {
  const found = (shifts || []).find(s => s.shift === $('fShift').value);
  if (!found || !found.time) return;
  const parts = found.time.split(/\s*[-–]\s*/);
  if (parts.length >= 2) {
    $('fStart').value = parts[0].trim();
    $('fEnd').value = parts[1].trim();
    updateSalaryPreview();
  }
}

function renderAll() {
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + tab));

  renderHeader();
  syncTypes();
  syncBus();
  syncShifts();

  if (tab === 'month') renderMonth();
  else if (tab === 'year') renderYear();
  else renderProfile();
}

// ===== Form ca =====
function readForm() {
  const type = $('fType').value;
  const needStudents = type === 'FIXED' || type === 'MAKEUP';
  const cancel = type === 'FIXED' && $('fCancelled').checked;
  const old = editId ? rows.find(x => x.id === editId) : null;
  const r = {
    id: editId || '',
    date: $('fDate').value,
    type,
    bu: $('fBu').value,
    shift: $('fShift').value,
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
  const type = $('fType').value;
  $('studentFields').hidden = !(type === 'FIXED' || type === 'MAKEUP');
  $('cancelWrap').style.display = type === 'FIXED' ? 'flex' : 'none';
  updateSalaryPreview();
}

function openForm(id = null) {
  syncTypes();
  syncBus();
  syncShifts();
  editId = id || null;

  const r = rows.find(x => x.id === id) || {
    date: month + '-01',
    type: TYPES[0] || '',
    bu: BUS[0]?.bu || '',
    shift: '', start: '', end: '',
    cancel: false, students: 0, link: '', note: ''
  };

  $('dTitle').textContent = id ? 'Sửa ca' : 'Thêm ca';
  $('fDate').value = r.date;
  $('fType').value = r.type;
  $('fBu').value = r.bu;
  $('fShift').value = r.shift || '';
  $('fStart').value = r.start || '';
  $('fEnd').value = r.end || '';
  $('fCancelled').checked = !!r.cancel;
  $('fStudents').value = r.students || 0;
  $('fLink').value = r.link || '';
  $('fNote').value = r.note || '';
  $('fDel').hidden = !id;

  toggleStudentFields();   // sau khi đã gán type/students/cancel
  $('dlg').showModal();
}

async function saveForm() {
  if (!$('f').reportValidity()) return;
  const r = readForm();
  r.salary = calcSalary(r);

  if (!r.salary) {
    const ok = await showConfirm(
      'Chưa tính được lương (chưa chọn Rank trong Hồ sơ, hoặc loại trực này chưa có đơn giá). Vẫn lưu với lương 0 đ?',
      'Lương = 0'
    );
    if (!ok) return;
  }

  $('fSave').disabled = true;
  try {
    await Api.saveShift(r);
    $('dlg').close();
    month = r.date.slice(0, 7);
    year = Number(month.slice(0, 4));
    await reloadRows();
    toast('Đã lưu ca thành công');
  } catch (e) {
    if (e.code !== 'SESSION_EXPIRED') toast('Lỗi: ' + e.message);
  } finally {
    $('fSave').disabled = false;
  }
}

async function delRow() {
  const ok = await showConfirm('Bạn có chắc muốn xóa ca này?', 'Xóa ca');
  if (!ok) return;
  try {
    await Api.deleteShift(editId);
    $('dlg').close();
    await reloadRows();
    toast('Đã xóa ca');
  } catch (e) {
    if (e.code !== 'SESSION_EXPIRED') toast('Lỗi: ' + e.message);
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
  saveCache();
}

function shiftMonth(n) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  goMonth(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'));
}

async function shiftYear(n) {
  year += n;
  await reloadRows();
  saveCache();
}

// ===== Events =====
on('btnLogin', 'click', doLogin);
on('pinInput', 'keydown', e => { if (e.key === 'Enter') doLogin(); });

document.querySelector('.tabs').onclick = e => {
  const b = e.target.closest('.tab');
  if (b) {
    tab = b.dataset.tab;
    renderAll();
  }
};

on('mPrev', 'click', () => shiftMonth(-1));
on('mNext', 'click', () => shiftMonth(1));
on('mPick', 'change', e => e.target.value && goMonth(e.target.value));
on('yPrev', 'click', () => shiftYear(-1));
on('yNext', 'click', () => shiftYear(1));

on('chips', 'click', e => {
  const b = e.target.closest('.chip');
  if (b) {
    filter = b.dataset.t;
    renderMonth();
  }
});

on('mBody', 'click', e => {
  const tr = e.target.closest('tr.row');
  if (tr) openForm(tr.dataset.id);
});

on('yBody', 'click', e => {
  const tr = e.target.closest('tr.row');
  if (tr) {
    tab = 'month';
    goMonth(tr.dataset.m);
  }
});

on('add', 'click', () => openForm());
on('fClose', 'click', () => $('dlg').close());
on('fSave', 'click', saveForm);
on('fDel', 'click', delRow);
$('f').onsubmit = e => { e.preventDefault(); saveForm(); };   // Enter trong ô nhập không được đóng modal mà không lưu

on('fType', 'change', toggleStudentFields);
on('fShift', 'change', onShiftChange);
on('fStart', 'input', updateSalaryPreview);
on('fEnd', 'input', updateSalaryPreview);
on('fCancelled', 'change', () => {
  if ($('fCancelled').checked) $('fStudents').value = 0;
  updateSalaryPreview();
});
on('fStudents', 'input', updateSalaryPreview);

on('cfgSave', 'click', async () => {
  const c = {};
  document.querySelectorAll('#cfgFields [data-k]').forEach(i => { c[i.dataset.k] = i.value.trim(); });
  c.rank = $('cfgRank').value;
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
  clearCache();
  showLogin();
});

// ===== Init =====
window.addEventListener('load', async () => {
  const now = new Date();
  year = now.getFullYear();
  month = year + '-' + String(now.getMonth() + 1).padStart(2, '0');

  try {
    await Api.session(true);   // cookie còn hạn → vào thẳng app & gia hạn thêm 12h
    hideLogin();
    loadAll();
  } catch (e) {
    showLogin(e.code === 'SESSION_EXPIRED' ? '' : e.message);
  }
});
