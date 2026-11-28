const crypto = require('crypto');
const { route, readBody } = require('../_lib/http');
const { HttpError } = require('../_lib/errors');
const { getEnv } = require('../_lib/config');
const session = require('../_lib/session');
const limiter = require('../_lib/rateLimit');

const sha = s => crypto.createHash('sha256').update(String(s)).digest();

// POST /api/auth/login  { pin }
module.exports = route(['POST'], async (req, res) => {
  limiter.check(req);
  const { APP_PIN } = getEnv();
  const pin = readBody(req).pin;

  if (!pin || !crypto.timingSafeEqual(sha(pin), sha(APP_PIN))) {
    limiter.fail(req);
    throw new HttpError(401, 'BAD_PIN', 'Sai mã PIN');
  }
  limiter.reset(req);
  const s = session.start(req, res);
  return { expiresAt: s.exp };
}, { auth: false });
