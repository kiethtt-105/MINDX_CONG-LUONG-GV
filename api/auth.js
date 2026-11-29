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
    const b = readBody(req);
    const code = str(b.code, 40);
    const pin = String(b.pin || '');
    if (!code) throw new HttpError(400, 'NO_CODE', 'Vui lòng nhập mã giáo viên');
    const owner = !!pin && crypto.timingSafeEqual(sha(pin), sha(APP_PIN));
    if (pin && !owner) {
      limiter.fail(req);
      await logVisit(req, code, 'sai_pin');
      throw new HttpError(401, 'BAD_PIN', 'Sai mã PIN');
    }
    await logVisit(req, code, owner ? 'chu_web' : 'khach');
    if (!owner) return { role: 'guest', code };  // khách: chỉ được ghi nhận, KHÔNG cấp phiên xem dữ liệu
    limiter.reset(req);
    return { role: 'owner', expiresAt: session.start(req, res).exp };
  }, { auth: false }),

  logout: route(['POST'], async (req, res) => {
    session.end(req, res);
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
