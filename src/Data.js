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
  s.getRange(2, COL.UPDATED, rows, 1).setNumberFormat(FMTS[COL.UPDATED - 1]);
  const rk = ss_().getSheetByName(S_RANK);
  [[COL.TYPE, 'LOẠI TRỰC'], [COL.BU, 'BU']].forEach(([col, name]) => {
    const c = colByHeader_(rk, name);
    if (!c) return;
    const dv = SpreadsheetApp.newDataValidation().requireValueInRange(rk.getRange(2, c, rk.getMaxRows() - 1, 1), true).setAllowInvalid(true).build();
    s.getRange(2, col, rows, 1).setDataValidation(dv);
  });
  const between = (min, max) => SpreadsheetApp.newDataValidation().requireNumberBetween(min, max).setAllowInvalid(false).build();
  s.getRange(2, COL.DATE, rows, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build());
  s.getRange(2, COL.SALARY, rows, 1).setDataValidation(between(0, 1e9));
  s.getRange(2, COL.STUDENTS, rows, 1).setDataValidation(between(0, 50));
  s.getRange(2, COL.PCT, rows, 1).setDataValidation(between(0, 100));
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

function stampUpdated_(s, first, last) {
  const n = last - first + 1;
  if (n < 1) return;
  const head = s.getRange(first, 1, n, COL.DATE).getValues();
  const col = s.getRange(first, COL.UPDATED, n, 1);
  const now = new Date();
  col.setNumberFormat(FMTS[COL.UPDATED - 1]).setValues(col.getValues().map((v, i) => [String(head[i][0]).trim() || head[i][1] ? now : v[0]]));
}

function backfillUpdated_() {
  return locked_(() => {
    const s = dataSheet_();
    const n = s.getLastRow() - 1;
    if (n < 1) return 0;
    const head = s.getRange(2, 1, n, COL.DATE).getValues();
    const col = s.getRange(2, COL.UPDATED, n, 1);
    const now = new Date();
    let count = 0;
    col.setNumberFormat(FMTS[COL.UPDATED - 1]).setValues(col.getValues().map((v, i) => {
      if (v[0] || !(String(head[i][0]).trim() || head[i][1])) return [v[0]];
      count++;
      return [now];
    }));
    return count;
  });
}

function indexIds_() {
  const s = dataSheet_();
  const n = s.getLastRow() - 1;
  const m = {};
  if (n < 1) return m;
  const ids = s.getRange(2, COL.CODE, n, 1).getValues();
  const users = s.getRange(2, COL.USER, n, 1).getValues();
  const stamps = s.getRange(2, COL.UPDATED, n, 1).getValues();
  ids.forEach((r, i) => {
    const id = String(r[0]).trim();
    if (id && !m[id]) m[id] = { s, row: i + 2, user: String(users[i][0]).trim().toLowerCase(), stamp: ts_(stamps[i][0]) };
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

const isFixed_ = t => /fixed|cố định/i.test(String(t || '').normalize('NFC')); // khớp isFixed trong api/_lib.js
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

function coParse_(v) {
  try {
    const a = JSON.parse(String(v || '[]'));
    return Array.isArray(a) ? a.slice(0, 50).map(x => ({ link: String((x && x.link) || '').trim(), crm: String((x && x.crm) || '').trim(), tps: String((x && x.tps) || '').trim() })) : [];
  } catch (e) {
    return [];
  }
}

function coClean_(v) {
  const a = (Array.isArray(v) ? v : []).slice(0, 50).map(x => ({ link: String((x && x.link) || '').trim().slice(0, 500), crm: String((x && x.crm) || '').trim().slice(0, 500), tps: String((x && x.tps) || '').trim().slice(0, 500) }));
  while (a.length && !a[a.length - 1].link && !a[a.length - 1].crm && !a[a.length - 1].tps) a.pop();
  return a;
}

function shiftOf_(r) {
  const range = parseRange_(r[COL.TIME - 1]);
  const pct = r[COL.PCT - 1];
  return {
    id: String(r[COL.CODE - 1]).trim(),
    user: String(r[COL.USER - 1] || '').trim().toLowerCase(),
    date: dstr_(r[COL.DATE - 1]),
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
    checkouts: coParse_(r[COL.CHECKOUT - 1]),
    cancel: isCancel_(r[COL.TYPE - 1], r[COL.CANCEL - 1]),
    check: isChecked_(r[COL.CHECK - 1]),
    updatedAt: ts_(r[COL.UPDATED - 1])
  };
}

function readShifts_(y, uid) {
  const s = dataSheet_();
  let rows = dataRows_(s, 1, NCOL);
  if (rows.some(needFill_)) {
    try {
      locked_(() => fillBlanks_(s, 2, s.getLastRow()));
      rows = dataRows_(s, 1, NCOL);
    } catch (e) {
      if (e.code !== 'BUSY') throw e;
    }
  }
  const out = [];
  rows.forEach(r => {
    if (uid && String(r[COL.USER - 1]).trim().toLowerCase() !== uid) return;
    const date = dstr_(r[COL.DATE - 1]);
    if (!date || !date.startsWith(y)) return;
    out.push(shiftOf_(r));
  });
  return out;
}

const listShifts = (b, uid) => readShifts_(String((b && b.year) || '').trim(), uid);

function rowVals_(r, id, now) {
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
    String(r.classCode || '').trim(),
    now,
    String(r.user || ''),
    JSON.stringify(coClean_(r.checkouts))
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

function catalogSets_() {
  const types = {}, bus = {};
  cached_('ranks', getRanks).forEach(x => { types[String(x.type).toUpperCase()] = true; });
  cached_('bus', getBus).forEach(x => { bus[String(x.bu).toUpperCase()] = true; });
  return { types, bus, hasTypes: Object.keys(types).length > 0, hasBus: Object.keys(bus).length > 0 };
}

function problems_(r, sets) {
  const m = [];
  const up = v => String(v == null ? '' : v).trim().toUpperCase();
  const iso = String(r.date || '');
  if (!ISO_RE.test(iso) || dstr_(Utilities.parseDate(iso, tz_(), 'yyyy-MM-dd')) !== iso) m.push('Ngày không hợp lệ');
  // FIXED tính lương cố định, không cần dòng trong RANK_LUONG. Cơ sở không kiểm tra cứng (khớp api/_sb.js).
  if (sets && sets.hasTypes && up(r.type) && up(r.type) !== 'FIXED' && !sets.types[up(r.type)]) m.push('Loại trực không có trong RANK_LUONG');
  if (r.start && r.end && String(r.start) >= String(r.end)) m.push('Giờ bắt đầu phải trước giờ kết thúc');
  if ((Number(r.salary) || 0) < 0) m.push('Lương không được âm');
  const st = Number(r.students) || 0;
  if (!(st >= 0 && st <= 50 && Math.floor(st) === st)) m.push('Số học viên phải là số nguyên 0-50');
  if (r.checkouts != null && (!Array.isArray(r.checkouts) || r.checkouts.length > 50)) m.push('Danh sách link checkout không hợp lệ');
  if (r.pct !== '' && r.pct != null && !(Number(r.pct) >= 0 && Number(r.pct) <= 100)) m.push('% phải trong khoảng 0-100');
  return m;
}

function dupKey_(o) {
  const n = v => String(v == null ? '' : v).trim().toUpperCase();
  return [n(o.user), String(o.date || ''), n(o.type), n(o.bu), n(o.shift), String(o.start || ''), String(o.end || ''), n(o.classCode), o.cancel ? 1 : 0].join('|');
}

function saveShifts(b, uid) {
  const raw = Array.isArray(b.rows) ? b.rows : [];
  const max = envNum_('MAX_BATCH', 200);
  if (!raw.length) throw badReq_('Thiếu dữ liệu ca');
  if (raw.length > max) throw badReq_('Tối đa ' + max + ' ca mỗi lần');
  const rows = raw.map(r => {
    if (!r || typeof r !== 'object') throw badReq_('Thiếu dữ liệu ca');
    if (!ISO_RE.test(String(r.date || ''))) throw badReq_('Ngày không hợp lệ');
    if (!String(r.type || '').trim()) throw badReq_('Thiếu loại trực');
    return Object.assign({}, r, { user: uid });
  });
  const sets = catalogSets_();

  return locked_(() => {
    const s = dataSheet_();
    const index = indexIds_();
    rows.forEach(r => {
      const id = String(r.id || '').trim();
      const hit = id ? index[id] : null;
      if (hit && hit.user !== uid) throw badReq_('Ca không tồn tại');
      const label = 'Ca ' + r.date;
      const p = problems_(r, hit ? null : sets);
      if (p.length) throw badReq_(label + ': ' + p.join('; '));
      if (hit) return;
      const m = missing_(r);
      if (m.length) throw badReq_(label + ' thiếu: ' + m.join(', '));
    });

    const byKey = {}, byId = {};
    dataRows_(s, 1, NCOL).forEach(row => {
      if (String(row[COL.USER - 1]).trim().toLowerCase() !== uid) return;
      const o = shiftOf_(row);
      if (!o.id || !o.date) return;
      const k = dupKey_(o);
      byId[o.id] = k;
      (byKey[k] = byKey[k] || []).push(o.id);
    });

    const now = new Date();
    const stamp = ts_(now);
    const adds = [], ids = [], skipped = [], conflicts = [], stamps = {};
    rows.forEach(r => {
      const id = String(r.id || '').trim() || newId_();
      const hit = index[id];
      if (hit && r.base && hit.stamp && hit.stamp !== String(r.base)) { conflicts.push(id); return; }
      const k = dupKey_(r);
      const clash = (byKey[k] || []).some(x => x !== id);
      if (clash && byId[id] !== k) { skipped.push(id); return; }
      if (byId[id] && byId[id] !== k) byKey[byId[id]] = byKey[byId[id]].filter(x => x !== id);
      if (byId[id] !== k) (byKey[k] = byKey[k] || []).push(id);
      byId[id] = k;
      ids.push(id);
      stamps[id] = stamp;
      const vals = rowVals_(r, id, now);
      if (hit) writeRows_(s, hit.row, [vals]);
      else adds.push(vals);
    });
    if (adds.length) writeRows_(s, nextRow_(s), adds);
    return { ids, skipped, conflicts, stamps };
  });
}

function deleteRowsDesc_(s, rows) {
  const r = rows.slice().sort((a, c) => c - a);
  let i = 0;
  while (i < r.length) {
    let j = i;
    while (j + 1 < r.length && r[j + 1] === r[j] - 1) j++;
    s.deleteRows(r[j], j - i + 1);
    i = j + 1;
  }
}

function trashSheet_() {
  let s = ss_().getSheetByName(S_TRASH);
  if (!s) {
    s = ss_().insertSheet(S_TRASH);
    s.getRange(1, 1, 1, NCOL + 1).setValues([HEAD.concat(['NGÀY XÓA'])]).setFontWeight('bold');
    s.setFrozenRows(1);
  } else if (s.getMaxColumns() >= NCOL && String(s.getRange(1, NCOL).getValue()).trim() === 'NGÀY XÓA') {
    s.insertColumnBefore(NCOL);
    s.getRange(1, NCOL).setValue(HEAD[NCOL - 1]).setFontWeight('bold');
  }
  return s;
}

function archive_(items) {
  const t = trashSheet_();
  const at = Math.max(2, t.getLastRow() + 1);
  const need = at + items.length - 1 - t.getMaxRows();
  if (need > 0) t.insertRowsAfter(t.getMaxRows(), need);
  const rg = t.getRange(at, 1, items.length, NCOL + 1);
  rg.setNumberFormats(items.map(() => FMTS.concat(['dd/MM/yyyy HH:mm'])));
  rg.setValues(items);
}

function purgeTrash_(t) {
  const n = t.getLastRow() - 1;
  if (n < 1) return;
  const cut = Date.now() - TRASH_DAYS * 864e5;
  const old = [];
  t.getRange(2, NCOL + 1, n, 1).getValues().forEach((r, i) => {
    if (r[0] instanceof Date && r[0].getTime() < cut) old.push(i + 2);
  });
  if (old.length) deleteRowsDesc_(t, old);
}

function removeShifts(b, uid) {
  const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(x => String(x).trim()).filter(Boolean))];
  if (!ids.length) throw badReq_('Thiếu id ca');
  return locked_(() => {
    const index = indexIds_();
    const hit = ids.map(id => index[id]).filter(f => f && f.user === uid);
    if (!hit.length) return { removed: 0 };
    const s = hit[0].s;
    const all = dataRows_(s, 1, NCOL);
    const now = new Date();
    archive_(hit.map(f => all[f.row - 2].concat([now])));
    deleteRowsDesc_(s, hit.map(f => f.row));
    purgeTrash_(trashSheet_());
    return { removed: hit.length };
  });
}

function listTrash_(uid) {
  const t = trashSheet_();
  try {
    locked_(() => purgeTrash_(t));
  } catch (e) {
    if (e.code !== 'BUSY') throw e;
  }
  return dataRows_(t, 1, NCOL + 1)
    .filter(r => String(r[COL.USER - 1]).trim().toLowerCase() === uid)
    .map(r => {
      const o = shiftOf_(r);
      const at = r[NCOL];
      o.deletedAt = at instanceof Date ? Utilities.formatDate(at, tz_(), 'dd/MM/yyyy HH:mm') : String(at || '');
      return o;
    })
    .filter(o => o.id)
    .reverse();
}

function restoreShifts(b, uid) {
  const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(x => String(x).trim()).filter(Boolean))];
  if (!ids.length) throw badReq_('Thiếu id ca');
  return locked_(() => {
    const t = trashSheet_();
    const n = t.getLastRow() - 1;
    if (n < 1) return { restored: 0 };
    const all = t.getRange(2, 1, n, NCOL + 1).getValues();
    const s = dataSheet_();
    const index = indexIds_();
    const back = [], gone = [];
    all.forEach((r, i) => {
      const id = String(r[0]).trim();
      if (ids.indexOf(id) < 0 || String(r[COL.USER - 1]).trim().toLowerCase() !== uid) return;
      gone.push(i + 2);
      if (!index[id]) {
        index[id] = true;
        const v = r.slice(0, NCOL);
        v[COL.UPDATED - 1] = new Date();
        back.push(v);
      }
    });
    if (back.length) writeRows_(s, nextRow_(s), back);
    if (gone.length) deleteRowsDesc_(t, gone);
    return { restored: back.length };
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

function profileSheet_() {
  let s = ss_().getSheetByName(S_PROFILE);
  if (!s) {
    s = ss_().insertSheet(S_PROFILE);
    s.getRange(1, 1, 1, 3).setValues([['USER', 'KEY', 'VALUE']]).setFontWeight('bold');
    s.setFrozenRows(1);
    s.getRange(1, 1, s.getMaxRows(), 3).setNumberFormat('@');
  }
  return s;
}

function getKv_(uid) {
  const o = {};
  dataRows_(ss_().getSheetByName(S_PROFILE), 1, 3).forEach(r => {
    if (String(r[0]).trim().toLowerCase() !== uid) return;
    const k = String(r[1]).trim();
    if (k) o[k] = r[2] instanceof Date ? dstr_(r[2]) : String(r[2]);
  });
  return o;
}

function replaceKv_(uid, drop, entries) {
  const s = profileSheet_();
  const keep = dataRows_(s, 1, 3).filter(r => !(String(r[0]).trim().toLowerCase() === uid && drop(String(r[1]).trim())));
  const all = keep.concat(entries.map(e => [uid, e[0], e[1]]));
  if (s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, 3).clearContent();
  if (!all.length) return true;
  const need = 1 + all.length - s.getMaxRows();
  if (need > 0) s.insertRowsAfter(s.getMaxRows(), need);
  s.getRange(2, 1, all.length, 3).setNumberFormat('@').setValues(all);
  return true;
}

function getConfig(uid) {
  const kv = getKv_(uid);
  const o = {};
  Object.keys(kv).forEach(k => { if (k.indexOf(PHIM) !== 0) o[k] = kv[k]; });
  return o;
}

function saveConfig(b, uid) {
  const incoming = b.config || {};
  return locked_(() => {
    const merged = getConfig(uid);
    CFG_KEYS.forEach(k => { if (k in incoming) merged[k] = String(incoming[k] == null ? '' : incoming[k]); });
    const keys = CFG_KEYS.filter(k => k in merged).concat(Object.keys(merged).filter(k => CFG_KEYS.indexOf(k) < 0));
    return replaceKv_(uid, k => k.indexOf(PHIM) !== 0, keys.map(k => [k, merged[k]]));
  });
}

function getKeys_(uid) {
  const kv = getKv_(uid);
  const o = {};
  Object.keys(kv).forEach(k => {
    if (k.indexOf(PHIM) === 0 && kv[k]) o[k.slice(PHIM.length)] = kv[k];
  });
  return o;
}

function saveKeys_(b, uid) {
  const list = Array.isArray(b.keys) ? b.keys : [];
  if (!list.length) throw badReq_('Thiếu dữ liệu phím tắt');
  return locked_(() => replaceKv_(uid, k => k.indexOf(PHIM) === 0, list.map(x => [PHIM + String(x.id), String(x.key)])));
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

function accSheet_() {
  let s = ss_().getSheetByName(S_ACC);
  if (!s) {
    s = ss_().insertSheet(S_ACC);
    s.getRange(1, 1, 1, 5).setValues([['USER', 'HASH', 'VAI TRÒ', 'TRẠNG THÁI', 'TẠO LÚC']]).setFontWeight('bold');
    s.setFrozenRows(1);
    s.getRange(1, 1, s.getMaxRows(), 5).setNumberFormat('@');
  }
  return s;
}

function accFind_(u) {
  const s = accSheet_();
  const rows = dataRows_(s, 1, 4);
  const i = rows.findIndex(r => String(r[0]).trim().toLowerCase() === u);
  return i < 0 ? null : { s, row: i + 2, v: rows[i] };
}

function failState_(u) {
  const raw = CacheService.getScriptCache().get('fail:' + u);
  const st = raw ? JSON.parse(raw) : { n: 0, first: 0 };
  const win = envNum_('LOGIN_WINDOW_MIN', 15) * 60000;
  return Date.now() - st.first >= win ? { n: 0, first: 0 } : st;
}

function waitMin_(st) {
  if (st.n < envNum_('LOGIN_MAX_FAILS', 5)) return 0;
  return Math.max(1, Math.ceil((envNum_('LOGIN_WINDOW_MIN', 15) * 60000 - (Date.now() - st.first)) / 60000));
}

function accGet(b) {
  const u = userOf_(b.user);
  const a = accFind_(u);
  const st = failState_(u);
  const wait = waitMin_(st);
  if (!a) return { found: false, wait, fails: st.n };
  return { found: true, hash: String(a.v[1]), role: String(a.v[2] || 'user'), status: String(a.v[3] || 'ACTIVE'), wait, fails: st.n };
}

function failHit(b) {
  const u = userOf_(b.user);
  const st = failState_(u);
  const next = { n: st.n + 1, first: st.n ? st.first : Date.now() };
  CacheService.getScriptCache().put('fail:' + u, JSON.stringify(next), Math.min(21600, envNum_('LOGIN_WINDOW_MIN', 15) * 60));
  return true;
}

function failClear(b) {
  CacheService.getScriptCache().remove('fail:' + userOf_(b.user));
  return true;
}

const HASH_RE = /^scrypt\$[\w-]+\$[\w-]+$/;

function accNew(b) {
  const u = userOf_(b.user);
  const hash = String(b.hash || '');
  if (!HASH_RE.test(hash)) throw badReq_('Dữ liệu không hợp lệ');
  return locked_(() => {
    if (accFind_(u)) throw Object.assign(new Error('Mã giáo viên đã được đăng ký'), { code: 'EXISTS' });
    const s = accSheet_();
    const at = Math.max(2, s.getLastRow() + 1);
    const need = at - s.getMaxRows();
    if (need > 0) s.insertRowsAfter(s.getMaxRows(), need);
    s.getRange(at, 1, 1, 5).setNumberFormat('@').setValues([[u, hash, 'user', 'ACTIVE', ts_(new Date())]]);
    return true;
  });
}

function accPass(b) {
  const u = userOf_(b.user);
  const hash = String(b.hash || '');
  if (!HASH_RE.test(hash)) throw badReq_('Dữ liệu không hợp lệ');
  return locked_(() => {
    const a = accFind_(u);
    if (!a) throw badReq_('Tài khoản không tồn tại');
    a.s.getRange(a.row, 2).setNumberFormat('@').setValue(hash);
    return true;
  });
}

function envSheet_() {
  let s = ss_().getSheetByName(S_ENV);
  if (!s) {
    s = ss_().insertSheet(S_ENV);
    s.getRange(1, 1, 1, 4).setValues([['KEY', 'VALUE', 'NƠI LƯU', 'MÔ TẢ']]).setFontWeight('bold');
    s.setFrozenRows(1);
    s.getRange(2, 3, 300, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['SHEET', 'VERCEL'], true).setAllowInvalid(false).build());
  }
  const have = {};
  dataRows_(s, 1, 1).forEach(r => { have[String(r[0]).trim()] = true; });
  const add = ENV_DEFAULTS.filter(d => !have[d[0]]);
  if (add.length) {
    const at = Math.max(2, s.getLastRow() + 1);
    const need = at + add.length - 1 - s.getMaxRows();
    if (need > 0) s.insertRowsAfter(s.getMaxRows(), need);
    s.getRange(at, 1, add.length, 4).setNumberFormat('@').setValues(add);
  }
  return s;
}

function getEnvVars() {
  const s = ss_().getSheetByName(S_ENV);
  const o = {};
  dataRows_(s, 1, 3).forEach(r => {
    const k = String(r[0] || '').trim();
    const v = String(r[1] == null ? '' : r[1]).trim();
    if (!k || !v || ENV_BLOCK.test(k)) return;
    if (String(r[2] || '').trim().toUpperCase() === 'VERCEL') return;
    o[k] = v;
  });
  return o;
}

function checkIntegrity() {
  const s = dataSheet_();
  const sets = catalogSets_();
  const rows = dataRows_(s, 1, NCOL);
  const out = [], seenId = {}, seenKey = {};
  rows.forEach((row, i) => {
    const o = shiftOf_(row);
    if (!o.id && !o.date) return;
    const at = i + 2;
    const p = [];
    if (!o.id) p.push('Thiếu CODE');
    else if (seenId[o.id]) p.push('Trùng CODE với dòng ' + seenId[o.id]);
    else seenId[o.id] = at;
    if (!o.user) p.push('Thiếu USER');
    problems_(o, sets).forEach(x => p.push(x));
    missing_(o).filter(x => x !== 'Ngày').forEach(x => p.push('Thiếu ' + x));
    if (o.date) {
      const k = dupKey_(o);
      if (seenKey[k]) p.push('Trùng ca với dòng ' + seenKey[k]);
      else seenKey[k] = at;
    }
    if (p.length) out.push({ row: at, id: o.id, problems: p });
  });
  return { total: rows.length, errors: out.length, items: out.slice(0, 200) };
}

function integrityUi() {
  const r = checkIntegrity();
  const ui = SpreadsheetApp.getUi();
  const lines = r.items.slice(0, 25).map(x => 'Dòng ' + x.row + ': ' + x.problems.join('; '));
  ui.alert(r.errors ? r.errors + ' dòng lỗi / ' + r.total : 'Dữ liệu hợp lệ (' + r.total + ' dòng)', lines.join('\n'), ui.ButtonSet.OK);
}

// ===================== ĐỒNG BỘ VỚI SUPABASE =====================
// Supabase là nguồn gốc. Vercel (api/sync.js) gọi 3 action: accExport, export, import.

const ID_RE_ = /^[A-Za-z0-9_-]{1,40}$/;

function accExport() {
  return dataRows_(accSheet_(), 1, 4)
    .map(r => ({ user: String(r[0]).trim().toLowerCase(), hash: String(r[1]).trim(), role: String(r[2] || 'user').trim(), status: String(r[3] || 'ACTIVE').trim() }))
    .filter(a => USER_RE.test(a.user) && HASH_RE.test(a.hash));
}

// Sheet -> Supabase: ca đổi sau `since`, danh sách id đang có (để phát hiện dòng bị xóa tay), ca trong thùng rác.
function exportAll(b) {
  const now = ts_(new Date());
  const since = Date.parse(String((b && b.since) || '')) || 0;
  try { backfillUpdated_(); } catch (e) { if (e.code !== 'BUSY') throw e; }
  const all = readShifts_('', '');
  const deleted = dataRows_(trashSheet_(), 1, NCOL + 1)
    .filter(r => String(r[0]).trim())
    .map(r => ({ id: String(r[0]).trim(), user: String(r[COL.USER - 1] || '').trim().toLowerCase(), deletedAt: ts_(r[NCOL]) }))
    .filter(o => o.deletedAt && Date.parse(o.deletedAt) > since);
  return {
    rows: all.filter(o => !since || !o.updatedAt || Date.parse(o.updatedAt) > since),
    ids: all.map(o => o.id).filter(Boolean),
    deleted,
    now
  };
}

function dropFromTrash_(ids) {
  if (!ids.length) return;
  const t = trashSheet_();
  const n = t.getLastRow() - 1;
  if (n < 1) return;
  const want = {};
  ids.forEach(i => { want[i] = true; });
  const gone = [];
  t.getRange(2, 1, n, 1).getValues().forEach((r, i) => { if (want[String(r[0]).trim()]) gone.push(i + 2); });
  if (gone.length) deleteRowsDesc_(t, gone);
}

// Supabase -> Sheet. Giữ nguyên thời điểm gốc ở cột CẬP NHẬT; nếu dòng trên Sheet mới hơn thì bỏ qua (Sheet thắng, lần sau sẽ được kéo về).
function importAll(b) {
  const rows = Array.isArray(b.rows) ? b.rows : [];
  const dels = Array.isArray(b.deleted) ? b.deleted : [];
  if (!rows.length && !dels.length) return { applied: [], skipped: [], invalid: [] };
  if (rows.length + dels.length > 500) throw badReq_('Tối đa 500 mục mỗi lần');
  return locked_(() => {
    const s = dataSheet_();
    const index = indexIds_();
    const all = dataRows_(s, 1, NCOL);
    const now = new Date();
    const applied = [], skipped = [], invalid = [], adds = [], live = [], removeRows = [], archived = [];
    const newer = (hit, when) => hit.stamp && !isNaN(when) && Date.parse(hit.stamp) > when.getTime();

    rows.forEach(r => {
      const id = String((r && r.id) || '').trim();
      const user = String((r && r.user) || '').trim().toLowerCase();
      if (!ID_RE_.test(id) || !USER_RE.test(user) || !ISO_RE.test(String(r.date || ''))) { invalid.push(id); return; }
      const when = new Date(r.updatedAt);
      const hit = index[id];
      if (hit && (hit.user !== user || newer(hit, when))) { skipped.push(id); return; }
      const vals = rowVals_(Object.assign({}, r, { user }), id, isNaN(when) ? now : when);
      if (hit) writeRows_(hit.s, hit.row, [vals]); else adds.push(vals);
      live.push(id);
      applied.push(id);
    });

    dels.forEach(d => {
      const id = String((d && d.id) || '').trim();
      const user = String((d && d.user) || '').trim().toLowerCase();
      const hit = index[id];
      if (!hit) { applied.push(id); return; }
      const when = new Date(d.deletedAt);
      if (hit.user !== user || newer(hit, when)) { skipped.push(id); return; }
      removeRows.push(hit.row);
      archived.push(all[hit.row - 2].concat([isNaN(when) ? now : when]));
      applied.push(id);
    });

    // Xóa trước (dồn dòng), ghi thêm sau.
    if (archived.length) { archive_(archived); deleteRowsDesc_(s, removeRows); }
    if (adds.length) writeRows_(s, nextRow_(s), adds);
    dropFromTrash_(live);
    return { applied, skipped, invalid };
  });
}