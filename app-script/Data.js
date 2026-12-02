const { gas, route, readBody, HttpError, parseYear, cleanRows, cleanIds, cleanKeys, cleanConfig } = require('./_lib');

const ACTIONS = {
  bootstrap: (b, sid) => gas('bootstrap', { year: parseYear(b.year) }, sid),
  catalog: (b, sid) => gas('catalog', {}, sid),
  list: (b, sid) => gas('list', { year: parseYear(b.year) }, sid),
  save: (b, sid) => gas('save', { rows: cleanRows(b.rows) }, sid),
  remove: (b, sid) => gas('remove', { ids: cleanIds(b.ids) }, sid),
  trash: (b, sid) => gas('trash', {}, sid),
  restore: (b, sid) => gas('restore', { ids: cleanIds(b.ids) }, sid),
  getProfile: (b, sid) => gas('getConfig', {}, sid),
  saveProfile: (b, sid) => gas('saveConfig', { config: cleanConfig(b.config) }, sid),
  saveKeys: (b, sid) => gas('saveKeys', { keys: cleanKeys(b.keys) }, sid)
};

module.exports = route(['POST'], async req => {
  const b = readBody(req);
  const fn = Object.hasOwn(ACTIONS, b.action) ? ACTIONS[b.action] : null;
  if (!fn) throw new HttpError(400, 'UNKNOWN_ACTION', 'Hành động không hợp lệ');
  return fn(b, req.session.sid);
});