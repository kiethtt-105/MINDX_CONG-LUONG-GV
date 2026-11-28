/** Chạy 1 lần (và chạy lại sau mỗi lần cập nhật code) từ trình soạn thảo Apps Script */
function setup() {
  const ss = SpreadsheetApp.getActive();

  let cf = ss.getSheetByName(S_CFG);
  if (!cf) cf = ss.insertSheet(S_CFG);
  if (cf.getLastRow() === 0) cf.getRange(1, 1, 1, 2).setValues([['KEY', 'VALUE']]).setFontWeight('bold');

  const rk = ss.getSheetByName(S_RANK);
  const typeCol = colByHeader_(rk, 'LOẠI TRỰC');
  const buCol = colByHeader_(rk, 'BU');
  const dvType = typeCol ? SpreadsheetApp.newDataValidation()
    .requireValueInRange(rk.getRange(2, typeCol, rk.getMaxRows() - 1, 1), true).setAllowInvalid(true).build() : null;
  const dvBu = buCol ? SpreadsheetApp.newDataValidation()
    .requireValueInRange(rk.getRange(2, buCol, rk.getMaxRows() - 1, 1), true).setAllowInvalid(true).build() : null;

  monthSheets_().forEach(s => {
    HEAD.forEach((h, i) => {                       // bổ sung tiêu đề (gồm HỌC VIÊN, CANCEL)
      if (!String(s.getRange(1, i + 1).getValue()).trim()) s.getRange(1, i + 1).setValue(h).setFontWeight('bold');
    });
    formatMonthSheet_(s);
    const rows = Math.max(1, s.getMaxRows() - 1);
    if (dvType) s.getRange(2, COL.TYPE, rows, 1).setDataValidation(dvType);
    if (dvBu) s.getRange(2, COL.BU, rows, 1).setDataValidation(dvBu);
  });

  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('TOKEN')) p.setProperty('TOKEN', Utilities.getUuid() + Utilities.getUuid());
  Logger.log('TOKEN (dán vào biến GAS_TOKEN trên Vercel): ' + p.getProperty('TOKEN'));
}

/** Nhập/paste tay vào sheet tháng → tự cấp CODE cho MỌI dòng đã có DATE (bản cũ chỉ xử lý dòng đầu) */
function onEdit(e) {
  if (!e || !e.range) return;
  const s = e.range.getSheet();
  if (!MONTH_RE.test(s.getName().trim())) return;
  const first = Math.max(2, e.range.getRow());
  const last = Math.min(e.range.getLastRow(), first + 499);
  if (last < first) return;
  s.getRange(first, 1, last - first + 1, 2).getValues().forEach((r, i) => {
    if (r[1] && !String(r[0]).trim()) s.getRange(first + i, 1).setNumberFormat('@').setValue(newId_());
  });
}
