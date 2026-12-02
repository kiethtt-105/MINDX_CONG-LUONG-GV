/* login.js · trang đăng nhập / đăng ký. Cần core.js. */
const qs = new URLSearchParams(location.search);
const reason = qs.get('r') || '';
const next = qs.get('next') === 'settings.html' ? 'settings.html' : 'index.html';
const CODE_RE = /^[a-z0-9._-]{3,30}$/;
let mode = location.hash === '#register' ? 'register' : 'login';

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
  $('regHint').hidden = !reg;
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

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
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

// Đã có phiên hợp lệ thì vào thẳng app (trừ khi đang bị khóa / vừa đăng xuất / hết phiên).
if (!reason && UID && !lockDue()) {
  Api.session(true).then(s => { if (s && s.code === UID) location.replace(next); }).catch(() => {});
}
