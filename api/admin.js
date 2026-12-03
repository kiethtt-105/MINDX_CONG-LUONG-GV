const crypto = require('crypto');
const { route, readBody, HttpError, hashPassword, loadSettings, getAll, cfg } = require('./_lib');
const sb = require('./_sb');
const M = require('./_mfa');
const q = encodeURIComponent;

const bad = m => new HttpError(400, 'BAD_REQUEST', m);
const ID_RE = /^[a-z0-9._-]{3,30}$/;
const SHIFT_ID = /^[A-Za-z0-9_-]{1,40}$/;
const STATUSES = ['ACTIVE', 'LOCKED'];
const ROLES = ['user', 'admin'];
const SET_KEYS = ['REGISTER_ENABLED', 'SESSION_DAYS', 'LOGIN_MAX_FAILS', 'LOGIN_WINDOW_MIN', 'MAX_BATCH', 'TRASH_DAYS'];
const s = (v, n = 200) => String(v == null ? '' : v).trim().slice(0, n);
const n = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

const uidOf = v => {
  const c = s(v, 40).toLowerCase();
  if (!ID_RE.test(c)) throw bad('Mã giáo viên không hợp lệ');
  return c;
};
const idsOf = v => {
  const a = [...new Set((Array.isArray(v) ? v : []).map(x => s(x, 40)))].filter(x => SHIFT_ID.test(x));
  if (!a.length || a.length > 200) throw bad('Danh sách ca không hợp lệ');
  return a;
};

// Mỗi bảng danh mục: cột khóa để xóa toàn bộ + hàm chuẩn hóa từng dòng.
const CAT = {
  ranks: { t: 'catalog_ranks', k: 'rank', f: r => ({ rank: s(r.rank, 40), type: s(r.type, 40), rate: Math.max(0, n(r.rate)), use_pct: r.usePct === true, flat: r.flat === true }), ok: r => r.rank && r.type },
  bus: { t: 'catalog_bus', k: 'bu', f: (r, i) => ({ bu: s(r.bu, 40), name: s(r.name, 100), lane: s(r.lane, 40), sort: i }), ok: r => r.bu },
  shifts: { t: 'catalog_shifts', k: 'shift', f: (r, i) => ({ shift: s(r.shift, 60), time: s(r.time, 40), hours: r.hours === '' || r.hours == null ? null : Math.max(0, n(r.hours)), sort: i }), ok: r => r.shift }
};

const stampFail = (uid, act, target) => console.log('[admin]', uid, act, target || '');

const ACTIONS = {
  users: async () => {
    const [acc, sh, tp, pk, lf, set] = await Promise.all([
      getAll('accounts?select=user_id,role,status&order=user_id'),
      getAll('shifts?select=user_id,deleted_at&order=id'),
      getAll('mfa_totp?select=user_id&order=user_id'),
      getAll('mfa_credentials?select=user_id&order=user_id'),
      getAll('login_fail?select=user_id,n&order=user_id'),
      sb.sbq('GET', 'app_settings?select=key,value')
    ]);
    const cnt = {}, trash = {}, totp = new Set(tp.map(x => x.user_id)), pks = {}, fails = {};
    sh.forEach(x => { (x.deleted_at ? trash : cnt)[x.user_id] = ((x.deleted_at ? trash : cnt)[x.user_id] || 0) + 1; });
    pk.forEach(x => { pks[x.user_id] = (pks[x.user_id] || 0) + 1; });
    lf.forEach(x => { fails[x.user_id] = x.n; });
    const values = {};
    (set || []).forEach(r => { values[r.key] = String(r.value == null ? '' : r.value); });
    return {
      users: acc.map(a => ({
        id: a.user_id, role: a.role, status: a.status,
        shifts: cnt[a.user_id] || 0, trash: trash[a.user_id] || 0,
        totp: totp.has(a.user_id), passkeys: pks[a.user_id] || 0, fails: fails[a.user_id] || 0
      })),
      settings: values,
      effective: { ...cfg }
    };
  },

  userSet: async (b, me) => {
    const id = uidOf(b.uid);
    const body = {};
    if (b.status !== undefined) {
      if (!STATUSES.includes(b.status)) throw bad('Trạng thái không hợp lệ');
      body.status = b.status;
    }
    if (b.role !== undefined) {
      if (!ROLES.includes(b.role)) throw bad('Quyền không hợp lệ');
      body.role = b.role;
    }
    if (!Object.keys(body).length) throw bad('Không có gì để đổi');
    if (id === me && ((body.status && body.status !== 'ACTIVE') || (body.role && body.role !== 'admin'))) {
      throw bad('Không thể tự khóa hoặc tự hạ quyền chính mình');
    }
    const got = await sb.sbq('PATCH', 'accounts?select=user_id&user_id=eq.' + q(id), { body, prefer: 'return=representation' });
    if (!got.length) throw bad('Tài khoản không tồn tại');
    return true;
  },

  userReset: async b => {
    const id = uidOf(b.uid);
    const pw = crypto.randomBytes(9).toString('base64url');
    await sb.accSetPass(id, await hashPassword(pw));
    await sb.failClear(id).catch(() => {});
    return { password: pw };
  },

  userMfaOff: async b => {
    const id = uidOf(b.uid);
    await sb.sbq('DELETE', 'mfa_totp?user_id=eq.' + q(id), { prefer: 'return=minimal' });
    await sb.sbq('DELETE', 'mfa_credentials?user_id=eq.' + q(id), { prefer: 'return=minimal' });
    await M.cleanup(id);
    return true;
  },

  userUnlock: async b => {
    await sb.failClear(uidOf(b.uid));
    return true;
  },

  userDelete: async (b, me) => {
    const id = uidOf(b.uid);
    if (id === me) throw bad('Không thể tự xóa chính mình');
    if (s(b.confirm, 40).toLowerCase() !== id) throw bad('Mã xác nhận không khớp');
    const del = t => sb.sbq('DELETE', t + '?user_id=eq.' + q(id), { prefer: 'return=minimal' });
    await del('shifts');
    await del('profiles');
    await del('mfa_totp');
    await del('mfa_credentials');
    await del('login_fail');
    await M.cleanup(id);
    await del('accounts');
    return true;
  },

  shifts: async b => {
    const id = uidOf(b.uid);
    return sb.sbq('GET', 'shifts?select=id,date,type,bu,shift,start_time,end_time,class_code,students,salary,cancel,deleted_at&user_id=eq.' + q(id) + '&order=date.desc,id&limit=300');
  },

  // op: trash (xóa mềm) | restore | purge (xóa vĩnh viễn)
  shiftOp: async b => {
    const id = uidOf(b.uid);
    const ids = idsOf(b.ids);
    const f = 'user_id=eq.' + q(id) + '&id=in.(' + ids.join(',') + ')';
    if (b.op === 'purge') {
      await sb.sbq('DELETE', 'shifts?' + f, { prefer: 'return=minimal' });
      return { done: ids.length };
    }
    if (b.op === 'trash') {
      const got = await sb.sbq('PATCH', 'shifts?select=id&deleted_at=is.null&' + f, { body: { deleted_at: new Date().toISOString() }, prefer: 'return=representation' });
      return { done: got.length };
    }
    if (b.op === 'restore') {
      let done = 0;
      for (const sid of ids) {
        try {
          const got = await sb.sbq('PATCH', 'shifts?select=id&deleted_at=not.is.null&user_id=eq.' + q(id) + '&id=eq.' + q(sid), { body: { deleted_at: null }, prefer: 'return=representation' });
          done += got.length;
        } catch (e) {
          if (e.pg !== '23505') throw e; // trùng ca đang hoạt động: bỏ qua
        }
      }
      return { done };
    }
    throw bad('Thao tác không hợp lệ');
  },

  purgeTrash: async b => {
    // days rỗng / không phải số trước đây thành 0 và xóa sạch thùng rác của mọi người
    if (!/^\d{1,5}$/.test(String(b.days == null ? '' : b.days).trim())) throw bad('Số ngày phải là số nguyên từ 0 trở lên');
    const days = Number(String(b.days).trim());
    const cut = new Date(Date.now() - days * 864e5).toISOString();
    const got = await sb.sbq('DELETE', 'shifts?select=id&deleted_at=lt.' + q(cut), { prefer: 'return=representation' });
    return { removed: got.length };
  },

  settingsSave: async b => {
    const v = b.values && typeof b.values === 'object' ? b.values : {};
    const rows = [];
    SET_KEYS.forEach(k => {
      if (!(k in v)) return;
      const x = s(v[k], 20);
      if (k === 'REGISTER_ENABLED') {
        if (!['TRUE', 'FALSE'].includes(x.toUpperCase())) throw bad('REGISTER_ENABLED phải là TRUE hoặc FALSE');
        rows.push({ key: k, value: x.toUpperCase() });
      } else {
        if (!(Math.floor(n(x)) > 0)) throw bad(k + ' phải là số nguyên dương');
        rows.push({ key: k, value: String(Math.floor(n(x))) });
      }
    });
    if (!rows.length) throw bad('Không có cài đặt hợp lệ');
    await sb.sbq('POST', 'app_settings?on_conflict=key', { body: rows, prefer: 'resolution=merge-duplicates,return=minimal' });
    await loadSettings(true);
    return true;
  },

  catalog: () => sb.catalog(true),

  // Thay toàn bộ một bảng danh mục; nếu chèn lỗi thì khôi phục bản cũ.
  catalogSave: async b => {
    const c = Object.hasOwn(CAT, b.table) ? CAT[b.table] : null;
    if (!c) throw bad('Bảng không hợp lệ');
    if (!Array.isArray(b.rows) || b.rows.length > 500) throw bad('Dữ liệu danh mục không hợp lệ');
    const rows = b.rows.map((r, i) => c.f(r || {}, i));
    if (rows.some(r => !c.ok(r))) throw bad('Có dòng thiếu trường bắt buộc');
    const old = await getAll(c.t + '?select=*&order=' + c.k);
    await sb.sbq('DELETE', c.t + '?' + c.k + '=not.is.null', { prefer: 'return=minimal' });
    try {
      if (rows.length) await sb.sbq('POST', c.t, { body: rows, prefer: 'return=minimal' });
    } catch (e) {
      if (old.length) await sb.sbq('POST', c.t, { body: old, prefer: 'return=minimal' }).catch(() => {});
      throw bad('Lưu danh mục thất bại, đã khôi phục bản cũ (có thể trùng khóa)');
    }
    sb.catalogBust();
    return true;
  }
};

module.exports = route(['POST'], async req => {
  const b = readBody(req);
  const me = req.session.uid;
  const a = await sb.accInfo(me);
  if (!a.found || a.status !== 'ACTIVE' || String(a.role).toLowerCase() !== 'admin') {
    throw new HttpError(403, 'FORBIDDEN', 'Bạn không có quyền quản trị');
  }
  const fn = Object.hasOwn(ACTIONS, b.action) ? ACTIONS[b.action] : null;
  if (!fn) throw new HttpError(400, 'UNKNOWN_ACTION', 'Hành động không hợp lệ');
  if (!['users', 'shifts', 'catalog'].includes(b.action)) stampFail(me, b.action, b.uid || b.table);
  return fn(b, me);
});
