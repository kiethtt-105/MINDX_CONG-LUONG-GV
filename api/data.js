const { HttpError, route, readBody, gas, parseYear, cleanRows, cleanIds, cleanConfig } = require('./_lib');

/* Mọi action đều gửi kèm sid của phiên hiện tại để Apps Script kiểm tra "1 phiên duy nhất" */
const ACTIONS = {
  bootstrap: (b, sid) => gas('bootstrap', { year: parseYear(b.year) }, sid),
  catalog: (b, sid) => gas('catalog', {}, sid),
  list: (b, sid) => gas('list', { year: parseYear(b.year) }, sid),
  save: (b, sid) => gas('save', { rows: cleanRows(b.rows) }, sid),
  remove: (b, sid) => gas('remove', { ids: cleanIds(b.ids) }, sid),
  getProfile: (b, sid) => gas('getConfig', {}, sid),
  saveProfile: (b, sid) => gas('saveConfig', { config: cleanConfig(b.config) }, sid)
};

module.exports = route(['POST'], req => {
  const { action, ...body } = readBody(req);
  const fn = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
  if (!fn) throw new HttpError(400, 'BAD_ACTION', 'Action không hợp lệ');
  return fn(body, req.session.sid);
});
