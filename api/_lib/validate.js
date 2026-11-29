const { HttpError } = require('./errors');
const { CFG_KEYS } = require('./config');

const bad = msg => new HttpError(400, 'BAD_REQUEST', msg);
const str = (v, max = 300) => String(v == null ? '' : v).trim().slice(0, max);
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
const HHMM = /^\d{2}:\d{2}$/;

function parseYear(v) {
  const y = String(v || '').trim();
  return /^\d{4}$/.test(y) ? y : String(new Date().getFullYear());
}

function cleanRow(r) {
  if (!r || typeof r !== 'object') throw bad('Thiếu dữ liệu ca');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str(r.date))) throw bad('Ngày không hợp lệ');
  if (!str(r.type)) throw bad('Thiếu loại trực');
  const start = str(r.start, 5);
  const end = str(r.end, 5);
  const cancel = r.type === 'FIXED' && (r.cancel === true || String(r.cancel).toLowerCase() === 'true');
  return {
    id: str(r.id, 40),
    date: str(r.date),
    type: str(r.type, 40),
    bu: str(r.bu, 40),
    shift: str(r.shift, 60),
    start: HHMM.test(start) ? start : '',
    end: HHMM.test(end) ? end : '',
    salary: Math.max(0, num(r.salary)),
    link: str(r.link, 500),
    pct: r.pct === '' || r.pct == null ? '' : num(r.pct),
    note: str(r.note, 1000),
    students: cancel ? 0 : Math.min(50, Math.max(0, Math.floor(num(r.students)))),
    cancel,
    check: r.check === true
  };
}

const MAX_BATCH = 200;

const asList = (v, what) => {
  if (!Array.isArray(v) || !v.length) throw bad('Thiếu ' + what);
  if (v.length > MAX_BATCH) throw bad(`Tối đa ${MAX_BATCH} ca mỗi lần`);
  return v;
};

const cleanRows = v => asList(v, 'dữ liệu ca').map(cleanRow);

const cleanIds = v => {
  const ids = [...new Set(asList(v, 'id ca').map(x => str(x, 40)).filter(Boolean))];
  if (!ids.length) throw bad('Thiếu id ca');
  return ids;
};

const CFG_MAX = { rankHistory: 4000 };

function cleanConfig(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw bad('Thiếu dữ liệu hồ sơ');
  const out = {};
  CFG_KEYS.forEach(k => {
    if (k in c) out[k] = str(c[k], CFG_MAX[k] || 200);
  });
  return out;
}

module.exports = { parseYear, cleanRows, cleanIds, cleanConfig };
