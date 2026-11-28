// ===== Hồ sơ giáo viên: sheet CAU_HINH (KEY | VALUE) =====
function getConfig() {
  const s = ss_().getSheetByName(S_CFG);
  const o = {};
  const canon = {};
  CFG_KEYS.forEach(k => canon[k.toLowerCase()] = k);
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
    // Gộp với cấu hình cũ: key client không gửi sẽ không bị xóa; chỉ nhận key nằm trong CFG_KEYS
    const incoming = b.config || {};
    const merged = getConfig();
    CFG_KEYS.forEach(k => { if (k in incoming) merged[k] = String(incoming[k] == null ? '' : incoming[k]); });

    const keys = CFG_KEYS.filter(k => k in merged).concat(Object.keys(merged).filter(k => CFG_KEYS.indexOf(k) < 0));
    if (s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, 2).clearContent();
    if (!keys.length) return true;

    const isoDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v));
    const vals = keys.map(k => [k, isoDate(merged[k]) ? Utilities.parseDate(merged[k], tz_(), 'yyyy-MM-dd') : merged[k]]);
    const fmts = keys.map(k => ['@', isoDate(merged[k]) ? 'dd/MM/yyyy' : '@']);
    s.getRange(2, 1, keys.length, 2).setNumberFormats(fmts).setValues(vals);
    return true;
  });
}
