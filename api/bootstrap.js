const { route } = require('./_lib/http');
const { gas } = require('./_lib/gas');
const { parseYear } = require('./_lib/validate');

// GET /api/bootstrap?year=2026 → { rows, ranks, cfg, bus, shifts } (1 lần gọi Apps Script thay vì 5)
module.exports = route(['GET'], req => gas('bootstrap', { year: parseYear(req.query.year) }));
