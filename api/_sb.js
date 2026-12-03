const crypto = require('crypto');
const { HttpError, REQUIRE_BASE, cfg, settingsReady, checkPassword, sb, getAll } = require('./_lib');

const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
// Quy tắc mặc định (dùng khi bảng catalog_types chưa có / trống). Nguồn chính: bảng catalog_types.
const DEFAULT_RULES = {
  LEC: { needStudents: true, needClass: true }, TA: { needStudents: true, needClass: true },
  FIXED: { needLink: true }, MAKEUP: { needLink: true, needStudents: true, needClass: true },
  SUPPLY: { needLink: true, needStudents: true }, JUDGE: { needLink: true, needStudents: true }
};

// Quy tắc lương theo PDF (không có chỗ trong DB nên để hằng số)
const FIXED_BASE = 80000;      // FIXED: trực offline mỗi ca
const FIXED_CANCEL = 50000;    // FIXED bị cancel
const TRIAL_BONUS = 30000;     // mỗi HV trial
const FIXED_MAX = 300000;      // trần FIXED
const MAKEUP_BIG = 3;          // MAKEUP: > 3 HV => 100%, ngược lại 75%
const MAKEUP_SMALL_PCT = 0.75;

const bad = m => new HttpError(400, 'BAD_REQUEST', m);
const up = v => String(v == null ? '' : v).trim().toUpperCase();
const newId = () => 'c' + crypto.randomBytes(6).toString('hex');
const q = encodeURIComponent;

// So khớp chính xác FIXED (giữ tên cũ "cố định"), không còn khớp chuỗi chứa "fixed"
const isFixedType = t => {
  const x = up(String(t == null ? '' : t).normalize('NFC'));
  return x === 'FIXED' || x === 'CỐ ĐỊNH';
};

// Tính lương chuẩn theo PDF. rate = đơn giá/giờ của rank (TA đã nhân 75%), hours = số giờ ca.
// Chưa nối vào toDb: hiện server vẫn tin salary từ client. Bật khi sẵn sàng tra rate/hours.
function calcSalary(r, rate, hours) {
  const t = up(r.type);
  const st = r.cancel === true ? 0 : Math.max(0, Math.floor(Number(r.students) || 0));
  if (isFixedType(t)) return r.cancel === true ? FIXED_CANCEL : Math.min(FIXED_MAX, FIXED_BASE + TRIAL_BONUS * st);
  if (t === 'MAKEUP') return Math.round((Number(rate) || 0) * (Number(hours) || 0) * (st > MAKEUP_BIG ? 1 : MAKEUP_SMALL_PCT));
  return Math.round((Number(rate) || 0) * (Number(hours) || 0));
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
  checkouts: Array.isArray(r.checkouts) ? r.checkouts : [],
  cancel: r.cancel === true,
  check: r.checked === true,
  updatedAt: r.updated_at || ''
});

// Mỗi dòng = 1 học viên của ca FIXED (giống bảng Appointments của LMS).
// link = link checkout (cũng là link TPS), note = ghi chú riêng của học viên đó.
const CO_STATUS = ['WAITING', 'PASSED', 'FAIL', 'CANCELED'];
const CO_KEYS = ['title', 'createdAt', 'candidate', 'course', 'link', 'note', 'crm', 'tps'];
const coClean = v => {
  const t = (x, n) => String(x == null ? '' : x).trim().slice(0, n);
  const a = (Array.isArray(v) ? v : []).slice(0, 50).map(x => {
    x = x || {};
    const st = t(x.status, 20).toUpperCase();
    return {
      title: t(x.title, 200), createdAt: t(x.createdAt, 32), candidate: t(x.candidate, 100), course: t(x.course, 60),
      status: CO_STATUS.includes(st) ? st : 'WAITING',
      link: t(x.link, 500), note: t(x.note, 1000), crm: t(x.crm, 500), tps: t(x.tps, 500)
    };
  });
  // bỏ các dòng cuối còn trống (WAITING mặc định không tính là có dữ liệu)
  while (a.length && !CO_KEYS.some(k => a[a.length - 1][k]) && a[a.length - 1].status === 'WAITING') a.pop();
  return a;
};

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
  students: r.cancel === true ? 0 : Math.max(0, Math.floor(Number(r.students) || 0)),
  checkouts: coClean(r.checkouts),
  cancel: r.cancel === true,
  checked: r.check === true
});

const dupKey = o => [up(o.user), String(o.date || ''), up(o.type), up(o.bu), up(o.shift), String(o.start || ''), String(o.end || ''), up(o.classCode), o.cancel ? 1 : 0].join('|');

const rulesOf = types => (Array.isArray(types) && types.length ? Object.fromEntries(types.map(x => [up(x.type), x])) : DEFAULT_RULES);

function catalogSets(cat) {
  const types = {}, bus = {};
  ((cat && cat.ranks) || []).forEach(x => { types[up(x.type)] = true; });
  ((cat && cat.rankVersions) || []).forEach(v => v.ranks.forEach(x => { types[up(x.type)] = true; }));
  ((cat && cat.bus) || []).forEach(x => { bus[up(x.bu)] = true; });
  return { types, bus, rules: rulesOf(cat && cat.types), hasTypes: Object.keys(types).length > 0, hasBus: Object.keys(bus).length > 0 };
}

function problems(r, sets) {
  const m = [];
  const iso = String(r.date || '');
  const d = ISO_RE.test(iso) ? new Date(iso + 'T00:00:00Z') : null;
  if (!d || isNaN(d) || d.toISOString().slice(0, 10) !== iso) m.push('Ngày không hợp lệ');
  if (sets && sets.hasTypes && up(r.type) && !isFixedType(r.type) && !sets.types[up(r.type)]) m.push('Loại trực không có trong danh mục lương');
  if ((r.start && !HHMM.test(String(r.start))) || (r.end && !HHMM.test(String(r.end)))) m.push('Giờ phải dạng HH:MM');
  if (r.checkouts != null && (!Array.isArray(r.checkouts) || r.checkouts.length > 50)) m.push('Danh sách link checkout không hợp lệ');
  if (r.start && r.end && String(r.start) >= String(r.end)) m.push('Giờ bắt đầu phải trước giờ kết thúc');
  if ((Number(r.salary) || 0) < 0) m.push('Lương không được âm');
  const st = Number(r.students) || 0;
  if (!(st >= 0 && st <= 50 && Math.floor(st) === st)) m.push('Số học viên phải là số nguyên 0-50');
  if (r.pct !== '' && r.pct != null && !(Number(r.pct) >= 0 && Number(r.pct) <= 100)) m.push('% phải trong khoảng 0-100');
  return m;
}

// Ràng buộc theo loại trực (catalog_types). Ca bị cancel không cần học viên / link. Khi sửa ca cũ bỏ qua link để không chặn dữ liệu cũ.
function ruleMissing(r, rules, edit) {
  const m = [], rl = (rules || DEFAULT_RULES)[up(r.type)] || {};
  if (rl.needClass && !String(r.classCode || '').trim()) m.push('Mã lớp');
  if (r.cancel !== true) {
    if (rl.needStudents && !(Number(r.students) >= 1)) m.push('Số học viên');
    if (rl.needLink && !edit && !String(r.link || '').trim()) m.push('Link LMS');
  }
  return m;
}

function missing(r, rules) {
  const m = [];
  if (!ISO_RE.test(String(r.date || ''))) m.push('Ngày');
  if (!String(r.type || '').trim()) m.push('Loại trực');
  if (!String(r.bu || '').trim()) m.push('Cơ sở');
  if (!String(r.shift || '').trim() && !(r.start && r.end)) m.push('Shift');
  return m.concat(ruleMissing(r, rules, false));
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
    if (hit) {
      // Sửa ca cũ: vẫn bắt buộc mã lớp + số HV nếu là loại lớp học (tránh FIXED -> MAKEUP thiếu dữ liệu)
      const m = ruleMissing(r, sets && sets.rules, true);
      if (m.length) throw bad(label + ' thiếu: ' + m.join(', '));
      return;
    }
    const m = missing(r, sets && sets.rules);
    if (m.length) throw bad(label + ' thiếu: ' + m.join(', '));
  });

  if (!items.length) return { ids: [], skipped: [], conflicts: [], stamps: {} };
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
    if (hit && !r.base && REQUIRE_BASE) { out.conflicts.push(id); return; }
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

// Chưa đọc được cài đặt thì không xóa gì: số ngày mặc định có thể ngắn hơn số admin đã đặt
const purge = async () => {
  if (!settingsReady()) return;
  await sb('DELETE', 'shifts?deleted_at=lt.' + q(new Date(Date.now() - cfg.TRASH_DAYS * 864e5).toISOString()), { prefer: 'return=minimal' });
};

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

const missingRel = require('./_sessreg').missing;
const rankOut = x => ({ rank: x.rank, type: x.type, rate: Number(x.rate) || 0, usePct: x.use_pct === true, flat: x.flat === true });
// Bảng đơn giá áp dụng cho ngày date: phiên bản mới nhất có from <= date, không có thì bảng gốc.
function ranksAt(cat, date) {
  let r = cat.ranks;
  for (const v of cat.rankVersions || []) { if (v.from <= date) r = v.ranks; else break; }
  return r;
}

let catBox = { at: 0, v: null };

async function catalog(fresh) {
  if (!fresh && catBox.v && Date.now() - catBox.at < 60000) return catBox.v;
  const [ranks, bus, shifts, types, vers] = await Promise.all([
    getAll('catalog_ranks?select=rank,type,rate,use_pct,flat&order=rank,type'),
    getAll('catalog_bus?select=bu,name,lane&order=sort,bu'),
    getAll('catalog_shifts?select=shift,time,hours&order=sort,shift'),
    getAll('catalog_types?select=type,need_link,need_students,need_class&order=sort,type').catch(() => []),
    // chưa chạy migrate thì coi như không có phiên bản; lỗi khác phải ném ra để không tính lương bằng đơn giá cũ
    getAll('catalog_rank_versions?select=effective_from,ranks,note,created_by,created_at&order=effective_from')
      .catch(e => { if (missingRel(e)) return []; throw e; })
  ]);
  const v = {
    ranks: ranks.map(rankOut),
    rankVersions: vers.map(v => ({ from: v.effective_from, note: v.note || '', by: v.created_by || '', createdAt: v.created_at || '', ranks: (Array.isArray(v.ranks) ? v.ranks : []).map(rankOut) })),
    bus: bus.map(x => ({ bu: x.bu, name: x.name || '', lane: x.lane || '' })),
    shifts: shifts.map(x => ({ shift: x.shift, time: x.time || '', hours: x.hours == null ? '' : Number(x.hours) })),
    types: types.map(x => ({ type: x.type, needLink: x.need_link === true, needStudents: x.need_students === true, needClass: x.need_class === true }))
  };
  catBox = { at: Date.now(), v };
  return v;
}

const catalogBust = () => { catBox = { at: 0, v: null }; };

async function profileGet(uid) {
  const r = (await sb('GET', 'profiles?select=config,hotkeys&user_id=eq.' + q(uid)))[0];
  const config = r && r.config && typeof r.config === 'object' && !Array.isArray(r.config) ? r.config : {};
  const keys = r && r.hotkeys && typeof r.hotkeys === 'object' && !Array.isArray(r.hotkeys) ? r.hotkeys : {};
  return { config, keys };
}

async function profileSave(uid, incoming) {
  const cur = (await profileGet(uid)).config;
  await sb('POST', 'profiles?on_conflict=user_id', {
    body: { user_id: uid, config: { ...cur, ...incoming } },
    prefer: 'resolution=merge-duplicates,return=minimal'
  });
  return true;
}

async function accInfo(uid) {
  const a = (await sb('GET', 'accounts?select=role,status&user_id=eq.' + q(uid)))[0];
  return a ? { found: true, role: a.role, status: a.status } : { found: false, role: '', status: '' };
}

async function failState(uid) {
  const r = (await sb('GET', 'login_fail?select=n,first_at&user_id=eq.' + q(uid)))[0];
  const win = cfg.LOGIN_WINDOW_MIN * 60000;
  const left = r ? win - (Date.now() - Date.parse(r.first_at)) : 0;
  if (!r || left <= 0) return { n: 0, wait: 0 };
  return { n: r.n, wait: r.n >= cfg.LOGIN_MAX_FAILS ? Math.max(1, Math.ceil(left / 60000)) : 0 };
}

async function accGet(uid) {
  const [rows, st] = await Promise.all([
    sb('GET', 'accounts?select=hash,role,status&user_id=eq.' + q(uid)),
    failState(uid)
  ]);
  const a = rows[0];
  if (!a) return { found: false, wait: st.wait, fails: st.n };
  return { found: true, hash: a.hash, role: a.role, status: a.status, wait: st.wait, fails: st.n };
}

const failHit = uid => sb('POST', 'rpc/login_fail_hit', { body: { p_uid: uid, p_win_sec: cfg.LOGIN_WINDOW_MIN * 60 } });
const failClear = uid => sb('DELETE', 'login_fail?user_id=eq.' + q(uid), { prefer: 'return=minimal' });

const tooMany = mins => new HttpError(429, 'TOO_MANY_ATTEMPTS', `Nhập sai quá nhiều lần, thử lại sau ${mins} phút`);
// Đếm lần thử TRƯỚC khi so mật khẩu, để nhiều request song song không cùng lọt qua giới hạn. Đúng mật khẩu thì xóa bộ đếm.
async function tryPassword(uid, pw) {
  const acc = await accGet(uid);
  if (acc.wait) throw tooMany(acc.wait);
  if (acc.found) {
    await failHit(uid);
    const st = await failState(uid);
    if (st.n > cfg.LOGIN_MAX_FAILS) throw tooMany(st.wait || cfg.LOGIN_WINDOW_MIN);
  }
  const ok = (await checkPassword(String(pw || ''), acc.found ? acc.hash : '')) && acc.found;
  if (ok) await failClear(uid).catch(() => {});
  else if (!acc.found) await failHit(uid).catch(() => {});
  return { ...acc, ok };
}

async function accCreate(uid, hash) {
  const body = { user_id: uid, hash, role: 'user', status: 'ACTIVE' };
  const post = b => sb('POST', 'accounts', { body: b, prefer: 'return=minimal' });
  try {
    // mốc này vô hiệu cookie còn hạn của tài khoản cũ từng dùng cùng mã
    try { await post({ ...body, sessions_valid_after: new Date().toISOString() }); }
    catch (e) { if (!require('./_sessreg').missing(e)) throw e; await post(body); }
  } catch (e) {
    if (e.pg === '23505') throw new HttpError(409, 'EXISTS', 'Mã giáo viên đã được đăng ký');
    throw e;
  }
  return true;
}

async function accSetPass(uid, hash) {
  const got = await sb('PATCH', 'accounts?select=user_id&user_id=eq.' + q(uid), { body: { hash }, prefer: 'return=representation' });
  if (!got.length) throw bad('Tài khoản không tồn tại');
  return true;
}

module.exports = {
  sbq: sb, sbList, sbSave, sbRemove, sbTrash, sbRestore, catalogSets, catalog, catalogBust,
  profileGet, profileSave, accInfo, accGet, tryPassword, accCreate, accSetPass, failHit, failClear,
  calcSalary, ranksAt
};