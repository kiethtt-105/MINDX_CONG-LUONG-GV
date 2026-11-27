const S_RANK = 'RANK_LUONG';
const S_CFG = 'CAU_HINH';
const HEAD = ['CODE', 'DATE', 'LOẠI TRỰC', 'CƠ SỞ', 'SHIFT', 'TIME', 'SALARY', 'LINK LMS', '%', 'GHI CHÚ'];
const MONTH_RE = /^Tháng\s*(\d{1,2})$/;
const CFG_KEYS = ['maLms', 'hoTen', 'username', 'emailMindx', 'emailCaNhan', 'chiNhanh', 'khoi', 'viTri', 'ngayVao', 'maHr', 'rank'];

function doPost(e) {
  let out;
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.token !== PropertiesService.getScriptProperties().getProperty('TOKEN')) throw new Error('unauthorized');
    const fn = { list, upsert, remove, getConfig, saveConfig, getRanks, getBus, getShifts }[b.action];
    if (!fn) throw new Error('unknown action');
    out = { ok: true, data: fn(b) };
  } catch (err) {
    out = { ok: false, error: String(err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

const ss_ = () => SpreadsheetApp.getActive();
const tz_ = () => ss_().getSpreadsheetTimeZone();
const pad_ = n => ('0' + n).slice(-2);

function dstr_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  const s = String(v || '').trim();
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? m[3] + '-' + pad_(m[2]) + '-' + pad_(m[1]) : s;
}

function tstr_(v) {
  return v instanceof Date ? Utilities.formatDate(v, tz_(), 'HH:mm') : String(v || '').trim();
}

const monthSheets_ = () => ss_().getSheets().filter(s => MONTH_RE.test(s.getName().trim()));

function monthSheet_(iso) {
  const name = 'Tháng ' + Number(iso.slice(5, 7));
  let s = ss_().getSheetByName(name);
  if (!s) {
    s = ss_().insertSheet(name);
    s.setFrozenRows(1);
  }
  const header = s.getRange(1, 1, 1, HEAD.length).getValues()[0];
  if (header.join('') === '') {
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
    const codes = s.getRange(2, 1, n, 1).getValues().flat().map(String);
    const i = codes.indexOf(String(id));
    if (i >= 0) return { s, row: i + 2 };
  }
  return null;
}

function locked_(fn) {
  const l = LockService.getScriptLock();
  l.waitLock(20000);
  try {
    return fn();
  } finally {
    l.releaseLock();
  }
}

function list(b) {
  const y = String(b.year || '');
  const out = [];
  monthSheets_().forEach(s => {
    const n = s.getLastRow();
    if (n < 2) return;
    s.getRange(2, 1, n, 10).getValues().forEach(r => {
      const date = dstr_(r[1]);
      if (!r[0] || !date.startsWith(y)) return;
      const t = tstr_(r[5]).split(/\s*[-–]\s*/);
      out.push({
        id: String(r[0]),
        date,
        type: String(r[2] || ''),
        bu: String(r[3] || ''),
        shift: String(r[4] || ''),
        time: String(r[5] || ''),
        start: t[0] || '',
        end: t[1] || '',
        salary: Number(r[6]) || 0,
        link: String(r[7] || ''),
        pct: (r[8] === '' || r[8] == null) ? '' : Number(r[8]),
        note: String(r[9] || '')
      });
    });
  });
  return out;
}

function upsert(b) {
  return locked_(() => {
    const r = b.row;
    const id = String(r.id || Utilities.getUuid().slice(0, 8));
    const target = monthSheet_(r.date);
    const found = findRow_(id);
    let prev = [];
    let at;
    if (found) {
      prev = found.s.getRange(found.row, 1, 1, 10).getValues()[0];
      if (found.s.getSheetId() === target.getSheetId()) {
        at = found.row;
      } else {
        found.s.deleteRow(found.row);
      }
    }
    at = at || target.getLastRow() + 1;
    const vals = [
      id,
      Utilities.parseDate(r.date, tz_(), 'yyyy-MM-dd'),
      r.type || '',
      r.bu || '',
      r.shift || '',                     // lấy shift mới
      (r.start || '') + ' - ' + (r.end || ''),
      Number(r.salary) || 0,
      r.link || '',                      // ← lưu link mới
      (r.pct === '' || r.pct == null) ? '' : Number(r.pct),
      r.note || ''
    ];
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

function getConfig() {
  const s = ss_().getSheetByName(S_CFG);
  const o = {};
  if (!s || s.getLastRow() < 2) return o;
  const canon = {};
  CFG_KEYS.forEach(k => canon[k.toLowerCase()] = k);
  s.getRange(2, 1, s.getLastRow(), 2).getValues().forEach(r => {
    const k0 = String(r[0] || '').trim();
    if (!k0) return;
    o[canon[k0.toLowerCase()] || k0] = r[1] instanceof Date ? dstr_(r[1]) : String(r[1]);
  });
  return o;
}

function saveConfig(b) {
  return locked_(() => {
    let s = ss_().getSheetByName(S_CFG);
    if (!s) {
      s = ss_().insertSheet(S_CFG);
      s.getRange(1, 1, 1, 2).setValues([['KEY', 'VALUE']]).setFontWeight('bold');
    }
    const c = b.config || {};
    const keys = CFG_KEYS.filter(k => k in c).concat(Object.keys(c).filter(k => CFG_KEYS.indexOf(k) < 0));
    if (s.getLastRow() > 1) {
      s.getRange(2, 1, s.getLastRow(), 2).clearContent();
    }
    if (!keys.length) return true;
    const isoDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v));
    const vals = keys.map(k => [k, isoDate(c[k]) ? Utilities.parseDate(c[k], tz_(), 'yyyy-MM-dd') : c[k]]);
    const fmts = keys.map(k => ['@', isoDate(c[k]) ? 'dd/MM/yyyy' : '@']);
    s.getRange(2, 1, keys.length, 2).setNumberFormats(fmts).setValues(vals);
    return true;
  });
}

function typeRules_(s) {
  const n = s ? s.getLastRow() : 0;
  if (n < 2) return [];
  const m = {};
  const order = [];
  s.getRange(2, 7, n, 4).getValues().forEach(r => {
    const t = String(r[0] || '').trim();
    const v = Number(r[2]);
    if (!t || !(v > 0) || /cancel/i.test(String(r[3] || ''))) return;
    if (!m[t]) {
      m[t] = { flat: 0, pct: false, frac: 0 };
      order.push(t);
    }
    if (v > 100) m[t].flat = Math.max(m[t].flat, v);
    else if (v > 1) m[t].pct = true;
    else m[t].frac = v;
  });
  return order.map(t => Object.assign({ type: t }, m[t]));
}

function getRanks() {
  const s = ss_().getSheetByName(S_RANK);
  const n = s ? s.getLastRow() : 0;
  if (n < 2) return [];
  const rules = typeRules_(s);
  const out = [];
  s.getRange(2, 1, n, 2).getValues().filter(r => r[0] && Number(r[1]) > 0).forEach(r => {
    const rank = String(r[0]).trim();
    const gv = Number(r[1]);
    rules.forEach(x => {
      if (x.flat) {
        out.push({ rank, type: x.type, rate: x.flat, usePct: false, flat: true });
      } else if (x.pct) {
        out.push({ rank, type: x.type, rate: gv, usePct: true, flat: false });
      } else {
        out.push({ rank, type: x.type, rate: Math.round(gv * (x.frac || 1)), usePct: false, flat: false });
      }
    });
  });
  return out;
}

function buCol_(s) {
  if (!s || s.getLastColumn() < 1) return 0;
  const h = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0];
  const i = h.findIndex(v => String(v).trim().toUpperCase() === 'BU');
  return i < 0 ? 0 : i + 1;
}

function getBus() {
  const s = ss_().getSheetByName(S_RANK);
  const c = buCol_(s);
  const n = s ? s.getLastRow() : 0;
  if (!c || n < 2) return [];
  return s.getRange(2, c, n, 3).getValues()
    .filter(r => String(r[0]).trim())
    .map(r => ({
      bu: String(r[0]).trim(),
      name: String(r[1] || '').trim(),
      lane: String(r[2] || '').trim()
    }));
}

function getShifts() {
  const s = ss_().getSheetByName(S_RANK);
  if (!s) return [];

  const headers = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0];
  const shiftCol = headers.findIndex(h => String(h).trim().toUpperCase() === 'SHIFT');
  const timeCol  = headers.findIndex(h => String(h).trim().toUpperCase() === 'TIME');

  if (shiftCol < 0) return [];

  const lastRow = s.getLastRow();
  if (lastRow < 2) return [];

  const numCols = timeCol >= 0 ? Math.max(shiftCol, timeCol) - shiftCol + 1 : 1;
  const data = s.getRange(2, shiftCol + 1, lastRow, numCols).getValues();

  const seen = new Set();
  const out = [];

  data.forEach(r => {
    const shift = String(r[0] || '').trim();
    if (!shift || seen.has(shift)) return;
    seen.add(shift);

    let time = '';
    if (timeCol >= 0) {
      const timeIndex = timeCol - shiftCol;
      time = String(r[timeIndex] || '').trim();
    }

    out.push({ shift, time });
  });

  return out;
}

function doGet(e) {
  return HtmlService.createHtmlOutput(`
    <div style="font-family:sans-serif;text-align:center;margin-top:100px">
      <h2>API Công & Lương Giáo viên</h2>
      <p>Endpoint này chỉ nhận request <strong>POST</strong>.</p>
      <p style="color:#666">Vui lòng sử dụng qua frontend hoặc Vercel API.</p>
    </div>
  `);
}