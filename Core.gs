/** Core.gs - API cho web (Vercel gọi qua doPost). Sheet là database duy nhất. */
const S_CA = 'CA', S_RANK = 'RANK_LUONG', S_CFG = 'CAU_HINH';

function doPost(e) {
  let out;
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.token !== PropertiesService.getScriptProperties().getProperty('TOKEN')) throw new Error('unauthorized');
    const fn = { list, upsert, remove, getConfig, saveConfig, getRanks }[b.action];
    if (!fn) throw new Error('unknown action');
    out = { ok: true, data: fn(b) };
  } catch (err) {
    out = { ok: false, error: String(err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

const sh_ = n => SpreadsheetApp.getActive().getSheetByName(n);
const tz_ = () => SpreadsheetApp.getActive().getSpreadsheetTimeZone();
const dstr_ = v => v instanceof Date ? Utilities.formatDate(v, tz_(), 'yyyy-MM-dd') : String(v || '');
function hours_(t) {
  const m = String(t).match(/(\d+):(\d+)\s*-\s*(\d+):(\d+)/);
  return m ? Math.max(0, ((+m[3] * 60 + +m[4]) - (+m[1] * 60 + +m[2])) / 60) : 0;
}
function locked_(fn) {
  const l = LockService.getScriptLock(); l.waitLock(20000);
  try { return fn(); } finally { l.releaseLock(); }
}

/** CA: ID | DATE | PHÂN LOẠI | BU | TIME | ST | Salary | % | Ghi chú | Updated */
function list(b) {
  const s = sh_(S_CA), n = s.getLastRow();
  if (n < 2) return [];
  const y = String(b.year || '');
  return s.getRange(2, 1, n - 1, 10).getValues()
    .filter(r => r[0] && dstr_(r[1]).startsWith(y))
    .map(r => {
      const t = String(r[4]).split(/\s*-\s*/);
      return { id: String(r[0]), date: dstr_(r[1]), type: r[2], bu: r[3], start: t[0] || '', end: t[1] || '',
               salary: Number(r[6]) || 0, pct: r[7] === '' ? '' : Number(r[7]), note: String(r[8] || '') };
    });
}

function upsert(b) {
  return locked_(() => {
    const r = b.row, s = sh_(S_CA), id = String(r.id || Utilities.getUuid().slice(0, 8));
    const time = r.start + ' - ' + r.end;
    const vals = [id, Utilities.parseDate(r.date, tz_(), 'yyyy-MM-dd'), r.type, r.bu, time, hours_(time),
                  Number(r.salary) || 0, r.pct === '' ? '' : Number(r.pct), r.note || '', new Date()];
    const n = s.getLastRow();
    let at = 0;
    if (n > 1) { const i = s.getRange(2, 1, n - 1, 1).getValues().flat().map(String).indexOf(id); if (i >= 0) at = i + 2; }
    s.getRange(at || n + 1, 1, 1, 10).setValues([vals]);
    return { id };
  });
}

function remove(b) {
  return locked_(() => {
    const s = sh_(S_CA), n = s.getLastRow();
    if (n < 2) return false;
    const i = s.getRange(2, 1, n - 1, 1).getValues().flat().map(String).indexOf(String(b.id));
    if (i >= 0) s.deleteRow(i + 2);
    return i >= 0;
  });
}

/** CAU_HINH: KEY | VALUE (thông tin cá nhân + rank đang dùng) */
function getConfig() {
  const s = sh_(S_CFG), n = s.getLastRow(), o = {};
  if (n < 2) return o;
  s.getRange(2, 1, n - 1, 2).getValues().forEach(r => { if (r[0]) o[r[0]] = r[1] instanceof Date ? dstr_(r[1]) : String(r[1]); });
  return o;
}
function saveConfig(b) {
  return locked_(() => {
    const s = sh_(S_CFG), e = Object.entries(b.config || {});
    s.getRange(2, 1, Math.max(s.getLastRow() - 1, 1), 2).clearContent();
    if (e.length) s.getRange(2, 1, e.length, 2).setValues(e);
    return true;
  });
}

/** RANK_LUONG: RANK | PHÂN LOẠI | ĐƠN GIÁ/GIỜ | DÙNG % (Y/N) - web chỉ đọc */
function getRanks() {
  const s = sh_(S_RANK), n = s.getLastRow();
  if (n < 2) return [];
  return s.getRange(2, 1, n - 1, 4).getValues().filter(r => r[0] && r[1])
    .map(r => ({ rank: String(r[0]), type: String(r[1]), rate: Number(r[2]) || 0, usePct: String(r[3]).toUpperCase() === 'Y' }));
}
