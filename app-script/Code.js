const S_RANK = 'RANK_LUONG';
const S_DATA = 'CONG_LUONG';
const S_TRASH = 'THUNG_RAC';
const S_ENV = 'MOI_TRUONG';
const S_ACC = 'TAI_KHOAN';
const S_PROFILE = 'HO_SO';
const TRASH_DAYS = 30;
const PHIM = 'phim.';

const HEAD = ['CODE', 'DATE', 'THÁNG', 'LOẠI TRỰC', 'CƠ SỞ', 'SHIFT', 'TIME', 'SALARY', 'LINK LMS', '%', 'GHI CHÚ', 'HỌC VIÊN', 'CANCEL', 'CHECK', 'MÃ LỚP', 'CẬP NHẬT', 'USER'];
const COL = { CODE: 1, DATE: 2, MONTH: 3, TYPE: 4, BU: 5, SHIFT: 6, TIME: 7, SALARY: 8, LINK: 9, PCT: 10, NOTE: 11, STUDENTS: 12, CANCEL: 13, CHECK: 14, CLASS: 15, UPDATED: 16, USER: 17 };
const NCOL = HEAD.length;
const TEXT_COLS = [COL.CODE, COL.MONTH, COL.TYPE, COL.BU, COL.SHIFT, COL.TIME, COL.LINK, COL.NOTE, COL.CANCEL, COL.CLASS, COL.USER];
const FMTS = HEAD.map((_, i) => {
  const c = i + 1;
  if (TEXT_COLS.indexOf(c) >= 0) return '@';
  if (c === COL.DATE) return 'dd/MM/yyyy';
  if (c === COL.SALARY) return '#,##0';
  if (c === COL.UPDATED) return 'yyyy-MM-dd HH:mm:ss';
  return 'General';
});
const CFG_KEYS = ['maLms', 'hoTen', 'username', 'emailMindx', 'emailCaNhan', 'chiNhanh', 'khoi', 'viTri', 'ngayVao', 'maHr', 'rank', 'rankHistory'];

const ENV_DEFAULTS = [
  ['SESSION_DAYS', '30', 'SHEET', 'Số ngày giữ phiên đăng nhập'],
  ['LOGIN_MAX_FAILS', '5', 'SHEET', 'Số lần nhập sai tối đa'],
  ['LOGIN_WINDOW_MIN', '15', 'SHEET', 'Thời gian khóa (phút)'],
  ['MAX_BATCH', '200', 'SHEET', 'Số ca tối đa mỗi lần lưu'],
  ['REGISTER_ENABLED', 'TRUE', 'SHEET', 'Cho phép đăng ký tài khoản'],
  ['REQUIRE_2FA', 'TRUE', 'SHEET', 'Bắt buộc xác thực 2 lớp'],
  ['TWOFA_METHODS', 'totp,webauthn', 'SHEET', 'Phương thức 2FA: totp, webauthn, email'],
  ['TOTP_ISSUER', 'MindX GV', 'SHEET', 'Tên hiển thị trong Google Authenticator'],
  ['TOTP_DIGITS', '6', 'SHEET', 'Số chữ số mã TOTP'],
  ['TOTP_PERIOD', '30', 'SHEET', 'Chu kỳ mã TOTP (giây)'],
  ['TOTP_WINDOW', '1', 'SHEET', 'Độ lệch thời gian cho phép (số chu kỳ)'],
  ['WEBAUTHN_RP_NAME', 'MindX GV', 'SHEET', 'Tên ứng dụng cho FIDO2'],
  ['WEBAUTHN_RP_ID', '', 'SHEET', 'Tên miền (rp id) cho FIDO2'],
  ['WEBAUTHN_ORIGIN', '', 'SHEET', 'Origin đầy đủ của web'],
  ['OTP_EMAIL_ENABLED', 'TRUE', 'SHEET', 'Gửi OTP qua email'],
  ['OTP_LENGTH', '6', 'SHEET', 'Số chữ số OTP email'],
  ['OTP_TTL_MIN', '10', 'SHEET', 'Hiệu lực OTP (phút)'],
  ['OTP_MAX_ATTEMPTS', '5', 'SHEET', 'Số lần nhập OTP tối đa'],
  ['OTP_SENDER_NAME', 'MindX GV', 'SHEET', 'Tên người gửi email'],
  ['SYNC_ENABLED', 'FALSE', 'SHEET', 'Bật đồng bộ Supabase'],
  ['SYNC_INTERVAL_SEC', '60', 'SHEET', 'Chu kỳ đồng bộ (giây)'],
  ['SUPABASE_URL', '', 'SHEET', 'URL project Supabase'],
  ['SUPABASE_ANON_KEY', '', 'SHEET', 'Anon key (công khai)'],
  ['GAS_URL', '', 'VERCEL', 'Bắt buộc đặt trên Vercel'],
  ['GAS_TOKEN', '', 'VERCEL', 'Bắt buộc đặt trên Vercel'],
  ['SESSION_SECRET', '', 'VERCEL', 'Bắt buộc đặt trên Vercel'],
  ['PASSWORD_PEPPER', '', 'VERCEL', 'Bắt buộc đặt trên Vercel'],
  ['REGISTER_INVITE', '', 'VERCEL', 'Mã mời đăng ký, đặt trên Vercel'],
  ['SUPABASE_SERVICE_ROLE_KEY', '', 'VERCEL', 'Bắt buộc đặt trên Vercel'],
  ['TOTP_ENC_KEY', '', 'VERCEL', 'Bắt buộc đặt trên Vercel']
];
const ENV_BLOCK = /SECRET|SERVICE_ROLE|PASSWORD|_PASS$|TOKEN|PRIVATE|ENC_KEY|PEPPER|INVITE|APP_PIN|GAS_URL/i;

const badReq_ = msg => Object.assign(new Error(msg), { code: 'BAD_REQUEST' });

const ss_ = () => SpreadsheetApp.getActive();
const tz_ = () => ss_().getSpreadsheetTimeZone();
const pad_ = n => ('0' + n).slice(-2);
const RANGE_RE = /(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const USER_RE = /^[a-z0-9._-]{3,30}$/;

function userOf_(v) {
  const u = String(v == null ? '' : v).trim().toLowerCase();
  if (!USER_RE.test(u)) throw badReq_('Mã giáo viên không hợp lệ');
  return u;
}

function dstr_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  const s = String(v || '').trim();
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? m[3] + '-' + pad_(m[2]) + '-' + pad_(m[1]) : s;
}

const tstr_ = v => (v instanceof Date ? Utilities.formatDate(v, tz_(), 'HH:mm') : String(v || '').trim());
const ts_ = v => (v instanceof Date ? Utilities.formatDate(v, tz_(), "yyyy-MM-dd'T'HH:mm:ssXXX") : '');

function parseRange_(v) {
  const m = String(v == null ? '' : v).match(RANGE_RE);
  return m ? { start: pad_(m[1]) + ':' + m[2], end: pad_(m[3]) + ':' + m[4] } : null;
}

const newId_ = () => 'c' + Utilities.getUuid().replace(/-/g, '').slice(0, 12);
const monthLabel_ = iso => 'Tháng ' + Number(iso.slice(5, 7)) + '/' + iso.slice(0, 4);

function locked_(fn) {
  const l = LockService.getScriptLock();
  if (!l.tryLock(5000)) throw Object.assign(new Error('Hệ thống đang bận, thử lại sau giây lát'), { code: 'BUSY' });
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

function envNum_(k, d) {
  const v = Number(cached_('env', getEnvVars)[k]);
  return v > 0 ? v : d;
}

const ACTIONS_ = {
  ping: () => true,
  env: b => cached_('env', getEnvVars, b.fresh === true),
  acc: b => accGet(b),
  accNew: b => accNew(b),
  accPass: b => accPass(b),
  failHit: b => failHit(b),
  failClear: b => failClear(b),
  bootstrap: b => {
    const u = userOf_(b.uid);
    return {
      rows: b.noRows ? [] : listShifts(b, u),
      ranks: cached_('ranks', getRanks),
      cfg: getConfig(u),
      bus: cached_('bus', getBus),
      shifts: cached_('shifts', getShifts),
      keys: getKeys_(u)
    };
  },
  catalog: () => ({
    ranks: cached_('ranks', getRanks, true),
    bus: cached_('bus', getBus, true),
    shifts: cached_('shifts', getShifts, true)
  }),
  list: b => listShifts(b, userOf_(b.uid)),
  save: b => saveShifts(b, userOf_(b.uid)),
  remove: b => removeShifts(b, userOf_(b.uid)),
  trash: b => listTrash_(userOf_(b.uid)),
  restore: b => restoreShifts(b, userOf_(b.uid)),
  getConfig: b => getConfig(userOf_(b.uid)),
  saveConfig: b => saveConfig(b, userOf_(b.uid)),
  saveKeys: b => saveKeys_(b, userOf_(b.uid)),
  logVisit: b => logVisit(b),
  integrity: () => checkIntegrity(),
  export: b => exportAll(b),
  import: b => importAll(b),
  accExport: () => accExport()
};

function doPost(e) {
  let out;
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.token !== PropertiesService.getScriptProperties().getProperty('TOKEN')) throw new Error('unauthorized');
    if (!Object.prototype.hasOwnProperty.call(ACTIONS_, b.action)) throw new Error('unknown action');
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
  profileSheet_();
  accSheet_();
  trashSheet_();
  formatDataSheet_(dataSheet_());
  normalizeCancel_();
  backfillUpdated_();
  envSheet_();
  CacheService.getScriptCache().remove('env');

  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('TOKEN')) p.setProperty('TOKEN', Utilities.getUuid() + Utilities.getUuid());
  Logger.log('TOKEN (dán vào biến GAS_TOKEN trên Vercel): ' + p.getProperty('TOKEN'));
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('MindX')
    .addItem('Kiểm tra ràng buộc dữ liệu', 'integrityUi')
    .addItem('Khởi tạo / cập nhật cấu trúc', 'setup')
    .addToUi();
}

function onEdit(e) {
  if (!e || !e.range) return;
  const s = e.range.getSheet();
  const name = s.getName();
  if (name === S_ENV) {
    CacheService.getScriptCache().remove('env');
    return;
  }
  if (name === S_RANK) {
    CacheService.getScriptCache().removeAll(['ranks', 'bus', 'shifts']);
    return;
  }
  if (name !== S_DATA) return;
  const first = Math.max(2, e.range.getRow());
  const last = Math.min(e.range.getLastRow(), first + 4999);
  fillBlanks_(s, first, last);
  if (e.range.getColumn() === COL.UPDATED && e.range.getNumColumns() === 1) return;
  stampUpdated_(s, first, last);
}