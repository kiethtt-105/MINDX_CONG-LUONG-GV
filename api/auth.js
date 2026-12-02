const crypto = require('crypto');
const { str, HttpError, getEnv, session, limiter, regLimiter, route, readBody, gas, cfgBool, hashPassword, checkPassword } = require('./_lib');
const sb = require('./_sb');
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
    limiter.reset(req);
    if (acc.fails) await gas('failClear', { user: code }).catch(() => {});
    const s = await session.start(req, res, code);
    return { code, role: 'owner', expiresAt: s.exp };
  }, { auth: false }),

  register: route(['POST'], async (req, res) => {
    regLimiter.check(req);
    regLimiter.fail(req);
    if (!cfgBool('REGISTER_ENABLED', false)) throw new HttpError(403, 'REGISTER_OFF', 'Đăng ký đang tắt');
    const { REGISTER_INVITE } = getEnv();
    const body = readBody(req);
    if (REGISTER_INVITE && !safeEq(body.invite, REGISTER_INVITE)) throw new HttpError(403, 'BAD_INVITE', 'Mã mời không đúng');
    const code = userCode(body.code);
    const pin = newPin(body.pin);
    const hash = await hashPassword(pin);
    await gas('accNew', { user: code, hash });
    // Tạo luôn dòng accounts bên Supabase (lưu ca cần khóa ngoại). Lỗi thì job sync / ensureAccount sẽ bù.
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
