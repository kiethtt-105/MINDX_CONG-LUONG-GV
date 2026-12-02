const crypto = require('crypto');

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const bad = msg => new HttpError(400, 'BAD_REQUEST', msg);

const COOKIE_NAME = 'gv_session';
const CFG_KEYS = ['maLms', 'hoTen', 'username', 'emailMindx', 'emailCaNhan', 'chiNhanh', 'khoi', 'viTri', 'ngayVao', 'maHr', 'rank', 'rankHistory'];
const DEFAULTS = { SESSION_DAYS: 30, LOGIN_MAX_FAILS: 5, LOGIN_WINDOW_MIN: 15, MAX_BATCH: 200 };

const cfgBox = { at: 0, v: {} };
const cfg = k => {
  const x = Number(cfgBox.v[k]);
  return x > 0 ? x : DEFAULTS[k];
};
const cfgBool = (k, d) => {
  const v = String(cfgBox.v[k] == null ? '' : cfgBox.v[k]).trim().toLowerCase();
  return v ? v === 'true' : d;
};
const sessionMs = () => cfg('SESSION_DAYS') * 86400000;

async function loadCfg() {
  if (Date.now() - cfgBox.at < 300000) return;
  cfgBox.at = Date.now();
  let timer;
  try {
    const v = await Promise.race([
      gas('env'),
      new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), 4000); })
    ]);
    if (v && typeof v === 'object') cfgBox.v = v;
  } catch {
    cfgBox.at = Date.now() - 240000;
  } finally {
    clearTimeout(timer);
  }
}

function getEnv() {
  const { GAS_URL, GAS_TOKEN, SESSION_SECRET, PASSWORD_PEPPER, REGISTER_INVITE } = process.env;
  if (!GAS_URL || !GAS_TOKEN || !SESSION_SECRET || !PASSWORD_PEPPER) {
    throw new HttpError(500, 'MISSING_ENV', 'Thiếu biến môi trường (GAS_URL, GAS_TOKEN, SESSION_SECRET, PASSWORD_PEPPER)');
  }
  return { GAS_URL, GAS_TOKEN, SESSION_SECRET, PASSWORD_PEPPER, REGISTER_INVITE: REGISTER_INVITE || '' };
}

const hmac = data => crypto.createHmac('sha256', getEnv().SESSION_SECRET).update(data).digest('base64url');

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
  if (!p || !p.sid || !p.uid || !p.exp || p.exp <= Date.now()) return null;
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
  const parts = [`${COOKIE_NAME}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Strict'];
  if (maxAgeSec !== null) parts.push(`Max-Age=${maxAgeSec}`);
  const https = String(req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https';
  if (https || process.env.NODE_ENV === 'production') parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

const fresh = (sid, uid, now = Date.now()) => ({ sid, uid, exp: now + sessionMs() });

const session = {
  async start(req, res, uid) {
    const s = fresh(crypto.randomBytes(16).toString('hex'), uid);
    writeCookie(req, res, sign(s), Math.floor(sessionMs() / 1000));
    return s;
  },
  require(req, res) {
    const p = verify(readCookie(req));
    if (!p) throw new HttpError(401, 'SESSION_EXPIRED', 'Phiên đăng nhập đã hết hạn');
    const next = fresh(p.sid, p.uid);
    if (res) writeCookie(req, res, sign(next), Math.floor(sessionMs() / 1000));
    return next;
  },
  async end(req, res) {
    writeCookie(req, res, '', 0);
  }
};

const keyOf = req => String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || 'unknown').split(',')[0].trim();

function makeLimiter() {
  const hits = new Map();
  const max = () => cfg('LOGIN_MAX_FAILS');
  const win = () => cfg('LOGIN_WINDOW_MIN') * 60000;
  return {
    check(req) {
      const h = hits.get(keyOf(req));
      if (h && h.n >= max() && Date.now() - h.first < win()) {
        const mins = Math.ceil((win() - (Date.now() - h.first)) / 60000);
        throw new HttpError(429, 'TOO_MANY_ATTEMPTS', `Nhập sai quá nhiều lần, thử lại sau ${mins} phút`);
      }
    },
    fail(req) {
      const k = keyOf(req);
      const now = Date.now();
      const h = hits.get(k);
      if (!h || now - h.first >= win()) hits.set(k, { n: 1, first: now });
      else h.n++;
      if (hits.size > 500) for (const [kk, v] of hits) if (now - v.first >= win()) hits.delete(kk);
    },
    reset: req => hits.delete(keyOf(req))
  };
}

const limiter = makeLimiter();
const regLimiter = makeLimiter();

const pepper = pw => crypto.createHmac('sha256', getEnv().PASSWORD_PEPPER).update(String(pw)).digest();
const scrypt = (buf, salt) => new Promise((resolve, reject) => {
  crypto.scrypt(buf, salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? reject(e) : resolve(k)));
});
const DUMMY_SALT = Buffer.alloc(16);

async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pepper(pw), salt);
  return 'scrypt$' + salt.toString('base64url') + '$' + key.toString('base64url');
}

async function checkPassword(pw, stored) {
  const [alg, s, k] = String(stored || '').split('$');
  if (alg !== 'scrypt' || !s || !k) {
    await scrypt(pepper(pw), DUMMY_SALT);
    return false;
  }
  const key = await scrypt(pepper(pw), Buffer.from(s, 'base64url'));
  const want = Buffer.from(k, 'base64url');
  return key.length === want.length && crypto.timingSafeEqual(key, want);
}

function readBody(req) {
  const b = req.body;
  if (!b) return {};
  if (typeof b === 'string') {
    try {
      return JSON.parse(b);
    } catch {
      throw new HttpError(400, 'BAD_JSON', 'JSON không hợp lệ');
    }
  }
  return b;
}

function route(methods, handler, opts = {}) {
  const needAuth = opts.auth !== false;
  return async (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (!methods.includes(req.method)) {
        res.setHeader('Allow', methods.join(', '));
        throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Phương thức không được hỗ trợ');
      }
      await loadCfg();
      if (needAuth) req.session = session.require(req, res);
      const data = await handler(req, res);
      res.status(200).json({ ok: true, data });
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500) console.error(e);
      res.status(status).json({
        ok: false,
        code: e.code || 'INTERNAL',
        error: e.status ? e.message : 'Lỗi máy chủ'
      });
    }
  };
}

async function gasOnce(action, payload, uid) {
  const { GAS_URL, GAS_TOKEN } = getEnv();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  let text;
  try {
    const r = await fetch(GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...payload, action, token: GAS_TOKEN, uid: uid || '' }),
      redirect: 'follow',
      signal: ctrl.signal
    });
    text = await r.text();
  } catch (e) {
    throw new HttpError(502, 'GAS_UNREACHABLE', e.name === 'AbortError' ? 'Apps Script phản hồi quá chậm' : 'Không gọi được Apps Script');
  } finally {
    clearTimeout(timer);
  }

  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new HttpError(502, 'GAS_BAD_RESPONSE', 'Apps Script trả về dữ liệu không hợp lệ (kiểm tra lại deploy / quyền truy cập)');
  }
  if (!json.ok) {
    if (json.code === 'BAD_REQUEST') throw new HttpError(400, 'BAD_REQUEST', json.error || 'Dữ liệu không hợp lệ');
    if (json.code === 'EXISTS') throw new HttpError(409, 'EXISTS', json.error || 'Đã tồn tại');
    if (json.code === 'BUSY') throw new HttpError(503, 'BUSY', json.error || 'Hệ thống đang bận, thử lại sau giây lát');
    throw new HttpError(502, 'GAS_ERROR', json.error || 'Lỗi Apps Script');
  }
  return json.data;
}

async function gas(action, payload = {}, uid = '') {
  for (let i = 0; ; i++) {
    try {
      return await gasOnce(action, payload, uid);
    } catch (e) {
      if (e.code !== 'BUSY' || i >= 2) throw e;
      await new Promise(r => setTimeout(r, 300 + Math.random() * 700));
    }
  }
}

const str = (v, max = 300) => String(v == null ? '' : v).trim().slice(0, max);
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
const HHMM = /^\d{2}:\d{2}$/;
const CFG_MAX = { rankHistory: 4000 };

function parseYear(v) {
  const y = String(v || '').trim();
  return /^\d{4}$/.test(y) ? y : '';
}

function cleanRow(r) {
  if (!r || typeof r !== 'object') throw bad('Thiếu dữ liệu ca');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str(r.date))) throw bad('Ngày không hợp lệ');
  if (!str(r.type)) throw bad('Thiếu loại trực');
  const start = str(r.start, 5);
  const end = str(r.end, 5);
  const cancel = /^fixed$/i.test(str(r.type)) && (r.cancel === true || String(r.cancel).toLowerCase() === 'true');
  return {
    id: str(r.id, 40),
    base: str(r.updatedAt || r.base, 40),
    date: str(r.date),
    type: str(r.type, 40),
    bu: str(r.bu, 40),
    shift: str(r.shift, 60),
    start: HHMM.test(start) ? start : '',
    end: HHMM.test(end) ? end : '',
    salary: Math.max(0, num(r.salary)),
    link: str(r.link, 500),
    classCode: str(r.classCode, 40),
    pct: r.pct === '' || r.pct == null ? '' : num(r.pct),
    note: str(r.note, 1000),
    students: cancel ? 0 : Math.min(50, Math.max(0, Math.floor(num(r.students)))),
    cancel,
    check: r.check === true
  };
}

const asList = (v, what) => {
  const max = cfg('MAX_BATCH');
  if (!Array.isArray(v) || !v.length) throw bad('Thiếu ' + what);
  if (v.length > max) throw bad(`Tối đa ${max} ca mỗi lần`);
  return v;
};

const cleanRows = v => asList(v, 'dữ liệu ca').map(cleanRow);

const cleanIds = v => {
  const ids = [...new Set(asList(v, 'id ca').map(x => str(x, 40)).filter(Boolean))];
  if (!ids.length) throw bad('Thiếu id ca');
  return ids;
};

const KEY_ID = /^[a-z]{2,20}$/i;

function cleanKeys(v) {
  return asList(v, 'phím tắt').map(x => {
    if (!x || typeof x !== 'object' || !KEY_ID.test(str(x.id, 20))) throw bad('Phím tắt không hợp lệ');
    return { id: str(x.id, 20), label: str(x.label, 60), key: str(x.key, 20) };
  });
}

function cleanConfig(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw bad('Thiếu dữ liệu hồ sơ');
  const out = {};
  CFG_KEYS.forEach(k => {
    if (k in c) out[k] = str(c[k], CFG_MAX[k] || 200);
  });
  return out;
}

module.exports = {
  str, HttpError, getEnv, session, limiter, regLimiter, route, readBody, gas,
  cfg, cfgBool, loadCfg, hashPassword, checkPassword,
  parseYear, cleanRows, cleanIds, cleanKeys, cleanConfig
};
