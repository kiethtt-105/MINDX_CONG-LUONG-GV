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
const CFG_MAX = { rankHistory: 4000 };
const REQUIRE_BASE = false;

const DEFAULTS = {
  REGISTER_ENABLED: true,
  SESSION_DAYS: 30,
  LOGIN_MAX_FAILS: 5,
  LOGIN_WINDOW_MIN: 15,
  MAX_BATCH: 200,
  TRASH_DAYS: 30,
  ACCOUNT_TRASH_DAYS: 30,
  LOG_DAYS: 180
};
const cfg = { ...DEFAULTS };
let cfgAt = 0;

function applySettings(rows) {
  const m = {};
  rows.forEach(r => { m[r.key] = String(r.value == null ? '' : r.value).trim(); });
  const n = k => {
    const v = Math.floor(Number(m[k]));
    return v > 0 ? v : DEFAULTS[k];
  };
  cfg.REGISTER_ENABLED = m.REGISTER_ENABLED ? m.REGISTER_ENABLED.toUpperCase() !== 'FALSE' : DEFAULTS.REGISTER_ENABLED;
  ['SESSION_DAYS', 'LOGIN_MAX_FAILS', 'LOGIN_WINDOW_MIN', 'MAX_BATCH', 'TRASH_DAYS', 'ACCOUNT_TRASH_DAYS', 'LOG_DAYS'].forEach(k => { cfg[k] = n(k); });
}

let cfgOk = false, cfgJob = null, cfgSeq = 0, cfgApplied = 0;
// true khi đã đọc được app_settings ít nhất một lần; chưa đọc được thì cfg chỉ là giá trị mặc định
const settingsReady = () => cfgOk;

function loadSettings(force) {
  if (!force) {
    if (cfgOk && Date.now() - cfgAt < 30000) return Promise.resolve(cfg);
    if (cfgJob) return cfgJob;   // các request đến cùng lúc chờ chung một lần tải
  }
  const seq = ++cfgSeq;
  const job = (async () => {
    try {
      const rows = await sb('GET', 'app_settings?select=key,value');
      if (seq > cfgApplied) {
        applySettings(rows);
        cfgApplied = seq;
        cfgAt = Date.now();
        cfgOk = true;
      }
    } catch (e) {
      console.error('[settings]', e.detail || e.message);
    }
    return cfg;
  })().finally(() => { if (cfgJob === job) cfgJob = null; });
  cfgJob = job;
  return job;
}

const sessionMs = () => cfg.SESSION_DAYS * 86400000;

function getEnv() {
  const { SESSION_SECRET, PASSWORD_PEPPER } = process.env;
  if (!SESSION_SECRET || !PASSWORD_PEPPER) {
    throw new HttpError(500, 'MISSING_ENV', 'Thiếu biến môi trường (SESSION_SECRET, PASSWORD_PEPPER)');
  }
  return { SESSION_SECRET, PASSWORD_PEPPER };
}

function conf() {
  const url = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!/^https:\/\/[a-z0-9]{10,40}\.supabase\.co$/.test(url) || !key) {
    throw new HttpError(500, 'MISSING_ENV', 'Thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY');
  }
  return { url, key };
}

async function sb(method, path, opts = {}) {
  const { url, key } = conf();
  const headers = { apikey: key };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const pref = [opts.prefer, opts.count ? 'count=exact' : ''].filter(Boolean).join(',');
  if (pref) headers.Prefer = pref;
  let r;
  try {
    r = await fetch(url + '/rest/v1/' + path, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: AbortSignal.timeout(8000)
    });
  } catch (e) {
    throw new HttpError(502, 'SUPABASE_UNREACHABLE', e && e.name === 'TimeoutError' ? 'Supabase phản hồi quá chậm' : 'Không gọi được Supabase');
  }
  const text = await r.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch {}
  if (!r.ok) {
    const e = new HttpError(502, 'SUPABASE_ERROR', 'Lỗi Supabase');
    e.pg = json && json.code ? String(json.code) : '';
    e.detail = json && json.message ? String(json.message) : text.slice(0, 200);
    // lỗi dữ liệu / ràng buộc (SQLSTATE 22xxx, 23xxx): gửi lại cũng vẫn lỗi, không trả 502
    if (/^2[23]/.test(e.pg)) { e.status = 400; e.code = 'BAD_DATA'; e.message = 'Dữ liệu không được cơ sở dữ liệu chấp nhận'; console.error('[db]', e.pg, e.detail); }
    throw e;
  }
  if (opts.count && Array.isArray(json)) {
    const m = /\/(\d+)$/.exec(r.headers.get('content-range') || '');
    json.total = m ? Number(m[1]) : json.length;
  }
  return json;
}

async function getAll(path) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const page = await sb('GET', path + '&limit=1000&offset=' + from);
    out.push(...page);
    if (page.length < 1000) return out;
  }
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

// iat = lúc đăng nhập, giữ nguyên khi gia hạn trượt (dùng để so với mốc "đăng xuất mọi thiết bị").
const fresh = (sid, uid, iat, now = Date.now()) => ({ sid, uid, iat, exp: now + sessionMs() });
const sessions = require('./_sessreg')({ sb, sessionMs, HttpError });

const session = {
  async start(req, res, uid) {
    const s = fresh(crypto.randomBytes(16).toString('hex'), uid, Date.now());
    await sessions.add(req, s);
    writeCookie(req, res, sign(s), Math.floor(sessionMs() / 1000));
    return s;
  },
  async require(req, res) {
    const p = verify(readCookie(req));
    if (!p) throw new HttpError(401, 'SESSION_EXPIRED', 'Phiên đăng nhập đã hết hạn');
    await sessions.check(req, p);
    const next = fresh(p.sid, p.uid, p.iat || 0);
    if (res) writeCookie(req, res, sign(next), Math.floor(sessionMs() / 1000));
    return next;
  },
  async end(req, res) {
    const p = verify(readCookie(req));
    if (p) await sessions.close(req, p);
    writeCookie(req, res, '', 0);
  }
};

const keyOf = req => String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || 'unknown').split(',')[0].trim();

function makeLimiter() {
  const hits = new Map();
  const max = () => cfg.LOGIN_MAX_FAILS;
  const win = () => cfg.LOGIN_WINDOW_MIN * 60000;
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
      await loadSettings();
      if (needAuth) req.session = await session.require(req, res);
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

// Ghi 1 dòng vào visit_log (đăng nhập / sai mật khẩu...). Lỗi chỉ in ra console, không làm hỏng đăng nhập.
function logVisit(req, uid, result) {
  const h = (req && req.headers) || {};
  const dec = v => { try { return decodeURIComponent(v); } catch { return v; } };
  const geo = [h['x-vercel-ip-city'], h['x-vercel-ip-country-region'], h['x-vercel-ip-country']].filter(Boolean).map(dec).join(', ').slice(0, 120);
  return sb('POST', 'visit_log', {
    body: { at: new Date().toISOString(), user_id: String(uid || '').trim().toLowerCase().slice(0, 40), result, geo, ua: String(h['user-agent'] || '').slice(0, 200) },
    prefer: 'return=minimal'
  }).catch(e => console.error('[visit_log]', e.detail || e.message));
}

// Cập nhật accounts.last_seen_at (tối đa 1 lần / 10 phút / người trên mỗi instance). Chưa có cột thì tạm dừng 1 giờ.
const seenAt = new Map();
let seenOffUntil = 0;
async function touchSeen(uid) {
  const now = Date.now();
  if (now < seenOffUntil) return;
  const last = seenAt.get(uid);
  if (last && now - last < 600000) return;
  if (seenAt.size > 500) seenAt.clear();
  seenAt.set(uid, now);
  try {
    await sb('PATCH', 'accounts?user_id=eq.' + encodeURIComponent(uid), { body: { last_seen_at: new Date(now).toISOString() }, prefer: 'return=minimal' });
  } catch (e) {
    seenOffUntil = now + 3600000;
    console.error('[last_seen_at]', e.detail || e.message);
  }
}

const str = (v, max = 300) => String(v == null ? '' : v).trim().slice(0, max);
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
const HHMM = /^\d{2}:\d{2}$/;
const isFixed = t => /fixed|cố định/i.test(String(t == null ? '' : t).normalize('NFC'));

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
  const cancel = isFixed(r.type) && (r.cancel === true || String(r.cancel).toLowerCase() === 'true');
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
    checkouts: Array.isArray(r.checkouts) ? r.checkouts.slice(0, 50) : [],
    cancel,
    check: r.check === true
  };
}

const asList = (v, what) => {
  if (!Array.isArray(v) || !v.length) throw bad('Thiếu ' + what);
  if (v.length > cfg.MAX_BATCH) throw bad(`Tối đa ${cfg.MAX_BATCH} ca mỗi lần`);
  return v;
};

const cleanRows = v => asList(v, 'dữ liệu ca').map(cleanRow);

const cleanIds = v => {
  const ids = [...new Set(asList(v, 'id ca').map(x => str(x, 40)).filter(Boolean))];
  if (!ids.length) throw bad('Thiếu id ca');
  return ids;
};

function cleanConfig(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw bad('Thiếu dữ liệu hồ sơ');
  const out = {};
  CFG_KEYS.forEach(k => {
    if (k in c) out[k] = str(c[k], CFG_MAX[k] || 200);
  });
  return out;
}

module.exports = {
  str, HttpError, getEnv, session, sessions, limiter, regLimiter, route, readBody, sb, getAll,
  cfg, loadSettings, settingsReady, REQUIRE_BASE, hashPassword, checkPassword, logVisit, touchSeen,
  parseYear, cleanRows, cleanIds, cleanConfig
};