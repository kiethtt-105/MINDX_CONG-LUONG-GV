function dataSheet_() {
  let s = ss_().getSheetByName(S_DATA);
  const isNew = !s;
  if (isNew) s = ss_().insertSheet(S_DATA, 0);
  if (s.getMaxColumns() < NCOL) s.insertColumnsAfter(s.getMaxColumns(), NCOL - s.getMaxColumns());
  const head = s.getRange(1, 1, 1, NCOL).getValues()[0];
  HEAD.forEach((h, i) => {
    if (!String(head[i]).trim()) s.getRange(1, i + 1).setValue(h).setFontWeight('bold');
  });
  if (/^(status|confirmed)$/i.test(String(head[COL.CANCEL - 1]).trim())) s.getRange(1, COL.CANCEL).setValue('CANCEL');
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
  s.getRange(2, COL.CANCEL, rows, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['CANCEL'], true).setAllowInvalid(true).build());
  const rule = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND(COUNTA($A2:$M2)>0,OR($B2="",$D2="",$E2="",$F2="",AND(OR($D2="TA",$D2="LEC",$D2="MAKEUP"),OR($O2="",N($L2)<1))))')
    .setBackground('#fde2e4')
    .setRanges([s.getRange(2, 1, rows, NCOL)])
    .build();
  const keep = s.getConditionalFormatRules().filter(r => {
    const c = r.getBooleanCondition();
    return !(c && String(c.getCriteriaValues()[0]).indexOf('COUNTA($A2:$M2)') >= 0);
  });
  s.setConditionalFormatRules(keep.concat(rule));
  const f = s.getFilter();
  if (f && f.getRange().getNumColumns() < NCOL) f.remove();
  if (!s.getFilter()) s.getRange(1, 1, s.getMaxRows(), NCOL).createFilter();
}

const needFill_ = r => {
  const iso = dstr_(r[COL.DATE - 1]);
  return ISO_RE.test(iso) && (!String(r[COL.CODE - 1]).trim() || String(r[COL.MONTH - 1]).trim() !== monthLabel_(iso));
};

function fillBlanks_(s, first, last) {
  const n = last - first + 1;
  if (n < 1) return;
  const codes = [], months = [];
  let dirty = false;
  s.getRange(first, 1, n, COL.MONTH).getValues().forEach(r => {
    const iso = dstr_(r[1]);
    const ok = ISO_RE.test(iso);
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
const isCancel_ = (type, v) => isFixed_(type) && /cancel|confirmed/i.test(String(v == null ? '' : v));
const cancelOf_ = (type, v) => (isCancel_(type, v) ? 'CANCEL' : '');
const isChecked_ = v => v === true || /^(true|x|✓)$/i.test(String(v == null ? '' : v).trim());

function normalizeCancel_() {
  return locked_(() => {
    const s = dataSheet_();
    const n = s.getLastRow() - 1;
    if (n < 1) return 0;
    const types = s.getRange(2, COL.TYPE, n, 1).getValues();
    const rng = s.getRange(2, COL.CANCEL, n, 1);
    rng.setValues(rng.getValues().map((r, i) => [cancelOf_(types[i][0], r[0])]));
    return n;
  });
}

function listShifts(b) {
  const y = String((b && b.year) || '').trim();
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
    const pct = r[COL.PCT - 1];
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
      pct: pct === '' || pct == null ? '' : Number(pct),
      note: String(r[COL.NOTE - 1] || ''),
      classCode: String(r[COL.CLASS - 1] || '').trim(),
      students: Number(r[COL.STUDENTS - 1]) || 0,
      cancel: isCancel_(r[COL.TYPE - 1], r[COL.CANCEL - 1]),
      check: isChecked_(r[COL.CHECK - 1])
    });
  });
  return out;
}

function rowVals_(r, id) {
  return [
    id,
    Utilities.parseDate(r.date, tz_(), 'yyyy-MM-dd'),
    monthLabel_(r.date),
    r.type || '',
    r.bu || '',
    r.shift || '',
    r.start || r.end ? (r.start || '') + ' - ' + (r.end || '') : '',
    Number(r.salary) || 0,
    r.link || '',
    r.pct === '' || r.pct == null ? '' : Number(r.pct),
    r.note || '',
    Number(r.students) || 0,
    cancelOf_(r.type, r.cancel === true ? 'CANCEL' : ''),
    r.check === true,
    String(r.classCode || '').trim()
  ];
}

function writeRows_(s, at, items) {
  const need = at + items.length - 1 - s.getMaxRows();
  if (need > 0) s.insertRowsAfter(s.getMaxRows(), need);
  const range = s.getRange(at, 1, items.length, NCOL);
  range.setNumberFormats(items.map(() => FMTS));
  range.setValues(items);
}

const CLASS_TYPES_ = ['TA', 'LEC', 'MAKEUP'];
const isClassType_ = t => CLASS_TYPES_.indexOf(String(t || '').trim().toUpperCase()) >= 0;

function missing_(r) {
  const m = [];
  if (!ISO_RE.test(String(r.date || ''))) m.push('Ngày');
  if (!String(r.type || '').trim()) m.push('Loại trực');
  if (!String(r.bu || '').trim()) m.push('Cơ sở');
  if (!String(r.shift || '').trim() && !(r.start && r.end)) m.push('Shift');
  if (isClassType_(r.type)) {
    if (!String(r.classCode || '').trim()) m.push('Mã lớp');
    if (!(Number(r.students) >= 1)) m.push('Số học viên');
  }
  return m;
}

function saveShifts(b) {
  const rows = Array.isArray(b.rows) ? b.rows : [];
  if (!rows.length) throw badReq_('Thiếu dữ liệu ca');
  if (rows.length > 200) throw badReq_('Tối đa 200 ca mỗi lần');
  rows.forEach(r => {
    if (!r || typeof r !== 'object') throw badReq_('Thiếu dữ liệu ca');
    if (!ISO_RE.test(String(r.date || ''))) throw badReq_('Ngày không hợp lệ');
    if (!String(r.type || '').trim()) throw badReq_('Thiếu loại trực');
  });

  return locked_(() => {
    const s = dataSheet_();
    const index = indexIds_();
    rows.forEach(r => {
      const id = String(r.id || '').trim();
      if (id && index[id]) return;
      const m = missing_(r);
      if (m.length) throw badReq_('Ca ' + (r.date || '(chưa có ngày)') + ' thiếu: ' + m.join(', '));
    });
    const adds = [], ids = [];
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
  if (!ids.length) throw badReq_('Thiếu id ca');
  return locked_(() => {
    const index = indexIds_();
    const hit = ids.map(id => index[id]).filter(Boolean).sort((a, c) => c.row - a.row);
    hit.forEach(f => f.s.deleteRow(f.row));
    return { removed: hit.length };
  });
}

function typeRules_(s) {
  const c = colByHeader_(s, 'LOẠI TRỰC') || 7;
  const m = {}, order = [];
  dataRows_(s, c, 4).forEach(r => {
    const t = String(r[0] || '').trim();
    const v = Number(r[2]);
    if (!t || !(v > 0) || /cancel|confirmed/i.test(String(r[3] || ''))) return;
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
  if (!s) return [];
  const rankCol = colByHeader_(s, 'RANK') || 1;
  const rateCol = colByHeader_(s, 'RATE GIẢNG VIÊN') || 2;
  const rules = typeRules_(s);
  const out = [];
  dataRows_(s, 1, Math.max(rankCol, rateCol)).forEach(r => {
    const rank = String(r[rankCol - 1] || '').trim();
    const gv = Number(r[rateCol - 1]);
    if (!rank || !(gv > 0)) return;
    rules.forEach(x => {
      if (x.flat) out.push({ rank, type: x.type, rate: x.flat, usePct: false, flat: true });
      else if (x.pct) out.push({ rank, type: x.type, rate: gv, usePct: true, flat: false });
      else out.push({ rank, type: x.type, rate: Math.round(gv * (x.frac || 1)), usePct: false, flat: false });
    });
  });
  return out;
}

function getBus() {
  const s = ss_().getSheetByName(S_RANK);
  const c = colByHeader_(s, 'BU');
  if (!c) return [];
  return dataRows_(s, c, 3)
    .filter(r => String(r[0]).trim())
    .map(r => ({ bu: String(r[0]).trim(), name: String(r[1] || '').trim(), lane: String(r[2] || '').trim() }));
}

function getShifts() {
  const s = ss_().getSheetByName(S_RANK);
  const cs = colByHeader_(s, 'SHIFT');
  if (!cs) return [];
  const ct = colByHeader_(s, 'TIME');
  const shiftVals = dataRows_(s, cs, 1);
  const timeVals = ct ? dataRows_(s, ct, 1) : [];
  const seen = {}, out = [];
  shiftVals.forEach((r, i) => {
    const label = tstr_(r[0]);
    if (!label || seen[label]) return;
    seen[label] = true;
    const tv = timeVals[i] ? timeVals[i][0] : '';
    const range = parseRange_(label) || parseRange_(tv);
    out.push({ shift: label, time: range ? range.start + '-' + range.end : '', hours: typeof tv === 'number' ? tv : '' });
  });
  return out;
}

function getConfig() {
  const s = ss_().getSheetByName(S_CFG);
  const o = {}, canon = {};
  CFG_KEYS.forEach(k => { canon[k.toLowerCase()] = k; });
  dataRows_(s, 1, 2).forEach(r => {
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
    const incoming = b.config || {};
    const merged = getConfig();
    CFG_KEYS.forEach(k => { if (k in incoming) merged[k] = String(incoming[k] == null ? '' : incoming[k]); });

    const keys = CFG_KEYS.filter(k => k in merged).concat(Object.keys(merged).filter(k => CFG_KEYS.indexOf(k) < 0));
    if (s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, 2).clearContent();
    if (!keys.length) return true;

    const isoDate = v => ISO_RE.test(String(v));
    const vals = keys.map(k => [k, isoDate(merged[k]) ? Utilities.parseDate(merged[k], tz_(), 'yyyy-MM-dd') : merged[k]]);
    const fmts = keys.map(k => ['@', isoDate(merged[k]) ? 'dd/MM/yyyy' : '@']);
    s.getRange(2, 1, keys.length, 2).setNumberFormats(fmts).setValues(vals);
    return true;
  });
}

function logVisit(b) {
  const safe = (v, n) => { const t = String(v == null ? '' : v).slice(0, n); return /^[=+\-@]/.test(t) ? "'" + t : t; };
  return locked_(() => {
    let s = ss_().getSheetByName('LUOT_TRUY_CAP');
    if (!s) {
      s = ss_().insertSheet('LUOT_TRUY_CAP');
      s.getRange(1, 1, 1, 5).setValues([['THỜI GIAN', 'MÃ GIÁO VIÊN', 'KẾT QUẢ', 'NƠI TRUY CẬP', 'THIẾT BỊ']]).setFontWeight('bold');
      s.setFrozenRows(1);
    }
    s.appendRow([new Date(), safe(b.code, 40), safe(b.role, 20), safe(b.geo, 60), safe(b.ua, 120)]);
    return true;
  });
}

function keysSheet_() {
  let s = ss_().getSheetByName(S_KEYS);
  if (!s) s = ss_().insertSheet(S_KEYS);
  if (s.getLastRow() === 0) {
    s.getRange(1, 1, 1, 3).setValues([['ACTION', 'MÔ TẢ', 'PHÍM']]).setFontWeight('bold');
    s.setFrozenRows(1);
  }
  return s;
}

function getKeys_() {
  const s = ss_().getSheetByName(S_KEYS);
  const o = {};
  dataRows_(s, 1, 3).forEach(r => {
    const id = String(r[0] || '').trim();
    const k = String(r[2] == null ? '' : r[2]).trim();
    if (id && k) o[id] = k;
  });
  return o;
}

function saveKeys_(b) {
  const list = Array.isArray(b.keys) ? b.keys : [];
  if (!list.length) throw badReq_('Thiếu dữ liệu phím tắt');
  return locked_(() => {
    const s = keysSheet_();
    if (s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, 3).clearContent();
    const vals = list.map(x => [String(x.id), String(x.label), String(x.key)]);
    s.getRange(2, 1, vals.length, 3).setNumberFormat('@').setValues(vals);
    return true;
  });
}