const { route, readBody } = require('./_lib/http');
const { gas } = require('./_lib/gas');
const { cleanConfig } = require('./_lib/validate');

// GET /api/profile            → cấu hình hồ sơ
// PUT /api/profile { config } → lưu hồ sơ
module.exports = route(['GET', 'PUT'], async req => {
  if (req.method === 'GET') return gas('getConfig');
  return gas('saveConfig', { config: cleanConfig(readBody(req).config) });
});
