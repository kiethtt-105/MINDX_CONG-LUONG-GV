// Sổ phiên đăng nhập: thu hồi từng phiên hoặc toàn bộ thiết bị. Cookie vẫn là token ký HMAC,
// bảng user_sessions + cột accounts.sessions_valid_after quyết định token còn được chấp nhận không.
const q = encodeURIComponent;
const CACHE_MS = 30000;     // thiết bị bị thu hồi mất quyền sau tối đa 30 giây (cache theo từng instance)
const TOUCH_MS = 600000;
const missing = e => !!e && (['42703', '42P01', 'PGRST204', 'PGRST205'].includes(e.pg) || /does not exist|Could not find/i.test(e.detail || ''));

module.exports = ({ sb, sessionMs, HttpError }) => {
  const cache = new Map();   // sid -> { at, uid }
  const seen = new Map();    // sid -> lần cuối ghi last_seen_at
  const gone = () => new HttpError(401, 'SESSION_EXPIRED', 'Phiên đăng nhập đã bị thu hồi');
  const needMigrate = () => new HttpError(400, 'BAD_REQUEST', 'Chưa tạo bảng phiên: hãy chạy migrate_features.sql trên Supabase');
  const soft = async fn => { try { return await fn(); } catch (e) { if (missing(e)) return null; throw e; } };

  const meta = req => {
    const h = (req && req.headers) || {};
    const dec = v => { try { return decodeURIComponent(v); } catch { return v; } };
    return {
      ua: String(h['user-agent'] || '').slice(0, 200),
      geo: [h['x-vercel-ip-city'], h['x-vercel-ip-country-region'], h['x-vercel-ip-country']].filter(Boolean).map(dec).join(', ').slice(0, 120)
    };
  };
  const row = (req, p, now) => ({
    sid: p.sid, user_id: p.uid, ...meta(req),
    started_at: new Date(p.iat || now).toISOString(),
    last_seen_at: new Date(now).toISOString(),
    expires_at: new Date(now + sessionMs()).toISOString()
  });
  // ignore-duplicates: không bao giờ ghi đè dòng đã bị thu hồi
  const insert = (req, p, now) => sb('POST', 'user_sessions?on_conflict=sid', { body: row(req, p, now), prefer: 'resolution=ignore-duplicates,return=minimal' });

  async function add(req, p) {
    seen.set(p.sid, Date.now());
    try { await insert(req, p, Date.now()); }
    catch (e) { if (!missing(e)) console.error('[user_sessions]', e.detail || e.message); }
  }

  async function touch(req, p, exists) {
    const now = Date.now();
    if (now - (seen.get(p.sid) || 0) < TOUCH_MS) return;
    if (seen.size > 1000) seen.clear();
    seen.set(p.sid, now);
    try {
      if (!exists) await insert(req, p, now);
      else await sb('PATCH', 'user_sessions?sid=eq.' + q(p.sid) + '&revoked_at=is.null', {
        body: { last_seen_at: new Date(now).toISOString(), expires_at: new Date(now + sessionMs()).toISOString() }, prefer: 'return=minimal'
      });
    } catch (e) { if (!missing(e)) console.error('[user_sessions]', e.detail || e.message); }
  }

  // Ném 401 nếu phiên đã bị thu hồi. Chưa chạy migrate thì cho qua; lỗi DB khác thì ném ra (không cho qua).
  async function check(req, p) {
    const hit = cache.get(p.sid);
    if (hit && Date.now() - hit.at < CACHE_MS) return;
    const [acc, ses] = await Promise.all([
      soft(() => sb('GET', 'accounts?select=sessions_valid_after,sessions_keep_sid&user_id=eq.' + q(p.uid))),
      soft(() => sb('GET', 'user_sessions?select=revoked_at&sid=eq.' + q(p.sid)))
    ]);
    if (acc) {
      const a = acc[0];
      if (!a) throw gone();
      const cut = a.sessions_valid_after ? Date.parse(a.sessions_valid_after) : 0;
      if (cut && (p.iat || 0) < cut && a.sessions_keep_sid !== p.sid) throw gone();
    }
    if (ses && ses[0] && ses[0].revoked_at) throw gone();
    if (cache.size > 1000) cache.clear();
    cache.set(p.sid, { at: Date.now(), uid: p.uid });
    if (ses) await touch(req, p, !!ses[0]);
  }

  const forget = uid => { for (const [sid, v] of cache) if (v.uid === uid) cache.delete(sid); };

  async function list(uid, currentSid) {
    const acc = await soft(() => sb('GET', 'accounts?select=sessions_valid_after,sessions_keep_sid&user_id=eq.' + q(uid)));
    const rows = await soft(() => sb('GET', 'user_sessions?select=sid,ua,geo,started_at,last_seen_at&user_id=eq.' + q(uid) +
      '&revoked_at=is.null&expires_at=gt.' + q(new Date().toISOString()) + '&order=last_seen_at.desc&limit=100'));
    if (!acc || !rows) throw needMigrate();
    const a = acc[0] || {};
    const cut = a.sessions_valid_after ? Date.parse(a.sessions_valid_after) : 0;
    return rows.filter(r => !cut || Date.parse(r.started_at) >= cut || r.sid === a.sessions_keep_sid)
      .map(r => ({ id: r.sid, ua: r.ua || '', geo: r.geo || '', startedAt: r.started_at, lastSeenAt: r.last_seen_at, current: r.sid === currentSid }));
  }

  async function revokeOne(uid, sid) {
    const got = await soft(() => sb('PATCH', 'user_sessions?select=sid&user_id=eq.' + q(uid) + '&sid=eq.' + q(sid) + '&revoked_at=is.null',
      { body: { revoked_at: new Date().toISOString() }, prefer: 'return=representation' }));
    if (!got) throw needMigrate();
    cache.delete(sid);
    return got.length;
  }

  // Đăng xuất mọi thiết bị của uid, tùy chọn giữ lại phiên keepSid. Có tác dụng cả với cookie cũ chưa có trong sổ.
  async function revokeAll(uid, keepSid = '') {
    const at = new Date().toISOString();
    const got = await soft(() => sb('PATCH', 'accounts?select=user_id&user_id=eq.' + q(uid),
      { body: { sessions_valid_after: at, sessions_keep_sid: keepSid || null }, prefer: 'return=representation' }));
    if (!got) throw needMigrate();
    if (!got.length) throw new HttpError(400, 'BAD_REQUEST', 'Tài khoản không tồn tại');
    await soft(() => sb('PATCH', 'user_sessions?user_id=eq.' + q(uid) + '&revoked_at=is.null' + (keepSid ? '&sid=neq.' + q(keepSid) : ''),
      { body: { revoked_at: at }, prefer: 'return=minimal' }));
    forget(uid);
    return true;
  }

  // Đăng xuất thường: thu hồi đúng phiên này để cookie sao chép ra ngoài cũng vô hiệu.
  async function close(req, p) {
    cache.delete(p.sid);
    try {
      await insert(req, p, Date.now());
      await sb('PATCH', 'user_sessions?sid=eq.' + q(p.sid) + '&user_id=eq.' + q(p.uid), { body: { revoked_at: new Date().toISOString() }, prefer: 'return=minimal' });
    } catch (e) { if (!missing(e)) console.error('[user_sessions]', e.detail || e.message); }
  }

  return { add, check, list, revokeOne, revokeAll, close, forget };
};
module.exports.missing = missing;
