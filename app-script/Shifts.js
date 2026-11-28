// ===== Ca trực: đọc / ghi sheet "Tháng N" =====
// Lưu ý: tên sheet chỉ theo THÁNG ("Tháng 11"), nên 11/2026 và 11/2027 dùng chung 1 sheet; list() lọc theo năm.

function monthSheet_(iso) {
  const name = 'Tháng ' + Number(iso.slice(5, 7));
  let s = ss_().getSheetByName(name);
  const isNew = !s;
  if (isNew) {
    s = ss_().insertSheet(name);
    s.setFrozenRows(1);
  }
  // Bổ sung tiêu đề còn thiếu (kể cả cột K, L mới) mà không đụng tiêu đề đã có
  const head = s.getRange(1, 1, 1, NCOL).getValues()[0];
  HEAD.forEach((h, i) => {
    if (!String(head[i]).trim()) s.getRange(1, i + 1).setValue(h).setFontWeight('bold');
  });
  if (isNew) formatMonthSheet_(s);
  return s;
}

function formatMonthSheet_(s) {
  const rows = Math.max(1, s.getMaxRows() - 1);
  TEXT_COLS.forEach(c => s.getRange(2, c, rows, 1).setNumberFormat('@'));
  s.getRange(2, COL.DATE, rows, 1).setNumberFormat('dd/MM/yyyy');
  s.getRange(2, COL.SALARY, rows, 1).setNumberFormat('#,##0');
}

/** Đọc cột CODE của mọi sheet tháng MỘT lần → { [id]: { s, row } } (thay cho tìm từng id) */
function indexIds_() {
  const m = {};
  monthSheets_().forEach(s => dataRows_(s, COL.CODE, 1).forEach((r, i) => {
    const id = String(r[0]).trim();
    if (id && !m[id]) m[id] = { s, row: i + 2 };
  }));
  return m;
}

/** Dòng trống đầu tiên sau dòng cuối có CODE hoặc DATE (getLastRow bị sai nếu có định dạng/validation) */
function nextRow_(s) {
  const v = dataRows_(s, 1, 2);
  for (let i = v.length - 1; i >= 0; i--) {
    if (String(v[i][0]).trim() || v[i][1]) return i + 3;
  }
  return 2;
}

function listShifts(b) {
  const y = String(b.year || '').trim();
  const out = [];
  const fixes = [];

  monthSheets_().forEach(s => {
    dataRows_(s, 1, NCOL).forEach((r, i) => {
      const date = dstr_(r[COL.DATE - 1]);
      if (!date || !date.startsWith(y)) return;

      let id = String(r[0]).trim();
      if (!id) { // nhập tay / paste mà chưa có CODE → tự cấp, nếu không ca sẽ "mất" trên app
        id = newId_();
        fixes.push({ s, row: i + 2, id });
      }
      const range = parseRange_(r[COL.TIME - 1]);
      out.push({
        id,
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
        cancel: /cancel/i.test(String(r[COL.CANCEL - 1] || ''))
      });
    });
  });

  if (fixes.length) {
    locked_(() => fixes.forEach(f => f.s.getRange(f.row, 1).setNumberFormat('@').setValue(f.id)));
  }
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
    r.type || '',
    r.bu || '',
    r.shift || '',
    time,
    Number(r.salary) || 0,
    r.link || '',
    (r.pct === '' || r.pct == null) ? '' : Number(r.pct),
    r.note || '',
    Number(r.students) || 0,
    r.cancel ? 'CANCEL' : ''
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

/** Ghi nhiều dòng liên tiếp từ dòng `at` bằng 1 lần setValues */
function writeRows_(s, at, items) {
  const need = at + items.length - 1 - s.getMaxRows();
  if (need > 0) s.insertRowsAfter(s.getMaxRows(), need);
  const range = s.getRange(at, 1, items.length, NCOL);
  range.setNumberFormats(items.map(colFmts_));   // đặt format TRƯỚC khi ghi để text không bị ép kiểu
  range.setValues(items);
}

/** Xóa các dòng { s, row } — từ dưới lên trong từng sheet để số dòng không bị lệch */
function deleteRows_(list) {
  list.slice().sort((a, b) => b.row - a.row).forEach(f => f.s.deleteRow(f.row));
}

/**
 * Thêm / sửa 1 hoặc nhiều ca trong MỘT lần khóa:
 *  - row có id đang tồn tại → sửa tại chỗ (đổi sang tháng khác → ghi dòng mới rồi mới xóa dòng cũ)
 *  - row không id (hoặc id chưa có) → thêm mới; các ca cùng tháng được ghi liền nhau bằng 1 lần setValues
 */
function saveShifts(b) {
  const rows = Array.isArray(b.rows) ? b.rows : [];
  if (!rows.length) throw new Error('Thiếu dữ liệu ca');
  if (rows.length > 200) throw new Error('Tối đa 200 ca mỗi lần');
  rows.forEach(checkRow_);

  return locked_(() => {
    const index = rows.some(r => String(r.id || '').trim()) ? indexIds_() : {};
    const sheets = {};                                   // cache sheet theo tháng
    const sheetOf = iso => sheets[iso.slice(5, 7)] || (sheets[iso.slice(5, 7)] = monthSheet_(iso));
    const appends = {};                                  // sheetId → { s, items }
    const stale = [];
    const ids = [];

    rows.forEach(r => {
      const id = String(r.id || '').trim() || newId_();
      ids.push(id);
      const target = sheetOf(r.date);
      const found = index[id];
      const vals = rowVals_(r, id);
      if (found && found.s.getSheetId() === target.getSheetId()) {
        writeRows_(target, found.row, [vals]);
      } else {
        const k = target.getSheetId();
        (appends[k] = appends[k] || { s: target, items: [] }).items.push(vals);
        if (found) stale.push(found);
      }
    });

    Object.keys(appends).forEach(k => writeRows_(appends[k].s, nextRow_(appends[k].s), appends[k].items));
    deleteRows_(stale);   // ghi xong mới xóa dòng cũ → lỗi giữa chừng không làm mất ca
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
