const { route } = require('./_lib/http');
const { gas } = require('./_lib/gas');

// GET /api/catalog → { ranks, bus, shifts }  (nút "Tải lại Rank & Cơ sở")
module.exports = route(['GET'], () => gas('catalog'));
