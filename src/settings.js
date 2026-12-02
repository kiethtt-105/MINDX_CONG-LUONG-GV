let cur = 'set', rows = [], ranks = [], savedAt = 0;
const TITLES = { set: 'Cài đặt', trash: 'Thùng rác', pass: 'Đổi mật khẩu' };
const dispName = () => cfg.hoTen || 'Giáo viên';
const hhmm = t => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

function applyData(d) {
  cfg = d.cfg || {};
  KEYS = d.keys || {};
  ranks = d.ranks || [];
  rows = d.rows || [];
  savedAt = d.savedAt || 0;
}

async function loadData() {
  const c = readCache();
  if (c && (!c.uid || c.uid === UID)) { applyData(c); return; }
  const d = await Api.bootstrap('');
  if (d.uid && d.uid !== UID) { gotoLogin('expired'); return; }
  writeCache({ uid: UID, rows: d.rows || [], ranks: d.ranks || [], cfg: d.cfg || {}, BUS: d.bus || [], shifts: d.shifts || [], sig: JSON.stringify([d.rows, d.ranks, d.cfg, d.bus, d.shifts, d.keys]), keys: d.keys || {}, savedAt: Date.now() });
  applyData({ rows: d.rows, ranks: d.ranks, cfg: d.cfg, keys: d.keys });
  savedAt = Date.now();
}

function paintSync() {
  const e = $('sync'), n = readQueue().length;
  let st = 'ok', txt;
  if (!navigator.onLine) { st = 'off'; txt = 'Offline' + (n ? ' · ' + n + ' chờ gửi' : ''); }
  else if (n) { st = 'busy'; txt = n + ' chờ gửi'; }
  else txt = 'Đã đồng bộ' + (savedAt ? ' · ' + hhmm(savedAt) : '');
  e.dataset.s = st;
  $('syncTxt').textContent = txt;
  e.title = txt;
}

function bootDone() {
  const b = $('boot');
  if (!b || b.hidden) return;
  b.classList.add('out');
  setTimeout(() => { b.hidden = true; }, 320);
}

function vSet() {
  const now = rankAt(today());
  const nm = dispName();
  const row = (act, v, ic, label, cls = '') => `<button type="button" class="${cls}" data-act="${act}"${v ? ` data-v="${v}"` : ''}><span class="mi">${ico(ic)}</span>${label}<span class="chev">${ico('chev')}</span></button>`;
  return `<section class="pf-card"><div class="pf-ban"><span class="pf-av">${esc(nm.trim().charAt(0).toUpperCase() || 'G')}</span><div class="pf-nm"><b>${esc(nm.toUpperCase())}</b><span>${esc(cfg.username || cfg.maLms || UID)}</span></div>${now ? `<span class="pf-rk">${esc(now)}</span>` : ''}</div></section>`
    + `<div class="menu">${row('go', 'trash', 'trash', 'Thùng rác')}${row('go', 'pass', 'lock', 'Đổi mật khẩu')}${row('logout', '', 'out', 'Đăng xuất', 'out')}</div>`;
}

function vPass() {
  return `<div class="card"><div class="head"><h3>Đổi mật khẩu</h3></div>`
    + `<label class="f"><span>Mật khẩu hiện tại</span><input type="password" id="pwOld" autocomplete="current-password" /></label>`
    + `<label class="f"><span>Mật khẩu mới</span><input type="password" id="pwNew" autocomplete="new-password" /></label>`
    + `<label class="f"><span>Nhập lại mật khẩu mới</span><input type="password" id="pwNew2" autocomplete="new-password" /></label>`
    + `<button type="button" class="btn primary lg block" data-act="savePass">Đổi mật khẩu</button></div>`;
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
  if (cur === 'trash') render();
}

function vTrash() {
  if (trashErr) return `<div class="empty"><b>${esc(trashErr)}</b><button type="button" class="btn" data-act="trashReload">Thử lại</button></div>`;
  if (trashList === null) return '<p class="hint more">Đang tải…</p>';
  if (!trashList.length) return '<div class="empty"><b>Thùng rác trống</b></div>';
  const items = trashList.map(r => {
    const t = r.start ? esc(r.start) + (r.end ? ' – ' + esc(r.end) : '') : '—';
    const sub = [r.type, r.bu, r.classCode].filter(Boolean).join(' · ');
    return `<div class="tr-it"><div class="tr-main"><b>${esc(fmtFull(r.date))} · ${t}</b><span>${esc(sub)}</span><em>Xóa lúc ${esc(r.deletedAt)}</em></div><button type="button" class="btn sm" data-act="restore" data-id="${esc(r.id)}">Khôi phục</button></div>`;
  }).join('');
  return `<div class="card"><div class="head"><h3>Thùng rác</h3><span class="rk">${trashList.length} ca</span></div>${items}</div>`;
}

function renderChrome() {
  $('abTitle').textContent = TITLES[cur];
  $('back').hidden = cur === 'set';
  document.querySelectorAll('#tabbar [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === 'set'));
  const up = rows.filter(r => r.date > today()).length;
  $('upN').hidden = !up;
  $('upN').textContent = up > 99 ? '99+' : up;
  paintSync();
}

function render(top = false) {
  const y = window.scrollY;
  Dd.close();
  renderChrome();
  $('view').innerHTML = '<div class="tps narrow">' + ({ set: vSet, trash: vTrash, pass: vPass })[cur]() + '</div>';
  if (cur === 'trash' && trashList === null && !trashBusy && !trashErr) loadTrash();
  window.scrollTo(0, top ? 0 : y);
}

function go(v, opts = {}) {
  const was = cur;
  cur = v;
  if (v !== 'set' && !opts.pop && was !== v) history.pushState({ v }, '');
  if (v === 'trash' && was !== 'trash') { trashList = null; trashErr = ''; }
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  render(true);
}

async function logout() {
  const q = readQueue();
  if (q.length && !(await showConfirm('Còn ' + q.length + ' thay đổi chưa đồng bộ. Vẫn đăng xuất?', 'Đăng xuất'))) return;
  try { await Api.logout(); } catch {}
  Auth.wipe();
  location.replace('login.html?r=out');
}

const ACT = {
  go: b => go(b.dataset.v),
  logout,
  trashReload: () => { trashList = null; trashErr = ''; render(); },
  restore: async b => {
    const r = (trashList || []).find(x => x.id === b.dataset.id);
    if (!r) return;
    if (!navigator.onLine) return toast('Đang offline');
    b.disabled = true;
    try {
      const out = await Api.restoreShifts([r.id]);
      trashList = trashList.filter(x => x.id !== r.id);
      const { deletedAt, ...shift } = r;
      shift.updatedAt = (out && out.stamps && out.stamps[r.id]) || '';
      const c = readCache();
      if (c) writeCache({ ...c, rows: (c.rows || []).filter(x => x.id !== shift.id).concat(shift) });
      rows = rows.filter(x => x.id !== shift.id).concat(shift);
      render();
      Sfx.play('save');
      toast('Đã khôi phục ca ' + fmtFull(r.date));
    } catch (e) {
      b.disabled = false;
      if (e.code !== 'SESSION_EXPIRED') toast('Lỗi: ' + e.message);
    }
  },
  savePass: async b => {
    const o = $('pwOld').value.trim(), n = $('pwNew').value.trim(), n2 = $('pwNew2').value.trim();
    const bad = m => toast(m, { kind: 'err' });
    if (!o) return bad('Nhập mật khẩu hiện tại');
    if (n.length < 8 || n.length > 100) return bad('Mật khẩu mới phải từ 8 đến 100 ký tự');
    if (n !== n2) return bad('Mật khẩu nhập lại không khớp');
    if (n === o) return bad('Mật khẩu mới phải khác mật khẩu hiện tại');
    if (!navigator.onLine) return bad('Đang offline');
    b.disabled = true;
    try {
      await Api.password(o, n);
      ['pwOld', 'pwNew', 'pwNew2'].forEach(id => { $(id).value = ''; });
      toast('Đã đổi mật khẩu');
    } catch (e) {
      if (e.code !== 'SESSION_EXPIRED') bad('Lỗi: ' + e.message);
    } finally {
      b.disabled = false;
    }
  }
};

const NAV_TABS = ['home', 'cal', 'up', 'profile', 'recon'];
const KEY_ACT = Object.fromEntries(NAV_TABS.map(t => [t, () => { location.href = 'index.html#' + t; }]));

document.addEventListener('keydown', e => {
  const t = e.target;
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
  if (document.querySelector('dialog[open]')) return;
  const k = normKey(e);
  if (!k) return;
  const hit = DEFAULT_KEYS.find(([id]) => keyOf(id) === k);
  if (!hit || !KEY_ACT[hit[0]]) return;
  e.preventDefault();
  KEY_ACT[hit[0]]();
});

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b && ACT[b.dataset.act]) ACT[b.dataset.act](b, e);
});

$('tabbar').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  if (b.dataset.tab === 'set') { if (cur !== 'set') go('set'); else window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  location.href = 'index.html#' + b.dataset.tab;
});
$('back').onclick = () => {
  if (history.state && history.state.v) history.back();
  else go('set', { pop: true });
};
window.addEventListener('popstate', () => { if (cur !== 'set') go('set', { pop: true }); });
document.querySelectorAll('dialog.sheet').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

Api.onExpired(() => gotoLogin('expired'));

window.addEventListener('online', paintSync);
window.addEventListener('offline', paintSync);
window.addEventListener('storage', paintSync);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { markSeen(); return; }
  if (lockDue()) { gotoLogin('lock'); return; }
  markSeen();
  paintSync();
});
window.addEventListener('pagehide', markSeen);
setInterval(() => { if (!document.hidden) markSeen(); }, 20000);

document.addEventListener('DOMContentLoaded', async () => {
  if (!UID) { gotoLogin(); return; }
  if (lockDue()) { bootDone(); gotoLogin('lock'); return; }
  markSeen();
  const c = readCache();
  if (c) applyData(c);
  render(true);
  $('app').hidden = false;
  bootDone();
  if (!c) {
    try { await loadData(); render(true); }
    catch (e) { if (e.code !== 'SESSION_EXPIRED') toast('Lỗi tải dữ liệu: ' + e.message); }
  }
});