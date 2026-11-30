const S_RANK = 'RANK_LUONG';
const S_CFG = 'CAU_HINH';
const S_DATA = 'CONG_LUONG';
const S_KEYS = 'PHIM_TAT';

const HEAD = ['CODE', 'DATE', 'THÁNG', 'LOẠI TRỰC', 'CƠ SỞ', 'SHIFT', 'TIME', 'SALARY', 'LINK LMS', '%', 'GHI CHÚ', 'HỌC VIÊN', 'CANCEL', 'CHECK', 'MÃ LỚP'];
const COL = { CODE: 1, DATE: 2, MONTH: 3, TYPE: 4, BU: 5, SHIFT: 6, TIME: 7, SALARY: 8, LINK: 9, PCT: 10, NOTE: 11, STUDENTS: 12, CANCEL: 13, CHECK: 14, CLASS: 15 };
const NCOL = HEAD.length;
const TEXT_COLS = [COL.CODE, COL.MONTH, COL.TYPE, COL.BU, COL.SHIFT, COL.TIME, COL.LINK, COL.NOTE, COL.CANCEL, COL.CLASS];
const FMTS = HEAD.map((_, i) => {
  const c = i + 1;
  return TEXT_COLS.indexOf(c) >= 0 ? '@' : c === COL.DATE ? 'dd/MM/yyyy' : c === COL.SALARY ? '#,##0' : 'General';
});
const CFG_KEYS = ['maLms', 'hoTen', 'username', 'emailMindx', 'emailCaNhan', 'chiNhanh', 'khoi', 'viTri', 'ngayVao', 'maHr', 'rank', 'rankHistory'];

const ss_ = () => SpreadsheetApp.getActive();
const tz_ = () => ss_().getSpreadsheetTimeZone();
const pad_ = n => ('0' + n).slice(-2);
const RANGE_RE = /(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function dstr_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  const s = String(v || '').trim();
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? m[3] + '-' + pad_(m[2]) + '-' + pad_(m[1]) : s;
}

const tstr_ = v => (v instanceof Date ? Utilities.formatDate(v, tz_(), 'HH:mm') : String(v || '').trim());

function parseRange_(v) {
  const m = String(v == null ? '' : v).match(RANGE_RE);
  return m ? { start: pad_(m[1]) + ':' + m[2], end: pad_(m[3]) + ':' + m[4] } : null;
}

const newId_ = () => 'c' + Utilities.getUuid().replace(/-/g, '').slice(0, 7);
const monthLabel_ = iso => 'Tháng ' + Number(iso.slice(5, 7)) + '/' + iso.slice(0, 4);

function locked_(fn) {
  const l = LockService.getScriptLock();
  l.waitLock(20000);
  try {
    return fn();
  } finally {
    l.releaseLock();
  }
}

function dataRows_(s, col, ncols) {
  const n = s ? s.getLastRow() : 0;
  return n < 2 ? [] : s.getRange(2, col, n - 1, ncols).getValues();
}

function colByHeader_(s, name) {
  if (!s || s.getLastColumn() < 1) return 0;
  const h = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0];
  const i = h.findIndex(v => String(v).trim().toUpperCase() === String(name).toUpperCase());
  return i < 0 ? 0 : i + 1;
}

function cached_(key, fn, fresh) {
  const c = CacheService.getScriptCache();
  if (!fresh) {
    const v = c.get(key);
    if (v) return JSON.parse(v);
  }
  const out = fn();
  try { c.put(key, JSON.stringify(out), 1800); } catch (e) {}
  return out;
}

const ACTIONS_ = {
  bootstrap: b => ({
    rows: listShifts(b),
    ranks: cached_('ranks', getRanks),
    cfg: getConfig(),
    bus: cached_('bus', getBus),
    shifts: cached_('shifts', getShifts),
    keys: getKeys_()
  }),
  catalog: () => ({
    ranks: cached_('ranks', getRanks, true),
    bus: cached_('bus', getBus, true),
    shifts: cached_('shifts', getShifts, true)
  }),
  list: b => listShifts(b),
  save: b => saveShifts(b),
  remove: b => removeShifts(b),
  getConfig: () => getConfig(),
  saveConfig: b => saveConfig(b),
  saveKeys: b => saveKeys_(b),
  logVisit: b => logVisit(b),
  setSession: b => setSession_(b),
  clearSession: b => clearSession_(b.sid),
  checkSession: () => true
};

const NO_SID_ = { setSession: 1, logVisit: 1 };

const MAX_SESSIONS_ = 2; // số thiết bị được đăng nhập cùng lúc

function readSessions_() {
  const p = PropertiesService.getScriptProperties();
  let list = [];
  try { list = JSON.parse(p.getProperty('SESSIONS') || '[]'); } catch (e) {}
  if (!Array.isArray(list)) list = [];
  // tương thích bản cũ (1 phiên): đưa phiên cũ vào đầu danh sách
  const old = p.getProperty('SESSION_ID');
  if (old && !list.some(x => x && x.sid === old)) {
    list.unshift({ sid: old, exp: Number(p.getProperty('SESSION_EXP')) || 0 });
  }
  const now = Date.now();
  return list.filter(x => x && x.sid && Number(x.exp) > now);
}

function writeSessions_(list) {
  const p = PropertiesService.getScriptProperties();
  p.setProperty('SESSIONS', JSON.stringify(list));
  p.deleteProperty('SESSION_ID');
  p.deleteProperty('SESSION_EXP');
}

function checkSession_(sid) {
  if (!sid || !readSessions_().some(x => x.sid === sid)) {
    const e = new Error('SESSION_INVALID');
    e.code = 'SESSION_INVALID';
    throw e;
  }
}

function setSession_(b) {
  const sid = String(b.sid || '');
  const exp = Number(b.exp);
  if (sid.length < 16 || !(exp > Date.now())) throw new Error('Phiên không hợp lệ');
  return locked_(() => {
    const list = readSessions_().filter(x => x.sid !== sid);
    list.push({ sid, exp });
    writeSessions_(list.slice(-MAX_SESSIONS_)); // vượt quá thì đẩy phiên cũ nhất ra
    return true;
  });
}

function clearSession_(sid) {
  return locked_(() => {
    writeSessions_(readSessions_().filter(x => x.sid !== String(sid || '')));
    return true;
  });
}

function doPost(e) {
  let out;
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.token !== PropertiesService.getScriptProperties().getProperty('TOKEN')) throw new Error('unauthorized');
    if (!Object.prototype.hasOwnProperty.call(ACTIONS_, b.action)) throw new Error('unknown action');
    if (!NO_SID_[b.action]) checkSession_(b.sid);
    out = { ok: true, data: ACTIONS_[b.action](b) };
  } catch (err) {
    out = { ok: false, error: String(err.message || err), code: err.code || '' };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return HtmlService.createHtmlOutput(
    '<div style="font-family:sans-serif;text-align:center;margin-top:100px">' +
    '<h2>API Công & Lương Giáo viên</h2>' +
    '<p>Endpoint này chỉ nhận request <strong>POST</strong>.</p>' +
    '<p style="color:#666">Vui lòng sử dụng qua frontend hoặc Vercel API.</p></div>'
  );
}

function setup() {
  const ss = SpreadsheetApp.getActive();
  let cf = ss.getSheetByName(S_CFG);
  if (!cf) cf = ss.insertSheet(S_CFG);
  if (cf.getLastRow() === 0) cf.getRange(1, 1, 1, 2).setValues([['KEY', 'VALUE']]).setFontWeight('bold');

  keysSheet_();
  formatDataSheet_(dataSheet_());
  normalizeCancel_();

  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('TOKEN')) p.setProperty('TOKEN', Utilities.getUuid() + Utilities.getUuid());
  Logger.log('TOKEN (dán vào biến GAS_TOKEN trên Vercel): ' + p.getProperty('TOKEN'));
}

function onEdit(e) {
  if (!e || !e.range) return;
  const s = e.range.getSheet();
  if (s.getName() !== S_DATA) return;
  const first = Math.max(2, e.range.getRow());
  fillBlanks_(s, first, Math.min(e.range.getLastRow(), first + 499));
}