// ===== Danh mục đọc từ sheet RANK_LUONG: rank/đơn giá, cơ sở (BU), ca (SHIFT) =====
// Mỗi bảng tìm cột theo TIÊU ĐỀ dòng 1 → chèn/dời cột không làm vỡ code.

/** Bảng LOẠI TRỰC | Mô tả | Mức hưởng | Note → quy tắc tính cho từng loại */
function typeRules_(s) {
  const c = colByHeader_(s, 'LOẠI TRỰC') || 7;
  const m = {};
  const order = [];
  dataRows_(s, c, 4).forEach(r => {
    const t = String(r[0] || '').trim();
    const v = Number(r[2]);
    if (!t || !(v > 0) || /cancel/i.test(String(r[3] || ''))) return;
    if (!m[t]) {
      m[t] = { flat: 0, pct: false, frac: 0 };
      order.push(t);
    }
    if (v > 100) m[t].flat = Math.max(m[t].flat, v);   // tiền cố định (FIXED 80.000)
    else if (v > 1) m[t].pct = true;                    // phần trăm (100, 75)
    else m[t].frac = v;                                 // hệ số (LEC 1.0, TA 0.75)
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

/**
 * Cột SHIFT trong sheet đang chứa khoảng giờ ("09:00-10:00"), còn cột TIME chứa SỐ GIỜ (1, 2, 3).
 * → lấy khoảng giờ từ SHIFT; nếu SHIFT không phải khoảng giờ thì thử TIME. `hours` là số giờ khai báo (nếu có).
 */
function getShifts() {
  const s = ss_().getSheetByName(S_RANK);
  const cs = colByHeader_(s, 'SHIFT');
  if (!cs) return [];
  const ct = colByHeader_(s, 'TIME');
  const shiftVals = dataRows_(s, cs, 1);
  const timeVals = ct ? dataRows_(s, ct, 1) : [];

  const seen = {};
  const out = [];
  shiftVals.forEach((r, i) => {
    const label = tstr_(r[0]);
    if (!label || seen[label]) return;
    seen[label] = true;
    const tv = timeVals[i] ? timeVals[i][0] : '';
    const range = parseRange_(label) || parseRange_(tv);
    out.push({
      shift: label,
      time: range ? range.start + '-' + range.end : '',
      hours: typeof tv === 'number' ? tv : ''
    });
  });
  return out;
}
