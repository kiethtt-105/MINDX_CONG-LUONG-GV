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

function findRow_(id) {
  const key = String(id).trim();
  if (!key) return null;
  for (const s of monthSheets_()) {
    const i = dataRows_(s, COL.CODE, 1).findIndex(r => String(r[0]).trim() === key);
    if (i >= 0) return { s, row: i + 2 };
  }
  return null;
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

function upsertShift(b) {
  const r = b.row || {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.date || ''))) throw new Error('Ngày không hợp lệ');
  if (!String(r.type || '').trim()) throw new Error('Thiếu loại trực');

  return locked_(() => {
    const id = String(r.id || '').trim() || newId_();
    const target = monthSheet_(r.date);
    const found = findRow_(id);
    const sameSheet = found && found.s.getSheetId() === target.getSheetId();
    const at = sameSheet ? found.row : nextRow_(target);

    const time = (r.start || r.end) ? (r.start || '') + ' - ' + (r.end || '') : '';
    const vals = [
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
    const fmts = HEAD.map((_, i) => {
      const c = i + 1;
      if (TEXT_COLS.indexOf(c) >= 0) return '@';
      if (c === COL.DATE) return 'dd/MM/yyyy';
      if (c === COL.SALARY) return '#,##0';
      return 'General';
    });

    const range = target.getRange(at, 1, 1, NCOL);
    range.setNumberFormats([fmts]);   // đặt format TRƯỚC khi ghi để text không bị ép kiểu
    range.setValues([vals]);

    // Ghi xong mới xóa dòng cũ (đổi sang tháng khác) → lỗi giữa chừng không làm mất ca
    if (found && !sameSheet) found.s.deleteRow(found.row);
    return { id };
  });
}

function removeShift(b) {
  return locked_(() => {
    const f = findRow_(b.id);
    if (f) f.s.deleteRow(f.row);
    return !!f;
  });
}
