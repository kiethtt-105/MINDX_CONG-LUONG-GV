const { route } = require('../_lib/http');

// GET /api/auth/session — kiểm tra phiên + gia hạn 12h (route() đã tự gia hạn)
module.exports = route(['GET'], async req => ({ expiresAt: req.session.exp }));
