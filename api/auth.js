const crypto = require('crypto');
const { str, HttpError, getEnv, session, limiter, route, readBody, gas } = require('./_lib');
let lastWarm = 0;

const sha = s => crypto.createHash('sha256').update(String(s)).digest();

const ACTIONS = {
  login: route(['POST'], async (req, res) => {
    limiter.check(req);
    const { APP_PIN } = getEnv();
    const body = readBody(req);
    const code = str(body.code, 40);
    const pin = String(body.pin || '');
    if (!code) throw new HttpError(400, 'NO_CODE', 'Vui lòng nhập mã giáo viên');
    if (!pin) throw new HttpError(400, 'NO_PIN', 'Vui lòng nhập mật khẩu');
    if (!crypto.timingSafeEqual(sha(pin), sha(APP_PIN))) {
      limiter.fail(req);
      throw new HttpError(401, 'BAD_PIN', 'Sai mật khẩu hoặc mã giáo viên');
    }
    limiter.reset(req);
    return { role: 'owner', expiresAt: (await session.start(req, res)).exp };
  }, { auth: false }),

  logout: route(['POST'], async (req, res) => {
    await session.end(req, res);
    return true;
  }, { auth: false }),

  /* Đánh thức Apps Script (cold start vài giây) trong lúc người dùng đang gõ mật khẩu */
  warm: route(['GET'], async () => {
    if (Date.now() - lastWarm < 60000) return true;
    lastWarm = Date.now();
    await Promise.race([gas('ping').catch(() => {}), new Promise(r => setTimeout(r, 10000))]);
    return true;
  }, { auth: false }),

  session: route(['GET'], async req => ({ expiresAt: req.session.exp }))
};

module.exports = (req, res) => {
  const a = req.query && req.query.action;
  const h = Object.hasOwn(ACTIONS, a) ? ACTIONS[a] : null;
  if (!h) return res.status(404).json({ ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy' });
  return h(req, res);
};