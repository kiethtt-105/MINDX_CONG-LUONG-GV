const { route, readBody } = require('../_lib/http');
const { gas } = require('../_lib/gas');
const { cleanIds } = require('../_lib/validate');

module.exports = route(['POST'], async req => {
  const b = readBody(req);
  return gas('check', { ids: cleanIds(b.ids), value: b.value !== false });
});
