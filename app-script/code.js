/** Core.gs - API cho web (Vercel gọi qua doPost). Sheet là database duy nhất.
 *  Tab ca: mỗi tháng 1 tab tên "Tháng 11", "Tháng 12"... (lọc năm theo cột DATE)
 *  Cột: A CODE | B DATE | C LOẠI TRỰC | D CƠ SỞ | E SHIFT | F TIME | G SALARY | H LINK LMS | I % | J GHI CHÚ
 *  (I, J là 2 cột thêm mới cho web; A-H giữ nguyên như Sheet hiện tại)
 */
const S_RANK = 'RANK_LUONG', S_CFG = 'CAU_HINH';
const HEAD = ['CODE', 'DATE', 'LOẠI TRỰC', 'CƠ SỞ', 'SHIFT', 'TIME', 'SALARY', 'LINK LMS', '%', 'GHI CHÚ'];
const MONTH_RE = /^Tháng\s*(\d{1,2})$/;

function doPost(e) {
  let out;
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.token !== PropertiesService.getScriptProperties().getProperty('TOKEN')) throw new Error('unauthorized');
    const fn = { list, upsert, remove, getConfig, saveConfig, getRanks, getBus }[b.action];
    if (!fn) throw new Error('unknown action');
    out = { ok: true, data: fn(b) };
  } catch (err) {
    out = { ok: false, error: String(err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ===== Tiện ích ===== */
const ss_ = () => SpreadsheetApp.getActive();
const tz_ = () => ss_().getSpreadsheetTimeZone();
const pad_ = n => ('0' + n).slice(-2);

/** Date | "dd/MM/yyyy" | "yyyy-MM-dd" -> "yyyy-MM-dd" */
function dstr_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  const s = String(v || '').trim(), m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? m[3] + '-' + pad_(m[2]) + '-' + pad_(m[1]) : s;
}
/** Ô TIME: text "18:00 - 20:00" (hoặc Date/giờ) -> chuỗi HH:mm */
function tstr_(v) {
  return v instanceof Date ? Utilities.formatDate(v, tz_(), 'HH:mm') : String(v || '').trim();
}
const monthSheets_ = () => ss_().getSheets().filter(s => MONTH_RE.test(s.getName().trim()));

function monthSheet_(iso) {
  const name = 'Tháng ' + Number(iso.slice(5, 7));
  let s = ss_().getSheetByName(name);
  if (!s) { s = ss_().insertSheet(name); s.setFrozenRows(1); }
  if (s.getRange(1, 1, 1, HEAD.length).getValues()[0].join('') === '') {
    s.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
  } else {
    if (!s.getRange(1, 9).getValue()) s.getRange(1, 9).setValue('%').setFontWeight('bold');
    if (!s.getRange(1, 10).getValue()) s.getRange(1, 10).setValue('GHI CHÚ').setFontWeight('bold');
  }
  return s;
}
function findRow_(id) {
  for (const s of monthSheets_()) {
    const n = s.getLastRow();
    if (n < 2) continue;
    const i = s.getRange(2, 1, n - 1, 1).getValues().flat().map(String).indexOf(String(id));
    if (i >= 0) return { s, row: i + 2 };
  }
  return null;
}
function locked_(fn) {
  const l = LockService.getScriptLock(); l.waitLock(20000);
  try { return fn(); } finally { l.releaseLock(); }
}

/* ===== Ca ===== */
function list(b) {
  const y = String(b.year || ''), out = [];
  monthSheets_().forEach(s => {
    const n = s.getLastRow();
    if (n < 2) return;
    s.getRange(2, 1, n - 1, 10).getValues().forEach(r => {
      const date = dstr_(r[1]);
      if (!r[0] || !date.startsWith(y)) return;
      const t = tstr_(r[5]).split(/\s*[-–]\s*/);
      out.push({
        id: String(r[0]), date, type: String(r[2]), bu: String(r[3]),
        start: t[0] || '', end: t[1] || '',
        salary: Number(r[6]) || 0,
        pct: r[8] === '' ? '' : Number(r[8]),
        note: String(r[9] || '')
      });
    });
  });
  return out;
}

function upsert(b) {
  return locked_(() => {
    const r = b.row, id = String(r.id || Utilities.getUuid().slice(0, 8));
    const target = monthSheet_(r.date), found = findRow_(id);
    let prev = [], at;
    if (found) {
      prev = found.s.getRange(found.row, 1, 1, 10).getValues()[0];   // giữ SHIFT, LINK LMS
      if (found.s.getSheetId() === target.getSheetId()) at = found.row;
      else found.s.deleteRow(found.row);                              // đổi sang tháng khác
    }
    at = at || target.getLastRow() + 1;
    const vals = [id, Utilities.parseDate(r.date, tz_(), 'yyyy-MM-dd'), r.type, r.bu, prev[4] || '',
                  r.start + ' - ' + r.end, Number(r.salary) || 0, prev[7] || '',
                  r.pct === '' ? '' : Number(r.pct), r.note || ''];
    target.getRange(at, 1, 1, 10).setValues([vals]);
    target.getRange(at, 2).setNumberFormat('dd/MM/yyyy');
    target.getRange(at, 7).setNumberFormat('#,##0');
    return { id };
  });
}

function remove(b) {
  return locked_(() => {
    const f = findRow_(b.id);
    if (f) f.s.deleteRow(f.row);
    return !!f;
  });
}

/* ===== CAU_HINH: KEY | VALUE ===== */
const CFG_KEYS = ['maLms', 'hoTen', 'username', 'emailMindx', 'emailCaNhan', 'chiNhanh', 'khoi', 'viTri', 'ngayVao', 'maHr', 'rank'];
function getConfig() {
  const s = ss_().getSheetByName(S_CFG), o = {};
  if (!s || s.getLastRow() < 2) return o;
  const canon = {}; CFG_KEYS.forEach(k => canon[k.toLowerCase()] = k);   // Sheet ghi "malms" -> web dùng "maLms"
  s.getRange(2, 1, s.getLastRow() - 1, 2).getValues().forEach(r => {
    const k0 = String(r[0] || '').trim();
    if (!k0) return;
    o[canon[k0.toLowerCase()] || k0] = r[1] instanceof Date ? dstr_(r[1]) : String(r[1]);
  });
  return o;
}
function saveConfig(b) {
  return locked_(() => {
    const s = ss_().getSheetByName(S_CFG), c = b.config || {};
    const e = CFG_KEYS.filter(k => k in c).concat(Object.keys(c).filter(k => CFG_KEYS.indexOf(k) < 0));
    s.getRange(2, 1, Math.max(s.getLastRow() - 1, 1), 2).clearContent();
    if (!e.length) return true;
    const isoDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v);
    const vals = e.map(k => [k, isoDate(c[k]) ? Utilities.parseDate(c[k], tz_(), 'yyyy-MM-dd') : c[k]]);
    const fmts = e.map(k => ['@', isoDate(c[k]) ? 'dd/MM/yyyy' : '@']);
    s.getRange(2, 1, e.length, 2).setNumberFormats(fmts).setValues(vals);   // ngày vào giữ dạng ngày, còn lại là text
    return true;
  });
}

/** RANK_LUONG (web chỉ đọc) - KHÔNG fix cứng loại trực: thêm dòng mới vào bảng phải là web tự nhận.
 *  Bảng trái  A:E : Rank | Rate giảng viên | Mức handle | Rate trợ giảng | Mức handle trợ giảng
 *  Bảng phải  G:J : LOẠI TRỰC | Mô tả | Mức hưởng lương | Note
 *  Quy tắc đọc "Mức hưởng lương" của mỗi loại trực:
 *    <= 1        -> tỉ lệ của Rate giảng viên (1 = 100%, 0.75 = 75%)
 *    2 ... 100   -> % nhập tay ở ô "%" trên web (vd 100 / 75), tính trên Rate giảng viên
 *    > 100       -> số tiền cố định mỗi ca (bỏ dòng có Note chứa "Cancel")
 *  Trả về [{rank,type,rate,usePct,flat}]
 */
function typeRules_(s) {
  const n = s ? s.getLastRow() : 0;
  if (n < 2) return [];
  const m = {}, order = [];
  s.getRange(2, 7, n - 1, 4).getValues().forEach(r => {
    const t = String(r[0]).trim(), v = Number(r[2]);
    if (!t || !(v > 0) || /cancel/i.test(String(r[3]))) return;
    if (!m[t]) { m[t] = { flat: 0, pct: false, frac: 0 }; order.push(t); }
    if (v > 100) m[t].flat = Math.max(m[t].flat, v);
    else if (v > 1) m[t].pct = true;
    else m[t].frac = v;
  });
  return order.map(t => Object.assign({ type: t }, m[t]));
}

function getRanks() {
  const s = ss_().getSheetByName(S_RANK), n = s ? s.getLastRow() : 0;
  if (n < 2) return [];
  const rules = typeRules_(s);
  const out = [];
  s.getRange(2, 1, n - 1, 2).getValues().filter(r => r[0] && Number(r[1]) > 0).forEach(r => {
    const rank = String(r[0]).trim(), gv = Number(r[1]);
    rules.forEach(x => {
      if (x.flat) out.push({ rank, type: x.type, rate: x.flat, usePct: false, flat: true });
      else if (x.pct) out.push({ rank, type: x.type, rate: gv, usePct: true, flat: false });
      else out.push({ rank, type: x.type, rate: Math.round(gv * (x.frac || 1)), usePct: false, flat: false });
    });
  });
  return out;
}

/** BU / Cơ sở: đọc từ bảng "BU | Mô Tả | Lane" trong RANK_LUONG (web chỉ đọc).
 *  Tự tìm cột có tiêu đề "BU" ở dòng 1; Mô Tả và Lane là 2 cột liền kề bên phải.
 *  -> Thêm BU mới vào bảng là web tự nhận, chèn/dời cột cũng không hỏng.
 *  Trả về [{bu, name, lane}] */
function buCol_(s) {
  if (!s || s.getLastColumn() < 1) return 0;
  const h = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0];
  const i = h.findIndex(v => String(v).trim().toUpperCase() === 'BU');
  return i < 0 ? 0 : i + 1;
}

function getBus() {
  const s = ss_().getSheetByName(S_RANK), c = buCol_(s), n = s ? s.getLastRow() : 0;
  if (!c || n < 2) return [];
  return s.getRange(2, c, n - 1, 3).getValues()
    .filter(r => String(r[0]).trim())
    .map(r => ({ bu: String(r[0]).trim(), name: String(r[1]).trim(), lane: String(r[2]).trim() }));
}