const { HttpError } = require('./errors');
const session = require('./session');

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

/**
 * Bọc 1 endpoint: kiểm tra method, kiểm tra phiên (+ gia hạn 12h), bắt lỗi, trả JSON thống nhất
 *   thành công: { ok:true, data }
 *   lỗi:        { ok:false, code, error }
 */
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

module.exports = { route, readBody };
