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

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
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

const toast = (m) => {
  const t = $('toast');
  t.textContent = m;
  t.classList.add('on');
  setTimeout(() => t.classList.remove('on'), 2300);
};

// ===== Cache =====
const CACHE_KEY = 'gv_cache_v1';
const SESSION_HOURS = 24;

function saveCache() {
  localStorage.setItem(CACHE_KEY, JSON.stringify({
    rows, ranks, cfg, BUS, shifts, year, month, savedAt: Date.now()
  }));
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

function clearCache() {
  localStorage.removeItem(CACHE_KEY);
  localStorage.removeItem('gv_pin');
  localStorage.removeItem('gv_pin_expire');
  localStorage.removeItem('gv_year');
  localStorage.removeItem('gv_month');
}

function setSession() {
  const expire = Date.now() + SESSION_HOURS * 60 * 60 * 1000;
  localStorage.setItem('gv_pin_expire', expire);
}

function isSessionValid() {
  const expire = Number(localStorage.getItem('gv_pin_expire') || 0);
  return Date.now() < expire;
}

// ===== State =====
let rows = [], ranks = [], cfg = {}, BUS = [], TYPES = [], shifts = [];
let tab = 'month', filter = 'ALL', editId = null;
let year = new Date().getFullYear();
let month = year + '-' + String(new Date().getMonth() + 1).padStart(2, '0');

// ===== API =====
async function call(action, payload = {}) {
  if (!isSessionValid()) {
    clearCache();
    showLogin('Phiên đăng nhập đã hết hạn');
    throw new Error('Phiên đăng nhập đã hết hạn');
  }

  setSession(); // gia hạn thêm 24h

  const res = await fetch('/api', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-pin': localStorage.getItem('gv_pin') || ''
    },
    body: JSON.stringify({ action, ...payload })
  });

  if (res.status === 401) {
    clearCache();
    throw new Error('Sai mã PIN');
  }

  const json = await res.json();
  if (!json.ok) throw new Error(json.error || 'Lỗi không xác định');
  return json.data;
}

// ===== Custom Confirm =====
function showConfirm(msg, title = 'Xác nhận') {
  return new Promise(resolve => {
    $('confirmTitle').textContent = title;
    $('confirmMsg').textContent = msg;
    $('confirmDlg').showModal();

    const onOk = () => {
      $('confirmDlg').close();
      cleanup();
      resolve(true);
    };
    const onCancel = () => {
      $('confirmDlg').close();
      cleanup();
      resolve(false);
    };
    function cleanup() {
      $('confirmOk').onclick = null;
      $('confirmCancel').onclick = null;
    }

    $('confirmOk').onclick = onOk;
    $('confirmCancel').onclick = onCancel;
  });
}

// ===== Login =====
function showLogin(errorMsg = '') {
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
}

async function doLogin() {
  const pin = $('pinInput').value.trim();
  if (!pin) {
    $('loginError').hidden = false;
    $('loginError').textContent = 'Vui lòng nhập mã PIN';
    return;
  }

  localStorage.setItem('gv_pin', pin);
  setSession();                       

  $('btnLogin').disabled = true;
  $('btnLogin').textContent = 'Đang kiểm tra...';
  $('loginError').hidden = true;

  try {
    await call('getConfig');
    hideLogin();
    await loadAll();
  } catch (err) {
    localStorage.removeItem('gv_pin');
    localStorage.removeItem('gv_pin_expire');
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
    [rows, ranks, cfg, BUS, shifts] = await Promise.all([
      call('list', { year }),
      call('getRanks'),
      call('getConfig'),
      call('getBus'),
      call('getShifts').catch(() => []) // nếu chưa có getShifts thì bỏ qua
    ]);
    saveCache();
    renderAll();
  } catch (e) {
    if (e.message.includes('PIN') || e.message.includes('hết hạn')) {
      showLogin(e.message);
      return;
    }
    if (!hasCache) toast('Lỗi tải dữ liệu: ' + e.message);
  }
}

async function reloadRows() {
  try {
    rows = await call('list', { year });
    saveCache();
  } catch (e) {
    toast('Lỗi tải ca: ' + e.message);
  }
  renderAll();
}

// ===== Tính lương =====
function calcSalary(r) {
  const type = r.type;
  const hours = stOf(r.start, r.end);
  const students = Number(r.students) || 0;

  // ===== FIXED =====
  if (type === 'FIXED') {
    if (r.cancel) return 50000;
    if (students === 0) return 80000;
    return Math.min(80000 + students * 30000, 300000);
  }

  // ===== MAKEUP =====
  if (type === 'MAKEUP') {
    const k = ranks.find(x => x.rank === cfg.rank && x.type === 'MAKEUP');
    if (!k) return 0;
    // Theo sheet: >= 3 HV = 100%, < 3 HV = 75%
    const pct = students >= 3 ? 100 : 75;
    return Math.round(k.rate * hours * (pct / 100));
  }

  // ===== Các loại còn lại =====
  const k = ranks.find(x => x.rank === cfg.rank && x.type === type);
  if (!k) return 0;

  if (k.usePct) {
    return Math.round(k.rate * hours * ((r.pct || 100) / 100));
  }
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
  $('hName').textContent = cfg.hoTen || 'Công & lương giáo viên';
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

  $('chips').innerHTML = ['ALL', ...new Set(ranks.map(r => r.type))].map(t =>
    `<button class="chip" data-t="${esc(t)}" aria-pressed="${filter === t}">
      ${t === 'ALL' ? 'Tất cả' : esc(t)} (${inM.filter(r => r.type === t).length})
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

  $('rkTable').innerHTML = ranks.length
    ? `<thead><tr><th>Rank</th><th>Phân loại</th><th class="n">Đơn giá</th><th>Dùng %</th></tr></thead>
       <tbody>${ranks.map(r => `
         <tr class="${r.rank === cfg.rank ? 'cur' : ''}">
           <td>${esc(r.rank)}</td>
           <td>${esc(r.type)}</td>
           <td class="n">${money(r.rate)}</td>
           <td>${r.usePct ? 'Có' : 'Không'}</td>
         </tr>`).join('')}</tbody>`
    : `<tbody><tr><td class="empty">Chưa có dữ liệu Rank</td></tr></tbody>`;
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
    html += `<option value="${esc(s.shift)}">${esc(s.shift)}${s.time ? ' (' + esc(s.time) + ')' : ''}</option>`;
  });
  $('fShift').innerHTML = html;
  if (cur) $('fShift').value = cur;
}

function onShiftChange() {
  const val = $('fShift').value;
  if (!val) return;

  // Tìm shift tương ứng
  const found = (shifts || []).find(s => s.shift === val);
  if (!found || !found.time) return;

  // found.time dạng "10:00-12:00" hoặc "10:00 - 12:00"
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

function readForm() {
  return {
    id: editId || '',
    date: $('fDate').value,
    type: $('fType').value,
    bu: $('fBu').value,
    shift: $('fShift').value,
    start: $('fStart').value,
    end: $('fEnd').value,
    cancel: $('fCancel') ? $('fCancel').checked : false,
    students: $('fStudents') ? Number($('fStudents').value) || 0 : 0,
    link: $('fLink') ? $('fLink').value.trim() : '',
    note: $('fNote').value.trim(),
    salary: 0
  };
}

function toggleStudentFields() {
  const type = $('fType').value;
  const needStudents = type === 'FIXED' || type === 'MAKEUP';

  if ($('studentFields')) {
    $('studentFields').hidden = !needStudents;
  }

  // Chỉ hiện Cancel khi là FIXED
  if ($('cancelWrap')) {
    $('cancelWrap').style.display = type === 'FIXED' ? 'flex' : 'none';
  }

  updateSalaryPreview();
}

function openForm(id = null) {
  toggleStudentFields();
  syncTypes();
  syncBus();
  syncShifts();
  editId = id || null;

  const r = rows.find(x => x.id === id) || {
    date: month + '-01',
    type: TYPES[0] || '',
    bu: BUS[0]?.bu || '',
    shift: '',
    start: '',
    end: '',
    cancel: false,
    students: 0,
    link: '',
    note: ''
  };

  $('dTitle').textContent = id ? 'Sửa ca' : 'Thêm ca';
  $('fDate').value = r.date;
  $('fType').value = r.type;
  $('fBu').value = r.bu;
  $('fShift').value = r.shift || '';
  $('fStart').value = r.start || '';
  $('fEnd').value = r.end || '';
  if ($('fCancel')) $('fCancel').checked = !!r.cancel;
  if ($('fStudents')) $('fStudents').value = r.students || 0;
  if ($('fLink')) $('fLink').value = r.link || '';
  $('fNote').value = r.note || '';
  $('fDel').hidden = !id;

  toggleFixedFields();
  updateSalaryPreview();
  $('dlg').showModal();
}

async function saveForm() {
  if (!$('f').reportValidity()) return;
  const r = readForm();
  r.salary = calcSalary(r);

  try {
    await call('upsert', { row: r });
    $('dlg').close();
    month = r.date.slice(0, 7);
    if (Number(month.slice(0, 4)) !== year) year = Number(month.slice(0, 4));
    await reloadRows();
    toast('Đã lưu ca thành công');
  } catch (e) {
    toast('Lỗi: ' + e.message);
  }
}

async function delRow() {
  const ok = await showConfirm('Bạn có chắc muốn xóa ca này?', 'Xóa ca');
  if (!ok) return;

  try {
    await call('remove', { id: editId });
    $('dlg').close();
    await reloadRows();
    toast('Đã xóa ca');
  } catch (e) {
    toast('Lỗi: ' + e.message);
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
  localStorage.setItem('gv_year', year);
  saveCache();
}


// ===== Events =====
$('btnLogin').onclick = doLogin;
$('pinInput').onkeydown = e => {
  if (e.key === 'Enter') doLogin();
};

document.querySelector('.tabs').onclick = e => {
  const b = e.target.closest('.tab');
  if (b) {
    tab = b.dataset.tab;
    renderAll();
  }
};

$('mPrev').onclick = () => shiftMonth(-1);
$('mNext').onclick = () => shiftMonth(1);
$('mPick').onchange = e => e.target.value && goMonth(e.target.value);

$('yPrev').onclick = () => shiftYear(-1);
$('yNext').onclick = () => shiftYear(1);

$('chips').onclick = e => {
  const b = e.target.closest('.chip');
  if (b) {
    filter = b.dataset.t;
    renderMonth();
  }
};

$('mBody').onclick = e => {
  const tr = e.target.closest('tr.row');
  if (tr) openForm(tr.dataset.id);
};

$('yBody').onclick = e => {
  const tr = e.target.closest('tr.row');
  if (tr) {
    tab = 'month';
    goMonth(tr.dataset.m);
  }
};

$('add').onclick = () => openForm();
$('fCancel').onclick = () => $('dlg').close();
$('fSave').onclick = saveForm;
$('fDel').onclick = delRow;

// Form events
if ($('fType')) $('fType').onchange = toggleStudentFields;
if ($('fShift')) $('fShift').onchange = onShiftChange;
if ($('fStart')) $('fStart').oninput = updateSalaryPreview;
if ($('fEnd')) $('fEnd').oninput = updateSalaryPreview;

if ($('fCancel')) {
  $('fCancel').onchange = () => {
    if ($('fCancel').checked && $('fStudents')) {
      $('fStudents').value = 0;
    }
    updateSalaryPreview();
  };
}

if ($('fStudents')) $('fStudents').oninput = updateSalaryPreview;

$('cfgSave').onclick = async () => {
  const c = {};
  document.querySelectorAll('#cfgFields [data-k]').forEach(i => c[i.dataset.k] = i.value.trim());
  c.rank = $('cfgRank').value;
  try {
    await call('saveConfig', { config: c });
    cfg = c;
    saveCache();
    renderAll();
    toast('Đã lưu thông tin');
  } catch (e) {
    toast('Lỗi: ' + e.message);
  }
};

$('rkReload').onclick = async () => {
  try {
    [ranks, BUS] = await Promise.all([call('getRanks'), call('getBus')]);
    saveCache();
    renderAll();
    toast('Đã tải lại Rank & Cơ sở');
  } catch (e) {
    toast('Lỗi: ' + e.message);
  }
};

$('refresh').onclick = () => loadAll().then(() => toast('Đã làm mới dữ liệu'));

$('logout').onclick = async () => {
  const ok = await showConfirm('Bạn chắc chắn muốn đăng xuất?\nDữ liệu cache sẽ bị xóa.', 'Đăng xuất');
  if (ok) {
    clearCache();
    showLogin();
  }
};

// ===== Init =====
window.addEventListener('load', () => {
  const now = new Date();
  month = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  year = now.getFullYear();

  const hasPin = localStorage.getItem('gv_pin');
  const valid = isSessionValid();

  if (hasPin && valid) {
    setSession();
    hideLogin();
    loadAll().catch(() => showLogin('Phiên đăng nhập hết hạn'));
  } else {
    clearCache();
    showLogin();
  }
});