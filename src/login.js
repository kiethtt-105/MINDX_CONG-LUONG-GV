const qs = new URLSearchParams(location.search);
const reason = qs.get('r') || '';
const next = qs.get('next') === 'settings.html' ? 'settings.html' : 'index.html';
const CODE_RE = /^[a-z0-9._-]{3,30}$/;
let mode = location.hash === '#register' ? 'register' : 'login';
let mfaCtx = null, mfaMethod = '';

const REASONS = { lock: LOCK_MSG, expired: 'Phiên đăng nhập đã hết hạn' };

function showError(m) {
  $('loginError').hidden = !m;
  $('loginError').textContent = m || '';
}

function setMode(m) {
  mode = m;
  const reg = m === 'register';
  document.querySelectorAll('#authTabs [data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  $('pin2Box').hidden = !reg;
  $('inviteBox').hidden = !reg;
  $('pinInput').autocomplete = reg ? 'new-password' : 'current-password';
  $('btnLogin').textContent = reg ? 'Tạo tài khoản' : 'Đăng nhập';
  $('loginTitle').textContent = reg ? 'Tạo tài khoản' : 'Bảng Công Giáo Viên';
  showError('');
  const saved = lsGet('gv_code') || '', cv = $('codeInput').value;
  if (reg) { if (cv === saved) $('codeInput').value = ''; }
  else if (!cv) $('codeInput').value = saved;
  history.replaceState(null, '', location.pathname + location.search + (reg ? '#register' : ''));
}

document.querySelectorAll('#authTabs [data-mode]').forEach(b => { b.onclick = () => setMode(b.dataset.mode); });

$('pwEye').onclick = () => {
  const show = $('pinInput').type === 'password';
  [$('pinInput'), $('pin2Input')].forEach(i => { i.type = show ? 'text' : 'password'; });
  $('pwEye').innerHTML = ico(show ? 'eyeOff' : 'eye');
  $('pwEye').setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
};

/* ===== Bước 2: TOTP / passkey / mã dự phòng ===== */
const M_LABEL = { totp: 'Ứng dụng', passkey: 'Passkey', recovery: 'Mã dự phòng' };
const M_HINT = {
  totp: ['Mã 6 số', 'Mở ứng dụng xác thực (Google Authenticator, Microsoft Authenticator, ...) và nhập mã 6 số.'],
  passkey: ['', 'Dùng vân tay, khuôn mặt, mã PIN hoặc khóa bảo mật đã đăng ký.'],
  recovery: ['Mã dự phòng', 'Nhập một mã dự phòng (dạng XXXXX-XXXXX). Mỗi mã chỉ dùng được một lần.']
};
const loginFields = () => ['authTabs', 'codeInput', 'pinInput', 'pin2Box', 'inviteBox', 'pwEye'].map(id => $(id)).map(el => (el.tagName === 'INPUT' ? el.closest('label') : el)).filter(Boolean);

function setMfaMethod(m) {
  mfaMethod = m;
  document.querySelectorAll('#mfaTabs [data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  const pk = m === 'passkey';
  $('mfaCodeBox').hidden = pk;
  $('mfaCodeLb').textContent = M_HINT[m][0];
  $('mfaHint').textContent = M_HINT[m][1];
  $('mfaCode').value = '';
  $('mfaCode').inputMode = m === 'totp' ? 'numeric' : 'text';
  $('btnLogin').textContent = pk ? 'Dùng passkey' : 'Xác nhận';
  showError('');
  if (!pk) setTimeout(() => $('mfaCode').focus(), 50);
}

function startMfa(r) {
  const list = (r.methods || []).filter(m => M_LABEL[m] && (m !== 'passkey' || Fido.ok()));
  if (!list.length) { showError('Thiết bị này không hỗ trợ passkey. Hãy dùng ứng dụng xác thực hoặc mã dự phòng.'); return; }
  mfaCtx = { token: r.token, methods: list };
  loginFields().forEach(el => { el.dataset.was = el.hidden ? '1' : ''; el.hidden = true; });
  $('mfaBox').hidden = false;
  $('mfaBack').hidden = false;
  $('loginTitle').textContent = 'Xác thực 2 lớp';
  $('mfaTabs').innerHTML = list.map(m => `<button type="button" data-m="${m}">${M_LABEL[m]}</button>`).join('');
  $('mfaTabs').hidden = list.length < 2;
  $('mfaTabs').querySelectorAll('[data-m]').forEach(b => { b.onclick = () => setMfaMethod(b.dataset.m); });
  setMfaMethod(list[0]);
}

function endMfa() {
  mfaCtx = null;
  $('mfaBox').hidden = true;
  $('mfaBack').hidden = true;
  loginFields().forEach(el => { el.hidden = el.dataset.was === '1'; delete el.dataset.was; });
  $('pin2Box').hidden = mode !== 'register';
  $('inviteBox').hidden = mode !== 'register';
  $('pinInput').value = '';
  setMode(mode);
  $('pinInput').focus();
}
$('mfaBack').onclick = endMfa;

async function doMfa() {
  const btn = $('btnLogin'), old = btn.textContent, m = mfaMethod, code = $('mfaCode').value.trim();
  if (m !== 'passkey' && !code) { showError(m === 'totp' ? 'Nhập mã 6 số từ ứng dụng xác thực' : 'Nhập mã dự phòng'); $('mfaCode').focus(); return; }
  btn.disabled = true;
  btn.textContent = 'Đang xác thực...';
  showError('');
  try {
    let res;
    if (m === 'passkey') {
      const o = await Api.mfaOptions(mfaCtx.token);
      const credential = await Fido.get(o.options);
      res = await Api.mfaVerify({ token: mfaCtx.token, method: 'passkey', ctoken: o.token, credential });
    } else {
      res = await Api.mfaVerify({ token: mfaCtx.token, method: m, code });
    }
    Auth.login(res.code);
    markSeen();
    location.replace(next);
  } catch (err) {
    btn.disabled = false;
    btn.textContent = old;
    if (err.code === 'MFA_EXPIRED') { endMfa(); showError(err.message); return; }
    showError(Fido.msg(err));
    if (m !== 'passkey') { $('mfaCode').select(); }
  }
}

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (mfaCtx) return doMfa();
  const reg = mode === 'register';
  const code = $('codeInput').value.trim().toLowerCase();
  const pin = $('pinInput').value.trim();
  const fail = (m, id) => { showError(m); $(id).focus(); };
  if (!code) return fail('Vui lòng nhập mã giáo viên', 'codeInput');
  if (!pin) return fail('Vui lòng nhập mật khẩu', 'pinInput');
  if (reg) {
    if (!CODE_RE.test(code)) return fail('Mã giáo viên gồm 3 đến 30 ký tự: chữ thường, số, dấu chấm, gạch dưới hoặc gạch ngang', 'codeInput');
    if (pin.length < 8 || pin.length > 100) return fail('Mật khẩu phải từ 8 đến 100 ký tự', 'pinInput');
    if (pin !== $('pin2Input').value.trim()) return fail('Mật khẩu nhập lại không khớp', 'pin2Input');
  }
  const btn = $('btnLogin'), label = btn.textContent;
  btn.disabled = true;
  btn.textContent = reg ? 'Đang tạo tài khoản...' : 'Đang kiểm tra...';
  showError('');
  try {
    const res = reg ? await Api.register(code, pin, $('inviteInput').value.trim()) : await Api.login(code, pin);
    if (res && res.mfa) { btn.disabled = false; startMfa(res); return; }
    Auth.login(res.code || code);
    markSeen();
    location.replace(reg ? 'index.html#profile' : next);
  } catch (err) {
    showError(err.message || (reg ? 'Không tạo được tài khoản' : 'Sai mật khẩu hoặc mã giáo viên'));
    btn.disabled = false;
    btn.textContent = label;
  }
});

setMode(mode);
showError(qs.get('m') || REASONS[reason] || '');
setTimeout(() => ($('codeInput').value ? $('pinInput') : $('codeInput')).focus(), 80);
fetch('/api/auth?action=warm', { cache: 'no-store' }).catch(() => {});

if (!reason && UID && !lockDue()) {
  Api.session(true).then(s => { if (s && s.code === UID) location.replace(next); }).catch(() => {});
}