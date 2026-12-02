let cur = 'set', rows = [], ranks = [], savedAt = 0;
const TITLES = { set: 'Cài đặt', keys: 'Phím tắt', sound: 'Âm thanh & rung', trash: 'Thùng rác', pass: 'Đổi mật khẩu' };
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

function vSet() {
  const now = rankAt(today());
  const nm = dispName();
  const row = (act, v, ic, label, cls = '') => `<button type="button" class="${cls}" data-act="${act}"${v ? ` data-v="${v}"` : ''}><span class="mi">${ico(ic)}</span>${label}<span class="chev">${ico('chev')}</span></button>`;
  const th = document.documentElement.getAttribute('data-theme') || 'auto';
  const seg = [['auto', 'Tự động'], ['light', 'Sáng'], ['dark', 'Tối']].map(([v, l]) => `<button type="button" class="${th === v ? 'on' : ''}" data-act="theme" data-v="${v}">${l}</button>`).join('');
  const hideOn = GVUI.get('gv_hide') !== '0', lockCur = lockMin();
  const segHide = [['1', 'Bật', hideOn], ['0', 'Tắt', !hideOn]].map(([v, l, on]) => `<button type="button" class="${on ? 'on' : ''}" data-act="secHide" data-v="${v}">${l}</button>`).join('');
  const segLock = [[0, 'Tắt'], [1, '1 phút'], [5, '5 phút'], [15, '15 phút']].map(([v, l]) => `<button type="button" class="${lockCur === v ? 'on' : ''}" data-act="secLock" data-v="${v}">${l}</button>`).join('');
  const fsCur = parseInt(GVUI.get('gv_fs'), 10) || 100, ffCur = GVUI.get('gv_ff') || 'default';
  const segFs = GVUI.S.map(([v, l]) => `<button type="button" class="${fsCur === v ? 'on' : ''}" data-act="uiFs" data-v="${v}">${l}</button>`).join('');
  const segFf = GVUI.F.map(([v, l, fam]) => `<button type="button" class="${ffCur === v ? 'on' : ''}" data-act="uiFf" data-v="${v}" style="font-family:${fam}">${l}</button>`).join('');
  return `<section class="pf-card"><div class="pf-ban"><span class="pf-av">${esc(nm.trim().charAt(0).toUpperCase() || 'G')}</span><div class="pf-nm"><b>${esc(nm.toUpperCase())}</b><span>${esc(cfg.username || cfg.maLms || UID)}</span></div>${now ? `<span class="pf-rk">${esc(now)}</span>` : ''}</div></section>`
    + `<div class="card"><div class="head"><h3>Giao diện</h3><button type="button" class="btn sm" data-act="uiReset">Đặt lại chữ</button></div><div class="seg wide">${seg}</div>`
    + `<div class="ui-lb">Cỡ chữ</div><div class="seg wide s4">${segFs}</div>`
    + `<div class="ui-lb">Phông chữ</div><div class="seg wide s4">${segFf}</div>`
    + `<div class="ui-prev"><b>${esc(nm)} · 08:23</b><span>Bảng công giáo viên</span></div></div>`
    + `<div class="card"><div class="head"><h3>Bảo mật lương</h3></div>`
    + `<div class="ui-lb first">Tự ẩn lương khi rời app</div><div class="seg wide">${segHide}</div>`
    + `<div class="ui-lb">Khóa khi quay lại sau</div><div class="seg wide s4">${segLock}</div></div>`
    + `<div class="menu">${row('go', 'keys', 'key', 'Phím tắt')}${row('go', 'sound', 'sound', 'Âm thanh &amp; rung')}${row('go', 'trash', 'trash', 'Thùng rác')}${row('go', 'pass', 'lock', 'Đổi mật khẩu')}${row('logout', '', 'out', 'Đăng xuất', 'out')}</div>`;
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

function vKeys() {
  const list = DEFAULT_KEYS.map(([id, label]) => `<label class="key-row"><span>${esc(label)}</span><input class="key-in" data-kid="${id}" value="${esc(keyOf(id))}" readonly autocomplete="off" aria-label="${esc(label)}" /></label>`).join('');
  return `<div class="card"><div class="head"><h3>Phím tắt</h3><button type="button" class="btn sm" data-act="resetKeys">Mặc định</button></div><div class="key-grid">${list}</div><button type="button" class="btn primary lg block" data-act="saveKeys">Lưu phím tắt</button></div>`;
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
  $('view').innerHTML = '<div class="tps narrow">' + ({ set: vSet, keys: vKeys, sound: vSound, trash: vTrash, pass: vPass })[cur]() + '</div>';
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

const setPref = (k, v) => lsSet(k, v);

const ACT = {
  fxTest: b => { const s = Sfx.get().ev[b.dataset.v]; if (s && s !== 'off') Sfx.preview(s); else toast('Sự kiện này đang tắt'); },
  fxReset: () => { Sfx.reset(); render(); },
  go: b => go(b.dataset.v),
  logout,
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
      patchCache({ keys: KEYS });
      toast('Đã lưu phím tắt');
    } catch (e) {
      if (e.code !== 'SESSION_EXPIRED') toast('Lỗi: ' + e.message);
    }
  },
  resetKeys: () => document.querySelectorAll('#view [data-kid]').forEach(i => { i.value = DEFAULT_KEYS.find(x => x[0] === i.dataset.kid)[2]; }),
  theme: b => {
    const v = b.dataset.v, r = document.documentElement;
    if (v === 'auto') lsDel('gv_theme'); else lsSet('gv_theme', v);
    if (v === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', v);
    render();
  },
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
  secHide: b => { setPref('gv_hide', b.dataset.v); render(); },
  secLock: b => { setPref('gv_lock', b.dataset.v); markSeen(); render(); },
  uiFs: b => { setPref('gv_fs', b.dataset.v); GVUI.apply(); render(); },
  uiFf: b => { setPref('gv_ff', b.dataset.v); GVUI.apply(); render(); },
  uiReset: () => { lsDel('gv_fs'); lsDel('gv_ff'); GVUI.apply(); render(); },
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
  if (t && t.dataset && t.dataset.kid) {
    if (e.key === 'Tab') return;
    e.preventDefault();
    const k = normKey(e);
    if (k) t.value = k;
    return;
  }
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