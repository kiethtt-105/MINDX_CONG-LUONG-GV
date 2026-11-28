const { route, readBody } = require('./_lib/http');
const { HttpError } = require('./_lib/errors');
const { gas } = require('./_lib/gas');
const { parseYear, cleanRow, str } = require('./_lib/validate');

// GET    /api/shifts?year=2026   → danh sách ca
// POST   /api/shifts  { row }    → thêm / sửa ca (có row.id = sửa)
// DELETE /api/shifts?id=xxxx     → xóa ca
module.exports = route(['GET', 'POST', 'DELETE'], async req => {
  if (req.method === 'GET') return gas('list', { year: parseYear(req.query.year) });
  if (req.method === 'POST') return gas('upsert', { row: cleanRow(readBody(req).row) });

  const id = str(req.query.id, 40);
  if (!id) throw new HttpError(400, 'BAD_REQUEST', 'Thiếu id');
  return gas('remove', { id });
});
