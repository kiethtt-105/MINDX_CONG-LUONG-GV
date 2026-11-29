const crypto = require('crypto');
const { HttpError, getEnv, session, limiter, route, readBody } = require('./_lib');

// /api/auth?action=login|logout|session
const sha = s => crypto.createHash('sha256').update(String(s)).digest();

const ACTIONS = {
  login: route(['POST'], async (req, res) => {
    limiter.check(req);
    const { APP_PIN } = getEnv();
    const pin = readBody(req).pin;
    if (!pin || !crypto.timingSafeEqual(sha(pin), sha(APP_PIN))) {
      limiter.fail(req);
      throw new HttpError(401, 'BAD_PIN', 'Sai mã PIN');
    }
    limiter.reset(req);
    return { expiresAt: session.start(req, res).exp };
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
