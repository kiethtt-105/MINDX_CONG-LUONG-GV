const { gas, route, readBody, HttpError, parseYear, cleanRows, cleanIds, cleanKeys, cleanConfig } = require('./_lib');
const sb = require('./_sb');

// Danh mục (RANK_LUONG) đọc từ Apps Script, giữ trong RAM 60s để không gọi GAS ở mỗi lần lưu.
let catBox = { at: 0, v: null };
async function catalog(fresh) {
  if (!fresh && catBox.v && Date.now() - catBox.at < 60000) return catBox.v;
  try {
    const v = await gas('catalog');
    catBox = { at: Date.now(), v };
    return v;
  } catch (e) {
    if (catBox.v) return catBox.v;
    throw e;
  }
}

// Ca trực: Supabase. Hồ sơ, phím tắt, danh mục lương: Apps Script. uid lấy từ phiên đăng nhập.
const ACTIONS = {
  bootstrap: async (b, uid) => {
    const [rows, meta] = await Promise.all([
      sb.sbList(uid, parseYear(b.year)),
      gas('bootstrap', { noRows: true }, uid)
    ]);
    catBox = { at: Date.now(), v: { ranks: meta.ranks, bus: meta.bus, shifts: meta.shifts } };
    return { ...meta, rows, uid };
  },
  catalog: () => catalog(true),
  list: (b, uid) => sb.sbList(uid, parseYear(b.year)),
  save: async (b, uid) => {
    const rows = cleanRows(b.rows);
    const [sets] = await Promise.all([
      catalog().then(sb.catalogSets),
      sb.ensureAccount(uid, () => gas('acc', { user: uid }))
    ]);
    return sb.sbSave(uid, rows, sets);
  },
  remove: (b, uid) => sb.sbRemove(uid, cleanIds(b.ids)),
  trash: (b, uid) => sb.sbTrash(uid),
  restore: (b, uid) => sb.sbRestore(uid, cleanIds(b.ids)),
  getProfile: (b, uid) => gas('getConfig', {}, uid),
  saveProfile: (b, uid) => gas('saveConfig', { config: cleanConfig(b.config) }, uid),
  saveKeys: (b, uid) => gas('saveKeys', { keys: cleanKeys(b.keys) }, uid)
};

module.exports = route(['POST'], async req => {
  const b = readBody(req);
  const fn = Object.hasOwn(ACTIONS, b.action) ? ACTIONS[b.action] : null;
  if (!fn) throw new HttpError(400, 'UNKNOWN_ACTION', 'Hành động không hợp lệ');
  return fn(b, req.session.uid);
});