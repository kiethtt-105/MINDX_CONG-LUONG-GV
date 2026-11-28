const ss_ = () => SpreadsheetApp.getActive();
const tz_ = () => ss_().getSpreadsheetTimeZone();
const pad_ = n => ('0' + n).slice(-2);
const RANGE_RE = /(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/;

function dstr_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  const s = String(v || '').trim();
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? m[3] + '-' + pad_(m[2]) + '-' + pad_(m[1]) : s;
}

function tstr_(v) {
  return v instanceof Date ? Utilities.formatDate(v, tz_(), 'HH:mm') : String(v || '').trim();
}

/** "9:00 - 10:30" | "09:00-10:30" → {start:'09:00', end:'10:30'} ; không khớp → null */
function parseRange_(v) {
  const m = String(v == null ? '' : v).match(RANGE_RE);
  return m ? { start: pad_(m[1]) + ':' + m[2], end: pad_(m[3]) + ':' + m[4] } : null;
}

/** Id luôn bắt đầu bằng chữ cái → Sheets không bao giờ hiểu nhầm là số (vd 00123456, 12e34567) */
const newId_ = () => 'c' + Utilities.getUuid().replace(/-/g, '').slice(0, 7);

function locked_(fn) {
  const l = LockService.getScriptLock();
  l.waitLock(20000);
  try {
    return fn();
  } finally {
    l.releaseLock();
  }
}

/** Đọc dữ liệu từ dòng 2 → dòng cuối (sheet rỗng → []) */
function dataRows_(s, col, ncols) {
  const n = s ? s.getLastRow() : 0;
  return n < 2 ? [] : s.getRange(2, col, n - 1, ncols).getValues();
}

/** Số thứ tự cột (1-based) theo tên tiêu đề dòng 1; không có → 0 */
function colByHeader_(s, name) {
  if (!s || s.getLastColumn() < 1) return 0;
  const h = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0];
  const i = h.findIndex(v => String(v).trim().toUpperCase() === String(name).toUpperCase());
  return i < 0 ? 0 : i + 1;
}

/** Cache danh mục (RANK_LUONG ít đổi) 30 phút → bootstrap không phải đọc lại 3 bảng mỗi lần. fresh=true: bỏ qua cache */
function cached_(key, fn, fresh) {
  const c = CacheService.getScriptCache();
  if (!fresh) { const v = c.get(key); if (v) return JSON.parse(v); }
  const out = fn();
  try { c.put(key, JSON.stringify(out), 1800); } catch (e) { /* quá 100KB → bỏ qua */ }
  return out;
}

/** "2026-11-28" → "Tháng 11/2026" (giá trị cột THÁNG) */
const monthLabel_ = iso => 'Tháng ' + Number(iso.slice(5, 7)) + '/' + iso.slice(0, 4);
