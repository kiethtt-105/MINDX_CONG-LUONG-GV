// Quản lý 2FA (cần đã đăng nhập): bật/tắt TOTP, thêm/xóa passkey, mã dự phòng. Thay đổi nào cũng bắt nhập lại mật khẩu.
const { gas, route, readBody, HttpError, str, checkPassword } = require('./_lib');
const sb = require('./_sb');
const M = require('./_mfa');
const q = encodeURIComponent;

async function needPassword(uid, pw) {
  const acc = await gas('acc', { user: uid });
  if (acc.wait) throw new HttpError(429, 'TOO_MANY_ATTEMPTS', `Nhập sai quá nhiều lần, thử lại sau ${acc.wait} phút`);
  if (!acc.found || !(await checkPassword(String(pw || ''), acc.hash))) {
    await gas('failHit', { user: uid }).catch(() => {});
    throw new HttpError(401, 'BAD_LOGIN', 'Sai mật khẩu hiện tại');
  }
  if (acc.fails) await gas('failClear', { user: uid }).catch(() => {});
}

// Khóa ngoại cần có dòng accounts bên Supabase
const ready = uid => sb.ensureAccount(uid, () => gas('acc', { user: uid }));

// Mã dự phòng tạo một lần, khi người dùng bật phương thức 2FA đầu tiên
async function firstRecovery(uid) {
  return (await M.recoveryLeft(uid)) ? null : M.makeRecovery(uid);
}

const ACTIONS = {
  status: (b, uid) => M.status(uid),

  totpBegin: async (b, uid) => {
    await needPassword(uid, b.pw);
    await ready(uid);
    const s = await M.status(uid);
    if (s.totp) throw new HttpError(409, 'EXISTS', 'TOTP đã được bật');
    return M.beginTotp(uid);
  },

  totpConfirm: async (b, uid) => {
    await M.failCheck(uid);
    if (!(await M.confirmTotp(uid, b.code))) {
      await M.failHit(uid);
      throw new HttpError(400, 'BAD_MFA', 'Mã không đúng, kiểm tra lại giờ trên điện thoại');
    }
    await M.failClear(uid);
    return { recovery: await firstRecovery(uid) };
  },

  totpOff: async (b, uid) => {
    await needPassword(uid, b.pw);
    await sb.sbq('DELETE', 'mfa_totp?user_id=eq.' + q(uid), { prefer: 'return=minimal' });
    await M.cleanup(uid);
    return true;
  },

  passkeyOptions: async (b, uid, req) => {
    await needPassword(uid, b.pw);
    await ready(uid);
    return M.regOptions(req, uid);
  },

  passkeyAdd: async (b, uid, req) => {
    await M.regVerify(req, uid, { token: b.token, credential: b.credential, name: str(b.name, 60) });
    return { recovery: await firstRecovery(uid) };
  },

  passkeyRemove: async (b, uid) => {
    await needPassword(uid, b.pw);
    await sb.sbq('DELETE', 'mfa_credentials?user_id=eq.' + q(uid) + '&credential_id=eq.' + q(str(b.id, 1024)), { prefer: 'return=minimal' });
    await M.cleanup(uid);
    return true;
  },

  recoveryNew: async (b, uid) => {
    await needPassword(uid, b.pw);
    const s = await M.status(uid);
    if (!s.totp && !s.passkeys.length) throw new HttpError(400, 'BAD_REQUEST', 'Hãy bật TOTP hoặc thêm passkey trước');
    return { recovery: await M.makeRecovery(uid) };
  }
};
module.exports = route(['POST'], async req => {
  const b = readBody(req);
  const fn = Object.hasOwn(ACTIONS, b.action) ? ACTIONS[b.action] : null;
  if (!fn) throw new HttpError(400, 'UNKNOWN_ACTION', 'Hành động không hợp lệ');
  return fn(b, req.session.uid, req);
});
