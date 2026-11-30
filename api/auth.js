const crypto = require('crypto');
const { str, gas, HttpError, getEnv, session, limiter, route, readBody } = require('./_lib');

const sha = s => crypto.createHash('sha256').update(String(s)).digest();

/* Ghi lượt truy cập vào sheet LUOT_TRUY_CAP (không lưu IP; chờ tối đa 4s, lỗi thì bỏ qua) */
const logVisit = (req, code, role) => {
  const h = req.headers;
  const geo = [h['x-vercel-ip-country'], decodeURIComponent(h['x-vercel-ip-city'] || '')].filter(Boolean).join('/');
  return Promise.race([
    gas('logVisit', { code, role, geo, ua: str(h['user-agent'], 120) }).catch(() => {}),
    new Promise(r => setTimeout(r, 4000))
  ]);
};

const ACTIONS = {
  login: route(['POST'], async (req, res) => {
    limiter.check(req);
    const { APP_PIN } = getEnv();
    const body = readBody(req);
    /* Mã giáo viên chỉ mang tính định danh/ghi nhật ký, không đối chiếu với danh sách nào */
    const code = str(body.code, 40).toUpperCase();
    const pin = String(body.pin || '');
    if (!code) throw new HttpError(400, 'NO_CODE', 'Vui lòng nhập mã giáo viên');
    if (!pin) throw new HttpError(400, 'NO_PIN', 'Vui lòng nhập mật khẩu');
    if (!crypto.timingSafeEqual(sha(pin), sha(APP_PIN))) {
      limiter.fail(req);
      await logVisit(req, code, 'sai_pin');
      throw new HttpError(401, 'BAD_PIN', 'Sai mật khẩu hoặc mã giáo viên');
    }
    await logVisit(req, code, 'chu_web');
    limiter.reset(req);
    return { role: 'owner', expiresAt: (await session.start(req, res)).exp };
  }, { auth: false }),

  logout: route(['POST'], async (req, res) => {
    await session.end(req, res);
    return true;
  }, { auth: false }),

  session: route(['GET'], async req => {
    await gas('checkSession', {}, req.session.sid);
    return { expiresAt: req.session.exp };
  })
};

module.exports = (req, res) => {
  const a = req.query && req.query.action;
  const h = Object.hasOwn(ACTIONS, a) ? ACTIONS[a] : null;
  if (!h) return res.status(404).json({ ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy' });
  return h(req, res);
};
