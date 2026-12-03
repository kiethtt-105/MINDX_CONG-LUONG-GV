const { route, readBody, HttpError, parseYear, cleanRows, cleanIds, cleanConfig, touchSeen } = require('./_lib');
const sb = require('./_sb');

// Chặn tài khoản đã bị khóa dù cookie còn hạn. Cache 60s trong RAM.
const statBox = new Map();
async function assertActive(uid) {
  const h = statBox.get(uid);
  if (h && Date.now() - h.at < 60000) {
    if (!h.ok) throw new HttpError(401, 'SESSION_EXPIRED', 'Tài khoản không còn hoạt động');
    return;
  }
  const a = await sb.accInfo(uid);
  const ok = a.found && a.status === 'ACTIVE';
  if (statBox.size > 500) statBox.clear();
  statBox.set(uid, { at: Date.now(), ok });
  if (!ok) throw new HttpError(401, 'SESSION_EXPIRED', 'Tài khoản không còn hoạt động');
}

// Toàn bộ dữ liệu nằm ở Supabase. uid lấy từ phiên đăng nhập, không bao giờ từ body.
const ACTIONS = {
  bootstrap: async (b, uid) => {
    const [rows, cat, prof] = await Promise.all([
      sb.sbList(uid, parseYear(b.year)),
      sb.catalog(true),
      sb.profileGet(uid)
    ]);
    return { ranks: cat.ranks, rankVersions: cat.rankVersions, bus: cat.bus, shifts: cat.shifts, types: cat.types, cfg: prof.config, keys: prof.keys, rows, uid };
  },
  catalog: () => sb.catalog(true),
  list: (b, uid) => sb.sbList(uid, parseYear(b.year)),
  save: async (b, uid) => {
    const rows = cleanRows(b.rows);
    return sb.sbSave(uid, rows, sb.catalogSets(await sb.catalog()));
  },
  remove: (b, uid) => sb.sbRemove(uid, cleanIds(b.ids)),
  trash: (b, uid) => sb.sbTrash(uid),
  restore: (b, uid) => sb.sbRestore(uid, cleanIds(b.ids)),
  getProfile: async (b, uid) => (await sb.profileGet(uid)).config,   // client đọc phẳng: p.rankHistory
  saveProfile: (b, uid) => sb.profileSave(uid, cleanConfig(b.config))
};

module.exports = route(['POST'], async req => {
  const b = readBody(req);
  const fn = Object.hasOwn(ACTIONS, b.action) ? ACTIONS[b.action] : null;
  if (!fn) throw new HttpError(400, 'UNKNOWN_ACTION', 'Hành động không hợp lệ');
  await assertActive(req.session.uid);
  await touchSeen(req.session.uid);
  return fn(b, req.session.uid);
});
