function dataSheet_() {
  let s = ss_().getSheetByName(S_DATA);
  const isNew = !s;
  if (isNew) s = ss_().insertSheet(S_DATA, 0);
  if (s.getMaxColumns() < NCOL) s.insertColumnsAfter(s.getMaxColumns(), NCOL - s.getMaxColumns());
  const head = s.getRange(1, 1, 1, NCOL).getValues()[0];
  HEAD.forEach((h, i) => {
    if (!String(head[i]).trim()) s.getRange(1, i + 1).setValue(h).setFontWeight('bold');
  });
  if (/^(cancel|confirmed)$/i.test(String(head[COL.STATUS - 1]).trim())) s.getRange(1, COL.STATUS).setValue('STATUS');
  if (isNew) formatDataSheet_(s);
  return s;
}

function formatDataSheet_(s) {
  s.setFrozenRows(1);
  const rows = Math.max(1, s.getMaxRows() - 1);
  TEXT_COLS.forEach(c => s.getRange(2, c, rows, 1).setNumberFormat('@'));
  s.getRange(2, COL.DATE, rows, 1).setNumberFormat('dd/MM/yyyy');
  s.getRange(2, COL.SALARY, rows, 1).setNumberFormat('#,##0');
  const rk = ss_().getSheetByName(S_RANK);
  [[COL.TYPE, 'LOẠI TRỰC'], [COL.BU, 'BU']].forEach(([col, name]) => {
    const c = colByHeader_(rk, name);
    if (!c) return;
    const dv = SpreadsheetApp.newDataValidation().requireValueInRange(rk.getRange(2, c, rk.getMaxRows() - 1, 1), true).setAllowInvalid(true).build();
    s.getRange(2, col, rows, 1).setDataValidation(dv);
  });
  s.getRange(2, COL.CHECK, rows, 1).insertCheckboxes();
  s.getRange(2, COL.STATUS, rows, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['APPROVED', 'CONFIRMED'], true).setAllowInvalid(true).build());
  const f = s.getFilter();
  if (f && f.getRange().getNumColumns() < NCOL) f.remove();
  if (!s.getFilter()) s.getRange(1, 1, s.getMaxRows(), NCOL).createFilter();
}

function needFill_(r) {
  const iso = dstr_(r[COL.DATE - 1]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return !String(r[COL.CODE - 1]).trim() || String(r[COL.MONTH - 1]).trim() !== monthLabel_(iso);
}

function fillBlanks_(s, first, last) {
  const n = last - first + 1;
  if (n < 1) return;
  const v = s.getRange(first, 1, n, COL.MONTH).getValues();
  const codes = [], months = [];
  let dirty = false;
  v.forEach(r => {
    const iso = dstr_(r[1]);
    const ok = /^\d{4}-\d{2}-\d{2}$/.test(iso);
    let id = String(r[0]).trim();
    let m = String(r[2]).trim();
    if (ok && !id) { id = newId_(); dirty = true; }
    if (ok && m !== monthLabel_(iso)) { m = monthLabel_(iso); dirty = true; }
    codes.push([id]);
    months.push([m]);
  });
  if (!dirty) return;
  s.getRange(first, COL.CODE, n, 1).setNumberFormat('@').setValues(codes);
  s.getRange(first, COL.MONTH, n, 1).setNumberFormat('@').setValues(months);
}

function indexIds_() {
  const s = dataSheet_();
  const m = {};
  dataRows_(s, COL.CODE, 1).forEach((r, i) => {
    const id = String(r[0]).trim();
    if (id && !m[id]) m[id] = { s, row: i + 2 };
  });
  return m;
}

function nextRow_(s) {
  const v = dataRows_(s, 1, 2);
  for (let i = v.length - 1; i >= 0; i--) {
    if (String(v[i][0]).trim() || v[i][1]) return i + 3;
  }
  return 2;
}

const isFixed_ = t => /fixed|cố định/i.test(String(t || ''));

function statusOf_(type, v) {
  if (!isFixed_(type)) return '';
  return /cancel|confirmed/i.test(String(v == null ? '' : v)) ? 'CONFIRMED' : 'APPROVED';
}

const isCancel_ = (type, v) => statusOf_(type, v) === 'CONFIRMED';

function isChecked_(v) {
  return v === true || /^(true|x|✓)$/i.test(String(v == null ? '' : v).trim());
}

function listShifts(b) {
  const y = String(b.year || '').trim();
  const s = dataSheet_();
  let rows = dataRows_(s, 1, NCOL);
  if (rows.some(needFill_)) {
    locked_(() => fillBlanks_(s, 2, s.getLastRow()));
    rows = dataRows_(s, 1, NCOL);
  }

  const out = [];
  rows.forEach(r => {
    const date = dstr_(r[COL.DATE - 1]);
    if (!date || !date.startsWith(y)) return;
    const range = parseRange_(r[COL.TIME - 1]);
    out.push({
      id: String(r[COL.CODE - 1]).trim(),
      date,
      type: String(r[COL.TYPE - 1] || ''),
      bu: String(r[COL.BU - 1] || ''),
      shift: String(r[COL.SHIFT - 1] || ''),
      time: range ? range.start + ' - ' + range.end : tstr_(r[COL.TIME - 1]),
      start: range ? range.start : '',
      end: range ? range.end : '',
      salary: Number(r[COL.SALARY - 1]) || 0,
      link: String(r[COL.LINK - 1] || ''),
      pct: (r[COL.PCT - 1] === '' || r[COL.PCT - 1] == null) ? '' : Number(r[COL.PCT - 1]),
      note: String(r[COL.NOTE - 1] || ''),
      students: Number(r[COL.STUDENTS - 1]) || 0,
      status: statusOf_(r[COL.TYPE - 1], r[COL.STATUS - 1]),
      cancel: isCancel_(r[COL.TYPE - 1], r[COL.STATUS - 1]),
      check: isChecked_(r[COL.CHECK - 1])
    });
  });
  return out;
}

function checkRow_(r) {
  if (!r || typeof r !== 'object') throw new Error('Thiếu dữ liệu ca');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.date || ''))) throw new Error('Ngày không hợp lệ');
  if (!String(r.type || '').trim()) throw new Error('Thiếu loại trực');
}

function rowVals_(r, id) {
  const time = (r.start || r.end) ? (r.start || '') + ' - ' + (r.end || '') : '';
  return [
    id,
    Utilities.parseDate(r.date, tz_(), 'yyyy-MM-dd'),
    monthLabel_(r.date),
    r.type || '',
    r.bu || '',
    r.shift || '',
    time,
    Number(r.salary) || 0,
    r.link || '',
    (r.pct === '' || r.pct == null) ? '' : Number(r.pct),
    r.note || '',
    Number(r.students) || 0,
    statusOf_(r.type, r.cancel === true ? 'CONFIRMED' : ''),
    r.check === true
  ];
}

function colFmts_() {
  return HEAD.map((_, i) => {
    const c = i + 1;
    if (TEXT_COLS.indexOf(c) >= 0) return '@';
    if (c === COL.DATE) return 'dd/MM/yyyy';
    if (c === COL.SALARY) return '#,##0';
    return 'General';
  });
}

function writeRows_(s, at, items) {
  const need = at + items.length - 1 - s.getMaxRows();
  if (need > 0) s.insertRowsAfter(s.getMaxRows(), need);
  const range = s.getRange(at, 1, items.length, NCOL);
  range.setNumberFormats(items.map(colFmts_));
  range.setValues(items);
}

function deleteRows_(list) {
  list.slice().sort((a, b) => b.row - a.row).forEach(f => f.s.deleteRow(f.row));
}

function saveShifts(b) {
  const rows = Array.isArray(b.rows) ? b.rows : [];
  if (!rows.length) throw new Error('Thiếu dữ liệu ca');
  if (rows.length > 200) throw new Error('Tối đa 200 ca mỗi lần');
  rows.forEach(checkRow_);

  return locked_(() => {
    const s = dataSheet_();
    const index = rows.some(r => String(r.id || '').trim()) ? indexIds_() : {};
    const adds = [];
    const ids = [];
    rows.forEach(r => {
      const id = String(r.id || '').trim() || newId_();
      ids.push(id);
      const vals = rowVals_(r, id);
      if (index[id]) writeRows_(s, index[id].row, [vals]);
      else adds.push(vals);
    });
    if (adds.length) writeRows_(s, nextRow_(s), adds);
    return { ids };
  });
}

function removeShifts(b) {
  const ids = (Array.isArray(b.ids) ? b.ids : []).map(x => String(x).trim()).filter(Boolean);
  if (!ids.length) throw new Error('Thiếu id ca');
  return locked_(() => {
    const index = indexIds_();
    const hit = ids.map(id => index[id]).filter(Boolean);
    deleteRows_(hit);
    return { removed: hit.length };
  });
}

function checkShifts(b) {
  const ids = (Array.isArray(b.ids) ? b.ids : []).map(x => String(x).trim()).filter(Boolean);
  if (!ids.length) throw new Error('Thiếu id ca');
  const val = b.value !== false;
  return locked_(() => {
    const s = dataSheet_();
    const index = indexIds_();
    const rng = s.getRange(2, COL.CHECK, s.getMaxRows() - 1, 1);
    const v = rng.getValues();
    let n = 0;
    ids.forEach(id => {
      const f = index[id];
      if (f && f.row - 2 < v.length) { v[f.row - 2][0] = val; n++; }
    });
    rng.setValues(v);
    return { checked: n };
  });
}

function normalizeStatus_() {
  return locked_(() => {
    const s = dataSheet_();
    const n = s.getLastRow() - 1;
    if (n < 1) return 0;
    const types = s.getRange(2, COL.TYPE, n, 1).getValues();
    const rng = s.getRange(2, COL.STATUS, n, 1);
    const v = rng.getValues();
    rng.setValues(v.map((r, i) => [statusOf_(types[i][0], r[0])]));
    return n;
  });
}
