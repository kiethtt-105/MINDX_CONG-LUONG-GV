const crypto = require('crypto');
const { str, HttpError, getEnv, session, limiter, regLimiter, route, readBody, gas, REGISTER_ENABLED, hashPassword, checkPassword } = require('./_lib');
const sb = require('./_sb');
const M = require('./_mfa');
let lastWarm = 0;

const sha = s => crypto.createHash('sha256').update(String(s)).digest();
const safeEq = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));

const CODE_RE = /^[a-z0-9._-]{3,30}$/;
const userCode = v => {
  const c = str(v, 40).toLowerCase();
  if (!c) throw new HttpError(400, 'NO_CODE', 'Vui lòng nhập mã giáo viên');
  if (!CODE_RE.test(c)) throw new HttpError(400, 'BAD_CODE', 'Mã giáo viên không hợp lệ');
  return c;
};

const newPin = v => {
  const pin = String(v || '');
  if (pin.length < 8 || pin.length > 100) throw new HttpError(400, 'WEAK_PIN', 'Mật khẩu phải từ 8 đến 100 ký tự');
  return pin;
};

const ACTIONS = {
  login: route(['POST'], async (req, res) => {
    limiter.check(req);
    const body = readBody(req);
    const code = userCode(body.code);
    const pin = String(body.pin || '');
    if (!pin) throw new HttpError(400, 'NO_PIN', 'Vui lòng nhập mật khẩu');
    const acc = await gas('acc', { user: code });
    if (acc.wait) throw new HttpError(429, 'TOO_MANY_ATTEMPTS', `Nhập sai quá nhiều lần, thử lại sau ${acc.wait} phút`);
    const ok = await checkPassword(pin, acc.found ? acc.hash : '');
    if (!ok || !acc.found || acc.status !== 'ACTIVE') {
      limiter.fail(req);
      await gas('failHit', { user: code }).catch(() => {});
      throw new HttpError(401, 'BAD_LOGIN', 'Sai mã giáo viên hoặc mật khẩu');
    }
    const mfa = await M.methods(code);
    if (mfa.length) return { mfa: true, code, methods: mfa, token: M.signToken({ t: 'mfa', uid: code }) };
    limiter.reset(req);
    if (acc.fails) await gas('failClear', { user: code }).catch(() => {});
    const s = await session.start(req, res, code);
    return { code, role: 'owner', expiresAt: s.exp };
  }, { auth: false }),

  passkeyBegin: route(['POST'], async req => {
    limiter.check(req);
    return M.loginOptions(req);
  }, { auth: false }),

  passkeyLogin: route(['POST'], async (req, res) => {
    limiter.check(req);
    const uid = await M.loginVerify(req, readBody(req));
    if (!uid) {
      limiter.fail(req);
      throw new HttpError(401, 'BAD_MFA', 'Xác thực passkey thất bại');
    }
    const acc = await gas('acc', { user: uid });
    if (!acc.found || acc.status !== 'ACTIVE') throw new HttpError(401, 'BAD_LOGIN', 'Tài khoản không còn hoạt động');
    limiter.reset(req);
    const s = await session.start(req, res, uid);
    return { code: uid, role: 'owner', expiresAt: s.exp };
  }, { auth: false }),

  mfaOptions: route(['POST'], async req => {
    limiter.check(req);
    const t = M.readToken(readBody(req).token, 'mfa');
    await M.failCheck(t.uid);
    return M.authOptions(req, t.uid);
  }, { auth: false }),

  mfaVerify: route(['POST'], async (req, res) => {
    limiter.check(req);
    const body = readBody(req);
    const uid = M.readToken(body.token, 'mfa').uid;
    await M.failCheck(uid);
    const method = String(body.method || '');
    let ok = false;
    if (method === 'totp') ok = await M.checkTotp(uid, body.code);
    else if (method === 'recovery') ok = await M.useRecovery(uid, body.code);
    else if (method === 'passkey') ok = await M.authVerify(req, uid, body);
    else throw new HttpError(400, 'BAD_REQUEST', 'Phương thức không hợp lệ');
    if (!ok) {
      limiter.fail(req);
      await M.failHit(uid);
      throw new HttpError(401, 'BAD_MFA', method === 'passkey' ? 'Xác thực passkey thất bại' : 'Mã không đúng hoặc đã dùng rồi');
    }
    const acc = await gas('acc', { user: uid });
    if (!acc.found || acc.status !== 'ACTIVE') throw new HttpError(401, 'BAD_LOGIN', 'Tài khoản không còn hoạt động');
    await M.failClear(uid);
    limiter.reset(req);
    if (acc.fails) await gas('failClear', { user: uid }).catch(() => {});
    const s = await session.start(req, res, uid);
    return { code: uid, role: 'owner', expiresAt: s.exp };
  }, { auth: false }),

  register: route(['POST'], async (req, res) => {
    regLimiter.check(req);
    regLimiter.fail(req);
    if (!REGISTER_ENABLED) throw new HttpError(403, 'REGISTER_OFF', 'Đăng ký đang tắt');
    const { REGISTER_INVITE } = getEnv();
    const body = readBody(req);
    if (REGISTER_INVITE && !safeEq(body.invite, REGISTER_INVITE)) throw new HttpError(403, 'BAD_INVITE', 'Mã mời không đúng');
    const code = userCode(body.code);
    const pin = newPin(body.pin);
    const hash = await hashPassword(pin);
    await gas('accNew', { user: code, hash });
    await sb.accountUpsert(code, hash, 'user', 'ACTIVE').catch(e => console.error('ACC_SYNC', e && e.detail));
    const s = await session.start(req, res, code);
    return { code, role: 'owner', expiresAt: s.exp };
  }, { auth: false }),

  password: route(['POST'], async req => {
    const body = readBody(req);
    const uid = req.session.uid;
    const acc = await gas('acc', { user: uid });
    if (acc.wait) throw new HttpError(429, 'TOO_MANY_ATTEMPTS', `Nhập sai quá nhiều lần, thử lại sau ${acc.wait} phút`);
    if (!acc.found || !(await checkPassword(String(body.old || ''), acc.hash))) {
      await gas('failHit', { user: uid }).catch(() => {});
      throw new HttpError(401, 'BAD_LOGIN', 'Sai mật khẩu hiện tại');
    }
    const pin = newPin(body.pin);
    const hash = await hashPassword(pin);
    await gas('accPass', { user: uid, hash });
    await sb.accountUpsert(uid, hash, acc.role, acc.status).catch(e => console.error('ACC_SYNC', e && e.detail));
    if (acc.fails) await gas('failClear', { user: uid }).catch(() => {});
    return true;
  }),

  logout: route(['POST'], async (req, res) => {
    await session.end(req, res);
    return true;
  }, { auth: false }),

  warm: route(['GET'], async () => {
    if (Date.now() - lastWarm < 60000) return true;
    lastWarm = Date.now();
    await Promise.race([gas('ping').catch(() => {}), new Promise(r => setTimeout(r, 10000))]);
    return true;
  }, { auth: false }),

  session: route(['GET'], async req => ({ expiresAt: req.session.exp, code: req.session.uid }))
};

module.exports = (req, res) => {
  const a = req.query && req.query.action;
  const h = Object.hasOwn(ACTIONS, a) ? ACTIONS[a] : null;
  if (!h) return res.status(404).json({ ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy' });
  return h(req, res);
};