const { route, readBody } = require('./_lib/http');
const { HttpError } = require('./_lib/errors');
const { gas } = require('./_lib/gas');
const { parseYear, cleanRows, cleanIds, cleanConfig } = require('./_lib/validate');

// POST /api/data  { action, ...params }  — MỘT endpoint cho mọi dữ liệu (đăng nhập vẫn ở /api/auth/*)
//   bootstrap   { year }      → { rows, ranks, cfg, bus, shifts }
//   catalog                   → { ranks, bus, shifts }
//   list        { year }      → rows của năm
//   save        { rows: [] }  → thêm / sửa 1 hay nhiều ca (row có id = sửa, không id = thêm)
//   remove      { ids: [] }   → xóa 1 hay nhiều ca
//   getProfile                → cấu hình hồ sơ
//   saveProfile { config }    → lưu hồ sơ
const ACTIONS = {
  bootstrap: b => gas('bootstrap', { year: parseYear(b.year) }),
  catalog: () => gas('catalog'),
  list: b => gas('list', { year: parseYear(b.year) }),
  save: b => gas('save', { rows: cleanRows(b.rows) }),
  remove: b => gas('remove', { ids: cleanIds(b.ids) }),
  getProfile: () => gas('getConfig'),
  saveProfile: b => gas('saveConfig', { config: cleanConfig(b.config) })
};

module.exports = route(['POST'], req => {
  const { action, ...body } = readBody(req);
  const fn = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
  if (!fn) throw new HttpError(400, 'BAD_ACTION', 'Action không hợp lệ');
  return fn(body);
});
