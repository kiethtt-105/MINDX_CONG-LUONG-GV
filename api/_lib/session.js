const crypto = require('crypto');
const { HttpError } = require('./errors');
const { COOKIE_NAME, SESSION_TTL_MS, SESSION_MAX_MS, getSecret } = require('./config');

const hmac = data => crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return body + '.' + hmac(body);
}

function verify(token) {
  if (!token || typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(hmac(body));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let p;
  try {
    p = JSON.parse(Buffer.from(body, 'base64url').toString());
  } catch {
    return null;
  }
  if (!p || !p.iat || !p.exp) return null;
  const now = Date.now();
  if (p.exp <= now || p.iat + SESSION_MAX_MS <= now) return null;
  return p;
}

function readCookie(req) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE_NAME) return part.slice(i + 1).trim();
  }
  return '';
}

function writeCookie(req, res, token, maxAgeSec) {
  const parts = [`${COOKIE_NAME}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAgeSec}`];
  const https = String(req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https';
  if (https || process.env.NODE_ENV === 'production') parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function issue(req, res, iat) {
  const now = Date.now();
  const s = { iat, exp: Math.min(now + SESSION_TTL_MS, iat + SESSION_MAX_MS) };
  writeCookie(req, res, sign(s), Math.max(1, Math.floor((s.exp - now) / 1000)));
  return s;
}

/** Đăng nhập thành công → tạo phiên mới 12h */
const start = (req, res) => issue(req, res, Date.now());

/** Kiểm tra cookie; hợp lệ thì gia hạn thêm 12h (sliding). Sai/hết hạn → 401 */
function require_(req, res) {
  const p = verify(readCookie(req));
  if (!p) {
    throw new HttpError(401, 'SESSION_EXPIRED', 'Phiên đăng nhập đã hết hạn');
  }
  return issue(req, res, p.iat);
}

function end(req, res) {
  writeCookie(req, res, '', 0);
}

module.exports = { start, require: require_, end, verify, sign };
