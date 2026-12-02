// Lớp truy cập Supabase (nguồn gốc) cho ca trực. Đặt cạnh _lib.js (thư mục api/).
// Trả dữ liệu cùng định dạng với Apps Script (listShifts/saveShifts/removeShifts/listTrash_/restoreShifts).
// Cần biến Vercel: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
const crypto = require('crypto');
const { HttpError, cfgBool } = require('./_lib');

const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const TRASH_DAYS = 30;
const CLASS_TYPES = ['TA', 'LEC', 'MAKEUP'];

const bad = m => new HttpError(400, 'BAD_REQUEST', m);
const up = v => String(v == null ? '' : v).trim().toUpperCase();
const newId = () => 'c' + crypto.randomBytes(6).toString('hex');
const q = encodeURIComponent;

function conf() {
  const url = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!/^https:\/\/[a-z0-9]{10,40}\.supabase\.co$/.test(url) || !key) {
    throw new HttpError(500, 'MISSING_ENV', 'Thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY');
  }
  return { url, key };
}

async function sb(method, path, opts = {}) {
  const { url, key } = conf();
  const headers = { apikey: key };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.prefer) headers.Prefer = opts.prefer;
  let r;
  try {
    r = await fetch(url + '/rest/v1/' + path, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: AbortSignal.timeout(8000)
    });
  } catch (e) {
    throw new HttpError(502, 'SUPABASE_UNREACHABLE', e && e.name === 'TimeoutError' ? 'Supabase phản hồi quá chậm' : 'Không gọi được Supabase');
  }
  const text = await r.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch {}
  if (!r.ok) {
    const e = new HttpError(502, 'SUPABASE_ERROR', 'Lỗi Supabase');
    e.pg = json && json.code ? String(json.code) : '';
    e.detail = json && json.message ? String(json.message) : text.slice(0, 200);
    throw e;
  }
  return json;
}

async function getAll(path) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const page = await sb('GET', path + '&limit=1000&offset=' + from);
    out.push(...page);
    if (page.length < 1000) return out;
  }
}

async function pool(items, size, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

const fromDb = r => ({
  id: r.id,
  user: r.user_id,
  date: r.date,
  type: r.type || '',
  bu: r.bu || '',
  shift: r.shift || '',
  time: r.start_time && r.end_time ? r.start_time + ' - ' + r.end_time : '',
  start: r.start_time || '',
  end: r.end_time || '',
  salary: Number(r.salary) || 0,
  link: r.link || '',
  pct: r.pct == null ? '' : Number(r.pct),
  note: r.note || '',
  classCode: r.class_code || '',
  students: Number(r.students) || 0,
  cancel: r.cancel === true,
  check: r.checked === true,
  updatedAt: r.updated_at || ''
});

const toDb = (r, uid, id) => ({
  id,
  user_id: uid,
  date: r.date,
  type: String(r.type || '').trim(),
  bu: String(r.bu || '').trim(),
  shift: String(r.shift || '').trim(),
  start_time: String(r.start || ''),
  end_time: String(r.end || ''),
  salary: Math.max(0, Number(r.salary) || 0),
  link: String(r.link || ''),
  pct: r.pct === '' || r.pct == null ? null : Number(r.pct),
  note: String(r.note || ''),
  class_code: String(r.classCode || '').trim(),
  students: Math.max(0, Math.floor(Number(r.students) || 0)),
  cancel: r.cancel === true,
  checked: r.check === true
});

const dupKey = o => [up(o.user), String(o.date || ''), up(o.type), up(o.bu), up(o.shift), String(o.start || ''), String(o.end || ''), up(o.classCode), o.cancel ? 1 : 0].join('|');

function catalogSets(cat) {
  const types = {}, bus = {};
  ((cat && cat.ranks) || []).forEach(x => { types[up(x.type)] = true; });
  ((cat && cat.bus) || []).forEach(x => { bus[up(x.bu)] = true; });
  return { types, bus, hasTypes: Object.keys(types).length > 0, hasBus: Object.keys(bus).length > 0 };
}

function problems(r, sets) {
  const m = [];
  const iso = String(r.date || '');
  const d = ISO_RE.test(iso) ? new Date(iso + 'T00:00:00Z') : null;
  if (!d || isNaN(d) || d.toISOString().slice(0, 10) !== iso) m.push('Ngày không hợp lệ');
  // FIXED tính lương cố định, không cần dòng trong RANK_LUONG. Cơ sở không kiểm tra cứng (cơ sở cũ vẫn được dùng).
  if (sets && sets.hasTypes && up(r.type) && up(r.type) !== 'FIXED' && !sets.types[up(r.type)]) m.push('Loại trực không có trong RANK_LUONG');
  if (r.start && r.end && String(r.start) >= String(r.end)) m.push('Giờ bắt đầu phải trước giờ kết thúc');
  if ((Number(r.salary) || 0) < 0) m.push('Lương không được âm');
  const st = Number(r.students) || 0;
  if (!(st >= 0 && st <= 50 && Math.floor(st) === st)) m.push('Số học viên phải là số nguyên 0-50');
  if (r.pct !== '' && r.pct != null && !(Number(r.pct) >= 0 && Number(r.pct) <= 100)) m.push('% phải trong khoảng 0-100');
  return m;
}

function missing(r) {
  const m = [];
  if (!ISO_RE.test(String(r.date || ''))) m.push('Ngày');
  if (!String(r.type || '').trim()) m.push('Loại trực');
  if (!String(r.bu || '').trim()) m.push('Cơ sở');
  if (!String(r.shift || '').trim() && !(r.start && r.end)) m.push('Shift');
  if (CLASS_TYPES.indexOf(up(r.type)) >= 0) {
    if (!String(r.classCode || '').trim()) m.push('Mã lớp');
    if (!(Number(r.students) >= 1)) m.push('Số học viên');
  }
  return m;
}

async function sbList(uid, year) {
  const y = /^\d{4}$/.test(String(year || '')) ? String(year) : '';
  let path = 'shifts?select=*&user_id=eq.' + q(uid) + '&deleted_at=is.null';
  if (y) path += '&date=gte.' + y + '-01-01&date=lte.' + y + '-12-31';
  return (await getAll(path + '&order=date,start_time,id')).map(fromDb);
}

async function sbSave(uid, rows, sets) {
  const items = rows.map(r => {
    const id = String(r.id || '').trim();
    return { ...r, user: uid, id: ID_RE.test(id) ? id : '' };
  });
  const asked = items.map(r => r.id).filter(Boolean);
  const have = {};
  if (asked.length) {
    (await sb('GET', 'shifts?select=id,user_id,updated_at,deleted_at&id=in.(' + asked.join(',') + ')')).forEach(x => { have[x.id] = x; });
  }

  items.forEach(r => {
    const hit = r.id ? have[r.id] : null;
    if (hit && hit.user_id !== uid) throw bad('Ca không tồn tại');
    const label = 'Ca ' + r.date;
    const p = problems(r, hit ? null : sets);
    if (p.length) throw bad(label + ': ' + p.join('; '));
    if (hit) return;
    const m = missing(r);
    if (m.length) throw bad(label + ' thiếu: ' + m.join(', '));
  });

  const dates = items.map(r => r.date).sort();
  const live = await getAll('shifts?select=id,user_id,date,type,bu,shift,start_time,end_time,class_code,cancel&user_id=eq.' + q(uid) +
    '&deleted_at=is.null&date=gte.' + dates[0] + '&date=lte.' + dates[dates.length - 1] + '&order=id');
  const byKey = {}, byId = {};
  live.forEach(x => {
    const o = fromDb(x);
    const k = dupKey(o);
    byId[o.id] = k;
    (byKey[k] = byKey[k] || []).push(o.id);
  });

  const out = { ids: [], skipped: [], conflicts: [], stamps: {} };
  const inserts = [], updates = [];
  items.forEach(r => {
    const hit = r.id ? have[r.id] : null;
    const id = r.id || newId();
    if (hit && hit.deleted_at) { out.conflicts.push(id); return; }
    // REQUIRE_BASE=1: sửa ca đã có mà thiếu updatedAt => coi là xung đột thay vì ghi đè âm thầm.
    if (hit && !r.base && cfgBool('REQUIRE_BASE', false)) { out.conflicts.push(id); return; }
    if (hit && r.base && hit.updated_at !== String(r.base)) { out.conflicts.push(id); return; }
    const k = dupKey(r);
    const clash = (byKey[k] || []).some(x => x !== id);
    if (clash && byId[id] !== k) { out.skipped.push(id); return; }
    if (byId[id] && byId[id] !== k) byKey[byId[id]] = byKey[byId[id]].filter(x => x !== id);
    if (byId[id] !== k) (byKey[k] = byKey[k] || []).push(id);
    byId[id] = k;
    (hit ? updates : inserts).push({ id, r });
  });

  if (inserts.length) {
    const body = inserts.map(x => toDb(x.r, uid, x.id));
    try {
      const got = await sb('POST', 'shifts', { body, prefer: 'return=representation' });
      got.forEach(x => { out.ids.push(x.id); out.stamps[x.id] = x.updated_at; });
    } catch (e) {
      if (e.pg !== '23505') throw e;
      for (const b of body) {
        try {
          const got = await sb('POST', 'shifts', { body: [b], prefer: 'return=representation' });
          out.ids.push(b.id);
          out.stamps[b.id] = got[0].updated_at;
        } catch (e2) {
          if (e2.pg !== '23505') throw e2;
          out.skipped.push(b.id);
        }
      }
    }
  }

  await pool(updates, 8, async x => {
    const b = toDb(x.r, uid, x.id);
    delete b.id;
    delete b.user_id;
    let path = 'shifts?id=eq.' + q(x.id) + '&user_id=eq.' + q(uid) + '&deleted_at=is.null';
    if (x.r.base) path += '&updated_at=eq.' + q(String(x.r.base));
    try {
      const got = await sb('PATCH', path, { body: b, prefer: 'return=representation' });
      if (!got.length) out.conflicts.push(x.id);
      else { out.ids.push(x.id); out.stamps[x.id] = got[0].updated_at; }
    } catch (e) {
      if (e.pg !== '23505') throw e;
      out.skipped.push(x.id);
    }
  });
  return out;
}

const purge = () => sb('DELETE', 'shifts?deleted_at=lt.' + q(new Date(Date.now() - TRASH_DAYS * 864e5).toISOString()), { prefer: 'return=minimal' });

async function sbRemove(uid, ids) {
  const clean = [...new Set(ids.map(String))].filter(x => ID_RE.test(x));
  if (!clean.length) return { removed: 0 };
  const got = await sb('PATCH', 'shifts?select=id&user_id=eq.' + q(uid) + '&deleted_at=is.null&id=in.(' + clean.join(',') + ')',
    { body: { deleted_at: new Date().toISOString() }, prefer: 'return=representation' });
  await purge().catch(() => {});
  return { removed: got.length };
}

function fmtVn(iso) {
  const p = {};
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date(iso)).forEach(x => { p[x.type] = x.value; });
  return p.day + '/' + p.month + '/' + p.year + ' ' + p.hour + ':' + p.minute;
}

async function sbTrash(uid) {
  await purge().catch(() => {});
  const rows = await getAll('shifts?select=*&user_id=eq.' + q(uid) + '&deleted_at=not.is.null&order=deleted_at.desc,id');
  return rows.map(r => ({ ...fromDb(r), deletedAt: fmtVn(r.deleted_at) }));
}

async function sbRestore(uid, ids) {
  const clean = [...new Set(ids.map(String))].filter(x => ID_RE.test(x));
  if (!clean.length) return { restored: 0 };
  // Trả kèm updated_at mới để client giữ đúng mốc cho khóa xung đột (trigger có thể đổi updated_at khi khôi phục).
  const base = 'shifts?select=id,updated_at&user_id=eq.' + q(uid) + '&deleted_at=not.is.null&';
  const stamps = {};
  const take = got => { got.forEach(x => { stamps[x.id] = x.updated_at; }); return got.length; };
  try {
    const got = await sb('PATCH', base + 'id=in.(' + clean.join(',') + ')', { body: { deleted_at: null }, prefer: 'return=representation' });
    return { restored: take(got), stamps };
  } catch (e) {
    if (e.pg !== '23505') throw e;
    let n = 0;
    for (const id of clean) {
      try {
        const got = await sb('PATCH', base + 'id=eq.' + q(id), { body: { deleted_at: null }, prefer: 'return=representation' });
        n += take(got);
      } catch (e2) {
        if (e2.pg !== '23505') throw e2;
      }
    }
    return { restored: n, stamps };
  }
}

// ---------- Hạ tầng đồng bộ ----------
const rpc = (fn, args) => sb('POST', 'rpc/' + fn, { body: args || {} });

async function getState(key) {
  const r = await sb('GET', 'sync_state?select=value&key=eq.' + q(key));
  return r && r[0] ? String(r[0].value || '') : '';
}

const setState = (key, value) => sb('POST', 'sync_state?on_conflict=key', {
  body: { key, value: String(value), updated_at: new Date().toISOString() },
  prefer: 'resolution=merge-duplicates,return=minimal'
});

// Tài khoản gốc ở Sheet; shifts.user_id có khóa ngoại tới accounts nên phải có dòng bên Supabase.
const accountUpsert = (uid, hash, role, status) => sb('POST', 'accounts?on_conflict=user_id', {
  body: { user_id: uid, hash, role: role || 'user', status: status || 'ACTIVE' },
  prefer: 'resolution=merge-duplicates,return=minimal'
});

const accKnown = new Set();
async function ensureAccount(uid, load) {
  if (accKnown.has(uid)) return;
  const have = await sb('GET', 'accounts?select=user_id&user_id=eq.' + q(uid));
  if (!have.length) {
    const a = await load();
    if (!a || !a.found) throw new HttpError(401, 'SESSION_EXPIRED', 'Tài khoản không tồn tại');
    await accountUpsert(uid, a.hash, a.role, a.status);
  }
  accKnown.add(uid);
}

module.exports = { sbList, sbSave, sbRemove, sbTrash, sbRestore, catalogSets, rpc, getState, setState, accountUpsert, ensureAccount };