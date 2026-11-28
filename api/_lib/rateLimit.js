const { HttpError } = require('./errors');

// Chống dò PIN (best-effort: bộ nhớ của từng serverless instance)
const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const hits = new Map();

const keyOf = req => String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || 'unknown').split(',')[0].trim();

function check(req) {
  const h = hits.get(keyOf(req));
  if (h && h.n >= MAX_FAILS && Date.now() - h.first < WINDOW_MS) {
    const mins = Math.ceil((WINDOW_MS - (Date.now() - h.first)) / 60000);
    throw new HttpError(429, 'TOO_MANY_ATTEMPTS', `Nhập sai quá nhiều lần, thử lại sau ${mins} phút`);
  }
}

function fail(req) {
  const k = keyOf(req);
  const now = Date.now();
  const h = hits.get(k);
  if (!h || now - h.first >= WINDOW_MS) hits.set(k, { n: 1, first: now });
  else h.n++;
  if (hits.size > 500) for (const [kk, v] of hits) if (now - v.first >= WINDOW_MS) hits.delete(kk);
}

const reset = req => hits.delete(keyOf(req));

module.exports = { check, fail, reset };
